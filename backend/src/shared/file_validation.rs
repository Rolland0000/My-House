//! Magic-byte file validation, shared by every upload path (avatars, listing
//! photos, owner-request documents).
//!
//! The declared `Content-Type` and the client filename are never inputs here:
//! the format is read from the bytes themselves, and the extension handed back
//! to the storage key builders comes from that detection alone.

use crate::shared::errors::AppError;

/// Upper bound for image uploads.
pub const MAX_IMAGE_SIZE_BYTES: usize = 5 * 1024 * 1024;

/// Upper bound for PDF uploads (identity documents).
pub const MAX_PDF_SIZE_BYTES: usize = 3 * 1024 * 1024;

/// Headroom for multipart part headers and boundaries on top of the file
/// budget itself, so a file at exactly the limit still gets through.
pub const MULTIPART_OVERHEAD_BYTES: usize = 16 * 1024;

/// Request body limit for a single-image multipart upload. Axum's 2 MB
/// default would otherwise reject a valid 5 MB image.
pub const SINGLE_IMAGE_BODY_LIMIT_BYTES: usize = MAX_IMAGE_SIZE_BYTES + MULTIPART_OVERHEAD_BYTES;

/// Accepted image formats, as `(detected mime, canonical extension)`.
const ALLOWED_IMAGE_TYPES: [(&str, &str); 3] = [
    ("image/jpeg", "jpg"),
    ("image/png", "png"),
    ("image/webp", "webp"),
];

const PDF_TYPE: (&str, &str) = ("application/pdf", "pdf");

/// The canonical extension of an accepted type, `None` for any other.
pub fn extension_for(content_type: &str) -> Option<&'static str> {
    ALLOWED_IMAGE_TYPES
        .iter()
        .chain([&PDF_TYPE])
        .find(|(mime, _)| *mime == content_type)
        .map(|&(_, extension)| extension)
}

/// A payload whose format was identified from its own magic bytes.
pub struct ValidatedFile {
    pub extension: &'static str,
    pub content_type: &'static str,
}

/// Accepts `bytes` only if it is a non-empty, within-budget JPEG, PNG or WebP.
///
/// Size and format fail with distinct errors: callers past the route's body
/// limit still land on a 413 rather than a misleading format error.
pub fn validate_image(bytes: &[u8], max_size_bytes: usize) -> Result<ValidatedFile, AppError> {
    if bytes.is_empty() {
        return Err(AppError::InvalidFile);
    }
    if bytes.len() > max_size_bytes {
        return Err(AppError::PayloadTooLarge);
    }

    let detected = infer::get(bytes).ok_or(AppError::InvalidFile)?;

    ALLOWED_IMAGE_TYPES
        .iter()
        .find(|(mime, _)| *mime == detected.mime_type())
        .map(|&(content_type, extension)| ValidatedFile {
            extension,
            content_type,
        })
        .ok_or(AppError::InvalidFile)
}

/// Accepts `bytes` only if it is a non-empty, within-budget PDF, verified by
/// magic bytes the same way [`validate_image`] verifies images.
pub fn validate_pdf(bytes: &[u8], max_size_bytes: usize) -> Result<ValidatedFile, AppError> {
    if bytes.is_empty() {
        return Err(AppError::InvalidFile);
    }
    if bytes.len() > max_size_bytes {
        return Err(AppError::PayloadTooLarge);
    }

    let detected = infer::get(bytes).ok_or(AppError::InvalidFile)?;
    if detected.mime_type() != PDF_TYPE.0 {
        return Err(AppError::InvalidFile);
    }

    Ok(ValidatedFile {
        extension: PDF_TYPE.1,
        content_type: PDF_TYPE.0,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const JPEG: &[u8] = &[0xFF, 0xD8, 0xFF, 0xE0];
    const PNG: &[u8] = &[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A];
    const WEBP: &[u8] = b"RIFF\0\0\0\0WEBP";
    const PDF: &[u8] = b"%PDF-1.7\n1 0 obj\n";
    const SHELL_SCRIPT: &[u8] = b"#!/bin/sh\nrm -rf /\n";

    #[test]
    fn accepts_supported_image_formats() {
        for (bytes, expected_extension, expected_content_type) in [
            (JPEG, "jpg", "image/jpeg"),
            (PNG, "png", "image/png"),
            (WEBP, "webp", "image/webp"),
        ] {
            let validated = validate_image(bytes, MAX_IMAGE_SIZE_BYTES)
                .unwrap_or_else(|_| panic!("{expected_extension} header should be accepted"));
            assert_eq!(validated.extension, expected_extension);
            assert_eq!(validated.content_type, expected_content_type);
        }
    }

    /// The caller's filename never reaches this function, so a non-image is
    /// rejected no matter what extension it was uploaded under.
    #[test]
    fn rejects_non_image_payloads() {
        for bytes in [PDF, SHELL_SCRIPT] {
            assert!(matches!(
                validate_image(bytes, MAX_IMAGE_SIZE_BYTES),
                Err(AppError::InvalidFile)
            ));
        }
    }

    #[test]
    fn rejects_empty_payload() {
        assert!(matches!(
            validate_image(&[], MAX_IMAGE_SIZE_BYTES),
            Err(AppError::InvalidFile)
        ));
    }

    #[test]
    fn rejects_payload_over_max_size() {
        let mut oversized = PNG.to_vec();
        oversized.resize(MAX_IMAGE_SIZE_BYTES + 1, 0);

        assert!(matches!(
            validate_image(&oversized, MAX_IMAGE_SIZE_BYTES),
            Err(AppError::PayloadTooLarge)
        ));
    }

    #[test]
    fn accepts_pdf() {
        let validated =
            validate_pdf(PDF, MAX_PDF_SIZE_BYTES).expect("PDF header should be accepted");
        assert_eq!(validated.extension, "pdf");
        assert_eq!(validated.content_type, "application/pdf");
    }

    /// A file renamed to look like the expected type is still read by its
    /// magic bytes, not its declared name or extension.
    #[test]
    fn rejects_a_non_pdf_payload() {
        for bytes in [JPEG, SHELL_SCRIPT] {
            assert!(matches!(
                validate_pdf(bytes, MAX_PDF_SIZE_BYTES),
                Err(AppError::InvalidFile)
            ));
        }
    }

    #[test]
    fn rejects_pdf_over_max_size() {
        let mut oversized = PDF.to_vec();
        oversized.resize(MAX_PDF_SIZE_BYTES + 1, 0);

        assert!(matches!(
            validate_pdf(&oversized, MAX_PDF_SIZE_BYTES),
            Err(AppError::PayloadTooLarge)
        ));
    }
}
