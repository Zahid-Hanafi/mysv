// ============================================================================
// scripts/seed_full_year_2026.mjs
// Comprehensive Jan - Dec 2026 Operational Data Seeder for MySV
// Seeds: Shifts, Attendance Logs (with V2 addresses/remarks/late/early-out),
//        Tasks (completed, in_progress, pending, cancelled),
//        Leave Requests (approved, rejected, pending),
//        Payslips (valid downloadable PDFs in storage + DB rows),
//        Announcements (Jan - Dec 2026).
// Idempotent & non-destructive: preserves existing shifts, attendance, & files.
// ============================================================================

import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))

function loadEnv() {
  const envPath = resolve(__dirname, '..', '.env.local')
  const content = readFileSync(envPath, 'utf-8')
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eqIndex = trimmed.indexOf('=')
    if (eqIndex === -1) continue
    const key = trimmed.slice(0, eqIndex).trim()
    const value = trimmed.slice(eqIndex + 1).trim()
    if (!process.env[key]) process.env[key] = value
  }
}

loadEnv()

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error('Missing Supabase credentials in .env.local')
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const ATTENDANCE_META_PREFIX = '__MYSV_ATT_V2__:'

function encodeMeta(meta) {
  return `${ATTENDANCE_META_PREFIX}${JSON.stringify({ v: 2, ...meta })}`
}

// Deterministic pseudo-random generator so seeding is clean & reproducible
let seedState = 20261224
function nextRand() {
  seedState = (seedState * 1664525 + 1013904223) % 4294967296
  return seedState / 4294967296
}

function pad2(n) {
  return String(n).padStart(2, '0')
}

// Generate a valid minimal single-page PDF (%PDF-1.4) with readable payroll statement lines
function buildPayslipPdfBuffer({ workerName, workerEmail, branchName, payPeriod, basicPay, overtimePay, allowancePay, epfDeduction, socsoDeduction, netPay }) {
  const escPdf = (s) => String(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
  const lines = [
    'BT',
    '/F1 16 Tf',
    '50 770 Td',
    '(MySV WORKFORCE OPERATIONS - OFFICIAL PAYSLIP) Tj',
    '/F1 10 Tf',
    '0 -24 Td',
    `(Pay Period: ${escPdf(payPeriod)}   |   Currency: MYR) Tj`,
    '0 -20 Td',
    '(--------------------------------------------------------------------------------) Tj',
    '0 -20 Td',
    `(Employee Name : ${escPdf(workerName)}) Tj`,
    '0 -16 Td',
    `(Employee Email: ${escPdf(workerEmail)}) Tj`,
    '0 -16 Td',
    `(Assigned Branch: ${escPdf(branchName)}) Tj`,
    '0 -22 Td',
    '(--------------------------------------------------------------------------------) Tj',
    '0 -20 Td',
    '(EARNINGS) Tj',
    '0 -16 Td',
    `(  Basic Monthly Salary            : RM ${basicPay.toFixed(2)}) Tj`,
    '0 -16 Td',
    `(  Overtime & Shift Allowance      : RM ${overtimePay.toFixed(2)}) Tj`,
    '0 -16 Td',
    `(  Attendance & Punctuality Bonus  : RM ${allowancePay.toFixed(2)}) Tj`,
    '0 -22 Td',
    '(STATUTORY DEDUCTIONS) Tj',
    '0 -16 Td',
    `(  KWSP / EPF Employee (11%)       : -RM ${epfDeduction.toFixed(2)}) Tj`,
    '0 -16 Td',
    `(  PERKESO / SOCSO & EIS           : -RM ${socsoDeduction.toFixed(2)}) Tj`,
    '0 -22 Td',
    '(--------------------------------------------------------------------------------) Tj',
    '/F1 13 Tf',
    '0 -22 Td',
    `(NET PAY CREDITED                  : RM ${netPay.toFixed(2)}) Tj`,
    '/F1 9 Tf',
    '0 -34 Td',
    '(Computer-generated statement by MySV Operations Portal. No signature required.) Tj',
    'ET',
  ]
  const streamContent = lines.join('\n')

  const objects = []
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')
  objects.push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n')
  objects.push(
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n'
  )
  objects.push('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n')
  objects.push(
    `5 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}\nendstream\nendobj\n`
  )

  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'))
    pdf += obj
  }
  const xrefStart = Buffer.byteLength(pdf, 'utf8')
  pdf += `xref\n0 ${objects.length + 1}\n`
  pdf += '0000000000 65535 f \n'
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
  return Buffer.from(pdf, 'utf8')
}

const BRANCH_ADDRESSES = {
  'Shah Alam Main Outlet':
    'Lot G-12, Persiaran Perbandaran, Seksyen 14, 40000 Shah Alam, Selangor, Malaysia',
  'Subang Jaya Express Hub':
    'No. 48, Jalan SS 15/4D, SS 15, 47500 Subang Jaya, Selangor, Malaysia',
  'Petaling Jaya Retail Centre':
    'Unit 10-A, Jalan Sultan, Seksyen 52, 46200 Petaling Jaya, Selangor, Malaysia',
}

