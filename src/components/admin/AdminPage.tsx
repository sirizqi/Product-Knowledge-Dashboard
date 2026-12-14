import { t } from '@/i18n'
import { Activity, Bot, CircleAlert, CircleCheck, Cpu, KeyRound, LoaderCircle, LogOut, MessageSquare, Palette, Plug, Server, Users } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { adminApi, api, ApiError, isUnauthorized } from '@/api'
import type { AccessUser, AdminSession, AgentProfile, AISettings, Branding, ConnectorPlatform, HarnessStatus } from '@/api'
import { ADMIN_EXPIRED_NOTICE, clearAdminSession, revokeAdminSession, saveAdminSession } from '@/adminSession'
import { Brand, defaultBrandDescription } from '@/components/Brand'
import CredentialField from '@/components/CredentialField'
import ThemeToggle from '@/components/ThemeToggle'
import LanguagePicker from '@/components/LanguagePicker'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import ConnectorsPanel from './ConnectorsPanel'
import UsersPanel from './UsersPanel'
import type { AdminRequest } from './AdminDialog'
import ActivityPanel from './ActivityPanel'
import type { ActivitySnapshot } from './ActivityPanel'
import AIModelPanel from './AIModelPanel'
import AIRouterPanel from './AIRouterPanel'
import AgentPanel from './AgentPanel'
import HarnessPanel from './HarnessPanel'

const sections = [
  { id: 'branding', label: 'Branding', icon: Palette },
  { id: 'users', label: 'Pengguna', icon: Users },
  { id: 'connectors', label: 'Konektor', icon: Plug },
  { id: 'harness', label: 'Harness AI', icon: Server },
  { id: 'ai', label: 'Model AI', icon: Cpu },
  { id: 'agents', label: 'Agent', icon: Bot },
  { id: 'activity', label: 'Aktivitas', icon: Activity },
] as const
type Section = typeof sections[number]['id']

