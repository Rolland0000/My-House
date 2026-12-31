-- Card-sized copy of each listing photo. NULL on photos uploaded before it
-- existed: clients then fall back to the original.

ALTER TABLE listing_media
  ADD COLUMN card_storage_key TEXT,
  ADD COLUMN card_url TEXT;
