// ============================================================================
// scripts/seed_sales_2026.mjs
// Seeds Jan 1 - Dec 29, 2026 (up to Yesterday MYT) Daily Sales Settlements
// & Jan - Dec 2026 Monthly Outlet Targets for MySV.
// Leaves Today (Dec 30, 2026) open for live testing of Today & Edit Yesterday!
// ============================================================================

import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'
import { randomUUID } from 'crypto'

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

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } }
)

const LEDGER_BUCKET = 'sales-ledger'

let seed = 20261230
function rand() {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296
}

function pad2(n) {
  return String(n).padStart(2, '0')
}

async function ensureLedgerBucket() {
  const { data: b } = await supabase.storage.getBucket(LEDGER_BUCKET)
  if (!b) {
    const { error } = await supabase.storage.createBucket(LEDGER_BUCKET, {
      public: false,
      fileSizeLimit: 10 * 1024 * 1024,
      allowedMimeTypes: ['application/json'],
    })
    if (error) throw error
    console.log('✅ Provisioned private storage bucket: sales-ledger')
  }
}

async function main() {
  console.log('🚀 Seeding Jan - Dec 2026 Sales Targets & Daily Settlements...')
  await ensureLedgerBucket()

  const { data: svs } = await supabase.from('users').select('*').eq('role', 'sv')
  if (!svs?.length) throw new Error('No supervisor found')
  const sv = svs[0]

  const { data: branches } = await supabase
    .from('branches')
    .select('*')
    .eq('sv_id', sv.id)
    .order('name')
  if (!branches?.length) throw new Error('No branches found')

  const { data: workers } = await supabase
    .from('users')
    .select('*')
    .eq('sv_id', sv.id)
    .eq('role', 'worker')
    .eq('is_active', true)
    .order('name')

  const todayMYT = new Date().toLocaleDateString('en-CA', {
    timeZone: 'Asia/Kuala_Lumpur',
  })
  const yesterdayDate = new Date(
    new Date(`${todayMYT}T00:00:00+08:00`).getTime() - 86400000
  )
  const yesterdayMYT = yesterdayDate.toLocaleDateString('en-CA', {
    timeZone: 'Asia/Kuala_Lumpur',
  })

  console.log(
    `📅 Today (MYT): ${todayMYT} (kept open) | Seeding through Yesterday: ${yesterdayMYT}`
  )

  // Monthly seasonal multiplier (CNY Feb, Raya Mar, Merdeka Aug, Year-End Nov/Dec)
  const seasonal = [0.95, 1.08, 1.12, 1.0, 0.98, 1.02, 1.0, 1.07, 1.01, 1.03, 1.09, 1.18]

  const branchBaseProfiles = (branchName) => {
    if (/shah alam/i.test(branchName)) {
      return { baseMonthlyTarget: 68000, baseDailySales: 2280, baseTraffic: 245, convBase: 0.42 }
    }
    if (/petaling jaya/i.test(branchName)) {
      return { baseMonthlyTarget: 58000, baseDailySales: 1960, baseTraffic: 215, convBase: 0.4 }
    }
    return { baseMonthlyTarget: 52000, baseDailySales: 1740, baseTraffic: 190, convBase: 0.39 }
  }

  const targets = []
  const settlements = []
  const nowIso = new Date().toISOString()

  for (const branch of branches) {
    const prof = branchBaseProfiles(branch.name)
    const branchWorkers = (workers || []).filter((w) => w.branch_id === branch.id)
    const closers = branchWorkers.length > 0 ? branchWorkers : workers || [sv]

    // 1. Monthly Targets (Jan - Dec 2026)
    for (let m = 1; m <= 12; m++) {
      const mKey = `2026-${pad2(m)}`
      const targetAmt = Math.round((prof.baseMonthlyTarget * seasonal[m - 1]) / 500) * 500
      targets.push({
        id: randomUUID(),
        sv_id: sv.id,
        branch_id: branch.id,
        target_month: mKey,
        target_amount: targetAmt,
        updated_by: sv.id,
        updated_by_name: sv.name,
        created_at: `2026-${pad2(m)}-01T01:00:00+00:00`,
        updated_at: `2026-${pad2(m)}-01T01:00:00+00:00`,
      })
    }

    // 2. Daily Settlements (2026-01-01 through Yesterday)
    let cur = '2026-01-01'
    let dayIdx = 0
    while (cur <= yesterdayMYT && cur.startsWith('2026-')) {
      const mIdx = Number(cur.slice(5, 7)) - 1
      const dow = new Date(`${cur}T00:00:00+08:00`).getDay() // 0 Sun, 6 Sat
      const weekendBoost = dow === 0 || dow === 6 ? 1.24 : dow === 5 ? 1.12 : 0.94
      const noise = 0.86 + rand() * 0.3

      const traffic = Math.max(
        60,
        Math.round(prof.baseTraffic * seasonal[mIdx] * weekendBoost * noise)
      )
      const conv = prof.convBase + (rand() - 0.45) * 0.08
      const txCount = Math.max(20, Math.min(traffic, Math.round(traffic * conv)))
      const salesAmt =
        Math.round(
          prof.baseDailySales * seasonal[mIdx] * weekendBoost * noise * 100
        ) / 100

      // Put Zahid Hanafi on Yesterday for Shah Alam Main Outlet for realistic UI demo!
      const zahid = closers.find((w) => /zahid/i.test(w.name))
      const closer =
        cur === yesterdayMYT && zahid
          ? zahid
          : closers[dayIdx % closers.length]

      const closedIso = `${cur}T22:${pad2(5 + (dayIdx % 25))}:00+08:00`

      settlements.push({
        id: randomUUID(),
        sv_id: sv.id,
        branch_id: branch.id,
        settlement_date: cur,
        traffic,
        transaction_count: txCount,
        sales_amount: salesAmt,
        notes:
          dow === 6 || dow === 0
            ? 'Weekend high-footfall closing reconciled with POS terminal.'
            : null,
        submitted_by: closer.id,
        submitted_by_name: closer.name,
        updated_by: closer.id,
        updated_by_name: closer.name,
        created_at: new Date(closedIso).toISOString(),
        updated_at: new Date(closedIso).toISOString(),
      })

      const nextDate = new Date(new Date(`${cur}T00:00:00+08:00`).getTime() + 86400000)
      cur = nextDate.toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' })
      dayIdx++
    }
  }

  // Persist to private Supabase Storage ledger
  const { error: tUpErr } = await supabase.storage
    .from(LEDGER_BUCKET)
    .upload(`${sv.id}/targets.json`, Buffer.from(JSON.stringify(targets), 'utf8'), {
      contentType: 'application/json',
      upsert: true,
    })
  if (tUpErr) throw tUpErr

  const { error: sUpErr } = await supabase.storage
    .from(LEDGER_BUCKET)
    .upload(
      `${sv.id}/settlements_2026.json`,
      Buffer.from(JSON.stringify(settlements), 'utf8'),
      {
        contentType: 'application/json',
        upsert: true,
      }
    )
  if (sUpErr) throw sUpErr

  // Also check if SQL tables exist and seed them if present
  const { error: sqlCheck } = await supabase
    .from('daily_sales_settlements')
    .select('id')
    .limit(1)
  if (!sqlCheck) {
    await supabase
      .from('branch_sales_targets')
      .upsert(targets, { onConflict: 'branch_id,target_month' })
    for (let i = 0; i < settlements.length; i += 200) {
      await supabase
        .from('daily_sales_settlements')
        .upsert(settlements.slice(i, i + 200), {
          onConflict: 'branch_id,settlement_date',
        })
    }
    console.log('✅ Synced records into SQL tables too.')
  }

  console.log(`🎯 Seeded ${targets.length} monthly outlet targets (Jan–Dec 2026)`)
  console.log(`💰 Seeded ${settlements.length} daily sales settlements (Jan 1 – ${yesterdayMYT})`)
  console.log(`✨ Done at ${nowIso}`)
}

main().catch((err) => {
  console.error('❌ Seed error:', err)
  process.exit(1)
})
