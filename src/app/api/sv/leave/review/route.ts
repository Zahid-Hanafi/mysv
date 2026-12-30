import { NextResponse, type NextRequest } from 'next/server'
import { createClient as createServerSupabase } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { encodeLeaveWithRejection, parseLeaveReason } from '@/lib/leave-reason'

export async function POST(request: NextRequest) {
  try {
    // 1. Authenticate supervisor session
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
        { error: 'Forbidden: Only supervisors can review leave requests' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const leaveId = typeof body.leave_id === 'string' ? body.leave_id.trim() : ''
    const decision = body.decision
    const rejectionReason =
      typeof body.rejection_reason === 'string' ? body.rejection_reason.trim() : ''

    if (!leaveId) {
      return NextResponse.json({ error: 'Leave request ID is required' }, { status: 400 })
    }

    if (decision !== 'approved' && decision !== 'rejected') {
      return NextResponse.json(
        { error: 'Decision must be either approved or rejected' },
        { status: 400 }
      )
    }

    if (decision === 'rejected' && rejectionReason.length < 3) {
      return NextResponse.json(
        { error: 'Please select or write a rejection reason before submitting.' },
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

    // 2. Fetch target leave request and verify SV ownership
    const { data: leaveRow, error: fetchErr } = await supabaseAdmin
      .from('leave_requests')
      .select('*')
      .eq('id', leaveId)
      .single()

    if (fetchErr || !leaveRow) {
      return NextResponse.json({ error: 'Leave request not found' }, { status: 404 })
    }

    if (leaveRow.sv_id !== user.id) {
      return NextResponse.json(
        { error: 'Forbidden: This leave request is not assigned to you' },
        { status: 403 }
      )
    }

    if (leaveRow.status !== 'pending') {
      return NextResponse.json(
        { error: `Leave request has already been ${leaveRow.status}` },
        { status: 400 }
      )
    }

    // 3. Execute atomic review_leave_request_rpc (handles shift cancellation on approval)
    let cancelledShiftsCount = 0
    const { data: rpcData, error: rpcError } = await userSupabase.rpc(
      'review_leave_request_rpc',
      {
        p_leave_id: leaveId,
        p_decision: decision,
      }
    )

    if (rpcError) {
      return NextResponse.json({ error: rpcError.message }, { status: 500 })
    }

    cancelledShiftsCount =
      (rpcData as { cancelled_shifts_count?: number } | null)?.cancelled_shifts_count ?? 0

    // 4. Persist rejection reason when rejected (uses native column if available, else backward-compatible envelope)
    if (decision === 'rejected') {
      const { workerReason } = parseLeaveReason(leaveRow)

      const { error: nativeColErr } = await supabaseAdmin
        .from('leave_requests')
        .update({
          rejection_reason: rejectionReason,
        })
        .eq('id', leaveId)

      if (
        nativeColErr &&
        (nativeColErr.code === 'PGRST204' || nativeColErr.message.includes('column'))
      ) {
        const encodedReason = encodeLeaveWithRejection(workerReason, rejectionReason)
        const { error: fallbackErr } = await supabaseAdmin
          .from('leave_requests')
          .update({
            reason: encodedReason,
          })
          .eq('id', leaveId)

        if (fallbackErr) {
          return NextResponse.json(
            { error: `Failed to save rejection reason: ${fallbackErr.message}` },
            { status: 500 }
          )
        }
      } else if (nativeColErr) {
        return NextResponse.json(
          { error: `Failed to save rejection reason: ${nativeColErr.message}` },
          { status: 500 }
        )
      }
    }

    return NextResponse.json({
      success: true,
      decision,
      cancelled_shifts_count: cancelledShiftsCount,
      rejection_reason: decision === 'rejected' ? rejectionReason : null,
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal server error'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
