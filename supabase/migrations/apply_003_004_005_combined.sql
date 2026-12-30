-- ============================================================================
-- Combined Migration (003 + 004 + 005) for MySV
-- Paste this entire script into Supabase Dashboard -> SQL Editor -> Run
-- ============================================================================

-- 1. Migration 003: Attendance Verification Columns & Storage Bucket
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

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'attendance-evidence',
  'attendance-evidence',
  FALSE,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- 2. Migration 004: Leave Rejection Reason Column
ALTER TABLE public.leave_requests
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT;

-- 3. Migration 005: Sales & Daily Settlement Tables
CREATE TABLE IF NOT EXISTS public.branch_sales_targets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sv_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  target_month VARCHAR(7) NOT NULL CHECK (target_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  target_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (target_amount >= 0),
  updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (branch_id, target_month)
);

CREATE TABLE IF NOT EXISTS public.daily_sales_settlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sv_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  settlement_date DATE NOT NULL,
  traffic INTEGER NOT NULL DEFAULT 0 CHECK (traffic >= 0),
  transaction_count INTEGER NOT NULL DEFAULT 0 CHECK (transaction_count >= 0),
  sales_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (sales_amount >= 0),
  notes TEXT,
  submitted_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  submitted_by_name TEXT NOT NULL,
  updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (branch_id, settlement_date)
);

CREATE INDEX IF NOT EXISTS idx_sales_targets_sv_month
  ON public.branch_sales_targets(sv_id, target_month);

CREATE INDEX IF NOT EXISTS idx_sales_settlements_sv_date
  ON public.daily_sales_settlements(sv_id, settlement_date DESC);

CREATE INDEX IF NOT EXISTS idx_sales_settlements_branch_date
  ON public.daily_sales_settlements(branch_id, settlement_date DESC);
