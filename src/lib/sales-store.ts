import type { SupabaseClient } from '@supabase/supabase-js'
import { randomUUID } from 'crypto'
import type { BranchSalesTarget, DailySalesSettlement } from './sales-types'

const LEDGER_BUCKET = 'sales-ledger'

let sqlTablesAvailableCache: { checkedAt: number; available: boolean } | null = null

/**
 * Returns today's date and yesterday's date in Malaysia Time (Asia/Kuala_Lumpur, UTC+8)
 * as YYYY-MM-DD strings.
 */
export function getEditableDatesMYT(): {
  today: string
  yesterday: string
  currentMonth: string
  currentYear: number
} {
  const now = new Date()
  const today = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' })
  const todayMidnightMYT = new Date(`${today}T00:00:00+08:00`)
  const yesterdayDate = new Date(todayMidnightMYT.getTime() - 86400000)
  const yesterday = yesterdayDate.toLocaleDateString('en-CA', {
    timeZone: 'Asia/Kuala_Lumpur',
  })

  return {
    today,
    yesterday,
    currentMonth: today.slice(0, 7),
    currentYear: Number(today.slice(0, 4)),
  }
}

export function isDateEditableMYT(dateStr: string): boolean {
  const { today, yesterday } = getEditableDatesMYT()
  return dateStr === today || dateStr === yesterday
}

async function checkSqlTablesAvailable(supabaseAdmin: SupabaseClient): Promise<boolean> {
  const now = Date.now()
  if (sqlTablesAvailableCache && now - sqlTablesAvailableCache.checkedAt < 30000) {
    return sqlTablesAvailableCache.available
  }
  const { error } = await supabaseAdmin
    .from('daily_sales_settlements')
    .select('id')
    .limit(1)
  const available = !error
  sqlTablesAvailableCache = { checkedAt: now, available }
  return available
}

async function ensureLedgerBucket(supabaseAdmin: SupabaseClient) {
  const { data: bucket } = await supabaseAdmin.storage.getBucket(LEDGER_BUCKET)
  if (!bucket) {
    await supabaseAdmin.storage.createBucket(LEDGER_BUCKET, {
      public: false,
      fileSizeLimit: 10 * 1024 * 1024,
      allowedMimeTypes: ['application/json'],
    })
  }
}

async function readJsonFromLedger<T>(
  supabaseAdmin: SupabaseClient,
  path: string,
  fallback: T
): Promise<T> {
  await ensureLedgerBucket(supabaseAdmin)
  const { data, error } = await supabaseAdmin.storage
    .from(LEDGER_BUCKET)
    .download(path)

  if (error || !data) return fallback
  try {
    const text = await data.text()
    return JSON.parse(text) as T
  } catch {
    return fallback
  }
}

async function writeJsonToLedger<T>(
  supabaseAdmin: SupabaseClient,
  path: string,
  payload: T
): Promise<void> {
  await ensureLedgerBucket(supabaseAdmin)
  const buffer = Buffer.from(JSON.stringify(payload), 'utf8')
  const { error } = await supabaseAdmin.storage
    .from(LEDGER_BUCKET)
    .upload(path, buffer, {
      contentType: 'application/json',
      upsert: true,
    })
  if (error) {
    throw new Error(`Failed to persist sales ledger (${path}): ${error.message}`)
  }
}

// ============================================================================
// MONTHLY TARGETS REPOSITORY
// ============================================================================

export async function listTargetsForSv(
  supabaseAdmin: SupabaseClient,
  svId: string,
  filters?: { branchId?: string; monthPrefix?: string }
): Promise<BranchSalesTarget[]> {
  const useSql = await checkSqlTablesAvailable(supabaseAdmin)

  if (useSql) {
    let query = supabaseAdmin
      .from('branch_sales_targets')
      .select('*')
      .eq('sv_id', svId)
      .order('target_month', { ascending: true })

    if (filters?.branchId && filters.branchId !== 'all') {
      query = query.eq('branch_id', filters.branchId)
    }
    if (filters?.monthPrefix) {
      query = query.like('target_month', `${filters.monthPrefix}%`)
    }

    const { data, error } = await query
    if (error) throw new Error(error.message)
    return (data || []).map((row) => ({
      ...row,
      target_amount: Number(row.target_amount),
    }))
  }

  const allTargets = await readJsonFromLedger<BranchSalesTarget[]>(
    supabaseAdmin,
    `${svId}/targets.json`,
    []
  )

  return allTargets.filter((t) => {
    if (filters?.branchId && filters.branchId !== 'all' && t.branch_id !== filters.branchId) {
      return false
    }
    if (filters?.monthPrefix && !t.target_month.startsWith(filters.monthPrefix)) {
      return false
    }
    return true
  })
}

