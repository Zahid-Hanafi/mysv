'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { LeaveRequest } from '@/lib/types'
import { formatDate, getStatusColor, capitalize } from '@/lib/utils'
import { parseLeaveReason } from '@/lib/leave-reason'
import {
  FileText,
  Plus,
  X,
  Loader2,
  AlertCircle,
  MessageSquareWarning,
  Calendar,
} from 'lucide-react'
import { ListSkeleton } from '@/components/ui/Skeleton'

export default function WorkerLeavePage() {
  const supabase = createClient()
  const [requests, setRequests] = useState<LeaveRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [formLoading, setFormLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [form, setForm] = useState({
    start_date: '',
    end_date: '',
    reason: '',
  })

  const fetchData = useCallback(async () => {
    setLoading(true)
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return

    const { data } = await supabase
      .from('leave_requests')
      .select('*')
      .eq('worker_id', user.id)
      .order('created_at', { ascending: false })

    setRequests((data as LeaveRequest[]) || [])
    setLoading(false)
  }, [supabase])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (form.end_date < form.start_date) {
      setError('End date must be on or after start date')
      return
    }
    setFormLoading(true)
    setError('')

    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return

    const { data: profile } = await supabase
      .from('users')
      .select('sv_id')
      .eq('id', user.id)
      .single()

    if (!profile?.sv_id) {
      setError('No supervisor assigned. Contact your supervisor.')
      setFormLoading(false)
      return
    }

    const { error: insertErr } = await supabase.from('leave_requests').insert({
      worker_id: user.id,
      sv_id: profile.sv_id,
      start_date: form.start_date,
      end_date: form.end_date,
      reason: form.reason.trim(),
      status: 'pending',
    })

    if (insertErr) {
      setError(insertErr.message)
    } else {
      setSuccess('Leave request submitted for supervisor review!')
      setShowForm(false)
      setForm({ start_date: '', end_date: '', reason: '' })
      fetchData()
      setTimeout(() => setSuccess(''), 3500)
    }
    setFormLoading(false)
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between pb-4 border-b border-[var(--border)]">
        <div>
          <h1 className="text-2xl font-bold text-black font-heading">Leave Requests</h1>
          <p className="text-sm text-[#524B4C] mt-0.5">
            Apply for time-off and track your supervisor&apos;s approval decisions
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm(true)}
          className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-xs bg-[#721C24] hover:bg-[#58151C] text-white border border-[#D4AF37]/50 transition-colors"
        >
          <Plus className="w-4 h-4 text-[#D4AF37]" />
          <span>Apply Leave</span>
        </button>
      </div>

      {success && (
        <div className="badge-green rounded-xl px-4 py-3 text-sm font-medium">{success}</div>
      )}

      {loading ? (
        <ListSkeleton count={3} />
      ) : requests.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-14 rounded-2xl bg-white border border-[var(--border)]">
          <FileText className="w-9 h-9 mb-2 text-[#524B4C]" />
          <p className="text-sm font-semibold text-black">No leave requests yet</p>
          <p className="text-xs text-[#524B4C] mt-1">
            Tap Apply Leave above to submit a new request
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {requests.map((req) => {
            const { workerReason, rejectionReason } = parseLeaveReason(req)

            return (
              <div
                key={req.id}
                className="rounded-2xl p-4 sm:p-5 bg-white border border-[var(--border)] shadow-2xs space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm sm:text-base text-black flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-[#721C24] flex-shrink-0" />
                      <span>
                        {formatDate(req.start_date)}
                        {req.start_date !== req.end_date && ` → ${formatDate(req.end_date)}`}
                      </span>
                    </div>
                    <div className="text-xs text-[#524B4C] mt-0.5">
                      Submitted {formatDate(req.created_at)}
                      {req.reviewed_at && ` · Reviewed ${formatDate(req.reviewed_at)}`}
                    </div>
                  </div>
                  <span
                    className={`text-xs px-3 py-1 rounded-full font-semibold ${getStatusColor(
                      req.status
                    )}`}
                  >
                    {capitalize(req.status)}
                  </span>
                </div>

                {/* Worker's Own Submitted Reason */}
                <div className="px-3.5 py-2.5 rounded-xl text-xs sm:text-sm bg-[#FAF9F9] border border-[var(--border)]">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#524B4C] block mb-0.5">
                    Your Reason
                  </span>
                  <p className="text-black">{workerReason}</p>
                </div>

                {/* Supervisor's Rejection Reason */}
                {req.status === 'rejected' && rejectionReason && (
                  <div className="px-3.5 py-3 rounded-xl text-xs sm:text-sm bg-rose-50 border border-rose-200">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#9f1239] flex items-center gap-1.5 mb-1">
                      <MessageSquareWarning className="w-3.5 h-3.5" />
                      Supervisor Rejection Reason
                    </span>
                    <p className="text-[#721C24] font-medium leading-relaxed">
                      {rejectionReason}
                    </p>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Apply leave modal */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/70 backdrop-blur-xs"
          onClick={() => {
            setShowForm(false)
            setError('')
          }}
        >
          <div
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl p-6 bg-white border border-[var(--border)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-8 h-1 rounded-full mx-auto mb-4 sm:hidden bg-[var(--border)]" />
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-black font-heading">Apply for Leave</h2>
              <button
                type="button"
                onClick={() => {
                  setShowForm(false)
                  setError('')
                }}
                className="p-1.5 rounded-lg hover:bg-[#F5F2F2] text-[#524B4C]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#524B4C] mb-1.5">
                    Start Date *
                  </label>
                  <input
                    type="date"
                    value={form.start_date}
                    onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))}
                    required
                    min={new Date().toISOString().split('T')[0]}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#524B4C] mb-1.5">
                    End Date *
                  </label>
                  <input
                    type="date"
                    value={form.end_date}
                    onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))}
                    required
                    min={form.start_date || new Date().toISOString().split('T')[0]}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#524B4C] mb-1.5">
                  Reason *
                </label>
                <textarea
                  value={form.reason}
                  onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
                  placeholder="Brief reason for leave..."
                  rows={4}
                  required
                  style={{ resize: 'none' }}
                />
              </div>

              {error && (
                <div className="flex items-start gap-2 badge-red rounded-xl px-3 py-2.5 text-xs font-medium">
                  <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={formLoading}
                className="w-full py-3.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 bg-[#721C24] hover:bg-[#58151C] text-white border border-[#D4AF37]/50 disabled:opacity-60 shadow-sm transition-colors"
              >
                {formLoading && <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />}
                <span>Submit Leave Request</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
