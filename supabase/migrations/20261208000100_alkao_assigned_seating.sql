-- ALKAO Run 115: assigned seating, tenant-scoped plans and atomic seat holds.
-- A seating plan is event-scoped; every session in the event may use the same physical layout.
CREATE TABLE public.ticketing_seating_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL,
  brand_id uuid NOT NULL,
  event_id uuid NOT NULL,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ticketing_seating_plans_event_fkey FOREIGN KEY (event_id, client_id, brand_id)
    REFERENCES public.ticketing_events (id, client_id, brand_id) ON DELETE RESTRICT,
  CONSTRAINT ticketing_seating_plans_tenant_key UNIQUE (id, event_id, client_id, brand_id),
  CONSTRAINT ticketing_seating_plans_event_name_key UNIQUE (event_id, name)
);
CREATE INDEX ticketing_seating_plans_tenant_idx ON public.ticketing_seating_plans(client_id, brand_id, event_id);
ALTER TABLE public.ticketing_seating_plans ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.ticketing_seats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seating_plan_id uuid NOT NULL,
  client_id uuid NOT NULL,
  brand_id uuid NOT NULL,
  event_id uuid NOT NULL,
  section text NOT NULL CHECK (length(btrim(section)) BETWEEN 1 AND 80),
  row_label text NOT NULL CHECK (length(btrim(row_label)) BETWEEN 1 AND 24),
  seat_label text NOT NULL CHECK (length(btrim(seat_label)) BETWEEN 1 AND 24),
  x numeric(8,3) NOT NULL CHECK (x BETWEEN 0 AND 1000),
  y numeric(8,3) NOT NULL CHECK (y BETWEEN 0 AND 1000),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ticketing_seats_plan_fkey FOREIGN KEY (seating_plan_id, event_id, client_id, brand_id)
    REFERENCES public.ticketing_seating_plans (id, event_id, client_id, brand_id) ON DELETE RESTRICT,
  CONSTRAINT ticketing_seats_plan_code_key UNIQUE (seating_plan_id, section, row_label, seat_label),
  CONSTRAINT ticketing_seats_tenant_key UNIQUE (id, seating_plan_id, event_id, client_id, brand_id)
);
CREATE INDEX ticketing_seats_plan_position_idx ON public.ticketing_seats(seating_plan_id, y, x);
ALTER TABLE public.ticketing_seats ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.ticketing_sessions ADD COLUMN seating_plan_id uuid;
ALTER TABLE public.ticketing_sessions
  ADD CONSTRAINT ticketing_sessions_seating_plan_fkey
  FOREIGN KEY (seating_plan_id, event_id, client_id, brand_id)
  REFERENCES public.ticketing_seating_plans (id, event_id, client_id, brand_id) ON DELETE RESTRICT;

CREATE FUNCTION alkao_private.guard_session_seating_plan() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.seating_plan_id IS DISTINCT FROM OLD.seating_plan_id
     AND (OLD.sold_count > 0 OR OLD.reserved_count > 0) THEN
    RAISE EXCEPTION 'seating_plan_locked_by_sales' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION alkao_private.guard_session_seating_plan() FROM PUBLIC;
CREATE TRIGGER ticketing_sessions_seating_plan_guard
  BEFORE UPDATE OF seating_plan_id ON public.ticketing_sessions
  FOR EACH ROW EXECUTE FUNCTION alkao_private.guard_session_seating_plan();

-- A pass ticket can own one reservation per covered session, so its FK is event/tenant scoped,
-- not constrained to the ticket's original session_id.
ALTER TABLE public.ticketing_tickets
  ADD CONSTRAINT ticketing_tickets_event_tenant_key UNIQUE (id, event_id, client_id, brand_id);

CREATE TABLE public.ticketing_seat_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL,
  brand_id uuid NOT NULL,
  event_id uuid NOT NULL,
  seating_plan_id uuid NOT NULL,
  session_id uuid NOT NULL,
  seat_id uuid NOT NULL,
  hold_id uuid NOT NULL,
  ticket_id uuid,
  status text NOT NULL DEFAULT 'held' CHECK (status IN ('held', 'assigned', 'released')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ticketing_seat_reservations_session_fkey FOREIGN KEY (session_id, event_id, client_id, brand_id)
    REFERENCES public.ticketing_sessions (id, event_id, client_id, brand_id) ON DELETE RESTRICT,
  CONSTRAINT ticketing_seat_reservations_seat_fkey FOREIGN KEY (seat_id, seating_plan_id, event_id, client_id, brand_id)
    REFERENCES public.ticketing_seats (id, seating_plan_id, event_id, client_id, brand_id) ON DELETE RESTRICT,
  CONSTRAINT ticketing_seat_reservations_hold_fkey FOREIGN KEY (hold_id, event_id, client_id, brand_id)
    REFERENCES public.ticketing_holds (id, event_id, client_id, brand_id) ON DELETE RESTRICT,
  CONSTRAINT ticketing_seat_reservations_ticket_fkey FOREIGN KEY (ticket_id, event_id, client_id, brand_id)
    REFERENCES public.ticketing_tickets (id, event_id, client_id, brand_id) ON DELETE RESTRICT,
  CONSTRAINT ticketing_seat_reservations_tenant_key UNIQUE (id, client_id, brand_id)
);
CREATE UNIQUE INDEX ticketing_seat_reservations_live_seat_key
  ON public.ticketing_seat_reservations(session_id, seat_id) WHERE status IN ('held','assigned');