const EXTERNAL_DUTY_LOCATIONS = [
  {
    address: 'Glenmarie Central Cold Storage Warehouse, Jalan Juruaudit U1/37, 40150 Shah Alam, Selangor',
    distanceM: 1850,
    dLat: 0.0155,
    dLng: 0.0062,
    remark: 'Assigned to Glenmarie Central Warehouse for quarterly stock receiving & cold-chain verification.',
  },
  {
    address: 'Sunway Pyramid Pop-Up Booth, Bandar Sunway, 47500 Subang Jaya, Selangor',
    distanceM: 2140,
    dLat: -0.014,
    dLng: 0.012,
    remark: 'Covering promotional booth setup & POS inventory handover at Sunway pop-up event.',
  },
  {
    address: 'Damansara Uptown Supplier Hub, Jalan SS 21/37, 47400 Petaling Jaya, Selangor',
    distanceM: 1420,
    dLat: 0.011,
    dLng: -0.007,
    remark: 'Urgent inter-outlet packaging & espresso bean pickup approved by Dato Hanafi.',
  },
]

const LATE_REMARKS = [
  'Heavy morning downpour and lane closure along Federal Highway near Subang exit.',
  'LRT Kelana Jaya line technical signalling delay of 15 minutes during morning commute.',
  'Stopped briefly at pharmacy due to mild migraine before reporting to station.',
  'Unexpected roadblock and traffic congestion near Seksyen 14 roundabout.',
]

const EARLY_OUT_REMARKS = [
  'Approved early release by supervisor for scheduled clinic follow-up appointment.',
  'Left 20 minutes early after completing handover due to family urgent pickup.',
  'Early clock-out after double-checking closing inventory; quieter rainy evening.',
]

