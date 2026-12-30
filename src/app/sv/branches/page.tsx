'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Branch, User } from '@/lib/types'
import {
  MapPin, Plus, Navigation, Edit2, Trash2, CheckCircle2,
  AlertCircle, Loader2, X, ExternalLink, ShieldAlert,
  Users, Search, Phone, Mail, ArrowRight, Shield
} from 'lucide-react'
import { GridSkeleton } from '@/components/ui/Skeleton'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'

export default function SVBranchesPage() {
  const supabase = createClient()

  const [branches, setBranches] = useState<(Branch & { worker_count?: number })[]>([])
  const [workers, setWorkers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [toastMessage, setToastMessage] = useState('')
  const [deleteBranchModal, setDeleteBranchModal] = useState<Branch | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  // Branch Modal State (Add / Edit Branch)
  const [showModal, setShowModal] = useState(false)
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null)
  const [name, setName] = useState('')
  const [latitude, setLatitude] = useState<string>('')
  const [longitude, setLongitude] = useState<string>('')
  const [radius, setRadius] = useState<number>(100)
  const [submitting, setSubmitting] = useState(false)
  const [locating, setLocating] = useState(false)
  const [formError, setFormError] = useState('')

  // View Branch Staff Modal State (Scalable for 100+ Staff)
  const [viewStaffBranch, setViewStaffBranch] = useState<(Branch & { worker_count?: number }) | null>(null)
  const [staffSearch, setStaffSearch] = useState('')
  const [staffFilter, setStaffFilter] = useState<'all' | 'active' | 'inactive'>('all')


  const fetchData = useCallback(async () => {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    // Fetch branches and workers with full worker details
    const [{ data: branchesData }, { data: workersData }] = await Promise.all([
      supabase
        .from('branches')
        .select('*')
        .eq('sv_id', user.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('users')
        .select('*')
        .eq('sv_id', user.id)
        .eq('role', 'worker')
        .order('name'),
    ])

    const allWorkers: User[] = workersData || []
    setWorkers(allWorkers)

    const counts: Record<string, number> = {}
    allWorkers.forEach((w) => {
      if (w.branch_id) {
        counts[w.branch_id] = (counts[w.branch_id] || 0) + 1
      }
    })

    const enriched = (branchesData || []).map(b => ({
      ...b,
      worker_count: counts[b.id] || 0,
    }))

    setBranches(enriched)
    setLoading(false)
  }, [supabase])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  function showToast(msg: string) {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(''), 4000)
  }

  function handleOpenCreate() {
    setEditingBranch(null)
    setName('')
    setLatitude('')
    setLongitude('')
    setRadius(100)
    setFormError('')
    setShowModal(true)
  }

  function handleOpenEdit(b: Branch) {
    setEditingBranch(b)
    setName(b.name)
    setLatitude(b.latitude.toString())
    setLongitude(b.longitude.toString())
    setRadius(b.geofence_radius_meters)
    setFormError('')
    setShowModal(true)
  }

  // Staff Roster Filtering
  const branchStaff = useMemo(() => {
    if (!viewStaffBranch) return []
    return workers.filter(w => w.branch_id === viewStaffBranch.id)
  }, [workers, viewStaffBranch])

  const activeStaffCount = useMemo(() => {
    return branchStaff.filter(w => w.is_active).length
  }, [branchStaff])

  const inactiveStaffCount = useMemo(() => {
    return branchStaff.filter(w => !w.is_active).length
  }, [branchStaff])

  const filteredStaff = useMemo(() => {
    const query = staffSearch.trim().toLowerCase()
    return branchStaff.filter(w => {
      const matchesSearch = !query ||
        w.name.toLowerCase().includes(query) ||
        w.email.toLowerCase().includes(query) ||
        (w.phone && w.phone.toLowerCase().includes(query))

      const matchesFilter =
        staffFilter === 'all' ? true :
        staffFilter === 'active' ? w.is_active :
        !w.is_active

      return matchesSearch && matchesFilter
    })
  }, [branchStaff, staffSearch, staffFilter])

  function handleOpenStaffModal(b: Branch & { worker_count?: number }) {
    setViewStaffBranch(b)
    setStaffSearch('')
    setStaffFilter('all')
  }


  // "Use My Current Location" button per spec
  function handleUseCurrentLocation() {
    if (!('geolocation' in navigator)) {
      setFormError('Geolocation is not supported by your browser.')
      return
    }

    setLocating(true)
    setFormError('')

    navigator.geolocation.getCurrentPosition(
      pos => {
        setLatitude(pos.coords.latitude.toFixed(6))
        setLongitude(pos.coords.longitude.toFixed(6))
        setLocating(false)
        showToast('Coordinates captured from your device GPS!')
      },
      err => {
        setLocating(false)
        setFormError(`GPS Error: ${err.message}. Please allow location access in your browser.`)
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    )
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setFormError('')

    const latNum = parseFloat(latitude)
    const lngNum = parseFloat(longitude)
    const radiusNum = Number(radius)

    if (isNaN(latNum) || latNum < -90 || latNum > 90) {
      setFormError('Latitude must be between -90.0 and 90.0.')
      setSubmitting(false)
      return
    }

    if (isNaN(lngNum) || lngNum < -180 || lngNum > 180) {
      setFormError('Longitude must be between -180.0 and 180.0.')
      setSubmitting(false)
      return
    }

    if (isNaN(radiusNum) || radiusNum < 20 || radiusNum > 5000) {
      setFormError('Geofence radius must be between 20m and 5000m.')
      setSubmitting(false)
      return
    }

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setFormError('Authentication required.')
      setSubmitting(false)
      return
    }

    if (editingBranch) {
      // Update existing branch
      const { error } = await supabase
        .from('branches')
        .update({
          name: name.trim(),
          latitude: latNum,
          longitude: lngNum,
          geofence_radius_meters: radiusNum,
        })
        .eq('id', editingBranch.id)

      if (error) {
        setFormError(error.message)
        setSubmitting(false)
        return
      }

      showToast(`Branch "${name}" updated successfully!`)
    } else {
      // Create new branch
      const { error } = await supabase
        .from('branches')
        .insert({
          sv_id: user.id,
          name: name.trim(),
          latitude: latNum,
          longitude: lngNum,
          geofence_radius_meters: radiusNum,
        })

      if (error) {
        setFormError(error.message)
        setSubmitting(false)
        return
      }

      showToast(`Branch "${name}" created successfully!`)
    }

    setShowModal(false)
    setSubmitting(false)
    fetchData()
  }

  async function executeDeleteBranch(b: Branch) {
    setDeleteLoading(true)
    const { error } = await supabase
      .from('branches')
      .delete()
      .eq('id', b.id)

    if (error) {
      alert(`Cannot delete branch: ${error.message}`)
    } else {
      showToast(`Branch "${b.name}" deleted.`)
      fetchData()
    }
    setDeleteLoading(false)
    setDeleteBranchModal(null)
  }

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 badge-green rounded-xl px-4 py-3 shadow-xl flex items-center gap-2 text-sm animate-in fade-in slide-in-from-top-3">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Branch Locations & Geofence</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
            Configure branch GPS boundaries for worker clock-in validation
          </p>
        </div>
        <button
          onClick={handleOpenCreate}
          className="px-4 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2 self-start sm:self-auto shadow-sm"
          style={{ background: 'linear-gradient(135deg, var(--primary-burgundy), #58151C)', color: 'white', border: '1px solid rgba(212, 175, 55, 0.45)' }}
        >
          <Plus className="w-4 h-4 text-[#D4AF37]" />
          Add Branch
        </button>
      </div>

      {/* Branches List */}
      {loading ? (
        <GridSkeleton count={2} />
      ) : branches.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 rounded-2xl glass">
          <MapPin className="w-10 h-10 mb-3" style={{ color: 'var(--muted-foreground)' }} />
          <p className="text-sm font-medium">No branches configured yet</p>
          <p className="text-xs mt-1" style={{ color: 'var(--muted-foreground)' }}>
            Click "Add Branch" above to define your first workplace geofence.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {branches.map(b => (
            <div
              key={b.id}
              className="rounded-2xl p-5 card-hover relative flex flex-col justify-between"
              style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold flex-shrink-0"
                      style={{ background: 'var(--primary-burgundy-light)', color: 'var(--primary-burgundy)', border: '1px solid var(--primary-burgundy-border)' }}
                    >
                      <MapPin className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-base text-black">{b.name}</h3>
                      <button
                        type="button"
                        onClick={() => handleOpenStaffModal(b)}
                        className="text-xs badge-burgundy rounded-full px-2.5 py-0.5 inline-flex items-center gap-1.5 mt-0.5 hover:opacity-80 transition-opacity cursor-pointer group"
                        title="Click to view all workers assigned to this branch"
                      >
                        <Users className="w-3 h-3 text-[#721C24]" />
                        <span className="font-semibold">{b.worker_count ?? 0} workers assigned</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleOpenEdit(b)}
                      className="p-1.5 rounded-lg hover:bg-[#F5F2F2]"
                      style={{ color: 'var(--muted-foreground)' }}
                      title="Edit Branch"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setDeleteBranchModal(b)}
                      className="p-1.5 rounded-lg hover:bg-rose-50 hover:text-[#9f1239] transition-colors"
                      style={{ color: 'var(--muted-foreground)' }}
                      title="Delete Branch"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-2 mt-4 pt-3 text-xs" style={{ borderTop: '1px solid var(--border)' }}>
                  <div className="flex justify-between items-center" style={{ color: 'var(--muted-foreground)' }}>
                    <span>Latitude:</span>
                    <span className="font-mono text-black">{b.latitude.toFixed(6)}</span>
                  </div>
                  <div className="flex justify-between items-center" style={{ color: 'var(--muted-foreground)' }}>
                    <span>Longitude:</span>
                    <span className="font-mono text-black">{b.longitude.toFixed(6)}</span>
                  </div>
                  <div className="flex justify-between items-center" style={{ color: 'var(--muted-foreground)' }}>
                    <span>Geofence Radius:</span>
                    <span className="font-semibold text-[#721C24]">{b.geofence_radius_meters} meters</span>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-3 grid grid-cols-2 gap-2" style={{ borderTop: '1px solid var(--border)' }}>
                <button
                  type="button"
                  onClick={() => handleOpenStaffModal(b)}
                  className="w-full py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-xs hover:opacity-90"
                  style={{ background: 'var(--primary-burgundy-light)', border: '1px solid var(--primary-burgundy-border)', color: 'var(--primary-burgundy)' }}
                >
                  <Users className="w-3.5 h-3.5" />
                  View Staff ({b.worker_count ?? 0})
                </button>
                <a
                  href={`https://www.google.com/maps?q=${b.latitude},${b.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2 px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors hover:border-[#D4AF37]"
                  style={{ background: 'var(--accent)', border: '1px solid var(--border)', color: 'var(--muted-foreground)' }}
                >
                  <ExternalLink className="w-3 h-3" />
                  Google Maps
                </a>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Branch Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
          <div
            className="glass rounded-2xl max-w-md w-full p-6 shadow-2xl relative"
            style={{ border: '1px solid var(--border)' }}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center"
                  style={{ background: 'linear-gradient(135deg, var(--primary-burgundy), #58151C)', color: 'var(--secondary-gold)', border: '1px solid rgba(212, 175, 55, 0.5)' }}
                >
                  <MapPin className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold">
                    {editingBranch ? 'Edit Branch' : 'Add New Branch'}
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                    Workplace location and GPS geofence settings
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowModal(false)}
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

            {/* Quick Live GPS Capture Button */}
            <div className="mb-4 p-3 rounded-xl" style={{ background: 'var(--secondary-gold-light)', border: '1px solid var(--secondary-gold-border)' }}>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-black">Live Presentation Mode</div>
                  <div className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                    Set coordinates to this room right now
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleUseCurrentLocation}
                  disabled={locating}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs"
                  style={{ background: 'var(--primary-burgundy)', color: 'white' }}
                >
                  {locating ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Capturing...
                    </>
                  ) : (
                    <>
                      <Navigation className="w-3.5 h-3.5 text-[#D4AF37]" />
                      Use My Current Location
                    </>
                  )}
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  Branch Name *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="e.g. Shah Alam Main Outlet"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted-foreground)' }}>
                    Latitude * (-90 to 90)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={latitude}
                    onChange={e => setLatitude(e.target.value)}
                    placeholder="e.g. 3.073800"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted-foreground)' }}>
                    Longitude * (-180 to 180)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={longitude}
                    onChange={e => setLongitude(e.target.value)}
                    placeholder="e.g. 101.518300"
                    required
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-xs font-medium" style={{ color: 'var(--muted-foreground)' }}>
                    Geofence Radius ({radius} meters)
                  </label>
                  <span className="text-[11px] text-[#721C24] font-semibold">Default: 100m</span>
                </div>
                <input
                  type="range"
                  min="20"
                  max="1000"
                  step="10"
                  value={radius}
                  onChange={e => setRadius(Number(e.target.value))}
                  className="w-full accent-[#721C24]"
                />
                <div className="flex justify-between text-[10px] mt-1" style={{ color: 'var(--muted-foreground)' }}>
                  <span>20m (Strict)</span>
                  <span>100m (Standard)</span>
                  <span>500m</span>
                  <span>1000m</span>
                </div>
              </div>

              <div className="pt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 py-2.5 rounded-xl text-xs font-medium"
                  style={{ background: 'var(--accent)', border: '1px solid var(--border)', color: 'var(--muted-foreground)' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
                  style={{ background: 'linear-gradient(135deg, var(--primary-burgundy), #58151C)', color: 'white', border: '1px solid rgba(212, 175, 55, 0.45)' }}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    editingBranch ? 'Update Branch' : 'Create Branch'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Branch Confirmation Dialog */}
      <ConfirmDialog
        isOpen={!!deleteBranchModal}
        onClose={() => setDeleteBranchModal(null)}
        onConfirm={() => {
          if (deleteBranchModal) executeDeleteBranch(deleteBranchModal)
        }}
        title="Delete Workplace Branch"
        description={`Are you sure you want to delete branch "${deleteBranchModal?.name}"? If shifts or workers are currently assigned to this branch, database foreign key constraints will protect the data.`}
        variant="danger"
        confirmText="Delete Branch"
        loading={deleteLoading}
      />

      {/* Branch Staff Roster View Modal (Scalable for 100+ Staff) */}
      {viewStaffBranch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
          <div
            className="glass rounded-2xl max-w-2xl w-full p-6 shadow-2xl relative flex flex-col max-h-[90vh]"
            style={{ border: '1px solid var(--border)' }}
          >
            {/* Header */}
            <div className="flex items-start justify-between pb-4" style={{ borderBottom: '1px solid var(--border)' }}>
              <div className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center"
                  style={{ background: 'linear-gradient(135deg, var(--primary-burgundy), #58151C)', color: 'var(--secondary-gold)', border: '1px solid rgba(212, 175, 55, 0.5)' }}
                >
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold">
                      {viewStaffBranch.name}
                    </h2>
                    <span className="text-xs font-semibold badge-burgundy rounded-full px-2.5 py-0.5">
                      {branchStaff.length} Staff Assigned
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs mt-1" style={{ color: 'var(--muted-foreground)' }}>
                    <span className="flex items-center gap-1 font-mono">
                      <MapPin className="w-3 h-3 text-[#721C24]" />
                      {viewStaffBranch.latitude.toFixed(4)}, {viewStaffBranch.longitude.toFixed(4)}
                    </span>
                    <span>•</span>
                    <span className="font-semibold text-[#856404]">Geofence: {viewStaffBranch.geofence_radius_meters}m</span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => setViewStaffBranch(null)}
                className="p-1.5 rounded-lg hover:bg-[#F5F2F2] transition-colors"
                style={{ color: 'var(--muted-foreground)' }}
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Filter and Search Toolbar - Scalable for 100+ staff */}
            <div className="py-4 space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                {/* Instant Search Bar */}
                <div className="relative flex-1">
                  <Search
                    className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10"
                    style={{ color: 'var(--muted-foreground)' }}
                  />
                  <input
                    type="text"
                    value={staffSearch}
                    onChange={e => setStaffSearch(e.target.value)}
                    placeholder="Search staff by name, email, or phone..."
                    className="w-full text-xs rounded-xl"
                    style={{ paddingLeft: '2.5rem', paddingRight: '2.25rem' }}
                  />
                  {staffSearch && (
                    <button
                      type="button"
                      onClick={() => setStaffSearch('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 rounded-md hover:bg-black/5 z-10"
                      style={{ color: 'var(--muted-foreground)' }}
                      title="Clear search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Status Filter Chips */}
                <div className="flex rounded-xl p-1 gap-1" style={{ background: 'var(--accent)', border: '1px solid var(--border)' }}>
                  <button
                    type="button"
                    onClick={() => setStaffFilter('all')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      staffFilter === 'all'
                        ? 'bg-white shadow text-[#721C24]'
                        : 'text-[#524B4C] hover:text-black'
                    }`}
                  >
                    All ({branchStaff.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStaffFilter('active')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      staffFilter === 'active'
                        ? 'bg-white shadow text-emerald-700'
                        : 'text-[#524B4C] hover:text-black'
                    }`}
                  >
                    Active ({activeStaffCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStaffFilter('inactive')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      staffFilter === 'inactive'
                        ? 'bg-white shadow text-rose-700'
                        : 'text-[#524B4C] hover:text-black'
                    }`}
                  >
                    Inactive ({inactiveStaffCount})
                  </button>
                </div>
              </div>

              {/* Status and count summary */}
              <div className="flex items-center justify-between text-xs px-1 font-medium" style={{ color: 'var(--muted-foreground)' }}>
                <span>
                  Showing {filteredStaff.length} of {branchStaff.length} assigned staff
                </span>
                {staffSearch && (
                  <button
                    type="button"
                    onClick={() => setStaffSearch('')}
                    className="text-[#721C24] hover:underline text-[11px] font-semibold"
                  >
                    Clear search filter
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable Staff List - Scalable for 100+ Staff */}
            <div className="flex-1 overflow-y-auto pr-1 space-y-2.5 max-h-[50vh]">
              {branchStaff.length === 0 ? (
                <div className="py-12 text-center rounded-2xl glass" style={{ border: '1px dashed var(--border)' }}>
                  <Users className="w-10 h-10 mx-auto mb-2" style={{ color: 'var(--muted-foreground)' }} />
                  <p className="text-sm font-semibold">No staff currently assigned</p>
                  <p className="text-xs mt-1 max-w-sm mx-auto" style={{ color: 'var(--muted-foreground)' }}>
                    No workers are assigned to {viewStaffBranch.name}. You can assign staff from the My Workers page.
                  </p>
                  <Link
                    href="/sv/workers"
                    className="inline-flex items-center gap-1.5 mt-4 px-4 py-2 rounded-xl text-xs font-semibold text-white shadow-xs"
                    style={{ background: 'linear-gradient(135deg, var(--primary-burgundy), #58151C)', border: '1px solid rgba(212, 175, 55, 0.45)' }}
                  >
                    Manage Worker Assignments
                    <ArrowRight className="w-3.5 h-3.5 text-[#D4AF37]" />
                  </Link>
                </div>
              ) : filteredStaff.length === 0 ? (
                <div className="py-10 text-center rounded-2xl glass" style={{ border: '1px solid var(--border)' }}>
                  <Search className="w-8 h-8 mx-auto mb-2" style={{ color: 'var(--muted-foreground)' }} />
                  <p className="text-sm font-semibold">No workers match &ldquo;{staffSearch}&rdquo;</p>
                  <p className="text-xs mt-1" style={{ color: 'var(--muted-foreground)' }}>
                    Try searching with another keyword or adjust the status filter.
                  </p>
                  <button
                    type="button"
                    onClick={() => { setStaffSearch(''); setStaffFilter('all'); }}
                    className="mt-3 text-xs font-semibold text-[#721C24] hover:underline"
                  >
                    Reset all filters
                  </button>
                </div>
              ) : (
                filteredStaff.map((worker) => (
                  <div
                    key={worker.id}
                    className="p-3.5 rounded-xl border border-border bg-card hover:border-[#D4AF37] transition-all flex items-center justify-between gap-3 shadow-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {/* Avatar with status dot */}
                      <div className="relative flex-shrink-0">
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-xs"
                          style={{
                            background: worker.is_active ? 'var(--primary-burgundy-light)' : '#F5F2F2',
                            color: worker.is_active ? 'var(--primary-burgundy)' : '#524B4C',
                            border: worker.is_active ? '1px solid var(--primary-burgundy-border)' : '1px solid var(--border)'
                          }}
                        >
                          {worker.name.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase()}
                        </div>
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white ${
                            worker.is_active ? 'bg-emerald-500' : 'bg-neutral-400'
                          }`}
                          title={worker.is_active ? 'Active Worker' : 'Deactivated'}
                        />
                      </div>

                      {/* Name & Contact details */}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-bold truncate text-black">
                            {worker.name}
                          </h4>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                              worker.is_active ? 'badge-green' : 'badge-red'
                            }`}
                          >
                            {worker.is_active ? 'Active' : 'Deactivated'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>
                          <a
                            href={`mailto:${worker.email}`}
                            className="flex items-center gap-1 hover:text-[#721C24] truncate transition-colors font-medium"
                            title={`Email ${worker.email}`}
                          >
                            <Mail className="w-3 h-3 text-[#7A7172] flex-shrink-0" />
                            <span className="truncate">{worker.email}</span>
                          </a>

                          {worker.phone && (
                            <a
                              href={`tel:${worker.phone}`}
                              className="flex items-center gap-1 hover:text-[#721C24] transition-colors font-medium"
                              title={`Call ${worker.phone}`}
                            >
                              <Phone className="w-3 h-3 text-[#7A7172] flex-shrink-0" />
                              <span>{worker.phone}</span>
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Modal Footer */}
            <div className="pt-4 mt-3 flex items-center justify-between" style={{ borderTop: '1px solid var(--border)' }}>
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium" style={{ color: 'var(--muted-foreground)' }}>
                  {branchStaff.length} total staff assigned
                </span>
                <span className="text-xs" style={{ color: 'var(--border)' }}>•</span>
                <Link
                  href="/sv/workers"
                  className="text-xs font-semibold text-[#721C24] hover:underline inline-flex items-center gap-1"
                >
                  Manage / Edit on Worker Page
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
              <button
                type="button"
                onClick={() => setViewStaffBranch(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold transition-colors"
                style={{ background: 'var(--accent)', border: '1px solid var(--border)', color: 'var(--foreground)' }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