CREATE UNIQUE INDEX ticketing_seat_reservations_session_ticket_key
  ON public.ticketing_seat_reservations(session_id, ticket_id) WHERE ticket_id IS NOT NULL;
CREATE INDEX ticketing_seat_reservations_hold_idx
  ON public.ticketing_seat_reservations(hold_id, session_id, status);
ALTER TABLE public.ticketing_seat_reservations ENABLE ROW LEVEL SECURITY;
-- Seat inventory and reservation links are server-only; never expose hold/ticket relations
-- through PostgREST, even to authenticated merchant members.
REVOKE ALL ON TABLE public.ticketing_seating_plans, public.ticketing_seats, public.ticketing_seat_reservations
  FROM PUBLIC, anon, authenticated;

CREATE FUNCTION alkao_private.check_seat_reservation() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  plan_id uuid;
  hold_status text;
  hold_session uuid;
BEGIN
  SELECT s.seating_plan_id INTO plan_id FROM public.ticketing_sessions s
   WHERE s.id = NEW.session_id AND s.client_id = NEW.client_id AND s.brand_id = NEW.brand_id
   FOR UPDATE;
  IF plan_id IS NULL OR plan_id <> NEW.seating_plan_id THEN
    RAISE EXCEPTION 'session_seating_plan_mismatch' USING ERRCODE = 'check_violation';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.ticketing_seats seat WHERE seat.id=NEW.seat_id AND seat.active) THEN
    RAISE EXCEPTION 'seat_not_available' USING ERRCODE = 'check_violation';
  END IF;
  SELECT h.status, h.session_id INTO hold_status, hold_session
    FROM public.ticketing_holds h
   WHERE h.id = NEW.hold_id AND h.event_id = NEW.event_id AND h.client_id = NEW.client_id AND h.brand_id = NEW.brand_id
   FOR UPDATE;
  IF hold_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'seat_hold_not_active' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.session_id <> hold_session AND NOT EXISTS (
    SELECT 1 FROM public.ticketing_hold_pass_seats p
     WHERE p.hold_id = NEW.hold_id AND p.session_id = NEW.session_id
       AND p.client_id = NEW.client_id AND p.brand_id = NEW.brand_id
  ) THEN
    RAISE EXCEPTION 'seat_session_not_in_hold' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION alkao_private.check_seat_reservation() FROM PUBLIC;
CREATE TRIGGER ticketing_seat_reservations_before
  BEFORE INSERT ON public.ticketing_seat_reservations
  FOR EACH ROW EXECUTE FUNCTION alkao_private.check_seat_reservation();

-- Release all still-held seats when a cart is abandoned, expired or explicitly released.
CREATE FUNCTION alkao_private.release_hold_seats() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF OLD.status = 'active' AND NEW.status IN ('released','expired') THEN
    UPDATE public.ticketing_seat_reservations
       SET status = 'released', updated_at = now()
     WHERE hold_id = NEW.id AND status = 'held';
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION alkao_private.release_hold_seats() FROM PUBLIC;
CREATE TRIGGER ticketing_holds_release_seats
  AFTER UPDATE OF status ON public.ticketing_holds
  FOR EACH ROW EXECUTE FUNCTION alkao_private.release_hold_seats();

-- The ticket issue transaction claims one seat from its order's hold. The same physical seat
-- is carried into each festival-pass session. No ticket is ever issued a seat from another hold.
CREATE FUNCTION alkao_private.assign_ticket_seat() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  source_hold uuid;
  chosen_seat uuid;
