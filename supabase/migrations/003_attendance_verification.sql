-- Migration 003: Real-Time GPS, Auto-Address, Live Selfie Evidence & Punctuality Verification
-- Run in Supabase SQL Editor if you wish to promote extended metadata into dedicated native columns.
-- Note: The Next.js API routes also maintain backward-compatible structured metadata automatically.

ALTER TABLE public.attendance_logs
  ADD COLUMN IF NOT EXISTS clock_in_address TEXT,
  ADD COLUMN IF NOT EXISTS clock_out_address TEXT,
  ADD COLUMN IF NOT EXISTS clock_in_photo_url TEXT,
  ADD COLUMN IF NOT EXISTS clock_out_photo_url TEXT,
  ADD COLUMN IF NOT EXISTS clock_in_remark TEXT,
  ADD COLUMN IF NOT EXISTS clock_out_remark TEXT,
  ADD COLUMN IF NOT EXISTS is_late BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS late_minutes INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_early_out BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS early_out_minutes INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sv_review_note TEXT,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

-- Private storage bucket for worker punch-in & punch-out selfie evidence
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'attendance-evidence',
  'attendance-evidence',
  FALSE,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;
