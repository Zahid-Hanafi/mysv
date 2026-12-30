'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Payslip, User } from '@/lib/types'
import { formatDateTimeMYT } from '@/lib/utils'
import {
  CreditCard, Upload, Download, Loader2, X, FileText,
  Trash2, AlertCircle, CheckCircle2, ExternalLink
} from 'lucide-react'
import { GridSkeleton } from '@/components/ui/Skeleton'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'

export default function SVPayslipsPage() {
  const supabase = createClient()

  const [payslips, setPayslips] = useState<Payslip[]>([])
  const [workers, setWorkers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [showUpload, setShowUpload] = useState(false)
  const [uploadLoading, setUploadLoading] = useState(false)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [toastMessage, setToastMessage] = useState('')
  const [filterWorker, setFilterWorker] = useState('')
  const [filterMonth, setFilterMonth] = useState('')
  const [deletePayslipModal, setDeletePayslipModal] = useState<Payslip | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  const [formWorkerId, setFormWorkerId] = useState('')
  const [formPayPeriod, setFormPayPeriod] = useState(new Date().toISOString().slice(0, 7))
  const [formFile, setFormFile] = useState<File | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const [
      { data: workersData },
      { data: payslipsData }
    ] = await Promise.all([
      supabase.from('users').select('*').eq('sv_id', user.id).eq('role', 'worker').order('name'),
      supabase
        .from('payslips')
        .select('*, worker:users!payslips_worker_id_fkey(id, name, email)')
        .eq('uploaded_by', user.id)
        .order('uploaded_at', { ascending: false }),
    ])

    setWorkers(workersData || [])
    setPayslips(payslipsData || [])
    if (workersData && workersData.length > 0 && !formWorkerId) {
      setFormWorkerId(workersData[0].id)
    }
    setLoading(false)
  }, [supabase, formWorkerId])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  function showToast(msg: string) {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(''), 4500)
  }

  // Secure Server-Side Upload Route per Rule 7 & Module 5
  async function handleUpload(e: React.FormEvent) {
    e.preventDefault()
    if (!formFile) {
      setError('Please select a PDF file.')
      return
    }

    if (formFile.size > 5242880) {
      setError('File size exceeds the 5MB limit.')
      return
    }

    if (formFile.type !== 'application/pdf') {
      setError('Only PDF files (application/pdf) are allowed.')
      return
    }

    setUploadLoading(true)
    setError('')

    try {
      const formData = new FormData()
      formData.append('worker_id', formWorkerId)
      formData.append('pay_period', formPayPeriod)
      formData.append('file', formFile)

      const res = await fetch('/api/sv/payslips/upload', {
        method: 'POST',
        body: formData,
      })

      const result = await res.json()

      if (!res.ok) {
        setError(result.error || 'Failed to upload payslip')
        setUploadLoading(false)
        return
      }

      showToast(`Payslip for ${formPayPeriod} successfully uploaded!`)
      setShowUpload(false)
      setFormFile(null)
      fetchData()
    } catch (err: any) {
      setError(err.message || 'An error occurred during upload')
    } finally {
      setUploadLoading(false)
    }
  }

  // 60-Second Signed URL View / Download per Rule 7 & Module 5
  async function handleViewPayslip(payslipId: string) {
    setDownloadingId(payslipId)
    try {
      const res = await fetch(`/api/payslips/${payslipId}/signed-url`)
      const data = await res.json()

      if (!res.ok || !data.signedUrl) {
        alert(data.error || 'Unable to open payslip PDF.')
        setDownloadingId(null)
        return
      }

      window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
    } catch (err: any) {
      alert('Unable to load payslip: ' + err.message)
    } finally {
      setDownloadingId(null)
    }
  }

  async function executeDelete(payslip: Payslip) {
    setDeleteLoading(true)
    const { error: dbErr } = await supabase.from('payslips').delete().eq('id', payslip.id)
    if (dbErr) {
      alert('Cannot delete: ' + dbErr.message)
    } else {
      showToast(`Payslip ${payslip.pay_period} deleted.`)
      fetchData()
    }
    setDeleteLoading(false)
    setDeletePayslipModal(null)
  }

  const filteredPayslips = payslips.filter(p => {
    if (filterWorker && p.worker_id !== filterWorker) return false
    if (filterMonth && p.pay_period !== filterMonth) return false
    return true
  })

  const availablePeriods = Array.from(new Set(payslips.map(p => p.pay_period))).sort().reverse()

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
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-black font-heading">Worker Payslips</h1>
          <p className="text-sm mt-0.5 text-[#524B4C]">
            Upload and distribute monthly staff salary statements securely
          </p>
        </div>
        <button
          onClick={() => { setShowUpload(true); setError('') }}
          className="px-4 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2 self-start sm:self-auto shadow-sm"
          style={{ background: 'linear-gradient(135deg, var(--primary-burgundy), #58151C)', color: 'white', border: '1px solid rgba(212, 175, 55, 0.45)' }}
        >
          <Upload className="w-4 h-4 text-[#D4AF37]" />
          Upload Payslip
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <select
          value={filterWorker}
          onChange={e => setFilterWorker(e.target.value)}
          className="px-3.5 py-2 text-xs sm:text-sm font-medium rounded-xl w-full sm:w-auto"
          style={{ background: 'var(--card)', border: '1px solid var(--border)', minWidth: '190px' }}
        >
          <option value="">All Workers ({payslips.length})</option>
          {workers.map(w => (
            <option key={w.id} value={w.id}>{w.name}</option>
          ))}
        </select>

        <select
          value={filterMonth}
          onChange={e => setFilterMonth(e.target.value)}
          className="px-3.5 py-2 text-xs sm:text-sm font-medium rounded-xl w-full sm:w-auto"
          style={{ background: 'var(--card)', border: '1px solid var(--border)', minWidth: '170px' }}
        >
          <option value="">All Pay Periods</option>
          {availablePeriods.map(period => (
            <option key={period} value={period}>{period}</option>
          ))}
        </select>
      </div>

      {/* Payslips List */}
      {loading ? (
        <GridSkeleton count={3} />
      ) : filteredPayslips.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 rounded-2xl glass">
          <CreditCard className="w-10 h-10 mb-2" style={{ color: 'var(--muted-foreground)' }} />
          <p className="text-sm font-medium">No payslips found</p>
          <p className="text-xs mt-1" style={{ color: 'var(--muted-foreground)' }}>
            Click "Upload Payslip" to add monthly compensation statements for your workers.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPayslips.map(payslip => {
            const workerName = (payslip.worker as User)?.name || 'Worker'
            return (
              <div
                key={payslip.id}
                className="rounded-2xl p-5 card-hover glass flex flex-col justify-between"
                style={{ border: '1px solid var(--border)' }}
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold flex-shrink-0"
                        style={{ background: 'var(--primary-burgundy-light)', color: 'var(--primary-burgundy)', border: '1px solid var(--primary-burgundy-border)' }}
                      >
                        <FileText className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-sm truncate">{workerName}</div>
                        <span className="badge-gold text-[11px] px-2 py-0.5 rounded-full inline-block mt-0.5 font-semibold">
                          Period: {payslip.pay_period}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={() => setDeletePayslipModal(payslip)}
                      className="p-1.5 rounded-lg text-[#524B4C] hover:text-[#9f1239] hover:bg-rose-50 transition-colors"
                      title="Delete Payslip"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="text-xs space-y-1 mt-3 pt-3" style={{ borderTop: '1px solid var(--border)', color: 'var(--muted-foreground)' }}>
                    <div>Uploaded {formatDateTimeMYT(payslip.uploaded_at)}</div>
                  </div>
                </div>

                <div className="mt-4 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
                  <button
                    onClick={() => handleViewPayslip(payslip.id)}
                    disabled={downloadingId === payslip.id}
                    className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all shadow-xs hover:bg-[#FDF2F4]"
                    style={{
                      background: 'var(--accent)',
                      border: '1px solid var(--primary-burgundy-border)',
                      color: 'var(--primary-burgundy)',
                    }}
                  >
                    {downloadingId === payslip.id ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Opening PDF...
                      </>
                    ) : (
                      <>
                        <ExternalLink className="w-3.5 h-3.5" />
                        View / Download PDF
                      </>
                    )}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Upload Modal */}
      {showUpload && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
          <div className="glass rounded-2xl max-w-md w-full p-6 shadow-2xl relative" style={{ border: '1px solid var(--border)' }}>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center"
                  style={{ background: 'linear-gradient(135deg, var(--primary-burgundy), #58151C)', color: 'var(--secondary-gold)', border: '1px solid rgba(212, 175, 55, 0.5)' }}
                >
                  <Upload className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold">Upload Worker Payslip</h2>
                  <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                    PDF document only (maximum 5MB)
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowUpload(false)}
                className="p-1 rounded-lg hover:bg-[#F5F2F2]"
                style={{ color: 'var(--muted-foreground)' }}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="badge-red rounded-xl px-3 py-2 text-xs mb-4 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleUpload} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  Worker *
                </label>
                <select
                  value={formWorkerId}
                  onChange={e => setFormWorkerId(e.target.value)}
                  className="w-full text-xs"
                  required
                >
                  {workers.map(w => (
                    <option key={w.id} value={w.id}>{w.name} ({w.email})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  Pay Period * (YYYY-MM)
                </label>
                <input
                  type="month"
                  value={formPayPeriod}
                  onChange={e => setFormPayPeriod(e.target.value)}
                  className="w-full text-xs"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  PDF Document * (max 5MB, strict %PDF- validation)
                </label>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={e => setFormFile(e.target.files?.[0] || null)}
                  className="w-full text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#FDF2F4] file:text-[#721C24] hover:file:bg-[#F5C2C7]/40 transition-colors"
                  required
                />
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowUpload(false)}
                  className="flex-1 py-2.5 rounded-xl text-xs font-medium"
                  style={{ background: 'var(--accent)', border: '1px solid var(--border)', color: 'var(--muted-foreground)' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadLoading}
                  className="flex-1 py-2.5 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
                  style={{ background: 'linear-gradient(135deg, var(--primary-burgundy), #58151C)', color: 'white', border: '1px solid rgba(212, 175, 55, 0.45)' }}
                >
                  {uploadLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Uploading & Verifying...
                    </>
                  ) : (
                    'Upload PDF'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Payslip Confirmation Dialog */}
      <ConfirmDialog
        isOpen={!!deletePayslipModal}
        onClose={() => setDeletePayslipModal(null)}
        onConfirm={() => {
          if (deletePayslipModal) executeDelete(deletePayslipModal)
        }}
        title="Delete Payslip"
        description={`Are you sure you want to delete the payslip for ${(deletePayslipModal?.worker as User)?.name || 'this worker'} for period ${deletePayslipModal?.pay_period}? The record will be permanently removed.`}
        variant="danger"
        confirmText="Delete Payslip"
        loading={deleteLoading}
      />
    </div>
  )
}

