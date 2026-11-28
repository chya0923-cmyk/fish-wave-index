import ReactECharts from 'echarts-for-react'
import { chartTheme } from './theme'
import { useChartTheme } from './useChartTheme'

export default function BarChart({ categories, values, color, height = 300, name = '' }: {
  categories: string[]; values: (number | null)[]; color?: string; height?: number; name?: string
}) {
  const c = useChartTheme()
  const barColor = color ?? c.up
  const option = {
    ...chartTheme,
    grid: { ...chartTheme.grid, bottom: 48 },
    xAxis: { type: 'category', data: categories, axisLine: { lineStyle: { color: c.line } },
      axisLabel: { color: c.axis, fontSize: 10, interval: 0, rotate: categories.length > 10 ? 40 : 0 } },
    yAxis: { type: 'value', axisLine: { show: false }, axisLabel: { color: c.axis, fontSize: 10 },
      splitLine: { lineStyle: { color: c.split, type: 'dashed' as const } } },
    series: [{ name, type: 'bar', data: values, itemStyle: { color: barColor, borderRadius: [2, 2, 0, 0] }, barMaxWidth: 28 }],
    tooltip: { ...chartTheme.tooltip, backgroundColor: c.tooltipBg, borderColor: c.line,
      textStyle: { color: c.text, fontSize: 11 }, valueFormatter: (v: number) => `${v}%` },
  }
  return <ReactECharts option={option} style={{ height }} notMerge lazyUpdate />
}
