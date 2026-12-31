use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use utoipa::ToSchema;
use uuid::Uuid;

// ─────────────────────────────────────────────────────────────────────────────
// Domain enums — mirror the Postgres `listing_type` / `listing_status` enums.
//
// `sqlx::Type` binds each variant to the matching Postgres enum label so rows
// decode directly into these types (no manual string parsing in the
// repository); `Serialize`/`Deserialize` reuse the same casing for the JSON
// wire format and for `GET /listings` query-param filters.
// ─────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, sqlx::Type, ToSchema)]
#[sqlx(type_name = "listing_type", rename_all = "lowercase")]
#[serde(rename_all = "lowercase")]
pub enum ListingType {
    Apartment,
    Studio,
    House,
    Room,
    Villa,
    Other,
}

impl ListingType {
    /// Parses one of the six lowercase labels; anything else is `None`.
    pub fn from_label(label: &str) -> Option<Self> {
        match label {
            "apartment" => Some(Self::Apartment),
            "studio" => Some(Self::Studio),
            "house" => Some(Self::House),
            "room" => Some(Self::Room),
            "villa" => Some(Self::Villa),
            "other" => Some(Self::Other),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, sqlx::Type, ToSchema)]
#[sqlx(type_name = "listing_status", rename_all = "lowercase")]
#[serde(rename_all = "lowercase")]
pub enum ListingStatus {
    Available,
    Unavailable,
}

impl ListingStatus {
    /// Parses one of the two lowercase labels; anything else is `None`.
    pub fn from_label(label: &str) -> Option<Self> {
        match label {
            "available" => Some(Self::Available),
            "unavailable" => Some(Self::Unavailable),
            _ => None,
        }
    }
}

/// A feature the owner ticks on the listing form, in display order.
#[derive(
    Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize, sqlx::Type, ToSchema,
)]
#[sqlx(type_name = "listing_amenity", rename_all = "lowercase")]
#[serde(rename_all = "lowercase")]
pub enum ListingAmenity {
    Furnished,
    Modern,
    Kitchenette,
    Fence,
    Parking,
}

impl ListingAmenity {
    /// Parses one of the five lowercase labels; anything else is `None`.
    pub fn from_label(label: &str) -> Option<Self> {
        match label {
            "furnished" => Some(Self::Furnished),
            "modern" => Some(Self::Modern),
            "kitchenette" => Some(Self::Kitchenette),
            "fence" => Some(Self::Fence),
            "parking" => Some(Self::Parking),
            _ => None,
        }
    }
}

/// How a listing's price is billed: by the night when it is furnished, by the month otherwise.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum PriceRate {
    Monthly,
    Nightly,
}

/// How the back office labels a listing under the public rule. Derived on each
/// read and never stored, so it has no Postgres enum.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum AdminListingVisibility {
    Draft,
    NoPhoto,
    Public,
    Hidden,
}

// ─────────────────────────────────────────────────────────────────────────────
// Validated input
// ─────────────────────────────────────────────────────────────────────────────

/// The validated, normalized editable fields, shared by creation and edit.
/// Carries no owner: it always comes from the authenticated user.
#[derive(Debug, PartialEq, Eq)]
pub struct ListingFields {
    pub title: String,
    pub description: String,
    pub listing_type: ListingType,
    /// Whole XAF; written to `NUMERIC(12,2)` via a SQL cast.
    pub price: i64,
    pub city: String,
    pub neighborhood: String,
    pub surface_m2: Option<i32>,
    pub rooms: Option<i32>,
    pub bedrooms: Option<i32>,
    pub living_rooms: Option<i32>,
    pub showers: Option<i32>,
    pub kitchens: Option<i32>,
    /// Sorted, without duplicates.
    pub amenities: Vec<ListingAmenity>,
}

// ─────────────────────────────────────────────────────────────────────────────
// Repository rows
//
// Raw shapes returned by SQL queries, kept separate from the DTOs in `dto.rs`
// so the wire format (owner nested, price as f64, …) can evolve independently
// of the flat columns a `SELECT` naturally produces.
// ─────────────────────────────────────────────────────────────────────────────

