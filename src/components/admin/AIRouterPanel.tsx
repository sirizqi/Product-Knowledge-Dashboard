import { t } from '@/i18n'
import { Plus, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { adminApi, ApiError } from '@/api'
import type { AIRouterInput, AIRouterProfile, RouterProtocol } from '@/api'
import CredentialField from '@/components/CredentialField'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import AdminDialog from './AdminDialog'
import type { AdminRequest } from './AdminDialog'

const protocolLabels: Record<RouterProtocol, string> = {
  'openai-compatible': 'OpenAI-compatible',
  'anthropic-compatible': 'Anthropic-compatible',
}
const validSlug = /^[a-z0-9][a-z0-9\-]{0,47}$/
const validModelId = /^[^\s#\x00-\x1f]{1,260}$/u
const substitution = /\{(?:env|file):/

type RouterEditorProps = {
  profile: AIRouterProfile | null; busy: boolean; error: string
  save: (slug: string, input: AIRouterInput) => Promise<void>; close: () => void
}

function RouterEditor({ profile, busy, error, save, close }: RouterEditorProps) {
  const [validation, setValidation] = useState('')
  const [protocol, setProtocol] = useState<RouterProtocol>(profile?.protocol ?? 'openai-compatible')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const name = String(fields.get('name') ?? '').trim()
    const slug = profile?.slug ?? String(fields.get('slug') ?? '').trim()
    const model_ids = [...new Set(String(fields.get('model_ids') ?? '').split('\n').map((model) => model.trim()).filter(Boolean))]
    const base_url = String(fields.get('base_url') ?? '').trim()
    const api_key = String(fields.get('api_key') ?? '').trim()
    if (!validSlug.test(slug) || !name || substitution.test(name)) {
      setValidation(t('Isi nama dan ID router. Gunakan huruf kecil, angka, atau tanda hubung untuk ID.'))
      return
    }
    if (!model_ids.length || model_ids.length > 100 || model_ids.some((id) => !validModelId.test(id) || substitution.test(id))) {
      setValidation(t('Masukkan 1–100 ID model, satu per baris. Setiap ID maksimal 260 karakter tanpa spasi atau #.'))
      return
    }
    const url = URL.parse(base_url)
    if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password || /[?#]/.test(base_url)) {
      setValidation(t('Gunakan URL HTTP atau HTTPS tanpa kredensial, query, atau fragmen.'))
      return
    }
    const changedHost = profile && URL.parse(profile.base_url)?.origin !== url.origin
    if (!api_key && (!profile?.has_api_key || changedHost || profile.protocol !== protocol)) {
      setValidation(t('Masukkan API key saat menambah router atau mengganti host maupun kompatibilitas API.'))
      return
    }
    if (/\s/.test(api_key) || substitution.test(api_key)) {
      setValidation(t('Isi API key tanpa spasi atau baris baru.'))
      return
    }
    setValidation('')
    void save(slug, {
      name, protocol, base_url, model_ids,
      ...(api_key ? { api_key } : {}),
    })
  }

  return (
    <AdminDialog title={profile ? t('Edit router AI') : t('Tambah router AI')} description={t('Hubungkan endpoint proxy atau router yang dapat dijangkau OpenCode.')}
      busy={busy} error={validation || error} onClose={close}>
      <form className="admin-form" onSubmit={submit} onChange={() => setValidation('')}>
        <div className="admin-field"><Label htmlFor="router-name">{t('Nama router')}</Label>
          <Input id="router-name" name="name" defaultValue={profile?.name} maxLength={120} required readOnly={busy} /></div>
        <div className="admin-field"><Label htmlFor="router-slug">{t('ID router')}</Label>
          <Input id="router-slug" name="slug" defaultValue={profile?.slug} placeholder="router-tim" maxLength={48}
            pattern={validSlug.source} required readOnly={busy || !!profile} />
          <p className="admin-note">{t('Gunakan huruf kecil, angka, dan tanda hubung.')}</p></div>
        <div className="admin-field">
          <Label htmlFor="router-protocol">{t('Kompatibilitas API')}</Label>
          <NativeSelect className="admin-select" id="router-protocol" value={protocol} disabled={busy}
            onChange={(event) => setProtocol(event.target.value as RouterProtocol)}>
            {Object.entries(protocolLabels).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
          </NativeSelect>
        </div>
        <div className="admin-field"><Label htmlFor="router-url">{t('URL endpoint')}</Label>
          <Input id="router-url" name="base_url" type="url" defaultValue={profile?.base_url}
            placeholder="https://gateway.example.com/v1" required readOnly={busy} />
          <p className="admin-note">{t('Masukkan URL dasar atau URL')} {protocol === 'openai-compatible' ? 'Chat Completions' : 'Messages'}.</p>
        </div>
        <CredentialField name="api_key" label={t('API key router')} autoComplete="off" maxLength={4096}
          required={!profile?.has_api_key} readOnly={busy} />
        {profile && <p className="admin-note">{t('Kosongkan untuk memakai key saat ini. Isi key saat mengganti host atau kompatibilitas API.')}</p>}
        <div className="admin-field"><Label htmlFor="router-models">{t('ID model')}</Label>
          <Textarea id="router-models" name="model_ids" defaultValue={profile?.model_ids.join('\n')}
            placeholder="provider/nama-model" rows={4} required readOnly={busy} />
          <p className="admin-note">{t('Masukkan satu ID per baris sesuai nama di router. Model perlu mendukung tool calling.')}</p>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={close}>{t('Batal')}</Button>
          <Button type="submit" disabled={busy}>{busy ? t('Menyimpan…') : t('Simpan router')}</Button>
        </DialogFooter>
      </form>
    </AdminDialog>
  )
}

export default function AIRouterPanel({ token, busy, run, reloadModels }: {
  token: string; busy: boolean; run: AdminRequest; reloadModels: () => Promise<void>
}) {
  const [profiles, setProfiles] = useState<AIRouterProfile[] | null>(null)
  const [loadingError, setLoadingError] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [editor, setEditor] = useState<{ profile: AIRouterProfile | null } | null>(null)
  const [deletion, setDeletion] = useState<AIRouterProfile | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    void adminApi.aiRouters(token, AbortSignal.any([controller.signal, AbortSignal.timeout(10000)])).then((routers) => {
      if (!controller.signal.aborted) setProfiles(routers)
    }).catch(() => {
      if (!controller.signal.aborted) setLoadingError(true)
    })
    return () => controller.abort()
  }, [token, loadAttempt])

  async function save(slug: string, input: AIRouterInput) {
    setError('')
    if (!editor?.profile && profiles?.some((profile) => profile.slug === slug)) {
      setError(t('ID router sudah dipakai. Masukkan ID lain.'))
      return
    }
    const result = await run(async (signal) => {
      try {
        return { profile: await adminApi.saveAiRouter(token, slug, input, signal) }
      } catch (cause) {
        if (cause instanceof ApiError && cause.status === 409) return { error: t('Pilih model aktif lain sebelum menghapus ID model ini.') }
        if (cause instanceof ApiError && cause.status === 422) return { error: t('Periksa URL, API key, dan ID model yang dimasukkan.') }
        if (cause instanceof ApiError && cause.status === 503) return { error: t('OpenCode belum bisa memuat pengaturan router. Coba lagi sebentar.') }
        throw cause
      }
    }, t('Router gagal disimpan.'))
    if (!result?.profile) {
      setError(result?.error ?? t('Router gagal disimpan. Coba lagi.'))
      return
    }
    const saved = result.profile
    setProfiles((current) => [...(current ?? []).filter(({ slug }) => slug !== saved.slug), saved])
    setNotice(t('Router disimpan. Pilih provider dan modelnya di bagian Model AI.'))
    setEditor(null)
    await reloadModels()
  }

  async function remove() {
    if (!deletion) return
    const slug = deletion.slug
    setError('')
    const result = await run(async (signal) => {
      try {
        await adminApi.deleteAiRouter(token, slug, signal)
        return 'deleted'
      } catch (cause) {
        if (cause instanceof ApiError && cause.status === 409) return 'active'
        throw cause
      }
    }, t('Router gagal dihapus.'))
    if (result !== 'deleted') {
      setError(result === 'active' ? t('Pilih model aktif lain sebelum menghapus router ini.') : t('Router gagal dihapus. Coba lagi.'))
      return
    }
    setProfiles((current) => current?.filter((profile) => profile.slug !== slug) ?? [])
    setDeletion(null)
    setNotice(t('Router dihapus.'))
    await reloadModels()
  }

  return (
    <section className="admin-section" aria-labelledby="router-section">
      <div className="admin-section-header">
        <div><h2 id="router-section">{t('Router AI')}</h2><p>{t('Tambahkan endpoint OpenAI-compatible atau Anthropic-compatible.')}</p></div>
        <Button type="button" variant="outline" disabled={busy || !profiles} onClick={() => {
          setNotice(''); setError(''); setEditor({ profile: null })
        }}><Plus aria-hidden="true" /> {t('Tambah router')}</Button>
      </div>
      {loadingError && <div className="admin-actions">
        <p className="admin-error" role="alert">{t('Daftar router gagal dimuat.')}</p>
        <Button type="button" variant="outline" onClick={() => {
          setLoadingError(false)
          setLoadAttempt((attempt) => attempt + 1)
        }}><RefreshCw aria-hidden="true" /> {t('Coba lagi')}</Button>
      </div>}
      {!profiles && !loadingError && <p className="admin-note" role="status">{t('Memuat router…')}</p>}
      {profiles?.length === 0 && <p className="admin-note">{t('Belum ada router yang ditambahkan.')}</p>}
      {!!profiles?.length && <ul className="admin-list" aria-label={t('Router AI tersimpan')}>
        {profiles.map((profile) => <li key={profile.slug} className="admin-row">
          <div className="admin-row-label">
            <strong>{profile.name}</strong>
            <span>{protocolLabels[profile.protocol]} · {t('Model: {0}', profile.model_ids.length)}</span>
            <span>{profile.base_url}</span>
          </div>
          <div className="admin-actions">
            <Button type="button" variant="outline" disabled={busy} onClick={() => {
              setError(''); setEditor({ profile })
            }}>{t('Edit router')}</Button>
            <Button type="button" variant="ghost" className="admin-danger" disabled={busy} onClick={() => {
              setError(''); setDeletion(profile)
            }}>{t('Hapus router')}</Button>
          </div>
        </li>)}
      </ul>}
      <p className="admin-note" role="status">{notice}</p>
      {editor && <RouterEditor profile={editor.profile} busy={busy} error={error} save={save}
        close={() => setEditor(null)} />}
      {deletion && <AdminDialog title={t('Hapus router?')} description={t('Hapus {0} dan kredensialnya dari katalog.', deletion.name)}
        busy={busy} error={error} onClose={() => setDeletion(null)}>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={() => setDeletion(null)}>{t('Batal')}</Button>
          <Button type="button" variant="destructive" disabled={busy} onClick={() => void remove()}>
            {busy ? t('Menghapus…') : t('Hapus router')}
          </Button>
        </DialogFooter>
      </AdminDialog>}
    </section>
  )
}
