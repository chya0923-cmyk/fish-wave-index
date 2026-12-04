/** Read a chart colour from CSS variables so it follows dark/light theme. */
function cssVar(name: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return v || fallback
}

export function chartColors() {
  return {
    axis: cssVar('--chart-axis', '#5F7185'),
    line: cssVar('--chart-line', '#1E2B3A'),
    split: cssVar('--chart-split', '#16212D'),
    text: cssVar('--chart-text', '#D7E0EA'),
    tooltipBg: `rgb(${cssVar('--c-panel', '17 25 35')})`,
    up: `rgb(${cssVar('--c-up', '22 199 160')})`,
    risk: `rgb(${cssVar('--c-risk', '239 98 104')})`,
    neutral: `rgb(${cssVar('--c-neutral', '75 158 255')})`,
  }
}

/** Static fallback theme; charts re-read colours on theme change. */
export const chartTheme = {
  backgroundColor: 'transparent',
  textStyle: { color: cssVar('--chart-axis', '#5F7185'), fontFamily: 'Inter, PingFang SC, sans-serif', fontSize: 11 },
  grid: { left: 44, right: 18, top: 30, bottom: 30 },
  tooltip: {
    trigger: 'axis' as const,
    backgroundColor: `rgb(${cssVar('--c-panel', '17 25 35')})`,
    borderColor: cssVar('--chart-line', '#1E2B3A'),
    borderWidth: 1,
    padding: [8, 12],
    textStyle: { color: cssVar('--chart-text', '#D7E0EA'), fontSize: 11 },
    extraCssText: 'border-radius:10px;box-shadow:0 12px 30px -16px rgba(0,0,0,.55);',
  },
  axisLine: { lineStyle: { color: cssVar('--chart-line', '#1E2B3A') } },
  splitLine: { lineStyle: { color: cssVar('--chart-split', '#16212D'), type: 'dashed' as const } },
  colors: ['#16C7A0', '#EF6268', '#4B9EFF', '#F0AD4E', '#8B7FC7'],
}

/** Very light banding behind the FWI line for the five stages. */
export const stageAreas = [
  { yAxis: 20, style: { fill: 'rgba(75,158,255,0.03)' } },
  { yAxis: 40, style: { fill: 'rgba(75,158,255,0.025)' } },
  { yAxis: 60, style: { fill: 'rgba(22,199,160,0.03)' } },
  { yAxis: 80, style: { fill: 'rgba(239,98,104,0.04)' } },
]
