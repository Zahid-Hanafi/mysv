'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import dynamic from 'next/dynamic'
import {
  X,
  LocateFixed,
  MapPin,
  Camera,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Loader2,
  SwitchCamera,
  RotateCcw,
  MessageSquareText,
  ShieldCheck,
  Upload,
} from 'lucide-react'
import { Shift, ClockInOutResponse } from '@/lib/types'
import {
  calculateEarlyLeaveMinutes,
  calculateHaversineMeters,
  calculateLateMinutes,
  formatEarlyOutDuration,
  formatLateDuration,
  SUSPICIOUS_ACCURACY_METERS,
} from '@/lib/attendance-v2'
import { formatTimeMYT } from '@/lib/utils'

const LiveAttendanceMap = dynamic(() => import('./LiveAttendanceMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-52 sm:h-60 rounded-xl border border-[var(--border)] bg-[#FAF9F9] flex flex-col items-center justify-center gap-2 text-xs text-[#524B4C]">
      <Loader2 className="w-5 h-5 animate-spin text-[#721C24]" />
      <span>Initializing live GPS map...</span>
    </div>
  ),
})

interface AttendancePunchModalProps {
  isOpen: boolean
  onClose: () => void
  action: 'clock_in' | 'clock_out'
  shift: Shift
  onSuccess: (res: ClockInOutResponse) => void
}

interface LiveGpsFix {
  lat: number
  lng: number
  accuracyM: number
  updatedAt: number
}

