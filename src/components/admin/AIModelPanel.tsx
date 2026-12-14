import { t } from '@/i18n'
import { CheckCircle2, ChevronDown, FlaskConical, KeyRound, LoaderCircle, LogIn, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { adminApi, ApiError } from '@/api'
import type { ActiveModel, AISettings, ModelSelection, OAuthMethod } from '@/api'
import CredentialField from '@/components/CredentialField'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { DialogFooter } from '@/components/ui/dialog'
import { NativeSelect, NativeSelectOption, NativeSelectOptGroup } from '@/components/ui/native-select'
import { Label } from '@/components/ui/label'
import AdminDialog from './AdminDialog'
import type { AdminRequest } from './AdminDialog'
import ProviderSignIn from './ProviderSignIn'

function selector(model: ModelSelection) {
  return model.provider_id + '/' + model.model_id + (model.variant ? '#' + model.variant : '')
}

type Action = 'save' | 'test' | 'restore' | 'connect'

export default function AIModelPanel({ settings, token, run, busy, error, clearError, reload, onSelection }: {
  settings: AISettings | null; token: string; run: AdminRequest; busy: boolean; error: string
  clearError: () => void; reload: () => Promise<void>; onSelection: (active: ActiveModel) => void
}) {
  const [draft, setDraft] = useState<ModelSelection | null>(null)
  const [credentialProvider, setCredentialProvider] = useState('')
  const [notice, setNotice] = useState('')
  const [modelError, setModelError] = useState('')
  const [accountNotice, setAccountNotice] = useState('')
  const [keyError, setKeyError] = useState('')
  const [keyRevision, setKeyRevision] = useState(0)
  const [action, setAction] = useState<Action | null>(null)
  const [errorSection, setErrorSection] = useState<'model' | 'provider'>('model')
  const [confirmRestore, setConfirmRestore] = useState(false)
  const [signIn, setSignIn] = useState<OAuthMethod | null>(null)

  if (!settings) return (
    <section className="admin-section" aria-label={t('Model AI')}>
      {error ? <><p className="admin-error" role="alert">{error}</p>
        <Button variant="outline" className="admin-submit" onClick={() => void reload()} disabled={busy}>{t('Coba lagi')}</Button></>
        : <p role="status">{t('Lagi memuat katalog model…')}</p>}
    </section>
  )

  const candidate = draft ?? settings.active
  const activeOption = settings.models.find((model) => model.provider_id === settings.active.provider_id && model.model_id === settings.active.model_id)
  const provider = settings.providers.find(({ id }) => id === candidate.provider_id)
  const modelProviders = new Set(settings.models.map(({ provider_id }) => provider_id))
  const availableProviders = settings.providers.filter(({ id }) => modelProviders.has(id))
  const models = settings.models.filter(({ provider_id }) => provider_id === candidate.provider_id)
  const selected = models.find(({ model_id }) => model_id === candidate.model_id)
  const unavailableVariant = !!candidate.variant && !selected?.variants.includes(candidate.variant)
  const selectable = !!selected && !unavailableVariant
  const accountProviders = settings.providers.filter(({ supports_api_key, oauth_methods }) => supports_api_key || oauth_methods?.length)
  const accountProvider = accountProviders.find(({ id }) => id === credentialProvider)
    ?? accountProviders.find(({ id }) => id === candidate.provider_id) ?? accountProviders[0]
  const changed = selector(candidate) !== selector(settings.active)
  const pending = busy || action !== null
  const loginProviders = accountProviders.filter(({ oauth_methods }) => oauth_methods?.length)
  const keyOnlyProviders = accountProviders.filter(({ oauth_methods }) => !oauth_methods?.length)
  const loginMethods = accountProvider?.oauth_methods ?? []

  function clearModelFeedback() {
    clearError()
    setErrorSection('model')
    setNotice('')
    setModelError('')
  }

  function choose(model: ModelSelection) {
    clearModelFeedback()
    setDraft(model)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || !selectable || !changed) return
    clearModelFeedback()
    setAction('save')
    const result = await run((signal) => adminApi.saveModel(token, candidate, signal),
      t('Model belum bisa disimpan. Muat ulang katalog lalu pilih model yang tersedia.'))
    setAction(null)
    if (!result) return
    onSelection(result)
    setDraft(null)
    setNotice(t('Model disimpan. Pertanyaan berikutnya akan memakai model ini.'))
  }

  async function test() {
    if (pending || !selectable) return
    clearModelFeedback()
    setAction('test')
    const result = await run(async (signal) => {
      try {
        await adminApi.testModel(token, candidate, signal)
        return 'ok'
      } catch (cause) {
        if (cause instanceof ApiError && cause.status === 429) return 'rate_limited'
        throw cause
      }
    }, t('Uji model gagal. Cek model, kredensial provider, dan kuotanya.'))
    setAction(null)
    if (result === 'ok') setNotice(t('Uji berhasil untuk {0}.', selector(candidate)))
    if (result === 'rate_limited') setModelError(t('Provider membatasi penggunaan saat uji. Coba lagi saat kuota tersedia.'))
  }

  async function reset() {
    if (pending) return
    setAction('restore')
    const result = await run((signal) => adminApi.resetModel(token, signal), t('Model bawaan belum bisa dipulihkan. Coba lagi, ya.'))
    setAction(null)
    if (!result) return
    onSelection(result)
    setDraft(null)
    setConfirmRestore(false)
    setNotice(t('Model bawaan deployment dipulihkan.'))
  }

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!accountProvider?.supports_api_key || pending) return
    const form = event.currentTarget
    const key = String(new FormData(form).get('provider-key') ?? '').trim()
    clearError()
    setAccountNotice('')
    setErrorSection('provider')
    if (!key || /\s/.test(key)) {
      setKeyError(t('Isi API key tanpa spasi atau baris baru.'))
      return
    }
    setKeyError('')
    setAction('connect')
    const connected = await run(async (signal) => {
      await adminApi.connectAiProvider(token, accountProvider.id, key, signal)
      return true
    }, t('API key belum bisa disimpan. Cek key dan provider yang dipilih, lalu coba lagi.'))
    if (connected) {
      form.reset()
      setKeyRevision((revision) => revision + 1)
      setNotice('')
      setModelError('')
      setAccountNotice(t('API key {0} disimpan. Jalankan uji model untuk memastikan bisa dipakai.', accountProvider.name))
      await reload()
    }
    setAction(null)
  }

  const keyForm = accountProvider?.supports_api_key && (
    <form className="admin-form admin-branding-form mt-2" onSubmit={connect}>
      <CredentialField key={accountProvider.id + ':' + keyRevision} name="provider-key" label="API key" autoComplete="off"
        maxLength={4096} required readOnly={pending} aria-invalid={!!keyError}
        aria-describedby={keyError ? 'ai-key-error' : undefined} onChange={() => setKeyError('')} />
      {keyError && <p className="admin-error" id="ai-key-error" role="alert">{keyError}</p>}
      <Button type="submit" className="admin-submit" disabled={pending}>
        {action === 'connect' ? <LoaderCircle className="spin" aria-hidden="true" /> : <KeyRound aria-hidden="true" />}
        {action === 'connect' ? t('Lagi menyimpan key…') : accountProvider.credential_connected ? t('Simpan API key baru') : t('Hubungkan dengan API key')}
      </Button>
    </form>
  )

  return (
    <>
      <section className="admin-section" aria-labelledby="ai-model-heading">
        <div className="admin-section-header">
          <div><h2 id="ai-model-heading">{t('Model AI')}</h2><p>{t('Pilih model untuk pertanyaan berikutnya di workspace.')}</p></div>
          <Button type="button" variant="outline" disabled={pending} onClick={() => {
            clearModelFeedback()
            void reload()
          }}><RefreshCw aria-hidden="true" /> {t('Muat ulang katalog')}</Button>
        </div>
        <div className="ai-active-model">
          <div>
            <p className="admin-note">{t('Model aktif')}</p>
            <strong>{activeOption?.name ?? settings.active.model_id}</strong>
            <p className="admin-note ai-model-ref">{selector(settings.active)}</p>
          </div>
          <Badge variant="outline" className="ai-meta-badge">
            {settings.origin === 'admin' ? t('Pilihan admin') : t('Bawaan deployment')}
          </Badge>
        </div>
        <form className="admin-form ai-model-form" onSubmit={save}>
          <div className="admin-field">
            <Label htmlFor="ai-model-provider">{t('Provider model')}</Label>
            <NativeSelect className="admin-select min-w-0 max-w-full" id="ai-model-provider" value={candidate.provider_id} disabled={pending}
              onChange={(event) => {
                const provider_id = event.currentTarget.value
                const first = settings.models.find((model) => model.provider_id === provider_id)
                if (first) choose({ provider_id, model_id: first.model_id, variant: null })
              }}>
              {!modelProviders.has(candidate.provider_id) &&
                <NativeSelectOption value={candidate.provider_id}>{provider?.name ?? candidate.provider_id} {t('· katalog kosong')}</NativeSelectOption>}
              {availableProviders.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
            </NativeSelect>
            {provider && (
              <div className="ai-provider-status">
                {provider.credential_connected && <CheckCircle2 aria-hidden="true" size={16} />}
                <span>{provider.credential_connected ? t('Kredensial tersambung') : t('Belum ada kredensial tercatat')}</span>
              </div>
            )}
          </div>
          <div className="admin-field">
            <Label htmlFor="ai-model-id">{t('Model')}</Label>
            <NativeSelect className="admin-select min-w-0 max-w-full" id="ai-model-id" value={candidate.model_id} disabled={pending || !models.length}
              onChange={(event) => choose({ ...candidate, model_id: event.currentTarget.value, variant: null })}>
              {!selected && <NativeSelectOption value={candidate.model_id}>{candidate.model_id} {t('· tidak tersedia')}</NativeSelectOption>}
              {models.map((model) => <NativeSelectOption key={model.model_id} value={model.model_id}>
                {model.name}{model.free_tier ? ' · Gratis di OpenCode' : ''}
              </NativeSelectOption>)}
            </NativeSelect>
          </div>
          {selected && (!!selected.variants.length || unavailableVariant) && <div className="admin-field ai-variant-field">
            <Label htmlFor="ai-model-variant">{t('Varian')}</Label>
            <NativeSelect className="admin-select" id="ai-model-variant" value={candidate.variant ?? ''} disabled={pending}
              onChange={(event) => choose({ ...candidate, variant: event.currentTarget.value || null })}>
              <NativeSelectOption value="">{t('Bawaan model')}</NativeSelectOption>
              {unavailableVariant && <NativeSelectOption value={candidate.variant ?? ''}>{candidate.variant} {t('· tidak tersedia')}</NativeSelectOption>}
              {selected.variants.map((variant) => <NativeSelectOption key={variant} value={variant}>{variant}</NativeSelectOption>)}
            </NativeSelect>
          </div>}
          {!selected && <p className="admin-note">{t('Model ini sedang tidak ada di katalog. Pilih model lain sebelum menyimpan atau menguji.')}</p>}
          {selected && unavailableVariant && <p className="admin-note">{t('Varian ini sudah tidak tersedia. Pilih varian lain atau bawaan model.')}</p>}
          {changed && <p className="admin-note">{t('Pilihan ini belum disimpan.')}</p>}
          <div className="admin-actions">
            <Button type="submit" disabled={pending || !selectable || !changed}>{action === 'save' ? t('Lagi menyimpan…') : t('Simpan model')}</Button>
            <Button type="button" variant="outline" disabled={pending || !selectable} onClick={() => void test()}>
              {action === 'test' ? <LoaderCircle className="spin" aria-hidden="true" /> : <FlaskConical aria-hidden="true" />}
              {action === 'test' ? t('Lagi menguji…') : t('Uji model')}
            </Button>
            {settings.origin === 'admin' && <Button type="button" variant="ghost" disabled={pending}
              onClick={() => { clearModelFeedback(); setConfirmRestore(true) }}>{t('Pakai model deployment')}</Button>}
          </div>
          <p className="admin-note" role="status">{notice}</p>
        </form>
        {(modelError || (error && errorSection === 'model' && !confirmRestore)) &&
          <p className="admin-error" role="alert">{modelError || error}</p>}
      </section>
      {accountProvider && <section className="admin-section" aria-labelledby="ai-provider-heading">
        <div className="admin-section-header">
          <div><h2 id="ai-provider-heading">{t('Koneksi provider')}</h2>
            <p>{t('Hubungkan akun dengan metode yang tersedia di OpenCode.')}</p></div>
          <Badge variant="outline" className="ai-meta-badge" data-connected={accountProvider.credential_connected}>
            {accountProvider.credential_connected && <CheckCircle2 aria-hidden="true" />}
            {accountProvider.credential_connected ? t('Kredensial tersambung') : t('Belum ada kredensial tercatat')}
          </Badge>
        </div>
        <div className="admin-field admin-branding-form">
          <Label htmlFor="ai-account-provider">{t('Provider yang akan dihubungkan')}</Label>
          <NativeSelect className="admin-select min-w-0 max-w-full" id="ai-account-provider" value={accountProvider.id} disabled={pending}
            onChange={(event) => {
              clearError()
              setAccountNotice('')
              setKeyError('')
              setCredentialProvider(event.currentTarget.value)
            }}>
            {!!loginProviders.length && <NativeSelectOptGroup label={t('Login akun')}>
              {loginProviders.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
            </NativeSelectOptGroup>}
            {!!keyOnlyProviders.length && <NativeSelectOptGroup label="API key">
              {keyOnlyProviders.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
            </NativeSelectOptGroup>}
          </NativeSelect>
        </div>
        {!!loginMethods.length && (
          <div className="admin-actions" role="group" aria-label={t('Metode login')}>
            {loginMethods.map((method) => (
              <Button type="button" key={method.id} className="h-auto max-w-full whitespace-normal text-left" disabled={pending} onClick={() => {
                clearError()
                setErrorSection('provider')
                setAccountNotice('')
                setSignIn(method)
              }}><LogIn aria-hidden="true" /><span className="[overflow-wrap:anywhere]">{method.label}</span></Button>
            ))}
          </div>
        )}
        {keyForm && (loginMethods.length ? (
          <Collapsible key={accountProvider.id}>
            <CollapsibleTrigger asChild>
              <Button type="button" variant="ghost" className="ai-key-trigger" disabled={pending}>
                <ChevronDown aria-hidden="true" /> {t('Gunakan API key')}
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent>{keyForm}</CollapsibleContent>
          </Collapsible>
        ) : keyForm)}
        <p className="admin-note" role="status">{accountNotice}</p>
        {error && errorSection === 'provider' && <p className="admin-error" role="alert">{error}</p>}
      </section>}
      {signIn && accountProvider && (
        <ProviderSignIn token={token} provider={accountProvider} method={signIn} close={() => setSignIn(null)} connected={async () => {
          setNotice('')
          setModelError('')
          setAccountNotice(t('{0} berhasil dihubungkan. Pilih modelnya dari katalog.', accountProvider.name))
          await reload()
          setSignIn(null)
        }} />
      )}
      {confirmRestore && (
        <AdminDialog title={t('Pakai model deployment?')} description={t('Pertanyaan berikutnya akan kembali memakai model bawaan deployment.')}
          busy={pending} error={error} onClose={() => setConfirmRestore(false)}>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => setConfirmRestore(false)}>{t('Batal')}</Button>
            <Button type="button" disabled={pending} onClick={() => void reset()}>
              {action === 'restore' ? t('Lagi memulihkan…') : t('Pulihkan model')}
            </Button>
          </DialogFooter>
        </AdminDialog>
      )}
    </>
  )
}
