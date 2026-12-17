-- Run 148: a signed recipient cancellation is recorded separately from confirmation.
-- Pending requests are cancelled without creating a customer; confirmed requests are opted out.
ALTER TABLE public.ticketing_newsletter_signups
  ADD COLUMN cancelled_at timestamptz;
