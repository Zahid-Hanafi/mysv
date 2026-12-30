import { NextResponse, type NextRequest } from 'next/server'
import { createClient as createServerSupabase } from '@/lib/supabase/server'
import { createClient as createAdminClient, type SupabaseClient } from '@supabase/supabase-js'
import {
  calculateEarlyLeaveMinutes,
  calculateHaversineMeters,
  calculateLateMinutes,
  calculateWorkedMinutes,
  encodeAttendanceMeta,
  formatEarlyOutDuration,
  formatLateDuration,
  formatWorkedHoursShort,
  parseAttendanceDetails,
  SUSPICIOUS_ACCURACY_METERS,
} from '@/lib/attendance-v2'
import type { AttendanceLog, AttendanceVerificationMeta, ClockInOutResponse } from '@/lib/types'

const EVIDENCE_BUCKET = 'attendance-evidence'
const MAX_SELFIE_BYTES = 5 * 1024 * 1024
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

async function ensureEvidenceBucket(supabaseAdmin: SupabaseClient) {
  const { data: bucket } = await supabaseAdmin.storage.getBucket(EVIDENCE_BUCKET)
  if (!bucket) {
    await supabaseAdmin.storage.createBucket(EVIDENCE_BUCKET, {
      public: false,
      fileSizeLimit: MAX_SELFIE_BYTES,
      allowedMimeTypes: ALLOWED_IMAGE_TYPES,
    })
  }
}

