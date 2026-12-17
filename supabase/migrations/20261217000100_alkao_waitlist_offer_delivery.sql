-- Extend the FIFO schema without rewriting an applied migration.
-- The old sender committed after SMTP and has no durable delivery receipt.
-- Never turn an earlier offer into a fresh pending email by default.
LOCK TABLE public.ticketing_waitlist_offers IN ACCESS EXCLUSIVE MODE;
DO $guard$
BEGIN
  IF EXISTS (SELECT 1 FROM public.ticketing_waitlist_offers) THEN
    RAISE EXCEPTION 'Reconcile existing waitlist offer delivery evidence before enabling the outbox';
  END IF;
END;
$guard$;

ALTER TABLE public.ticketing_waitlist_offers
  ADD COLUMN delivery_status text NOT NULL DEFAULT 'pending' CHECK (delivery_status IN ('pending', 'sending', 'sent', 'failed')),
  ADD COLUMN delivery_attempts integer NOT NULL DEFAULT 0 CHECK (delivery_attempts >= 0),
  ADD COLUMN delivery_next_attempt_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN delivery_claimed_at timestamptz,
  ADD COLUMN delivery_last_error text CHECK (delivery_last_error IS NULL OR length(delivery_last_error) <= 500),
  ADD COLUMN provider_message_id text,
  ADD COLUMN delivered_at timestamptz,
  ADD CONSTRAINT ticketing_waitlist_offers_delivery_ck CHECK ((delivery_status = 'sent') = (delivered_at IS NOT NULL));

CREATE INDEX ticketing_waitlist_offers_delivery_due_idx
  ON public.ticketing_waitlist_offers (delivery_next_attempt_at, created_at)
  WHERE status = 'offered' AND delivery_status IN ('pending', 'sending');
