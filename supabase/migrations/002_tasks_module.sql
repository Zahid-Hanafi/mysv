-- ============================================================================
-- Migration: 002_tasks_module.sql
-- Description: Task Management & Delegation Module for MySV
-- Allows Supervisors to assign operational tasks (Stock Take, Transfer Out, etc.)
-- to a specific branch or drill down to an individual worker.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sv_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
    assigned_to UUID REFERENCES public.users(id) ON DELETE SET NULL, -- NULL = Assigned to all workers in branch
    title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
    description TEXT,
    category TEXT NOT NULL DEFAULT 'general' CHECK (category IN ('stock_take', 'transfer_out', 'restock', 'cleaning', 'maintenance', 'inspection', 'general')),
    priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'cancelled')),
    due_date TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    completed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_tasks_sv_status ON public.tasks(sv_id, status);
CREATE INDEX IF NOT EXISTS idx_tasks_branch ON public.tasks(branch_id);
CREATE INDEX IF NOT EXISTS idx_tasks_assigned_to ON public.tasks(assigned_to, status);
CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON public.tasks(due_date);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_tasks_updated_at ON public.tasks;
CREATE TRIGGER trg_tasks_updated_at
    BEFORE UPDATE ON public.tasks
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

-- 1. SELECT Policy:
-- - Supervisors can see all tasks they created (sv_id = auth.uid())
-- - Workers can see tasks assigned directly to them (assigned_to = auth.uid())
--   OR branch-wide tasks for their assigned branch (assigned_to IS NULL AND branch_id = user.branch_id)
DROP POLICY IF EXISTS "SV views own tasks; Workers view assigned or branch tasks" ON public.tasks;
CREATE POLICY "SV views own tasks; Workers view assigned or branch tasks"
ON public.tasks FOR SELECT
TO authenticated
USING (
    sv_id = auth.uid()
    OR assigned_to = auth.uid()
    OR (
        assigned_to IS NULL
        AND branch_id IN (
            SELECT branch_id FROM public.users WHERE id = auth.uid() AND branch_id IS NOT NULL
        )
    )
);

-- 2. INSERT Policy:
-- Only supervisors can create tasks for their branches/workers
DROP POLICY IF EXISTS "SV can create tasks" ON public.tasks;
CREATE POLICY "SV can create tasks"
ON public.tasks FOR INSERT
TO authenticated
WITH CHECK (
    public.get_my_role() = 'sv'
    AND sv_id = auth.uid()
);

-- 3. UPDATE Policy:
-- - Supervisors can update any field on their own tasks
-- - Workers can update tasks assigned to them or their branch (to start or complete tasks)
DROP POLICY IF EXISTS "SV can update own tasks; Workers can update assigned tasks" ON public.tasks;
CREATE POLICY "SV can update own tasks; Workers can update assigned tasks"
ON public.tasks FOR UPDATE
TO authenticated
USING (
    sv_id = auth.uid()
    OR assigned_to = auth.uid()
    OR (
        assigned_to IS NULL
        AND branch_id IN (
            SELECT branch_id FROM public.users WHERE id = auth.uid() AND branch_id IS NOT NULL
        )
    )
)
WITH CHECK (
    sv_id = auth.uid()
    OR assigned_to = auth.uid()
    OR (
        assigned_to IS NULL
        AND branch_id IN (
            SELECT branch_id FROM public.users WHERE id = auth.uid() AND branch_id IS NOT NULL
        )
    )
);

-- 4. DELETE Policy:
-- Only the supervisor who created the task can delete it
DROP POLICY IF EXISTS "SV can delete own tasks" ON public.tasks;
CREATE POLICY "SV can delete own tasks"
ON public.tasks FOR DELETE
TO authenticated
USING (sv_id = auth.uid());

