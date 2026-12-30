import { NextResponse, type NextRequest } from 'next/server'
import { createClient as createServerSupabase } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'

export async function POST(request: NextRequest) {
  try {
    // 1. Authenticate caller
    const userSupabase = await createServerSupabase()
    const { data: { user }, error: authError } = await userSupabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // 2. Verify caller is an 'sv'
    const { data: callerProfile, error: profileError } = await userSupabase
      .from('users')
      .select('id, role')
      .eq('id', user.id)
      .single()

    if (profileError || !callerProfile || callerProfile.role !== 'sv') {
      return NextResponse.json({ error: 'Forbidden: Only supervisors can upload payslips' }, { status: 403 })
    }

    // 3. Parse multipart/form-data
    const formData = await request.formData()
    const workerId = formData.get('worker_id') as string | null
    const payPeriod = formData.get('pay_period') as string | null
    const file = formData.get('file') as File | null

    if (!workerId || !payPeriod || !file) {
      return NextResponse.json({ error: 'Missing required fields: worker_id, pay_period, or file' }, { status: 400 })
    }

    // Validate pay_period format (YYYY-MM)
    const periodRegex = /^\d{4}-(0[1-9]|1[0-2])$/
    if (!periodRegex.test(payPeriod)) {
      return NextResponse.json({ error: 'Invalid pay period format. Must be YYYY-MM.' }, { status: 400 })
    }

    // 4. Verify worker is assigned to this SV (Public rule / security requirement)
    const { data: workerCheck } = await userSupabase
      .from('users')
      .select('id, sv_id')
      .eq('id', workerId)
      .eq('sv_id', user.id)
      .eq('role', 'worker')
      .single()

    if (!workerCheck) {
      return NextResponse.json({ error: 'Unauthorized: Worker is not assigned to you' }, { status: 403 })
    }

    // 5. File Validation per Specification Rule 7
    // (a) File size <= 5MB (5,242,880 bytes)
    const MAX_SIZE = 5242880
    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    if (buffer.length > MAX_SIZE) {
      return NextResponse.json({ error: 'File size exceeds 5MB limit.' }, { status: 400 })
    }

    // (b) MIME type check
    if (file.type !== 'application/pdf') {
      return NextResponse.json({ error: 'Invalid file MIME type. Only application/pdf is allowed.' }, { status: 400 })
    }

    // (c) Magic byte check: first 5 bytes must equal "%PDF-" (0x25 0x50 0x44 0x46 0x2D)
    const magicHeader = buffer.subarray(0, 5).toString('utf-8')
    if (magicHeader !== '%PDF-') {
      return NextResponse.json({ error: 'Security validation failed: File does not contain valid PDF magic bytes (%PDF-).' }, { status: 400 })
    }

    // 6. Upload to Supabase Storage private bucket 'payslips'
    const storagePath = `${workerId}/${payPeriod}.pdf`
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json({ error: 'Server configuration error: missing service role key' }, { status: 500 })
    }

    const supabaseAdmin = createAdminClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const { error: uploadError } = await supabaseAdmin.storage
      .from('payslips')
      .upload(storagePath, buffer, {
        contentType: 'application/pdf',
        upsert: true,
      })

    if (uploadError) {
      return NextResponse.json({ error: `Storage upload failed: ${uploadError.message}` }, { status: 500 })
    }

    // 7. Insert or update metadata in public.payslips table
    const { data: payslipRecord, error: dbError } = await supabaseAdmin
      .from('payslips')
      .upsert({
        worker_id: workerId,
        uploaded_by: user.id,
        pay_period: payPeriod,
        file_url: storagePath,
      }, {
        onConflict: 'worker_id,pay_period',
      })
      .select()
      .single()

    if (dbError) {
      return NextResponse.json({ error: `Database metadata save failed: ${dbError.message}` }, { status: 500 })
    }

    return NextResponse.json({ success: true, payslip: payslipRecord }, { status: 201 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 })
  }
}
