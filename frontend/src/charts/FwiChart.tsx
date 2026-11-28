import ReactECharts from 'echarts-for-react'
import type { HistoryRow, MarketEvent } from '../types'
import { chartTheme } from './theme'
import { useChartTheme } from './useChartTheme'

const STAGE_MARK = [
  { yAxis: 0, y2: 20, color: 'rgba(47,93,138,0.05)' },
  { yAxis: 20, y2: 40, color: 'rgba(74,144,217,0.05)' },
  { yAxis: 40, y2: 60, color: 'rgba(22,160,133,0.05)' },
  { yAxis: 60, y2: 80, color: 'rgba(47,181,122,0.05)' },
  { yAxis: 80, y2: 100, color: 'rgba(224,90,90,0.06)' },
]

export default function FwiChart({ rows, days, factors = false, events = [], showEvents = false, height = 340 }: {
  rows: HistoryRow[]; days: number | 'all'; factors?: boolean
  events?: MarketEvent[]; showEvents?: boolean; height?: number
}) {
  const c = useChartTheme()
  const useRows = days === 'all' ? rows : rows.slice(-days)
  const dates = useRows.map((r) => r.date)
  const series: Record<string, (number | null)[]> = {
    fwi: useRows.map((r) => r.fwi),
    cm: useRows.map((r) => r.cm),
    fri: useRows.map((r) => r.fri),
  }
  if (factors) {
    for (const k of ['trend', 'breadth', 'spot_flow', 'leverage', 'valuation'] as const) {
      series[k] = useRows.map((r) => r[k] ?? null)
    }
  }

  const visibleEvents = showEvents
    ? events.filter((e) => e.in_index_history && e.nearest_date && dates.includes(e.nearest_date))
    : []
  const markLine = visibleEvents.length ? {
    silent: true, symbol: 'none',
    label: { show: false },
    lineStyle: { color: '#D4A24C', type: 'dashed' as const, width: 1, opacity: 0.65 },
    data: visibleEvents.map((e) => ({ xAxis: e.nearest_date as string, name: e.title })),
  } : undefined
  const markArea = !factors ? {
    silent: true,
    data: STAGE_MARK.map((m) => [{ yAxis: m.yAxis, itemStyle: { color: m.color } }, { yAxis: m.y2 }]),
  } : undefined

  const option = {
    ...chartTheme,
    grid: { ...chartTheme.grid, bottom: 40 },
    legend: {
      data: factors
        ? ['FWI', '趋势结构', '市场广度', '现货资金', '杠杆风险', '情绪估值']
        : ['FWI 周期温度', 'CM 动能', 'FRI 风险'],
      textStyle: { color: c.axis, fontSize: 10 }, top: 0, itemWidth: 12, itemHeight: 8,
    },
    tooltip: { ...chartTheme.tooltip, backgroundColor: c.tooltipBg, borderColor: c.line,
      textStyle: { color: c.text, fontSize: 11 }, trigger: 'axis' as const },
    dataZoom: [{ type: 'inside' as const, xAxisIndex: 0, filterMode: 'none' as const }],
    xAxis: { type: 'category', data: dates, boundaryGap: false, axisLine: { lineStyle: { color: c.line } },
      axisLabel: { color: c.axis, fontSize: 10 }, splitLine: { show: false } },
    yAxis: { type: 'value', min: factors ? 0 : -100, max: 100,
      axisLine: { show: false }, axisLabel: { color: c.axis, fontSize: 10 },
      splitLine: { lineStyle: { color: c.split, type: 'dashed' as const } } },
    series: factors
      ? [
          { name: 'FWI', type: 'line', data: series.fwi, smooth: true, symbol: 'none', lineStyle: { width: 3, color: '#16A085' },
            areaStyle: { color: 'rgba(22,160,133,0.10)' }, z: 10, markLine },
          ...(['trend', 'breadth', 'spot_flow', 'leverage', 'valuation'] as const).map((k, i) => ({
            name: ['趋势结构', '市场广度', '现货资金', '杠杆风险', '情绪估值'][i],
            type: 'line', data: series[k], smooth: true, symbol: 'none',
            lineStyle: { width: 1.2, opacity: 0.75, color: ['#4A90D9', '#16A085', '#D4A24C', '#8B7FC7', '#E05A5A'][i] },
          })),
        ]
      : [
          { name: 'FWI 周期温度', type: 'line', data: series.fwi, smooth: true, symbol: 'none',
            lineStyle: { width: 2.5, color: '#16A085' }, areaStyle: { color: 'rgba(22,160,133,0.10)' },
            z: 10, markLine, markArea },
          { name: 'CM 动能', type: 'line', data: series.cm, smooth: true, symbol: 'none', lineStyle: { width: 1.3, color: c.neutral } },
          { name: 'FRI 风险', type: 'line', data: series.fri, smooth: true, symbol: 'none', lineStyle: { width: 1.3, color: c.risk } },
        ],
  }
  return <ReactECharts option={option} style={{ height }} notMerge lazyUpdate />
}
