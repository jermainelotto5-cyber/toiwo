-- Run this once in the Supabase SQL Editor.
-- It prevents two pending/confirmed bookings from overlapping, even if two
-- guests submit at the same time.

CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE bookings
  ADD CONSTRAINT bookings_no_overlapping_dates
  EXCLUDE USING gist (
    property_id WITH =,
    daterange(check_in, check_out, '[)') WITH &&
  );
