import { t } from '@/i18n'
import { Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'

const THEME_KEY = 'product-knowledge.theme'

function applyTheme(dark: boolean) {
  const root = document.documentElement
  root.classList.toggle('dark', dark)
  const background = getComputedStyle(root).getPropertyValue('--background').trim()
  if (background) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background)
}

export default function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  useEffect(() => {
    applyTheme(dark)
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    function sync() {
      try {
        const saved = localStorage.getItem(THEME_KEY)
        setDark(saved === 'dark' || (saved !== 'light' && media.matches))
      } catch {}
    }
    function syncStorage(event: StorageEvent) {
      if (event.key === THEME_KEY || event.key === null) sync()
    }
    media.addEventListener('change', sync)
    window.addEventListener('storage', syncStorage)
    return () => {
      media.removeEventListener('change', sync)
      window.removeEventListener('storage', syncStorage)
    }
  }, [dark])

  const label = dark ? t('Gunakan mode terang') : t('Gunakan mode gelap')
  return (
    <Button variant="ghost" size="icon" className="icon-control" type="button" aria-label={label} title={label}
      onClick={() => {
        try { localStorage.setItem(THEME_KEY, dark ? 'light' : 'dark') } catch {}
        setDark(!dark)
      }}>
      {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
    </Button>
  )
}