export async function POST(request: NextRequest) {
  try {
    // 1. Authenticate worker session
    const userSupabase = await createServerSupabase()
    const {
      data: { user },
      error: authError,
    } = await userSupabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json(
        { error: 'Server configuration error: missing Supabase service credentials' },
        { status: 500 }
      )
    }

    const supabaseAdmin = createAdminClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    // 2. Parse multipart/form-data
    const formData = await request.formData()
    const shiftId = String(formData.get('shift_id') || '').trim()
    const actionRaw = String(formData.get('action') || '').trim()
    const lat = Number(formData.get('lat'))
    const lng = Number(formData.get('lng'))
    const accuracyRaw = Number(formData.get('accuracy_m'))
    const addressInput = String(formData.get('address') || '').trim()
    const remarkInput = String(formData.get('remark') || '').trim()
    const selfieEntry = formData.get('selfie')

    if (!shiftId) {
      return NextResponse.json({ error: 'Shift ID is required' }, { status: 400 })
    }
    if (actionRaw !== 'clock_in' && actionRaw !== 'clock_out') {
      return NextResponse.json({ error: 'Invalid punch action' }, { status: 400 })
    }
    const action: 'clock_in' | 'clock_out' = actionRaw

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180 ||
      (lat === 0 && lng === 0)
    ) {
      return NextResponse.json(
        { error: 'Valid live GPS location is required before punching' },
        { status: 400 }
      )
    }

    if (!(selfieEntry instanceof Blob) || selfieEntry.size === 0) {
      return NextResponse.json(
        { error: 'Workplace selfie photo evidence is required to complete punch' },
        { status: 400 }
      )
    }

    if (selfieEntry.size > MAX_SELFIE_BYTES) {
      return NextResponse.json(
        { error: 'Selfie image exceeds 5MB limit. Please retake photo.' },
        { status: 400 }
      )
    }

    const mimeType =
      selfieEntry.type && ALLOWED_IMAGE_TYPES.includes(selfieEntry.type)
        ? selfieEntry.type
        : 'image/jpeg'

    // 3. Verify shift belongs to worker and fetch branch geofence coordinates
    const { data: shift, error: shiftError } = await supabaseAdmin
      .from('shifts')
      .select('*, branch:branches(*)')
      .eq('id', shiftId)
      .single()

    if (shiftError || !shift) {
      return NextResponse.json({ error: 'Shift not found' }, { status: 404 })
    }

    if (shift.worker_id !== user.id) {
      return NextResponse.json(
        { error: 'Forbidden: This shift is not assigned to your account' },
        { status: 403 }
      )
    }

    if (shift.status === 'cancelled') {
      return NextResponse.json(
        { error: 'Cannot punch on a cancelled shift' },
        { status: 400 }
      )
    }

    const branch = shift.branch as {
      id: string
      name: string
      latitude: number
      longitude: number
      geofence_radius_meters: number
    } | null

    if (!branch) {
      return NextResponse.json(
        { error: 'Shift branch configuration is missing' },
        { status: 400 }
      )
    }

    // 4. Compute server-side Haversine geofence distance & accuracy checks
    const rawDistanceM = calculateHaversineMeters(
      lat,
      lng,
      branch.latitude,
      branch.longitude
    )
    const distanceM = Math.round(rawDistanceM)
    const accuracyM =
      Number.isFinite(accuracyRaw) && accuracyRaw > 0 ? Math.round(accuracyRaw) : 15
    const allowedRadiusM = branch.geofence_radius_meters || 100
    const withinRadius = rawDistanceM <= allowedRadiusM
    const suspiciousGps = accuracyM > SUSPICIOUS_ACCURACY_METERS

    // Require remark when outside branch geofence radius
    if (!withinRadius && remarkInput.length < 3) {
      return NextResponse.json(
        {
          error: `You are outside ${branch.name}'s ${allowedRadiusM}m geofence (${distanceM}m away). Please enter a remark explaining your reason or location before submitting.`,
        },
        { status: 400 }
      )
    }

    // 5. Inspect existing attendance log for this shift
    const { data: existingLog } = await supabaseAdmin
      .from('attendance_logs')
      .select('*')
      .eq('shift_id', shiftId)
      .eq('worker_id', user.id)
      .maybeSingle()

    const typedExisting = existingLog as AttendanceLog | null

    if (action === 'clock_in' && typedExisting?.clock_in_time) {
      return NextResponse.json(
        { error: 'You have already clocked in for this shift.' },
        { status: 400 }
      )
    }

    if (action === 'clock_out') {
      if (!typedExisting?.clock_in_time) {
        return NextResponse.json(
          { error: 'You must clock in first before clocking out.' },
          { status: 400 }
        )
      }
      if (typedExisting.clock_out_time) {
        return NextResponse.json(
          { error: 'You have already clocked out for this shift.' },
          { status: 400 }
        )
      }
    }

    // 6. Upload selfie photo to private Supabase Storage bucket
    await ensureEvidenceBucket(supabaseAdmin)
    const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg'
    const storagePath = `${user.id}/${shiftId}/${action}_${Date.now()}.${ext}`
    const fileBuffer = Buffer.from(await selfieEntry.arrayBuffer())

    const { error: uploadError } = await supabaseAdmin.storage
      .from(EVIDENCE_BUCKET)
      .upload(storagePath, fileBuffer, {
        contentType: mimeType,
        upsert: true,
      })

    if (uploadError) {
      return NextResponse.json(
        { error: `Failed to upload selfie evidence: ${uploadError.message}` },
        { status: 500 }
      )
    }

    // 7. Compute punctuality, early punch-out, worked duration, flags, and structured metadata
    const nowIso = new Date().toISOString()
    const cleanAddress =
      addressInput || `GPS Coordinates (${lat.toFixed(6)}, ${lng.toFixed(6)})`
    const cleanRemark = remarkInput.length > 0 ? remarkInput : null

    const prevParsed = parseAttendanceDetails(typedExisting, shift)
    const baseMeta: AttendanceVerificationMeta = {
      ...prevParsed.rawMeta,
      v: 2,
    }

    let isLate = prevParsed.isLate
    let lateMinutes = prevParsed.lateMinutes
    let isEarlyOut = prevParsed.isEarlyOut
    let earlyOutMinutes = prevParsed.earlyOutMinutes
    let workedMinutes = 0
    let flaggedForReview = Boolean(typedExisting?.flagged_for_review)
    let correctionStatus = typedExisting?.correction_status ?? 'none'

    if (action === 'clock_in') {
      const lateCalc = calculateLateMinutes(shift.start_at, nowIso)
      isLate = lateCalc.isLate
      lateMinutes = lateCalc.lateMinutes

      baseMeta.in_addr = cleanAddress
      baseMeta.in_photo = storagePath
      baseMeta.in_remark = cleanRemark
      baseMeta.is_late = isLate
      baseMeta.late_min = lateMinutes
      baseMeta.in_suspicious = suspiciousGps

      flaggedForReview = !withinRadius || isLate || suspiciousGps
      correctionStatus =
        flaggedForReview || Boolean(cleanRemark) ? 'pending' : 'none'
    } else {
      const earlyCalc = calculateEarlyLeaveMinutes(shift.end_at, nowIso)
      isEarlyOut = earlyCalc.isEarlyOut
      earlyOutMinutes = earlyCalc.earlyOutMinutes
      workedMinutes = calculateWorkedMinutes(typedExisting?.clock_in_time, nowIso)

      baseMeta.out_addr = cleanAddress
      baseMeta.out_photo = storagePath
      baseMeta.out_remark = cleanRemark
      baseMeta.is_early_out = isEarlyOut
      baseMeta.early_out_min = earlyOutMinutes
      baseMeta.out_suspicious = suspiciousGps

      const outIssue = !withinRadius || suspiciousGps || isEarlyOut
      flaggedForReview = Boolean(typedExisting?.flagged_for_review) || outIssue
      if (outIssue || Boolean(cleanRemark)) {
        correctionStatus = 'pending'
      }
    }

    const flagReasons: string[] = []
    if (baseMeta.is_late) flagReasons.push('late')
    if (baseMeta.is_early_out) flagReasons.push('early_out')
    if (action === 'clock_in' ? !withinRadius : typedExisting?.clock_in_within_radius === false) {
      flagReasons.push('outside_radius_in')
    }
    if (action === 'clock_out' && !withinRadius) {
      flagReasons.push('outside_radius_out')
    }
    if (baseMeta.in_suspicious || baseMeta.out_suspicious) {
      flagReasons.push('suspicious_gps')
    }
    baseMeta.flag_reasons = flagReasons

    const encodedMeta = encodeAttendanceMeta(baseMeta)

    // 8. Persist to public.attendance_logs (attempts extended columns first, falls back seamlessly)
    if (action === 'clock_in') {
      const corePayload = {
        shift_id: shiftId,
        worker_id: user.id,
        clock_in_time: nowIso,
        clock_in_lat: lat,
        clock_in_lng: lng,
        clock_in_accuracy_m: accuracyM,
        clock_in_distance_m: distanceM,
        clock_in_within_radius: withinRadius,
        flagged_for_review: flaggedForReview,
        correction_reason: encodedMeta,
        correction_status: correctionStatus,
      }

      const extendedPayload = {
        ...corePayload,
        correction_reason: cleanRemark,
        clock_in_address: cleanAddress,
        clock_in_photo_url: storagePath,
        clock_in_remark: cleanRemark,
        is_late: isLate,
        late_minutes: lateMinutes,
      }

      if (typedExisting) {
        let { error: dbErr } = await supabaseAdmin
          .from('attendance_logs')
          .update(extendedPayload)
          .eq('id', typedExisting.id)

        if (dbErr && (dbErr.code === 'PGRST204' || dbErr.message.includes('column'))) {
          const retry = await supabaseAdmin
            .from('attendance_logs')
            .update(corePayload)
            .eq('id', typedExisting.id)
          dbErr = retry.error
        }
        if (dbErr) {
          return NextResponse.json(
            { error: `Failed to record clock-in: ${dbErr.message}` },
            { status: 500 }
          )
        }
      } else {
        let { error: dbErr } = await supabaseAdmin
          .from('attendance_logs')
          .insert(extendedPayload)

        if (dbErr && (dbErr.code === 'PGRST204' || dbErr.message.includes('column'))) {
          const retry = await supabaseAdmin
            .from('attendance_logs')
            .insert(corePayload)
          dbErr = retry.error
        }
        if (dbErr) {
          return NextResponse.json(
            { error: `Failed to record clock-in: ${dbErr.message}` },
            { status: 500 }
          )
        }
      }
    } else {
      const coreOutPayload = {
        clock_out_time: nowIso,
        clock_out_lat: lat,
        clock_out_lng: lng,
        clock_out_accuracy_m: accuracyM,
        clock_out_distance_m: distanceM,
        clock_out_within_radius: withinRadius,
        flagged_for_review: flaggedForReview,
        correction_reason: encodedMeta,
        correction_status: correctionStatus,
      }

      const combinedCleanRemark =
        [prevParsed.clockInRemark, cleanRemark].filter(Boolean).join(' | ') || null

      const extendedOutPayload = {
        ...coreOutPayload,
        correction_reason: combinedCleanRemark,
        clock_out_address: cleanAddress,
        clock_out_photo_url: storagePath,
        clock_out_remark: cleanRemark,
        is_early_out: isEarlyOut,
        early_out_minutes: earlyOutMinutes,
      }

      let { error: dbErr } = await supabaseAdmin
        .from('attendance_logs')
        .update(extendedOutPayload)
        .eq('id', typedExisting!.id)

      if (dbErr && (dbErr.code === 'PGRST204' || dbErr.message.includes('column'))) {
        const retry = await supabaseAdmin
          .from('attendance_logs')
          .update(coreOutPayload)
          .eq('id', typedExisting!.id)
        dbErr = retry.error
      }

      if (dbErr) {
        return NextResponse.json(
          { error: `Failed to record clock-out: ${dbErr.message}` },
          { status: 500 }
        )
      }

      // Mark shift completed
      await supabaseAdmin
        .from('shifts')
        .update({ status: 'completed' })
        .eq('id', shiftId)
    }

    // 9. Build clear feedback message
    const noticeParts: string[] = []
    if (action === 'clock_in') {
      if (isLate) {
        noticeParts.push(`Flagged Late (${formatLateDuration(lateMinutes)})`)
      }
      if (!withinRadius) {
        noticeParts.push(`Outside Branch Radius (${distanceM}m vs ${allowedRadiusM}m)`)
      }
      if (suspiciousGps) {
        noticeParts.push(`Low GPS Accuracy (±${accuracyM}m)`)
      }
    } else {
      if (isEarlyOut) {
        noticeParts.push(`Flagged Early Punch-Out (${formatEarlyOutDuration(earlyOutMinutes)})`)
      }
      if (!withinRadius) {
        noticeParts.push(`Outside Branch Radius (${distanceM}m vs ${allowedRadiusM}m)`)
      }
      if (suspiciousGps) {
        noticeParts.push(`Low GPS Accuracy (±${accuracyM}m)`)
      }
    }

    const message =
      noticeParts.length > 0
        ? `${
            action === 'clock_in' ? 'Clock-in' : 'Clock-out'
          } recorded with selfie & location, flagged for supervisor review: ${noticeParts.join(' · ')}.`
        : action === 'clock_in'
          ? `Clocked in on time! Verified within ${distanceM}m of ${branch.name} with selfie evidence.`
          : `Clocked out successfully (${formatWorkedHoursShort(workedMinutes)} worked) within ${distanceM}m of ${branch.name}. Great work today!`

    const responsePayload: ClockInOutResponse = {
      success: true,
      action,
      within_radius: withinRadius,
      flagged: flaggedForReview,
      is_late: isLate,
      late_minutes: lateMinutes,
      is_early_out: isEarlyOut,
      early_out_minutes: earlyOutMinutes,
      worked_minutes: workedMinutes,
      suspicious_gps: suspiciousGps,
      distance_m: distanceM,
      allowed_radius_m: allowedRadiusM,
      timestamp: nowIso,
      address: cleanAddress,
      message,
    }

    return NextResponse.json(responsePayload, { status: 200 })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal server error'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
