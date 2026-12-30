import type {
  SalesChartPoint,
  SalesOutletBreakdown,
  SalesReportPayload,
} from './sales-types'
import { formatRM, formatRMCompact, formatNumber } from './sales-types'

function escXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * Generates a crisp, self-contained responsive vector SVG chart for Sales vs Target trend.
 * Works identically inside React UI AND embedded verbatim in Printable / Save-as-PDF reports!
 */
export function buildPrimarySalesChartSvg(report: SalesReportPayload): string {
  const { report_type, chart_series, summary } = report
  const width = 760
  const height = 270

  // Special executive visualization for Daily Report:
  // Top half: MTD Achievement Progress Bar (Previous MTD + Today Contribution vs Month Target)
  // Bottom half: Traffic -> Transactions Conversion Funnel Bar
  if (report_type === 'daily') {
    const todaySales = summary.total_sales
    const prevMtdSales = Math.max(0, summary.mtd_sales - todaySales)
    const target = Math.max(summary.target_amount, summary.mtd_sales, 1)
    const prevPct = Math.min(100, (prevMtdSales / target) * 100)
    const todayPct = Math.min(100 - prevPct, (todaySales / target) * 100)

    const barX = 28
    const barW = width - 56
    const prevW = (barW * prevPct) / 100
    const todayW = (barW * todayPct) / 100

    const traffic = summary.total_traffic
    const tx = summary.total_transactions
    const txPct = traffic > 0 ? Math.min(100, (tx / traffic) * 100) : 0
    const txW = (barW * txPct) / 100

    return `
<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;display:block;font-family:Inter,-apple-system,sans-serif;">
  <rect x="0" y="0" width="${width}" height="${height}" rx="12" fill="#FFFFFF" stroke="#E8E1D6" stroke-width="1" />

  <!-- Section 1: Month-to-Date Sales Progress -->
  <text x="28" y="34" font-size="13" font-weight="700" fill="#000000">Month-to-Date (MTD) Target Achievement Progress</text>
  <text x="${width - 28}" y="34" text-anchor="end" font-size="12" font-weight="700" fill="#721C24">${summary.mtd_percentage.toFixed(1)}% of ${escXml(formatRM(summary.target_amount))}</text>

  <rect x="${barX}" y="48" width="${barW}" height="32" rx="8" fill="#F5F2F2" stroke="#E8E1D6" />
  ${prevW > 0 ? `<rect x="${barX}" y="48" width="${prevW.toFixed(1)}" height="32" rx="8" fill="#721C24" />` : ''}
  ${todayW > 0 ? `<rect x="${(barX + prevW).toFixed(1)}" y="48" width="${Math.max(4, todayW).toFixed(1)}" height="32" rx="4" fill="#D4AF37" />` : ''}

  <g transform="translate(28, 100)" font-size="11" fill="#4A4243">
    <rect x="0" y="-9" width="11" height="11" rx="3" fill="#721C24" />
    <text x="16" y="0">Prior MTD: ${escXml(formatRM(prevMtdSales))}</text>
    <rect x="210" y="-9" width="11" height="11" rx="3" fill="#D4AF37" />
    <text x="226" y="0">Selected Day Sales: ${escXml(formatRM(todaySales))}</text>
    <rect x="470" y="-9" width="11" height="11" rx="3" fill="#F5F2F2" stroke="#D6CFD0" />
    <text x="486" y="0">Target: ${escXml(formatRM(summary.target_amount))}</text>
  </g>

  <line x1="28" y1="126" x2="${width - 28}" y2="126" stroke="#F1ECE3" stroke-width="1" />

  <!-- Section 2: Footfall Traffic to Transactions Conversion -->
  <text x="28" y="156" font-size="13" font-weight="700" fill="#000000">Shop Traffic to Paying Transactions Funnel</text>
  <text x="${width - 28}" y="156" text-anchor="end" font-size="12" font-weight="700" fill="#856404">Conversion Rate: ${summary.conversion_rate.toFixed(1)}% · ATV: ${escXml(formatRM(summary.avg_transaction_value))}</text>

  <rect x="${barX}" y="172" width="${barW}" height="24" rx="6" fill="#FEF9E7" stroke="#F3D97D" />
  <text x="${barX + 12}" y="188" font-size="11" font-weight="700" fill="#856404">Total Shop Traffic (Footfall): ${escXml(formatNumber(traffic))} visitors</text>

  <rect x="${barX}" y="206" width="${barW}" height="24" rx="6" fill="#F5F2F2" />
  ${txW > 0 ? `<rect x="${barX}" y="206" width="${Math.max(12, txW).toFixed(1)}" height="24" rx="6" fill="#721C24" />` : ''}
  <text x="${barX + 12}" y="222" font-size="11" font-weight="700" fill="${txPct > 32 ? '#FFFFFF' : '#000000'}">Paying Transactions: ${escXml(formatNumber(tx))} receipts (${summary.conversion_rate.toFixed(1)}%)</text>
</svg>`.trim()
  }

  // Standard Bar Chart for Weekly / Monthly / Yearly reports
  const padL = 74
  const padR = 24
  const padT = 36
  const padB = 46
  const plotW = width - padL - padR
  const plotH = height - padT - padB

  const points: SalesChartPoint[] = chart_series.length > 0 ? chart_series : []
  const maxSales = Math.max(100, ...points.map((p) => p.sales))
  // Round Y-axis max cleanly
  const magnitude = Math.pow(10, Math.floor(Math.log10(maxSales)))
  const yMax = Math.ceil((maxSales * 1.15) / (magnitude / 2)) * (magnitude / 2)

  const gridLines: string[] = []
  for (let i = 0; i <= 4; i++) {
    const val = (yMax / 4) * i
    const y = padT + plotH - (plotH * i) / 4
    gridLines.push(
      `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="${
        i === 0 ? '#C7BDC0' : '#F1ECE3'
      }" stroke-width="1" />`
    )
    gridLines.push(
      `<text x="${padL - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="#524B4C">${escXml(
        formatRMCompact(val)
      )}</text>`
    )
  }

  const slotW = points.length > 0 ? plotW / points.length : plotW
  const barW = Math.max(8, Math.min(44, slotW * 0.62))
  const showAllBarValues = points.length <= 12

  const barsSvg: string[] = []

  points.forEach((pt, idx) => {
    const cx = padL + slotW * idx + slotW / 2
    const x = cx - barW / 2
    const barH = Math.max(0, (pt.sales / yMax) * plotH)
    const y = padT + plotH - barH

    barsSvg.push(
      `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(
        1
      )}" rx="${Math.min(5, barW / 3).toFixed(1)}" fill="#721C24"><title>${escXml(
        `${pt.fullLabel}: ${formatRM(pt.sales)}`
      )}</title></rect>`
    )

    if (showAllBarValues && pt.sales > 0) {
      barsSvg.push(
        `<text x="${cx.toFixed(1)}" y="${Math.max(padT + 10, y - 6).toFixed(
          1
        )}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#000000">${escXml(
          formatRMCompact(pt.sales)
        )}</text>`
      )
    }

    // Show x-axis label cleanly (skip alternating labels if > 16 days so text never overlaps)
    const showLabel =
      points.length <= 16 || idx % 2 === 0 || idx === points.length - 1
    if (showLabel) {
      barsSvg.push(
        `<text x="${cx.toFixed(1)}" y="${height - 18}" text-anchor="middle" font-size="10" font-weight="600" fill="#4A4243">${escXml(
          pt.label
        )}</text>`
      )
    }
  })

  const chartTitle =
    report_type === 'yearly'
      ? `Monthly Sales Performance (${report.year})`
      : report_type === 'monthly'
        ? `Daily Sales Performance — ${report.report_subtitle}`
        : `Weekly Daily Sales Breakdown (${report.date_range_label})`

  return `
<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;display:block;font-family:Inter,-apple-system,sans-serif;">
  <rect x="0" y="0" width="${width}" height="${height}" rx="12" fill="#FFFFFF" stroke="#E8E1D6" stroke-width="1" />
  <text x="20" y="23" font-size="12.5" font-weight="700" fill="#000000">${escXml(chartTitle)}</text>
  <g transform="translate(${width - 104}, 15)" font-size="10" fill="#4A4243">
    <rect x="0" y="-6" width="10" height="10" rx="2" fill="#721C24" />
    <text x="14" y="2">Sales (RM)</text>
  </g>
  ${gridLines.join('\n  ')}
  ${barsSvg.join('\n  ')}
</svg>`.trim()
}

