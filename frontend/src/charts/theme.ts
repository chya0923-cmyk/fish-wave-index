/** Read a chart colour from CSS variables so it follows dark/light theme. */
function cssVar(name: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return v || fallback
}

export function chartColors() {
  return {
    axis: cssVar('--chart-axis', '#7A8899'),
    line: cssVar('--chart-line', '#1E2937'),
    split: cssVar('--chart-split', '#18212D'),
    text: cssVar('--chart-text', '#E2E8F0'),
    tooltipBg: cssVar('--c-panel', '18 25 35').split(' ').length === 3
      ? `rgb(${cssVar('--c-panel', '18 25 35')})` : '#121923',
    up: `rgb(${cssVar('--c-up', '22 160 133')})`,
    risk: `rgb(${cssVar('--c-risk', '224 90 90')})`,
    neutral: `rgb(${cssVar('--c-neutral', '74 144 217')})`,
  }
}

/** Static fallback theme; charts re-read colours on theme change. */
export const chartTheme = {
  backgroundColor: 'transparent',
  textStyle: { color: cssVar('--chart-axis', '#7A8899'), fontFamily: 'Inter, PingFang SC, sans-serif', fontSize: 11 },
  grid: { left: 44, right: 18, top: 24, bottom: 30 },
  tooltip: {
    trigger: 'axis' as const,
    backgroundColor: `rgb(${cssVar('--c-panel', '18 25 35')})`,
    borderColor: cssVar('--chart-line', '#1E2937'),
    textStyle: { color: cssVar('--chart-text', '#E2E8F0'), fontSize: 11 },
  },
  axisLine: { lineStyle: { color: cssVar('--chart-line', '#1E2937') } },
  splitLine: { lineStyle: { color: cssVar('--chart-split', '#18212D'), type: 'dashed' as const } },
  colors: ['#16A085', '#E05A5A', '#4A90D9', '#D4A24C', '#8B7FC7'],
}

export const stageAreas = [
  { yAxis: 20, style: { fill: 'rgba(74,144,217,0.04)' } },
  { yAxis: 40, style: { fill: 'rgba(74,144,217,0.03)' } },
  { yAxis: 60, style: { fill: 'rgba(22,160,133,0.04)' } },
  { yAxis: 80, style: { fill: 'rgba(224,90,90,0.05)' } },
]
