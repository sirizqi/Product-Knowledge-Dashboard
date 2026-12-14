import { t, localizedDate } from '@/i18n'
import { RefreshCw } from 'lucide-react'
import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { adminApi, ApiError, isUnauthorized } from '@/api'
import type { AgentProfile } from '@/api'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { AdminRequest } from './AdminDialog'
import AgentPolicyFields from './AgentPolicyFields'
import KnowledgeDocuments from './KnowledgeDocuments'

const maxInstructions = 12000
const formatUpdated = localizedDate({ dateStyle: 'medium', timeStyle: 'short' })
type AgentDraft = Pick<AgentProfile, 'instructions' | 'policy'>

function AgentEditor({ token, agent, onSaved, run, busy, clearError }: {
  token: string; agent: AgentProfile; onSaved: (agent: AgentProfile) => void
  run: AdminRequest; busy: boolean; clearError: () => void
}) {
  const [draft, setDraft] = useState<AgentDraft | null>(null)
  const [confirmRestore, setConfirmRestore] = useState(false)
  const [pending, setPending] = useState<'save' | 'restore' | null>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const restoreButton = useRef<HTMLButtonElement>(null)
  const restoreCancel = useRef<HTMLButtonElement>(null)

  const baseline = {
    instructions: agent.policy && !agent.updated_at ? '' : agent.instructions,
    policy: agent.policy,
  }
  const { instructions, policy } = draft ?? baseline
  const instructionId = `${agent.id}-instructions`
  const changed = instructions.trim() !== baseline.instructions.trim()
    || JSON.stringify(policy) !== JSON.stringify(baseline.policy)
  const canSave = (policy || instructions.trim()) && (changed || (policy && !agent.updated_at))

  function change(next: AgentDraft) {
    setDraft(next)
    setNotice('')
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSave || busy || confirmRestore) return
    setPending('save')
    setNotice('')
    setError('')
    const fallback = t('Pengaturan belum bisa diterapkan di OpenCode. Coba lagi sebentar, ya.')
    const result = await run(async (signal) => {
      try {
        return { profile: await adminApi.saveAgent(token, agent.id, instructions.trim(), policy, signal) }
      } catch (cause) {
        if (isUnauthorized(cause)) throw cause
        return { error: cause instanceof ApiError && cause.status === 422
          ? t('Periksa isian, URL sumber, dan MCP aktif. Pastikan instruksi bebas dari data pribadi atau kredensial.')
          : fallback }
      }
    }, fallback)
    setPending(null)
    if (result?.error) setError(result.error)
    if (!result?.profile) return
    onSaved(result.profile)
    setDraft(null)
    setNotice(t('Pengaturan disimpan dan berlaku mulai balasan berikutnya.'))
  }

  async function restore() {
    setPending('restore')
    setError('')
    const fallback = t('Pengaturan bawaan gagal dipulihkan. Coba lagi, ya.')
    const result = await run(async (signal) => {
      try {
        return { profile: await adminApi.resetAgent(token, agent.id, signal) }
      } catch (cause) {
        if (isUnauthorized(cause)) throw cause
        return { error: fallback }
      }
    }, fallback)
    setPending(null)
    if (result?.error) setError(result.error)
    if (!result?.profile) return
    onSaved(result.profile)
    setDraft(null)
    setConfirmRestore(false)
    setNotice(t('Pengaturan bawaan dipulihkan.'))
    heading.current?.focus()
  }

  function openRestore() {
    clearError()
    setError('')
    setNotice('')
    setConfirmRestore(true)
    requestAnimationFrame(() => restoreCancel.current?.focus())
  }

  function cancelRestore() {
    setConfirmRestore(false)
    setError('')
    requestAnimationFrame(() => restoreButton.current?.focus())
  }

  return (
    <section className="agent-editor" aria-labelledby={`${agent.id}-heading`}>
      <div className="admin-row-label">
        <h3 id={`${agent.id}-heading`} tabIndex={-1} ref={heading}>{policy ? t('Agent pengetahuan') : t('Klasifikasi cakupan')}</h3>
        {agent.updated_at
          ? <span>{t('Terakhir disimpan')} <time dateTime={agent.updated_at}>{formatUpdated.format(new Date(agent.updated_at))}</time></span>
          : <span>{t('Memakai pengaturan bawaan')}</span>}
      </div>
      <form className="agent-form" onSubmit={save}>
        {policy && <fieldset className="agent-policy-grid" aria-label={t('Pengaturan agent pengetahuan')} disabled={busy}>
          <AgentPolicyFields token={token} policy={policy} change={(next) => change({ instructions, policy: next })} />
        </fieldset>}
        <div className="admin-field">
          <Label htmlFor={instructionId}>{policy ? t('Instruksi tambahan (opsional)') : t('Instruksi klasifikasi')}</Label>
          <Textarea id={instructionId} rows={policy ? 4 : 10} maxLength={maxInstructions} value={instructions}
            required={!policy} readOnly={busy} aria-describedby={`${instructionId}-hint`}
            onChange={(event) => change({ policy, instructions: event.currentTarget.value })} />
          <p className="admin-note" id={`${instructionId}-hint`}>{t('Maksimal 12.000 karakter.')}</p>
        </div>
        <div className="agent-form-footer">
          {error && <p className="admin-error" role="alert">{error}</p>}
          <p className="admin-note" role="status">{notice}</p>
          <div className="admin-actions">
            <Button type="submit" disabled={busy || !canSave || confirmRestore}>
              {pending === 'save' ? t('Menyimpan…') : policy ? t('Simpan pengaturan') : t('Simpan instruksi')}
            </Button>
            {changed && <Button type="button" variant="ghost" disabled={busy || confirmRestore} onClick={() => {
              setDraft(null)
              setError('')
              setNotice(t('Perubahan dibatalkan.'))
            }}>{t('Batalkan perubahan')}</Button>}
            {agent.updated_at && !confirmRestore && <Button type="button" variant="outline" ref={restoreButton}
              disabled={busy} onClick={openRestore}>{t('Pulihkan bawaan')}</Button>}
          </div>
          {confirmRestore && <div className="agent-inline-confirm" role="group" aria-label={t('Konfirmasi pemulihan')}>
            <p>{t('Pengaturan saat ini akan diganti dengan pengaturan bawaan.')}</p>
            <div className="admin-actions">
              <Button type="button" variant="outline" disabled={busy} ref={restoreCancel} onClick={cancelRestore}>{t('Batal')}</Button>
              <Button type="button" variant="destructive" disabled={busy} onClick={() => void restore()}>
                {pending === 'restore' ? t('Memulihkan…') : t('Pulihkan pengaturan')}
              </Button>
            </div>
          </div>}
        </div>
      </form>
    </section>
  )
}

