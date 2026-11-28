import ReactECharts from 'echarts-for-react'
import type { HistoryRow } from '../types'
import { chartTheme } from './theme'

export default function FwiChart({ rows, days, factors = false }: {
  rows: HistoryRow[]; days: number | 'all'; factors?: boolean
}) {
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

  const option = {
    ...chartTheme,
    grid: { ...chartTheme.grid, bottom: 40 },
    legend: {
      data: factors
        ? ['FWI', '趋势结构', '市场广度', '现货资金', '杠杆风险', '情绪估值']
        : ['FWI 周期温度', 'CM 动能', 'FRI 风险'],
      textStyle: { color: '#7A8899', fontSize: 10 }, top: 0, itemWidth: 12, itemHeight: 8,
    },
    xAxis: { type: 'category', data: dates, boundaryGap: false, axisLine: chartTheme.axisLine,
      axisLabel: { color: '#7A8899', fontSize: 10 }, splitLine: { show: false } },
    yAxis: { type: 'value', min: factors ? 0 : -100, max: 100,
      axisLine: { show: false }, axisLabel: { color: '#7A8899', fontSize: 10 }, splitLine: chartTheme.splitLine },
    series: factors
      ? [
          { name: 'FWI', type: 'line', data: series.fwi, smooth: true, symbol: 'none', lineStyle: { width: 3, color: '#16A085' },
            areaStyle: { color: 'rgba(22,160,133,0.10)' }, z: 10 },
          ...(['trend', 'breadth', 'spot_flow', 'leverage', 'valuation'] as const).map((k, i) => ({
            name: ['趋势结构', '市场广度', '现货资金', '杠杆风险', '情绪估值'][i],
            type: 'line', data: series[k], smooth: true, symbol: 'none', lineStyle: { width: 1.2, opacity: 0.75 },
          })),
        ]
      : [
          { name: 'FWI 周期温度', type: 'line', data: series.fwi, smooth: true, symbol: 'none',
            lineStyle: { width: 2.5, color: '#16A085' }, areaStyle: { color: 'rgba(22,160,133,0.10)' }, z: 10 },
          { name: 'CM 动能', type: 'line', data: series.cm, smooth: true, symbol: 'none', lineStyle: { width: 1.3, color: '#4A90D9' } },
          { name: 'FRI 风险', type: 'line', data: series.fri, smooth: true, symbol: 'none', lineStyle: { width: 1.3, color: '#E05A5A' } },
        ],
  }
  return <ReactECharts option={option} style={{ height: 340 }} notMerge lazyUpdate />
}
