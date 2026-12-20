-- Room counts and ticked features, shown on the listing form and detail page.
-- NULL means the owner left the count empty. `rooms` stays for existing listings.
CREATE TYPE listing_amenity AS ENUM ('furnished', 'modern', 'kitchenette', 'fence', 'parking');

ALTER TABLE listings
    ADD COLUMN bedrooms     INTEGER,
    ADD COLUMN living_rooms INTEGER,
    ADD COLUMN showers      INTEGER,
    ADD COLUMN kitchens     INTEGER,
    ADD COLUMN amenities    listing_amenity[] NOT NULL DEFAULT '{}';