async function main() {
  console.log('🚀 Starting Full-Year 2026 Operational Data Seeding...')

  // 1. Load SV, Branches, and Workers
  const { data: svs } = await supabase.from('users').select('*').eq('role', 'sv')
  if (!svs?.length) throw new Error('No supervisor found')
  const sv = svs[0]

  const { data: branches } = await supabase.from('branches').select('*').eq('sv_id', sv.id)
  if (!branches?.length) throw new Error('No branches found')
  const branchById = new Map(branches.map((b) => [b.id, b]))

  const { data: workers } = await supabase
    .from('users')
    .select('*')
    .eq('sv_id', sv.id)
    .eq('role', 'worker')
    .order('name')

  if (!workers?.length) throw new Error('No workers found')
  console.log(`✅ Loaded SV: ${sv.name}, Branches: ${branches.length}, Workers: ${workers.length}`)

  // =========================================================================
  // A. ANNOUNCEMENTS (Jan - Dec 2026)
  // =========================================================================
  const { data: existingAnnouncements } = await supabase
    .from('announcements')
    .select('title')
    .eq('sv_id', sv.id)
  const existingTitles = new Set((existingAnnouncements || []).map((a) => a.title))

  const yearAnnouncements = [
    {
      title: 'January 2026 Kickoff: Annual Punctuality & Outlet SOP Refresh',
      content: 'Welcome to 2026! All outlet staff are reminded to complete opening hygiene logs within 15 minutes of shift start and maintain strict FIFO stock rotation.',
      pinned: false,
      created_at: '2026-01-03T01:30:00+00:00',
    },
    {
      title: 'Chinese New Year 2026 Festive Roster & Double Holiday Pay',
      content: 'Festive shifts for Chinese New Year week have been finalized. Staff working on gazetted public holidays will receive statutory holiday pay rates.',
      pinned: false,
      created_at: '2026-02-05T02:00:00+00:00',
    },
    {
      title: 'Ramadan 2026 Adjusted Shift Timings & Break Arrangements',
      content: 'During Ramadan, evening shift break rotations have been adjusted across Shah Alam, Subang Jaya, and Petaling Jaya outlets to ensure smooth Iftar breaks.',
      pinned: false,
      created_at: '2026-03-01T02:15:00+00:00',
    },
    {
      title: 'Hari Raya Aidilfitri Outlet Coverage & Stock Buffer Notice',
      content: 'Please complete pre-Raya dry goods and packaging stock takes before Friday. Thank you to everyone covering festive shifts across all hubs!',
      pinned: false,
      created_at: '2026-03-22T03:00:00+00:00',
    },
    {
      title: 'Mid-Year Cold-Chain Chiller Calibration & Safety Audit',
      content: 'Maintenance technicians will service all walk-in chillers and espresso boilers across branches in June. Report any temperature fluctuations immediately.',
      pinned: false,
      created_at: '2026-06-08T01:45:00+00:00',
    },
    {
      title: 'Merdeka & Malaysia Day 2026 Promotional Campaign Readiness',
      content: 'Expect 25% higher footfall during the Merdeka and Malaysia Day promotions. Ensure grab-and-go counters and takeaway packaging are topped up before 10:00 AM.',
      pinned: false,
      created_at: '2026-08-25T02:30:00+00:00',
    },
    {
      title: 'December 2026 Live GPS & Workplace Selfie Attendance Upgrade',
      content: 'We have upgraded attendance verification! Punching in and out now verifies real-time 5-second GPS location, auto-address, and workplace station selfie photo.',
      pinned: true,
      created_at: '2026-12-20T01:00:00+00:00',
    },
  ].filter((a) => !existingTitles.has(a.title))

  if (yearAnnouncements.length > 0) {
    const { error: annErr } = await supabase
      .from('announcements')
      .insert(yearAnnouncements.map((a) => ({ ...a, sv_id: sv.id })))
    if (annErr) console.error('Announcement seed warning:', annErr.message)
    else console.log(`📢 Seeded ${yearAnnouncements.length} new 2026 announcements`)
  }

  // =========================================================================
  // B. LEAVE REQUESTS (Jan - Dec 2026: Approved, Rejected, Pending)
  // =========================================================================
  const { data: existingLeaves } = await supabase
    .from('leave_requests')
    .select('*')
    .eq('sv_id', sv.id)

  const existingLeaveKeys = new Set(
    (existingLeaves || []).map((l) => `${l.worker_id}:${l.start_date}`)
  )

  const plannedLeaves = [
    // Jan
    { wIdx: 0, start: '2026-01-19', end: '2026-01-20', status: 'approved', reason: 'Annual Leave — Attending cousin wedding ceremony in Ipoh, Perak.' },
    { wIdx: 6, start: '2026-01-27', end: '2026-01-27', status: 'approved', reason: 'Personal annual leave for JPJ & bank documentation renewal.' },
    // Feb
    { wIdx: 4, start: '2026-02-16', end: '2026-02-18', status: 'approved', reason: 'Chinese New Year family reunion dinner & hometown travel to Penang.' },
    { wIdx: 1, start: '2026-02-17', end: '2026-02-18', status: 'rejected', reason: 'Short-notice holiday leave request (declined due to festive outlet minimum staffing quota).' },
    // Mar
    { wIdx: 2, start: '2026-03-11', end: '2026-03-11', status: 'approved', reason: 'Medical Leave — High fever & flu (Klinik Mediviron Subang Jaya MC attached).' },
    { wIdx: 6, start: '2026-03-23', end: '2026-03-24', status: 'approved', reason: 'Hari Raya Aidilfitri balik kampung annual leave approved in advance.' },
    // Apr
    { wIdx: 3, start: '2026-04-14', end: '2026-04-15', status: 'approved', reason: 'Annual Leave — Family trip to Melaka.' },
    { wIdx: 7, start: '2026-04-22', end: '2026-04-22', status: 'rejected', reason: 'Unplanned personal leave on monthly stock audit day; rescheduled to next week.' },
    // May
    { wIdx: 5, start: '2026-05-06', end: '2026-05-07', status: 'approved', reason: 'Annual Leave — Family religious ceremony in Klang.' },
    { wIdx: 0, start: '2026-05-20', end: '2026-05-20', status: 'approved', reason: 'Medical Leave — Dental wisdom tooth extraction recovery (MC verified).' },
    // Jun
    { wIdx: 1, start: '2026-06-10', end: '2026-06-12', status: 'approved', reason: 'Annual Leave — Mid-year school holiday family gathering in Johor Bahru.' },
    { wIdx: 6, start: '2026-06-24', end: '2026-06-24', status: 'rejected', reason: 'Requested on regional hygiene audit day at Shah Alam Main Outlet.' },
    // Jul
    { wIdx: 2, start: '2026-07-08', end: '2026-07-09', status: 'approved', reason: 'Annual Leave — Personal rest & parents medical checkup accompaniment.' },
    { wIdx: 7, start: '2026-07-21', end: '2026-07-22', status: 'approved', reason: 'Annual Leave — Hometown visit to Kuantan.' },
    // Aug
    { wIdx: 4, start: '2026-08-12', end: '2026-08-12', status: 'approved', reason: 'Medical Leave — Food poisoning (Klinik Kesihatan Petaling Jaya MC submitted).' },
    { wIdx: 3, start: '2026-08-31', end: '2026-08-31', status: 'rejected', reason: 'Merdeka promo peak day — all retail outlets on full roster.' },
    // Sep
    { wIdx: 6, start: '2026-09-14', end: '2026-09-15', status: 'approved', reason: 'Annual Leave — Malaysia Day long weekend family break.' },
    { wIdx: 5, start: '2026-09-24', end: '2026-09-25', status: 'approved', reason: 'Personal handover leave prior to study break.' },
    // Nov
    { wIdx: 2, start: '2026-11-12', end: '2026-11-13', status: 'approved', reason: 'Annual Leave — Family convocation ceremony at UiTM Shah Alam.' },
    { wIdx: 7, start: '2026-11-25', end: '2026-11-25', status: 'rejected', reason: 'Peak Black Friday stock replenishment day at PJ Retail Centre.' },
    // Dec
    { wIdx: 1, start: '2026-12-09', end: '2026-12-10', status: 'approved', reason: 'Annual Leave — Year-end clear annual leave quota.' },
    { wIdx: 4, start: '2026-12-29', end: '2026-12-30', status: 'pending', reason: 'Year-end family trip before New Year 2027 (handover arranged with Kamal).' },
  ]

  const leavesToInsert = []
  for (const item of plannedLeaves) {
    const w = workers[item.wIdx % workers.length]
    const key = `${w.id}:${item.start}`
    if (existingLeaveKeys.has(key)) continue
    existingLeaveKeys.add(key)

    const createdDate = new Date(`${item.start}T02:00:00+08:00`)
    createdDate.setDate(createdDate.getDate() - 5)
    const reviewedDate = new Date(createdDate.getTime() + 86400000)

    leavesToInsert.push({
      worker_id: w.id,
      sv_id: sv.id,
      start_date: item.start,
      end_date: item.end,
      reason: item.reason,
      status: item.status,
      created_at: createdDate.toISOString(),
      reviewed_at: item.status === 'pending' ? null : reviewedDate.toISOString(),
    })
  }

  if (leavesToInsert.length > 0) {
    const { error: lvErr } = await supabase.from('leave_requests').insert(leavesToInsert)
    if (lvErr) console.error('Leave seed warning:', lvErr.message)
    else console.log(`🌴 Seeded ${leavesToInsert.length} leave requests across Jan–Dec 2026`)
  }

  // Build approved leave date lookup so we never schedule shifts on approved leave dates
  const { data: allLeavesNow } = await supabase
    .from('leave_requests')
    .select('worker_id, start_date, end_date, status')
    .eq('sv_id', sv.id)
    .eq('status', 'approved')

  const approvedLeaveDaySet = new Set()
  for (const lv of allLeavesNow || []) {
    let cur = new Date(`${lv.start_date}T00:00:00+08:00`)
    const end = new Date(`${lv.end_date}T00:00:00+08:00`)
    while (cur <= end) {
      const dStr = cur.toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' })
      approvedLeaveDaySet.add(`${lv.worker_id}:${dStr}`)
      cur = new Date(cur.getTime() + 86400000)
    }
  }

  // =========================================================================
  // C. SHIFTS & ATTENDANCE LOGS (Jan - Dec 2026)
  // =========================================================================
  const { data: existingShifts } = await supabase
    .from('shifts')
    .select('id, worker_id, start_at')
    .eq('sv_id', sv.id)

  const existingWorkerDaySet = new Set()
  for (const s of existingShifts || []) {
    const dStr = new Date(s.start_at).toLocaleDateString('en-CA', {
      timeZone: 'Asia/Kuala_Lumpur',
    })
    existingWorkerDaySet.add(`${s.worker_id}:${dStr}`)
  }

  const shiftTemplates = [
    { startH: 9, startM: 0, endH: 17, endM: 0 },   // 8h 00m (9:00 AM - 5:00 PM)
    { startH: 8, startM: 30, endH: 17, endM: 0 },  // 8h 30m (8:30 AM - 5:00 PM)
    { startH: 10, startM: 0, endH: 18, endM: 30 }, // 8h 30m (10:00 AM - 6:30 PM)
    { startH: 12, startM: 0, endH: 20, endM: 0 },  // 8h 00m (12:00 PM - 8:00 PM)
  ]

  const TODAY_STR = '2026-12-24'
  const newShiftsPayload = []
  const shiftPlanMeta = [] // parallel array tracking intended attendance generation

  for (let wIdx = 0; wIdx < workers.length; wIdx++) {
    const worker = workers[wIdx]
    const homeBranch = branchById.get(worker.branch_id) || branches[0]
    // Inactive worker (Priya) worked Jan-Sep 2026 before becoming inactive in Oct 2026
    const maxMonth = worker.is_active ? 12 : 9

    for (let month = 1; month <= maxMonth; month++) {
      const daysInMonth = new Date(2026, month, 0).getDate()

      for (let day = 1; day <= daysInMonth; day++) {
        const dateStr = `2026-${pad2(month)}-${pad2(day)}`
        const dayOfWeek = new Date(`${dateStr}T00:00:00+08:00`).getDay() // 0 = Sun

        // Skip Sundays
        if (dayOfWeek === 0) continue

        // Stagger workdays per worker (~10-12 shifts/month so full year stays fast, realistic, and clean: ~950 shifts total)
        const patternMatch = (day + wIdx) % 2 === 0 || (dateStr === TODAY_STR && wIdx < 4)
        if (!patternMatch) continue

        const key = `${worker.id}:${dateStr}`
        if (existingWorkerDaySet.has(key) || approvedLeaveDaySet.has(key)) continue
        existingWorkerDaySet.add(key)

        const tpl = shiftTemplates[(month + day + wIdx) % shiftTemplates.length]
        // 90% home branch, 10% cross-outlet support
        const assignedBranch =
          nextRand() < 0.9 ? homeBranch : branches[(wIdx + month) % branches.length]

        const startIso = `${dateStr}T${pad2(tpl.startH)}:${pad2(tpl.startM)}:00+08:00`
        const endIso = `${dateStr}T${pad2(tpl.endH)}:${pad2(tpl.endM)}:00+08:00`

        const isPast = dateStr < TODAY_STR
        const isToday = dateStr === TODAY_STR

        newShiftsPayload.push({
          worker_id: worker.id,
          sv_id: sv.id,
          branch_id: assignedBranch.id,
          start_at: startIso,
          end_at: endIso,
          status: isPast ? 'completed' : 'scheduled',
        })

        shiftPlanMeta.push({
          worker,
          branch: assignedBranch,
          dateStr,
          startIso,
          endIso,
          isPast,
          isToday,
          month,
        })
      }
    }
  }

  console.log(`📅 Inserting ${newShiftsPayload.length} scheduled & historical shifts across Jan–Dec 2026...`)

  // Batch insert shifts in chunks of 200 and collect inserted IDs
  const insertedShifts = []
  const CHUNK_SIZE = 200
  for (let i = 0; i < newShiftsPayload.length; i += CHUNK_SIZE) {
    const chunk = newShiftsPayload.slice(i, i + CHUNK_SIZE)
    const { data: insData, error: insErr } = await supabase
      .from('shifts')
      .insert(chunk)
      .select('id, worker_id, branch_id, start_at, end_at, status')
    if (insErr) {
      console.error('Error inserting shift chunk:', insErr.message)
      break
    }
    insertedShifts.push(...(insData || []))
  }

  console.log(`✅ Inserted ${insertedShifts.length} shifts. Generating matching attendance logs...`)

  // Build attendance logs for all past shifts
  const attendancePayload = []
  for (let i = 0; i < insertedShifts.length; i++) {
    const shiftRow = insertedShifts[i]
    const plan = shiftPlanMeta[i]
    if (!plan || !plan.isPast) continue

    const startMs = new Date(shiftRow.start_at).getTime()
    const endMs = new Date(shiftRow.end_at).getTime()
    const branch = plan.branch
    const homeAddr =
      BRANCH_ADDRESSES[branch.name] ||
      `${branch.name}, Selangor, Malaysia`

    const roll = nextRand()

    let inOffsetMin = -Math.floor(nextRand() * 7) // 0 to 6 mins early (on time)
    let outOffsetMin = Math.floor(nextRand() * 22) // 0 to 21 mins after end (full shift + occasional extra mins)
    let inWithin = true
    let outWithin = true
    let inDist = 6 + Math.floor(nextRand() * 12)
    let outDist = 5 + Math.floor(nextRand() * 13)
    let inLat = branch.latitude + 0.00006
    let inLng = branch.longitude + 0.00005
    let outLat = branch.latitude - 0.00005
    let outLng = branch.longitude + 0.00004
    let inAddr = homeAddr
    let outAddr = homeAddr
    let inRemark = null
    let outRemark = null
    let isLate = false
    let lateMin = 0
    let isEarlyOut = false
    let earlyOutMin = 0

    if (roll < 0.065) {
      // Late Punch-In scenario (5 to 28 minutes late)
      lateMin = 5 + Math.floor(nextRand() * 24)
      inOffsetMin = lateMin
      isLate = true
      inRemark = LATE_REMARKS[i % LATE_REMARKS.length]
    } else if (roll < 0.115) {
      // Early Punch-Out scenario (8 to 35 minutes early)
      earlyOutMin = 8 + Math.floor(nextRand() * 28)
      outOffsetMin = -earlyOutMin
      isEarlyOut = true
      outRemark = EARLY_OUT_REMARKS[i % EARLY_OUT_REMARKS.length]
    } else if (roll < 0.15) {
      // Outside Branch Geofence deployment scenario
      const ext = EXTERNAL_DUTY_LOCATIONS[i % EXTERNAL_DUTY_LOCATIONS.length]
      inWithin = false
      outWithin = false
      inDist = ext.distanceM
      outDist = ext.distanceM + 12
      inLat = branch.latitude + ext.dLat
      inLng = branch.longitude + ext.dLng
      outLat = inLat
      outLng = inLng
      inAddr = ext.address
      outAddr = ext.address
      inRemark = ext.remark
    }

    const clockInIso = new Date(startMs + inOffsetMin * 60000).toISOString()
    const clockOutIso = new Date(endMs + outOffsetMin * 60000).toISOString()

    const hasViolation = isLate || isEarlyOut || !inWithin || !outWithin
    let flaggedForReview = false
    let correctionStatus = 'none'
    let svNote = null
    let reviewedAt = null

    if (hasViolation) {
      // Keep recent December flags pending for live demo review; historical Jan-Nov mostly reviewed
      if (plan.month === 12 && plan.dateStr >= '2026-12-12') {
        flaggedForReview = true
        correctionStatus = 'pending'
      } else if (!inWithin || nextRand() < 0.72) {
        flaggedForReview = false
        correctionStatus = 'approved'
        svNote = !inWithin
          ? 'Verified external hub deployment & stock transfer assignment.'
          : 'Reviewed & excused with verbal reminder.'
        reviewedAt = new Date(endMs + 3600 * 1000 * 4).toISOString()
      } else {
        flaggedForReview = true
        correctionStatus = 'rejected'
        svNote = 'Unexcused punctuality variance logged on monthly attendance record.'
        reviewedAt = new Date(endMs + 3600 * 1000 * 5).toISOString()
      }
    }

    const flagReasons = []
    if (isLate) flagReasons.push('late')
    if (isEarlyOut) flagReasons.push('early_out')
    if (!inWithin) flagReasons.push('outside_radius_in')
    if (!outWithin) flagReasons.push('outside_radius_out')

    const encoded = encodeMeta({
      in_addr: inAddr,
      out_addr: outAddr,
      in_remark: inRemark,
      out_remark: outRemark,
      is_late: isLate,
      late_min: lateMin,
      is_early_out: isEarlyOut,
      early_out_min: earlyOutMin,
      flag_reasons: flagReasons,
      sv_note: svNote,
      reviewed_at: reviewedAt,
      reviewed_by: reviewedAt ? sv.id : null,
    })

    attendancePayload.push({
      shift_id: shiftRow.id,
      worker_id: shiftRow.worker_id,
      clock_in_time: clockInIso,
      clock_in_lat: inLat,
      clock_in_lng: inLng,
      clock_in_accuracy_m: 12,
      clock_in_distance_m: inDist,
      clock_in_within_radius: inWithin,
      clock_out_time: clockOutIso,
      clock_out_lat: outLat,
      clock_out_lng: outLng,
      clock_out_accuracy_m: 14,
      clock_out_distance_m: outDist,
      clock_out_within_radius: outWithin,
      flagged_for_review: flaggedForReview,
      correction_reason: encoded,
      correction_status: correctionStatus,
      created_at: clockInIso,
    })
  }

  for (let i = 0; i < attendancePayload.length; i += CHUNK_SIZE) {
    const chunk = attendancePayload.slice(i, i + CHUNK_SIZE)
    const { error: attErr } = await supabase.from('attendance_logs').insert(chunk)
    if (attErr) {
      console.error('Error inserting attendance chunk:', attErr.message)
      break
    }
  }
  console.log(`🕒 Seeded ${attendancePayload.length} verified attendance logs (Jan–Dec 2026)`)

  // =========================================================================
  // D. TASKS (Jan - Dec 2026: completed, in_progress, pending, cancelled)
  // =========================================================================
  const { data: existingTasks } = await supabase.from('tasks').select('title').eq('sv_id', sv.id)
  const existingTaskTitles = new Set((existingTasks || []).map((t) => t.title))

  const taskBlueprints = [
    { m: 1, cat: 'stock_take', pri: 'high', st: 'completed', title: 'Jan 2026 Opening Year Packaging & Cup Stock Audit', desc: 'Count all hot/iced cup sleeves, lids, and takeaway carriers in backroom.', note: 'All 42 cartons tallied accurately with zero discrepancy.' },
    { m: 1, cat: 'cleaning', pri: 'medium', st: 'completed', title: 'Jan 2026 Walk-In Chiller Condenser & Seal Sanitization', desc: 'Sanitize rubber door gaskets and vacuum chiller condenser grille.', note: 'Completed deep clean; chiller holding steady at 3.2°C.' },
    { m: 2, cat: 'restock', pri: 'urgent', st: 'completed', title: 'CNY Festive Gift Box & Merchandise Front Display Setup', desc: 'Arrange festive hamper tiers at main entrance and tag promo pricing.', note: 'Display completed before 9:30 AM opening rush.' },
    { m: 2, cat: 'transfer_out', pri: 'high', st: 'completed', title: 'Transfer Out 15x Oat Milk Cases to Subang Jaya Express Hub', desc: 'Dispatch oat milk buffer stock via morning van run DO-2026-021.', note: 'Handed over to driver; received & signed by Subang lead.' },
    { m: 3, cat: 'inspection', pri: 'high', st: 'completed', title: 'March Fire Extinguisher Pressure & Emergency Exit Check', desc: 'Verify BOMBA expiry tags on all ABC extinguishers and clear rear exit.', note: 'All 4 extinguishers in green zone; exit corridor clear.' },
    { m: 3, cat: 'stock_take', pri: 'medium', st: 'completed', title: 'Ramadan Evening Prep Dry Ingredients & Dates Inventory', desc: 'Audit seasonal syrup and dates cartons for Iftar promotion.', note: 'Counted 18 boxes; placed reorder for 6 additional cartons.' },
    { m: 4, cat: 'maintenance', pri: 'urgent', st: 'completed', title: 'Espresso Grouphead Gasket & Shower Screen Replacement', desc: 'Replace worn rubber gaskets on Group 1 & Group 2 and backflush.', note: 'Replaced both silicone gaskets; zero portafilter leak at 9 bar.' },
    { m: 4, cat: 'cleaning', pri: 'low', st: 'completed', title: 'Post-Raya Backroom Shelving & Floor Degreasing', desc: 'Mop and degrease dry store racks and reorganize delivery crates.', note: 'Completed with evening shift partner.' },
    { m: 5, cat: 'stock_take', pri: 'high', st: 'completed', title: 'May Mid-Q2 Frozen Pastry & Bakery Par-Level Count', desc: 'Verify freezer pastry trays against POS theoretical balance.', note: 'Variance < 0.5%; stock sheet uploaded.' },
    { m: 5, cat: 'transfer_out', pri: 'medium', st: 'completed', title: 'Transfer Out 8x Espresso Bean Bags (1kg) to PJ Retail Centre', desc: 'Pack house-blend roasted beans for Petaling Jaya weekend buffer.', note: 'Dispatched via courier rider at 11:15 AM.' },
    { m: 6, cat: 'inspection', pri: 'urgent', st: 'completed', title: 'Mid-Year Halal & Food Handler Typhoid Certificate Audit', desc: 'Check all outlet staff food handler badges and display copies in folder.', note: '100% staff certificates valid and filed in compliance binder.' },
    { m: 6, cat: 'maintenance', pri: 'medium', st: 'completed', title: 'Ice Maker Water Filter Cartridge Replacement (Q2)', desc: 'Swap 3M sediment & carbon cartridge on Hoshizaki ice machine.', note: 'New cartridge installed & flushed for 15 minutes.' },
    { m: 7, cat: 'restock', pri: 'medium', st: 'completed', title: 'July Point-of-Sale Thermal Receipt Roll & Ribbon Restock', desc: 'Top up cashier drawers with 80mm thermal rolls and spare ink.', note: 'Restocked 24 rolls across Counter 1 & Counter 2.' },
    { m: 7, cat: 'cleaning', pri: 'high', st: 'completed', title: 'Grease Trap & Sink Strainer Monthly Bioremediation Clean', desc: 'Skim grease trap chamber and dose enzyme treatment before closing.', note: 'Cleaned and logged on municipal hygiene card.' },
    { m: 8, cat: 'general', pri: 'high', st: 'completed', title: 'Merdeka Promo Standee & Hanging Bunting Installation', desc: 'Install 69th Merdeka promotional standees and cashier tent cards.', note: 'All promotional materials placed per HQ visual guide.' },
    { m: 8, cat: 'stock_take', pri: 'high', st: 'completed', title: 'August Month-End Beverage Syrup & Powder Reconciliation', desc: 'Count opened and sealed bottles of vanilla, hazelnut, and matcha.', note: 'Completed full count at 5:10 PM.' },
    { m: 9, cat: 'transfer_out', pri: 'medium', st: 'completed', title: 'Transfer Out Spare POS Barcode Scanner to Shah Alam Main Outlet', desc: 'Send backup Zebra 2D scanner in padded box for Counter 3.', note: 'Delivered and tested on Counter 3 terminal.' },
    { m: 9, cat: 'inspection', pri: 'medium', st: 'completed', title: 'September First-Aid Kit & Burn Gel Replenishment Check', desc: 'Inspect first-aid box and replace depleted plasters and burn gel.', note: 'Restocked sterile gauze, plasters, and 2 burn gel sachets.' },
    { m: 10, cat: 'cleaning', pri: 'medium', st: 'completed', title: 'October Display Cake Chiller Glass & LED Strip Wipe-Down', desc: 'Clean anti-fog front glass and crumb trays on pastry showcase.', note: 'Showcase spotless and temperature verified at 4.0°C.' },
    { m: 11, cat: 'stock_take', pri: 'urgent', st: 'completed', title: 'November Pre-Year-End Full Store Asset & Equipment Tagging', desc: 'Verify asset serial stickers on grinders, blenders, chillers, and iPads.', note: 'All 19 outlet fixed assets verified and photographed.' },
    { m: 11, cat: 'restock', pri: 'medium', st: 'cancelled', title: 'Limited-Edition Pumpkin Spice Syrup Restock (Discontinued)', desc: 'Replenish seasonal rack if supplier shipment arrives.', note: 'Cancelled — HQ concluded seasonal promotion early.' },
    { m: 12, cat: 'stock_take', pri: 'urgent', st: 'completed', title: 'Mid-December Festive Packaging & Gift Card Count', desc: 'Audit holiday paper bags and gift card sleeves ahead of Christmas week.', note: 'Counted 320 sleeves; sufficient through Dec 31.' },
    { m: 12, cat: 'inspection', pri: 'high', st: 'in_progress', title: 'Year-End Closing Cold-Room & Dry-Store Compliance Check', desc: 'Inspect expiry dates on all dairy UHT cartons and sauces before FY2026 close.', note: null },
    { m: 12, cat: 'transfer_out', pri: 'high', st: 'pending', title: 'Year-End Inter-Branch Packaging Balancing Transfer', desc: 'Prepare 10 cartons of 16oz cold cups for New Year Eve peak traffic.', note: null },
    { m: 12, cat: 'stock_take', pri: 'urgent', st: 'pending', title: 'FY2026 Final Annual Physical Inventory Count (31 Dec)', desc: 'Mandatory year-end closing stock take across bar, kitchen, and backroom.', note: null },
  ]

  const tasksToInsert = []
  for (let idx = 0; idx < taskBlueprints.length; idx++) {
    const bp = taskBlueprints[idx]
    if (existingTaskTitles.has(bp.title)) continue

    const branch = branches[idx % branches.length]
    const branchWorkers = workers.filter((w) => w.branch_id === branch.id && w.is_active)
    const targetWorker =
      idx % 3 === 0
        ? null // Branch-wide task
        : (branchWorkers[idx % Math.max(1, branchWorkers.length)] || workers[6])

    const dayNum = bp.m === 12 && bp.st !== 'completed' ? 28 : Math.min(25, 10 + (idx % 16))
    const dueIso = `2026-${pad2(bp.m)}-${pad2(dayNum)}T10:00:00+00:00`
    const createdIso = `2026-${pad2(bp.m)}-${pad2(Math.max(1, dayNum - 3))}T02:00:00+00:00`
    const completedWorker = targetWorker || branchWorkers[0] || workers[6]

    tasksToInsert.push({
      sv_id: sv.id,
      branch_id: branch.id,
      assigned_to: targetWorker ? targetWorker.id : null,
      title: bp.title,
      description: bp.desc,
      category: bp.cat,
      priority: bp.pri,
      status: bp.st,
      due_date: dueIso,
      completed_at: bp.st === 'completed' ? dueIso : null,
      completed_by: bp.st === 'completed' ? completedWorker.id : null,
      notes: bp.note,
      created_at: createdIso,
      updated_at: bp.st === 'completed' ? dueIso : createdIso,
    })
  }

  if (tasksToInsert.length > 0) {
    const { error: tErr } = await supabase.from('tasks').insert(tasksToInsert)
    if (tErr) console.error('Task seed warning:', tErr.message)
    else console.log(`📋 Seeded ${tasksToInsert.length} tasks across Jan–Dec 2026`)
  }

  // =========================================================================
  // E. PAYSLIPS (Jan - Dec 2026 PDFs in Storage + Database Records)
  // =========================================================================
  const { data: existingPayslips } = await supabase
    .from('payslips')
    .select('worker_id, pay_period')
  const existingPayslipSet = new Set(
    (existingPayslips || []).map((p) => `${p.worker_id}:${p.pay_period}`)
  )

  let payslipsCreated = 0
  // Seed Jan (01) through Nov (11) completed monthly payslips + Dec (12) year-end payslip
  for (let wIdx = 0; wIdx < workers.length; wIdx++) {
    const worker = workers[wIdx]
    const branch = branchById.get(worker.branch_id) || branches[0]
    const maxMonth = worker.is_active ? 12 : 9
    const baseSalary = 2200 + (wIdx % 4) * 150

    for (let month = 1; month <= maxMonth; month++) {
      const payPeriod = `2026-${pad2(month)}`
      const key = `${worker.id}:${payPeriod}`
      if (existingPayslipSet.has(key)) continue

      const overtimePay = 85 + ((month * 23 + wIdx * 17) % 180)
      const allowancePay = 150
      const gross = baseSalary + overtimePay + allowancePay
      const epfDeduction = Math.round(baseSalary * 0.11 * 100) / 100
      const socsoDeduction = 19.75
      const netPay = Math.round((gross - epfDeduction - socsoDeduction) * 100) / 100

      const pdfBuffer = buildPayslipPdfBuffer({
        workerName: worker.name,
        workerEmail: worker.email,
        branchName: branch.name,
        payPeriod,
        basicPay: baseSalary,
        overtimePay,
        allowancePay,
        epfDeduction,
        socsoDeduction,
        netPay,
      })

      const storagePath = `${worker.id}/${payPeriod}.pdf`
      const { error: upErr } = await supabase.storage
        .from('payslips')
        .upload(storagePath, pdfBuffer, {
          contentType: 'application/pdf',
          upsert: true,
        })

      if (upErr) {
        console.error(`Payslip upload error (${storagePath}):`, upErr.message)
        continue
      }

      const uploadedDay = month === 12 ? '24' : '28'
      const uploadedAtIso = `2026-${pad2(month)}-${uploadedDay}T09:00:00+08:00`

      const { error: psDbErr } = await supabase.from('payslips').upsert(
        {
          worker_id: worker.id,
          uploaded_by: sv.id,
          pay_period: payPeriod,
          file_url: storagePath,
          uploaded_at: uploadedAtIso,
        },
        { onConflict: 'worker_id,pay_period' }
      )

      if (!psDbErr) payslipsCreated += 1
    }
  }

  console.log(`💳 Seeded ${payslipsCreated} downloadable PDF payslips across Jan–Dec 2026`)
  console.log('🎉 Full-Year 2026 Seeding Complete!')
}

main().catch((err) => {
  console.error('Fatal seed error:', err)
  process.exit(1)
})
