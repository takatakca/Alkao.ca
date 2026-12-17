-- ALKAO: short-lived, versioned offline scanner manifests.
-- A separate revision table avoids coupling gate cache versions to ordinary session updates.

CREATE TABLE public.ticketing_scanner_revisions (
  session_id uuid PRIMARY KEY,
  event_id uuid NOT NULL,
  client_id uuid NOT NULL,
  brand_id uuid NOT NULL,
  revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ticketing_scanner_revisions_session_fkey
    FOREIGN KEY (session_id, event_id, client_id, brand_id)
    REFERENCES public.ticketing_sessions (id, event_id, client_id, brand_id) ON DELETE CASCADE
);
INSERT INTO public.ticketing_scanner_revisions (session_id, event_id, client_id, brand_id, revision)
SELECT id, event_id, client_id, brand_id, 1 FROM public.ticketing_sessions
ON CONFLICT (session_id) DO NOTHING;

ALTER TABLE public.ticketing_scanner_revisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ticketing_scanner_revisions FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION alkao_private.bump_ticketing_scanner_revision(p_session_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  target_event_id uuid;
  target_client_id uuid;
  target_brand_id uuid;
BEGIN
  SELECT event_id, client_id, brand_id
    INTO target_event_id, target_client_id, target_brand_id
    FROM public.ticketing_sessions
   WHERE id = p_session_id;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  INSERT INTO public.ticketing_scanner_revisions
    (session_id, event_id, client_id, brand_id, revision, updated_at)
  VALUES
    (p_session_id, target_event_id, target_client_id, target_brand_id, 1, now())
  ON CONFLICT (session_id) DO UPDATE
    SET revision = public.ticketing_scanner_revisions.revision + 1,
        updated_at = now();
END;
$$;
REVOKE ALL ON FUNCTION alkao_private.bump_ticketing_scanner_revision(uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION alkao_private.ticketing_scanner_revision_session_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.ticketing_scanner_revisions
    (session_id, event_id, client_id, brand_id, revision, updated_at)
  VALUES (NEW.id, NEW.event_id, NEW.client_id, NEW.brand_id, 1, now())
  ON CONFLICT (session_id) DO NOTHING;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION alkao_private.ticketing_scanner_revision_session_insert() FROM PUBLIC;
CREATE TRIGGER ticketing_sessions_scanner_revision_insert
  AFTER INSERT ON public.ticketing_sessions
  FOR EACH ROW EXECUTE FUNCTION alkao_private.ticketing_scanner_revision_session_insert();

CREATE OR REPLACE FUNCTION alkao_private.ticketing_scanner_revision_session_window()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM alkao_private.bump_ticketing_scanner_revision(NEW.id);
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION alkao_private.ticketing_scanner_revision_session_window() FROM PUBLIC;
CREATE TRIGGER ticketing_sessions_scanner_revision_window
  AFTER UPDATE OF starts_at, ends_at ON public.ticketing_sessions
  FOR EACH ROW
  WHEN (OLD.starts_at IS DISTINCT FROM NEW.starts_at OR OLD.ends_at IS DISTINCT FROM NEW.ends_at)
  EXECUTE FUNCTION alkao_private.ticketing_scanner_revision_session_window();

-- A credential affects its own session and any festival-pass sessions that contain it.
CREATE OR REPLACE FUNCTION alkao_private.ticketing_scanner_revision_credential()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  affected_session uuid;
BEGIN
  FOR affected_session IN
    SELECT NEW.session_id
    UNION
    SELECT p.session_id
      FROM public.ticketing_ticket_pass_seats p
     WHERE p.ticket_id = NEW.ticket_id
       AND p.client_id = NEW.client_id
       AND p.brand_id = NEW.brand_id
  LOOP
    PERFORM alkao_private.bump_ticketing_scanner_revision(affected_session);
  END LOOP;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION alkao_private.ticketing_scanner_revision_credential() FROM PUBLIC;
CREATE TRIGGER ticketing_credentials_scanner_revision_insert
  AFTER INSERT ON public.ticketing_credentials
  FOR EACH ROW EXECUTE FUNCTION alkao_private.ticketing_scanner_revision_credential();
CREATE TRIGGER ticketing_credentials_scanner_revision_status
  AFTER UPDATE OF status ON public.ticketing_credentials
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION alkao_private.ticketing_scanner_revision_credential();

-- Pass-seat membership changes which tickets appear in a covered session manifest.
CREATE OR REPLACE FUNCTION alkao_private.ticketing_scanner_revision_pass_seat()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    PERFORM alkao_private.bump_ticketing_scanner_revision(OLD.session_id);
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    IF TG_OP <> 'UPDATE' OR OLD.session_id IS DISTINCT FROM NEW.session_id THEN
      PERFORM alkao_private.bump_ticketing_scanner_revision(NEW.session_id);
    END IF;
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION alkao_private.ticketing_scanner_revision_pass_seat() FROM PUBLIC;
CREATE TRIGGER ticketing_ticket_pass_seats_scanner_revision
  AFTER INSERT OR UPDATE OF session_id OR DELETE ON public.ticketing_ticket_pass_seats
  FOR EACH ROW EXECUTE FUNCTION alkao_private.ticketing_scanner_revision_pass_seat();

-- New admissions change the manifest's admitted list.
CREATE OR REPLACE FUNCTION alkao_private.ticketing_scanner_revision_admission()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM alkao_private.bump_ticketing_scanner_revision(NEW.session_id);
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION alkao_private.ticketing_scanner_revision_admission() FROM PUBLIC;
CREATE TRIGGER ticketing_scans_scanner_revision_admission
  AFTER INSERT ON public.ticketing_scans
  FOR EACH ROW
  WHEN (NEW.result = 'admitted')
  EXECUTE FUNCTION alkao_private.ticketing_scanner_revision_admission();

-- Signing keys are Client-scoped; key rotation/revocation invalidates all of that
-- Client's session manifests. The bump is in the key transaction.
CREATE OR REPLACE FUNCTION alkao_private.ticketing_scanner_revision_client_keys()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  affected_session uuid;
BEGIN
  FOR affected_session IN
    SELECT s.id
      FROM public.ticketing_sessions s
     WHERE s.client_id = NEW.client_id
  LOOP
    PERFORM alkao_private.bump_ticketing_scanner_revision(affected_session);
  END LOOP;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION alkao_private.ticketing_scanner_revision_client_keys() FROM PUBLIC;
CREATE TRIGGER ticketing_credential_keys_scanner_revision_insert
  AFTER INSERT ON public.ticketing_credential_keys
  FOR EACH ROW EXECUTE FUNCTION alkao_private.ticketing_scanner_revision_client_keys();
CREATE TRIGGER ticketing_credential_keys_scanner_revision_status
  AFTER UPDATE OF status ON public.ticketing_credential_keys
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION alkao_private.ticketing_scanner_revision_client_keys();

-- The admission window is derived from the Event and embedded in each session manifest.
CREATE OR REPLACE FUNCTION alkao_private.ticketing_scanner_revision_event_window()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  affected_session uuid;
BEGIN
  FOR affected_session IN
    SELECT s.id
      FROM public.ticketing_sessions s
     WHERE s.event_id = NEW.id
       AND s.client_id = NEW.client_id
       AND s.brand_id = NEW.brand_id
  LOOP
    PERFORM alkao_private.bump_ticketing_scanner_revision(affected_session);
  END LOOP;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION alkao_private.ticketing_scanner_revision_event_window() FROM PUBLIC;
CREATE TRIGGER ticketing_events_scanner_revision_window
  AFTER UPDATE OF admission_opens_before_minutes, admission_closes_after_minutes
  ON public.ticketing_events
  FOR EACH ROW
  WHEN (
    OLD.admission_opens_before_minutes IS DISTINCT FROM NEW.admission_opens_before_minutes
    OR OLD.admission_closes_after_minutes IS DISTINCT FROM NEW.admission_closes_after_minutes
  )
  EXECUTE FUNCTION alkao_private.ticketing_scanner_revision_event_window();

-- Ticket type code/name and the session-change flag are also carried into the
-- scanner manifest (or determine which order options it contains).
CREATE OR REPLACE FUNCTION alkao_private.ticketing_scanner_revision_ticket_type()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  affected_session uuid;
BEGIN
  FOR affected_session IN
    SELECT DISTINCT t.session_id
      FROM public.ticketing_tickets t
     WHERE t.ticket_type_id = NEW.id
       AND t.client_id = NEW.client_id
       AND t.brand_id = NEW.brand_id
    UNION
    SELECT DISTINCT p.session_id
      FROM public.ticketing_ticket_pass_seats p
      JOIN public.ticketing_tickets t
        ON t.id = p.ticket_id
       AND t.client_id = p.client_id
       AND t.brand_id = p.brand_id
     WHERE t.ticket_type_id = NEW.id
       AND t.client_id = NEW.client_id
       AND t.brand_id = NEW.brand_id
    UNION
    SELECT DISTINCT o.session_id
      FROM public.ticketing_order_lines l
      JOIN public.ticketing_orders o
        ON (o.id = l.order_id OR o.exchange_of_order_id = l.order_id)
       AND o.client_id = l.client_id
       AND o.brand_id = l.brand_id
     WHERE l.ticket_type_id = NEW.id
       AND l.client_id = NEW.client_id
       AND l.brand_id = NEW.brand_id
  LOOP
    PERFORM alkao_private.bump_ticketing_scanner_revision(affected_session);
  END LOOP;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION alkao_private.ticketing_scanner_revision_ticket_type() FROM PUBLIC;
CREATE TRIGGER ticketing_ticket_types_scanner_revision
  AFTER UPDATE OF code, name, grants_session_change ON public.ticketing_ticket_types
  FOR EACH ROW
  WHEN (
    OLD.code IS DISTINCT FROM NEW.code
    OR OLD.name IS DISTINCT FROM NEW.name
    OR OLD.grants_session_change IS DISTINCT FROM NEW.grants_session_change
  )
  EXECUTE FUNCTION alkao_private.ticketing_scanner_revision_ticket_type();
