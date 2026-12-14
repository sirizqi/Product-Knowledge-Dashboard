import { Check, Globe } from 'lucide-react'
import { useState } from 'react'
import { languages, setLocale, t, useLocale } from '@/i18n'
import type { Locale } from '@/i18n'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

export default function LanguagePicker() {
  const locale = useLocale()
  const [failed, setFailed] = useState(false)
  const label = t('Bahasa tampilan')
  const code = locale === 'zh-CN' ? '中文' : locale.toUpperCase()

  async function choose(next: Locale) {
    setFailed(false)
    try {
      await setLocale(next)
    } catch {
      setFailed(true)
    }
  }

  return (
    <div className="language-control">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" className="language-picker icon-control" title={label}>
            <Globe aria-hidden="true" />
            <span className="sr-only">{label}</span>
            <span>{code}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" aria-label={label}>
          {(Object.entries(languages) as [Locale, string][]).map(([code, name]) => (
            <DropdownMenuItem key={code} className="language-option" lang={code} data-selected={code === locale}
              aria-current={code === locale ? 'true' : undefined} onSelect={() => void choose(code)}>
              <span>{name}</span>
              {code === locale && <Check aria-hidden="true" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {failed && <p className="language-error" role="alert">{t('Bahasa belum bisa dimuat. Coba lagi.')}</p>}
    </div>
  )
}
