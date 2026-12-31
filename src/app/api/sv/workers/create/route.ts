import { NextResponse, type NextRequest } from 'next/server'
import { createClient as createServerSupabase } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { validatePasswordStrength } from '@/lib/password-policy'

export async function POST(request: NextRequest) {
  try {
    // 1. Authenticate the caller using standard session cookies
    const userSupabase = await createServerSupabase()
    const { data: { user }, error: authError } = await userSupabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // 2. Verify caller has 'sv' role
    const { data: callerProfile, error: profileError } = await userSupabase
      .from('users')
      .select('id, role')
      .eq('id', user.id)
      .single()

    if (profileError || !callerProfile || callerProfile.role !== 'sv') {
      return NextResponse.json({ error: 'Forbidden: Only supervisors can create workers' }, { status: 403 })
    }

    // 3. Parse and validate request body
    const body = await request.json()
    const { name, email, password, phone, branch_id } = body

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return NextResponse.json({ error: 'Worker name is required' }, { status: 400 })
    }

    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return NextResponse.json({ error: 'Valid email address is required' }, { status: 400 })
    }

    if (!password || typeof password !== 'string') {
      return NextResponse.json({ error: 'Password is required' }, { status: 400 })
    }

    const passwordCheck = validatePasswordStrength(password)
    if (!passwordCheck.valid) {
      return NextResponse.json({ error: passwordCheck.error }, { status: 400 })
    }

    if (!phone || typeof phone !== 'string' || phone.trim().length === 0) {
      return NextResponse.json({ error: 'Phone number is required' }, { status: 400 })
    }

    // Optional branch check: if branch_id is provided, ensure it belongs to this SV
    if (branch_id) {
      const { data: branch } = await userSupabase
        .from('branches')
        .select('id')
        .eq('id', branch_id)
        .eq('sv_id', user.id)
        .single()

      if (!branch) {
        return NextResponse.json({ error: 'Specified branch does not exist or does not belong to you' }, { status: 400 })
      }
    }

    // 4. Initialize Supabase Admin client with SERVICE_ROLE_KEY
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json({ error: 'Server configuration error: missing service role key' }, { status: 500 })
    }

    const supabaseAdmin = createAdminClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    // 5. Create auth user with email_confirm: true
    const { data: newAuthData, error: createAuthError } = await supabaseAdmin.auth.admin.createUser({
      email: email.trim().toLowerCase(),
      password,
      email_confirm: true,
      user_metadata: { name: name.trim(), role: 'worker' },
    })

    if (createAuthError || !newAuthData.user) {
      return NextResponse.json({ error: createAuthError?.message || 'Failed to create worker account' }, { status: 400 })
    }

    const newWorkerId = newAuthData.user.id

    // 6. Insert worker profile row into public.users
    const { data: newProfile, error: insertError } = await supabaseAdmin
      .from('users')
      .insert({
        id: newWorkerId,
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        role: 'worker',
        sv_id: user.id,
        branch_id: branch_id || null,
        is_active: true,
      })
      .select()
      .single()

    if (insertError) {
      // Rollback: delete the created auth user so we don't leave orphaned auth accounts
      await supabaseAdmin.auth.admin.deleteUser(newWorkerId)
      return NextResponse.json({ error: `Failed to create worker profile: ${insertError.message}` }, { status: 500 })
    }

    return NextResponse.json({ success: true, worker: newProfile }, { status: 201 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 })
  }
}