export async function upsertBranchTarget(
  supabaseAdmin: SupabaseClient,
  params: {
    svId: string
    branchId: string
    targetMonth: string
    targetAmount: number
    updatedBy: string
    updatedByName: string
  }
): Promise<BranchSalesTarget> {
  const nowIso = new Date().toISOString()
  const roundedAmount = Math.round(params.targetAmount * 100) / 100
  const useSql = await checkSqlTablesAvailable(supabaseAdmin)

  if (useSql) {
    const { data, error } = await supabaseAdmin
      .from('branch_sales_targets')
      .upsert(
        {
          sv_id: params.svId,
          branch_id: params.branchId,
          target_month: params.targetMonth,
          target_amount: roundedAmount,
          updated_by: params.updatedBy,
          updated_by_name: params.updatedByName,
          updated_at: nowIso,
        },
        { onConflict: 'branch_id,target_month' }
      )
      .select()
      .single()

    if (error || !data) {
      throw new Error(error?.message || 'Failed to save monthly target')
    }
    return { ...data, target_amount: Number(data.target_amount) }
  }

  const path = `${params.svId}/targets.json`
  const list = await readJsonFromLedger<BranchSalesTarget[]>(supabaseAdmin, path, [])
  const existingIdx = list.findIndex(
    (t) => t.branch_id === params.branchId && t.target_month === params.targetMonth
  )

  let record: BranchSalesTarget
  if (existingIdx >= 0) {
    record = {
      ...list[existingIdx],
      target_amount: roundedAmount,
      updated_by: params.updatedBy,
      updated_by_name: params.updatedByName,
      updated_at: nowIso,
    }
    list[existingIdx] = record
  } else {
    record = {
      id: randomUUID(),
      sv_id: params.svId,
      branch_id: params.branchId,
      target_month: params.targetMonth,
      target_amount: roundedAmount,
      updated_by: params.updatedBy,
      updated_by_name: params.updatedByName,
      created_at: nowIso,
      updated_at: nowIso,
    }
    list.push(record)
  }

  await writeJsonToLedger(supabaseAdmin, path, list)
  return record
}

// ============================================================================
// DAILY SALES SETTLEMENTS REPOSITORY
// ============================================================================

export async function listSettlementsForSv(
  supabaseAdmin: SupabaseClient,
  svId: string,
  filters: {
    startDate: string // YYYY-MM-DD
    endDate: string   // YYYY-MM-DD
    branchId?: string
  }
): Promise<DailySalesSettlement[]> {
  const useSql = await checkSqlTablesAvailable(supabaseAdmin)

  if (useSql) {
    let query = supabaseAdmin
      .from('daily_sales_settlements')
      .select('*')
      .eq('sv_id', svId)
      .gte('settlement_date', filters.startDate)
      .lte('settlement_date', filters.endDate)
      .order('settlement_date', { ascending: false })
      .limit(2500)

    if (filters.branchId && filters.branchId !== 'all') {
      query = query.eq('branch_id', filters.branchId)
    }

    const { data, error } = await query
    if (error) throw new Error(error.message)
    return (data || []).map((row) => ({
      ...row,
      traffic: Number(row.traffic),
      transaction_count: Number(row.transaction_count),
      sales_amount: Number(row.sales_amount),
    }))
  }

  const startYear = Number(filters.startDate.slice(0, 4))
  const endYear = Number(filters.endDate.slice(0, 4))
  const years: number[] = []
  for (let y = startYear; y <= endYear; y++) years.push(y)

  const yearLists = await Promise.all(
    years.map((y) =>
      readJsonFromLedger<DailySalesSettlement[]>(
        supabaseAdmin,
        `${svId}/settlements_${y}.json`,
        []
      )
    )
  )

  const combined = yearLists.flat()
  return combined
    .filter((row) => {
      if (row.settlement_date < filters.startDate || row.settlement_date > filters.endDate) {
        return false
      }
      if (
        filters.branchId &&
        filters.branchId !== 'all' &&
        row.branch_id !== filters.branchId
      ) {
        return false
      }
      return true
    })
    .sort((a, b) => b.settlement_date.localeCompare(a.settlement_date))
}

