'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { User, Branch } from '@/lib/types'
import {
  User as UserIcon, Mail, Phone, MapPin, Shield,
  KeyRound, CheckCircle2, Loader2, ExternalLink, Calendar
} from 'lucide-react'

export default function WorkerProfilePage() {
  const supabase = createClient()

  const [profile, setProfile] = useState<User | null>(null)
  const [sv, setSv] = useState<User | null>(null)
  const [branch, setBranch] = useState<Branch | null>(null)
  const [loading, setLoading] = useState(true)
  const [resetSent, setResetSent] = useState(false)
  const [resetLoading, setResetLoading] = useState(false)

  const fetchData = useCallback(async () => {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    // 1. Fetch worker profile
    const { data: workerData, error: workerErr } = await supabase
      .from('users')
      .select('*, branch:branches!users_branch_id_fkey(*)')
      .eq('id', user.id)
      .single()

    if (workerErr) console.error('Error loading worker profile:', workerErr)

    setProfile(workerData)
    setBranch((workerData?.branch as Branch) || null)

    // 2. Fetch assigned Supervisor contact info if sv_id exists
    if (workerData?.sv_id) {
      const { data: svData } = await supabase
        .from('users')
        .select('*')
        .eq('id', workerData.sv_id)
        .single()

      setSv(svData)
    }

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
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold">My Profile</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
          Personal details, assigned branch & supervisor contacts
        </p>
      </div>

      {/* Worker Card */}
      <div
        className="rounded-2xl p-5 relative overflow-hidden"
        style={{
          background: 'linear-gradient(135deg, rgba(114, 28, 36, 0.08), rgba(212, 175, 55, 0.08))',
          border: '1px solid rgba(212, 175, 55, 0.45)',
        }}
      >
        <div className="flex items-center gap-4">
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center text-2xl font-bold flex-shrink-0 shadow-lg"
            style={{ background: 'linear-gradient(135deg, var(--primary-burgundy), #58151C)', color: 'var(--secondary-gold)', border: '1px solid var(--secondary-gold)' }}
          >
            {profile?.name?.charAt(0).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold truncate">{profile?.name}</h2>
              <span className="badge-gold text-[10px] px-2 py-0.5 rounded-full font-semibold">
                Worker
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-1">
              <span className={`text-[11px] px-2.5 py-0.5 rounded-full font-medium ${
                profile?.is_active ? 'badge-green' : 'badge-red'
              }`}>
                {profile?.is_active ? 'Active Account' : 'Deactivated'}
              </span>
            </div>

            <div className="mt-3 space-y-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>
              <div className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-[#721C24]" />
                <span className="truncate">{profile?.email}</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-[#721C24]" />
                <span>{profile?.phone || 'No phone set'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Assigned Supervisor Card per spec */}
      <div className="glass rounded-2xl p-5" style={{ border: '1px solid var(--border)' }}>
        <div className="flex items-center gap-2.5 mb-3">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center bg-[#FDF2F4] text-[#721C24] border border-[#F5C2C7]"
          >
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold">Assigned Supervisor</h3>
            <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
              Direct reporting manager
            </p>
          </div>
        </div>

        {sv ? (
          <div className="space-y-2.5 mt-3 pt-3 text-xs" style={{ borderTop: '1px solid var(--border)' }}>
            <div className="font-semibold text-sm">{sv.name}</div>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2" style={{ color: 'var(--muted-foreground)' }}>
                <Mail className="w-3.5 h-3.5" />
                {sv.email}
              </span>
              <a
                href={`mailto:${sv.email}`}
                className="badge-burgundy text-[11px] px-2.5 py-0.5 rounded-lg font-semibold"
              >
                Email
              </a>
            </div>
            {sv.phone && (
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2" style={{ color: 'var(--muted-foreground)' }}>
                  <Phone className="w-3.5 h-3.5" />
                  {sv.phone}
                </span>
                <a
                  href={`tel:${sv.phone}`}
                  className="badge-green text-[11px] px-2.5 py-0.5 rounded-lg font-semibold"
                >
                  Call
                </a>
              </div>
            )}
          </div>
        ) : (
          <div className="text-xs py-2" style={{ color: 'var(--muted-foreground)' }}>
            No supervisor assigned.
          </div>
        )}
      </div>

      {/* Assigned Branch Location Card */}
      <div className="glass rounded-2xl p-5" style={{ border: '1px solid var(--border)' }}>
        <div className="flex items-center gap-2.5 mb-3">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center bg-[#FEF9E7] text-[#856404] border border-[#F3D97D]"
          >
            <MapPin className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold">Assigned Workplace Branch</h3>
            <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
              Allowed clock-in geofence zone
            </p>
          </div>
        </div>

        {branch ? (
          <div className="space-y-2 mt-3 pt-3 text-xs" style={{ borderTop: '1px solid var(--border)' }}>
            <div className="font-semibold text-sm">{branch.name}</div>
            <div className="flex justify-between items-center" style={{ color: 'var(--muted-foreground)' }}>
              <span>Geofence Radius:</span>
              <span className="font-semibold text-[#721C24]">{branch.geofence_radius_meters}m</span>
            </div>
            <div className="flex justify-between items-center" style={{ color: 'var(--muted-foreground)' }}>
              <span>GPS Coordinates:</span>
              <span className="font-mono">{branch.latitude.toFixed(4)}, {branch.longitude.toFixed(4)}</span>
            </div>
            <a
              href={`https://www.google.com/maps?q=${branch.latitude},${branch.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 w-full py-2 px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors hover:border-[#D4AF37]"
              style={{ background: 'var(--accent)', border: '1px solid var(--border)', color: 'var(--muted-foreground)' }}
            >
              <ExternalLink className="w-3 h-3" />
              View Location Map
            </a>
          </div>
        ) : (
          <div className="text-xs py-2 text-[#856404] font-medium">
            No branch assigned. Contact your supervisor.
          </div>
        )}
      </div>

      {/* Password Reset */}
      <div className="glass rounded-2xl p-5" style={{ border: '1px solid var(--border)' }}>
        <div className="flex items-center gap-2.5 mb-2">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center bg-[#FDF2F4] text-[#721C24] border border-[#F5C2C7]"
          >
            <KeyRound className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold">Password & Security</h3>
            <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
              Send password reset link to your email
            </p>
          </div>
        </div>

        <button
          onClick={handleSendReset}
          disabled={resetLoading || resetSent}
          className="mt-3 w-full py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all shadow"
          style={{
            background: resetSent ? 'rgba(16, 185, 129, 0.15)' : 'var(--accent)',
            border: resetSent ? '1px solid rgba(16, 185, 129, 0.4)' : '1px solid var(--border)',
            color: resetSent ? '#059669' : 'var(--foreground)',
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
              Password Reset Link Sent!
            </>
          ) : (
            'Request Password Reset'
          )}
        </button>
      </div>
    </div>
  )
}
