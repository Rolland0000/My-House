-- Admin password attempts are capped per email and client IP in memory,
-- so the per-account lock columns are no longer read or written.

ALTER TABLE users
  DROP COLUMN failed_login_attempts,
  DROP COLUMN locked_until;
