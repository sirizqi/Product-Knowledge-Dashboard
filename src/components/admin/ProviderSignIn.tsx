import { t } from '@/i18n'
import { CircleCheck, ExternalLink, LoaderCircle } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { adminApi, ApiError } from '@/api'
import type { AIProvider, OAuthAnswer, OAuthAttempt, OAuthField, OAuthMethod, OAuthState } from '@/api'
import CredentialField from '@/components/CredentialField'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Label } from '@/components/ui/label'
import AdminDialog from './AdminDialog'

const expiredSession = 'Sesi admin berakhir. Muat ulang halaman untuk masuk lagi.'

function signInError(cause: unknown, fallback: string) {
  if (!(cause instanceof ApiError)) return fallback
  if (cause.status === 401) return t(expiredSession)
  if (cause.status === 429) return t('Provider membatasi percobaan masuk. Tunggu sebentar lalu coba lagi.')
  if (cause.status >= 500) return t('Koneksi ke OpenCode lagi bermasalah. Coba lagi sebentar.')
  return fallback
}

function SignInField({ field, value, setValue }: {
  field: OAuthField; value: OAuthAnswer | undefined; setValue: (value: OAuthAnswer | undefined) => void
}) {
  const id = useId()
  const descriptionId = field.description ? id + '-hint' : undefined
  const label = field.title ?? field.key
  const options = field.options ?? []
  const number = field.type === 'number' || field.type === 'integer'
  const selected = typeof value === 'string' || typeof value === 'number' ? value : ''

  if (field.type === 'external') {
    return field.url && /^https?:\/\//i.test(field.url)
      ? <a href={field.url} target="_blank" rel="noreferrer" className="oauth-link">
        <ExternalLink size={16} aria-hidden="true" /> {label}
      </a> : null
  }

  if (field.type === 'boolean') return (
    <div className="admin-field">
      <Label className="admin-checkbox">
        <input type="checkbox" aria-describedby={descriptionId} checked={value === true}
          onChange={(event) => setValue(event.target.checked)} /> {label}
      </Label>
      {field.description && <p id={descriptionId} className="admin-note">{field.description}</p>}
    </div>
  )

  return (
    <div className="admin-field">
      <Label htmlFor={id}>{label}</Label>
      {field.type === 'multiselect' ? (
        <NativeSelect id={id} className="admin-select w-full" multiple required={field.required} aria-describedby={descriptionId}
          value={Array.isArray(value) ? value : []}
          onChange={(event) => setValue(Array.from(event.currentTarget.selectedOptions, (option) => option.value))}>
          {options.map((option) => <NativeSelectOption key={option.value} value={option.value}>{option.label}</NativeSelectOption>)}
        </NativeSelect>
      ) : options.length && !field.custom ? (
        <NativeSelect id={id} className="admin-select w-full" required={field.required} value={selected} aria-describedby={descriptionId}
          onChange={(event) => {
            const picked = event.currentTarget.value
            setValue(picked === '' ? undefined : number ? Number(picked) : picked)
          }}>
          <NativeSelectOption value="">{t('Pilih')} {label.toLowerCase()}</NativeSelectOption>
          {options.map((option) => <NativeSelectOption key={option.value} value={option.value}>{option.label}</NativeSelectOption>)}
        </NativeSelect>
      ) : (
        <>
          <Input id={id} type={number ? 'number' : field.format === 'email' ? 'email' : 'text'}
            step={field.type === 'integer' ? 1 : 'any'} value={selected} required={field.required} aria-describedby={descriptionId}
            list={options.length ? id + '-options' : undefined} placeholder={field.placeholder} onChange={(event) => {
              const input = event.currentTarget
              setValue(input.value === '' ? undefined : number ? input.valueAsNumber : input.value)
            }} />
          {!!options.length && <datalist id={id + '-options'}>
            {options.map((option) => <NativeSelectOption key={option.value} value={option.value}>{option.label}</NativeSelectOption>)}
          </datalist>}
        </>
      )}
      {field.description && <p id={descriptionId} className="admin-note">{field.description}</p>}
    </div>
  )
}

