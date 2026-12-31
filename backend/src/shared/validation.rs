//! Field validation shared across modules: profile names (`/auth/register`,
//! `PUT /users/me`) fail fast with a `400` and phones with a `422`; multi-field
//! request bodies use [`FieldErrors`] to report every violation at once as a `422`.

use std::ops::RangeInclusive;

use crate::shared::errors::{AppError, FieldError};

pub const MAX_NAME_LENGTH: usize = 100;
pub const MAX_ADMIN_NOTE_LENGTH: usize = 1000;

/// Single-line fields hold no control character at all: NUL would make
/// Postgres fail the write with a 500, and line breaks have no place in a name.
fn reject_control_chars(value: &str, field: &str) -> Result<(), AppError> {
    if value.chars().any(char::is_control) {
        return Err(AppError::BadRequest(format!(
            "{field} contains an invalid character."
        )));
    }
    Ok(())
}

/// Trims and rejects an empty, over-long or control-character mandatory name field.
pub fn required_name<'a>(raw: &'a str, field: &str) -> Result<&'a str, AppError> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(AppError::BadRequest(format!("{field} is required.")));
    }
    if trimmed.chars().count() > MAX_NAME_LENGTH {
        return Err(AppError::BadRequest(format!(
            "{field} must be at most {MAX_NAME_LENGTH} characters."
        )));
    }
    reject_control_chars(trimmed, field)?;
    Ok(trimmed)
}

/// Same bound as [`required_name`], but absent or blank is `None`, not an error.
pub fn optional_name<'a>(raw: Option<&'a str>, field: &str) -> Result<Option<&'a str>, AppError> {
    match raw.map(str::trim) {
        None | Some("") => Ok(None),
        Some(value) => required_name(value, field).map(Some),
    }
}

/// Strips all whitespace and accepts only a Cameroon number:
/// `+237`, then 9 digits starting with 2 or 6.
fn normalize_phone(raw: &str) -> Option<String> {
    let phone: String = raw.split_whitespace().collect();
    let national = phone.strip_prefix("+237")?.as_bytes();
    let is_valid = national.len() == 9
        && matches!(national[0], b'2' | b'6')
        && national.iter().all(u8::is_ascii_digit);
    is_valid.then_some(phone)
}

fn phone_error(field: &'static str, message: String) -> AppError {
    AppError::Validation(vec![FieldError { field, message }])
}

/// Returns the number without whitespace; a blank or non-Cameroon value is a `422` on `field`.
pub fn required_phone(raw: &str, field: &'static str) -> Result<String, AppError> {
    if raw.trim().is_empty() {
        return Err(phone_error(field, format!("{field} is required.")));
    }
    normalize_phone(raw).ok_or_else(|| {
        phone_error(
            field,
            format!("{field} must be a Cameroon number: +237 then 9 digits starting with 2 or 6."),
        )
    })
}

/// Same rule as [`required_phone`], but absent or blank is `None`, not an error.
pub fn optional_phone(raw: Option<&str>, field: &'static str) -> Result<Option<String>, AppError> {
    match raw {
        Some(value) if !value.trim().is_empty() => required_phone(value, field).map(Some),
        _ => Ok(None),
    }
}

/// Trims a freeform admin note; absent or blank is `None`. Over-length, or a
/// control character other than a line break or tab, is an error.
pub fn optional_note<'a>(raw: Option<&'a str>, field: &str) -> Result<Option<&'a str>, AppError> {
    match raw.map(str::trim) {
        None | Some("") => Ok(None),
        Some(value) if value.chars().count() > MAX_ADMIN_NOTE_LENGTH => Err(AppError::BadRequest(
            format!("{field} must be at most {MAX_ADMIN_NOTE_LENGTH} characters."),
        )),
        Some(value)
            if value
                .chars()
                .any(|c| c.is_control() && !matches!(c, '\n' | '\r' | '\t')) =>
        {
            Err(AppError::BadRequest(format!(
                "{field} contains an invalid character."
            )))
        }
        Some(value) => Ok(Some(value)),
    }
}

/// Longest address an SMTP path can carry (RFC 5321 §4.5.3.1.3).
pub const MAX_EMAIL_LENGTH: usize = 254;

