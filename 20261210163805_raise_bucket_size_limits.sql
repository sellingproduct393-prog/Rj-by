/*
# Raise storage bucket size limits to 500 MB

1. Changes
- Updates the `videos` and `clips` storage buckets so each uploaded object may
  be up to 500 MB (524,288,000 bytes). Previously the buckets used the default
  50 MB (older default varies) limit, which rejected large iPhone videos with
  "The object exceeded the maximum allowed size."

2. Security
- No policy changes. Read/write access is unchanged.
- The 500 MB cap matches the app-level validation limit.

3. Notes
- Chunked/resumable uploads (TUS protocol) still obey this limit.
*/

UPDATE storage.buckets
SET file_size_limit = 524288000
WHERE id IN ('videos', 'clips');
