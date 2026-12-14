-- ALKAO issue #120: FIFO reserved offers, not just a "seats are back" notification.
-- The feature is code-gated until owner-approved SMTP and production prerequisites are ready.
ALTER TABLE public.ticketing_waitlist
  ADD COLUMN ticket_type_id uuid,
  ADD COLUMN quantity integer NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 1000),
  ADD COLUMN consent_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN offered_at timestamptz,
  ADD COLUMN manage_token_hash text CHECK (manage_token_hash IS NULL OR manage_token_hash ~ '^[0-9a-f]{64}$');

ALTER TABLE public.ticketing_waitlist
  ADD CONSTRAINT ticketing_waitlist_ticket_type_fkey
    FOREIGN KEY (ticket_type_id, event_id, client_id, brand_id)
    REFERENCES public.ticketing_ticket_types (id, event_id, client_id, brand_id) ON DELETE RESTRICT,
  ADD CONSTRAINT ticketing_waitlist_tenant_key UNIQUE (id, event_id, client_id, brand_id);

ALTER TABLE public.ticketing_waitlist
  DROP CONSTRAINT ticketing_waitlist_status_check,
  ADD CONSTRAINT ticketing_waitlist_status_check CHECK (status IN (
    'waiting', 'notified', 'offered', 'accepted', 'declined', 'withdrawn', 'expired', 'failed'
  ));

DROP INDEX public.ticketing_waitlist_waiting_key;
CREATE UNIQUE INDEX ticketing_waitlist_active_key
  ON public.ticketing_waitlist (session_id, email) WHERE status IN ('waiting', 'offered');
CREATE UNIQUE INDEX ticketing_waitlist_manage_token_key
  ON public.ticketing_waitlist (manage_token_hash) WHERE manage_token_hash IS NOT NULL;
CREATE INDEX ticketing_waitlist_fifo_idx
  ON public.ticketing_waitlist (client_id, brand_id, session_id, created_at, id)
  WHERE status = 'waiting';

