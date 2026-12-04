import ReactECharts from 'echarts-for-react'
import type { FactorKey, HistoryRow, MarketEvent } from '../types'
import { chartTheme } from './theme'
import { useChartTheme } from './useChartTheme'

const FACTOR_META: { key: FactorKey; cn: string; color: string }[] = [
  { key: 'trend', cn: '趋势结构', color: '#4B9EFF' },
  { key: 'breadth', cn: '市场广度', color: '#16C7A0' },
  { key: 'spot_flow', cn: '现货资金', color: '#F0AD4E' },
  { key: 'leverage', cn: '杠杆风险', color: '#8B7FC7' },
  { key: 'valuation', cn: '情绪估值', color: '#EF6268' },
]

export default function FwiChart({ rows, days, factors = false, factorKeys, events = [], showEvents = false, highlight, height = 320 }: {
  rows: HistoryRow[]; days: number | 'all'; factors?: boolean
  factorKeys?: FactorKey[]; events?: MarketEvent[]; showEvents?: boolean; highlight?: string; height?: number
}) {
  const c = useChartTheme()
  const useRows = days === 'all' ? rows : rows.slice(-days)
  const dates = useRows.map((r) => r.date)
  const factorsOn = factors || (factorKeys?.length ?? 0) > 0
  const shownFactors = factorKeys ? FACTOR_META.filter((f) => factorKeys.includes(f.key)) : FACTOR_META

  const fwi = useRows.map((r) => r.fwi)
  const cm = useRows.map((r) => r.cm)
  const fri = useRows.map((r) => r.fri)

  const visibleEvents = showEvents
    ? events.filter((e) => e.in_index_history && e.nearest_date && dates.includes(e.nearest_date))
    : []
  const highlightActive = !!highlight && dates.includes(highlight)
  const markLineData = [
    ...visibleEvents.map((e) => ({ xAxis: e.nearest_date as string, name: e.title })),
    ...(highlightActive ? [{ xAxis: highlight as string, name: '选中日期' }] : []),
  ]
  const markLine = markLineData.length ? {
    silent: true, symbol: 'none',
    label: { show: false },
    lineStyle: { color: '#E8B15A', type: 'dashed' as const, width: 1, opacity: 0.6 },
    data: markLineData,
  } : undefined

  const areaGradient = {
    type: 'linear' as const, x: 0, y: 0, x2: 0, y2: 1,
    colorStops: [
      { offset: 0, color: 'rgba(22,199,160,0.14)' },
      { offset: 1, color: 'rgba(22,199,160,0.00)' },
    ],
  }

  const axisCommon = {
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: { color: c.axis, fontSize: 10, fontFamily: 'JetBrains Mono, monospace' },
    splitLine: { lineStyle: { color: c.split, type: 'dashed' as const, opacity: 0.55 } },
  }

  const legendNames = factorsOn
    ? ['FWI 参考', ...shownFactors.map((f) => f.cn)]
    : ['FWI 周期温度', 'CM 动能', 'FRI 风险']

  const option = {
    ...chartTheme,
    animationDuration: 500,
    grid: { left: 38, right: factorsOn ? 18 : 40, top: 38, bottom: 30 },
    legend: {
      data: legendNames,
      selected: factorsOn ? undefined : { 'CM 动能': false, 'FRI 风险': false },
      textStyle: { color: c.axis, fontSize: 10 },
      top: 2, left: 'center',
      itemWidth: 10, itemHeight: 5, itemGap: 16, icon: 'roundRect',
    },
    tooltip: {
      ...chartTheme.tooltip,
      backgroundColor: c.tooltipBg, borderColor: c.line,
      textStyle: { color: c.text, fontSize: 11 }, trigger: 'axis' as const,
      axisPointer: { type: 'line' as const, lineStyle: { color: c.line, type: 'dashed' as const } },
    },
    dataZoom: [{ type: 'inside' as const, xAxisIndex: 0, filterMode: 'none' as const }],
    xAxis: {
      type: 'category', data: dates, boundaryGap: false,
      axisLine: { show: false }, axisTick: { show: false },
      axisLabel: { color: c.axis, fontSize: 10, hideOverlap: true, margin: 10 },
      splitLine: { show: false },
    },
    yAxis: factorsOn
      ? [{ type: 'value', min: 0, max: 100, ...axisCommon }]
      : [
          { type: 'value', min: 0, max: 100, ...axisCommon },
          { type: 'value', min: -100, max: 100, ...axisCommon, axisLabel: { show: false }, splitLine: { show: false } },
        ],
    series: factorsOn
      ? [
          {
            // FWI acts as the reference line here, so the factor stays the subject.
            name: 'FWI 参考', type: 'line', data: fwi, smooth: true, symbol: 'none',
            lineStyle: { width: 2, color: c.text, opacity: 0.34 }, itemStyle: { color: c.text },
            z: 5, markLine,
          },
          ...shownFactors.map((f) => ({
            name: f.cn,
            type: 'line',
            data: useRows.map((r) => r[f.key] ?? null),
            smooth: true, symbol: 'none',
            lineStyle: { width: 1.6, opacity: 0.95, color: f.color },
            itemStyle: { color: f.color },
            z: 10,
          })),
        ]
      : [
          {
            name: 'FWI 周期温度', type: 'line', data: fwi, smooth: true, symbol: 'none',
            lineStyle: { width: 2.4, color: '#16C7A0' }, itemStyle: { color: '#16C7A0' },
            areaStyle: { color: areaGradient }, z: 10, markLine,
          },
          {
            name: 'CM 动能', type: 'line', data: cm, smooth: true, symbol: 'none',
            yAxisIndex: 1, lineStyle: { width: 1, color: c.neutral, opacity: 0.38 }, itemStyle: { color: c.neutral },
          },
          {
            name: 'FRI 风险', type: 'line', data: fri, smooth: true, symbol: 'none',
            yAxisIndex: 0, lineStyle: { width: 1, color: c.risk, opacity: 0.35 }, itemStyle: { color: c.risk },
          },
        ],
  }
  return <ReactECharts option={option} style={{ height }} notMerge lazyUpdate />
}