export async function upsertDailySettlement(
  supabaseAdmin: SupabaseClient,
  params: {
    svId: string
    branchId: string
    settlementDate: string
    traffic: number
    transactionCount: number
    salesAmount: number
    notes: string | null
    actorId: string
    actorName: string
  }
): Promise<DailySalesSettlement> {
  const nowIso = new Date().toISOString()
  const cleanTraffic = Math.max(0, Math.round(params.traffic))
  const cleanTx = Math.max(0, Math.round(params.transactionCount))
  const cleanSales = Math.max(0, Math.round(params.salesAmount * 100) / 100)
  const cleanNotes = params.notes?.trim() || null
  const useSql = await checkSqlTablesAvailable(supabaseAdmin)

  if (useSql) {
    const { data: existing } = await supabaseAdmin
      .from('daily_sales_settlements')
      .select('*')
      .eq('branch_id', params.branchId)
      .eq('settlement_date', params.settlementDate)
      .maybeSingle()

    if (existing) {
      const { data, error } = await supabaseAdmin
        .from('daily_sales_settlements')
        .update({
          traffic: cleanTraffic,
          transaction_count: cleanTx,
          sales_amount: cleanSales,
          notes: cleanNotes,
          updated_by: params.actorId,
          updated_by_name: params.actorName,
          updated_at: nowIso,
        })
        .eq('id', existing.id)
        .select()
        .single()
      if (error || !data) throw new Error(error?.message || 'Failed to update settlement')
      return {
        ...data,
        traffic: Number(data.traffic),
        transaction_count: Number(data.transaction_count),
        sales_amount: Number(data.sales_amount),
      }
    }

    const { data, error } = await supabaseAdmin
      .from('daily_sales_settlements')
      .insert({
        sv_id: params.svId,
        branch_id: params.branchId,
        settlement_date: params.settlementDate,
        traffic: cleanTraffic,
        transaction_count: cleanTx,
        sales_amount: cleanSales,
        notes: cleanNotes,
        submitted_by: params.actorId,
        submitted_by_name: params.actorName,
        updated_by: params.actorId,
        updated_by_name: params.actorName,
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select()
      .single()

    if (error || !data) throw new Error(error?.message || 'Failed to save settlement')
    return {
      ...data,
      traffic: Number(data.traffic),
      transaction_count: Number(data.transaction_count),
      sales_amount: Number(data.sales_amount),
    }
  }

  const year = params.settlementDate.slice(0, 4)
  const path = `${params.svId}/settlements_${year}.json`
  const list = await readJsonFromLedger<DailySalesSettlement[]>(supabaseAdmin, path, [])

  const existingIdx = list.findIndex(
    (s) => s.branch_id === params.branchId && s.settlement_date === params.settlementDate
  )

  let record: DailySalesSettlement
  if (existingIdx >= 0) {
    record = {
      ...list[existingIdx],
      traffic: cleanTraffic,
      transaction_count: cleanTx,
      sales_amount: cleanSales,
      notes: cleanNotes,
      updated_by: params.actorId,
      updated_by_name: params.actorName,
      updated_at: nowIso,
    }
    list[existingIdx] = record
  } else {
    record = {
      id: randomUUID(),
      sv_id: params.svId,
      branch_id: params.branchId,
      settlement_date: params.settlementDate,
      traffic: cleanTraffic,
      transaction_count: cleanTx,
      sales_amount: cleanSales,
      notes: cleanNotes,
      submitted_by: params.actorId,
      submitted_by_name: params.actorName,
      updated_by: params.actorId,
      updated_by_name: params.actorName,
      created_at: nowIso,
      updated_at: nowIso,
    }
    list.push(record)
  }

  await writeJsonToLedger(supabaseAdmin, path, list)
  return record
}

export async function bulkSeedLedgerFiles(
  supabaseAdmin: SupabaseClient,
  svId: string,
  targets: BranchSalesTarget[],
  settlementsByYear: Record<string, DailySalesSettlement[]>
): Promise<void> {
  const useSql = await checkSqlTablesAvailable(supabaseAdmin)
  if (useSql) {
    if (targets.length > 0) {
      await supabaseAdmin
        .from('branch_sales_targets')
        .upsert(targets, { onConflict: 'branch_id,target_month' })
    }
    for (const rows of Object.values(settlementsByYear)) {
      for (let i = 0; i < rows.length; i += 200) {
        await supabaseAdmin
          .from('daily_sales_settlements')
          .upsert(rows.slice(i, i + 200), { onConflict: 'branch_id,settlement_date' })
      }
    }
    return
  }

  await writeJsonToLedger(supabaseAdmin, `${svId}/targets.json`, targets)
  for (const [year, rows] of Object.entries(settlementsByYear)) {
    await writeJsonToLedger(supabaseAdmin, `${svId}/settlements_${year}.json`, rows)
  }
}
