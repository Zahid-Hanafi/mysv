import { NextResponse, type NextRequest } from 'next/server'
import { createClient as createServerSupabase } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { buildWorkerMonthlyReport } from '@/lib/monthly-report-builder'

export async function GET(request: NextRequest) {
  try {
    const month = (request.nextUrl.searchParams.get('month') || '').trim()

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return NextResponse.json(
        { error: 'month must be in YYYY-MM format' },
        { status: 400 }
      )
    }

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

    // Strictly generate report ONLY for the authenticated worker's own user.id
    const result = await buildWorkerMonthlyReport(supabaseAdmin, user.id, month)
    if (result.error || !result.data) {
      return NextResponse.json(
        { error: result.error || 'Failed to generate attendance report' },
        { status: result.status || 500 }
      )
    }

    return NextResponse.json(result.data)
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal server error'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