BEGIN
  SELECT o.hold_id INTO source_hold FROM public.ticketing_orders o
   WHERE o.id = NEW.order_id AND o.client_id = NEW.client_id AND o.brand_id = NEW.brand_id;
  SELECT r.seat_id INTO chosen_seat FROM public.ticketing_seat_reservations r
   WHERE r.hold_id = source_hold AND r.session_id = NEW.session_id
     AND r.status = 'held' AND r.ticket_id IS NULL
   ORDER BY r.created_at, r.seat_id LIMIT 1 FOR UPDATE;
  IF chosen_seat IS NOT NULL THEN
    UPDATE public.ticketing_seat_reservations
       SET ticket_id = NEW.id, status = 'assigned', updated_at = now()
     WHERE hold_id = source_hold AND seat_id = chosen_seat AND status = 'held' AND ticket_id IS NULL;
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION alkao_private.assign_ticket_seat() FROM PUBLIC;
CREATE TRIGGER ticketing_tickets_assign_seat
  AFTER INSERT ON public.ticketing_tickets
  FOR EACH ROW EXECUTE FUNCTION alkao_private.assign_ticket_seat();

CREATE FUNCTION alkao_private.release_ticket_seat() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF OLD.status = 'valid' AND NEW.status = 'void' THEN
    UPDATE public.ticketing_seat_reservations
       SET status = 'released', updated_at = now()
     WHERE ticket_id = NEW.id AND status = 'assigned';
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION alkao_private.release_ticket_seat() FROM PUBLIC;
CREATE TRIGGER ticketing_tickets_release_seat
  AFTER UPDATE OF status ON public.ticketing_tickets
  FOR EACH ROW EXECUTE FUNCTION alkao_private.release_ticket_seat();

-- A hold on an assigned-seating session must reserve exactly one seat per admission,
-- on every pass session; non-seated sessions cannot accept seat selections.
CREATE FUNCTION alkao_private.check_hold_seat_count() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  target uuid;
  qty integer;
  main_session uuid;
  event_key uuid;
  client_key uuid;
  brand_key uuid;
  expected integer;
  actual integer;
  hold_state text;
  valid_tickets integer;
BEGIN
  -- NEW is a trigger record whose shape depends on the triggering table.
  -- Resolve only the field that exists for this trigger at runtime.
  IF TG_TABLE_NAME = 'ticketing_holds' THEN
    target := NEW.id;
  ELSIF TG_TABLE_NAME = 'ticketing_seat_reservations' THEN
    target := NEW.hold_id;
  ELSE
    RAISE EXCEPTION 'unexpected_seat_count_trigger_table';
  END IF;
  SELECT h.quantity, h.session_id, h.event_id, h.client_id, h.brand_id, h.status
    INTO qty, main_session, event_key, client_key, brand_key, hold_state
    FROM public.ticketing_holds h WHERE h.id = target;
  IF qty IS NULL THEN RETURN NULL; END IF;
  SELECT CASE WHEN bool_or(s.seating_plan_id IS NOT NULL) THEN count(*) FILTER (WHERE s.seating_plan_id IS NOT NULL)::int ELSE 0 END
    INTO expected
    FROM (
      SELECT main_session AS session_id
      UNION
      SELECT p.session_id FROM public.ticketing_hold_pass_seats p
       WHERE p.hold_id = target AND p.client_id = client_key AND p.brand_id = brand_key
    ) hs
    JOIN public.ticketing_sessions s ON s.id = hs.session_id
   WHERE s.event_id = event_key AND s.client_id = client_key AND s.brand_id = brand_key;
  IF hold_state = 'active' THEN
    expected := expected * qty;
  ELSIF hold_state = 'converted' THEN
    SELECT count(*)::int INTO valid_tickets FROM public.ticketing_tickets t
      JOIN public.ticketing_orders o ON o.id=t.order_id AND o.client_id=t.client_id AND o.brand_id=t.brand_id
     WHERE o.hold_id=target AND t.status='valid';
    expected := expected * coalesce(valid_tickets,0);
  ELSE
    expected := 0;
  END IF;
  SELECT count(*)::int INTO actual FROM public.ticketing_seat_reservations r
   WHERE r.hold_id = target AND r.status IN ('held','assigned');
  IF expected <> actual THEN
    RAISE EXCEPTION 'seat_selection_count_mismatch' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION alkao_private.check_hold_seat_count() FROM PUBLIC;
CREATE CONSTRAINT TRIGGER ticketing_holds_seat_count
  AFTER INSERT OR UPDATE ON public.ticketing_holds
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  EXECUTE FUNCTION alkao_private.check_hold_seat_count();
CREATE CONSTRAINT TRIGGER ticketing_seat_reservations_seat_count
  AFTER INSERT OR UPDATE ON public.ticketing_seat_reservations
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  EXECUTE FUNCTION alkao_private.check_hold_seat_count();

-- Existing sessions remain general admission (NULL plan); no data backfill or production writes.
