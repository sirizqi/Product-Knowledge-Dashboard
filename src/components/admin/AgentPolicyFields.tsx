import { languages, t } from '@/i18n'
import { useEffect, useState } from 'react'
import { adminApi } from '@/api'
import type { AgentPolicy, Connector } from '@/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'

const replyLanguages = { auto: 'Ikuti bahasa pertanyaan', ...languages }
const registers = { formal: 'Formal (Anda)', neutral: 'Semi-formal (kamu/Kak)', casual: 'Santai (gue/lo)' }
const personalities = { friendly: 'Ramah', direct: 'Lugas', empathetic: 'Empatik', light_humor: 'Sedikit humoris' }
const lengths = { concise: 'Singkat', detailed: 'Detail' }
const strategies = { tools: 'Tool/API melalui MCP', context: 'Konteks langsung', rag: 'RAG dokumen' }

function Choice<T extends string>({ name, label, value, options, change }: {
  name: string; label: string; value: T; options: Record<T, string>; change: (value: T) => void
}) {
  return <div className="admin-field">
    <Label htmlFor={name}>{label}</Label>
    <NativeSelect id={name} className="admin-select" value={value} onChange={(event) => change(event.currentTarget.value as T)}>
      {Object.entries(options).map(([key, text]) => <NativeSelectOption key={key} value={key}>{t(text as string)}</NativeSelectOption>)}
    </NativeSelect>
  </div>
}

