-- ============================================================================
-- 001_init_mysv.sql : Complete Database Schema, Triggers, RPCs & RLS Policies
-- ============================================================================

-- 1. Enable Required Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- Clean reset if re-running
DROP TABLE IF EXISTS public.announcements CASCADE;
DROP TABLE IF EXISTS public.payslips CASCADE;
DROP TABLE IF EXISTS public.leave_requests CASCADE;
DROP TABLE IF EXISTS public.attendance_logs CASCADE;
DROP TABLE IF EXISTS public.shifts CASCADE;
DROP TABLE IF EXISTS public.users CASCADE;
DROP TABLE IF EXISTS public.branches CASCADE;

-- 2. Create Tables (Ordered to satisfy Foreign Keys)

-- Table 1: branches (sv_id FK added after users table creation to resolve circular reference)
CREATE TABLE public.branches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sv_id UUID NOT NULL,
    name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
    latitude DOUBLE PRECISION NOT NULL CHECK (latitude >= -90.0 AND latitude <= 90.0),
    longitude DOUBLE PRECISION NOT NULL CHECK (longitude >= -180.0 AND longitude <= 180.0),
    geofence_radius_meters INTEGER NOT NULL DEFAULT 100 CHECK (geofence_radius_meters >= 20 AND geofence_radius_meters <= 5000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Table 2: users (Linked 1:1 with auth.users)
CREATE TABLE public.users (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
    email TEXT UNIQUE NOT NULL,
    phone TEXT NOT NULL CHECK (char_length(trim(phone)) > 0),
    role TEXT NOT NULL CHECK (role IN ('sv', 'worker')),
    sv_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
    branch_id UUID NULL REFERENCES public.branches(id) ON DELETE SET NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_worker_must_have_sv CHECK (
        (role = 'sv' AND sv_id IS NULL) OR
        (role = 'worker' AND sv_id IS NOT NULL AND sv_id <> id)
    )
);

-- Add FK from branches.sv_id to users.id
ALTER TABLE public.branches
    ADD CONSTRAINT fk_branches_sv
    FOREIGN KEY (sv_id) REFERENCES public.users(id) ON DELETE CASCADE;

-- Table 3: shifts (With btree_gist non-overlapping constraint per worker)
CREATE TABLE public.shifts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    worker_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    sv_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
    start_at TIMESTAMPTZ NOT NULL,
    end_at TIMESTAMPTZ NOT NULL CHECK (end_at > start_at),
    status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT excl_no_overlapping_worker_shifts
        EXCLUDE USING gist (
            worker_id WITH =,
            tstzrange(start_at, end_at, '[)') WITH &&
        ) WHERE (status = 'scheduled')
);

-- Table 4: attendance_logs (Server-verified punches + Attendance Correction flow)
CREATE TABLE public.attendance_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shift_id UUID NOT NULL REFERENCES public.shifts(id) ON DELETE CASCADE,
    worker_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    clock_in_time TIMESTAMPTZ NULL,
    clock_in_lat DOUBLE PRECISION NULL,
    clock_in_lng DOUBLE PRECISION NULL,
    clock_in_accuracy_m DOUBLE PRECISION NULL,
    clock_in_distance_m DOUBLE PRECISION NULL,
    clock_in_within_radius BOOLEAN NULL,
    clock_out_time TIMESTAMPTZ NULL,
    clock_out_lat DOUBLE PRECISION NULL,
    clock_out_lng DOUBLE PRECISION NULL,
    clock_out_accuracy_m DOUBLE PRECISION NULL,
    clock_out_distance_m DOUBLE PRECISION NULL,
    clock_out_within_radius BOOLEAN NULL,
    flagged_for_review BOOLEAN NOT NULL DEFAULT false,
    correction_reason TEXT NULL,
    correction_status TEXT NOT NULL DEFAULT 'none' CHECK (correction_status IN ('none', 'pending', 'approved', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_attendance_per_shift UNIQUE (shift_id)
);

-- Table 5: leave_requests
CREATE TABLE public.leave_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    worker_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    sv_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL CHECK (end_date >= start_date),
    reason TEXT NOT NULL CHECK (char_length(trim(reason)) > 0),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    reviewed_at TIMESTAMPTZ NULL
);