CREATE TABLE public.ticketing_waitlist_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL,
  brand_id uuid NOT NULL,
  event_id uuid NOT NULL,
  session_id uuid NOT NULL,
  waitlist_id uuid NOT NULL,
  hold_id uuid NOT NULL,
  token_hash text NOT NULL CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  delivery_status text NOT NULL DEFAULT 'pending' CHECK (delivery_status IN ('pending', 'sending', 'sent', 'failed')),
  delivery_attempts integer NOT NULL DEFAULT 0 CHECK (delivery_attempts >= 0),
  delivery_next_attempt_at timestamptz NOT NULL DEFAULT now(),
  delivery_claimed_at timestamptz,
  delivery_last_error text CHECK (delivery_last_error IS NULL OR length(delivery_last_error) <= 500),
  provider_message_id text,
  delivered_at timestamptz,
  status text NOT NULL DEFAULT 'offered'
    CHECK (status IN ('offered', 'accepted', 'declined', 'expired', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  resolved_at timestamptz,
  CONSTRAINT ticketing_waitlist_offers_waitlist_fkey
    FOREIGN KEY (waitlist_id, event_id, client_id, brand_id)
    REFERENCES public.ticketing_waitlist (id, event_id, client_id, brand_id) ON DELETE RESTRICT,
  CONSTRAINT ticketing_waitlist_offers_hold_fkey
    FOREIGN KEY (hold_id, event_id, client_id, brand_id)
    REFERENCES public.ticketing_holds (id, event_id, client_id, brand_id) ON DELETE RESTRICT,
  CONSTRAINT ticketing_waitlist_offers_session_fkey
    FOREIGN KEY (session_id, event_id, client_id, brand_id)
    REFERENCES public.ticketing_sessions (id, event_id, client_id, brand_id) ON DELETE RESTRICT,
  CONSTRAINT ticketing_waitlist_offers_expiry_ck CHECK (expires_at > created_at),
  CONSTRAINT ticketing_waitlist_offers_resolved_ck CHECK ((status = 'offered') = (resolved_at IS NULL)),
  CONSTRAINT ticketing_waitlist_offers_delivery_ck CHECK ((delivery_status = 'sent') = (delivered_at IS NOT NULL))
);
CREATE UNIQUE INDEX ticketing_waitlist_offers_hold_key ON public.ticketing_waitlist_offers (hold_id);
CREATE UNIQUE INDEX ticketing_waitlist_offers_active_waiter_key
  ON public.ticketing_waitlist_offers (waitlist_id) WHERE status = 'offered';
CREATE INDEX ticketing_waitlist_offers_due_idx
  ON public.ticketing_waitlist_offers (expires_at, created_at) WHERE status = 'offered';
CREATE INDEX ticketing_waitlist_offers_delivery_due_idx
  ON public.ticketing_waitlist_offers (delivery_next_attempt_at, created_at)
  WHERE status = 'offered' AND delivery_status IN ('pending', 'sending');
ALTER TABLE public.ticketing_waitlist_offers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ticketing_waitlist_offers FROM PUBLIC, anon, authenticated;

-- At most one outstanding offer per session: expiry/decline advances the FIFO queue.
CREATE UNIQUE INDEX ticketing_waitlist_offers_one_active_session_key
  ON public.ticketing_waitlist_offers (session_id) WHERE status = 'offered';

-- A successful payment, not merely opening checkout, consumes the offer.
CREATE FUNCTION alkao_private.waitlist_offer_paid() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, alkao_private AS $waitlist$
BEGIN
  IF OLD.status = 'pending_payment' AND NEW.status IN ('paid', 'partially_refunded') THEN
    UPDATE public.ticketing_waitlist_offers o
       SET status = 'accepted', resolved_at = now()
      FROM public.ticketing_holds h
     WHERE h.id = NEW.hold_id AND h.client_id = NEW.client_id AND h.brand_id = NEW.brand_id
       AND o.hold_id = h.id AND o.client_id = NEW.client_id AND o.brand_id = NEW.brand_id
       AND o.status = 'offered';
    UPDATE public.ticketing_waitlist w
       SET status = 'accepted'
     WHERE w.id IN (
       SELECT o.waitlist_id FROM public.ticketing_waitlist_offers o
       JOIN public.ticketing_holds h ON h.id = o.hold_id AND h.client_id = o.client_id AND h.brand_id = o.brand_id
       WHERE h.id = NEW.hold_id AND o.client_id = NEW.client_id AND o.brand_id = NEW.brand_id
     ) AND w.status = 'offered';
  END IF;
  RETURN NEW;
END;
$waitlist$;
REVOKE ALL ON FUNCTION alkao_private.waitlist_offer_paid() FROM PUBLIC;
CREATE TRIGGER ticketing_waitlist_offer_paid
  AFTER UPDATE OF status ON public.ticketing_orders
  FOR EACH ROW EXECUTE FUNCTION alkao_private.waitlist_offer_paid();
),
  delivery_status text NOT NULL DEFAULT 'pending' CHECK (delivery_status IN ('pending', 'sending', 'sent', 'failed')),
  delivery_attempts integer NOT NULL DEFAULT 0 CHECK (delivery_attempts >= 0),
  delivery_next_attempt_at timestamptz NOT NULL DEFAULT now(),
  delivery_claimed_at timestamptz,
  delivery_last_error text CHECK (delivery_last_error IS NULL OR length(delivery_last_error) <= 500),
  provider_message_id text,
  delivered_at timestamptz,
  status text NOT NULL DEFAULT 'offered'
    CHECK (status IN ('offered', 'accepted', 'declined', 'expired', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  resolved_at timestamptz,
  CONSTRAINT ticketing_waitlist_offers_waitlist_fkey
    FOREIGN KEY (waitlist_id, event_id, client_id, brand_id)
    REFERENCES public.ticketing_waitlist (id, event_id, client_id, brand_id) ON DELETE RESTRICT,
  CONSTRAINT ticketing_waitlist_offers_hold_fkey
    FOREIGN KEY (hold_id, event_id, client_id, brand_id)
    REFERENCES public.ticketing_holds (id, event_id, client_id, brand_id) ON DELETE RESTRICT,
  CONSTRAINT ticketing_waitlist_offers_session_fkey
    FOREIGN KEY (session_id, event_id, client_id, brand_id)
    REFERENCES public.ticketing_sessions (id, event_id, client_id, brand_id) ON DELETE RESTRICT,
  CONSTRAINT ticketing_waitlist_offers_expiry_ck CHECK (expires_at > created_at),
  CONSTRAINT ticketing_waitlist_offers_resolved_ck CHECK ((status = 'offered') = (resolved_at IS NULL))
);
CREATE UNIQUE INDEX ticketing_waitlist_offers_hold_key ON public.ticketing_waitlist_offers (hold_id);
CREATE UNIQUE INDEX ticketing_waitlist_offers_active_waiter_key
  ON public.ticketing_waitlist_offers (waitlist_id) WHERE status = 'offered';
CREATE INDEX ticketing_waitlist_offers_due_idx
  ON public.ticketing_waitlist_offers (expires_at, created_at) WHERE status = 'offered';
ALTER TABLE public.ticketing_waitlist_offers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ticketing_waitlist_offers FROM PUBLIC, anon, authenticated;

-- At most one outstanding offer per session: expiry/decline advances the FIFO queue.
CREATE UNIQUE INDEX ticketing_waitlist_offers_one_active_session_key
  ON public.ticketing_waitlist_offers (session_id) WHERE status = 'offered';

-- A successful payment, not merely opening checkout, consumes the offer.
CREATE FUNCTION alkao_private.waitlist_offer_paid() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, alkao_private AS $waitlist$
BEGIN
  IF OLD.status = 'pending_payment' AND NEW.status IN ('paid', 'partially_refunded') THEN
    UPDATE public.ticketing_waitlist_offers o
       SET status = 'accepted', resolved_at = now()
      FROM public.ticketing_holds h
     WHERE h.id = NEW.hold_id AND h.client_id = NEW.client_id AND h.brand_id = NEW.brand_id
       AND o.hold_id = h.id AND o.client_id = NEW.client_id AND o.brand_id = NEW.brand_id
       AND o.status = 'offered';
    UPDATE public.ticketing_waitlist w
       SET status = 'accepted'
     WHERE w.id IN (
       SELECT o.waitlist_id FROM public.ticketing_waitlist_offers o
       JOIN public.ticketing_holds h ON h.id = o.hold_id AND h.client_id = o.client_id AND h.brand_id = o.brand_id
       WHERE h.id = NEW.hold_id AND o.client_id = NEW.client_id AND o.brand_id = NEW.brand_id
     ) AND w.status = 'offered';
  END IF;
  RETURN NEW;
END;
$waitlist$;
REVOKE ALL ON FUNCTION alkao_private.waitlist_offer_paid() FROM PUBLIC;
CREATE TRIGGER ticketing_waitlist_offer_paid
  AFTER UPDATE OF status ON public.ticketing_orders
  FOR EACH ROW EXECUTE FUNCTION alkao_private.waitlist_offer_paid();
