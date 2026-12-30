'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { User, Branch } from '@/lib/types'
import {
  Shield, Mail, Phone, MapPin, Users, Calendar,
  KeyRound, CheckCircle2, Loader2, ArrowRight
} from 'lucide-react'
import Link from 'next/link'

export default function SVProfilePage() {
  const supabase = createClient()

  const [profile, setProfile] = useState<User | null>(null)
  const [branches, setBranches] = useState<Branch[]>([])
  const [workersCount, setWorkersCount] = useState<number>(0)
  const [shiftsCount, setShiftsCount] = useState<number>(0)
  const [loading, setLoading] = useState(true)
  const [resetSent, setResetSent] = useState(false)
  const [resetLoading, setResetLoading] = useState(false)

  const fetchData = useCallback(async () => {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const [
      { data: profileData },
      { data: branchesData },
      { count: workersTotal },
      { count: shiftsTotal },
    ] = await Promise.all([
      supabase.from('users').select('*').eq('id', user.id).single(),
      supabase.from('branches').select('*').eq('sv_id', user.id),
      supabase.from('users').select('*', { count: 'exact', head: true }).eq('sv_id', user.id).eq('role', 'worker'),
      supabase.from('shifts').select('*', { count: 'exact', head: true }).eq('sv_id', user.id),
    ])

    setProfile(profileData)
    setBranches(branchesData || [])
    setWorkersCount(workersTotal || 0)
    setShiftsCount(shiftsTotal || 0)
    setLoading(false)
  }, [supabase])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  async function handleSendReset() {
    if (!profile?.email) return
    setResetLoading(true)
    const { error } = await supabase.auth.resetPasswordForEmail(profile.email, {
      redirectTo: `${window.location.origin}/login`,
    })
    setResetLoading(false)
    if (!error) {
      setResetSent(true)
      setTimeout(() => setResetSent(false), 5000)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin" style={{ color: 'var(--primary)' }} />
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold">Supervisor Profile</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
          Manage your account credentials and managerial operational scope
        </p>
      </div>

      {/* Main Profile Card */}
      <div
        className="rounded-3xl p-6 sm:p-8 relative overflow-hidden"
        style={{
          background: 'linear-gradient(135deg, rgba(114, 28, 36, 0.08), rgba(212, 175, 55, 0.08))',
          border: '1px solid rgba(212, 175, 55, 0.45)',
        }}
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
          <div
            className="w-20 h-20 rounded-2xl flex items-center justify-center text-3xl font-bold flex-shrink-0 shadow-lg"
            style={{ background: 'linear-gradient(135deg, var(--primary-burgundy), #58151C)', color: 'var(--secondary-gold)', border: '1px solid var(--secondary-gold)' }}
          >
            {profile?.name?.charAt(0).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold truncate">{profile?.name}</h2>
              <span className="badge-burgundy text-xs px-2.5 py-0.5 rounded-full font-semibold">
                Supervisor
              </span>
              <span className="badge-green text-xs px-2.5 py-0.5 rounded-full font-medium">
                Active Account
              </span>
            </div>

            <div className="flex flex-wrap gap-4 mt-4 text-xs" style={{ color: 'var(--muted-foreground)' }}>
              <div className="flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#721C24]" />
                <span>{profile?.email}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-[#721C24]" />
                <span>{profile?.phone || 'No phone set'}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#856404]" />
                <span>Member since {profile?.created_at ? new Date(profile.created_at).toLocaleDateString() : 'N/A'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Operational Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link href="/sv/workers" className="glass rounded-2xl p-5 card-hover block">
          <div className="flex items-center justify-between mb-2">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-[#FDF2F4] text-[#721C24] border border-[#F5C2C7]">
              <Users className="w-5 h-5" />
            </div>
            <ArrowRight className="w-4 h-4" style={{ color: 'var(--muted-foreground)' }} />
          </div>
          <div className="text-2xl font-bold text-black">{workersCount}</div>
          <div className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
            Assigned Workers
          </div>
        </Link>

        <Link href="/sv/branches" className="glass rounded-2xl p-5 card-hover block">
          <div className="flex items-center justify-between mb-2">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-[#FEF9E7] text-[#856404] border border-[#F3D97D]">
              <MapPin className="w-5 h-5" />
            </div>
            <ArrowRight className="w-4 h-4" style={{ color: 'var(--muted-foreground)' }} />
          </div>
          <div className="text-2xl font-bold text-[#856404]">{branches.length}</div>
          <div className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
            Workplace Branches
          </div>
        </Link>

        <Link href="/sv/shifts" className="glass rounded-2xl p-5 card-hover block">
          <div className="flex items-center justify-between mb-2">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-[#FDF2F4] text-[#721C24] border border-[#F5C2C7]">
              <Calendar className="w-5 h-5" />
            </div>
            <ArrowRight className="w-4 h-4" style={{ color: 'var(--muted-foreground)' }} />
          </div>
          <div className="text-2xl font-bold text-[#721C24]">{shiftsCount}</div>
          <div className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
            Total Shifts Scheduled
          </div>
        </Link>
      </div>

      {/* Security & Password Settings */}
      <div className="glass rounded-2xl p-6" style={{ border: '1px solid var(--border)' }}>
        <div className="flex items-center gap-3 mb-4">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-[#FEF9E7] text-[#856404] border border-[#F3D97D]">
            <KeyRound className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold">Security & Credentials</h3>
            <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
              Password recovery and role permissions
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl"
            style={{ background: 'var(--accent)', border: '1px solid var(--border)' }}>
            <div>
              <div className="text-xs font-semibold">Reset Account Password</div>
              <div className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
                Sends a secure password reset link to <span className="font-medium text-black">{profile?.email}</span>
              </div>
            </div>
            <button
              onClick={handleSendReset}
              disabled={resetLoading || resetSent}
              className="px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 self-start sm:self-auto transition-all"
              style={{
                background: resetSent ? '#ecfdf5' : 'var(--card)',
                border: resetSent ? '1px solid #a7f3d0' : '1px solid var(--border)',
                color: resetSent ? '#047857' : 'var(--foreground)',
              }}
            >
              {resetLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Sending...
                </>
              ) : resetSent ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  Reset Link Sent!
                </>
              ) : (
                'Send Reset Email'
              )}
            </button>
          </div>

          <div className="p-4 rounded-xl text-xs space-y-1.5"
            style={{ background: 'var(--primary-burgundy-light)', border: '1px solid var(--primary-burgundy-border)' }}>
            <div className="flex items-center gap-2 font-semibold text-[#721C24]">
              <Shield className="w-3.5 h-3.5 text-[#721C24]" />
              <span>Privilege Protection Active</span>
            </div>
            <p style={{ color: 'var(--muted-foreground)' }}>
              Per PostgreSQL trigger <code className="text-[11px] px-1.5 py-0.5 rounded bg-white text-[#721C24] border border-[#F5C2C7] font-mono">trg_protect_user_columns</code>, sensitive fields (role, email, assigned supervisor) cannot be escalated or modified from client requests.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
