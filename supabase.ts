import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Supabase is not configured');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { persistSession: false },
});

export type VideoStatus = 'uploaded' | 'processing' | 'ready' | 'failed';

export interface VideoRow {
  id: string;
  title: string;
  local_file_key: string;
  size_bytes: number;
  duration_seconds: number | null;
  status: VideoStatus;
  error_message: string | null;
  created_at: string;
}

export interface ClipRow {
  id: string;
  video_id: string;
  label: string;
  kind: 'split' | 'ai';
  duration_seconds: number;
  local_file_key: string;
  size_bytes: number;
  created_at: string;
}

/** Public URL for an object in a bucket. */
export function publicUrl(bucket: 'videos' | 'clips', path: string): string {
  return `${supabaseUrl}/storage/v1/object/public/${bucket}/${path}`;
}
