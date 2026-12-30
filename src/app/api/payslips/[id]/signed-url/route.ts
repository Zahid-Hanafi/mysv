import { NextResponse, type NextRequest } from 'next/server'
import { createClient as createServerSupabase } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params

    // 1. Authenticate user
    const userSupabase = await createServerSupabase()
    const { data: { user }, error: authError } = await userSupabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // 2. Fetch payslip metadata
    const { data: payslip, error: payslipError } = await userSupabase
      .from('payslips')
      .select('*')
      .eq('id', id)
      .single()

    if (payslipError || !payslip) {
      return NextResponse.json({ error: 'Payslip not found' }, { status: 404 })
    }

    // 3. Authorization check: caller must be the worker OR the supervisor assigned to this worker
    const isOwner = payslip.worker_id === user.id
    let isAuthorizedSV = payslip.uploaded_by === user.id

    if (!isOwner && !isAuthorizedSV) {
      // Check if user is the assigned supervisor of the worker
      const { data: workerCheck } = await userSupabase
        .from('users')
        .select('id')
        .eq('id', payslip.worker_id)
        .eq('sv_id', user.id)
        .single()

      if (workerCheck) {
        isAuthorizedSV = true
      }
    }

    if (!isOwner && !isAuthorizedSV) {
      return NextResponse.json({ error: 'Forbidden: You do not have access to this payslip' }, { status: 403 })
    }

    // 4. Generate 60-second signed URL using Admin Storage Client
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json({ error: 'Server configuration error: missing service role key' }, { status: 500 })
    }

    const supabaseAdmin = createAdminClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const { data: signedData, error: signedError } = await supabaseAdmin.storage
      .from('payslips')
      .createSignedUrl(payslip.file_url, 60)

    if (signedError || !signedData?.signedUrl) {
      return NextResponse.json({ error: signedError?.message || 'Failed to generate signed URL' }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      signedUrl: signedData.signedUrl,
      expiresIn: 60,
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 })
  }
}
