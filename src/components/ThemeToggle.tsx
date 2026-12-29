import { MoonIcon, SunIcon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { currentTheme, setTheme } from '@/lib/theme'
import { es } from '@/strings/es'

/** Switches between light and dark. Its label says what a click will do. */
export function ThemeToggle() {
  const [theme, setShown] = useState(currentTheme)
  const next = theme === 'dark' ? 'light' : 'dark'
  const label = next === 'dark' ? es.theme.useDark : es.theme.useLight

  return (
    <Button
      variant="outline"
      size="icon"
      aria-label={label}
      title={label}
      onClick={() => {
        setTheme(next)
        setShown(next)
      }}
    >
      {next === 'dark' ? <MoonIcon aria-hidden="true" /> : <SunIcon aria-hidden="true" />}
    </Button>
  )
}
