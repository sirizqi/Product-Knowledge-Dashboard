import { t } from '@/i18n'
import { ArrowLeft, LoaderCircle } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { api, ApiError, isUnauthorized } from '@/api'
import type { Branding, UserProfile } from '@/api'
import { Brand } from '@/components/Brand'
import CredentialField from '@/components/CredentialField'
import ThemeToggle from '@/components/ThemeToggle'
import LanguagePicker from '@/components/LanguagePicker'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export type WorkspaceSession = { token: string; expiresAt: string; profile?: UserProfile }

function useRequest() {
  const current = useRef<AbortController>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => () => current.current?.abort(), [])

  async function run(action: (signal: AbortSignal) => Promise<void>, onError: (error: unknown) => string) {
    if (current.current) return
    const controller = new AbortController()
    current.current = controller
    setPending(true)
    setError('')
    try {
      await action(controller.signal)
    } catch (cause) {
      if (!controller.signal.aborted) setError(onError(cause))
    } finally {
      current.current = null
      if (!controller.signal.aborted) setPending(false)
    }
  }
  return { pending, error, setError, run }
}

function LoginForm({ notice, onConnect }: { notice: string; onConnect: (session: WorkspaceSession) => void }) {
  const [legacy, setLegacy] = useState(false)
  const { pending, error, setError, run } = useRequest()
  const id = useId()
  const problem = error || t(notice)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    void run(async (signal) => {
      if (legacy) {
        const token = String(data.get('token')).trim()
        if (!token) throw new ApiError(401)
        const session = await api.loginWithToken(token, signal)
        if (!signal.aborted) onConnect({ token: session.access_token, expiresAt: session.expires_at })
      } else {
        const result = await api.login(String(data.get('email')).trim(), String(data.get('password')), signal)
        if (!signal.aborted) onConnect({ token: result.access_token, expiresAt: result.expires_at, profile: result.user })
      }
    }, (cause) => isUnauthorized(cause) ? (legacy ? t('Token chatnya tidak cocok. Cek lagi, ya.') : t('Email atau kata sandi salah.'))
      : cause instanceof ApiError && cause.status === 422 ? t('Cek lagi format email dan kata sandinya.')
        : t('Belum bisa masuk. Coba lagi sebentar, ya.'))
  }

  return (
    <form onSubmit={submit} className="token-form" key={String(legacy)}>
      {legacy ? <CredentialField name="token" label={t('Token akses')} autoComplete="off" readOnly={pending} autoFocus required
        aria-invalid={!!error} aria-describedby={problem ? id + "-error" : undefined} /> : (
        <>
          <div className="admin-field">
            <Label htmlFor={id}>{t('Email')}</Label>
            <Input id={id} type="email" name="email" autoComplete="username" spellCheck={false} required readOnly={pending} autoFocus
              aria-invalid={!!error} aria-describedby={problem ? id + "-error" : undefined} />
          </div>
          <CredentialField name="password" label={t('Kata sandi')} autoComplete="current-password" maxLength={256} required readOnly={pending}
            aria-invalid={!!error} aria-describedby={problem ? id + "-error" : undefined} />
        </>
      )}
      {problem && <p className="form-error" id={id + "-error"} role="alert">{problem}</p>}
      <Button type="submit" className="user-login-submit" disabled={pending}>
        {pending && <LoaderCircle className="spin" aria-hidden="true" />} {pending ? t('Lagi dicek…') : t('Masuk')}
      </Button>
      <div className="login-alternatives">
        <Button type="button" variant="link" className="inline-action" disabled={pending}
          onClick={() => { setLegacy(!legacy); setError('') }}>{legacy ? t('Masuk dengan email') : t('Masuk dengan token chat')}</Button>
      </div>
    </form>
  )
}

export default function UserLogin({ branding, notice, onConnect, onBack }: {
  branding: Branding
  notice: string
  onConnect: (session: WorkspaceSession) => void
  onBack: () => void
}) {
  return (
    <div className="user-login-page">
      <header className="admin-topbar">
        <div className="brand"><Brand branding={branding} sidebar /></div>
        <div className="admin-actions"><LanguagePicker /><ThemeToggle /></div>
      </header>
      <main className="user-login-main">
        <Button asChild variant="ghost" className="user-login-back">
          <a href="/" onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
            event.preventDefault()
            onBack()
          }}><ArrowLeft aria-hidden="true" /> {t('Kembali ke chat')}</a>
        </Button>
        <Card className="login-card">
          <CardHeader>
            <h1 id="user-login-title">{t('Masuk ke chat')}</h1>
            <CardDescription>{t('Masuk untuk membuka percakapan dan sumber pengetahuan workspace.')}</CardDescription>
          </CardHeader>
          <CardContent><LoginForm notice={notice} onConnect={onConnect} /></CardContent>
        </Card>
      </main>
    </div>
  )
}
