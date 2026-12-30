// ============================================================================
// scripts/seed.mjs — Idempotent Clean Seed Script for MySV Production Prototype
// ============================================================================
import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))

function loadEnv() {
  try {
    const envPath = resolve(__dirname, '..', '.env.local')
    const content = readFileSync(envPath, 'utf-8')
    for (const line of content.split('\n')) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const eqIndex = trimmed.indexOf('=')
      if (eqIndex === -1) continue
      const key = trimmed.slice(0, eqIndex).trim()
      const value = trimmed.slice(eqIndex + 1).trim()
      if (!process.env[key]) process.env[key] = value
    }
  } catch (err) {
    console.error('Error loading .env.local', err)
  }
}

loadEnv()

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error('❌ Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

function getTodayMYT() {
  const now = new Date()
  const myt = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kuala_Lumpur' }))
  const year = myt.getFullYear()
  const month = String(myt.getMonth() + 1).padStart(2, '0')
  const day = String(myt.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const DEMO_PASSWORD = 'Password123!'

const SV_ACCOUNT = {
  email: 'sv@mysv.demo',
  password: DEMO_PASSWORD,
  name: 'Ahmad Razak',
  phone: '+6012-3456789',
  role: 'sv',
}

const BRANCHES = [
  { name: 'Shah Alam Main Outlet', latitude: 3.0738, longitude: 101.5183, geofence_radius_meters: 100 },
  { name: 'Subang Jaya Express Hub', latitude: 3.0567, longitude: 101.5851, geofence_radius_meters: 120 },
  { name: 'Petaling Jaya Retail Centre', latitude: 3.1073, longitude: 101.6421, geofence_radius_meters: 100 },
]

const WORKER_ACCOUNTS = [
  { email: 'worker1@mysv.demo', password: DEMO_PASSWORD, name: 'Nurul Aina', phone: '+6013-1111111', branchIdx: 0 },
  { email: 'worker2@mysv.demo', password: DEMO_PASSWORD, name: 'Amirul Hakim', phone: '+6013-2222222', branchIdx: 0 },
  { email: 'worker3@mysv.demo', password: DEMO_PASSWORD, name: 'Siti Sarah', phone: '+6013-3333333', branchIdx: 1 },
  { email: 'worker4@mysv.demo', password: DEMO_PASSWORD, name: 'Muhammad Danish', phone: '+6017-5930211', branchIdx: 0 },
  { email: 'worker5@mysv.demo', password: DEMO_PASSWORD, name: 'Tan Wei Loon', phone: '+6016-2910394', branchIdx: 2 },
  { email: 'worker6@mysv.demo', password: DEMO_PASSWORD, name: 'Priya a/p Ramesh', phone: '+6011-3920195', branchIdx: 1 },
]

async function upsertAuthUser(email, password) {
  const { data: { users } } = await supabase.auth.admin.listUsers()
  const existing = users.find(u => u.email === email)
  if (existing) {
    return existing.id
  }
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  })
  if (error) throw error
  return data.user.id
}

async function runSeed() {
  console.log('\n🧹 Cleaning old data to prevent duplicates...')
  const today = getTodayMYT()
  console.log(`📅 Active Date (MYT): ${today}`)

  // 1. Purge dynamic tables in safe FK dependency order
  await supabase.from('attendance_logs').delete().neq('id', '00000000-0000-0000-0000-000000000000')
  await supabase.from('leave_requests').delete().neq('id', '00000000-0000-0000-0000-000000000000')
  await supabase.from('payslips').delete().neq('id', '00000000-0000-0000-0000-000000000000')
  await supabase.from('announcements').delete().neq('id', '00000000-0000-0000-0000-000000000000')
  await supabase.from('shifts').delete().neq('id', '00000000-0000-0000-0000-000000000000')
  console.log('✓ Dynamic tables wiped successfully')

  // 2. Supervisor provision
  const svId = await upsertAuthUser(SV_ACCOUNT.email, SV_ACCOUNT.password)
  await supabase.from('users').upsert({
    id: svId,
    name: SV_ACCOUNT.name,
    email: SV_ACCOUNT.email,
    phone: SV_ACCOUNT.phone,
    role: 'sv',
    sv_id: null,
    branch_id: null,
    is_active: true,
  }, { onConflict: 'id' })
  console.log(`✓ Supervisor verified: ${SV_ACCOUNT.name}`)

  // 3. Branches provision
  const branchMap = new Map()
  for (const b of BRANCHES) {
    const { data: existing } = await supabase
      .from('branches')
      .select('id, name')
      .eq('name', b.name)
      .eq('sv_id', svId)
      .maybeSingle()

    if (existing) {
      branchMap.set(b.name, existing.id)
    } else {
      const { data: created } = await supabase
        .from('branches')
        .insert({
          name: b.name,
          latitude: b.latitude,
          longitude: b.longitude,
          geofence_radius_meters: b.geofence_radius_meters,
          sv_id: svId,
        })
        .select('id, name')
        .single()
      if (created) branchMap.set(b.name, created.id)
    }
  }

  const branchIds = [
    branchMap.get(BRANCHES[0].name),
    branchMap.get(BRANCHES[1].name),
    branchMap.get(BRANCHES[2].name),
  ]
  console.log(`✓ ${branchMap.size} Branches verified: ${Array.from(branchMap.keys()).join(', ')}`)

  // 4. Workers provision
  const workerIds = []
  for (let i = 0; i < WORKER_ACCOUNTS.length; i++) {
    const acc = WORKER_ACCOUNTS[i]
    const wId = await upsertAuthUser(acc.email, acc.password)
    workerIds.push(wId)
    await supabase.from('users').upsert({
      id: wId,
      name: acc.name,
      email: acc.email,
      phone: acc.phone,
      role: 'worker',
      sv_id: svId,
      branch_id: branchIds[acc.branchIdx],
      is_active: true,
    }, { onConflict: 'id' })
  }
  console.log(`✓ 6 Workers provisioned`)

  // 5. Shifts for Today
  const shiftTimes = [
    { start: '09:00', end: '17:00', bIdx: 0, status: 'scheduled' }, // Nurul Aina (ready to punch in)
    { start: '08:00', end: '16:00', bIdx: 0, status: 'scheduled' }, // Amirul Hakim (on duty)
    { start: '10:00', end: '18:00', bIdx: 1, status: 'scheduled' }, // Siti Sarah (flagged breach)
    { start: '07:00', end: '15:00', bIdx: 0, status: 'completed' }, // Muhammad Danish (completed)
    { start: '14:00', end: '22:00', bIdx: 2, status: 'scheduled' }, // Tan Wei Loon (afternoon shift)
    { start: '12:00', end: '20:00', bIdx: 1, status: 'scheduled' }, // Priya Ramesh (midday shift)
  ]

  const shiftIds = []
  for (let i = 0; i < workerIds.length; i++) {
    const wId = workerIds[i]
    const { start, end, bIdx, status } = shiftTimes[i]
    const startAt = `${today}T${start}:00+08:00`
    const endAt = `${today}T${end}:00+08:00`

    const { data: newShift, error } = await supabase
      .from('shifts')
      .insert({
        worker_id: wId,
        sv_id: svId,
        branch_id: branchIds[bIdx],
        start_at: startAt,
        end_at: endAt,
        status: status,
      })
      .select('id')
      .single()

    if (error) console.error('Shift insert error:', error.message)
    shiftIds.push(newShift?.id || null)
  }
  console.log(`✓ 6 Non-overlapping shifts scheduled for today`)

  // 6. Attendance Logs (2 completed on-time, 1 flagged out-of-radius)
  // Worker 1 (Nurul Aina) - NO attendance log yet, ready to clock in right now!
  // Worker 2 (Amirul Hakim) - Active On Duty clocked in at 08:03 AM (14.2m away)
  if (shiftIds[1]) {
    await supabase.from('attendance_logs').insert({
      shift_id: shiftIds[1],
      worker_id: workerIds[1],
      clock_in_time: `${today}T08:03:15+08:00`,
      clock_in_lat: 3.0739,
      clock_in_lng: 101.5183,
      clock_in_accuracy_m: 8.0,
      clock_in_distance_m: 14.2,
      clock_in_within_radius: true,
      flagged_for_review: false,
    })
  }

  // Worker 4 (Muhammad Danish) - Completed shift (28.5m away)
  if (shiftIds[3]) {
    await supabase.from('attendance_logs').insert({
      shift_id: shiftIds[3],
      worker_id: workerIds[3],
      clock_in_time: `${today}T07:02:10+08:00`,
      clock_in_lat: 3.0740,
      clock_in_lng: 101.5184,
      clock_in_accuracy_m: 7.5,
      clock_in_distance_m: 28.5,
      clock_in_within_radius: true,
      clock_out_time: `${today}T15:01:25+08:00`,
      clock_out_lat: 3.0740,
      clock_out_lng: 101.5184,
      clock_out_accuracy_m: 8.0,
      clock_out_distance_m: 29.0,
      clock_out_within_radius: true,
      flagged_for_review: false,
    })
  }

  // Worker 3 (Siti Sarah) - Flagged Out-of-Radius (550.4m away)
  if (shiftIds[2]) {
    await supabase.from('attendance_logs').insert({
      shift_id: shiftIds[2],
      worker_id: workerIds[2],
      clock_in_time: null,
      clock_in_lat: 3.0612,
      clock_in_lng: 101.5851,
      clock_in_accuracy_m: 15.0,
      clock_in_distance_m: 550.4,
      clock_in_within_radius: false,
      flagged_for_review: true,
      correction_reason: 'GPS drift while arriving inside Subang basement car park. Already arrived on site at 09:55 AM.',
      correction_status: 'pending',
    })
  }
  console.log(`✓ Clean Attendance logs created (2 on-time punches, 1 flagged incident)`)

  // 7. Leave Requests (2 pending, 1 approved - zero duplicates)
  await supabase.from('leave_requests').insert([
    {
      worker_id: workerIds[0], // Nurul Aina
      sv_id: svId,
      start_date: '2026-10-29',
      end_date: '2026-10-31',
      reason: 'Family emergency & sister wedding ceremony in Penang. Shift handover covered by Amirul.',
      status: 'pending',
    },
    {
      worker_id: workerIds[4], // Tan Wei Loon
      sv_id: svId,
      start_date: '2026-11-03',
      end_date: '2026-11-03',
      reason: 'Scheduled specialist medical follow-up consultation at Hospital Shah Alam.',
      status: 'pending',
    },
    {
      worker_id: workerIds[2], // Siti Sarah
      sv_id: svId,
      start_date: '2026-10-24',
      end_date: '2026-10-25',
      reason: 'Medical Leave — Acute gastroenteritis (Klinik Kesihatan MC verified and uploaded).',
      status: 'approved',
    },
  ])
  console.log(`✓ 3 Distinct Leave Requests populated (2 pending, 1 approved)`)

  // 8. Announcements (4 distinct operational notices: 2 pinned, 2 regular)
  await supabase.from('announcements').insert([
    {
      sv_id: svId,
      title: 'November 2026 Master Roster & Deepavali Holiday Overtime Rates',
      content: 'The official workforce roster for November 2026 is now published. Staff assigned to public holiday shifts during Deepavali will receive 1.5x statutory holiday overtime rates. Please submit any peer swap requests before Thursday 5:00 PM.',
      pinned: true,
    },
    {
      sv_id: svId,
      title: 'Standard Operating Procedure: Digital Geofence Punch-In Standards',
      content: 'All staff are reminded that attendance verification is restricted to the designated 100m geofence radius. In the event of GPS signal drift inside basement parking, please submit an immediate Attendance Correction request with explanation.',
      pinned: true,
    },
    {
      sv_id: svId,
      title: 'Monthly Branch Hygiene Audit & Quality Inspection Schedule',
      content: 'The regional compliance team will conduct routine hygiene and asset audits across all three outlets next week. Store leads please ensure morning opening and evening closing checklists are fully documented.',
      pinned: false,
    },
    {
      sv_id: svId,
      title: 'Quarterly Staff Performance Bonus & Recognition Announcement',
      content: 'Congratulations to our Shah Alam and Subang Jaya teams for attaining 99.2% on-time shift compliance for October. Performance incentive bonuses will be credited in your upcoming payslips.',
      pinned: false,
    },
  ])
  console.log(`✓ 4 Clean Corporate Announcements published`)

  // 9. Payslips (for all 6 workers for 2026-09 and 2026-10)
  for (const wId of workerIds) {
    await supabase.from('payslips').insert([
      {
        worker_id: wId,
        sv_id: svId,
        pay_period: '2026-10',
        file_path: `payslips/${wId}/2026-10.pdf`,
      },
      {
        worker_id: wId,
        sv_id: svId,
        pay_period: '2026-09',
        file_path: `payslips/${wId}/2026-09.pdf`,
      },
    ])
  }
  console.log(`✓ Payslips generated for September and October 2026`)

  console.log('\n✨ Database successfully seeded with clean production data!\n')
}

runSeed().catch(err => {
  console.error('Seed execution error:', err)
  process.exit(1)
})
