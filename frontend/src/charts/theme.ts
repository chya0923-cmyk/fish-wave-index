export const chartTheme = {
  backgroundColor: 'transparent',
  textStyle: { color: '#7A8899', fontFamily: 'Inter, PingFang SC, sans-serif', fontSize: 11 },
  grid: { left: 44, right: 18, top: 24, bottom: 30 },
  tooltip: {
    trigger: 'axis' as const,
    backgroundColor: '#121923',
    borderColor: '#1E2937',
    textStyle: { color: '#E2E8F0', fontSize: 11 },
  },
  axisLine: { lineStyle: { color: '#1E2937' } },
  splitLine: { lineStyle: { color: '#18212D', type: 'dashed' as const } },
  colors: ['#16A085', '#E05A5A', '#4A90D9', '#D4A24C', '#8B7FC7'],
}

export const stageAreas = [
  { yAxis: 20, style: { fill: 'rgba(74,144,217,0.04)' } },
  { yAxis: 40, style: { fill: 'rgba(74,144,217,0.03)' } },
  { yAxis: 60, style: { fill: 'rgba(22,160,133,0.04)' } },
  { yAxis: 80, style: { fill: 'rgba(224,90,90,0.05)' } },
]
