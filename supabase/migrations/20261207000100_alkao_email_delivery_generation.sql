-- Distinguish intentional resends from automatic retries of the same delivery.
ALTER TABLE public.ticketing_email_outbox
  ADD COLUMN delivery_generation integer NOT NULL DEFAULT 0 CHECK (delivery_generation >= 0);
