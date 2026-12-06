-- Capture the merchant's promised face value on the immutable order line.
-- Existing lines stay NULL: their original face value cannot be reconstructed.
ALTER TABLE public.ticketing_order_lines
  ADD COLUMN voucher_at_checkout boolean,
  ADD COLUMN voucher_face_cents integer,
  ADD CONSTRAINT ticketing_order_lines_voucher_face_ck CHECK (
    voucher_face_cents IS NULL OR (voucher_at_checkout IS TRUE AND voucher_face_cents > 0)
  );

CREATE FUNCTION alkao_private.snapshot_voucher_line() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  SELECT e.voucher AND NEW.kind = 'admission',
         CASE WHEN e.voucher AND NEW.kind = 'admission' THEN tt.value_cents END
    INTO NEW.voucher_at_checkout, NEW.voucher_face_cents
    FROM public.ticketing_events e JOIN public.ticketing_ticket_types tt ON tt.event_id = e.id
   WHERE e.id = NEW.event_id AND tt.id = NEW.ticket_type_id
     AND e.client_id = NEW.client_id AND e.brand_id = NEW.brand_id;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION alkao_private.snapshot_voucher_line() FROM PUBLIC;
CREATE TRIGGER ticketing_snapshot_voucher_line BEFORE INSERT ON public.ticketing_order_lines
  FOR EACH ROW EXECUTE FUNCTION alkao_private.snapshot_voucher_line();