function ApiStatus() {
  const [health, setHealth] = useState<'checking' | 'online' | 'offline'>('checking')

  useEffect(() => {
    const controller = new AbortController()
    let timer: number

    async function check() {
      try {
        await api.health(AbortSignal.any([controller.signal, AbortSignal.timeout(7000)]))
        if (!controller.signal.aborted) setHealth('online')
      } catch {
        if (!controller.signal.aborted) setHealth('offline')
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(check, 30000)
      }
    }

    void check()
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [])

  const label = health === 'online' ? t('API terhubung') : health === 'offline' ? t('API tidak tersedia') : t('Memeriksa API')
  const Icon = health === 'online' ? CircleCheck : health === 'offline' ? CircleAlert : LoaderCircle

  return (
    <span className="admin-api-status" data-health={health} role="status">
      <Icon size={17} aria-hidden="true" /> {label}
    </span>
  )
}

function BrandingPanel({ token, branding, onBranding, run, busy, error, clearError }: {
  token: string
  branding: Branding
  onBranding: (branding: Branding) => void
  run: AdminRequest
  busy: boolean
  error: string
  clearError: () => void
}) {
  const [draft, setDraft] = useState<Partial<Branding>>({})
  const { name, icon_url: icon, browser_title: browserTitle, favicon_url: favicon,
    sidebar_title: sidebarTitle, sidebar_description: sidebarDescription } = { ...branding, ...draft }
  const [validation, setValidation] = useState('')
  const [notice, setNotice] = useState('')

  function edit(field: keyof Branding, value: string) {
    setDraft((current) => ({ ...current, [field]: value }))
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    clearError()
    setValidation('')
    setNotice('')
    for (const value of [icon, favicon]) {
      if (!value?.trim()) continue
      try {
        const url = new URL(value.trim())
        if (url.protocol !== 'https:' || url.username || url.password) throw new Error()
      } catch {
        setValidation(t('Gunakan URL HTTPS yang langsung menuju gambar dan tanpa kredensial.'))
        return
      }
    }
    const changed = await run((signal) => adminApi.saveBranding(token, {
      name: name.trim(), icon_url: icon?.trim() || null,
      browser_title: browserTitle?.trim() || null, favicon_url: favicon?.trim() || null,
      sidebar_title: sidebarTitle?.trim() || null, sidebar_description: sidebarDescription?.trim() || null,
    }, signal), t('Branding gagal disimpan. Periksa nama dan URL gambar, lalu coba lagi.'))
    if (!changed) return
    onBranding(changed)
    setDraft({})
    setNotice(t('Branding disimpan.'))
  }

  return (
    <section className="admin-section" aria-labelledby="branding-title">
      <div className="admin-section-header">
        <div><h2 id="branding-title">{t('Branding')}</h2><p>{t('Atur identitas di ruang chat dan tab browser.')}</p></div>
      </div>
      <form className="admin-form admin-branding-form" onSubmit={save}>
        <div className="admin-field">
          <Label htmlFor="branding-name">{t('Nama aplikasi')}</Label>
          <Input id="branding-name" value={name} maxLength={120} required disabled={busy}
            onChange={(event) => edit('name', event.currentTarget.value)} />
        </div>
        <div className="admin-field">
          <Label htmlFor="branding-sidebar-title">{t('Nama di sidebar (opsional)')}</Label>
          <Input id="branding-sidebar-title" value={sidebarTitle ?? ''} maxLength={120} disabled={busy}
            placeholder={name} aria-describedby="branding-sidebar-title-hint"
            onChange={(event) => edit('sidebar_title', event.currentTarget.value)} />
          <p className="admin-note" id="branding-sidebar-title-hint">{t('Kosongkan untuk memakai nama aplikasi.')}</p>
        </div>
        <div className="admin-field">
          <Label htmlFor="branding-sidebar-description">{t('Deskripsi di sidebar (opsional)')}</Label>
          <Input id="branding-sidebar-description" value={sidebarDescription ?? ''} maxLength={160} disabled={busy}
            placeholder={t(defaultBrandDescription)} aria-describedby="branding-sidebar-description-hint"
            onChange={(event) => edit('sidebar_description', event.currentTarget.value)} />
          <p className="admin-note" id="branding-sidebar-description-hint">{t('Kosongkan untuk memakai deskripsi bawaan sesuai bahasa tampilan.')}</p>
        </div>
        <div className="admin-field">
          <Label htmlFor="branding-icon">{t('URL ikon (opsional)')}</Label>
          <Input id="branding-icon" type="url" value={icon ?? ''} disabled={busy}
            onChange={(event) => { edit('icon_url', event.currentTarget.value); setValidation('') }}
            aria-describedby="branding-icon-hint" />
          <p className="admin-note" id="branding-icon-hint">{t('Kosongkan untuk memakai ikon bawaan.')}</p>
        </div>
        <div className="admin-field">
          <Label htmlFor="branding-tab-title">{t('Judul tab browser (opsional)')}</Label>
          <Input id="branding-tab-title" value={browserTitle ?? ''} maxLength={120} disabled={busy}
            placeholder={name} onChange={(event) => edit('browser_title', event.currentTarget.value)} />
        </div>
        <div className="admin-field">
          <Label htmlFor="branding-favicon">{t('URL favicon (opsional)')}</Label>
          <Input id="branding-favicon" type="url" value={favicon ?? ''} disabled={busy}
            onChange={(event) => { edit('favicon_url', event.currentTarget.value); setValidation('') }}
            aria-describedby="branding-favicon-hint" />
          <p className="admin-note" id="branding-favicon-hint">{t('Kosongkan untuk memakai ikon aplikasi.')}</p>
        </div>
        {validation && <p className="admin-error" role="alert">{validation}</p>}
        {error && <p className="admin-error" role="alert">{t(error)}</p>}
        <Button className="admin-submit" type="submit" disabled={busy || !name.trim()}>{busy ? t('Menyimpan…') : t('Simpan branding')}</Button>
        <p className="admin-note" role="status">{notice}</p>
      </form>
    </section>
  )
}

export default function AdminPage({ branding, onBranding, initialSession, initialNotice, destination }: {
  branding: Branding; onBranding: (branding: Branding) => void; initialSession: AdminSession | null
  initialNotice: string; destination: 'chat' | 'settings'
}) {
  const [session, setSession] = useState(initialSession)
  const [validation, setValidation] = useState<'checking' | 'verified' | 'failed'>(initialSession ? 'checking' : 'verified')
  const token = session?.access_token ?? ''
  const [section, setSection] = useState<Section>('branding')
  const [users, setUsers] = useState<AccessUser[] | null>(null)
  const [platforms, setPlatforms] = useState<ConnectorPlatform[] | null>(null)
  const [harness, setHarness] = useState<HarnessStatus | null>(null)
  const [activity, setActivity] = useState<ActivitySnapshot | null>(null)
  const [aiSettings, setAISettings] = useState<AISettings | null>(null)
  const [agents, setAgents] = useState<AgentProfile[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(initialNotice)
  const request = useRef<AbortController | null>(null)

  useEffect(() => () => request.current?.abort(), [])

  const signOut = useCallback(() => {
    clearAdminSession()
    setSession(null)
    setValidation('verified')
    setUsers(null)
    setPlatforms(null)
    setHarness(null)
    setActivity(null)
    setAISettings(null)
    setAgents(null)
    setSection('branding')
  }, [])

  useEffect(() => {
    if (!session) return
    const timer = window.setTimeout(() => {
      signOut()
      request.current?.abort()
      request.current = null
      setBusy(false)
      setError(ADMIN_EXPIRED_NOTICE)
    }, Date.parse(session.expires_at) - Date.now())
    return () => window.clearTimeout(timer)
  }, [session, signOut])

  useEffect(() => {
    if (!session || validation !== 'checking') return
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)])
    void adminApi.users(session.access_token, signal).then((list) => {
      if (controller.signal.aborted) return
      setUsers(list)
      setValidation('verified')
    }).catch((cause: unknown) => {
      if (controller.signal.aborted) return
      if (isUnauthorized(cause) || (cause instanceof ApiError && cause.status === 404)) {
        signOut()
        setError(ADMIN_EXPIRED_NOTICE)
      } else {
        setValidation('failed')
      }
    })
    return () => controller.abort()
  }, [session, validation, signOut])

  const run: AdminRequest = async (action, fallback) => {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setError('')
    try {
      const result = await action(controller.signal)
      if (!controller.signal.aborted) return result
    } catch (cause) {
      if (controller.signal.aborted) return
      if (isUnauthorized(cause)) {
        signOut()
        setError(token ? ADMIN_EXPIRED_NOTICE : t('Token admin ditolak. Periksa token yang digunakan.'))
      } else if (!token && cause instanceof ApiError && cause.status === 404) {
        setError(t('Akses admin belum aktif pada instalasi ini.'))
      } else {
        setError(fallback)
      }
    } finally {
      if (request.current === controller) request.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const credential = String(new FormData(event.currentTarget).get('credential') ?? '').trim()
    if (!credential) return
    const loggedIn = await run((signal) => adminApi.login(credential, signal), t('Akses admin gagal diperiksa. Coba lagi.'))
    if (!loggedIn) return
    saveAdminSession(loggedIn)
    if (destination === 'chat') {
      window.location.replace('/admin/chat')
      return
    }
    setSession(loggedIn)
    requestAnimationFrame(() => document.getElementById('admin-heading')?.focus())
  }

  async function logout() {
    const ended = await run(async (signal) => {
      await revokeAdminSession(token, AbortSignal.any([signal, AbortSignal.timeout(5000)]))
      return true
    }, t('Sesi admin belum bisa diakhiri. Periksa koneksi lalu coba lagi.'))
    if (!ended) return
    signOut()
    requestAnimationFrame(() => document.getElementById('admin-token')?.focus())
  }

  async function loadUsers() {
    const list = await run((signal) => adminApi.users(token, signal), t('Daftar pengguna gagal dimuat. Coba lagi.'))
    if (list) setUsers(list)
  }

  async function loadConnectors() {
    const list = await run((signal) => adminApi.connectorPlatforms(token, signal), t('Katalog platform gagal dimuat. Coba lagi.'))
    if (list) setPlatforms(list)
  }

  async function loadHarness() {
    const status = await run((signal) => adminApi.harness(token, signal), t('Status harness gagal dimuat. Coba lagi.'))
    if (status) setHarness(status)
  }

  async function loadActivity() {
    const result = await run(async (signal) => {
      const [analytics, log] = await Promise.all([
        adminApi.analytics(token, 30, signal),
        adminApi.activityPage(token, {}, 1, signal),
      ])
      return { analytics, log }
    }, t('Aktivitas gagal dimuat. Coba lagi.'))
    if (result) setActivity(result)
  }

  async function loadAISettings() {
    const result = await run((signal) => adminApi.aiSettings(token, signal), t('Katalog model OpenCode gagal dimuat.'))
    if (result) setAISettings(result)
  }

  async function loadAgents() {
    const list = await run((signal) => adminApi.agents(token, signal), t('Daftar agent gagal dimuat.'))
    if (list) setAgents(list)
  }

  const clearError = () => setError('')
  const verified = !!token && validation === 'verified'
  const workspaceTitle = destination === 'chat' ? t('Chat admin') : t('Administrasi')

  return (
    <div className="admin-page">
      <header className="admin-topbar">
        <div className="brand"><Brand branding={branding} sidebar /></div>
        <div className="admin-session-links">
          {verified && <Button asChild variant="outline"><a href="/admin/chat"><MessageSquare aria-hidden="true" /> {t('Chat admin')}</a></Button>}
          <LanguagePicker />
          <ThemeToggle />
        </div>
      </header>
      <main className={verified ? `admin-content${section === 'activity' ? ' admin-content-activity' : ''}` : 'admin-content admin-auth'}>
        <div className="admin-page-heading">
          <div className="admin-page-title">
            <h1 id="admin-heading" tabIndex={-1}>{workspaceTitle}</h1>
            {destination === 'settings' && <ApiStatus />}
          </div>
          {token && <Button type="button" variant="outline" disabled={busy || validation === 'checking'} onClick={() => void logout()}>
            <LogOut aria-hidden="true" /> {busy ? t('Tunggu sebentar…') : t('Keluar admin')}
          </Button>}
        </div>
        {!token ? (
          <form className="admin-section admin-login admin-form" onSubmit={authenticate}>
            <div><h2>{t('Masuk sebagai admin')}</h2><p className="admin-note">{destination === 'chat'
              ? t('Gunakan token admin untuk membuka ruang chat dan riwayat admin.')
              : t('Gunakan token admin untuk mengelola workspace.')}</p></div>
            <CredentialField id="admin-token" name="credential" label={t('Token admin')} autoComplete="off" maxLength={1024}
              required readOnly={busy} aria-invalid={!!error} aria-describedby={error ? 'admin-login-error' : undefined} />
            {error && <p className="admin-error" id="admin-login-error" role="alert">{t(error)}</p>}
            <Button className="admin-submit" type="submit" disabled={busy}>
              {busy ? <LoaderCircle className="spin" aria-hidden="true" /> : <KeyRound aria-hidden="true" />}
              {busy ? t('Memeriksa…') : destination === 'chat' ? t('Masuk ke chat admin') : t('Masuk admin')}
            </Button>
          </form>
        ) : !verified ? (
          <section className="admin-section admin-login" aria-label={t('Pemeriksaan sesi admin')}>
            {validation === 'checking' ? <p role="status">{t('Memeriksa sesi admin…')}</p> : (
              <>
                <p role="alert">{error || t('Sesi admin belum bisa diperiksa. Periksa koneksi lalu coba lagi.')}</p>
                <Button className="admin-submit" type="button" variant="outline" disabled={busy} onClick={() => {
                  clearError(); setValidation('checking')
                }}>{t('Coba lagi')}</Button>
              </>
            )}
          </section>
        ) : (
          <div className="admin-layout">
            <nav className="admin-navigation" aria-label={t('Pengaturan admin')}>
              {sections.map(({ id, label, icon: Icon }) => (
                <Button key={id} type="button" variant={section === id ? 'secondary' : 'ghost'} aria-pressed={section === id}
                  disabled={busy} onClick={() => {
                    clearError()
                    setSection(id)
                    if (id === 'users' && users === null) void loadUsers()
                    if (id === 'connectors' && platforms === null) void loadConnectors()
                    if (id === 'harness') void loadHarness()
                    if (id === 'ai') void loadAISettings()
                    if (id === 'agents') void loadAgents()
                    if (id === 'activity') void loadActivity()
                  }}><Icon aria-hidden="true" /> {t(label)}</Button>
              ))}
            </nav>
            <div className="admin-panels">
            {section === 'branding' && <BrandingPanel token={token} branding={branding} onBranding={onBranding}
              run={run} busy={busy} error={t(error)} clearError={clearError} />}
            {section === 'users' && <UsersPanel token={token} users={users} onUsers={setUsers}
              run={run} busy={busy} error={t(error)} clearError={clearError} />}
            {section === 'connectors' && <ConnectorsPanel token={token} platforms={platforms} onPlatforms={setPlatforms}
              reload={() => void loadConnectors()} run={run} busy={busy} error={t(error)} clearError={clearError} />}
            {section === 'harness' && <HarnessPanel harness={harness} busy={busy} error={t(error)} reload={() => void loadHarness()} />}
            {section === 'activity' && <ActivityPanel token={token} snapshot={activity}
              reload={() => void loadActivity()} run={run} busy={busy} error={t(error)} />}
            {section === 'ai' && <>
              <AIModelPanel settings={aiSettings} token={token} run={run} busy={busy} error={t(error)}
                clearError={clearError} reload={loadAISettings}
                onSelection={(active) => setAISettings((current) => current && { ...current, ...active })} />
              <AIRouterPanel token={token} busy={busy} run={run} reloadModels={loadAISettings} />
            </>}
            {section === 'agents' && <AgentPanel token={token} agents={agents} onAgents={setAgents}
              run={run} busy={busy} error={t(error)} clearError={clearError} reload={() => void loadAgents()} />}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