/// One row of a paginated listings page (`GET /listings`, `GET /users/me/listings`),
/// with the cover photo (if any) and the owner's public name joined.
#[derive(Debug, FromRow)]
pub struct ListingSummaryRow {
    pub id: Uuid,
    pub title: String,
    pub listing_type: ListingType,
    pub status: ListingStatus,
    pub city: String,
    pub neighborhood: Option<String>,
    /// Cast from `NUMERIC(12,2)` to `float8` in SQL — the `sqlx` build here
    /// has neither the `rust_decimal` nor `bigdecimal` feature enabled, and
    /// this is a read-only display value, not an arithmetic one.
    pub price: f64,
    pub surface_m2: Option<i32>,
    pub bedrooms: Option<i32>,
    pub amenities: Vec<ListingAmenity>,
    pub cover_photo_url: Option<String>,
    pub cover_card_url: Option<String>,
    /// `NULL` means draft; formatted the same way as `ListingDetailRow::created_at`.
    pub published_at: Option<String>,
    pub owner_id: Uuid,
    pub owner_first_name: Option<String>,
    pub owner_last_name: Option<String>,
}

/// Full row for `GET /listings/:id`, excluding media (fetched separately via
/// [`ListingMediaRow`] since it's a one-to-many relation).
#[derive(Debug, FromRow)]
pub struct ListingDetailRow {
    pub id: Uuid,
    pub title: String,
    pub description: String,
    pub listing_type: ListingType,
    pub status: ListingStatus,
    pub city: String,
    pub neighborhood: Option<String>,
    pub price: f64,
    pub surface_m2: Option<i32>,
    pub rooms: Option<i32>,
    pub bedrooms: Option<i32>,
    pub living_rooms: Option<i32>,
    pub showers: Option<i32>,
    pub kitchens: Option<i32>,
    pub amenities: Vec<ListingAmenity>,
    /// Pre-formatted as ISO 8601 (`to_char(... , 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`)
    /// in SQL, for the same reason `price` is cast to `float8`: no `chrono`/
    /// `time` feature enabled on `sqlx` in this crate.
    pub created_at: String,
    /// `NULL` means draft; formatted the same way as `created_at`.
    pub published_at: Option<String>,
    /// True when the listing has a cover row; `publish` requires one.
    pub has_photo: bool,
    /// Computed in SQL by the public-visibility rule.
    pub is_public: bool,
    /// Computed in SQL; lets the owner see a listing that isn't public.
    pub owner_is_eligible: bool,
    pub owner_id: Uuid,
    pub owner_first_name: Option<String>,
    pub owner_last_name: Option<String>,
    pub owner_avatar_url: Option<String>,
}

/// One `listing_media` row attached to a listing detail response.
#[derive(Debug, FromRow)]
pub struct ListingMediaRow {
    pub id: Uuid,
    pub url: String,
    pub card_url: Option<String>,
    pub is_cover: bool,
    pub position: i16,
    /// Upload time in microseconds since the Unix epoch; breaks position ties.
    pub created_at_micros: i64,
}

/// One row of the back-office listing table. It has no description or photo URL
/// column, so neither can reach the response.
#[derive(Debug, FromRow)]
pub struct AdminListingRow {
    pub id: Uuid,
    pub title: String,
    pub listing_type: ListingType,
    pub status: ListingStatus,
    pub city: String,
    pub neighborhood: Option<String>,
    pub price: f64,
    pub published_at: Option<String>,
    pub created_at: String,
    pub has_photo: bool,
    pub is_public: bool,
    pub owner_id: Uuid,
    pub owner_first_name: Option<String>,
    pub owner_last_name: Option<String>,
    pub owner_email: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn admin_visibility_uses_snake_case_labels() {
        for (visibility, label) in [
            (AdminListingVisibility::Draft, "draft"),
            (AdminListingVisibility::NoPhoto, "no_photo"),
            (AdminListingVisibility::Public, "public"),
            (AdminListingVisibility::Hidden, "hidden"),
        ] {
            assert_eq!(
                serde_json::to_value(visibility).expect("visibility serializes"),
                label
            );
            assert_eq!(
                serde_json::from_value::<AdminListingVisibility>(label.into())
                    .expect("known label"),
                visibility
            );
        }
    }

    #[test]
    fn an_unknown_admin_visibility_is_rejected() {
        for label in ["noPhoto", "Public", "archived"] {
            assert!(serde_json::from_value::<AdminListingVisibility>(label.into()).is_err());
        }
    }
}
