import { t } from '@/i18n'
import { useRef, useState } from 'react'
import { adminApi, PAGE_SIZE } from '@/api'
import type { AccessUser, ActivityPage, Conversation, Turn } from '@/api'
import { Button } from '@/components/ui/button'
import DeleteConversationDialog from '@/components/DeleteConversationDialog'
import { ReplyBadge, turnFailureMessage } from '@/components/ReplyStatus'
import { DialogFooter } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import AdminDialog from './AdminDialog'
import type { AdminRequest } from './AdminDialog'
import { ActivityPagination, ActivityTable, formatActivityTime } from './ActivityPanel'

export type UserInspection = { user: AccessUser; conversations: Conversation[]; log: ActivityPage }

export default function UserHistory({ token, initial, run, busy, error, onClose }: {
  token: string; initial: UserInspection; run: AdminRequest; busy: boolean; error: string; onClose: () => void
}) {
  const { user } = initial
  const [section, setSection] = useState<'chat' | 'activity'>('chat')
  const [includeDeleted, setIncludeDeleted] = useState(true)
  const [conversations, setConversations] = useState(initial.conversations)
  const [moreConversations, setMoreConversations] = useState(initial.conversations.length === PAGE_SIZE)
  const [log, setLog] = useState(initial.log)
  const [selected, setSelected] = useState<Conversation | null>(null)
  const [turns, setTurns] = useState<Turn[]>([])
  const [moreTurns, setMoreTurns] = useState(false)
  const [purgeTarget, setPurgeTarget] = useState<{ conversation: Conversation; turn?: Turn } | null>(null)
  const [purgeOpen, setPurgeOpen] = useState(false)
  const purgeOpener = useRef<HTMLElement | null>(null)
  const sectionHeading = useRef<HTMLHeadingElement | null>(null)

  function confirmPurge(conversation: Conversation, opener: HTMLElement, turn?: Turn) {
    purgeOpener.current = opener
    setPurgeTarget({ conversation, turn })
    setPurgeOpen(true)
  }

  async function purge() {
    if (!purgeTarget) return
    const { conversation, turn } = purgeTarget
    const removed = await run(async (signal) => {
      await adminApi.purgeUserChat(token, user.user_id, conversation.id, turn?.id, signal)
      return true
    }, t('Penghapusan permanen gagal.'))
    if (!removed) return t('Penghapusan permanen gagal.')
    if (turn) setTurns((current) => current.filter(({ id }) => id !== turn.id))
    else {
      setConversations((current) => current.filter(({ id }) => id !== conversation.id))
      setSelected(null)
    }
    setPurgeOpen(false)
  }

  async function viewConversation(conversation: Conversation, older = false) {
    const page = await run((signal) => adminApi.userHistory(
      token, user.user_id, conversation.id, older ? turns.length : 0, signal, includeDeleted,
    ), t('Riwayat percakapan gagal dimuat.'))
    if (page) {
      setSelected(conversation)
      setTurns(older ? [...turns, ...page] : page)
      setMoreTurns(page.length === PAGE_SIZE)
    }
  }

  async function loadConversations() {
    const page = await run((signal) => adminApi.userConversations(token, user.user_id, conversations.length, signal, includeDeleted),
      t('Daftar percakapan gagal dimuat.'))
    if (page) {
      setConversations([...conversations, ...page])
      setMoreConversations(page.length === PAGE_SIZE)
    }
  }

  async function changeDeletedVisibility(next: boolean) {
    const conversation = selected && (next || !selected.deleted_at) ? selected : null
    const result = await run(async (signal) => {
      const [list, history] = await Promise.all([
        adminApi.userConversations(token, user.user_id, 0, signal, next),
        conversation ? adminApi.userHistory(token, user.user_id, conversation.id, 0, signal, next) : null,
      ])
      return { list, history }
    }, t('Riwayat percakapan gagal dimuat.'))
    if (!result) return
    setIncludeDeleted(next)
    setConversations(result.list)
    setMoreConversations(result.list.length === PAGE_SIZE)
    setSelected(conversation)
    setTurns(result.history ?? [])
    setMoreTurns(result.history?.length === PAGE_SIZE)
  }

  async function loadEvents(number: number) {
    const page = await run((signal) => adminApi.activityPage(token, { userId: user.user_id }, number, signal),
      t('Aktivitas pengguna gagal dimuat.'))
    if (page) setLog(page)
  }

  return (
    <AdminDialog title={t('Riwayat {0}', user.name || user.user_id)} description={t('Tinjau riwayat pengguna, termasuk percakapan dan pesan yang sudah dihapus pengguna.')}
      wide busy={busy} error={error} onClose={onClose}>
      <div className="admin-actions" aria-label={t('Tampilan riwayat')}>
        <Button type="button" variant={section === 'chat' ? 'secondary' : 'ghost'} aria-pressed={section === 'chat'}
          disabled={busy} onClick={() => setSection('chat')}>{t('Percakapan')}</Button>
        <Button type="button" variant={section === 'activity' ? 'secondary' : 'ghost'} aria-pressed={section === 'activity'}
          disabled={busy} onClick={() => setSection('activity')}>{t('Aktivitas pengguna')}</Button>
      </div>
      {section === 'chat' && <>
        <h3 className="sr-only" ref={sectionHeading} tabIndex={-1}>{t('Percakapan pengguna')}</h3>
        <Label className="admin-checkbox">
          <input type="checkbox" checked={includeDeleted} disabled={busy}
            onChange={(event) => void changeDeletedVisibility(event.currentTarget.checked)} />
          {t('Tampilkan yang sudah dihapus')}
        </Label>
      </>}
      {section === 'activity' ? (
        <>
          <ActivityPagination page={log} busy={busy} label={t('Paginasi aktivitas pengguna')} onChange={(next) => void loadEvents(next)} />
          <ActivityTable events={log.events} />
        </>
      ) : selected ? (
        <>
          <div className="admin-section-header">
            <h3 className="activity-subheading">{selected.title} {selected.deleted_at && <small>{t('Dihapus pengguna')}</small>}</h3>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setSelected(null)}>{t('Kembali ke daftar')}</Button>
          </div>
          {moreTurns && <Button type="button" variant="outline" disabled={busy}
            onClick={() => void viewConversation(selected, true)}>{t('Muat pesan sebelumnya')}</Button>}
          {!turns.length && <p className="admin-note">{t(includeDeleted ? 'Percakapan ini belum berisi pertanyaan.' : 'Tidak ada pesan yang ditampilkan.')}</p>}
          {turns.length > 0 && <ol className="admin-turns">
            {[...turns].reverse().map((turn) => (
              <li key={turn.id} className="admin-turn">
                <div className="admin-turn-meta">
                  <time className="admin-note" dateTime={turn.created_at}>{formatActivityTime(turn.created_at)}</time>
                  {turn.status === 'completed' && <ReplyBadge type={turn.reply_type} includeGreeting />}
                  {turn.model && <span className="admin-note">{turn.model}</span>}
                  {turn.deleted_at && <span className="admin-note">{t('Dihapus pengguna')}</span>}
                </div>
                <div><strong>{t('Pertanyaan')}</strong><p>{turn.question}</p></div>
                <div><strong>{t('Jawaban')}</strong>
                  <p>{turn.status === 'completed' ? turn.answer : turn.status === 'running' ? t('Lagi diproses…') : turnFailureMessage(turn.failure_code)}</p></div>
                {turn.status === 'completed' && turn.sources.length > 0 && <ul aria-label={t('Sumber jawaban')}>{turn.sources.map((source) =>
                  /^https?:\/\//i.test(source) && <li key={source}><a href={source} target="_blank" rel="noreferrer">{source}</a></li>)}</ul>}
                <Button type="button" variant="ghost" className="min-h-11" disabled={busy || turn.status === 'running'}
                  onClick={(event) => confirmPurge(selected, event.currentTarget, turn)}>{t('Hapus permanen')}</Button>
              </li>
            ))}
          </ol>}
        </>
      ) : (
        <>
          {conversations.length ? (
            <ul className="admin-list" aria-label={t('Percakapan pengguna')}>
              {conversations.map((item) => (
                <li className="admin-row" key={item.id}>
                  <div className="admin-row-label"><strong>{item.title}</strong><span>{formatActivityTime(item.created_at)}</span>
                    {item.deleted_at && <span>{t('Dihapus pengguna')}</span>}
                  </div>
                  <div className="admin-actions">
                    <Button type="button" variant="outline" disabled={busy} onClick={() => void viewConversation(item)}
                      aria-label={t('Buka percakapan {0}', item.title)}>{t('Buka')}</Button>
                    <Button type="button" variant="ghost" disabled={busy} onClick={(event) => confirmPurge(item, event.currentTarget)}>
                      {t('Hapus permanen')}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="admin-note">{t(includeDeleted ? 'Belum ada percakapan.' : 'Tidak ada percakapan yang ditampilkan.')}</p>}
          {moreConversations && <Button type="button" variant="outline" disabled={busy} onClick={() => void loadConversations()}>
            {t('Muat lebih banyak percakapan')}
          </Button>}
        </>
      )}
      <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={onClose}>{t('Tutup')}</Button></DialogFooter>
      {purgeTarget && <DeleteConversationDialog open={purgeOpen} permanent pending={busy} title={purgeTarget.conversation.title}
        turn={!!purgeTarget.turn} onClose={() => setPurgeOpen(false)} onConfirm={purge} onClosed={() => {
          const opener = purgeOpener.current
          if (opener?.isConnected) opener.focus({ preventScroll: true })
          else sectionHeading.current?.focus({ preventScroll: true })
          setPurgeTarget(null)
        }} />}
    </AdminDialog>
  )
}
