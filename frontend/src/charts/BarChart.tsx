import ReactECharts from 'echarts-for-react'
import { chartTheme } from './theme'
import { useChartTheme } from './useChartTheme'

export default function BarChart({ categories, values, color, height = 300, name = '' }: {
  categories: string[]; values: (number | null)[]; color?: string; height?: number; name?: string
}) {
  const c = useChartTheme()
  const barColor = color ?? c.up
  // On a phone 20 rotated labels do not fit — show every other one instead.
  const narrow = typeof window !== 'undefined' && window.innerWidth < 480

  const option = {
    ...chartTheme,
    animationDuration: 500,
    grid: { left: 38, right: 16, top: 20, bottom: 54 },
    xAxis: {
      type: 'category', data: categories,
      axisLine: { show: false }, axisTick: { show: false },
      axisLabel: {
        color: c.axis, fontSize: 9.5, hideOverlap: true,
        interval: narrow && categories.length > 10 ? 1 : 0,
        rotate: categories.length > 9 ? 45 : 0, margin: 10,
      },
    },
    yAxis: {
      type: 'value', axisLine: { show: false }, axisTick: { show: false },
      axisLabel: { color: c.axis, fontSize: 9.5, fontFamily: 'JetBrains Mono, monospace' },
      splitLine: { lineStyle: { color: c.split, type: 'dashed' as const, opacity: 0.55 } },
    },
    series: [{
      name, type: 'bar', barMaxWidth: 22,
      data: values.map((v) => ({
        value: v,
        itemStyle: {
          color: v === null ? c.line : v >= 0 ? barColor : c.risk,
          borderRadius: (v ?? 0) >= 0 ? [3, 3, 0, 0] : [0, 0, 3, 3],
        },
      })),
    }],
    tooltip: {
      ...chartTheme.tooltip, backgroundColor: c.tooltipBg, borderColor: c.line,
      textStyle: { color: c.text, fontSize: 11 }, trigger: 'axis' as const,
      axisPointer: { type: 'shadow' as const, shadowStyle: { color: 'rgba(127,127,127,0.06)' } },
      valueFormatter: (v: number) => `${v}%`,
    },
  }
  return <ReactECharts option={option} style={{ height }} notMerge lazyUpdate />
}
