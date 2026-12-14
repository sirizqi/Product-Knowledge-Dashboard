import { useSyncExternalStore } from 'react'
import type englishMessages from './messages/en.json'

export const languages = {
  id: 'Bahasa Indonesia',
  en: 'English',
  'zh-CN': '简体中文',
  ja: '日本語',
  ko: '한국어',
  fr: 'Français',
  es: 'Español',
} as const

export type Locale = keyof typeof languages

type Catalog = Record<string, string>

const loaders = {
  en: () => import('./messages/en.json'),
  'zh-CN': () => import('./messages/zh-CN.json'),
  ja: () => import('./messages/ja.json'),
  ko: () => import('./messages/ko.json'),
  fr: () => import('./messages/fr.json'),
  es: () => import('./messages/es.json'),
} satisfies Record<Exclude<Locale, 'id'>, () => Promise<{ default: typeof englishMessages }>>

const storageKey = 'product-knowledge.locale'
const subscribers = new Set<() => void>()
let locale: Locale = 'id'
let catalog: Catalog = {}
let latest = 0

export function getLocale() {
  return locale
}

function subscribe(callback: () => void) {
  subscribers.add(callback)
  return () => { subscribers.delete(callback) }
}

export function useLocale() {
  return useSyncExternalStore(subscribe, getLocale)
}

function remember(next: Locale) {
  try { localStorage.setItem(storageKey, next) } catch {}
}

export async function setLocale(next: Locale) {
  const request = ++latest
  remember(next)
  if (next === locale) return

  let messages: Catalog
  try {
    messages = next === 'id' ? {} : (await loaders[next]()).default
  } catch (error) {
    if (request === latest) remember(locale)
    throw error
  }
  if (request !== latest) return

  locale = next
  catalog = messages
  document.documentElement.lang = next
  for (const notify of subscribers) notify()
}

export async function restoreLocale() {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved && Object.hasOwn(languages, saved)) await setLocale(saved as Locale)
  } catch {
    // The source language is available even if browser storage or a locale chunk fails.
  }
}

/** Translate application copy. Pass full sentences and interpolate changing values afterward. */
export function t(message: string, ...values: (string | number)[]) {
  const text = Object.hasOwn(catalog, message) ? catalog[message] : message
  return text.replace(/\{(\d+)\}/g, (placeholder, index) => {
    const value = values[Number(index)]
    return typeof value === 'number' ? value.toLocaleString(locale) : value ?? placeholder
  })
}

export function localizedDate(options: Intl.DateTimeFormatOptions) {
  let lastLocale: Locale | undefined
  let formatter: Intl.DateTimeFormat
  return {
    format(value: Date | number) {
      if (lastLocale !== locale) {
        formatter = new Intl.DateTimeFormat(locale, options)
        lastLocale = locale
      }
      return formatter.format(value)
    },
  }
}

export function localizedNumber(options?: Intl.NumberFormatOptions) {
  return { format: (value: number) => value.toLocaleString(locale, options) }
}
