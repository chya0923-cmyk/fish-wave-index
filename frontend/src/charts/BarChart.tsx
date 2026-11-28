import ReactECharts from 'echarts-for-react'
import { chartTheme } from './theme'

export default function BarChart({ categories, values, color = '#16A085', height = 300, name = '' }: {
  categories: string[]; values: (number | null)[]; color?: string; height?: number; name?: string
}) {
  const option = {
    ...chartTheme,
    grid: { ...chartTheme.grid, bottom: 48 },
    xAxis: { type: 'category', data: categories, axisLine: chartTheme.axisLine,
      axisLabel: { color: '#7A8899', fontSize: 10, interval: 0, rotate: categories.length > 10 ? 40 : 0 } },
    yAxis: { type: 'value', axisLine: { show: false }, axisLabel: { color: '#7A8899', fontSize: 10 }, splitLine: chartTheme.splitLine },
    series: [{ name, type: 'bar', data: values, itemStyle: { color, borderRadius: [2, 2, 0, 0] }, barMaxWidth: 28 }],
    tooltip: { ...chartTheme.tooltip, valueFormatter: (v: number) => `${v}%` },
  }
  return <ReactECharts option={option} style={{ height }} notMerge lazyUpdate />
}
