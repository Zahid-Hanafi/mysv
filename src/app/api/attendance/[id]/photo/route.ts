import { NextResponse, type NextRequest } from 'next/server'
import { createClient as createServerSupabase } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { parseAttendanceDetails } from '@/lib/attendance-v2'
import type { AttendanceLog } from '@/lib/types'

const EVIDENCE_BUCKET = 'attendance-evidence'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: logId } = await params
    const typeParam = request.nextUrl.searchParams.get('type')
    const punchType: 'clock_in' | 'clock_out' =
      typeParam === 'clock_out' ? 'clock_out' : 'clock_in'

    const userSupabase = await createServerSupabase()
    const {
      data: { user },
      error: authError,
    } = await userSupabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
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

    // Fetch attendance log + worker's sv_id for authorization check
    const { data: logRow, error: logError } = await supabaseAdmin
      .from('attendance_logs')
      .select('*, worker:users!attendance_logs_worker_id_fkey(id, name, sv_id)')
      .eq('id', logId)
      .single()

    if (logError || !logRow) {
      return NextResponse.json(
        { error: 'Attendance record not found' },
        { status: 404 }
      )
    }

    const workerRel = logRow.worker as { id: string; name: string; sv_id: string | null } | null
    const isOwnerWorker = logRow.worker_id === user.id
    const isAssignedSupervisor = workerRel?.sv_id === user.id

    if (!isOwnerWorker && !isAssignedSupervisor) {
      return NextResponse.json(
        { error: 'Forbidden: You do not have permission to view this photo' },
        { status: 403 }
      )
    }

    const details = parseAttendanceDetails(logRow as AttendanceLog)
    const storagePath =
      punchType === 'clock_out'
        ? details.clockOutPhotoPath
        : details.clockInPhotoPath

    if (!storagePath) {
      return NextResponse.json(
        { error: 'No selfie photo recorded for this punch' },
        { status: 404 }
      )
    }

    // If storagePath is already a full external URL, return directly
    if (storagePath.startsWith('http://') || storagePath.startsWith('https://')) {
      return NextResponse.json({ url: storagePath, type: punchType })
    }

    const { data: signedData, error: signError } = await supabaseAdmin.storage
      .from(EVIDENCE_BUCKET)
      .createSignedUrl(storagePath, 600)

    if (signError || !signedData?.signedUrl) {
      return NextResponse.json(
        { error: signError?.message || 'Unable to load selfie image' },
        { status: 404 }
      )
    }

    return NextResponse.json({
      url: signedData.signedUrl,
      type: punchType,
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal server error'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
