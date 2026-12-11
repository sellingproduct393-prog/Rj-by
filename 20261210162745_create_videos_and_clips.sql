/*
# RJ STUDIO — videos and clips tables (single-tenant, no sign-in)

1. New Tables
- `videos`: one row per uploaded video.
  - `id` (uuid, primary key) — stable identifier.
  - `title` (text, not null) — original filename or user-provided title.
  - `storage_path` (text, not null) — path to the video file inside the `videos` storage bucket.
  - `size_bytes` (bigint, not null) — original file size in bytes.
  - `duration_seconds` (numeric, nullable) — media duration, filled in after processing.
  - `status` (text, not null, default 'uploaded') — one of: uploaded | processing | ready | failed.
  - `error_message` (text, nullable) — human-readable failure reason, if any.
  - `created_at` (timestamptz, default now()).

- `clips`: one row per produced clip belonging to a video.
  - `id` (uuid, primary key) — stable identifier.
  - `video_id` (uuid, not null) — foreign key to `videos`, cascades on delete.
  - `label` (text, not null) — e.g. "Part 1", "AI Highlight 1".
  - `kind` (text, not null, default 'split') — 'split' | 'ai' (source of the clip).
  - `duration_seconds` (numeric, not null) — clip length in seconds.
  - `storage_path` (text, not null) — path to the rendered clip inside the `clips` storage bucket.
  - `size_bytes` (bigint, not null) — rendered clip size in bytes.
  - `created_at` (timestamptz, default now()).

2. Security
- Enable RLS on both tables.
- Grant SELECT, INSERT, UPDATE, DELETE to `anon` + `authenticated`.
- Owner policies use `USING (true)` / `WITH CHECK (true)` because this is a
  single-tenant, no-sign-in app — all rows are intentionally shared with any
  visitor of this project.

3. Notes
- No auth is used; the frontend talks with the anon key.
- `service_role` also gets full grants for any future server-side jobs.
- Storage buckets (`videos`, `clips`) are managed via Supabase Storage SQL below:
  - bucket rows created via INSERT ... ON CONFLICT (idempotent).
  - storage RLS policies allow anon/authenticated read+write on both buckets.
*/

CREATE TABLE IF NOT EXISTS videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  storage_path text NOT NULL,
  size_bytes bigint NOT NULL,
  duration_seconds numeric,
  status text NOT NULL DEFAULT 'uploaded',
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS clips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id uuid NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  label text NOT NULL,
  kind text NOT NULL DEFAULT 'split',
  duration_seconds numeric NOT NULL,
  storage_path text NOT NULL,
  size_bytes bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS clips_video_id_idx ON clips (video_id);
CREATE INDEX IF NOT EXISTS videos_created_at_idx ON videos (created_at DESC);

ALTER TABLE videos ENABLE ROW LEVEL SECURITY;
ALTER TABLE clips ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON videos TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON clips TO anon, authenticated;

DROP POLICY IF EXISTS "videos_select" ON videos;
CREATE POLICY "videos_select" ON videos FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "videos_insert" ON videos;
CREATE POLICY "videos_insert" ON videos FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "videos_update" ON videos;
CREATE POLICY "videos_update" ON videos FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "videos_delete" ON videos;
CREATE POLICY "videos_delete" ON videos FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "clips_select" ON clips;
CREATE POLICY "clips_select" ON clips FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "clips_insert" ON clips;
CREATE POLICY "clips_insert" ON clips FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "clips_update" ON clips;
CREATE POLICY "clips_update" ON clips FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "clips_delete" ON clips;
CREATE POLICY "clips_delete" ON clips FOR DELETE TO anon, authenticated USING (true);

-- Storage buckets + policies (idempotent)
INSERT INTO storage.buckets (id, name, public)
VALUES ('videos', 'videos', true), ('clips', 'clips', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "rj_videos_read" ON storage.objects;
CREATE POLICY "rj_videos_read" ON storage.objects FOR SELECT TO anon, authenticated
USING (bucket_id IN ('videos','clips'));

DROP POLICY IF EXISTS "rj_videos_write" ON storage.objects;
CREATE POLICY "rj_videos_write" ON storage.objects FOR INSERT TO anon, authenticated
WITH CHECK (bucket_id IN ('videos','clips'));

DROP POLICY IF EXISTS "rj_videos_delete" ON storage.objects;
CREATE POLICY "rj_videos_delete" ON storage.objects FOR DELETE TO anon, authenticated
USING (bucket_id IN ('videos','clips'));