-- Table 6: payslips
CREATE TABLE public.payslips (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    worker_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    uploaded_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
    pay_period TEXT NOT NULL CHECK (pay_period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
    file_url TEXT NOT NULL,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_worker_pay_period UNIQUE (worker_id, pay_period)
);

-- Table 7: announcements
CREATE TABLE public.announcements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sv_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
    content TEXT NOT NULL CHECK (char_length(trim(content)) > 0),
    pinned BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create Indexes for Performance
CREATE INDEX idx_users_sv_id ON public.users(sv_id);
CREATE INDEX idx_shifts_worker_start ON public.shifts(worker_id, start_at);
CREATE INDEX idx_shifts_sv_start ON public.shifts(sv_id, start_at);
CREATE INDEX idx_attendance_worker ON public.attendance_logs(worker_id);
CREATE INDEX idx_attendance_flagged ON public.attendance_logs(flagged_for_review) WHERE flagged_for_review = true;
CREATE INDEX idx_leave_sv_status ON public.leave_requests(sv_id, status);
CREATE INDEX idx_announcements_sv_pinned ON public.announcements(sv_id, pinned DESC, created_at DESC);

-- ============================================================================
-- 3. SECURITY DEFINER HELPER FUNCTIONS (PREVENT RLS RECURSION)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT role FROM public.users WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.get_my_sv_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT sv_id FROM public.users WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_my_worker(target_worker_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.users
        WHERE id = target_worker_id
          AND sv_id = auth.uid()
          AND role = 'worker'
    );
$$;

-- ============================================================================
-- 4. TRIGGER: PREVENT PRIVILEGE ESCALATION ON public.users
-- ============================================================================

CREATE OR REPLACE FUNCTION public.protect_user_sensitive_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Allow service_role (server admin routes / seed script) full control
    IF current_setting('request.jwt.claims', true)::jsonb ->> 'role' = 'service_role'
       OR auth.uid() IS NULL THEN
        RETURN NEW;
    END IF;

    -- Nobody can change a user's role, sv_id, or email via client requests
    IF NEW.role IS DISTINCT FROM OLD.role THEN
        RAISE EXCEPTION 'Unauthorized: Cannot modify user role.';
    END IF;

    IF NEW.sv_id IS DISTINCT FROM OLD.sv_id THEN
        RAISE EXCEPTION 'Unauthorized: Cannot modify assigned supervisor (sv_id).';
    END IF;

    IF NEW.email IS DISTINCT FROM OLD.email THEN
        RAISE EXCEPTION 'Unauthorized: Cannot modify email directly.';
    END IF;

    -- Workers cannot change their own is_active or branch_id
    IF auth.uid() = OLD.id AND OLD.role = 'worker' THEN
        IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
            RAISE EXCEPTION 'Unauthorized: Workers cannot modify their own active status.';
        END IF;
        IF NEW.branch_id IS DISTINCT FROM OLD.branch_id THEN
            RAISE EXCEPTION 'Unauthorized: Workers cannot modify their own assigned branch.';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_protect_user_columns
BEFORE UPDATE ON public.users
FOR EACH ROW
EXECUTE FUNCTION public.protect_user_sensitive_columns();

-- ============================================================================
-- 5. HAVERSINE DISTANCE FUNCTION & GEOFENCED CLOCK-IN/OUT RPC
-- ============================================================================

CREATE OR REPLACE FUNCTION public.calculate_haversine_meters(
    lat1 DOUBLE PRECISION,
    lng1 DOUBLE PRECISION,
    lat2 DOUBLE PRECISION,
    lng2 DOUBLE PRECISION
)
RETURNS DOUBLE PRECISION
LANGUAGE sql
IMMUTABLE
STRICT
AS $$
    SELECT 2.0 * 6371000.0 * asin(
        sqrt(
            power(sin(radians((lat2 - lat1) / 2.0)), 2) +
            cos(radians(lat1)) * cos(radians(lat2)) *
            power(sin(radians((lng2 - lng1) / 2.0)), 2)
        )
    );
$$;

CREATE OR REPLACE FUNCTION public.clock_in_out_rpc(
    p_shift_id UUID,
    p_action TEXT, -- 'clock_in' or 'clock_out'
    p_lat DOUBLE PRECISION,
    p_lng DOUBLE PRECISION,
    p_accuracy_m DOUBLE PRECISION DEFAULT 15.0
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_worker_id UUID := auth.uid();
    v_shift RECORD;
    v_branch RECORD;
    v_existing_log RECORD;
    v_distance_m DOUBLE PRECISION;
    v_within_radius BOOLEAN;
    v_now TIMESTAMPTZ := now();
BEGIN
    -- 1. Validate authentication & coordinates
    IF v_worker_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    IF p_action NOT IN ('clock_in', 'clock_out') THEN
        RAISE EXCEPTION 'Invalid action. Must be clock_in or clock_out.';
    END IF;

    IF p_lat IS NULL OR p_lng IS NULL OR p_lat < -90 OR p_lat > 90 OR p_lng < -180 OR p_lng > 180 THEN
        RAISE EXCEPTION 'Invalid GPS coordinates supplied.';
    END IF;

    -- 2. Verify shift ownership and active state
    SELECT * INTO v_shift
    FROM public.shifts
    WHERE id = p_shift_id AND worker_id = v_worker_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Shift not found or does not belong to you.';
    END IF;

    IF v_shift.status = 'cancelled' THEN
        RAISE EXCEPTION 'Cannot clock in/out for a cancelled shift.';
    END IF;

    -- Verify shift is for today in Asia/Kuala_Lumpur (or currently active overnight)
    IF (v_shift.start_at AT TIME ZONE 'Asia/Kuala_Lumpur')::DATE <> (v_now AT TIME ZONE 'Asia/Kuala_Lumpur')::DATE
       AND v_now NOT BETWEEN (v_shift.start_at - INTERVAL '2 hours') AND (v_shift.end_at + INTERVAL '4 hours') THEN
        RAISE EXCEPTION 'Attendance is only allowed on the scheduled shift day.';
    END IF;

    -- 3. Fetch branch coordinates and allowed radius
    SELECT * INTO v_branch
    FROM public.branches
    WHERE id = v_shift.branch_id;

    -- 4. Calculate server-side Haversine distance in meters
    v_distance_m := round(public.calculate_haversine_meters(
        p_lat, p_lng, v_branch.latitude, v_branch.longitude
    )::numeric, 2)::double precision;

    v_within_radius := (v_distance_m <= v_branch.geofence_radius_meters);

    -- 5. Fetch existing attendance log for this shift (if any)
    SELECT * INTO v_existing_log
    FROM public.attendance_logs
    WHERE shift_id = p_shift_id;

    -- 6. Handle CLOCK IN
    IF p_action = 'clock_in' THEN
        IF FOUND AND v_existing_log.clock_in_time IS NOT NULL AND v_existing_log.clock_in_within_radius = true THEN
            RAISE EXCEPTION 'You have already clocked in for this shift.';
        END IF;

        IF v_within_radius THEN
            INSERT INTO public.attendance_logs (
                shift_id, worker_id,
                clock_in_time, clock_in_lat, clock_in_lng, clock_in_accuracy_m,
                clock_in_distance_m, clock_in_within_radius, flagged_for_review
            ) VALUES (
                p_shift_id, v_worker_id,
                v_now, p_lat, p_lng, p_accuracy_m,
                v_distance_m, true, COALESCE(v_existing_log.flagged_for_review, false)
            )
            ON CONFLICT (shift_id) DO UPDATE SET
                clock_in_time = v_now,
                clock_in_lat = p_lat,
                clock_in_lng = p_lng,
                clock_in_accuracy_m = p_accuracy_m,
                clock_in_distance_m = v_distance_m,
                clock_in_within_radius = true;

            RETURN jsonb_build_object(
                'success', true,
                'action', 'clock_in',
                'within_radius', true,
                'distance_m', v_distance_m,
                'allowed_radius_m', v_branch.geofence_radius_meters,
                'timestamp', v_now,
                'message', 'Clock-in successful! You are within the branch geofence.'
            );
        ELSE
            -- Outside radius: Block valid clock_in_time, log attempt, set flagged_for_review = true
            INSERT INTO public.attendance_logs (
                shift_id, worker_id,
                clock_in_time, clock_in_lat, clock_in_lng, clock_in_accuracy_m,
                clock_in_distance_m, clock_in_within_radius, flagged_for_review
            ) VALUES (
                p_shift_id, v_worker_id,
                NULL, p_lat, p_lng, p_accuracy_m,
                v_distance_m, false, true
            )
            ON CONFLICT (shift_id) DO UPDATE SET
                clock_in_lat = p_lat,
                clock_in_lng = p_lng,
                clock_in_accuracy_m = p_accuracy_m,
                clock_in_distance_m = v_distance_m,
                clock_in_within_radius = false,
                flagged_for_review = true;

            RETURN jsonb_build_object(
                'success', false,
                'action', 'clock_in',
                'within_radius', false,
                'flagged', true,
                'distance_m', v_distance_m,
                'allowed_radius_m', v_branch.geofence_radius_meters,
                'timestamp', v_now,
                'message', format('You are outside the allowed work location (%sm away; allowed radius is %sm). This attempt has been logged and flagged for supervisor review.', v_distance_m, v_branch.geofence_radius_meters)
            );
        END IF;
    END IF;

    -- 7. Handle CLOCK OUT
    IF p_action = 'clock_out' THEN
        IF NOT FOUND OR v_existing_log.clock_in_time IS NULL OR v_existing_log.clock_in_within_radius IS NOT TRUE THEN
            RAISE EXCEPTION 'You must complete a valid clock-in before clocking out.';
        END IF;

        IF v_existing_log.clock_out_time IS NOT NULL AND v_existing_log.clock_out_within_radius = true THEN
            RAISE EXCEPTION 'You have already clocked out for this shift.';
        END IF;

        IF v_within_radius THEN
            UPDATE public.attendance_logs
            SET clock_out_time = v_now,
                clock_out_lat = p_lat,
                clock_out_lng = p_lng,
                clock_out_accuracy_m = p_accuracy_m,
                clock_out_distance_m = v_distance_m,
                clock_out_within_radius = true
            WHERE shift_id = p_shift_id;

            UPDATE public.shifts
            SET status = 'completed'
            WHERE id = p_shift_id;

            RETURN jsonb_build_object(
                'success', true,
                'action', 'clock_out',
                'within_radius', true,
                'distance_m', v_distance_m,
                'allowed_radius_m', v_branch.geofence_radius_meters,
                'timestamp', v_now,
                'message', 'Clock-out successful! Shift marked as completed.'
            );
        ELSE
            -- Outside radius on clock-out: Block clock_out_time, log coordinates, flag for review
            UPDATE public.attendance_logs
            SET clock_out_lat = p_lat,
                clock_out_lng = p_lng,
                clock_out_accuracy_m = p_accuracy_m,
                clock_out_distance_m = v_distance_m,
                clock_out_within_radius = false,
                flagged_for_review = true
            WHERE shift_id = p_shift_id;

            RETURN jsonb_build_object(
                'success', false,
                'action', 'clock_out',
                'within_radius', false,
                'flagged', true,
                'distance_m', v_distance_m,
                'allowed_radius_m', v_branch.geofence_radius_meters,
                'timestamp', v_now,
                'message', format('You are outside the allowed work location (%sm away; allowed radius is %sm). Clock-out blocked and flagged for review.', v_distance_m, v_branch.geofence_radius_meters)
            );
        END IF;
    END IF;
END;
$$;

-- ============================================================================
-- 6. ATTENDANCE CORRECTION & TRANSACTIONAL LEAVE APPROVAL RPCs
-- ============================================================================

-- Worker submits an attendance correction request for a flagged or missed shift
CREATE OR REPLACE FUNCTION public.submit_attendance_correction_rpc(
    p_shift_id UUID,
    p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_worker_id UUID := auth.uid();
    v_shift RECORD;
BEGIN
    IF p_reason IS NULL OR char_length(trim(p_reason)) < 5 THEN
        RAISE EXCEPTION 'Please provide a clear reason (at least 5 characters).';
    END IF;

    SELECT * INTO v_shift FROM public.shifts
    WHERE id = p_shift_id AND worker_id = v_worker_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Shift not found or unauthorized.';
    END IF;

    INSERT INTO public.attendance_logs (
        shift_id, worker_id, flagged_for_review, correction_reason, correction_status
    ) VALUES (
        p_shift_id, v_worker_id, true, trim(p_reason), 'pending'
    )
    ON CONFLICT (shift_id) DO UPDATE SET
        flagged_for_review = true,
        correction_reason = trim(p_reason),
        correction_status = 'pending';

    RETURN jsonb_build_object('success', true, 'message', 'Attendance correction request submitted for supervisor review.');
END;
$$;

-- Supervisor approves or rejects an attendance correction request
CREATE OR REPLACE FUNCTION public.review_attendance_correction_rpc(
    p_log_id UUID,
    p_decision TEXT -- 'approved' or 'rejected'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_log RECORD;
    v_shift RECORD;
BEGIN
    IF p_decision NOT IN ('approved', 'rejected') THEN
        RAISE EXCEPTION 'Decision must be approved or rejected.';
    END IF;

    SELECT * INTO v_log FROM public.attendance_logs WHERE id = p_log_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Attendance log not found.';
    END IF;

    IF NOT public.is_my_worker(v_log.worker_id) THEN
        RAISE EXCEPTION 'Unauthorized: This worker is not assigned to you.';
    END IF;

    SELECT * INTO v_shift FROM public.shifts WHERE id = v_log.shift_id;

    IF p_decision = 'approved' THEN
        UPDATE public.attendance_logs
        SET correction_status = 'approved',
            flagged_for_review = false,
            clock_in_time = COALESCE(clock_in_time, v_shift.start_at),
            clock_out_time = COALESCE(clock_out_time, v_shift.end_at),
            clock_in_within_radius = COALESCE(clock_in_within_radius, true),
            clock_out_within_radius = COALESCE(clock_out_within_radius, true)
        WHERE id = p_log_id;

        UPDATE public.shifts SET status = 'completed' WHERE id = v_log.shift_id;
    ELSE
        UPDATE public.attendance_logs
        SET correction_status = 'rejected',
            flagged_for_review = false
        WHERE id = p_log_id;
    END IF;

    RETURN jsonb_build_object('success', true, 'status', p_decision);
END;
$$;

-- Supervisor approves or rejects a leave request (Atomically cancels overlapping shifts)
CREATE OR REPLACE FUNCTION public.review_leave_request_rpc(
    p_leave_id UUID,
    p_decision TEXT -- 'approved' or 'rejected'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_leave RECORD;
    v_cancelled_count INTEGER := 0;
BEGIN
    IF p_decision NOT IN ('approved', 'rejected') THEN
        RAISE EXCEPTION 'Invalid decision. Must be approved or rejected.';
    END IF;

    SELECT * INTO v_leave
    FROM public.leave_requests
    WHERE id = p_leave_id AND sv_id = auth.uid();

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Leave request not found or unauthorized.';
    END IF;

    UPDATE public.leave_requests
    SET status = p_decision,
        reviewed_at = now()
    WHERE id = p_leave_id;

    -- If approved, cancel all scheduled shifts for this worker falling within start_date..end_date (Asia/Kuala_Lumpur)
    IF p_decision = 'approved' THEN
        WITH cancelled AS (
            UPDATE public.shifts
            SET status = 'cancelled'
            WHERE worker_id = v_leave.worker_id
              AND status = 'scheduled'
              AND (start_at AT TIME ZONE 'Asia/Kuala_Lumpur')::DATE BETWEEN v_leave.start_date AND v_leave.end_date
            RETURNING id
        )
        SELECT count(*) INTO v_cancelled_count FROM cancelled;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'decision', p_decision,
        'cancelled_shifts_count', v_cancelled_count
    );
END;
$$;

-- ============================================================================
-- 7. ROW-LEVEL SECURITY (RLS) POLICIES ACROSS ALL 7 TABLES
-- ============================================================================

ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payslips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

-- 7.1 users Policies
CREATE POLICY "Users can read own profile, assigned SV, or assigned workers"
ON public.users FOR SELECT
TO authenticated
USING (
    id = auth.uid()
    OR sv_id = auth.uid()
    OR id = public.get_my_sv_id()
);

CREATE POLICY "Users can update own basic profile or SV can update assigned workers"
ON public.users FOR UPDATE
TO authenticated
USING (id = auth.uid() OR sv_id = auth.uid())
WITH CHECK (id = auth.uid() OR sv_id = auth.uid());

-- 7.2 branches Policies
CREATE POLICY "SV can manage own branches; Workers can read branches of their SV"
ON public.branches FOR SELECT
TO authenticated
USING (sv_id = auth.uid() OR sv_id = public.get_my_sv_id());

CREATE POLICY "SV can insert own branches"
ON public.branches FOR INSERT
TO authenticated
WITH CHECK (public.get_my_role() = 'sv' AND sv_id = auth.uid());

CREATE POLICY "SV can update own branches"
ON public.branches FOR UPDATE
TO authenticated
USING (sv_id = auth.uid())
WITH CHECK (sv_id = auth.uid());

-- 7.3 shifts Policies
CREATE POLICY "Workers read own shifts; SV reads shifts of assigned workers"
ON public.shifts FOR SELECT
TO authenticated
USING (worker_id = auth.uid() OR sv_id = auth.uid());

CREATE POLICY "SV can insert shifts for assigned workers"
ON public.shifts FOR INSERT
TO authenticated
WITH CHECK (
    public.get_my_role() = 'sv'
    AND sv_id = auth.uid()
    AND public.is_my_worker(worker_id)
);

CREATE POLICY "SV can update shifts for assigned workers"
ON public.shifts FOR UPDATE
TO authenticated
USING (sv_id = auth.uid() AND public.is_my_worker(worker_id))
WITH CHECK (sv_id = auth.uid() AND public.is_my_worker(worker_id));

CREATE POLICY "SV can delete scheduled shifts for assigned workers"
ON public.shifts FOR DELETE
TO authenticated
USING (sv_id = auth.uid() AND public.is_my_worker(worker_id));

-- 7.4 attendance_logs Policies (Workers have NO direct INSERT/UPDATE; must use RPC)
CREATE POLICY "Workers read own attendance; SV reads assigned workers attendance"
ON public.attendance_logs FOR SELECT
TO authenticated
USING (worker_id = auth.uid() OR public.is_my_worker(worker_id));

-- 7.5 leave_requests Policies
CREATE POLICY "Workers read own leave; SV reads assigned workers leave"
ON public.leave_requests FOR SELECT
TO authenticated
USING (worker_id = auth.uid() OR sv_id = auth.uid());

CREATE POLICY "Workers can insert pending leave requests for their own SV"
ON public.leave_requests FOR INSERT
TO authenticated
WITH CHECK (
    public.get_my_role() = 'worker'
    AND worker_id = auth.uid()
    AND sv_id = public.get_my_sv_id()
    AND status = 'pending'
    AND reviewed_at IS NULL
);

-- 7.6 payslips Policies
CREATE POLICY "Workers read own payslips; SV reads uploaded payslips for assigned workers"
ON public.payslips FOR SELECT
TO authenticated
USING (worker_id = auth.uid() OR (uploaded_by = auth.uid() AND public.is_my_worker(worker_id)));

CREATE POLICY "SV can insert payslip metadata for assigned workers"
ON public.payslips FOR INSERT
TO authenticated
WITH CHECK (
    public.get_my_role() = 'sv'
    AND uploaded_by = auth.uid()
    AND public.is_my_worker(worker_id)
);

-- 7.7 announcements Policies
CREATE POLICY "SV reads own announcements; Workers read announcements from their SV"
ON public.announcements FOR SELECT
TO authenticated
USING (sv_id = auth.uid() OR sv_id = public.get_my_sv_id());

CREATE POLICY "SV can create announcements"
ON public.announcements FOR INSERT
TO authenticated
WITH CHECK (public.get_my_role() = 'sv' AND sv_id = auth.uid());

CREATE POLICY "SV can update own announcements"
ON public.announcements FOR UPDATE
TO authenticated
USING (sv_id = auth.uid())
WITH CHECK (sv_id = auth.uid());

CREATE POLICY "SV can delete own announcements"
ON public.announcements FOR DELETE
TO authenticated
USING (sv_id = auth.uid());

-- ============================================================================
-- 8. PRIVATE STORAGE BUCKET ('payslips') & STORAGE RLS POLICIES
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('payslips', 'payslips', false, 5242880, ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['application/pdf'];

-- Storage path convention: payslips/{worker_id}/{pay_period}.pdf
CREATE POLICY "SV can upload PDF payslips for assigned workers"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'payslips'
    AND public.get_my_role() = 'sv'
    AND public.is_my_worker(((storage.foldername(name))[1])::uuid)
);

CREATE POLICY "Worker can read own payslip object; SV can read assigned worker payslip"
ON storage.objects FOR SELECT
TO authenticated
USING (
    bucket_id = 'payslips'
    AND (
        ((storage.foldername(name))[1])::uuid = auth.uid()
        OR public.is_my_worker(((storage.foldername(name))[1])::uuid)
    )
);
