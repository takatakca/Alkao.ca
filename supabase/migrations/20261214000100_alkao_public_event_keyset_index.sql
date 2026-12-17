-- Run 116: keep tenant-scoped public keyset pages index-backed as the catalogue grows.
CREATE INDEX ticketing_events_public_page_idx
  ON public.ticketing_events (client_id, brand_id, title COLLATE "C", id)
  WHERE status = 'published';
