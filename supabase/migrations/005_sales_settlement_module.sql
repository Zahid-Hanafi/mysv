-- Migration 005: Sales & Daily Settlement Module
-- Run in Supabase SQL Editor if you want dedicated SQL tables in public schema.
-- Note: The Next.js API routes also automatically persist to a private Supabase Storage ledger
-- until this migration is executed, so the module works immediately with zero manual setup.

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
