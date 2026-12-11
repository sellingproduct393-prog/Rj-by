/*
# Make video files device-local (metadata-only database)

1. Plain-English summary
RJ STUDIO no longer uploads video files to Supabase Storage. Videos stay on
the user's device (browser private storage) and FFmpeg processes them there.
The database now stores only lightweight metadata: titles, sizes, durations,
statuses, and clip records. The `storage_path` columns, which previously held
bucket paths, are no longer needed.

2. Changes
- `videos`: adds `local_file_key` (text, not null, default '') — the key of
  the video inside the browser's private storage on the user's device.
- `videos.storage_path` is dropped. Column values were bucket paths only;
  no media data lives in the database so nothing is lost.
- `clips`: same treatment — adds `local_file_key` and drops `storage_path`.

3. Security
- RLS, policies, and grants are unchanged: anon + authenticated CRUD as
  before. The data is metadata only.

4. Notes
- The `videos` and `clips` storage buckets are no longer written by the app.
  They stay in place (no destructive cleanup) but receive no new objects.
*/

ALTER TABLE videos ADD COLUMN IF NOT EXISTS local_file_key text NOT NULL DEFAULT '';
ALTER TABLE clips ADD COLUMN IF NOT EXISTS local_file_key text NOT NULL DEFAULT '';

ALTER TABLE videos DROP COLUMN IF EXISTS storage_path;
ALTER TABLE clips DROP COLUMN IF EXISTS storage_path;
