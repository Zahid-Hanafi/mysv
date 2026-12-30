'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Payslip } from '@/lib/types'
import { formatDateTimeMYT } from '@/lib/utils'
import { CreditCard, Download, Loader2, FileText, ExternalLink, ShieldCheck } from 'lucide-react'
import { ListSkeleton } from '@/components/ui/Skeleton'

export default function WorkerPayslipsPage() {
  const supabase = createClient()
  const [payslips, setPayslips] = useState<Payslip[]>([])
  const [loading, setLoading] = useState(true)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const { data } = await supabase
      .from('payslips')
      .select('*')
      .eq('worker_id', user.id)
      .order('pay_period', { ascending: false })

    setPayslips(data || [])
    setLoading(false)
  }, [supabase])

  useEffect(() => { fetchData() }, [fetchData])

  async function handleDownload(payslipId: string) {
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

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold">My Payslips</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
          Secure salary and compensation statements
        </p>
      </div>

      <div className="p-3.5 rounded-2xl flex items-center gap-3 text-xs bg-[#FEF9E7] border border-[#F3D97D]">
        <ShieldCheck className="w-4 h-4 text-[#856404] flex-shrink-0" />
        <span className="text-[#524B4C]">
          Your monthly salary statements are stored securely and accessible only by you and your supervisor.
        </span>
      </div>

      {loading ? (
        <ListSkeleton count={3} />
      ) : payslips.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 rounded-2xl glass"
          style={{ border: '1px solid var(--border)' }}>
          <CreditCard className="w-8 h-8 mb-2" style={{ color: 'var(--muted-foreground)' }} />
          <p className="text-sm font-medium">No payslips available yet</p>
          <p className="text-xs mt-1" style={{ color: 'var(--muted-foreground)' }}>
            Your supervisor will upload your statements here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {payslips.map(payslip => (
            <div
              key={payslip.id}
              className="rounded-2xl p-4 flex items-center gap-3.5 glass card-hover"
              style={{ border: '1px solid var(--border)' }}
            >
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{ background: 'var(--primary-burgundy-light)', color: 'var(--primary-burgundy)', border: '1px solid var(--primary-burgundy-border)' }}
              >
                <FileText className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-sm text-black">
                  {new Date(payslip.pay_period + '-01').toLocaleDateString('en-MY', { month: 'long', year: 'numeric' })}
                </div>
                <div className="badge-gold text-[11px] px-2 py-0.5 rounded-full inline-block mt-0.5 font-semibold">
                  Period: {payslip.pay_period}
                </div>
                <div className="text-[11px] mt-1" style={{ color: 'var(--muted-foreground)' }}>
                  Uploaded {formatDateTimeMYT(payslip.uploaded_at)}
                </div>
              </div>

              <button
                onClick={() => handleDownload(payslip.id)}
                disabled={downloadingId === payslip.id}
                className="px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all shadow-xs"
                style={{
                  background: 'linear-gradient(135deg, var(--primary-burgundy), #58151C)',
                  color: 'white',
                  border: '1px solid rgba(212, 175, 55, 0.45)',
                }}
                title="View or download PDF"
              >
                {downloadingId === payslip.id ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>View</span>
                  </>
                )}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