/**
 * Generates a secondary SVG chart:
 * - For All Outlets consolidated view: Outlet Sales Comparison Horizontal Bar Chart
 * - For Single Outlet (Weekly/Monthly/Yearly): Traffic vs Transactions Dual Bar Chart
 */
export function buildSecondarySalesChartSvg(report: SalesReportPayload): string {
  const width = 760
  const { outlet_breakdown, chart_series, branch_scope, report_type } = report

  if (branch_scope.branch_id === 'all' && outlet_breakdown.length > 0) {
    const rowH = 44
    const height = Math.max(150, 56 + outlet_breakdown.length * rowH)
    const maxVal = Math.max(100, ...outlet_breakdown.map((o) => o.sales))
    const barStartX = 210
    const maxBarW = width - barStartX - 135

    const rowsSvg = outlet_breakdown
      .map((o: SalesOutletBreakdown, idx: number) => {
        const y = 48 + idx * rowH
        const salesW = Math.max(4, (o.sales / maxVal) * maxBarW)
        return `
        <text x="20" y="${y + 13}" font-size="11.5" font-weight="700" fill="#000000">${escXml(o.branch_name)}</text>
        <text x="20" y="${y + 27}" font-size="9.5" fill="#524B4C">${escXml(
          `${formatNumber(o.transactions)} tx · ${formatNumber(o.traffic)} traffic (${o.conversion_rate.toFixed(1)}%)`
        )}</text>
        <rect x="${barStartX}" y="${y + 4}" width="${maxBarW}" height="18" rx="5" fill="#F5F2F2" />
        <rect x="${barStartX}" y="${y + 4}" width="${salesW.toFixed(1)}" height="18" rx="5" fill="${
          idx % 2 === 0 ? '#721C24' : '#9E2A35'
        }" />
        <text x="${width - 16}" y="${y + 17}" text-anchor="end" font-size="11" font-weight="700" fill="#721C24">${escXml(
          formatRM(o.sales)
        )}</text>`
      })
      .join('\n')

    return `
<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;display:block;font-family:Inter,-apple-system,sans-serif;">
  <rect x="0" y="0" width="${width}" height="${height}" rx="12" fill="#FFFFFF" stroke="#E8E1D6" stroke-width="1" />
  <text x="20" y="26" font-size="12.5" font-weight="700" fill="#000000">Outlet Sales Performance Comparison</text>
  ${rowsSvg}
</svg>`.trim()
  }

  if (report_type === 'daily' || chart_series.length === 0) {
    return ''
  }

  // Single outlet Traffic vs Transactions grouped bar chart
  const height = 220
  const padL = 56
  const padR = 20
  const padT = 36
  const padB = 42
  const plotW = width - padL - padR
  const plotH = height - padT - padB

  const maxCount = Math.max(10, ...chart_series.map((p) => Math.max(p.traffic, p.transactions)))
  const yMax = Math.ceil((maxCount * 1.15) / 10) * 10
  const slotW = plotW / chart_series.length
  const singleBarW = Math.max(4, Math.min(18, slotW * 0.34))

  const gridLines: string[] = []
  for (let i = 0; i <= 3; i++) {
    const val = Math.round((yMax / 3) * i)
    const y = padT + plotH - (plotH * i) / 3
    gridLines.push(
      `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(
        1
      )}" stroke="${i === 0 ? '#C7BDC0' : '#F1ECE3'}" stroke-width="1" />`
    )
    gridLines.push(
      `<text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#524B4C">${val}</text>`
    )
  }

  const groupBars = chart_series
    .map((pt, idx) => {
      const cx = padL + slotW * idx + slotW / 2
      const tH = Math.max(0, (pt.traffic / yMax) * plotH)
      const txH = Math.max(0, (pt.transactions / yMax) * plotH)
      const tY = padT + plotH - tH
      const txY = padT + plotH - txH
      const showLabel =
        chart_series.length <= 16 || idx % 2 === 0 || idx === chart_series.length - 1

      return `
      <rect x="${(cx - singleBarW - 1).toFixed(1)}" y="${tY.toFixed(1)}" width="${singleBarW.toFixed(
        1
      )}" height="${tH.toFixed(1)}" rx="2.5" fill="#D4AF37" />
      <rect x="${(cx + 1).toFixed(1)}" y="${txY.toFixed(1)}" width="${singleBarW.toFixed(
        1
      )}" height="${txH.toFixed(1)}" rx="2.5" fill="#721C24" />
      ${
        showLabel
          ? `<text x="${cx.toFixed(1)}" y="${height - 15}" text-anchor="middle" font-size="9.5" font-weight="600" fill="#4A4243">${escXml(
              pt.label
            )}</text>`
          : ''
      }`
    })
    .join('')

  return `
<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;display:block;font-family:Inter,-apple-system,sans-serif;">
  <rect x="0" y="0" width="${width}" height="${height}" rx="12" fill="#FFFFFF" stroke="#E8E1D6" stroke-width="1" />
  <text x="20" y="22" font-size="12" font-weight="700" fill="#000000">Footfall Traffic vs Paying Transactions</text>
  <g transform="translate(${width - 235}, 15)" font-size="10" fill="#4A4243">
    <rect x="0" y="-6" width="10" height="10" rx="2" fill="#D4AF37" />
    <text x="14" y="2">Traffic (Visitors)</text>
    <rect x="115" y="-6" width="10" height="10" rx="2" fill="#721C24" />
    <text x="129" y="2">Transactions</text>
  </g>
  ${gridLines.join('\n  ')}
  ${groupBars}
</svg>`.trim()
}