export default function ProviderSignIn({ token, provider, method, close, connected }: {
  token: string; provider: AIProvider; method: OAuthMethod; close: () => void; connected: () => Promise<void>
}) {
  const [answers, setAnswers] = useState<Record<string, OAuthAnswer>>(() => Object.fromEntries(
    method.fields.flatMap((field) => field.default === undefined ? [] : [[field.key, field.default]]),
  ))
  const [attempt, setAttempt] = useState<OAuthAttempt | null>(null)
  const [status, setStatus] = useState<OAuthState | 'session-expired'>('pending')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [pollError, setPollError] = useState('')
  const [callbackSent, setCallbackSent] = useState(false)
  const loginLink = useRef<HTMLAnchorElement>(null)
  const nextAction = useRef<HTMLButtonElement>(null)
  const visibleFields = method.fields.filter((field) => (field.when ?? []).every(({ key, op, value }) =>
    (answers[key] === value) === (op === 'eq')))

  useEffect(() => {
    if (!attempt) return
    const control = status === 'pending' && !callbackSent ? loginLink.current : nextAction.current
    control?.focus()
  }, [attempt, status, callbackSent])

  useEffect(() => {
    if (!attempt || status !== 'pending' || busy) return
    const controller = new AbortController()
    let timer: number | undefined
    const attemptId = attempt.attempt_id

    async function poll() {
      let delay = 2000
      try {
        const result = await adminApi.providerSignInStatus(token, provider.id, attemptId,
          AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]))
        if (controller.signal.aborted) return
        setPollError('')
        setStatus(result.status)
        if (result.status !== 'pending') return
      } catch (cause) {
        if (controller.signal.aborted) return
        if (cause instanceof ApiError && cause.status === 401) {
          setStatus('session-expired')
          return
        }
        delay = 5000
        setPollError(signInError(cause, t('Status login belum bisa diperiksa. Kami akan coba lagi.')))
      }
      timer = window.setTimeout(poll, delay)
    }
    void poll()
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [attempt, status, busy, token, provider.id])

  async function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setPollError('')
    setCallbackSent(false)
    const supplied = Object.fromEntries(visibleFields
      .filter(({ key, type }) => type !== 'external' && answers[key] !== undefined)
      .map(({ key }) => [key, answers[key]]))
    try {
      const next = await adminApi.beginProviderSignIn(token, provider.id, method.id, supplied, AbortSignal.timeout(28000))
      setStatus('pending')
      setAttempt(next)
    } catch (cause) {
      setError(signInError(cause, t('Login belum bisa dimulai. Periksa isian atau pilih metode lain.')))
    } finally {
      setBusy(false)
    }
  }

  async function submitCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!attempt) return
    const form = event.currentTarget
    const code = String(new FormData(form).get('authorization-code') ?? '').trim()
    if (!code) {
      setError(attempt.paste ? t('Tempel URL callback dari browser.') : t('Masukkan kode otorisasi dari provider.'))
      return
    }
    setBusy(true)
    setError('')
    try {
      await adminApi.completeProviderSignIn(token, provider.id, attempt.attempt_id, code, AbortSignal.timeout(28000))
      form.reset()
      if (attempt.mode === 'code') setStatus('complete')
      else setCallbackSent(true)
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 404) setStatus('expired')
      else setError(signInError(cause, attempt.paste
        ? t('URL callback belum diterima. Salin URL lengkap dari halaman provider.')
        : t('Kode belum diterima. Periksa kembali kode dari provider.')))
    } finally {
      setBusy(false)
    }
  }

  async function cancel() {
    if (!attempt || status !== 'pending') {
      close()
      return
    }
    setBusy(true)
    try {
      await adminApi.cancelProviderSignIn(token, provider.id, attempt.attempt_id, AbortSignal.timeout(6000))
    } catch {
      // OpenCode expires attempts that cannot be cancelled during a connection loss.
    } finally {
      close()
    }
  }

  async function finish() {
    setBusy(true)
    await connected()
  }

  return (
    <AdminDialog title={method.label} description={t('Hubungkan akun {0} ke workspace ini.', provider.name)}
      busy={busy} error={error} onClose={() => void cancel()}>
      {!attempt ? (
        <form className="admin-form" onSubmit={start}>
          <fieldset className="admin-form" disabled={busy}>
            {visibleFields.map((field) => (
              <SignInField key={field.key} field={field} value={answers[field.key]}
                setValue={(value) => setAnswers((current) => {
                  const next = { ...current }
                  if (value === undefined) delete next[field.key]
                  else next[field.key] = value
                  return next
                })} />
            ))}
          </fieldset>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={close}>{t('Batal')}</Button>
            <Button type="submit" disabled={busy}>{busy ? t('Menyiapkan login…') : t('Mulai login')}</Button>
          </DialogFooter>
        </form>
      ) : status === 'pending' ? (
        <>
          {attempt.instructions && <p className="oauth-instructions">{attempt.instructions}</p>}
          <Button asChild variant="outline" className="admin-submit">
            <a ref={loginLink} href={attempt.url} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" /> {t('Buka halaman login')}</a>
          </Button>
          {!callbackSent && (attempt.mode === 'code' || attempt.paste) && (
            <form className="admin-form" onSubmit={submitCode}>
              <CredentialField name="authorization-code" label={attempt.paste ? t('URL callback') : t('Kode otorisasi')}
                autoComplete="off" maxLength={16384} required readOnly={busy} />
              {attempt.paste && <p className="admin-note">{t('Jika browser berhenti di halaman localhost, salin URL lengkap dari bilah alamat.')}</p>}
              <Button type="submit" className="admin-submit" disabled={busy}>
                {busy ? t('Mengirim…') : attempt.paste ? t('Kirim URL callback') : t('Kirim kode otorisasi')}
              </Button>
            </form>
          )}
          <p className="admin-note oauth-status" role="status">
            <LoaderCircle size={16} className="motion-safe:animate-spin" aria-hidden="true" />
            {pollError || (callbackSent ? t('URL diterima. Menunggu konfirmasi dari provider…') : t('Menunggu konfirmasi dari provider…'))}
          </p>
          <DialogFooter><Button ref={nextAction} type="button" variant="outline" disabled={busy}
            onClick={() => void cancel()}>{t('Batalkan')}</Button></DialogFooter>
        </>
      ) : (
        <>
          <p className="oauth-status" role="status">
            {status === 'complete' && <CircleCheck size={18} className="oauth-success" aria-hidden="true" />}
            {status === 'complete' ? t('{0} berhasil dihubungkan.', provider.name)
              : status === 'expired' ? t('Percobaan login sudah kedaluwarsa.')
                : status === 'session-expired' ? expiredSession : t('Provider gagal menyelesaikan login.')}
          </p>
          <DialogFooter>{status === 'complete'
            ? <Button ref={nextAction} type="button" disabled={busy} onClick={() => void finish()}>
              {busy ? t('Memuat katalog…') : t('Selesai')}
            </Button>
            : <><Button ref={status === 'session-expired' ? nextAction : undefined} type="button" variant="outline" onClick={close}>{t('Tutup')}</Button>
              {status !== 'session-expired' && <Button ref={nextAction} type="button"
                onClick={() => { setAttempt(null); setError('') }}>{t('Coba lagi')}</Button>}</>}
          </DialogFooter>
        </>
      )}
    </AdminDialog>
  )
}
