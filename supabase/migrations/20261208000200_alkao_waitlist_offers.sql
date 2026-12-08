-- ALKAO issue #120: FIFO reserved offers, not just a "seats are back" notification.
-- The feature is code-gated until owner-approved SMTP and production prerequisites are ready.
ALTER TABLE public.ticketing_waitlist
  ADD COLUMN ticket_type_id uuid,
  ADD COLUMN quantity integer NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 1000),
  ADD COLUMN consent_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN offered_at timestamptz;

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
