import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.startsWith('http')
    ? process.env.NEXT_PUBLIC_SUPABASE_URL
    : 'https://placeholder.supabase.co'
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-anon-key'

  const supabase = createServerClient(
    url,
    key,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { pathname } = request.nextUrl

  // Allow static files, api routes that handle their own auth, etc.
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon.ico') ||
    pathname.includes('.')
  ) {
    return supabaseResponse
  }

  // Public paths: /login
  if (pathname === '/login') {
    if (user) {
      // Determine user role and redirect to appropriate dashboard
      const { data: profile } = await supabase
        .from('users')
        .select('role, is_active')
        .eq('id', user.id)
        .single()

      if (profile) {
        if (profile.role === 'worker' && !profile.is_active) {
          await supabase.auth.signOut()
          const redirectUrl = request.nextUrl.clone()
          redirectUrl.pathname = '/login'
          redirectUrl.searchParams.set('error', 'deactivated')
          return NextResponse.redirect(redirectUrl)
        }
        const redirectUrl = request.nextUrl.clone()
        redirectUrl.pathname = profile.role === 'sv' ? '/sv/dashboard' : '/worker/dashboard'
        return NextResponse.redirect(redirectUrl)
      }
    }
    return supabaseResponse
  }

  // Protected paths: Must be logged in
  if (!user) {
    const redirectUrl = request.nextUrl.clone()
    redirectUrl.pathname = '/login'
    return NextResponse.redirect(redirectUrl)
  }

  // Fetch role and is_active status for role enforcement
  const { data: profile } = await supabase
    .from('users')
    .select('role, is_active')
    .eq('id', user.id)
    .single()

  if (!profile) {
    // Session exists but no user profile row
    const redirectUrl = request.nextUrl.clone()
    redirectUrl.pathname = '/login'
    return NextResponse.redirect(redirectUrl)
  }

  // Enforce deactivation check for workers
  if (profile.role === 'worker' && !profile.is_active) {
    await supabase.auth.signOut()
    const redirectUrl = request.nextUrl.clone()
    redirectUrl.pathname = '/login'
    redirectUrl.searchParams.set('error', 'deactivated')
    return NextResponse.redirect(redirectUrl)
  }

  // Role routing enforcement
  if (profile.role === 'sv') {
    // SV cannot access /worker/*
    if (pathname.startsWith('/worker')) {
      const redirectUrl = request.nextUrl.clone()
      redirectUrl.pathname = '/sv/dashboard'
      return NextResponse.redirect(redirectUrl)
    }
    // Redirect root / or /dashboard to SV dashboard
    if (pathname === '/' || pathname === '/dashboard') {
      const redirectUrl = request.nextUrl.clone()
      redirectUrl.pathname = '/sv/dashboard'
      return NextResponse.redirect(redirectUrl)
    }
  } else if (profile.role === 'worker') {
    // Worker cannot access /sv/*
    if (pathname.startsWith('/sv')) {
      const redirectUrl = request.nextUrl.clone()
      redirectUrl.pathname = '/worker/dashboard'
      return NextResponse.redirect(redirectUrl)
    }
    // Redirect root / or /dashboard to Worker dashboard
    if (pathname === '/' || pathname === '/dashboard') {
      const redirectUrl = request.nextUrl.clone()
      redirectUrl.pathname = '/worker/dashboard'
      return NextResponse.redirect(redirectUrl)
    }
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
