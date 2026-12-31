use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;

use super::model::{
    AdminListingRow, AdminListingVisibility, ListingAmenity, ListingDetailRow, ListingMediaRow,
    ListingStatus, ListingSummaryRow, ListingType, PriceRate,
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /listings — query params
// ─────────────────────────────────────────────────────────────────────────────

/// Query parameters accepted by `GET /listings` (API contract §4.3).
#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct ListListingsQuery {
    pub owner_id: Option<Uuid>,
    /// Matches the whole city name, ignoring case and accents. Blank is ignored.
    pub city: Option<String>,
    /// Matches the whole neighborhood name, ignoring case and accents. Blank is ignored.
    pub neighborhood: Option<String>,
    /// Repeatable (`type=apartment&type=studio`): keeps listings of any given type.
    #[serde(rename = "type", default)]
    #[param(style = Form, explode)]
    pub listing_types: Vec<ListingType>,
    /// Keeps only listings with this status; without it, both are returned.
    pub status: Option<ListingStatus>,
    pub page: Option<u32>,
    pub per_page: Option<u32>,
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /search — query params
// ─────────────────────────────────────────────────────────────────────────────

/// Query parameters accepted by `GET /search`: the feed filters plus keywords and a price range.
#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct SearchListingsQuery {
    /// Words to find, ignoring case and accents, with French stemming. Accepts
    /// `"exact phrase"`, `OR` and `-excluded`. Blank is ignored; at most 100 characters.
    pub q: Option<String>,
    pub owner_id: Option<Uuid>,
    /// Matches the whole city name, ignoring case and accents. Blank is ignored.
    pub city: Option<String>,
    /// Matches the whole neighborhood name, ignoring case and accents. Blank is ignored.
    pub neighborhood: Option<String>,
    /// Repeatable (`type=apartment&type=studio`): keeps listings of any given type.
    #[serde(rename = "type", default)]
    #[param(style = Form, explode)]
    pub listing_types: Vec<ListingType>,
    /// Keeps only listings with this status; without it, both are returned.
    pub status: Option<ListingStatus>,
    /// Keeps nightly (furnished) or monthly listings; without it, both are returned.
    /// Set it with a price range, since the two kinds of price are not comparable.
    #[param(inline)]
    pub rate: Option<PriceRate>,
    /// Lowest price in whole XAF, inclusive. 0 or more.
    pub price_min: Option<i64>,
    /// Highest price in whole XAF, inclusive. 0 or more, and not below `price_min`.
    pub price_max: Option<i64>,
    pub page: Option<u32>,
    pub per_page: Option<u32>,
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /users/me/listings — query params
// ─────────────────────────────────────────────────────────────────────────────

/// Pagination for `GET /users/me/listings`. The owner is always the caller.
#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct OwnerListingsQuery {
    pub page: Option<u32>,
    pub per_page: Option<u32>,
}

// ─────────────────────────────────────────────────────────────────────────────
// POST /listings, PUT /listings/:id — request body
// ─────────────────────────────────────────────────────────────────────────────

