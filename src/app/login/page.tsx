'use client'

import { useState, useEffect, Suspense } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  Eye,
  EyeOff,
  Loader2,
  CalendarCheck,
  MapPin,
  BarChart3,
  Lock,
  Mail,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  Clock,
} from 'lucide-react'
import { MySVLogo } from '@/components/ui/MySVLogo'

interface TransitionState {
  name: string
  role: 'sv' | 'worker'
  targetPath: string
}

function getMalaysiaClock(): { time: string; date: string } {
  const now = new Date()
  const time = now.toLocaleTimeString('en-MY', {
    timeZone: 'Asia/Kuala_Lumpur',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
  const date = now.toLocaleDateString('en-MY', {
    timeZone: 'Asia/Kuala_Lumpur',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  return { time, date }
}

function LoginForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [errorKey, setErrorKey] = useState(0)
  const [showForgot, setShowForgot] = useState(false)
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotSent, setForgotSent] = useState(false)
  const [forgotLoading, setForgotLoading] = useState(false)
  const [transition, setTransition] = useState<TransitionState | null>(null)
  const [clock, setClock] = useState<{ time: string; date: string } | null>(null)
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 })

  const router = useRouter()
  const searchParams = useSearchParams()
  const supabase = createClient()

  // Live Malaysia clock (client-mounted to avoid hydration mismatch)
  useEffect(() => {
    const updateClock = () => setClock(getMalaysiaClock())
    updateClock()
    const timer = setInterval(updateClock, 15000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (searchParams.get('error') === 'deactivated') {
      setError('Your account has been deactivated by the supervisor. Please contact operations management.')
      setErrorKey((k) => k + 1)
    }
  }, [searchParams])

  function triggerError(msg: string) {
    setError(msg)
    setErrorKey((k) => k + 1)
  }

  function handleShowcaseMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const nx = (e.clientX - rect.left) / rect.width - 0.5
    const ny = (e.clientY - rect.top) / rect.height - 0.5
    setTilt({
      rx: Number((-ny * 16).toFixed(2)),
      ry: Number((nx * 18).toFixed(2)),
    })
  }

  function handleShowcaseMouseLeave() {
    setTilt({ rx: 0, ry: 0 })
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const { data, error: authError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })

    if (authError) {
      triggerError(
        authError.message === 'Failed to fetch'
          ? 'Cannot connect to authentication service. Please check your network connection.'
          : authError.message
      )
      setLoading(false)
      return
    }

    const { data: profile } = await supabase
      .from('users')
      .select('name, role, is_active')
      .eq('id', data.user.id)
      .single()

    if (!profile) {
      triggerError('User profile not found.')
      await supabase.auth.signOut()
      setLoading(false)
      return
    }

    if (profile.role === 'worker' && !profile.is_active) {
      await supabase.auth.signOut()
      triggerError('Your account has been deactivated by the supervisor. Please contact operations management.')
      setLoading(false)
      return
    }

    const targetPath = profile.role === 'sv' ? '/sv/dashboard' : '/worker/dashboard'

    // Prefetch destination immediately while playing branded MySV splash animation
    router.prefetch(targetPath)
    setTransition({
      name: profile.name || (profile.role === 'sv' ? 'Supervisor' : 'Team Member'),
      role: profile.role === 'sv' ? 'sv' : 'worker',
      targetPath,
    })

    setTimeout(() => {
      router.push(targetPath)
      router.refresh()
    }, 1350)
  }

  async function handleForgotPassword(e: React.FormEvent) {
    e.preventDefault()
    setForgotLoading(true)
    setError('')

    const { error: resetError } = await supabase.auth.resetPasswordForEmail(forgotEmail.trim(), {
      redirectTo: `${window.location.origin}/login`,
    })

    if (resetError) {
      triggerError(resetError.message)
    } else {
      setForgotSent(true)
    }
    setForgotLoading(false)
  }

  return (
    <div className="min-h-dvh lg:h-dvh lg:overflow-hidden w-full flex flex-col lg:flex-row bg-[var(--background)] relative overflow-x-hidden">
      {/* ================================================================ */}
      {/* POST-LOGIN CINEMATIC BRAND SPLASH OVERLAY                        */}
      {/* ================================================================ */}
      {transition && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center p-6 text-white bg-gradient-to-br from-[#5A1119] via-[#721C24] to-[#26060A] animate-mysv-overlay overflow-hidden"
          role="status"
          aria-live="polite"
        >
          <div className="absolute inset-0 login-grid-pattern opacity-45 pointer-events-none" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[34rem] h-[34rem] rounded-full bg-[#D4AF37]/15 blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col items-center text-center max-w-sm w-full">
            <div className="relative flex items-center justify-center w-36 h-36 mb-7">
              <span className="absolute inset-2 rounded-full border border-[#D4AF37]/45 animate-mysv-ring-1" />
              <span className="absolute inset-2 rounded-full border border-[#D4AF37]/30 animate-mysv-ring-2" />
              <span className="absolute inset-0 rounded-full border border-dashed border-[#D4AF37]/40 animate-mysv-orbit" />
              <div className="relative animate-mysv-logo-pop">
                <MySVLogo className="w-20 h-20 shadow-2xl" bordered />
                <span className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-emerald-500 border-2 border-[#5A1119] flex items-center justify-center shadow-lg">
                  <CheckCircle2 className="w-4 h-4 text-white" />
                </span>
              </div>
            </div>

            <div className="animate-mysv-fade-up-1 flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-[#D4AF37]/40 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#F5DC8B] mb-3">
              <Sparkles className="w-3 h-3 text-[#D4AF37]" />
              <span>
                {transition.role === 'sv' ? 'Supervisor Portal' : 'Worker Portal'}
              </span>
            </div>

            <h2 className="animate-mysv-fade-up-2 font-heading text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Welcome back, <span className="text-gold-shimmer">{transition.name.split(' ')[0]}</span>
            </h2>

            <p className="animate-mysv-fade-up-3 text-xs sm:text-sm text-white/75 mt-2">
              Identity verified. Preparing your MySV workspace...
            </p>

            <div className="animate-mysv-fade-up-3 w-56 h-1.5 rounded-full bg-white/15 overflow-hidden mt-7 border border-white/10">
              <div className="h-full w-full rounded-full bg-gradient-to-r from-[#C99D24] via-[#F5DC8B] to-[#D4AF37] animate-mysv-progress" />
            </div>

            <p className="animate-mysv-fade-up-4 text-[11px] text-white/45 mt-4 tracking-wide">
              MySV | Workforce Operations Suite
            </p>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MOBILE COMPACT BRAND HEADER (< lg)                               */}
      {/* ================================================================ */}
      <div className="lg:hidden relative bg-gradient-to-br from-[#62141D] via-[#721C24] to-[#3B0A10] text-white px-5 pt-6 pb-14 overflow-hidden flex-shrink-0">
        <div className="absolute inset-0 login-grid-pattern opacity-40 pointer-events-none" />
        <div className="absolute -top-12 -right-12 w-52 h-52 rounded-full bg-[#D4AF37]/20 blur-3xl animate-mysv-float pointer-events-none" />
        <div className="absolute -bottom-16 -left-10 w-44 h-44 rounded-full bg-black/30 blur-2xl animate-mysv-float-reverse pointer-events-none" />

        <div className="relative z-10 max-w-md mx-auto flex items-center justify-between gap-2 animate-mysv-fade-up">
          <div className="flex items-center gap-2.5">
            <MySVLogo className="w-10 h-10" bordered />
            <div>
              <span className="font-extrabold text-lg tracking-tight text-white block leading-none">
                MySV
              </span>
              <span className="text-[10px] text-[#F0D277] font-semibold uppercase tracking-[0.16em] block mt-1">
                Workforce Operations
              </span>
            </div>
          </div>

          {clock && (
            <div className="px-2.5 py-1 rounded-full bg-black/25 border border-[#D4AF37]/35 backdrop-blur-xs flex items-center gap-1.5 text-[11px] text-white/90 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="tabular-nums">{clock.time}</span>
            </div>
          )}
        </div>
      </div>

      {/* ================================================================ */}
      {/* DESKTOP 3D ANIMATED BRAND SHOWCASE PANEL (>= lg, LOCKED 100dvh)  */}
      {/* ================================================================ */}
      <div
        onMouseMove={handleShowcaseMouseMove}
        onMouseLeave={handleShowcaseMouseLeave}
        className="hidden lg:flex lg:w-[54%] xl:w-[55%] h-full bg-gradient-to-br from-[#5A1119] via-[#721C24] to-[#2B060B] text-white p-8 xl:p-12 flex-col justify-between relative overflow-hidden select-none"
      >
        {/* Layered Background Grid & Breathing Ambient Orbs */}
        <div className="absolute inset-0 login-grid-pattern opacity-45 pointer-events-none" />
        <div className="absolute -top-20 right-[-8%] w-[26rem] h-[26rem] bg-[#D4AF37]/18 rounded-full blur-3xl animate-mysv-float pointer-events-none" />
        <div className="absolute -bottom-24 -left-16 w-[28rem] h-[28rem] bg-black/40 rounded-full blur-3xl animate-mysv-float-reverse pointer-events-none" />
        <div className="absolute inset-y-0 right-0 w-px bg-gradient-to-b from-transparent via-[#D4AF37]/45 to-transparent pointer-events-none" />

        {/* Top Bar: Brand Mark + Live Malaysia Timestamp */}
        <div className="relative z-10 flex items-center justify-between gap-4 animate-mysv-fade-up">
          <div className="flex items-center gap-3">
            <MySVLogo className="w-11 h-11" bordered />
            <div>
              <span className="font-extrabold text-xl tracking-tight text-white block leading-none">
                MySV
              </span>
              <span className="text-[10px] text-[#F0D277] font-semibold uppercase tracking-[0.2em] block mt-1">
                Workforce Operations
              </span>
            </div>
          </div>

          {clock && (
            <div className="px-3.5 py-1.5 rounded-full bg-black/25 border border-[#D4AF37]/40 backdrop-blur-sm flex items-center gap-2 text-xs text-white/95 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <Clock className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span className="font-semibold tabular-nums">{clock.time}</span>
              <span className="text-white/40">|</span>
              <span className="text-white/80">{clock.date}</span>
            </div>
          )}
        </div>

        {/* Interactive 3D Floating Orbital Brand Sculpture */}
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center my-2">
          <div
            className="relative w-72 h-72 xl:w-80 xl:h-80 flex items-center justify-center"
            style={{ perspective: '1100px' }}
          >
            {/* Soft Volumetric Gold Core Halo */}
            <div className="absolute w-56 h-56 rounded-full bg-radial from-[#D4AF37]/25 via-[#D4AF37]/5 to-transparent blur-2xl pointer-events-none" />

            {/* 3D Mouse-Interactive Stage */}
            <div
              className="relative w-full h-full flex items-center justify-center transition-transform duration-300 ease-out"
              style={{
                transformStyle: 'preserve-3d',
                transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              }}
            >
              {/* Expanding Radar Pulse Waves */}
              <div
                className="absolute w-44 h-44 rounded-full border border-[#D4AF37]/35 animate-mysv-ring-1 pointer-events-none"
                style={{ transform: 'translateZ(-24px)' }}
              />
              <div
                className="absolute w-44 h-44 rounded-full border border-[#D4AF37]/25 animate-mysv-ring-2 pointer-events-none"
                style={{ transform: 'translateZ(-24px)' }}
              />

              {/* 3D Tilted Orbital Ring 1 with Orbiting Gold Node */}
              <div
                className="absolute w-72 h-72 xl:w-80 xl:h-80 rounded-full pointer-events-none"
                style={{
                  transformStyle: 'preserve-3d',
                  transform: 'rotateX(68deg) rotateZ(-18deg)',
                }}
              >
                <div className="w-full h-full rounded-full border border-[#D4AF37]/45 animate-mysv-orbit-slow relative">
                  <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-[#F5DC8B] shadow-[0_0_16px_4px_rgba(245,220,139,0.75)]" />
                  <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-[#D4AF37]/90 shadow-[0_0_10px_2px_rgba(212,175,55,0.6)]" />
                </div>
              </div>

              {/* 3D Tilted Orbital Ring 2 (Counter-Rotating) */}
              <div
                className="absolute w-64 h-64 xl:w-72 xl:h-72 rounded-full pointer-events-none"
                style={{
                  transformStyle: 'preserve-3d',
                  transform: 'rotateX(66deg) rotateZ(28deg)',
                }}
              >
                <div className="w-full h-full rounded-full border border-dashed border-[#D4AF37]/35 animate-mysv-orbit-reverse relative">
                  <span className="absolute top-1/2 -right-1.5 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-white/90 shadow-[0_0_14px_3px_rgba(255,255,255,0.6)]" />
                </div>
              </div>

              {/* Flat Vertical Precision Ring */}
              <div
                className="absolute w-52 h-52 xl:w-56 xl:h-56 rounded-full border border-white/10 pointer-events-none"
                style={{ transform: 'translateZ(-10px)' }}
              />

              {/* Levitating Center 3D Glass Medallion with MySV Shield */}
              <div
                className="relative animate-mysv-levitate"
                style={{ transformStyle: 'preserve-3d' }}
              >
                <div
                  className="relative w-36 h-36 xl:w-40 xl:h-40 rounded-[2rem] bg-gradient-to-br from-white/16 via-white/8 to-black/25 border border-[#D4AF37]/55 backdrop-blur-md shadow-[0_28px_60px_-15px_rgba(0,0,0,0.6),inset_0_1px_1px_rgba(255,255,255,0.28)] flex items-center justify-center overflow-hidden"
                  style={{ transform: 'translateZ(28px)' }}
                >
                  {/* Animated Diagonal Metallic Sheen */}
                  <div className="absolute inset-0 pointer-events-none overflow-hidden">
                    <div className="w-1/2 h-full bg-gradient-to-r from-transparent via-white/20 to-transparent animate-mysv-sheen" />
                  </div>

                  {/* Inner Gold Bevel Frame */}
                  <div className="absolute inset-2.5 rounded-[1.4rem] border border-[#D4AF37]/25 pointer-events-none" />

                  <MySVLogo className="w-20 h-20 xl:w-24 xl:h-24 relative z-10 shadow-2xl" bordered />
                </div>
              </div>

              {/* 4 Pure-Icon Floating 3D Satellite Orbs (Zero Text Clutter) */}
              <div
                className="absolute top-3 left-5 w-10 h-10 rounded-2xl bg-[#4E1018]/80 border border-[#D4AF37]/45 backdrop-blur-md shadow-xl flex items-center justify-center text-[#F5DC8B] animate-mysv-bob-a"
                aria-hidden="true"
              >
                <MapPin className="w-4 h-4" />
              </div>

              <div
                className="absolute top-6 right-3 w-10 h-10 rounded-2xl bg-[#4E1018]/80 border border-[#D4AF37]/45 backdrop-blur-md shadow-xl flex items-center justify-center text-[#F5DC8B] animate-mysv-bob-b"
                aria-hidden="true"
              >
                <CalendarCheck className="w-4 h-4" />
              </div>

              <div
                className="absolute bottom-5 left-3 w-10 h-10 rounded-2xl bg-[#4E1018]/80 border border-[#D4AF37]/45 backdrop-blur-md shadow-xl flex items-center justify-center text-[#F5DC8B] animate-mysv-bob-b"
                aria-hidden="true"
              >
                <BarChart3 className="w-4 h-4" />
              </div>

              <div
                className="absolute bottom-3 right-6 w-10 h-10 rounded-2xl bg-[#4E1018]/80 border border-[#D4AF37]/45 backdrop-blur-md shadow-xl flex items-center justify-center text-[#F5DC8B] animate-mysv-bob-a"
                aria-hidden="true"
              >
                <ShieldCheck className="w-4 h-4" />
              </div>
            </div>
          </div>

          {/* Minimal Sculptural Identity Label */}
          <div className="text-center mt-5 animate-mysv-fade-up-2">
            <h1 className="font-heading text-3xl xl:text-4xl font-bold tracking-tight text-gold-shimmer">
              MySV
            </h1>
            <p className="text-[11px] xl:text-xs font-semibold uppercase tracking-[0.26em] text-white/75 mt-1.5">
              Workforce Operations Portal
            </p>
          </div>
        </div>

        {/* Bottom Minimal Footer */}
        <div className="relative z-10 flex items-center justify-between text-xs text-white/55 pt-3 border-t border-white/10">
          <span>&copy; 2026 MySV Systems Sdn Bhd</span>
          <span className="flex items-center gap-1.5 text-[#F0D277]/90 font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37]" />
            Malaysia Time (UTC+8)
          </span>
        </div>
      </div>

      {/* ================================================================ */}
      {/* RIGHT / LOWER AUTHENTICATION PANEL                               */}
      {/* ================================================================ */}
      <div className="flex-1 lg:w-[46%] xl:w-[45%] flex items-start lg:items-center justify-center px-4 sm:px-8 pb-8 lg:py-8 -mt-8 lg:mt-0 relative login-dot-pattern">
        <div className="hidden lg:block absolute top-10 right-10 w-64 h-64 rounded-full bg-[#D4AF37]/10 blur-3xl pointer-events-none" />
        <div className="hidden lg:block absolute bottom-10 left-8 w-56 h-56 rounded-full bg-[#721C24]/5 blur-3xl pointer-events-none" />

        <div className="w-full max-w-[420px] relative z-10 animate-mysv-fade-up-1">
          {/* Elevated Auth Card */}
          <div className="bg-white rounded-3xl border border-[#E6DDD0] shadow-[0_20px_50px_-15px_rgba(78,16,24,0.16)] overflow-hidden">
            {/* Signature Brand Hairline Bar */}
            <div className="h-1.5 w-full bg-gradient-to-r from-[#721C24] via-[#D4AF37] to-[#721C24]" />

            <div className="p-6 sm:p-8 space-y-5">
              {/* Card Header */}
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FDF2F4] border border-[#F5C2C7] text-[11px] font-semibold text-[#721C24] mb-0.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#721C24]" />
                  <span>{showForgot ? 'Account Recovery' : 'Staff & Supervisor Portal'}</span>
                </div>
                <h2 className="font-heading text-2xl sm:text-[1.65rem] font-bold tracking-tight text-black">
                  {showForgot ? 'Reset your password' : 'Sign in to MySV'}
                </h2>
                <p className="text-xs sm:text-sm text-[#524B4C] leading-relaxed">
                  {showForgot
                    ? 'Enter your registered email address to receive a password reset link.'
                    : 'Enter your work credentials to continue.'}
                </p>
              </div>

              {/* Animated Error Banner */}
              {error && (
                <div
                  key={errorKey}
                  className="animate-mysv-shake p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0 text-rose-700" />
                  <span className="leading-relaxed font-medium">{error}</span>
                </div>
              )}

              {!showForgot ? (
                <form onSubmit={handleLogin} className="space-y-4">
                  {/* Email Input */}
                  <div>
                    <label
                      htmlFor="login-email"
                      className="block text-xs font-semibold text-black mb-1.5"
                    >
                      Corporate Email
                    </label>
                    <div className="relative group">
                      <Mail className="w-4 h-4 text-[#7A6F70] group-focus-within:text-[#721C24] absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors pointer-events-none" />
                      <input
                        id="login-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@company.com"
                        required
                        autoComplete="email"
                        disabled={loading || !!transition}
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-[#D6CFD0] bg-[#FCFBFA] focus:bg-white focus:border-[#721C24] transition-all text-black placeholder:text-neutral-400"
                      />
                    </div>
                  </div>

                  {/* Password Input */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="login-password"
                        className="text-xs font-semibold text-black"
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setShowForgot(true)
                          setError('')
                        }}
                        className="text-xs font-semibold text-[#721C24] hover:text-[#58151C] hover:underline transition-colors"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative group">
                      <Lock className="w-4 h-4 text-[#7A6F70] group-focus-within:text-[#721C24] absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors pointer-events-none" />
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        required
                        autoComplete="current-password"
                        disabled={loading || !!transition}
                        className="w-full pl-10 pr-10 py-2.5 text-sm rounded-xl border border-[#D6CFD0] bg-[#FCFBFA] focus:bg-white focus:border-[#721C24] transition-all text-black placeholder:text-neutral-400"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#524B4C] hover:text-black p-1.5 rounded-lg hover:bg-[#F5F2F2] transition-colors"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Primary Sign-In CTA */}
                  <button
                    type="submit"
                    disabled={loading || !!transition}
                    className="group relative w-full py-3 px-4 mt-1 rounded-xl font-semibold text-sm text-white bg-gradient-to-r from-[#721C24] via-[#7F2029] to-[#58151C] hover:from-[#5E161D] hover:to-[#471015] border border-[#D4AF37]/50 shadow-[0_8px_20px_-6px_rgba(114,28,36,0.55)] hover:shadow-[0_12px_24px_-6px_rgba(114,28,36,0.65)] active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-65 overflow-hidden"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
                        <span>Verifying credentials...</span>
                      </>
                    ) : (
                      <>
                        <span>Sign In to Workspace</span>
                        <ArrowRight className="w-4 h-4 text-[#F0D277] group-hover:translate-x-1 transition-transform" />
                      </>
                    )}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleForgotPassword} className="space-y-4">
                  {forgotSent ? (
                    <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs space-y-2">
                      <div className="flex items-center gap-2 font-bold text-sm text-emerald-700">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        Recovery Email Sent
                      </div>
                      <p className="text-neutral-700 leading-relaxed">
                        If an account exists for <strong className="text-emerald-900">{forgotEmail}</strong>, password reset instructions have been dispatched.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setShowForgot(false)
                          setForgotSent(false)
                        }}
                        className="text-xs font-semibold text-emerald-700 hover:underline pt-2 block"
                      >
                        &larr; Back to sign in
                      </button>
                    </div>
                  ) : (
                    <>
                      <div>
                        <label
                          htmlFor="forgot-email"
                          className="block text-xs font-semibold text-black mb-1.5"
                        >
                          Registered Email Address
                        </label>
                        <div className="relative group">
                          <Mail className="w-4 h-4 text-[#7A6F70] group-focus-within:text-[#721C24] absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors pointer-events-none" />
                          <input
                            id="forgot-email"
                            type="email"
                            value={forgotEmail}
                            onChange={(e) => setForgotEmail(e.target.value)}
                            placeholder="name@company.com"
                            required
                            className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-[#D6CFD0] bg-[#FCFBFA] focus:bg-white focus:border-[#721C24] transition-all text-black placeholder:text-neutral-400"
                          />
                        </div>
                      </div>

                      <div className="flex gap-2.5 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setShowForgot(false)
                            setError('')
                          }}
                          className="flex-1 py-2.5 px-3 rounded-xl border border-[#D6CFD0] text-black text-xs font-semibold hover:bg-[#F5F2F2] transition-colors"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={forgotLoading}
                          className="flex-1 py-2.5 px-3 rounded-xl bg-[#721C24] hover:bg-[#58151C] border border-[#D4AF37]/40 text-white text-xs font-semibold transition-colors disabled:opacity-60 flex items-center justify-center gap-1.5"
                        >
                          {forgotLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4AF37]" /> : 'Send Recovery Link'}
                        </button>
                      </div>
                    </>
                  )}
                </form>
              )}

              {/* Security Footer Inside Card */}
              <div className="pt-3.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-[11px] text-[#524B4C]">
                <span className="flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#856404]" />
                  <span>Encrypted Session</span>
                </span>
                <span className="text-[#7A6F70]">Role-Protected Access</span>
              </div>
            </div>
          </div>

          <p className="lg:hidden text-center text-[11px] text-[#7A6F70] mt-5">
            &copy; 2026 MySV Systems Sdn Bhd. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#5E131B] via-[#721C24] to-[#34090E] text-white">
          <MySVLogo className="w-14 h-14 animate-pulse" bordered />
          <Loader2 className="w-5 h-5 animate-spin text-[#D4AF37]" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  )
}
