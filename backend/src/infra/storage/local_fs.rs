//! `LocalFsStorage` — MVP `StorageProvider` backend writing under `LOCAL_STORAGE_PATH`
//! (TECHNICAL_SPEC_MVP.md §3.1, ARCHITECTURE.md §7.3).
//!
//! Public-prefixed keys (`listings/*`, `avatars/*`) are served directly by nginx from
//! the same volume; `upload()` returns the computed public URL for those. Private keys
//! (`owner-requests/*`) are never exposed statically — `upload()` returns only the
//! storage key, and reading them back requires the authenticated admin document
//! endpoint (`StorageProvider::read`), never the filesystem directly.

use std::path::{Component, Path, PathBuf};

use async_trait::async_trait;
use bytes::Bytes;
use tokio::fs;
use tokio::sync::RwLock;

use crate::shared::errors::AppError;

use super::provider::StorageProvider;

const OWNER_REQUESTS_PREFIX: &str = "owner-requests/";

pub struct LocalFsStorage {
    root: PathBuf,
    public_media_base_url: String,
    /// Uploads share it, pruning takes it alone, so a directory never vanishes mid-write.
    directories: RwLock<()>,
}

impl LocalFsStorage {
    pub fn new(
        local_storage_path: impl Into<PathBuf>,
        public_media_base_url: impl Into<String>,
    ) -> Self {
        Self {
            root: local_storage_path.into(),
            public_media_base_url: public_media_base_url.into(),
            directories: RwLock::new(()),
        }
    }

    /// Resolves `key` to a path under the storage root, rejecting absolute paths and `..` components.
    fn resolve(&self, key: &str) -> Result<PathBuf, AppError> {
        let key_path = Path::new(key);
        if key_path.is_absolute()
            || key_path.components().any(|component| {
                matches!(
                    component,
                    Component::ParentDir | Component::RootDir | Component::Prefix(_)
                )
            })
        {
            return Err(AppError::Storage(format!("invalid storage key: {key}")));
        }
        Ok(self.root.join(key_path))
    }

    /// Removes the directories above `file` that are now empty, keeping the root.
    /// `remove_dir` refuses a directory that still has entries, which ends the walk.
    async fn prune_empty_dirs(&self, file: &Path) {
        let _exclusive = self.directories.write().await;
        for dir in file.ancestors().skip(1) {
            if dir == self.root || !dir.starts_with(&self.root) {
                break;
            }
            match fs::remove_dir(dir).await {
                Ok(()) => {}
                Err(error)
                    if matches!(
                        error.kind(),
                        std::io::ErrorKind::DirectoryNotEmpty | std::io::ErrorKind::NotFound
                    ) =>
                {
                    break;
                }
                Err(error) => {
                    tracing::warn!(%error, path = %dir.display(), "storage: empty directory not pruned");
                    break;
                }
            }
        }
    }

    /// Builds the public URL for a public-prefixed key.
    fn public_url(&self, key: &str) -> String {
        format!(
            "{}/{}",
            self.public_media_base_url.trim_end_matches('/'),
            key.trim_start_matches('/')
        )
    }
}

#[async_trait]
impl StorageProvider for LocalFsStorage {
    async fn upload(
        &self,
        key: &str,
        data: Bytes,
        _content_type: &str,
    ) -> Result<String, AppError> {
        let path = self.resolve(key)?;
        {
            let _shared = self.directories.read().await;
            if let Some(parent) = path.parent() {
                fs::create_dir_all(parent).await?;
            }
            fs::write(&path, &data).await?;
        }

        if key.starts_with(OWNER_REQUESTS_PREFIX) {
            Ok(key.to_string())
        } else {
            Ok(self.public_url(key))
        }
    }

