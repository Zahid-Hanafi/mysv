import { NextResponse, type NextRequest } from 'next/server'
import { createClient as createServerSupabase } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { encodeAttendanceMeta, parseAttendanceDetails } from '@/lib/attendance-v2'
import type { AttendanceLog, AttendanceVerificationMeta } from '@/lib/types'

export async function POST(request: NextRequest) {
  try {
    // 1. Authenticate supervisor
    const userSupabase = await createServerSupabase()
    const {
      data: { user },
      error: authError,
    } = await userSupabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: callerProfile } = await userSupabase
      .from('users')
      .select('id, role')
      .eq('id', user.id)
      .single()

    if (!callerProfile || callerProfile.role !== 'sv') {
      return NextResponse.json(
        { error: 'Forbidden: Only supervisors can review attendance records' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const logId = typeof body.log_id === 'string' ? body.log_id.trim() : ''
    const decision = body.decision
    const svNote =
      typeof body.sv_note === 'string' && body.sv_note.trim().length > 0
        ? body.sv_note.trim()
        : null

    if (!logId) {
      return NextResponse.json({ error: 'Attendance log ID is required' }, { status: 400 })
    }

    if (decision !== 'approved' && decision !== 'rejected') {
      return NextResponse.json(
        { error: 'Decision must be either approved or rejected' },
        { status: 400 }
      )
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json(
        { error: 'Server configuration error' },
        { status: 500 }
      )
    }

    const supabaseAdmin = createAdminClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    // 2. Fetch target attendance log & verify ownership under this supervisor
    const { data: logRow, error: fetchError } = await supabaseAdmin
      .from('attendance_logs')
      .select(
        '*, worker:users!attendance_logs_worker_id_fkey(id, name, sv_id), shift:shifts(start_at, end_at)'
      )
      .eq('id', logId)
      .single()

    if (fetchError || !logRow) {
      return NextResponse.json(
        { error: 'Attendance record not found' },
        { status: 404 }
      )
    }

    const workerRel = logRow.worker as { id: string; name: string; sv_id: string | null } | null
    if (!workerRel || workerRel.sv_id !== user.id) {
      return NextResponse.json(
        { error: 'Forbidden: Worker is not assigned to your supervision' },
        { status: 403 }
      )
    }

    // 3. Preserve all worker punch metadata while recording supervisor review
    const parsed = parseAttendanceDetails(
      logRow as AttendanceLog,
      logRow.shift as { start_at?: string; end_at?: string } | null
    )
    const nowIso = new Date().toISOString()

    const updatedMeta: AttendanceVerificationMeta = {
      ...parsed.rawMeta,
      v: 2,
      is_late: parsed.isLate,
      late_min: parsed.lateMinutes,
      is_early_out: parsed.isEarlyOut,
      early_out_min: parsed.earlyOutMinutes,
      sv_note: svNote,
      reviewed_at: nowIso,
      reviewed_by: user.id,
    }

    const encodedMeta = encodeAttendanceMeta(updatedMeta)
    const nextFlagged = decision === 'rejected'

    const coreUpdate = {
      flagged_for_review: nextFlagged,
      correction_status: decision,
      correction_reason: encodedMeta,
    }

    const readableWorkerRemark =
      [parsed.clockInRemark, parsed.clockOutRemark, parsed.legacyReason]
        .filter(Boolean)
        .join(' | ') || null

    const extendedUpdate = {
      ...coreUpdate,
      correction_reason: readableWorkerRemark,
      sv_review_note: svNote,
      reviewed_at: nowIso,
    }

    let { error: updateErr } = await supabaseAdmin
      .from('attendance_logs')
      .update(extendedUpdate)
      .eq('id', logId)

    if (updateErr && (updateErr.code === 'PGRST204' || updateErr.message.includes('column'))) {
      const retry = await supabaseAdmin
        .from('attendance_logs')
        .update(coreUpdate)
        .eq('id', logId)
      updateErr = retry.error
    }

    if (updateErr) {
      return NextResponse.json(
        { error: `Failed to save review: ${updateErr.message}` },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      status: decision,
      flagged_for_review: nextFlagged,
      reviewed_at: nowIso,
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal server error'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
