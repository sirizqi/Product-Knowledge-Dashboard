import { t } from '@/i18n'
import { useEffect, useRef, useState } from 'react'
import { api } from '@/api'
import type { Branding } from '@/api'

const fallbackBrand: Branding = {
  name: 'LokaAI', icon_url: null, browser_title: null, favicon_url: null,
  sidebar_title: null, sidebar_description: null,
}
const fallbackIcon = '/branding/loka-icon.svg'
export const defaultBrandDescription = 'Asisten pengetahuan workspace'

function safeIcon(value: string | null) {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null
  } catch {
    return null
  }
}

export function useBranding() {
  const [branding, setBranding] = useState<Branding>(fallbackBrand)
  const [assistantName, setAssistantName] = useState(fallbackBrand.name)
  const pending = useRef<AbortController | null>(null)
  const browserTitle = branding.browser_title || branding.name
  const faviconUrl = safeIcon(branding.favicon_url || branding.icon_url)

  useEffect(() => {
    function refresh() {
      pending.current?.abort()
      const controller = new AbortController()
      pending.current = controller
      void api.settings(controller.signal).then(({ assistant_name, ...brand }) => {
        if (controller.signal.aborted) return
        if (assistant_name) setAssistantName(assistant_name)
        setBranding(brand)
      }).catch(() => {})
    }

    refresh()
    window.addEventListener('focus', refresh)
    return () => {
      pending.current?.abort()
      window.removeEventListener('focus', refresh)
    }
  }, [])

  useEffect(() => {
    document.title = browserTitle
  }, [browserTitle])

  useEffect(() => {
    if (!faviconUrl) return
    const defaults = document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]')
    const favicon = document.createElement('link')
    favicon.rel = 'icon'
    favicon.href = faviconUrl
    const image = new Image()
    image.referrerPolicy = 'no-referrer'
    image.onload = () => {
      defaults.forEach((icon) => icon.removeAttribute('rel'))
      document.head.append(favicon)
    }
    image.src = faviconUrl
    return () => {
      image.onload = null
      favicon.remove()
      defaults.forEach((icon) => { icon.rel = 'icon' })
    }
  }, [faviconUrl])

  function saveBranding(updated: Branding) {
    pending.current?.abort()
    setBranding(updated)
  }

  return [branding, saveBranding, assistantName] as const
}

export function Brand({ branding, sidebar = false }: { branding: Branding; sidebar?: boolean }) {
  const url = safeIcon(branding.icon_url)
  const [failed, setFailed] = useState<string | null>(null)
  const customIcon = url === failed ? null : url
  const name = (sidebar ? branding.sidebar_title : null) ?? branding.name
  const description = (sidebar ? branding.sidebar_description : null) ?? t(defaultBrandDescription)

  return (
    <>
      <span className="brand-icon" data-custom={!!customIcon} aria-hidden="true">
        <img
          src={customIcon || fallbackIcon}
          alt=""
          width={36}
          height={36}
          referrerPolicy="no-referrer"
          onError={() => setFailed(url)}
        />
      </span>
      <span className="brand-copy">
        <strong title={name}>{name}</strong>
        <small>{description}</small>
      </span>
    </>
  )
}