    async fn read(&self, key: &str) -> Result<Bytes, AppError> {
        let path = self.resolve(key)?;
        match fs::read(&path).await {
            Ok(data) => Ok(Bytes::from(data)),
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
                Err(AppError::StorageKeyNotFound(key.to_string()))
            }
            Err(error) => Err(AppError::from(error)),
        }
    }

    async fn delete(&self, key: &str) -> Result<(), AppError> {
        let path = self.resolve(key)?;
        fs::remove_file(&path).await.map_err(|error| {
            if error.kind() == std::io::ErrorKind::NotFound {
                AppError::Storage(format!("cannot delete: key not found: {key}"))
            } else {
                AppError::from(error)
            }
        })?;
        self.prune_empty_dirs(&path).await;
        Ok(())
    }

    async fn presigned_url(
        &self,
        _key: &str,
        _expires_in: std::time::Duration,
    ) -> Result<String, AppError> {
        Err(AppError::Storage(
            "presigned_url is not implemented for LocalFsStorage (MVP)".to_string(),
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn storage(root: &Path) -> LocalFsStorage {
        LocalFsStorage::new(root.to_path_buf(), "http://localhost/media")
    }

    #[tokio::test]
    async fn upload_on_public_prefix_returns_computed_url() {
        let dir = tempdir();
        let store = storage(dir.path());
        let key = "listings/11111111-1111-1111-1111-111111111111/photo.jpg";

        let result = store
            .upload(key, Bytes::from_static(b"data"), "image/jpeg")
            .await
            .expect("upload should succeed");

        assert_eq!(result, format!("http://localhost/media/{key}"));
    }

    #[tokio::test]
    async fn upload_on_owner_requests_prefix_returns_key_only() {
        let dir = tempdir();
        let store = storage(dir.path());
        let key = "owner-requests/22222222-2222-2222-2222-222222222222/id-card.png";

        let result = store
            .upload(key, Bytes::from_static(b"data"), "image/png")
            .await
            .expect("upload should succeed");

        assert_eq!(result, key);
    }

    #[tokio::test]
    async fn read_returns_previously_uploaded_bytes() {
        let dir = tempdir();
        let store = storage(dir.path());
        let key = "avatars/33333333-3333-3333-3333-333333333333/avatar.png";
        store
            .upload(key, Bytes::from_static(b"avatar-bytes"), "image/png")
            .await
            .expect("upload should succeed");

        let data = store.read(key).await.expect("read should succeed");

        assert_eq!(data, Bytes::from_static(b"avatar-bytes"));
    }

    #[tokio::test]
    async fn delete_removes_existing_file() {
        let dir = tempdir();
        let store = storage(dir.path());
        let key = "listings/44444444-4444-4444-4444-444444444444/photo.jpg";
        store
            .upload(key, Bytes::from_static(b"data"), "image/jpeg")
            .await
            .expect("upload should succeed");

        store.delete(key).await.expect("delete should succeed");

        assert!(store.read(key).await.is_err());
    }

    #[tokio::test]
    async fn delete_prunes_emptied_directories_up_to_the_root() {
        let dir = tempdir();
        let store = storage(dir.path());
        let key = "listings/55555555-5555-5555-5555-555555555555/photo.jpg";
        store
            .upload(key, Bytes::from_static(b"data"), "image/jpeg")
            .await
            .expect("upload should succeed");

        store.delete(key).await.expect("delete should succeed");

        assert!(!dir.path().join("listings").exists());
        assert!(dir.path().is_dir());
    }

    #[tokio::test]
    async fn delete_keeps_a_directory_that_still_holds_a_file() {
        let dir = tempdir();
        let store = storage(dir.path());
        let kept = "listings/66666666-6666-6666-6666-666666666666/kept.jpg";
        let removed = "listings/66666666-6666-6666-6666-666666666666/removed.jpg";
        for key in [kept, removed] {
            store
                .upload(key, Bytes::from_static(b"data"), "image/jpeg")
                .await
                .expect("upload should succeed");
        }

        store.delete(removed).await.expect("delete should succeed");

        assert!(dir.path().join(kept).is_file());
    }

    #[tokio::test]
    async fn read_on_missing_key_returns_not_found_not_generic_storage_error() {
        let dir = tempdir();
        let store = storage(dir.path());

        let result = store
            .read("owner-requests/does-not-exist/id-card.jpg")
            .await;

        assert!(matches!(result, Err(AppError::StorageKeyNotFound(_))));
    }

    #[tokio::test]
    async fn delete_on_missing_key_returns_typed_error_not_panic() {
        let dir = tempdir();
        let store = storage(dir.path());

        let result = store.delete("listings/does-not-exist/photo.jpg").await;

        assert!(matches!(result, Err(AppError::Storage(_))));
    }

    #[tokio::test]
    async fn upload_rejects_key_with_parent_dir_component() {
        let dir = tempdir();
        let store = storage(dir.path());

        let result = store
            .upload("../escape.txt", Bytes::from_static(b"data"), "text/plain")
            .await;

        assert!(matches!(result, Err(AppError::Storage(_))));
    }

    #[tokio::test]
    async fn upload_rejects_absolute_key() {
        let dir = tempdir();
        let store = storage(dir.path());

        let result = store
            .upload("/etc/passwd", Bytes::from_static(b"data"), "text/plain")
            .await;

        assert!(matches!(result, Err(AppError::Storage(_))));
    }

    #[tokio::test]
    async fn read_rejects_key_with_parent_dir_component() {
        let dir = tempdir();
        let store = storage(dir.path());

        let result = store.read("listings/../../../etc/passwd").await;

        assert!(matches!(result, Err(AppError::Storage(_))));
    }

    #[tokio::test]
    async fn presigned_url_returns_not_implemented_error() {
        let dir = tempdir();
        let store = storage(dir.path());

        let result = store
            .presigned_url("listings/x/photo.jpg", std::time::Duration::from_secs(60))
            .await;

        assert!(matches!(result, Err(AppError::Storage(_))));
    }

    /// Minimal temp-dir helper (avoids pulling in a `tempfile` dependency for
    /// four lines of test-only cleanup logic).
    struct TempDir(PathBuf);

    impl TempDir {
        fn path(&self) -> &Path {
            &self.0
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    fn tempdir() -> TempDir {
        let dir =
            std::env::temp_dir().join(format!("myhouse-storage-test-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).expect("failed to create temp dir for test");
        TempDir(dir)
    }
}
