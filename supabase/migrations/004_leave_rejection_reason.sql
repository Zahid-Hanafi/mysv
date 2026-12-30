-- Migration 004: Add rejection_reason column to public.leave_requests
-- Run in Supabase SQL Editor if you want a dedicated column for supervisor rejection reasons.
-- Note: The Next.js API also maintains backward-compatible fallback storage automatically.

ALTER TABLE public.leave_requests
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