export function AttendancePunchModal({
  isOpen,
  onClose,
  action,
  shift,
  onSuccess,
}: AttendancePunchModalProps) {
  const branch = shift.branch as {
    id: string
    name: string
    latitude: number
    longitude: number
    geofence_radius_meters: number
  } | undefined

  const branchLat = branch?.latitude ?? 3.139
  const branchLng = branch?.longitude ?? 101.6869
  const branchName = branch?.name ?? 'Assigned Branch'
  const allowedRadiusM = branch?.geofence_radius_meters || 100

  // Step 1: Live GPS (auto-refreshed every 5 seconds)
  const [gpsFix, setGpsFix] = useState<LiveGpsFix | null>(null)
  const [gpsLoading, setGpsLoading] = useState(false)
  const [gpsError, setGpsError] = useState('')
  const [recenterSignal, setRecenterSignal] = useState(0)
  const [secondsSinceRefresh, setSecondsSinceRefresh] = useState(0)

  // Step 2: Automatic reverse-geocoded street address
  const [detectedAddress, setDetectedAddress] = useState('')
  const [addressLoading, setAddressLoading] = useState(false)
  const lastGeocodedCoordsRef = useRef<{ lat: number; lng: number } | null>(null)

  // Step 3: Remark / reason
  const [remark, setRemark] = useState('')

  // Step 4: Live Camera Selfie
  const [cameraActive, setCameraActive] = useState(false)
  const [cameraLoading, setCameraLoading] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user')
  const [selfieBlob, setSelfieBlob] = useState<Blob | null>(null)
  const [selfiePreviewUrl, setSelfiePreviewUrl] = useState<string | null>(null)

  // Submission state
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')

  // Live punctuality ticker
  const [nowIso, setNowIso] = useState(() => new Date().toISOString())

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const gpsInFlightRef = useRef(false)

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraActive(false)
  }, [])

  const fetchReverseAddress = useCallback(
    async (lat: number, lng: number, force = false) => {
      const prev = lastGeocodedCoordsRef.current
      if (!force && prev) {
        const movedMeters = calculateHaversineMeters(prev.lat, prev.lng, lat, lng)
        if (movedMeters < 10) return
      }

      lastGeocodedCoordsRef.current = { lat, lng }
      setAddressLoading(true)
      try {
        const res = await fetch(
          `/api/geocode/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
        )
        const data = await res.json()
        if (res.ok && data.address) {
          setDetectedAddress(data.address)
        } else {
          setDetectedAddress(`Verified GPS Position (${lat.toFixed(6)}, ${lng.toFixed(6)})`)
        }
      } catch {
        setDetectedAddress(`Verified GPS Position (${lat.toFixed(6)}, ${lng.toFixed(6)})`)
      } finally {
        setAddressLoading(false)
      }
    },
    []
  )

  const acquireLiveGps = useCallback(
    (isManualRelocate = false) => {
      if (gpsInFlightRef.current && !isManualRelocate) return

      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setGpsError('Geolocation is not supported by this browser.')
        return
      }

      gpsInFlightRef.current = true
      setGpsLoading(true)
      if (isManualRelocate) setGpsError('')

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          gpsInFlightRef.current = false
          setGpsLoading(false)
          setGpsError('')

          const nextLat = pos.coords.latitude
          const nextLng = pos.coords.longitude
          const nextAcc = Math.max(1, Math.round(pos.coords.accuracy || 15))

          setGpsFix({
            lat: nextLat,
            lng: nextLng,
            accuracyM: nextAcc,
            updatedAt: Date.now(),
          })
          setSecondsSinceRefresh(0)

          if (isManualRelocate) {
            setRecenterSignal((c) => c + 1)
          }

          fetchReverseAddress(nextLat, nextLng, isManualRelocate)
        },
        (err) => {
          gpsInFlightRef.current = false
          setGpsLoading(false)
          if (err.code === err.PERMISSION_DENIED) {
            setGpsError(
              'Location permission denied. Please allow browser GPS access and press Relocate.'
            )
          } else if (err.code === err.POSITION_UNAVAILABLE) {
            setGpsError('GPS signal unavailable. Move near an open area and press Relocate.')
          } else {
            setGpsError('Timed out acquiring high-accuracy GPS. Tap Relocate to retry.')
          }
        },
        {
          enableHighAccuracy: true,
          maximumAge: 0, // Never accept cached stale coordinates
          timeout: 12000,
        }
      )
    },
    [fetchReverseAddress]
  )

  // Reset state & start 5-second live GPS anti-spoofing loop when modal opens
  useEffect(() => {
    if (!isOpen) {
      stopCameraStream()
      return
    }

    setSubmitError('')
    setRemark('')
    setSelfieBlob(null)
    setSelfiePreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return null
    })
    setCameraError('')
    lastGeocodedCoordsRef.current = null

    // Immediate live GPS fix
    acquireLiveGps(true)

    // Refresh live location every 5 seconds while verification modal is open
    const gpsInterval = setInterval(() => {
      acquireLiveGps(false)
    }, 5000)

    // 1-second UI ticker for live punctuality & "updated Xs ago" counter
    const uiInterval = setInterval(() => {
      setNowIso(new Date().toISOString())
      setSecondsSinceRefresh((s) => s + 1)
    }, 1000)

    return () => {
      clearInterval(gpsInterval)
      clearInterval(uiInterval)
      stopCameraStream()
    }
  }, [isOpen, acquireLiveGps, stopCameraStream])

  // Revoke object URL on unmount
  useEffect(() => {
    return () => {
      if (selfiePreviewUrl) URL.revokeObjectURL(selfiePreviewUrl)
    }
  }, [selfiePreviewUrl])

  const startCamera = useCallback(
    async (mode: 'user' | 'environment' = facingMode) => {
      setCameraError('')
      setCameraLoading(true)
      stopCameraStream()

      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error(
            'Live webcam stream requires HTTPS or localhost. Use the camera button below to capture directly.'
          )
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        })

        streamRef.current = stream
        setCameraActive(true)

        // Attach stream after video element mounts
        requestAnimationFrame(() => {
          if (videoRef.current) {
            videoRef.current.srcObject = stream
            videoRef.current.play().catch(() => {})
          }
        })
      } catch (err: unknown) {
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Camera permission denied. Please allow camera access or take a selfie using your device camera below.'
            : 'Live camera preview unavailable on this connection. Tap "Use Device Camera" below to snap your selfie.'
        setCameraError(msg)
      } finally {
        setCameraLoading(false)
      }
    },
    [facingMode, stopCameraStream]
  )

  async function handleFlipCamera() {
    const nextMode = facingMode === 'user' ? 'environment' : 'user'
    setFacingMode(nextMode)
    if (cameraActive) {
      await startCamera(nextMode)
    }
  }

  function stampVerificationFooter(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
    const barHeight = Math.max(40, Math.round(canvas.height * 0.085))
    ctx.fillStyle = 'rgba(0, 0, 0, 0.62)'
    ctx.fillRect(0, canvas.height - barHeight, canvas.width, barHeight)

    const fontSize = Math.max(12, Math.round(barHeight * 0.34))
    ctx.font = `600 ${fontSize}px Inter, system-ui, sans-serif`
    ctx.fillStyle = '#D4AF37'
    const nowDisplay = new Date().toLocaleString('en-MY', {
      timeZone: 'Asia/Kuala_Lumpur',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    })
    const gpsText = gpsFix
      ? `GPS ${gpsFix.lat.toFixed(5)}, ${gpsFix.lng.toFixed(5)} (±${gpsFix.accuracyM}m)`
      : 'GPS Pending'

    ctx.fillText(
      `MySV ${action === 'clock_in' ? 'CLOCK-IN' : 'CLOCK-OUT'} • ${nowDisplay}`,
      14,
      canvas.height - barHeight + fontSize + 6
    )
    ctx.fillStyle = '#FFFFFF'
    ctx.font = `500 ${Math.max(11, fontSize - 1)}px Inter, system-ui, sans-serif`
    ctx.fillText(gpsText, 14, canvas.height - 8)
  }

  function handleCaptureFromVideo() {
    const video = videoRef.current
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return

    const maxDim = 1080
    let width = video.videoWidth
    let height = video.videoHeight
    if (width > maxDim || height > maxDim) {
      const ratio = Math.min(maxDim / width, maxDim / height)
      width = Math.round(width * ratio)
      height = Math.round(height * ratio)
    }

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // Mirror horizontally when using front-facing selfie camera
    if (facingMode === 'user') {
      ctx.save()
      ctx.translate(width, 0)
      ctx.scale(-1, 1)
      ctx.drawImage(video, 0, 0, width, height)
      ctx.restore()
    } else {
      ctx.drawImage(video, 0, 0, width, height)
    }

    stampVerificationFooter(canvas, ctx)

    canvas.toBlob(
      (blob) => {
        if (!blob) return
        setSelfieBlob(blob)
        setSelfiePreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev)
          return URL.createObjectURL(blob)
        })
        stopCameraStream()
      },
      'image/jpeg',
      0.86
    )
  }

  function handleNativeCameraFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    const img = new Image()
    const tempUrl = URL.createObjectURL(file)
    img.onload = () => {
      const maxDim = 1080
      let width = img.width
      let height = img.height
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height)
        width = Math.round(width * ratio)
        height = Math.round(height * ratio)
      }
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (ctx) {
        ctx.drawImage(img, 0, 0, width, height)
        stampVerificationFooter(canvas, ctx)
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(tempUrl)
            const finalBlob = blob || file
            setSelfieBlob(finalBlob)
            setSelfiePreviewUrl((prev) => {
              if (prev) URL.revokeObjectURL(prev)
              return URL.createObjectURL(finalBlob)
            })
            stopCameraStream()
          },
          'image/jpeg',
          0.86
        )
      } else {
        URL.revokeObjectURL(tempUrl)
        setSelfieBlob(file)
        setSelfiePreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev)
          return URL.createObjectURL(file)
        })
      }
    }
    img.onerror = () => {
      URL.revokeObjectURL(tempUrl)
      setCameraError('Could not process selected photo. Please try again.')
    }
    img.src = tempUrl
    e.target.value = ''
  }

  function handleRetakeSelfie() {
    setSelfieBlob(null)
    setSelfiePreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return null
    })
    startCamera(facingMode)
  }

  if (!isOpen) return null

  const distanceM =
    gpsFix != null
      ? Math.round(
          calculateHaversineMeters(gpsFix.lat, gpsFix.lng, branchLat, branchLng)
        )
      : null
  const withinRadius = distanceM != null ? distanceM <= allowedRadiusM : true
  const suspiciousGps =
    gpsFix != null && gpsFix.accuracyM > SUSPICIOUS_ACCURACY_METERS

  const lateCheck =
    action === 'clock_in'
      ? calculateLateMinutes(shift.start_at, nowIso)
      : { isLate: false, lateMinutes: 0 }

  const earlyCheck =
    action === 'clock_out'
      ? calculateEarlyLeaveMinutes(shift.end_at, nowIso)
      : { isEarlyOut: false, earlyOutMinutes: 0 }

  const remarkRequired = gpsFix != null && !withinRadius
  const remarkRecommended = !remarkRequired && (lateCheck.isLate || earlyCheck.isEarlyOut)
  const isRemarkValid = !remarkRequired || remark.trim().length >= 3
  const canSubmit =
    !submitting &&
    gpsFix != null &&
    Boolean(detectedAddress) &&
    isRemarkValid &&
    selfieBlob != null

  async function handleSubmitPunch() {
    if (!gpsFix) {
      setSubmitError('Waiting for live GPS position. Please tap Relocate.')
      return
    }
    if (remarkRequired && remark.trim().length < 3) {
      setSubmitError(
        'Please write a remark explaining why you are punching outside your branch geofence.'
      )
      return
    }
    if (!selfieBlob) {
      setSubmitError('Please take a workplace selfie photo before completing your punch.')
      return
    }

    // Ensure GPS fix isn't stale (> 20s old)
    if (Date.now() - gpsFix.updatedAt > 20000) {
      acquireLiveGps(true)
      setSubmitError('Refreshing live GPS position to ensure accuracy — please tap Confirm again.')
      return
    }

    setSubmitting(true)
    setSubmitError('')

    try {
      const formData = new FormData()
      formData.append('shift_id', shift.id)
      formData.append('action', action)
      formData.append('lat', String(gpsFix.lat))
      formData.append('lng', String(gpsFix.lng))
      formData.append('accuracy_m', String(gpsFix.accuracyM))
      formData.append(
        'address',
        detectedAddress || `GPS (${gpsFix.lat.toFixed(6)}, ${gpsFix.lng.toFixed(6)})`
      )
      formData.append('remark', remark.trim())
      formData.append('selfie', selfieBlob, `${action}_selfie.jpg`)

      const res = await fetch('/api/worker/attendance/punch', {
        method: 'POST',
        body: formData,
      })
      const data = await res.json()

      if (!res.ok) {
        setSubmitError(data.error || 'Failed to submit attendance verification.')
        setSubmitting(false)
        return
      }

      stopCameraStream()
      onSuccess(data as ClockInOutResponse)
      onClose()
    } catch {
      setSubmitError('Network error while uploading verification. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/75 backdrop-blur-xs">
      <div className="w-full sm:max-w-2xl bg-white sm:rounded-2xl rounded-t-2xl border border-[var(--border)] shadow-2xl flex flex-col max-h-[95dvh] overflow-hidden">
        {/* Modal Header */}
        <div
          className={`px-4 sm:px-6 py-4 text-white flex items-center justify-between gap-3 flex-shrink-0 ${
            action === 'clock_in' ? 'bg-[#721C24]' : 'bg-black'
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#D4AF37] flex-shrink-0" />
              <h2 className="text-base sm:text-lg font-bold text-white truncate font-heading">
                {action === 'clock_in'
                  ? 'Clock In / Punch In Verification'
                  : 'Clock Out / Punch Out Verification'}
              </h2>
            </div>
            <p className="text-xs text-white/80 mt-0.5 truncate">
              {branchName} • Shift {formatTimeMYT(shift.start_at)} – {formatTimeMYT(shift.end_at)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCameraStream()
              onClose()
            }}
            disabled={submitting}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors flex-shrink-0"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Punctuality & Geofence Status Bar */}
        <div className="px-4 sm:px-6 py-2.5 bg-[#FAF9F9] border-b border-[var(--border)] flex items-center justify-between gap-2 flex-wrap text-xs flex-shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            {action === 'clock_in' && (
              <span
                className={`px-2.5 py-1 rounded-full font-semibold flex items-center gap-1 ${
                  lateCheck.isLate ? 'badge-red' : 'badge-green'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                {lateCheck.isLate
                  ? `Late (${formatLateDuration(lateCheck.lateMinutes)} · Will be flagged)`
                  : 'On Time'}
              </span>
            )}

            {action === 'clock_out' && (
              <span
                className={`px-2.5 py-1 rounded-full font-semibold flex items-center gap-1 ${
                  earlyCheck.isEarlyOut ? 'badge-red' : 'badge-green'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                {earlyCheck.isEarlyOut
                  ? `Early Punch-Out (${formatEarlyOutDuration(earlyCheck.earlyOutMinutes)} · Will be flagged)`
                  : 'Full Shift Completed'}
              </span>
            )}

            {gpsFix ? (
              <span
                className={`px-2.5 py-1 rounded-full font-semibold flex items-center gap-1 ${
                  withinRadius && !suspiciousGps ? 'badge-green' : 'badge-red'
                }`}
              >
                {withinRadius && !suspiciousGps ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      Within Branch ({distanceM}m / {allowedRadiusM}m)
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>
                      {!withinRadius
                        ? `Outside Radius (${distanceM}m / ${allowedRadiusM}m)`
                        : `Low GPS Accuracy (±${gpsFix.accuracyM}m)`}
                    </span>
                  </>
                )}
              </span>
            ) : (
              <span className="badge-gold px-2.5 py-1 rounded-full font-semibold flex items-center gap-1">
                <Loader2 className="w-3 h-3 animate-spin" />
                Acquiring Live GPS...
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-[11px] text-[#524B4C]">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>
              {gpsLoading
                ? 'Refreshing GPS...'
                : gpsFix
                  ? `5s live tracking (${secondsSinceRefresh}s ago)`
                  : 'Waiting for GPS'}
            </span>
          </div>
        </div>

        {/* Scrollable Verification Steps Body */}
        <div className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1">
          {/* STEP 1: LIVE MAP + 5S REFRESH + RELOCATE BUTTON */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#721C24] text-[#D4AF37] text-xs font-bold flex items-center justify-center">
                  1
                </span>
                <div>
                  <h3 className="text-sm font-bold text-black">Live Real-Time Location Map</h3>
                  <p className="text-[11px] text-[#524B4C]">
                    Auto-updates every 5 seconds to verify real-time workplace presence
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => acquireLiveGps(true)}
                disabled={gpsLoading}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#FEF9E7] hover:bg-[#D4AF37]/25 border border-[#D4AF37] text-[#721C24] flex items-center gap-1.5 shadow-2xs transition-colors disabled:opacity-60"
              >
                {gpsLoading ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <LocateFixed className="w-3.5 h-3.5" />
                )}
                <span>Relocate My Location</span>
              </button>
            </div>

            {gpsError && (
              <div className="p-3 rounded-xl badge-red text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <div className="flex-1">
                  <span className="font-semibold block">GPS Access Required</span>
                  <span>{gpsError}</span>
                </div>
              </div>
            )}

            <LiveAttendanceMap
              workerLat={gpsFix?.lat ?? null}
              workerLng={gpsFix?.lng ?? null}
              accuracyM={gpsFix?.accuracyM ?? null}
              branchLat={branchLat}
              branchLng={branchLng}
              branchName={branchName}
              allowedRadiusM={allowedRadiusM}
              withinRadius={withinRadius}
              recenterSignal={recenterSignal}
            />
          </section>

          {/* STEP 2: AUTOMATIC DETECTED ADDRESS */}
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#721C24] text-[#D4AF37] text-xs font-bold flex items-center justify-center">
                  2
                </span>
                <label className="text-sm font-bold text-black">
                  Detected Current Address
                </label>
              </div>
              <span className="text-[11px] font-semibold text-[#721C24] bg-[#FDF2F4] border border-[#F5C2C7] px-2 py-0.5 rounded-full">
                Auto-Detected via GPS
              </span>
            </div>

            <div className="relative">
              <textarea
                readOnly
                rows={2}
                value={
                  addressLoading && !detectedAddress
                    ? 'Detecting street address from live GPS coordinates...'
                    : detectedAddress || 'Waiting for GPS lock to detect your address...'
                }
                className="w-full rounded-xl bg-[#FAF9F9] border border-[var(--border)] p-3 pl-9 text-xs text-black font-medium leading-relaxed cursor-default focus:shadow-none focus:border-[var(--border)]"
                style={{ resize: 'none' }}
              />
              <MapPin className="w-4 h-4 text-[#721C24] absolute left-3 top-3.5" />
              {addressLoading && (
                <Loader2 className="w-3.5 h-3.5 text-[#856404] animate-spin absolute right-3 top-3.5" />
              )}
            </div>

            {gpsFix && (
              <div className="flex items-center justify-between text-[11px] text-[#524B4C] px-1 flex-wrap gap-1">
                <span>
                  Coordinates: {gpsFix.lat.toFixed(6)}, {gpsFix.lng.toFixed(6)}
                </span>
                <span>
                  GPS Accuracy: ±{gpsFix.accuracyM}m • Distance to branch: {distanceM}m
                </span>
              </div>
            )}
          </section>

          {/* STEP 3: REMARK / REASON TEXT BOX */}
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#721C24] text-[#D4AF37] text-xs font-bold flex items-center justify-center">
                  3
                </span>
                <label htmlFor="punch-remark" className="text-sm font-bold text-black">
                  Remark / Location Note
                </label>
              </div>

              {remarkRequired ? (
                <span className="badge-red text-[11px] px-2.5 py-0.5 rounded-full font-semibold">
                  Required (Outside Branch Radius)
                </span>
              ) : remarkRecommended ? (
                <span className="badge-gold text-[11px] px-2.5 py-0.5 rounded-full font-semibold">
                  {earlyCheck.isEarlyOut
                    ? 'Recommended (Early Punch-Out)'
                    : 'Recommended (Late Punch-In)'}
                </span>
              ) : (
                <span className="badge-slate text-[11px] px-2.5 py-0.5 rounded-full font-medium">
                  Optional
                </span>
              )}
            </div>

            <div className="relative">
              <textarea
                id="punch-remark"
                rows={2}
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                placeholder={
                  remarkRequired
                    ? 'Required: State why you are outside your assigned branch (e.g., deployed to another outlet, external stock transfer, on-site client duty)...'
                    : earlyCheck.isEarlyOut
                      ? 'Optional: State reason for punching out before shift end (e.g., approved early release, emergency clinic visit)...'
                      : lateCheck.isLate
                        ? 'Optional: State reason for late arrival or special duty remark for your supervisor...'
                        : 'Optional: Add a remark if working at a different outlet, special task, or note for supervisor...'
                }
                className={`w-full rounded-xl bg-white p-3 pl-9 text-xs text-black placeholder:text-neutral-400 leading-relaxed ${
                  remarkRequired && remark.trim().length < 3
                    ? 'border-rose-400 focus:border-rose-600'
                    : 'border-[#D6CFD0]'
                }`}
                style={{ resize: 'none' }}
              />
              <MessageSquareText className="w-4 h-4 text-[#856404] absolute left-3 top-3.5" />
            </div>
          </section>

          {/* STEP 4: WORKPLACE SELFIE EVIDENCE */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#721C24] text-[#D4AF37] text-xs font-bold flex items-center justify-center">
                  4
                </span>
                <div>
                  <h3 className="text-sm font-bold text-black">Workplace Selfie Evidence</h3>
                  <p className="text-[11px] text-[#524B4C]">
                    Take a live selfie showing you are at your workplace station
                  </p>
                </div>
              </div>

              {selfieBlob ? (
                <span className="badge-green text-[11px] px-2.5 py-0.5 rounded-full font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Selfie Ready
                </span>
              ) : (
                <span className="badge-gold text-[11px] px-2.5 py-0.5 rounded-full font-semibold">
                  Required
                </span>
              )}
            </div>

            {/* Hidden fallback native mobile camera input */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="user"
              onChange={handleNativeCameraFile}
              className="hidden"
            />

            {/* State A: Selfie Captured Preview */}
            {selfiePreviewUrl ? (
              <div className="rounded-xl overflow-hidden border border-emerald-300 bg-neutral-950 relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selfiePreviewUrl}
                  alt="Captured workplace selfie"
                  className="w-full max-h-64 object-contain mx-auto"
                />
                <div className="p-3 bg-white border-t border-[var(--border)] flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    Selfie stamped with live time &amp; GPS
                  </span>
                  <button
                    type="button"
                    onClick={handleRetakeSelfie}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#F5F2F2] hover:bg-[#E8E1D6] text-black flex items-center gap-1.5 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Retake Selfie</span>
                  </button>
                </div>
              </div>
            ) : cameraActive ? (
              /* State B: Live WebRTC Video Stream */
              <div className="rounded-xl overflow-hidden border-2 border-[#721C24] bg-neutral-950 relative">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-60 sm:h-68 object-cover ${
                    facingMode === 'user' ? 'scale-x-[-1]' : ''
                  }`}
                />

                <div className="p-3 bg-black/90 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleFlipCamera}
                    className="px-3 py-2 rounded-xl text-xs font-semibold bg-white/15 hover:bg-white/25 text-white flex items-center gap-1.5 transition-colors"
                  >
                    <SwitchCamera className="w-4 h-4 text-[#D4AF37]" />
                    <span className="hidden sm:inline">Flip Camera</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCaptureFromVideo}
                    className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-[#D4AF37] hover:bg-[#c59f2d] text-black flex items-center gap-2 shadow-md transition-transform active:scale-95"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Snap Selfie Now</span>
                  </button>

                  <button
                    type="button"
                    onClick={stopCameraStream}
                    className="px-3 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 text-white transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              /* State C: Prompt to Open Camera */
              <div className="rounded-xl border border-dashed border-[#C7BDC0] bg-[#FAF9F9] p-5 text-center space-y-3">
                <div className="w-11 h-11 rounded-full bg-[#FDF2F4] border border-[#F5C2C7] text-[#721C24] flex items-center justify-center mx-auto">
                  <Camera className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-black">
                    Camera verification required at workplace station
                  </p>
                  <p className="text-[11px] text-[#524B4C] mt-0.5">
                    Your photo will be visible to your supervisor along with your timestamp and address.
                  </p>
                </div>

                {cameraError && (
                  <p className="text-xs text-[#9f1239] bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                    {cameraError}
                  </p>
                )}

                <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => startCamera(facingMode)}
                    disabled={cameraLoading}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#721C24] hover:bg-[#58151C] text-white border border-[#D4AF37]/40 flex items-center justify-center gap-2 shadow-xs transition-colors"
                  >
                    {cameraLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
                    ) : (
                      <Camera className="w-4 h-4 text-[#D4AF37]" />
                    )}
                    <span>Open Live Camera</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs font-semibold bg-white hover:bg-[#FEF9E7] text-black border border-[var(--border)] hover:border-[#D4AF37] flex items-center justify-center gap-2 transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#856404]" />
                    <span>Use Device Camera</span>
                  </button>
                </div>
              </div>
            )}
          </section>

          {submitError && (
            <div className="p-3.5 rounded-xl badge-red text-xs font-medium flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
              <span>{submitError}</span>
            </div>
          )}
        </div>

        {/* Sticky Readiness & Submit Footer */}
        <div className="px-4 sm:px-6 py-3.5 bg-white border-t border-[var(--border)] space-y-2.5 flex-shrink-0 pb-safe">
          {/* Mini Checklist Pills */}
          <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
            <span
              className={`px-2 py-0.5 rounded-full font-medium ${
                gpsFix ? 'badge-green' : 'badge-slate'
              }`}
            >
              {gpsFix ? '✓ Live GPS' : '○ Live GPS'}
            </span>
            <span
              className={`px-2 py-0.5 rounded-full font-medium ${
                detectedAddress ? 'badge-green' : 'badge-slate'
              }`}
            >
              {detectedAddress ? '✓ Address' : '○ Address'}
            </span>
            {remarkRequired && (
              <span
                className={`px-2 py-0.5 rounded-full font-medium ${
                  isRemarkValid ? 'badge-green' : 'badge-red'
                }`}
              >
                {isRemarkValid ? '✓ Outside Remark' : '• Remark Required'}
              </span>
            )}
            <span
              className={`px-2 py-0.5 rounded-full font-medium ${
                selfieBlob ? 'badge-green' : 'badge-slate'
              }`}
            >
              {selfieBlob ? '✓ Selfie' : '○ Selfie Required'}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                stopCameraStream()
                onClose()
              }}
              disabled={submitting}
              className="px-4 py-3 rounded-xl text-xs sm:text-sm font-semibold bg-[#F5F2F2] hover:bg-[#E8E1D6] text-black transition-colors"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={handleSubmitPunch}
              disabled={!canSubmit}
              className={`flex-1 py-3 px-5 rounded-xl text-xs sm:text-sm font-bold text-white flex items-center justify-center gap-2 shadow-sm transition-colors disabled:opacity-45 ${
                action === 'clock_in'
                  ? 'bg-[#721C24] hover:bg-[#58151C] border border-[#D4AF37]/50'
                  : 'bg-black hover:bg-neutral-900 border border-[#D4AF37]/60'
              }`}
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
                  <span>Uploading Selfie &amp; Verifying...</span>
                </>
              ) : (
                <>
                  <Clock className="w-4 h-4 text-[#D4AF37]" />
                  <span>
                    {action === 'clock_in'
                      ? 'Confirm & Complete Clock In'
                      : 'Confirm & Complete Clock Out'}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
