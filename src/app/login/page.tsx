'use client'

import { useState, useEffect, Suspense } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter, useSearchParams } from 'next/navigation'
import { Eye, EyeOff, Loader2, CalendarCheck, MapPin, CreditCard, Lock, CheckCircle2, AlertCircle } from 'lucide-react'
import { MySVLogo } from '@/components/ui/MySVLogo'

function LoginForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [showForgot, setShowForgot] = useState(false)
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotSent, setForgotSent] = useState(false)
  const [forgotLoading, setForgotLoading] = useState(false)
  const router = useRouter()
  const searchParams = useSearchParams()
  const supabase = createClient()

  useEffect(() => {
    if (searchParams.get('error') === 'deactivated') {
      setError('Your account has been deactivated by the supervisor. Please contact operations management.')
    }
  }, [searchParams])

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const { data, error: authError } = await supabase.auth.signInWithPassword({ email, password })

    if (authError) {
      setError(
        authError.message === 'Failed to fetch'
          ? 'Cannot connect to authentication service. Please check your network connection.'
          : authError.message
      )
      setLoading(false)
      return
    }

    const { data: profile } = await supabase
      .from('users')
      .select('role, is_active')
      .eq('id', data.user.id)
      .single()

    if (!profile) {
      setError('User profile not found.')
      await supabase.auth.signOut()
      setLoading(false)
      return
    }

    if (profile.role === 'worker' && !profile.is_active) {
      await supabase.auth.signOut()
      setError('Your account has been deactivated by the supervisor. Please contact operations management.')
      setLoading(false)
      return
    }

    if (profile.role === 'sv') {
      router.push('/sv/dashboard')
    } else {
      router.push('/worker/dashboard')
    }
    router.refresh()
  }

  async function handleForgotPassword(e: React.FormEvent) {
    e.preventDefault()
    setForgotLoading(true)

    const { error: resetError } = await supabase.auth.resetPasswordForEmail(forgotEmail, {
      redirectTo: `${window.location.origin}/reset-password`,
    })

    if (resetError) {
      setError(resetError.message)
    } else {
      setForgotSent(true)
    }
    setForgotLoading(false)
  }

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-[var(--background)]">
      {/* Left Marketing / Brand Panel (Desktop) */}
      <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-[#7B1F29] via-[#721C24] to-[#4E1018] text-white p-12 lg:p-16 flex-col justify-between relative overflow-hidden">
        {/* Subtle background radial glow */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-[#D4AF37]/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-black/25 rounded-full blur-3xl pointer-events-none" />

        {/* Brand Header */}
        <div className="relative z-10 flex items-center gap-3">
          <MySVLogo className="w-11 h-11" bordered />
          <div>
            <span className="font-extrabold text-xl tracking-tight text-white block leading-none">
              MySV
            </span>
            <span className="text-xs text-[#D4AF37] font-semibold uppercase tracking-wider block mt-1">
              Workforce Operations
            </span>
          </div>
        </div>

        {/* Feature Highlights */}
        <div className="relative z-10 my-auto py-12 space-y-8 max-w-lg">
          <div>
            <h1 className="font-heading text-3xl font-semibold tracking-tight text-white sm:text-4xl leading-tight">
              Streamlined Workforce Operations &amp; Attendance Verification
            </h1>
            <p className="mt-3 text-sm text-white/75 leading-relaxed">
              Purpose-built operations suite for Malaysian shift-based businesses, retail branches, and multi-outlet teams.
            </p>
          </div>

          <div className="space-y-5">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-white/10 border border-[#D4AF37]/50 flex items-center justify-center text-[#D4AF37] flex-shrink-0">
                <CalendarCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Shift Roster Automation</h3>
                <p className="text-xs text-white/75 mt-0.5 leading-relaxed">
                  Weekly visual scheduling with conflict prevention and instant schedule distribution.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-white/10 border border-[#D4AF37]/50 flex items-center justify-center text-[#D4AF37] flex-shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Geofenced GPS Verification</h3>
                <p className="text-xs text-white/75 mt-0.5 leading-relaxed">
                  Real-time location checks that audit staff punches within branch boundaries.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-white/10 border border-[#D4AF37]/50 flex items-center justify-center text-[#D4AF37] flex-shrink-0">
                <CreditCard className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Secure Digital Payslips</h3>
                <p className="text-xs text-white/75 mt-0.5 leading-relaxed">
                  Protected monthly compensation statement generation and encrypted PDF access.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="relative z-10 text-xs text-white/55 flex items-center justify-between">
          <span>&copy; 2026 MySV Systems Sdn Bhd. All rights reserved.</span>
          <span className="text-[#D4AF37]/80">Workforce Operations Suite</span>
        </div>
      </div>

      {/* Right Login Form Panel */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-6 sm:p-12 min-h-screen">
        <div className="w-full max-w-md space-y-6">
          {/* Mobile Brand Header */}
          <div className="lg:hidden flex items-center gap-3 mb-6">
            <MySVLogo className="w-10 h-10" />
            <div>
              <span className="font-extrabold text-xl tracking-tight text-black block leading-none">
                MySV
              </span>
              <span className="text-xs text-[#721C24] font-semibold uppercase tracking-wider block mt-1">
                Workforce Operations
              </span>
            </div>
          </div>

          {/* Elevated Card */}
          <div className="bg-white p-8 rounded-2xl border border-[var(--border)] shadow-sm space-y-6">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-black">
                {showForgot ? 'Reset your password' : 'Sign in to your account'}
              </h2>
              <p className="text-xs sm:text-sm text-[#524B4C] mt-1">
                {showForgot
                  ? 'Enter your registered corporate email to receive a recovery link'
                  : 'Enter your credentials to access your workforce dashboard'}
              </p>
            </div>

            {error && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0 text-rose-700" />
                <span>{error}</span>
              </div>
            )}

            {!showForgot ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-black mb-1.5">
                    Corporate Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    required
                    autoComplete="email"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D6CFD0] focus:border-[#721C24] focus:ring-3 focus:ring-[#721C24]/15 transition-all text-black placeholder:text-neutral-400"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-black">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => { setShowForgot(true); setError('') }}
                      className="text-xs font-semibold text-[#721C24] hover:text-[#58151C] transition-colors"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      required
                      autoComplete="current-password"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D6CFD0] focus:border-[#721C24] focus:ring-3 focus:ring-[#721C24]/15 transition-all text-black placeholder:text-neutral-400 pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#524B4C] hover:text-black p-1"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 bg-[#721C24] hover:bg-[#58151C] border border-[#D4AF37]/40 text-white font-semibold text-sm rounded-lg shadow-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
                      <span>Authenticating...</span>
                    </>
                  ) : (
                    <span>Sign In</span>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleForgotPassword} className="space-y-4">
                {forgotSent ? (
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs space-y-2">
                    <div className="flex items-center gap-2 font-bold text-sm text-emerald-700">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      Recovery Email Sent
                    </div>
                    <p className="text-neutral-700 leading-relaxed">
                      If an account exists for <strong className="text-emerald-900">{forgotEmail}</strong>, password reset instructions have been dispatched.
                    </p>
                    <button
                      type="button"
                      onClick={() => { setShowForgot(false); setForgotSent(false) }}
                      className="text-xs font-semibold text-emerald-700 hover:underline pt-2 block"
                    >
                      &larr; Back to sign in
                    </button>
                  </div>
                ) : (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-black mb-1.5">
                        Registered Email Address
                      </label>
                      <input
                        type="email"
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="name@company.com"
                        required
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D6CFD0] focus:border-[#721C24] focus:ring-3 focus:ring-[#721C24]/15 transition-all text-black"
                      />
                    </div>

                    <div className="flex gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowForgot(false)}
                        className="flex-1 py-2 px-3 rounded-lg border border-[#D6CFD0] text-black text-xs font-semibold hover:bg-[#F5F2F2] transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={forgotLoading}
                        className="flex-1 py-2 px-3 rounded-lg bg-[#721C24] hover:bg-[#58151C] text-white text-xs font-semibold transition-colors disabled:opacity-60 flex items-center justify-center gap-1.5"
                      >
                        {forgotLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Send Link'}
                      </button>
                    </div>
                  </>
                )}
              </form>
            )}

            <div className="pt-4 border-t border-[var(--border-subtle)] flex items-center justify-center gap-2 text-[11px] text-[#524B4C]">
              <Lock className="w-3 h-3 text-[#856404]" />
              <span>256-bit SSL Encrypted • Session Authenticated</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[var(--background)]">
          <Loader2 className="w-6 h-6 animate-spin text-[#721C24]" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  )
}
