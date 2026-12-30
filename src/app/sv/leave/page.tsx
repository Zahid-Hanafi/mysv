'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { LeaveRequest, User } from '@/lib/types'
import { formatDate, getStatusColor, capitalize } from '@/lib/utils'
import {
  LEAVE_REJECTION_TEMPLATES,
  parseLeaveReason,
} from '@/lib/leave-reason'
import {
  FileText,
  Check,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Calendar,
  ShieldAlert,
  ChevronDown,
  MessageSquareWarning,
} from 'lucide-react'
import { GridSkeleton } from '@/components/ui/Skeleton'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'

export default function SVLeavePage() {
  const supabase = createClient()
  const [requests, setRequests] = useState<LeaveRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [filterStatus, setFilterStatus] = useState('pending')
  const [message, setMessage] = useState('')

  // Approval confirmation dialog
  const [approveTarget, setApproveTarget] = useState<LeaveRequest | null>(null)

  // Rejection modal with template dropdown + conditional "Other" custom text box
  const [rejectTarget, setRejectTarget] = useState<LeaveRequest | null>(null)
  const [selectedTemplate, setSelectedTemplate] = useState('')
  const [customRejectReason, setCustomRejectReason] = useState('')
  const [rejectError, setRejectError] = useState('')

  const fetchData = useCallback(async () => {
    setLoading(true)
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return

    const { data } = await supabase
      .from('leave_requests')
      .select('*, worker:users!leave_requests_worker_id_fkey(id, name, email)')
      .eq('sv_id', user.id)
      .order('created_at', { ascending: false })

    setRequests((data as LeaveRequest[]) || [])
    setLoading(false)
  }, [supabase])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  function openRejectModal(req: LeaveRequest) {
    setRejectTarget(req)
    setSelectedTemplate('')
    setCustomRejectReason('')
    setRejectError('')
  }

  function closeRejectModal() {
    if (actionLoading) return
    setRejectTarget(null)
    setSelectedTemplate('')
    setCustomRejectReason('')
    setRejectError('')
  }

  async function handleApprove(req: LeaveRequest) {
    setActionLoading(req.id)
    setApproveTarget(null)

    try {
      const res = await fetch('/api/sv/leave/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leave_id: req.id,
          decision: 'approved',
        }),
      })
      const data = await res.json()

      if (!res.ok) {
        setMessage('Error: ' + (data.error || 'Failed to approve leave request'))
      } else {
        const cancelled = data.cancelled_shifts_count ?? 0
        setMessage(
          `Leave request approved successfully!${
            cancelled > 0
              ? ` (${cancelled} overlapping scheduled shift${cancelled > 1 ? 's' : ''} automatically cancelled)`
              : ''
          }`
        )
        setTimeout(() => setMessage(''), 5000)
      }
    } catch {
      setMessage('Error: Network error while approving leave request')
    } finally {
      await fetchData()
      setActionLoading(null)
    }
  }

  async function handleRejectSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!rejectTarget) return

    const finalReason =
      selectedTemplate === 'other'
        ? customRejectReason.trim()
        : selectedTemplate.trim()

    if (!selectedTemplate) {
      setRejectError('Please select a rejection reason from the dropdown.')
      return
    }

    if (selectedTemplate === 'other' && finalReason.length < 3) {
      setRejectError('Please write your custom rejection reason (at least 3 characters).')
      return
    }

    setActionLoading(rejectTarget.id)
    setRejectError('')

    try {
      const res = await fetch('/api/sv/leave/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leave_id: rejectTarget.id,
          decision: 'rejected',
          rejection_reason: finalReason,
        }),
      })
      const data = await res.json()

      if (!res.ok) {
        setRejectError(data.error || 'Failed to reject leave request')
        setActionLoading(null)
        return
      }

      setRejectTarget(null)
      setSelectedTemplate('')
      setCustomRejectReason('')
      setMessage('Leave request rejected with reason sent to worker.')
      setTimeout(() => setMessage(''), 5000)
      await fetchData()
    } catch {
      setRejectError('Network error while submitting rejection. Please try again.')
    } finally {
      setActionLoading(null)
    }
  }

  const filtered = requests.filter((r) => !filterStatus || r.status === filterStatus)
  const pendingCount = requests.filter((r) => r.status === 'pending').length

  const isRejectSubmitReady =
    Boolean(selectedTemplate) &&
    (selectedTemplate !== 'other' || customRejectReason.trim().length >= 3)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="pb-4 border-b border-[var(--border)]">
        <h1 className="text-2xl sm:text-3xl font-bold text-black font-heading">
          Leave Requests
        </h1>
        <p className="text-sm text-[#524B4C] mt-0.5">
          Review staff leave applications with automated shift cancellation &amp; structured rejection feedback
        </p>
      </div>

      {pendingCount > 0 && (
        <div className="flex items-center gap-3 p-4 rounded-2xl bg-[#FEF9E7] border border-[#F3D97D]">
          <AlertCircle className="w-5 h-5 text-[#856404] flex-shrink-0" />
          <p className="text-sm text-[#856404] font-semibold">
            {pendingCount} pending leave request{pendingCount > 1 ? 's' : ''} awaiting your decision
          </p>
        </div>
      )}

      {message && (
        <div
          className={`rounded-xl px-4 py-3 text-sm flex items-center gap-2 ${
            message.startsWith('Error') ? 'badge-red' : 'badge-green'
          }`}
        >
          {message.startsWith('Error') ? (
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          )}
          <span>{message}</span>
        </div>
      )}

      {/* Filter tabs */}
      <div className="flex gap-2 flex-wrap">
        {['pending', 'approved', 'rejected', ''].map((s) => {
          const active = filterStatus === s
          return (
            <button
              key={s}
              type="button"
              onClick={() => setFilterStatus(s)}
              className={`px-3.5 py-2 text-xs rounded-xl font-semibold transition-all ${
                active
                  ? 'bg-[#721C24] text-white border border-[#D4AF37]/50 shadow-2xs'
                  : 'bg-white hover:bg-[#FDF2F4] text-[#524B4C] border border-[var(--border)]'
              }`}
            >
              {s === '' ? 'All Requests' : capitalize(s)}
            </button>
          )
        })}
      </div>

      {/* Leave Requests list */}
      {loading ? (
        <GridSkeleton count={4} />
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 rounded-2xl bg-white border border-[var(--border)]">
          <FileText className="w-10 h-10 mb-3 text-[#524B4C]" />
          <p className="text-sm font-semibold text-black">
            No {filterStatus || ''} leave requests
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((req) => {
            const workerName = (req.worker as User)?.name || 'Worker'
            const { workerReason, rejectionReason } = parseLeaveReason(req)

            return (
              <div
                key={req.id}
                className="rounded-2xl p-5 card-hover bg-white border border-[var(--border)] flex flex-col justify-between shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div>
                      <div className="font-bold text-sm text-black">{workerName}</div>
                      <div className="text-xs flex items-center gap-1.5 mt-1 text-[#721C24] font-semibold">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>
                          {formatDate(req.start_date)} – {formatDate(req.end_date)}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`text-[11px] px-2.5 py-0.5 rounded-full font-semibold ${getStatusColor(
                        req.status
                      )}`}
                    >
                      {capitalize(req.status)}
                    </span>
                  </div>

                  {/* Worker's Leave Reason */}
                  <div className="mb-3 px-3.5 py-3 rounded-xl text-xs bg-[#FAF9F9] border border-[var(--border)]">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#524B4C] mb-1 block">
                      Staff Leave Reason
                    </span>
                    <p className="text-black font-medium leading-relaxed">{workerReason}</p>
                  </div>

                  {/* Supervisor's Rejection Reason (if rejected) */}
                  {req.status === 'rejected' && rejectionReason && (
                    <div className="mb-3 px-3.5 py-3 rounded-xl text-xs bg-rose-50 border border-rose-200">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#9f1239] mb-1 flex items-center gap-1">
                        <MessageSquareWarning className="w-3.5 h-3.5" />
                        Rejection Reason
                      </span>
                      <p className="text-[#721C24] font-medium leading-relaxed">
                        {rejectionReason}
                      </p>
                    </div>
                  )}

                  <div className="text-[11px] mb-3 text-[#524B4C]">
                    Submitted {formatDate(req.created_at)}
                    {req.reviewed_at && ` · Reviewed ${formatDate(req.reviewed_at)}`}
                  </div>
                </div>

                {req.status === 'pending' && (
                  <div className="flex gap-2 pt-3 border-t border-[var(--border-subtle)]">
                    <button
                      type="button"
                      onClick={() => setApproveTarget(req)}
                      disabled={actionLoading === req.id}
                      className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 transition-all shadow-2xs"
                    >
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openRejectModal(req)}
                      disabled={actionLoading === req.id}
                      className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 transition-all shadow-2xs"
                    >
                      <X className="w-3.5 h-3.5 text-rose-700" />
                      <span>Reject</span>
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* 1. Approval Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(approveTarget)}
        onClose={() => setApproveTarget(null)}
        onConfirm={() => {
          if (approveTarget) {
            handleApprove(approveTarget)
          }
        }}
        title="Confirm Leave Approval"
        description="Action cannot be undone. This updates the official leave record."
        variant="success"
        confirmText="Confirm Approval"
        loading={Boolean(actionLoading)}
      >
        {approveTarget && (
          <div className="space-y-3">
            <div className="p-3.5 rounded-xl text-xs space-y-2 bg-[#FAF9F9] border border-[var(--border)] text-black">
              <div>
                <strong className="text-[#524B4C] font-semibold">Worker:</strong>{' '}
                <span className="text-black font-semibold ml-1">
                  {(approveTarget.worker as User)?.name}
                </span>
              </div>
              <div>
                <strong className="text-[#524B4C] font-semibold">Dates:</strong>{' '}
                <span className="text-black ml-1">
                  {formatDate(approveTarget.start_date)} to {formatDate(approveTarget.end_date)}
                </span>
              </div>
              <div>
                <strong className="text-[#524B4C] font-semibold">Reason:</strong>{' '}
                <span className="text-black ml-1">
                  {parseLeaveReason(approveTarget).workerReason}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-xl text-xs flex items-start gap-2 bg-[#FDF2F4] border border-[#F5C2C7] text-[#721C24]">
              <ShieldAlert className="w-4 h-4 flex-shrink-0 text-[#721C24] mt-0.5" />
              <span className="leading-relaxed">
                <strong className="text-black font-semibold">Automatic Shift Cancellation:</strong> Any
                existing scheduled shifts for this worker falling within these dates will be
                automatically marked as cancelled.
              </span>
            </div>
          </div>
        )}
      </ConfirmDialog>

      {/* 2. Reject Leave Modal with Reason Template Dropdown + Conditional "Other" Text Box */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/75 backdrop-blur-xs"
          onClick={closeRejectModal}
        >
          <div
            className="w-full sm:max-w-md bg-white sm:rounded-2xl rounded-t-2xl border border-[var(--border)] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 py-4 bg-[#721C24] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-white/15 border border-[#D4AF37]/40 flex items-center justify-center flex-shrink-0">
                  <MessageSquareWarning className="w-4 h-4 text-[#D4AF37]" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-white truncate font-heading">
                    Reject Leave Request
                  </h2>
                  <p className="text-xs text-white/80 truncate">
                    Provide a rejection reason for {(rejectTarget.worker as User)?.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeRejectModal}
                disabled={Boolean(actionLoading)}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Form Body */}
            <form onSubmit={handleRejectSubmit} className="p-5 space-y-4">
              {/* Leave Request Summary */}
              <div className="p-3.5 rounded-xl text-xs space-y-1.5 bg-[#FAF9F9] border border-[var(--border)] text-black">
                <div>
                  <strong className="text-[#524B4C]">Staff:</strong>{' '}
                  <span className="font-bold ml-1">{(rejectTarget.worker as User)?.name}</span>
                </div>
                <div>
                  <strong className="text-[#524B4C]">Requested Dates:</strong>{' '}
                  <span className="font-semibold text-[#721C24] ml-1">
                    {formatDate(rejectTarget.start_date)} – {formatDate(rejectTarget.end_date)}
                  </span>
                </div>
                <div>
                  <strong className="text-[#524B4C]">Staff Reason:</strong>{' '}
                  <span className="ml-1">{parseLeaveReason(rejectTarget).workerReason}</span>
                </div>
              </div>

              {/* Dropdown Template Selector */}
              <div className="space-y-1.5">
                <label
                  htmlFor="leave-reject-template"
                  className="block text-xs font-bold text-black"
                >
                  Rejection Reason *
                </label>
                <div className="relative">
                  <select
                    id="leave-reject-template"
                    value={selectedTemplate}
                    onChange={(e) => {
                      setSelectedTemplate(e.target.value)
                      setRejectError('')
                    }}
                    className="w-full pl-3.5 pr-9 py-2.5 text-xs sm:text-sm font-medium rounded-xl appearance-none bg-white border border-[#D6CFD0] text-black"
                    required
                  >
                    <option value="">-- Select a rejection reason --</option>
                    {LEAVE_REJECTION_TEMPLATES.map((tpl) => (
                      <option key={tpl.value} value={tpl.value}>
                        {tpl.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-[#524B4C] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Conditional Custom Text Box when "Other" is chosen */}
              {selectedTemplate === 'other' && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="leave-reject-custom"
                    className="block text-xs font-bold text-[#721C24]"
                  >
                    Write Custom Rejection Reason *
                  </label>
                  <textarea
                    id="leave-reject-custom"
                    autoFocus
                    rows={3}
                    value={customRejectReason}
                    onChange={(e) => {
                      setCustomRejectReason(e.target.value)
                      setRejectError('')
                    }}
                    placeholder="Write your specific reason for rejecting this leave application..."
                    className="w-full rounded-xl bg-white border border-[#D6CFD0] p-3 text-xs sm:text-sm text-black placeholder:text-neutral-400"
                    style={{ resize: 'none' }}
                    required
                  />
                </div>
              )}

              {rejectError && (
                <div className="badge-red rounded-xl px-3.5 py-2.5 text-xs font-medium flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  <span>{rejectError}</span>
                </div>
              )}

              {/* Actions */}
              <div className="flex items-center gap-2.5 pt-2 pb-safe">
                <button
                  type="button"
                  onClick={closeRejectModal}
                  disabled={Boolean(actionLoading)}
                  className="flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold bg-[#F5F2F2] hover:bg-[#E8E1D6] text-black transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!isRejectSubmitReady || Boolean(actionLoading)}
                  className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold bg-[#721C24] hover:bg-[#58151C] text-white border border-[#D4AF37]/50 flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-45 transition-colors"
                >
                  {actionLoading === rejectTarget.id ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
                      <span>Submitting...</span>
                    </>
                  ) : (
                    <span>Submit Rejection</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