export default function AgentPanel({ token, agents, onAgents, run, busy, error, clearError, reload }: {
  token: string; agents: AgentProfile[] | null; onAgents: (agents: AgentProfile[]) => void
  run: AdminRequest; busy: boolean; error: string; clearError: () => void; reload: () => void
}) {
  const knowledgeAgent = agents?.find(({ id }) => id === 'product-knowledge')

  function update(saved: AgentProfile) {
    onAgents((agents ?? []).map((agent) => agent.id === saved.id ? saved : agent))
  }

  return (
    <>
      <section className="admin-section" aria-labelledby="agent-heading">
        <div className="admin-section-header">
          <div><h2 id="agent-heading">{t('Agent OpenCode')}</h2><p>{t('Atur cara agent mencari jawaban dan memilah pertanyaan.')}</p></div>
          <Button type="button" variant="outline" onClick={reload} disabled={busy}><RefreshCw aria-hidden="true" /> {t('Muat ulang')}</Button>
        </div>
        {!agents && !error && <p className="admin-note" role="status">{t('Memuat agent…')}</p>}
        {error && <p className="admin-error" role="alert">{error}</p>}
        {agents?.length === 0 && <p className="admin-note">{t('Belum ada agent yang bisa diatur.')}</p>}
        {agents?.map((agent) => <AgentEditor key={agent.id} agent={agent} token={token} onSaved={update}
          run={run} busy={busy} clearError={clearError} />)}
      </section>
      {knowledgeAgent && <KnowledgeDocuments token={token} active={knowledgeAgent.policy?.strategy === 'rag'}
        run={run} busy={busy} clearError={clearError} />}
    </>
  )
}
