import ReactECharts from 'echarts-for-react'
import type { AttributionWindow } from '../types'
import { chartTheme } from './theme'
import { useChartTheme } from './useChartTheme'

/**
 * Floating waterfall of factor contributions to the FWI change.
 *
 * ECharts stacks positive and negative values into separate groups, so a
 * negative bar drawn as an absolute height would wrongly appear ABOVE zero.
 * Here every stacked bar is made non-negative by applying a constant vertical
 * offset (minY); the y-axis labels are mapped back to real FWI-change values.
 * Negative contributions therefore render BELOW zero in red, positive ones
 * ABOVE zero in green, with the exact numeric contribution as the label.
 */
export default function WaterfallChart({ window, height = 320 }: { window: AttributionWindow; height?: number }) {
  const c = useChartTheme()
  const up = c.up
  const down = c.risk
  type Item = { name: string; from: number; to: number; color: string; label: string; negative: boolean }

  const items: Item[] = []
  let running = 0
  items.push({ name: '起始', from: 0, to: 0, color: '#3A4A5C', label: '0', negative: false })
  for (const f of window.factors) {
    const d = f.total
    const to = running + d
    items.push({
      name: f.name,
      from: Math.min(running, to),
      to: Math.max(running, to),
      color: d >= 0 ? up : down,
      label: `${d > 0 ? '+' : ''}${d.toFixed(2)}`,
      negative: d < 0,
    })
    running = to
  }
  const delta = window.published_delta
  items.push({
    name: '结束',
    from: Math.min(0, delta),
    to: Math.max(0, delta),
    color: delta >= 0 ? up : down,
    label: `${delta > 0 ? '+' : ''}${delta.toFixed(2)}`,
    negative: delta < 0,
  })

  const values = items.flatMap((i) => [i.from, i.to])
  const minY = Math.min(0, ...values) - 0.8
  const span = Math.max(0, ...values) + 0.8 - minY
  const labels = items.map((i) => i.name)
  const placeholder = items.map((i) => i.from - minY)
  const heights = items.map((i) => Math.max(i.to - i.from, 0.02))

  const option = {
    ...chartTheme,
    grid: { ...chartTheme.grid, left: 52, bottom: 52 },
    tooltip: {
      ...chartTheme.tooltip, backgroundColor: c.tooltipBg, borderColor: c.line,
      textStyle: { color: c.text, fontSize: 11 },
      trigger: 'axis' as const, axisPointer: { type: 'shadow' as const },
      formatter: (params: unknown) => {
        const arr = params as { dataIndex: number }[]
        const i = arr[0]?.dataIndex ?? 0
        return `${labels[i]}<br/>贡献 ${items[i]?.label ?? '—'}`
      },
    },
    xAxis: {
      type: 'category', data: labels, axisLine: { lineStyle: { color: c.line } },
      axisLabel: { color: c.axis, fontSize: 10, interval: 0, rotate: labels.length > 6 ? 22 : 0 },
      splitLine: { show: false },
    },
    yAxis: {
      type: 'value', min: 0, max: span, axisLine: { show: false },
      axisLabel: {
        color: c.axis, fontSize: 10,
        formatter: (v: number) => (v + minY).toFixed(1),
      },
      splitLine: { lineStyle: { color: c.split, type: 'dashed' as const } },
      name: 'FWI 变化', nameTextStyle: { color: c.axis, fontSize: 10 },
    },
    series: [
      {
        name: 'placeholder', type: 'bar', stack: 'wf', silent: true,
        itemStyle: { color: 'transparent' }, data: placeholder, barWidth: '48%',
      },
      {
        name: '贡献', type: 'bar', stack: 'wf', barWidth: '48%',
        data: items.map((it, i) => ({
          value: heights[i],
          itemStyle: { color: it.color, borderRadius: [2, 2, 0, 0] as [number, number, number, number] },
          label: it.negative ? { position: 'bottom' as const } : undefined,
        })),
        label: {
          show: true, position: 'top' as const, color: c.text, fontSize: 10,
          fontFamily: 'JetBrains Mono, monospace',
          formatter: (p: { dataIndex: number }) => items[p.dataIndex]?.label ?? '',
        },
      },
    ],
  }
  return <ReactECharts option={option} style={{ height }} notMerge lazyUpdate />
}
