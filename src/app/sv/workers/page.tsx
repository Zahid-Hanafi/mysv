'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { User, Branch } from '@/lib/types'
import {
  Users, UserPlus, Phone, Mail, MapPin, Loader2, CheckCircle2,
  XCircle, Power, AlertCircle, X, Search, Edit2, Eye, EyeOff, Check
} from 'lucide-react'
import { GridSkeleton } from '@/components/ui/Skeleton'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { validatePasswordStrength } from '@/lib/password-policy'

export default function SVWorkersPage() {
  const supabase = createClient()

  const [workers, setWorkers] = useState<User[]>([])
  const [branches, setBranches] = useState<Branch[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | 'active' | 'inactive'>('all')

  // Create Modal state
  const [showModal, setShowModal] = useState(false)
  const [formName, setFormName] = useState('')
  const [formEmail, setFormEmail] = useState('')
  const [formPassword, setFormPassword] = useState('Password123!')
  const [showCreatePassword, setShowCreatePassword] = useState(true)
  const [formPhone, setFormPhone] = useState('')
  const [formBranchId, setFormBranchId] = useState('')
  const [formLoading, setFormLoading] = useState(false)
  const [formError, setFormError] = useState('')
  const [toastMessage, setToastMessage] = useState('')
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [confirmToggleModal, setConfirmToggleModal] = useState<User | null>(null)

  // Edit Modal state
  const [showEditModal, setShowEditModal] = useState(false)
  const [editingWorker, setEditingWorker] = useState<User | null>(null)
  const [editName, setEditName] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editPhone, setEditPhone] = useState('')
  const [editBranchId, setEditBranchId] = useState('')
  const [editPassword, setEditPassword] = useState('')
  const [showEditPassword, setShowEditPassword] = useState(false)
  const [editIsActive, setEditIsActive] = useState(true)
  const [editLoading, setEditLoading] = useState(false)
  const [editError, setEditError] = useState('')

  const fetchData = useCallback(async () => {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const [{ data: workersData, error: workersError }, { data: branchesData, error: branchesError }] = await Promise.all([
      supabase
        .from('users')
        .select('*, branch:branches!users_branch_id_fkey(*)')
        .eq('sv_id', user.id)
        .eq('role', 'worker')
        .order('name'),
      supabase
        .from('branches')
        .select('*')
        .eq('sv_id', user.id)
        .order('name'),
    ])

    if (workersError) {
      console.error('Error loading workers:', workersError)
    }
    if (branchesError) {
      console.error('Error loading branches:', branchesError)
    }

    setWorkers(workersData || [])
    setBranches(branchesData || [])
    if (branchesData && branchesData.length > 0 && !formBranchId) {
      setFormBranchId(branchesData[0].id)
    }
    setLoading(false)
  }, [supabase, formBranchId])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  function showToast(msg: string) {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(''), 4000)
  }

  const createPasswordValidation = validatePasswordStrength(formPassword)
  const editPasswordTrimmed = editPassword.trim()
  const editPasswordValidation = validatePasswordStrength(editPasswordTrimmed)

  async function handleCreateWorker(e: React.FormEvent) {
    e.preventDefault()
    setFormError('')

    const pwCheck = validatePasswordStrength(formPassword)
    if (!pwCheck.valid) {
      setFormError(pwCheck.error || 'Password does not meet security requirements.')
      return
    }

    setFormLoading(true)

    try {
      const res = await fetch('/api/sv/workers/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formName,
          email: formEmail,
          password: formPassword,
          phone: formPhone,
          branch_id: formBranchId || null,
        }),
      })

      const result = await res.json()

      if (!res.ok) {
        setFormError(result.error || 'Failed to create worker')
        setFormLoading(false)
        return
      }

      showToast(`Worker ${formName} successfully created!`)
      setShowModal(false)
      setFormName('')
      setFormEmail('')
      setFormPhone('')
      setFormPassword('Password123!')
      fetchData()
    } catch (err: any) {
      setFormError(err.message || 'An unexpected error occurred')
    } finally {
      setFormLoading(false)
    }
  }

  async function executeToggleActive(worker: User) {
    const newStatus = !worker.is_active
    setTogglingId(worker.id)
    const { error } = await supabase
      .from('users')
      .update({ is_active: newStatus })
      .eq('id', worker.id)

    if (error) {
      showToast('Error: ' + error.message)
    } else {
      showToast(`${worker.name} is now ${newStatus ? 'active' : 'deactivated'}.`)
      setWorkers(prev => prev.map(w => w.id === worker.id ? { ...w, is_active: newStatus } : w))
    }
    setTogglingId(null)
    setConfirmToggleModal(null)
  }

  function handleOpenEditWorker(worker: User) {
    setEditingWorker(worker)
    setEditName(worker.name)
    setEditEmail(worker.email)
    setEditPhone(worker.phone || '')
    setEditBranchId(worker.branch_id || '')
    setEditPassword('')
    setShowEditPassword(false)
    setEditIsActive(worker.is_active)
    setEditError('')
    setShowEditModal(true)
  }

  async function handleUpdateWorker(e: React.FormEvent) {
    e.preventDefault()
    if (!editingWorker) return

    setEditError('')

    const cleanedPw = editPassword.trim()
    if (cleanedPw.length > 0) {
      const pwCheck = validatePasswordStrength(cleanedPw)
      if (!pwCheck.valid) {
        setEditError(pwCheck.error || 'New password does not meet security requirements.')
        return
      }
    }

    setEditLoading(true)

    try {
      const res = await fetch('/api/sv/workers/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingWorker.id,
          name: editName,
          email: editEmail,
          phone: editPhone,
          branch_id: editBranchId || null,
          password: editPassword.trim() || undefined,
          is_active: editIsActive,
        }),
      })

      const result = await res.json()

      if (!res.ok) {
        setEditError(result.error || 'Failed to update worker profile')
        setEditLoading(false)
        return
      }

      showToast(`Worker ${editName} updated successfully!`)
      setShowEditModal(false)
      fetchData()
    } catch (err: any) {
      setEditError(err.message || 'An unexpected error occurred')
    } finally {
      setEditLoading(false)
    }
  }

  const filteredWorkers = workers.filter(w => {
    const matchesSearch =
      w.name.toLowerCase().includes(search.toLowerCase()) ||
      w.email.toLowerCase().includes(search.toLowerCase()) ||
      w.phone?.toLowerCase().includes(search.toLowerCase())

    if (!matchesSearch) return false
    if (filter === 'active') return w.is_active
    if (filter === 'inactive') return !w.is_active
    return true
  })

  const activeCount = workers.filter(w => w.is_active).length
  const inactiveCount = workers.filter(w => !w.is_active).length

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 badge-green rounded-xl px-4 py-3 shadow-xl flex items-center gap-2 text-sm animate-in fade-in slide-in-from-top-3">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Worker Accounts</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
            Provision and manage staff assigned to your branches
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="px-4 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2 self-start sm:self-auto shadow-sm"
          style={{ background: 'linear-gradient(135deg, var(--primary-burgundy), #58151C)', color: 'white', border: '1px solid rgba(212, 175, 55, 0.45)' }}
        >
          <UserPlus className="w-4 h-4 text-[#D4AF37]" />
          Create New Worker
        </button>
      </div>

      {/* Stats Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="glass rounded-2xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ background: 'var(--primary-burgundy-light)', color: 'var(--primary-burgundy)', border: '1px solid var(--primary-burgundy-border)' }}>
            <Users className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs" style={{ color: 'var(--muted-foreground)' }}>Total Workers</div>
            <div className="text-xl font-bold text-black">{workers.length}</div>
          </div>
        </div>
        <div className="glass rounded-2xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#059669' }}>
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs" style={{ color: 'var(--muted-foreground)' }}>Active</div>
            <div className="text-xl font-bold text-emerald-700">{activeCount}</div>
          </div>
        </div>
        <div className="glass rounded-2xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#dc2626' }}>
            <XCircle className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs" style={{ color: 'var(--muted-foreground)' }}>Deactivated</div>
            <div className="text-xl font-bold text-rose-700">{inactiveCount}</div>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted-foreground)' }} />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by name, email, or phone..."
            style={{ paddingLeft: '2.5rem' }}
          />
        </div>
        <div className="flex gap-2">
          {(['all', 'active', 'inactive'] as const).map(f => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold capitalize transition-all"
              style={{
                background: filter === f ? 'var(--primary-burgundy-light)' : 'var(--card)',
                border: filter === f ? '1px solid var(--primary-burgundy-border)' : '1px solid var(--border)',
                color: filter === f ? 'var(--primary-burgundy)' : 'var(--muted-foreground)',
              }}
            >
              {f} ({f === 'all' ? workers.length : f === 'active' ? activeCount : inactiveCount})
            </button>
          ))}
        </div>
      </div>

      {/* Workers Grid */}
      {loading ? (
        <GridSkeleton count={3} />
      ) : filteredWorkers.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 rounded-2xl glass">
          <Users className="w-10 h-10 mb-3" style={{ color: 'var(--muted-foreground)' }} />
          <p className="text-sm font-medium">No workers found</p>
          <p className="text-xs mt-1" style={{ color: 'var(--muted-foreground)' }}>
            {search ? 'Try modifying your search filter.' : 'Click "Create New Worker" above to provision accounts.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredWorkers.map(w => {
            const branchName = (w.branch as Branch)?.name || 'Unassigned Branch'
            return (
              <div
                key={w.id}
                className="rounded-2xl p-5 card-hover relative flex flex-col justify-between"
                style={{
                  background: 'var(--card)',
                  border: w.is_active ? '1px solid var(--border)' : '1px solid rgba(159, 18, 57, 0.35)',
                  opacity: w.is_active ? 1 : 0.78,
                }}
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-11 h-11 rounded-xl flex items-center justify-center text-base font-bold flex-shrink-0"
                        style={{
                          background: w.is_active
                            ? 'linear-gradient(135deg, var(--primary-burgundy), #58151C)'
                            : '#3B3435',
                          color: w.is_active ? 'var(--secondary-gold)' : 'white',
                          border: w.is_active ? '1px solid rgba(212, 175, 55, 0.55)' : 'none',
                        }}
                      >
                        {w.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-sm truncate text-black">{w.name}</div>
                        <span className={`text-xs px-2.5 py-0.5 rounded-full font-medium inline-block mt-0.5 ${
                          w.is_active ? 'badge-green' : 'badge-red'
                        }`}>
                          {w.is_active ? 'Active' : 'Deactivated'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleOpenEditWorker(w)}
                        title="Edit Worker Profile"
                        className="p-2 rounded-lg text-xs transition-colors bg-white hover:bg-[#FDF2F4] border border-[var(--border)] text-[#524B4C] hover:text-[#721C24] shadow-2xs cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setConfirmToggleModal(w)}
                        disabled={togglingId === w.id}
                        title={w.is_active ? 'Deactivate Worker' : 'Activate Worker'}
                        className="p-2 rounded-lg text-xs transition-colors cursor-pointer"
                        style={{
                          background: 'var(--accent)',
                          border: '1px solid var(--border)',
                          color: w.is_active ? '#dc2626' : '#059669',
                        }}
                      >
                        {togglingId === w.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Power className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs mt-3 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
                    <div className="flex items-center gap-2" style={{ color: 'var(--muted-foreground)' }}>
                      <Mail className="w-3.5 h-3.5 flex-shrink-0" />
                      <span className="truncate">{w.email}</span>
                    </div>
                    <div className="flex items-center gap-2" style={{ color: 'var(--muted-foreground)' }}>
                      <Phone className="w-3.5 h-3.5 flex-shrink-0" />
                      <span>{w.phone || 'No phone'}</span>
                    </div>
                    <div className="flex items-center gap-2" style={{ color: 'var(--muted-foreground)' }}>
                      <MapPin className="w-3.5 h-3.5 flex-shrink-0 text-[#721C24]" />
                      <span className="truncate">{branchName}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 text-[11px] flex justify-between items-center" style={{ borderTop: '1px solid var(--border)', color: 'var(--muted-foreground)' }}>
                  <span>{w.is_active ? 'Active Staff' : 'Inactive Staff'}</span>
                  <span>Joined {new Date(w.created_at).toLocaleDateString()}</span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Create Worker Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
          <div
            className="glass rounded-2xl max-w-md w-full p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto"
            style={{ border: '1px solid var(--border)' }}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center"
                  style={{ background: 'linear-gradient(135deg, var(--primary-burgundy), #58151C)', color: 'var(--secondary-gold)', border: '1px solid rgba(212, 175, 55, 0.5)' }}>
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold">Provision Worker Account</h2>
                  <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                    Direct server-side account creation
                  </p>
                </div>
              </div>
              <button
                onClick={() => { setShowModal(false); setFormError('') }}
                className="p-1 rounded-lg hover:bg-[#F5F2F2]"
                style={{ color: 'var(--muted-foreground)' }}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="badge-red rounded-xl px-3 py-2 text-xs mb-4 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleCreateWorker} className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  Full Name *
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={e => setFormName(e.target.value)}
                  placeholder="e.g. Nurul Aina"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  Email Address *
                </label>
                <input
                  type="email"
                  value={formEmail}
                  onChange={e => setFormEmail(e.target.value)}
                  placeholder="e.g. nurul@mysv.demo"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  Initial Password * <span className="font-normal">(min 8 chars, A–Z, 0–9, symbol)</span>
                </label>
                <div className="relative">
                  <input
                    type={showCreatePassword ? 'text' : 'password'}
                    value={formPassword}
                    onChange={e => setFormPassword(e.target.value)}
                    placeholder="e.g. Password123!"
                    required
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCreatePassword(prev => !prev)}
                    aria-label={showCreatePassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#524B4C] hover:text-black cursor-pointer"
                  >
                    {showCreatePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-xl bg-[#FAF9F9] border border-[var(--border)] p-2.5">
                  {createPasswordValidation.checks.map(rule => (
                    <div
                      key={rule.key}
                      className={`flex items-center gap-1.5 text-[11px] font-medium ${
                        rule.passed ? 'text-emerald-700' : 'text-[#524B4C]'
                      }`}
                    >
                      <span
                        className={`w-3.5 h-3.5 rounded-full flex items-center justify-center flex-shrink-0 ${
                          rule.passed
                            ? 'bg-emerald-600 text-white'
                            : 'bg-[#E8E1D6] text-[#524B4C]'
                        }`}
                      >
                        <Check className="w-2.5 h-2.5" />
                      </span>
                      <span className="truncate">{rule.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  Phone Number *
                </label>
                <input
                  type="text"
                  value={formPhone}
                  onChange={e => setFormPhone(e.target.value)}
                  placeholder="e.g. +6012-3456789"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  Assigned Branch
                </label>
                {branches.length === 0 ? (
                  <p className="text-xs text-[#856404] font-medium">
                    No branches configured yet. Go to <span className="font-semibold">Branches</span> tab to set one up.
                  </p>
                ) : (
                  <select
                    value={formBranchId}
                    onChange={e => setFormBranchId(e.target.value)}
                    className="w-full"
                  >
                    <option value="">No branch assigned</option>
                    {branches.map(b => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.geofence_radius_meters}m radius)
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="pt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 py-2.5 rounded-xl text-xs font-medium bg-[#F5F2F2] hover:bg-[#E6E0E0] border border-[#D6CFD0] text-black transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formLoading}
                  className="flex-1 py-2.5 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 shadow-xs transition-all bg-[#721C24] hover:bg-[#58151C] border border-[#D4AF37]/40 text-white disabled:opacity-50 cursor-pointer"
                >
                  {formLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Provisioning...
                    </>
                  ) : (
                    'Create Worker'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Worker Modal */}
      {showEditModal && editingWorker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in">
          <div
            className="glass rounded-2xl max-w-md w-full p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto"
            style={{ border: '1px solid var(--border)' }}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center bg-[#721C24] border border-[#D4AF37]/60 text-[#D4AF37] shadow-xs"
                >
                  <Edit2 className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold font-heading">Edit Worker Profile</h2>
                  <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                    Update contact details, branch assignment, or password
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowEditModal(false)}
                className="p-1 rounded-lg hover:bg-[#F5F2F2] text-[#524B4C] hover:text-black transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editError && (
              <div className="badge-red rounded-xl px-3 py-2 text-xs mb-4 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleUpdateWorker} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  Full Name *
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={e => setEditName(e.target.value)}
                  placeholder="e.g. Siti Sarah"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  Email Address * (login credential)
                </label>
                <input
                  type="email"
                  value={editEmail}
                  onChange={e => setEditEmail(e.target.value)}
                  placeholder="e.g. worker@mysv.demo"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  Phone Number *
                </label>
                <input
                  type="tel"
                  value={editPhone}
                  onChange={e => setEditPhone(e.target.value)}
                  placeholder="e.g. +6013-3333333"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  Assigned Workplace Branch
                </label>
                <select
                  value={editBranchId}
                  onChange={e => setEditBranchId(e.target.value)}
                  className="w-full"
                >
                  <option value="">No branch assigned</option>
                  {branches.map(b => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.geofence_radius_meters}m radius)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  Reset Password <span className="font-normal text-[#524B4C]">(optional, leave blank to keep current)</span>
                </label>
                <div className="relative">
                  <input
                    type={showEditPassword ? 'text' : 'password'}
                    value={editPassword}
                    onChange={e => setEditPassword(e.target.value)}
                    placeholder="Enter new strong password (8+ chars)"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEditPassword(prev => !prev)}
                    aria-label={showEditPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#524B4C] hover:text-black cursor-pointer"
                  >
                    {showEditPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {editPasswordTrimmed.length > 0 && (
                  <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-xl bg-[#FAF9F9] border border-[var(--border)] p-2.5">
                    {editPasswordValidation.checks.map(rule => (
                      <div
                        key={rule.key}
                        className={`flex items-center gap-1.5 text-[11px] font-medium ${
                          rule.passed ? 'text-emerald-700' : 'text-[#524B4C]'
                        }`}
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded-full flex items-center justify-center flex-shrink-0 ${
                            rule.passed
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[#E8E1D6] text-[#524B4C]'
                          }`}
                        >
                          <Check className="w-2.5 h-2.5" />
                        </span>
                        <span className="truncate">{rule.label}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Account Status Switch */}
              <div className="p-3 rounded-xl bg-[#FAF9F9] border border-[var(--border)] flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-black">Account Active Status</div>
                  <div className="text-[11px] text-[#524B4C]">
                    {editIsActive ? 'Worker can log in and clock attendance' : 'Account deactivated (login blocked)'}
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editIsActive}
                    onChange={e => setEditIsActive(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-[#E6E0E0] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-[#D6CFD0] after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                </label>
              </div>

              <div className="pt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="flex-1 py-2.5 rounded-xl text-xs font-medium bg-[#F5F2F2] hover:bg-[#E6E0E0] border border-[#D6CFD0] text-black transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editLoading}
                  className="flex-1 py-2.5 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-all bg-[#721C24] hover:bg-[#58151C] border border-[#D4AF37]/40 text-white disabled:opacity-50 cursor-pointer"
                >
                  {editLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Worker Status Toggle Dialog */}
      <ConfirmDialog
        isOpen={!!confirmToggleModal}
        onClose={() => setConfirmToggleModal(null)}
        onConfirm={() => {
          if (confirmToggleModal) {
            executeToggleActive(confirmToggleModal)
          }
        }}
        title={confirmToggleModal?.is_active ? 'Deactivate Worker Account' : 'Reactivate Worker Account'}
        description={
          confirmToggleModal?.is_active
            ? `Are you sure you want to deactivate ${confirmToggleModal?.name}? They will immediately be signed out and unable to log in to MySV.`
            : `Reactivate ${confirmToggleModal?.name}? They will regain access to their dashboard, shifts, and attendance clock-in.`
        }
        variant={confirmToggleModal?.is_active ? 'danger' : 'success'}
        confirmText={confirmToggleModal?.is_active ? 'Deactivate Account' : 'Activate Account'}
        loading={!!togglingId}
      />
    </div>
  )
}