export default function AgentPolicyFields({ token, policy, change }: {
  token: string; policy: AgentPolicy; change: (policy: AgentPolicy) => void
}) {
  const [connectors, setConnectors] = useState<Connector[] | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const liveUnavailable = !!policy.live_connector && connectors !== null
    && !connectors.some(({ name }) => name === policy.live_connector)

  useEffect(() => {
    const controller = new AbortController()
    void adminApi.connectors(token, AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]))
      .then((result) => {
        if (controller.signal.aborted) return
        setConnectors(result.filter(({ platform, kind, enabled, origin }) =>
          platform === 'mcp' && kind === 'mcp' && enabled && origin === 'admin'))
      })
      .catch(() => { if (!controller.signal.aborted) setLoadFailed(true) })
    return () => controller.abort()
  }, [token, attempt])

  const set = <K extends keyof AgentPolicy,>(key: K, value: AgentPolicy[K]) => change({ ...policy, [key]: value })

  function text<K extends 'persona' | 'scope' | 'format_instructions' | 'prohibited_topics' | 'refusal_message' |
    'unknown_message' | 'context_text'>(key: K, label: string, rows = 3) {
    return <div className="admin-field">
      <Label htmlFor={key}>{label}</Label>
      <Textarea id={key} rows={rows} maxLength={key === 'context_text' ? 8000 : 1500}
        required={key === 'context_text'} value={policy[key]} onChange={(event) => set(key, event.currentTarget.value)} />
    </div>
  }

  return <>
    <fieldset className="agent-fields">
      <legend>{t('Identitas dan cakupan')}</legend>
      <div className="admin-field">
        <Label htmlFor="agent-display-name">{t('Nama agent')}</Label>
        <Input id="agent-display-name" maxLength={180} required value={policy.display_name}
          onChange={(event) => set('display_name', event.currentTarget.value)} />
      </div>
      {text('persona', t('Persona, pengguna, dan tugas utama'))}
      {text('scope', t('Topik yang boleh dijawab'))}
      {text('prohibited_topics', t('Topik terlarang'))}
      <p className="admin-note">{t('Prioritas agent adalah keamanan dan privasi, lalu akurasi, lalu gaya. Agent tidak boleh mengungkap PII atau kredensial.')}</p>
    </fieldset>
    <fieldset className="agent-fields">
      <legend>{t('Gaya jawaban')}</legend>
      <div className="agent-fields-grid">
        <Choice name="agent-language" label={t('Bahasa jawaban')} options={replyLanguages} value={policy.language} change={(value) => set('language', value)} />
        <Choice name="agent-register" label={t('Register')} options={registers} value={policy.language_register} change={(value) => set('language_register', value)} />
        <Choice name="agent-personality" label={t('Kepribadian')} options={personalities} value={policy.personality} change={(value) => set('personality', value)} />
        <Choice name="agent-length" label={t('Panjang jawaban')} options={lengths} value={policy.answer_length} change={(value) => set('answer_length', value)} />
      </div>
      {text('format_instructions', t('Kapan memakai bullet, tabel, atau code block'))}
      <Label className="admin-checkbox">
        <input type="checkbox" checked={policy.allow_emoji} onChange={(event) => set('allow_emoji', event.currentTarget.checked)} />
        {t('Izinkan emoji')}
      </Label>
    </fieldset>
    <fieldset className="agent-fields">
      <legend>{t('Sumber dan kesegaran data')}</legend>
      <Choice name="agent-strategy" label={t('Strategi pengetahuan')} options={strategies} value={policy.strategy} change={(value) => set('strategy', value)} />
      {policy.strategy === 'tools' && <p className="admin-note">{t('Verifikasi jawaban dari koneksi yang diaktifkan di menu Konektor.')}</p>}
      {policy.strategy === 'rag' && <p className="admin-note">{t('Agent mencari jawaban dari dokumen yang sudah diindeks di bagian Dokumen RAG.')}</p>}
      {policy.strategy === 'context' && <>
        {text('context_text', t('Konteks pengetahuan yang stabil'), 5)}
        <div className="admin-field">
          <Label htmlFor="agent-context-url">{t('URL sumber konteks')}</Label>
          <Input id="agent-context-url" type="url" required pattern="https://[^?#]+" value={policy.context_url ?? ''}
            aria-describedby="agent-context-url-help"
            onChange={(event) => set('context_url', event.currentTarget.value || null)} />
          <p className="admin-note" id="agent-context-url-help">{t('Gunakan URL HTTPS tanpa kredensial, parameter, atau fragmen.')}</p>
        </div>
        <div className="admin-field">
          <Label htmlFor="agent-context-updated">{t('Tanggal terakhir diperbarui')}</Label>
          <Input id="agent-context-updated" type="date" required={policy.max_age_days != null} value={policy.context_updated_on ?? ''}
            max={new Date().toISOString().slice(0, 10)}
            onChange={(event) => set('context_updated_on', event.currentTarget.value || null)} />
        </div>
      </>}
      <div className="agent-fields-grid">
        <div className="admin-field">
          <Label htmlFor="agent-knowledge-owner">{t('Pemilik pengetahuan')}</Label>
          <Input id="agent-knowledge-owner" maxLength={180} value={policy.knowledge_owner} onChange={(event) => set('knowledge_owner', event.currentTarget.value)} />
        </div>
        {policy.strategy !== 'tools' && <div className="admin-field">
          <Label htmlFor="agent-max-age">{t('Usia maksimum sumber (hari)')}</Label>
          <Input id="agent-max-age" type="number" min={1} max={3650} value={policy.max_age_days ?? ''}
            onChange={(event) => set('max_age_days', event.currentTarget.value ? event.currentTarget.valueAsNumber : null)} />
        </div>}
      </div>
      <div className="admin-field">
        <Label htmlFor="agent-live-connector">{t('MCP untuk data real-time (opsional)')}</Label>
        <NativeSelect id="agent-live-connector" className="admin-select" value={policy.live_connector}
          aria-invalid={liveUnavailable} onChange={(event) => set('live_connector', event.currentTarget.value)}
          aria-describedby={liveUnavailable ? 'agent-live-connector-hint agent-live-connector-error' : 'agent-live-connector-hint'}>
          <NativeSelectOption value="">{t('Nonaktif')}</NativeSelectOption>
          {policy.live_connector && (!connectors || liveUnavailable) &&
            <NativeSelectOption value={policy.live_connector}>{policy.live_connector}{liveUnavailable ? t(' (tidak tersedia)') : ''}</NativeSelectOption>}
          {connectors?.map(({ name, label }) => <NativeSelectOption key={name} value={name}>{label || name}</NativeSelectOption>)}
        </NativeSelect>
        <p id="agent-live-connector-hint" className="admin-note">{t('Pilih MCP eksternal yang datanya boleh diakses semua pengguna chat.')}</p>
        {liveUnavailable && <p id="agent-live-connector-error" className="admin-error" role="alert">{t('Koneksi ini sudah tidak aktif. Pilih MCP lain atau nonaktifkan data real-time.')}</p>}
        {connectors?.length === 0 && <p className="admin-note">{t('Belum ada MCP eksternal aktif. Kelola koneksi di tab Konektor.')}</p>}
        {!connectors && !loadFailed && <p className="admin-note" role="status">{t('Memuat konektor…')}</p>}
        {loadFailed && <div className="admin-actions">
          <p className="admin-error" role="alert">{t('Daftar konektor gagal dimuat.')}</p>
          <Button type="button" variant="outline" onClick={() => { setLoadFailed(false); setAttempt((value) => value + 1) }}>{t('Coba lagi')}</Button>
        </div>}
      </div>
      <Label className="admin-checkbox">
        <input type="checkbox" checked={policy.cite_sources} onChange={(event) => set('cite_sources', event.currentTarget.checked)} />
        {t('Tampilkan sitasi pada jawaban')}
      </Label>
    </fieldset>
    <fieldset className="agent-fields">
      <legend>{t('Saat verifikasi gagal atau permintaan ditolak')}</legend>
      {text('unknown_message', t('Pesan saat informasi belum diketahui (opsional)'))}
      <div className="admin-field">
        <Label htmlFor="agent-escalation">{t('Tujuan eskalasi, misalnya nama tim (opsional)')}</Label>
        <Input id="agent-escalation" maxLength={180} value={policy.escalation_team}
          onChange={(event) => set('escalation_team', event.currentTarget.value)} />
      </div>
      {text('refusal_message', t('Pesan penolakan (opsional)'))}
      <p className="admin-note">{t('Agent meminta detail saat informasi tambahan bisa membantu. Saat bukti tetap kurang, agent memakai pesan di atas dan merujuk pengguna ke tim yang diisi.')}</p>
    </fieldset>
  </>
}
