'use client'

import { useEffect, useState } from 'react'
import { X, Loader2, MapPin, Clock, Camera, ExternalLink, AlertTriangle, CheckCircle2 } from 'lucide-react'
import { formatDateTimeMYT } from '@/lib/utils'

interface AttendancePhotoModalProps {
  isOpen: boolean
  onClose: () => void
  logId: string
  punchType: 'clock_in' | 'clock_out'
  workerName: string
  timestamp: string | null
  address: string | null
  distanceM: number | null
  withinRadius: boolean | null
  lat?: number | null
  lng?: number | null
}

export function AttendancePhotoModal({
  isOpen,
  onClose,
  logId,
  punchType,
  workerName,
  timestamp,
  address,
  distanceM,
  withinRadius,
  lat,
  lng,
}: AttendancePhotoModalProps) {
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isOpen || !logId) return

    let cancelled = false
    setLoading(true)
    setError('')
    setPhotoUrl(null)

    fetch(`/api/attendance/${encodeURIComponent(logId)}/photo?type=${punchType}`)
      .then(async (res) => {
        const data = await res.json()
        if (!res.ok) {
          throw new Error(data.error || 'Unable to load selfie evidence')
        }
        if (!cancelled) {
          setPhotoUrl(data.url)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load photo')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [isOpen, logId, punchType])

  if (!isOpen) return null

  const label = punchType === 'clock_in' ? 'Punch-In Selfie Evidence' : 'Punch-Out Selfie Evidence'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white border border-[var(--border)] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-[#721C24] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-[#D4AF37]/40 flex items-center justify-center flex-shrink-0">
              <Camera className="w-4.5 h-4.5 text-[#D4AF37]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-white truncate font-heading">
                {label}
              </h3>
              <p className="text-xs text-white/80 truncate">{workerName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors flex-shrink-0"
            aria-label="Close photo viewer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Image Viewport */}
        <div className="bg-neutral-950 relative flex items-center justify-center min-h-[260px] sm:min-h-[340px] max-h-[58dvh] overflow-hidden">
          {loading && (
            <div className="flex flex-col items-center gap-2.5 text-white/80 py-12">
              <Loader2 className="w-7 h-7 animate-spin text-[#D4AF37]" />
              <span className="text-xs font-medium">Loading verified selfie...</span>
            </div>
          )}

          {!loading && error && (
            <div className="flex flex-col items-center gap-2 text-center px-6 py-12">
              <AlertTriangle className="w-8 h-8 text-rose-400" />
              <p className="text-xs sm:text-sm text-white font-medium">{error}</p>
            </div>
          )}

          {!loading && photoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={photoUrl}
              alt={`${workerName} ${label}`}
              className="w-full h-full max-h-[58dvh] object-contain"
            />
          )}
        </div>

        {/* Metadata Footer */}
        <div className="p-4 sm:p-5 bg-white space-y-3 overflow-y-auto">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            {timestamp && (
              <div className="flex items-center gap-1.5 text-xs font-semibold text-black">
                <Clock className="w-3.5 h-3.5 text-[#721C24]" />
                <span>{formatDateTimeMYT(timestamp)}</span>
              </div>
            )}

            {withinRadius != null && (
              <span
                className={`text-xs px-2.5 py-0.5 rounded-full font-semibold flex items-center gap-1 ${
                  withinRadius ? 'badge-green' : 'badge-red'
                }`}
              >
                {withinRadius ? (
                  <>
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Within Radius{distanceM != null ? ` (${Math.round(distanceM)}m)` : ''}</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-3 h-3" />
                    <span>Outside Radius{distanceM != null ? ` (${Math.round(distanceM)}m)` : ''}</span>
                  </>
                )}
              </span>
            )}
          </div>

          {address && (
            <div className="p-3 rounded-xl bg-[#FAF9F9] border border-[var(--border)] flex items-start gap-2">
              <MapPin className="w-4 h-4 text-[#721C24] mt-0.5 flex-shrink-0" />
              <div className="text-xs text-[#4A4243] leading-relaxed flex-1">
                <span className="font-semibold text-black block mb-0.5">Recorded Location</span>
                {address}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            {lat != null && lng != null ? (
              <a
                href={`https://www.google.com/maps?q=${lat},${lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-[#721C24] hover:underline inline-flex items-center gap-1"
              >
                <span>Open coordinates in Google Maps</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <span />
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#F5F2F2] hover:bg-[#E8E1D6] text-black transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
