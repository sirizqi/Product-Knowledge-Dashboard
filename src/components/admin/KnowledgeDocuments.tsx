import { t, localizedDate } from '@/i18n'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { adminApi, ApiError, isUnauthorized } from '@/api'
import type { KnowledgeDocument, KnowledgeInput } from '@/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { AdminRequest } from './AdminDialog'

const blank: KnowledgeInput = { title: '', owner: '', url: '', updated_on: '', text: '' }
const maxDocuments = 80
const dateLabel = localizedDate({ dateStyle: 'medium', timeZone: 'UTC' })

export default function KnowledgeDocuments({ token, active, run, busy, clearError }: {
  token: string; active: boolean; run: AdminRequest; busy: boolean; clearError: () => void
}) {
  const [documents, setDocuments] = useState<KnowledgeDocument[] | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [draft, setDraft] = useState<{ id: string | null; input: KnowledgeInput } | null>(null)
  const [remove, setRemove] = useState<KnowledgeDocument | null>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [invalidUrl, setInvalidUrl] = useState(false)
  const formHeading = useRef<HTMLHeadingElement>(null)
  const sectionHeading = useRef<HTMLHeadingElement>(null)
  const opener = useRef<HTMLButtonElement | null>(null)
  const removeCancel = useRef<HTMLButtonElement>(null)
  const atLimit = (documents?.length ?? 0) >= maxDocuments

  useEffect(() => {
    const controller = new AbortController()
    void adminApi.knowledgeDocuments(token, AbortSignal.any([controller.signal, AbortSignal.timeout(10000)])).then((result) => {
      if (!controller.signal.aborted) {
        setLoadFailed(false)
        setDocuments(result)
      }
    }).catch(() => { if (!controller.signal.aborted) setLoadFailed(true) })
    return () => controller.abort()
  }, [token, refresh])

  function closeEditor(deleted = false) {
    setDraft(null)
    setRemove(null)
    setError('')
    requestAnimationFrame(() => {
      if (!deleted && opener.current?.isConnected && !opener.current.disabled) opener.current.focus()
      else sectionHeading.current?.focus()
    })
  }

  function change(key: keyof KnowledgeInput, value: string) {
    if (key === 'url') setInvalidUrl(false)
    setDraft((current) => current ? { ...current, input: { ...current.input, [key]: value } } : null)
  }

  async function edit(id: string) {
    setNotice('')
    setError('')
    const result = await run(async (signal) => {
      try {
        return { document: await adminApi.knowledgeDocument(token, id, signal) }
      } catch (cause) {
        if (isUnauthorized(cause)) throw cause
        return { error: t('Dokumen gagal dibuka. Muat ulang daftar lalu coba lagi.') }
      }
    }, t('Dokumen gagal dibuka.'))
    if (result?.error) setError(result.error)
    if (!result?.document) return
    const { title, owner, url, updated_on, text } = result.document
    setInvalidUrl(false)
    setDraft({ id, input: { title, owner, url, updated_on, text } })
    requestAnimationFrame(() => formHeading.current?.focus())
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft) return
    setError('')
    const url = URL.parse(draft.input.url.trim())
    if (!url || url.protocol !== 'https:' || url.username || url.password || /[?#]/.test(draft.input.url)) {
      setInvalidUrl(true)
      event.currentTarget.querySelector<HTMLInputElement>('#document-url')?.focus()
      return
    }
    const { title, owner, text, updated_on } = draft.input
    const result = await run(async (signal) => {
      try {
        return { document: await adminApi.saveKnowledgeDocument(token, draft.id, {
          title: title.trim(), owner: owner.trim(), text: text.trim(), updated_on, url: url.href,
        }, signal) }
      } catch (cause) {
        if (isUnauthorized(cause)) throw cause
        if (cause instanceof ApiError) {
          if (cause.status === 409 && !draft.id) return { error: t('Jumlah dokumen sudah mencapai batas 80. Muat ulang daftar.') }
          if (cause.status === 422) return { error: t('Periksa judul, tanggal, dan isi dokumen. Hapus data pribadi atau kredensial sebelum menyimpan.') }
          if (cause.status === 503) return { error: t('Layanan pengindeksan belum siap. Coba lagi sebentar, ya.') }
        }
        return { error: t('Dokumen gagal diindeks. Coba lagi, ya.') }
      }
    }, t('Dokumen gagal diindeks.'))
    if (result?.error) setError(result.error)
    if (!result?.document) return
    const { document } = result
    setDocuments((current) => [document, ...(current ?? []).filter(({ id }) => id !== document.id)])
    setNotice(t('Dokumen disimpan dan diindeks.'))
    closeEditor()
  }

  async function removeDocument() {
    if (!remove) return
    setError('')
    const deleted = await run(async (signal) => {
      try {
        await adminApi.deleteKnowledgeDocument(token, remove.id, signal)
        return true
      } catch (cause) {
        if (isUnauthorized(cause)) throw cause
        if (cause instanceof ApiError && cause.status === 404) return true
        return false
      }
    }, t('Dokumen gagal dihapus.'))
    if (deleted === false) setError(t('Dokumen gagal dihapus. Coba lagi, ya.'))
    if (!deleted) return
    setDocuments((current) => (current ?? []).filter(({ id }) => id !== remove.id))
    setNotice(t('Dokumen dihapus dari pencarian RAG.'))
    closeEditor(true)
  }

  return <section className="admin-section" aria-labelledby="knowledge-documents-title">
    <div className="admin-section-header">
      <div><h2 id="knowledge-documents-title" tabIndex={-1} ref={sectionHeading}>{t('Dokumen RAG')}</h2><p>{active
        ? t('Agent memakai dokumen ini untuk mencari bukti.')
        : t('Siapkan sumber di sini sebelum mengaktifkan strategi RAG.')}</p></div>
      <Button type="button" disabled={busy || !documents || atLimit || !!draft || !!remove} onClick={(event) => {
        opener.current = event.currentTarget
        clearError()
        setError('')
        setInvalidUrl(false)
        setNotice('')
        setDraft({ id: null, input: blank })
        requestAnimationFrame(() => formHeading.current?.focus())
      }}>{t('Tambah dokumen')}</Button>
    </div>
    {loadFailed && <div className="admin-actions">
      <p className="admin-error" role="alert">{t('Daftar dokumen gagal dimuat.')}</p>
      <Button variant="outline" type="button" onClick={() => { setLoadFailed(false); setRefresh((value) => value + 1) }}>{t('Coba lagi')}</Button>
    </div>}
    {!documents && !loadFailed && <p className="admin-note" role="status">{t('Memuat dokumen…')}</p>}
    {documents?.length === 0 && <p className="admin-note">{t('Belum ada dokumen terindeks.')}</p>}
    {atLimit && <p className="admin-note">{t('Batas {0} dokumen tercapai. Dokumen yang ada masih bisa diedit.', maxDocuments)}</p>}
    {!draft && !remove && error && <p className="admin-error" role="alert">{error}</p>}
    {draft && <div className="agent-inline-editor" aria-labelledby="document-editor-title">
      <h3 id="document-editor-title" ref={formHeading} tabIndex={-1}>{draft.id ? t('Edit dokumen') : t('Tambah dokumen')}</h3>
      <p className="admin-note">{t('Masukkan teks yang boleh dibaca semua pengguna chat, beserta tautan sumbernya.')}</p>
      {error && <p className="admin-error" role="alert">{error}</p>}
      <form className="admin-form" onSubmit={save}>
        <fieldset className="agent-fields" disabled={busy}>
          <div className="agent-fields-grid">
            <div className="admin-field"><Label htmlFor="document-title">{t('Judul')}</Label>
              <Input id="document-title" maxLength={180} required value={draft.input.title} onChange={(event) => change('title', event.currentTarget.value)} />
            </div>
            <div className="admin-field"><Label htmlFor="document-owner">{t('Tim pemilik')}</Label>
              <Input id="document-owner" maxLength={180} required value={draft.input.owner} onChange={(event) => change('owner', event.currentTarget.value)} />
            </div>
          </div>
          <div className="admin-field"><Label htmlFor="document-url">{t('URL sumber')}</Label>
            <Input id="document-url" type="url" required value={draft.input.url} aria-invalid={invalidUrl}
              aria-describedby="document-url-help" onChange={(event) => change('url', event.currentTarget.value)} />
            <p id="document-url-help" className={invalidUrl ? 'admin-error' : 'admin-note'} role={invalidUrl ? 'alert' : undefined}>
              {t('Gunakan URL HTTPS tanpa kredensial, parameter, atau fragmen.')}
            </p>
          </div>
          <div className="admin-field"><Label htmlFor="document-updated">{t('Tanggal pembaruan sumber')}</Label>
            <Input id="document-updated" type="date" required value={draft.input.updated_on} max={new Date().toISOString().slice(0, 10)}
              onChange={(event) => change('updated_on', event.currentTarget.value)} />
          </div>
          <div className="admin-field"><Label htmlFor="document-text">{t('Isi dokumen')}</Label>
            <Textarea id="document-text" maxLength={30000} rows={9} required value={draft.input.text}
              onChange={(event) => change('text', event.currentTarget.value)} aria-describedby="document-text-help" />
            <p id="document-text-help" className="admin-note">{t('Maksimal 30.000 karakter. Indeks dibuat saat dokumen disimpan.')}</p>
          </div>
        </fieldset>
        <div className="admin-actions">
          <Button type="submit" disabled={busy}>{busy ? t('Mengindeks…') : t('Simpan dan indeks')}</Button>
          <Button type="button" variant="outline" disabled={busy} onClick={() => closeEditor()}>{t('Batal')}</Button>
        </div>
      </form>
    </div>}
    {!!documents?.length && <ul className="admin-list">{documents.map((document) => <li className="admin-row" key={document.id}>
      <div className="admin-row-label">
        <strong>{document.title}</strong>
        <span>{document.owner} {t('· Diperbarui')} <time dateTime={document.updated_on}>{dateLabel.format(new Date(document.updated_on))}</time></span>
      </div>
      <div className="admin-actions">
        <Button type="button" variant="outline" disabled={busy || !!draft || !!remove} onClick={(event) => {
          opener.current = event.currentTarget
          void edit(document.id)
        }}>{t('Edit')}</Button>
        <Button type="button" variant="ghost" className="admin-danger" disabled={busy || !!draft || !!remove} onClick={(event) => {
          opener.current = event.currentTarget
          clearError()
          setError('')
          setNotice('')
          setRemove(document)
          requestAnimationFrame(() => removeCancel.current?.focus())
        }}>{t('Hapus')}</Button>
      </div>
      {remove?.id === document.id && <div className="agent-inline-confirm" role="group" aria-label={t('Konfirmasi penghapusan')}>
        <p>{t('Hapus {0} dari pencarian RAG?', document.title)}</p>
        {error && <p className="admin-error" role="alert">{error}</p>}
        <div className="admin-actions">
          <Button type="button" variant="outline" ref={removeCancel} disabled={busy} onClick={() => closeEditor()}>{t('Batal')}</Button>
          <Button type="button" variant="destructive" disabled={busy} onClick={() => void removeDocument()}>{t('Hapus dokumen')}</Button>
        </div>
      </div>}
    </li>)}</ul>}
    <p className="admin-note" role="status">{notice}</p>
  </section>
}
