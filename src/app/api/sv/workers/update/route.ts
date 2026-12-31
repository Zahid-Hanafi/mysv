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
      return NextResponse.json({ error: 'Forbidden: Only supervisors can edit workers' }, { status: 403 })
    }

    // 3. Parse and validate request body
    const body = await request.json()
    const { id: workerId, name, email, phone, branch_id, password, is_active } = body

    if (!workerId || typeof workerId !== 'string') {
      return NextResponse.json({ error: 'Worker ID is required' }, { status: 400 })
    }

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return NextResponse.json({ error: 'Worker name is required' }, { status: 400 })
    }

    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return NextResponse.json({ error: 'Valid email address is required' }, { status: 400 })
    }

    if (!phone || typeof phone !== 'string' || phone.trim().length === 0) {
      return NextResponse.json({ error: 'Phone number is required' }, { status: 400 })
    }

    const cleanedPassword = typeof password === 'string' ? password.trim() : ''
    if (cleanedPassword.length > 0) {
      const passwordCheck = validatePasswordStrength(cleanedPassword)
      if (!passwordCheck.valid) {
        return NextResponse.json({ error: passwordCheck.error }, { status: 400 })
      }
    }

    // 4. Verify target worker belongs to this supervisor
    const { data: targetWorker, error: workerFetchError } = await userSupabase
      .from('users')
      .select('id, email, role, sv_id')
      .eq('id', workerId)
      .single()

    if (workerFetchError || !targetWorker || targetWorker.sv_id !== user.id || targetWorker.role !== 'worker') {
      return NextResponse.json({ error: 'Worker not found or does not belong to you' }, { status: 404 })
    }

    // 5. Optional branch check: if branch_id is provided, ensure it belongs to this SV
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

    // 6. Initialize Supabase Admin client with SERVICE_ROLE_KEY
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json({ error: 'Server configuration error: missing service role key' }, { status: 500 })
    }

    const supabaseAdmin = createAdminClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    // 7. Update auth.users if email or password changed
    const authUpdatePayload: { email?: string; password?: string; user_metadata?: any } = {}
    const trimmedEmail = email.trim().toLowerCase()

    if (trimmedEmail !== targetWorker.email) {
      authUpdatePayload.email = trimmedEmail
    }
    if (cleanedPassword.length > 0) {
      authUpdatePayload.password = cleanedPassword
    }
    authUpdatePayload.user_metadata = { name: name.trim(), role: 'worker' }

    if (Object.keys(authUpdatePayload).length > 0) {
      const { error: authUpdateError } = await supabaseAdmin.auth.admin.updateUserById(workerId, authUpdatePayload)
      if (authUpdateError) {
        return NextResponse.json({ error: `Failed to update auth credentials: ${authUpdateError.message}` }, { status: 400 })
      }
    }

    // 8. Update public.users profile row via admin client (bypasses protect_user_sensitive_columns trigger)
    const { data: updatedProfile, error: profileUpdateError } = await supabaseAdmin
      .from('users')
      .update({
        name: name.trim(),
        email: trimmedEmail,
        phone: phone.trim(),
        branch_id: branch_id || null,
        ...(typeof is_active === 'boolean' ? { is_active } : {}),
      })
      .eq('id', workerId)
      .select('*, branch:branches!users_branch_id_fkey(*)')
      .single()

    if (profileUpdateError) {
      return NextResponse.json({ error: `Failed to update worker profile: ${profileUpdateError.message}` }, { status: 500 })
    }

    return NextResponse.json({ success: true, worker: updatedProfile }, { status: 200 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 })
  }
}