/// Body of `POST /listings` and `PUT /listings/:id`. Every field is optional at
/// the serde level so a missing one is reported as a `422` field error rather
/// than a `400`; the schema still marks the required ones. `owner_id`, `status`
/// and `published_at` in the body are ignored.
#[derive(Debug, Deserialize, ToSchema)]
pub struct ListingRequest {
    /// 5 to 120 characters after trimming.
    #[schema(required = true)]
    pub title: Option<String>,
    /// 20 to 2,000 characters after trimming.
    #[schema(required = true)]
    pub description: Option<String>,
    #[serde(rename = "type")]
    #[schema(required = true, value_type = ListingType)]
    pub listing_type: Option<String>,
    /// Whole XAF, 1 to 9,999,999,999.
    #[schema(required = true)]
    pub price: Option<i64>,
    #[schema(required = true)]
    pub city: Option<String>,
    #[schema(required = true)]
    pub neighborhood: Option<String>,
    /// 1 to 100,000.
    pub surface_m2: Option<i64>,
    /// 0 to 100.
    pub rooms: Option<i64>,
    /// 0 to 50.
    pub bedrooms: Option<i64>,
    /// 0 to 50.
    pub living_rooms: Option<i64>,
    /// 0 to 50.
    pub showers: Option<i64>,
    /// 0 to 50.
    pub kitchens: Option<i64>,
    /// Absent means none; duplicates are dropped.
    #[schema(value_type = Option<Vec<ListingAmenity>>)]
    pub amenities: Option<Vec<String>>,
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared nested shapes
// ─────────────────────────────────────────────────────────────────────────────

/// Owner info as embedded in a listing summary (no avatar, no phone).
#[derive(Debug, Serialize, ToSchema)]
pub struct OwnerSummaryDto {
    pub id: Uuid,
    pub first_name: Option<String>,
    pub last_name: Option<String>,
}

/// Owner info as embedded in a listing detail (adds avatar, still no phone —
/// phone reveal is gated behind `GET /listings/:id/contact`, out of scope here).
#[derive(Debug, Serialize, ToSchema)]
pub struct OwnerDetailDto {
    pub id: Uuid,
    pub first_name: Option<String>,
    pub last_name: Option<String>,
    pub avatar_url: Option<String>,
}

/// One media attachment in a listing detail response.
#[derive(Debug, Serialize, ToSchema)]
pub struct ListingMediaDto {
    pub id: Uuid,
    pub url: String,
    /// At most 800 px on its longest side; `null` on older photos, which show `url`.
    pub card_url: Option<String>,
    pub is_cover: bool,
    pub position: i16,
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /listings, GET /users/me/listings — response item
// ─────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Serialize, ToSchema)]
pub struct ListingSummaryDto {
    pub id: Uuid,
    pub title: String,
    #[serde(rename = "type")]
    pub listing_type: ListingType,
    pub status: ListingStatus,
    pub city: String,
    pub neighborhood: Option<String>,
    pub price: f64,
    pub surface_m2: Option<i32>,
    pub bedrooms: Option<i32>,
    pub amenities: Vec<ListingAmenity>,
    pub cover_photo_url: Option<String>,
    /// Card version of the cover; `null` on older photos, which show `cover_photo_url`.
    pub cover_card_url: Option<String>,
    /// ISO 8601 UTC, or `null` for a draft. Never `null` in the public feed.
    pub published_at: Option<String>,
    pub owner: OwnerSummaryDto,
}

impl From<ListingSummaryRow> for ListingSummaryDto {
    fn from(row: ListingSummaryRow) -> Self {
        Self {
            id: row.id,
            title: row.title,
            listing_type: row.listing_type,
            status: row.status,
            city: row.city,
            neighborhood: row.neighborhood,
            price: row.price,
            surface_m2: row.surface_m2,
            bedrooms: row.bedrooms,
            amenities: row.amenities,
            cover_photo_url: row.cover_photo_url,
            cover_card_url: row.cover_card_url,
            published_at: row.published_at,
            owner: OwnerSummaryDto {
                id: row.owner_id,
                first_name: row.owner_first_name,
                last_name: row.owner_last_name,
            },
        }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /listings/:id — response
// ─────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Serialize, ToSchema)]
pub struct ListingDetailDto {
    pub id: Uuid,
    pub title: String,
    pub description: String,
    #[serde(rename = "type")]
    pub listing_type: ListingType,
    pub status: ListingStatus,
    pub city: String,
    pub neighborhood: Option<String>,
    pub price: f64,
    pub surface_m2: Option<i32>,
    /// Set on listings created before the per-room counts below.
    pub rooms: Option<i32>,
    pub bedrooms: Option<i32>,
    pub living_rooms: Option<i32>,
    pub showers: Option<i32>,
    pub kitchens: Option<i32>,
    pub amenities: Vec<ListingAmenity>,
    pub media: Vec<ListingMediaDto>,
    pub owner: OwnerDetailDto,
    pub created_at: String,
    /// ISO 8601 UTC, or `null` for a draft.
    pub published_at: Option<String>,
}

impl From<ListingMediaRow> for ListingMediaDto {
    fn from(row: ListingMediaRow) -> Self {
        Self {
            id: row.id,
            url: row.url,
            card_url: row.card_url,
            is_cover: row.is_cover,
            position: row.position,
        }
    }
}

impl ListingDetailDto {
    pub fn from_row_and_media(row: ListingDetailRow, media: Vec<ListingMediaRow>) -> Self {
        Self {
            id: row.id,
            title: row.title,
            description: row.description,
            listing_type: row.listing_type,
            status: row.status,
            city: row.city,
            neighborhood: row.neighborhood,
            price: row.price,
            surface_m2: row.surface_m2,
            rooms: row.rooms,
            bedrooms: row.bedrooms,
            living_rooms: row.living_rooms,
            showers: row.showers,
            kitchens: row.kitchens,
            amenities: row.amenities,
            media: media.into_iter().map(ListingMediaDto::from).collect(),
            owner: OwnerDetailDto {
                id: row.owner_id,
                first_name: row.owner_first_name,
                last_name: row.owner_last_name,
                avatar_url: row.owner_avatar_url,
            },
            created_at: row.created_at,
            published_at: row.published_at,
        }
    }
}

/// Envelope for `GET /listings/:id`, `POST /listings` and `PUT /listings/:id` — single-object `{ "data": {...} }`,
/// distinct from the paginated list envelope used by `GET /listings`.
#[derive(Debug, Serialize, ToSchema)]
pub struct ListingDetailResponse {
    pub data: ListingDetailDto,
}

// ─────────────────────────────────────────────────────────────────────────────
// PATCH /listings/:id/status
// ─────────────────────────────────────────────────────────────────────────────

/// Body of `PATCH /listings/:id/status`. `status` is read as a string so a
/// missing or unknown label is reported as a `422` field error, not a `400`.
#[derive(Debug, Deserialize, ToSchema)]
pub struct ListingStatusRequest {
    #[schema(required = true, value_type = ListingStatus)]
    pub status: Option<String>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct ListingStatusDto {
    pub id: Uuid,
    pub status: ListingStatus,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct ListingStatusResponse {
    pub data: ListingStatusDto,
}

// ─────────────────────────────────────────────────────────────────────────────
// GET, DELETE /admin/listings
// ─────────────────────────────────────────────────────────────────────────────

/// Filters accepted by `GET /admin/listings`; they combine.
#[derive(Debug, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct AdminListingsQuery {
    pub status: Option<ListingStatus>,
    pub visibility: Option<AdminListingVisibility>,
    /// An unknown owner gives an empty page.
    pub owner_id: Option<Uuid>,
    /// Matches the title, the city, or the owner's name or email, ignoring case and accents.
    pub q: Option<String>,
    pub page: Option<u32>,
    pub per_page: Option<u32>,
}

/// Owner info as the back office sees it: adds the email, still no phone.
#[derive(Debug, Serialize, ToSchema)]
pub struct AdminListingOwnerDto {
    pub id: Uuid,
    pub first_name: Option<String>,
    pub last_name: Option<String>,
    pub email: String,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct AdminListingDto {
    pub id: Uuid,
    pub title: String,
    #[serde(rename = "type")]
    pub listing_type: ListingType,
    pub city: String,
    pub neighborhood: Option<String>,
    pub price: f64,
    pub status: ListingStatus,
    pub visibility: AdminListingVisibility,
    /// ISO 8601 UTC, or `null` for a draft.
    pub published_at: Option<String>,
    pub created_at: String,
    pub owner: AdminListingOwnerDto,
}

impl AdminListingDto {
    pub fn from_row_and_visibility(
        row: AdminListingRow,
        visibility: AdminListingVisibility,
    ) -> Self {
        Self {
            id: row.id,
            title: row.title,
            listing_type: row.listing_type,
            city: row.city,
            neighborhood: row.neighborhood,
            price: row.price,
            status: row.status,
            visibility,
            published_at: row.published_at,
            created_at: row.created_at,
            owner: AdminListingOwnerDto {
                id: row.owner_id,
                first_name: row.owner_first_name,
                last_name: row.owner_last_name,
                email: row.owner_email,
            },
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_admin_item_nests_the_owner_and_carries_no_description_or_photo() {
        let row = AdminListingRow {
            id: Uuid::from_u128(1),
            title: "Studio meublé Plateau".into(),
            listing_type: ListingType::Studio,
            status: ListingStatus::Unavailable,
            city: "Dakar".into(),
            neighborhood: None,
            price: 150_000.0,
            published_at: None,
            created_at: "2026-10-01T08:30:00Z".into(),
            has_photo: false,
            is_public: false,
            owner_id: Uuid::from_u128(2),
            owner_first_name: Some("Awa".into()),
            owner_last_name: Some("Diop".into()),
            owner_email: "awa@example.com".into(),
        };

        let json = serde_json::to_value(AdminListingDto::from_row_and_visibility(
            row,
            AdminListingVisibility::Draft,
        ))
        .expect("admin item serializes");

        assert_eq!(
            json["owner"],
            serde_json::json!({
                "id": Uuid::from_u128(2),
                "first_name": "Awa",
                "last_name": "Diop",
                "email": "awa@example.com",
            })
        );
        assert_eq!(json["visibility"], "draft");
        assert_eq!(json["type"], "studio");
        for key in ["description", "cover_photo_url", "media", "has_photo"] {
            assert!(json.get(key).is_none(), "{key}");
        }
    }

    fn summary_row(published_at: Option<String>) -> ListingSummaryRow {
        ListingSummaryRow {
            id: Uuid::from_u128(1),
            title: "Studio meublé Plateau".into(),
            listing_type: ListingType::Studio,
            status: ListingStatus::Available,
            city: "Dakar".into(),
            neighborhood: Some("Plateau".into()),
            price: 150_000.0,
            surface_m2: Some(35),
            bedrooms: Some(1),
            amenities: vec![ListingAmenity::Furnished],
            cover_photo_url: None,
            cover_card_url: None,
            published_at,
            owner_id: Uuid::from_u128(2),
            owner_first_name: None,
            owner_last_name: None,
        }
    }

    #[test]
    fn a_draft_summary_serializes_published_at_as_null() {
        let json = serde_json::to_value(ListingSummaryDto::from(summary_row(None)))
            .expect("summary serializes");
        assert_eq!(json.get("published_at"), Some(&serde_json::Value::Null));
    }

    #[test]
    fn a_published_summary_keeps_its_published_at() {
        let published_at = "2026-10-01T08:30:00Z".to_string();
        let dto = ListingSummaryDto::from(summary_row(Some(published_at.clone())));
        assert_eq!(dto.published_at, Some(published_at));
    }
}