/// Canonical email (trimmed, lowercase), or `None` if invalid. Every lookup
/// and cache key goes through it. ASCII only, so Rust's lowercase matches
/// Postgres `lower()`, which `users_email_canonical` relies on.
pub fn normalize_email(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.len() > MAX_EMAIL_LENGTH || !trimmed.is_ascii() {
        return None;
    }
    trimmed.parse::<lettre::Address>().ok()?;
    Some(trimmed.to_ascii_lowercase())
}

/// Postgres rejects NUL in text values, so callers reject it before any query runs.
const NUL: char = '\0';

/// Trims and collapses every run of Unicode whitespace to a single space.
/// Stored place names and feed filters both go through it, so they compare equal.
pub fn normalize_place_name(raw: &str) -> String {
    raw.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Normalizes a place filter from a query string; empty after normalization is `None`.
/// A NUL is a 400: Postgres would reject the bound value, and no stored name has one.
pub fn place_filter(field: &str, raw: Option<String>) -> Result<Option<String>, AppError> {
    let Some(raw) = raw else {
        return Ok(None);
    };
    if raw.contains(NUL) {
        return Err(AppError::InvalidQueryParam(format!(
            "{field} must not contain a NUL character."
        )));
    }
    let normalized = normalize_place_name(&raw);
    Ok((!normalized.is_empty()).then_some(normalized))
}

const MAX_KEYWORD_LENGTH: usize = 100;

/// Trims the search text `q`; empty after trimming is `None`. Over-long text or a NUL is a 400.
pub fn keyword_filter(raw: Option<String>) -> Result<Option<String>, AppError> {
    let Some(raw) = raw else {
        return Ok(None);
    };
    if raw.contains(NUL) {
        return Err(AppError::InvalidQueryParam(
            "q must not contain a NUL character.".to_owned(),
        ));
    }
    let trimmed = raw.trim();
    if trimmed.chars().count() > MAX_KEYWORD_LENGTH {
        return Err(AppError::InvalidQueryParam(format!(
            "q must be at most {MAX_KEYWORD_LENGTH} characters."
        )));
    }
    Ok((!trimmed.is_empty()).then(|| trimmed.to_owned()))
}

/// Accumulates rule violations across fields so a request is answered with
/// every offending field at once. Each check returns the accepted value, or
/// `None` after recording the error.
#[derive(Debug, Default)]
pub struct FieldErrors(Vec<FieldError>);

impl FieldErrors {
    pub fn push(&mut self, field: &'static str, message: impl Into<String>) {
        self.0.push(FieldError {
            field,
            message: message.into(),
        });
    }

    /// Trims, then checks the length in characters against `length`.
    pub fn required_text(
        &mut self,
        field: &'static str,
        raw: Option<String>,
        length: RangeInclusive<usize>,
    ) -> Option<String> {
        let Some(raw) = raw else {
            self.push(field, format!("{field} is required."));
            return None;
        };
        let trimmed = raw.trim();
        if !length.contains(&trimmed.chars().count()) {
            self.push(
                field,
                format!(
                    "{field} must be between {} and {} characters.",
                    length.start(),
                    length.end()
                ),
            );
            return None;
        }
        if trimmed.contains(NUL) {
            self.push(field, format!("{field} contains an invalid character."));
            return None;
        }
        Some(trimmed.to_owned())
    }

    /// Normalizes with [`normalize_place_name`], then rejects an empty or
    /// over-long value.
    pub fn required_place_name(
        &mut self,
        field: &'static str,
        raw: Option<String>,
        max_length: usize,
    ) -> Option<String> {
        let Some(raw) = raw else {
            self.push(field, format!("{field} is required."));
            return None;
        };
        let normalized = normalize_place_name(&raw);
        if normalized.is_empty() || normalized.chars().count() > max_length {
            self.push(
                field,
                format!("{field} must be between 1 and {max_length} characters."),
            );
            return None;
        }
        if normalized.contains(NUL) {
            self.push(field, format!("{field} contains an invalid character."));
            return None;
        }
        Some(normalized)
    }

    pub fn required_int(
        &mut self,
        field: &'static str,
        raw: Option<i64>,
        range: RangeInclusive<i64>,
    ) -> Option<i64> {
        let Some(value) = raw else {
            self.push(field, format!("{field} is required."));
            return None;
        };
        self.check_int_range(field, value, range)
    }

    /// Absent is accepted as `None`; a present value must be within `range`.
    pub fn optional_int(
        &mut self,
        field: &'static str,
        raw: Option<i64>,
        range: RangeInclusive<i64>,
    ) -> Option<i64> {
        self.check_int_range(field, raw?, range)
    }

    fn check_int_range(
        &mut self,
        field: &'static str,
        value: i64,
        range: RangeInclusive<i64>,
    ) -> Option<i64> {
        if range.contains(&value) {
            return Some(value);
        }
        self.push(
            field,
            format!(
                "{field} must be between {} and {}.",
                range.start(),
                range.end()
            ),
        );
        None
    }

    /// `Err(AppError::Validation)` when at least one violation was recorded.
    pub fn finish(self) -> Result<(), AppError> {
        if self.0.is_empty() {
            Ok(())
        } else {
            Err(AppError::Validation(self.0))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn repeat(count: usize) -> String {
        "é".repeat(count)
    }

    #[test]
    fn required_name_trims_and_accepts_the_upper_bound() {
        assert_eq!(required_name("  Ada  ", "first_name").unwrap(), "Ada");
        let at_bound = repeat(MAX_NAME_LENGTH);
        assert_eq!(required_name(&at_bound, "last_name").unwrap(), at_bound);
    }

    #[test]
    fn required_name_rejects_blank_and_over_length() {
        assert!(matches!(
            required_name("   ", "last_name"),
            Err(AppError::BadRequest(_))
        ));
        assert!(matches!(
            required_name(&repeat(MAX_NAME_LENGTH + 1), "last_name"),
            Err(AppError::BadRequest(_))
        ));
    }

    #[test]
    fn optional_name_treats_absent_and_blank_as_cleared() {
        assert_eq!(optional_name(None, "first_name").unwrap(), None);
        assert_eq!(optional_name(Some("  "), "first_name").unwrap(), None);
        assert_eq!(
            optional_name(Some(" Ada "), "first_name").unwrap(),
            Some("Ada")
        );
    }

    #[test]
    fn optional_name_still_enforces_the_length_bound() {
        assert!(matches!(
            optional_name(Some(&repeat(MAX_NAME_LENGTH + 1)), "first_name"),
            Err(AppError::BadRequest(_))
        ));
    }

    fn rejected_field(result: Result<impl std::fmt::Debug, AppError>) -> &'static str {
        match result {
            Err(AppError::Validation(entries)) if entries.len() == 1 => entries[0].field,
            other => panic!("expected one field error, got {other:?}"),
        }
    }

    #[test]
    fn required_phone_returns_the_number_without_whitespace() {
        for raw in [
            "+237677123456",
            " +237 6 77 12 34 56 ",
            "+237\t233\u{00A0}421010",
        ] {
            let phone = required_phone(raw, "phone").unwrap();
            assert_eq!(phone, raw.split_whitespace().collect::<String>());
            assert_eq!(phone.len(), 13);
        }
    }

    #[test]
    fn required_phone_rejects_anything_but_a_cameroon_number() {
        for raw in [
            "",
            "   ",
            "abc",
            "677123456",
            "+225677123456",
            "00237677123456",
            "+23767712345",
            "+2376771234567",
            "+237577123456",
            "+23767712345a",
            "+237-677123456",
            "+237677123456\0",
            "+2376771234\u{0665}6",
            "+23767712345\u{FF16}",
        ] {
            assert_eq!(
                rejected_field(required_phone(raw, "phone")),
                "phone",
                "{raw:?}"
            );
        }
    }

    #[test]
    fn optional_phone_treats_absent_and_blank_as_cleared_but_checks_a_value() {
        assert_eq!(optional_phone(None, "secondary_phone").unwrap(), None);
        assert_eq!(optional_phone(Some("  "), "secondary_phone").unwrap(), None);
        assert_eq!(
            optional_phone(Some("+237 699 00 11 22"), "secondary_phone").unwrap(),
            Some("+237699001122".to_owned())
        );
        assert_eq!(
            rejected_field(optional_phone(Some("abc"), "secondary_phone")),
            "secondary_phone"
        );
    }

    #[test]
    fn optional_note_treats_absent_and_blank_as_cleared() {
        assert_eq!(optional_note(None, "admin_note").unwrap(), None);
        assert_eq!(optional_note(Some("   "), "admin_note").unwrap(), None);
        assert_eq!(
            optional_note(Some(" Blurry ID photo "), "admin_note").unwrap(),
            Some("Blurry ID photo")
        );
    }

    #[test]
    fn optional_note_accepts_the_upper_bound_and_rejects_over_length() {
        let at_bound = repeat(MAX_ADMIN_NOTE_LENGTH);
        assert_eq!(
            optional_note(Some(&at_bound), "admin_note").unwrap(),
            Some(at_bound.as_str())
        );
        assert!(matches!(
            optional_note(Some(&repeat(MAX_ADMIN_NOTE_LENGTH + 1)), "admin_note"),
            Err(AppError::BadRequest(_))
        ));
    }

    #[test]
    fn normalize_place_name_trims_and_collapses_unicode_whitespace() {
        assert_eq!(normalize_place_name("  Dakar "), "Dakar");
        assert_eq!(normalize_place_name("Plateau   Nord"), "Plateau Nord");
        assert_eq!(
            normalize_place_name("Plateau\t\nNord\u{00A0}Est"),
            "Plateau Nord Est"
        );
        assert_eq!(normalize_place_name(" \t\u{00A0} "), "");
    }

    #[test]
    fn place_filter_ignores_absent_empty_and_whitespace_only_values() {
        assert_eq!(place_filter("city", None).unwrap(), None);
        assert_eq!(place_filter("city", Some(String::new())).unwrap(), None);
        assert_eq!(
            place_filter("city", Some(" \t\u{00A0} ".into())).unwrap(),
            None
        );
    }

    #[test]
    fn place_filter_normalizes_mixed_whitespace() {
        assert_eq!(
            place_filter("neighborhood", Some(" Bonapriso \t\n Nord ".into())).unwrap(),
            Some("Bonapriso Nord".to_owned())
        );
    }

    #[test]
    fn place_filter_rejects_the_nul_character() {
        assert!(matches!(
            place_filter("city", Some("Akwa\0".into())),
            Err(AppError::InvalidQueryParam(_))
        ));
    }

    #[test]
    fn keyword_filter_ignores_absent_empty_and_whitespace_only_values() {
        assert_eq!(keyword_filter(None).unwrap(), None);
        assert_eq!(keyword_filter(Some(String::new())).unwrap(), None);
        assert_eq!(keyword_filter(Some(" \t\u{00A0} ".into())).unwrap(), None);
    }

    #[test]
    fn keyword_filter_trims_the_text() {
        assert_eq!(
            keyword_filter(Some("  villa douala  ".into())).unwrap(),
            Some("villa douala".to_owned())
        );
    }

    #[test]
    fn keyword_filter_counts_characters_not_bytes() {
        let at_limit = "é".repeat(MAX_KEYWORD_LENGTH);
        assert_eq!(
            keyword_filter(Some(at_limit.clone())).unwrap(),
            Some(at_limit)
        );
        assert!(matches!(
            keyword_filter(Some("é".repeat(MAX_KEYWORD_LENGTH + 1))),
            Err(AppError::InvalidQueryParam(_))
        ));
    }

    #[test]
    fn keyword_filter_rejects_the_nul_character() {
        assert!(matches!(
            keyword_filter(Some("villa\0".into())),
            Err(AppError::InvalidQueryParam(_))
        ));
    }

    fn violated_fields(errors: FieldErrors) -> Vec<&'static str> {
        match errors.finish() {
            Err(AppError::Validation(entries)) => {
                entries.into_iter().map(|entry| entry.field).collect()
            }
            other => panic!("expected a validation error, got {other:?}"),
        }
    }

    #[test]
    fn required_text_trims_and_checks_both_bounds() {
        let mut errors = FieldErrors::default();
        assert_eq!(
            errors.required_text("title", Some("  Hello  ".into()), 5..=10),
            Some("Hello".to_owned())
        );
        assert!(errors
            .required_text("title", Some("abcd".into()), 5..=10)
            .is_none());
        assert!(errors
            .required_text("title", Some(repeat(11)), 5..=10)
            .is_none());
        assert!(errors
            .required_text("title", Some(repeat(10)), 5..=10)
            .is_some());
        assert!(errors.required_text("title", None, 5..=10).is_none());
        assert_eq!(violated_fields(errors).len(), 3);
    }

    #[test]
    fn required_text_counts_characters_not_bytes() {
        let mut errors = FieldErrors::default();
        assert!(errors
            .required_text("title", Some(repeat(5)), 5..=5)
            .is_some());
        assert!(errors.finish().is_ok());
    }

    #[test]
    fn required_place_name_normalizes_then_bounds() {
        let mut errors = FieldErrors::default();
        assert_eq!(
            errors.required_place_name("city", Some(" Plateau \t Nord ".into()), 100),
            Some("Plateau Nord".to_owned())
        );
        assert!(errors
            .required_place_name("city", Some(repeat(100)), 100)
            .is_some());
        assert!(errors
            .required_place_name("city", Some("   ".into()), 100)
            .is_none());
        assert!(errors
            .required_place_name("city", Some(repeat(101)), 100)
            .is_none());
        assert!(errors.required_place_name("city", None, 100).is_none());
        assert_eq!(violated_fields(errors).len(), 3);
    }

    #[test]
    fn text_fields_reject_the_nul_character() {
        let mut errors = FieldErrors::default();
        assert!(errors
            .required_text("title", Some("abcde\0".into()), 5..=10)
            .is_none());
        assert!(errors
            .required_place_name("city", Some("Da\0kar".into()), 100)
            .is_none());
        assert_eq!(violated_fields(errors), vec!["title", "city"]);
    }

    #[test]
    fn required_int_accepts_the_bounds_and_rejects_one_past_them() {
        let mut errors = FieldErrors::default();
        assert_eq!(errors.required_int("price", Some(1), 1..=10), Some(1));
        assert_eq!(errors.required_int("price", Some(10), 1..=10), Some(10));
        assert!(errors.required_int("price", Some(0), 1..=10).is_none());
        assert!(errors.required_int("price", Some(11), 1..=10).is_none());
        assert!(errors.required_int("price", None, 1..=10).is_none());
        assert_eq!(violated_fields(errors).len(), 3);
    }

    #[test]
    fn optional_int_accepts_absent_and_bounds_a_present_value() {
        let mut errors = FieldErrors::default();
        assert_eq!(errors.optional_int("rooms", None, 0..=100), None);
        assert_eq!(errors.optional_int("rooms", Some(0), 0..=100), Some(0));
        assert_eq!(errors.optional_int("rooms", Some(100), 0..=100), Some(100));
        assert!(errors.finish().is_ok());

        let mut errors = FieldErrors::default();
        assert!(errors.optional_int("rooms", Some(-1), 0..=100).is_none());
        assert!(errors.optional_int("rooms", Some(101), 0..=100).is_none());
        assert_eq!(violated_fields(errors), vec!["rooms", "rooms"]);
    }

    #[test]
    fn finish_reports_one_entry_per_recorded_violation() {
        assert!(FieldErrors::default().finish().is_ok());

        let mut errors = FieldErrors::default();
        errors.push("type", "type is invalid.");
        errors.required_int("price", None, 1..=10);
        errors.required_text("title", None, 5..=10);
        assert_eq!(violated_fields(errors), vec!["type", "price", "title"]);
    }

    #[test]
    fn single_line_fields_reject_nul_and_line_breaks() {
        for raw in ["a\0b", "a\nb", "a\u{7f}b"] {
            assert!(matches!(
                required_name(raw, "last_name"),
                Err(AppError::BadRequest(_))
            ));
        }
    }

    #[test]
    fn notes_keep_line_breaks_but_reject_nul() {
        assert_eq!(
            optional_note(Some("line one\nline two"), "admin_note").unwrap(),
            Some("line one\nline two")
        );
        assert!(matches!(
            optional_note(Some("a\0b"), "admin_note"),
            Err(AppError::BadRequest(_))
        ));
    }

    #[test]
    fn normalize_email_trims_and_lowercases_every_variant_to_one_form() {
        for raw in ["Ada@Example.CM", " ada@example.cm", "ADA@EXAMPLE.CM\t"] {
            assert_eq!(normalize_email(raw).as_deref(), Some("ada@example.cm"));
        }
    }

    #[test]
    fn normalize_email_rejects_invalid_addresses() {
        for raw in [
            "",
            "   ",
            "not-an-email",
            "a@",
            "@example.cm",
            "a b@example.cm",
        ] {
            assert_eq!(normalize_email(raw), None, "{raw:?} must be rejected");
        }
    }

    #[test]
    fn normalize_email_rejects_non_ascii_and_over_length() {
        assert_eq!(normalize_email("é@exemple.cm"), None);
        let domain = "example.cm";
        let local = "a".repeat(MAX_EMAIL_LENGTH - domain.len());
        assert_eq!(normalize_email(&format!("{local}@{domain}")), None);
    }
}
