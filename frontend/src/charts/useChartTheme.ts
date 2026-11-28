import { useEffect, useState } from 'react'
import { chartColors } from './theme'

type ChartColors = ReturnType<typeof chartColors>

/** Re-read CSS-variable chart colours whenever the theme is toggled. */
export function useChartTheme(): ChartColors {
  const [colors, setColors] = useState<ChartColors>(() => chartColors())
  useEffect(() => {
    const refresh = () => setColors(chartColors())
    window.addEventListener('fwi-themechange', refresh)
    return () => window.removeEventListener('fwi-themechange', refresh)
  }, [])
  return colors
}
