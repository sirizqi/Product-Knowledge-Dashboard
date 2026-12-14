import { t, localizedDate, getLocale } from '@/i18n'
import { ChevronDown, Copy, Ellipsis, Eye, EyeOff, History, KeyRound, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { adminApi, ApiError } from '@/api'
import type { AccessUser, IssuedToken, NewUser } from '@/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { DialogFooter } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AdminDialog from './AdminDialog'
import type { AdminRequest } from './AdminDialog'
import { formatActivityTime } from './ActivityPanel'
import UserHistory from './UserHistory'
import type { UserInspection } from './UserHistory'

function TokenResult({ issued, onClose }: { issued: IssuedToken; onClose: () => void }) {
  const [visible, setVisible] = useState(false)
  const [message, setMessage] = useState('')

  async function copyToken() {
    try {
      await navigator.clipboard.writeText(issued.token)
      setMessage(t('Token disalin.'))
    } catch {
      setVisible(true)
      setMessage(t('Pilih token di kolom untuk menyalinnya.'))
    }
  }

  return (
    <AdminDialog title={t('Token chat diterbitkan')} description={t('Salin token untuk {0}. Token ini hanya ditampilkan sekali.', issued.user_id)}
      busy={false} onClose={onClose}>
      <div className="admin-form">
        <Label htmlFor="issued-token">{t('Token chat baru')}</Label>
        <Input id="issued-token" type={visible ? 'text' : 'password'} value={issued.token} readOnly autoComplete="off" />
        <div className="admin-actions">
          <Button type="button" variant="outline" onClick={() => setVisible(!visible)}>
            {visible ? <EyeOff /> : <Eye />} {visible ? t('Sembunyikan') : t('Tampilkan')}
          </Button>
          <Button type="button" variant="outline" onClick={() => void copyToken()}><Copy /> {t('Salin token')}</Button>
        </div>
        <p role="status" className="admin-note">{message}</p>
      </div>
      <DialogFooter><Button type="button" onClick={onClose}>{t('Selesai')}</Button></DialogFooter>
    </AdminDialog>
  )
}

type Props = {
  token: string
  users: AccessUser[] | null
  onUsers: (users: AccessUser[]) => void
  run: AdminRequest
  busy: boolean
  error: string
  clearError: () => void
}

const compactTime = localizedDate({ day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

function UserTime({ value, compact }: { value?: string | null; compact?: boolean }) {
  if (!value) return (
    <span className="text-muted-foreground"><span aria-hidden="true">—</span><span className="sr-only">{t('Belum tercatat')}</span></span>
  )
  const full = formatActivityTime(value)
  const date = new Date(value)
  const short = compact && date.getFullYear() === new Date().getFullYear()
  return <time dateTime={value} title={short ? full : undefined}>{short ? compactTime.format(date) : full}</time>
}

function UserActions({ user, busy, canRotate, onHistory, onEdit, onIssue, onRevoke, onDelete }: {
  user: AccessUser; busy: boolean; canRotate: boolean
  onHistory: () => void; onEdit: () => void; onIssue: () => void; onRevoke: () => void; onDelete: () => void
}) {
  const trigger = useRef<HTMLButtonElement>(null)
  const action = useRef<(() => void) | null>(null)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button ref={trigger} type="button" size="icon" variant="ghost" className="icon-control" disabled={busy}
          aria-label={t('Tindakan akun {0}', user.name || user.user_id)}><Ellipsis aria-hidden="true" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48" onCloseAutoFocus={(event) => {
        if (!action.current) return
        event.preventDefault()
        trigger.current?.focus()
        const selected = action.current
        action.current = null
        selected()
      }}>
        <DropdownMenuItem className="min-h-11" onSelect={() => { action.current = onHistory }}>
          <History aria-hidden="true" /> {t('Lihat riwayat')}
        </DropdownMenuItem>
        {!user.deleted_at && <>
          <DropdownMenuItem className="min-h-11" onSelect={() => { action.current = onEdit }}>
            <Pencil aria-hidden="true" /> {user.email ? t('Edit akun') : t('Aktifkan login email')}
          </DropdownMenuItem>
          <DropdownMenuItem className="min-h-11" onSelect={() => { action.current = onIssue }}>
            <KeyRound aria-hidden="true" /> {canRotate && !user.email ? t('Rotasi token chat') : t('Terbitkan token chat')}
          </DropdownMenuItem>
          {canRotate && <DropdownMenuItem variant="destructive" className="min-h-11" onSelect={() => { action.current = onRevoke }}>
            {t('Cabut token chat')}
          </DropdownMenuItem>}
          <DropdownMenuItem variant="destructive" className="min-h-11" onSelect={() => { action.current = onDelete }}>
            <Trash2 aria-hidden="true" /> {t('Hapus akun')}
          </DropdownMenuItem>
        </>}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function UserEditor({ user, busy, error, close, save }: {
  user: AccessUser | null; busy: boolean; error: string; close: () => void
  save: (values: Partial<NewUser>) => Promise<void>
}) {
  const existingAccount = !!user?.email
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const name = String(data.get('name')).trim()
    const email = String(data.get('email')).trim()
    const password = String(data.get('password'))
    if (!name || !email) return
    const values: Partial<NewUser> = {}
    if (name !== user?.name) values.name = name
    if (email !== user?.email) values.email = email
    if (password) values.password = password
    void save(values)
  }
  return (
    <AdminDialog title={!user ? t('Tambah akun') : existingAccount ? t('Edit akun') : t('Aktifkan login email')}
      description={user ? t('Perubahan berlaku untuk ID {0} dan riwayatnya tetap terhubung.', user.user_id) : t('Buat akses chat menggunakan email dan kata sandi.')}
      busy={busy} error={error} onClose={close}>
      <form className="admin-form" onSubmit={submit}>
        <fieldset className="admin-form" disabled={busy}>
          <div className="admin-field"><Label htmlFor="account-name">{t('Nama')}</Label>
            <Input id="account-name" name="name" defaultValue={user?.name ?? ''} maxLength={120} required /></div>
          <div className="admin-field"><Label htmlFor="account-email">{t('Email')}</Label>
            <Input id="account-email" name="email" type="email" autoComplete="off" defaultValue={user?.email ?? ''} required /></div>
          <div className="admin-field"><Label htmlFor="account-password">{existingAccount ? t('Kata sandi baru (opsional)') : t('Kata sandi')}</Label>
            <Input id="account-password" type="password" name="password" autoComplete="new-password" required={!existingAccount}
              minLength={8} maxLength={256} aria-describedby="account-password-tip" />
            <p className="admin-note" id="account-password-tip">{existingAccount ? t('Perubahan email atau kata sandi mengakhiri sesi login email pengguna.') : t('Minimal 8 karakter.')}</p></div>
        </fieldset>
        <DialogFooter>
          <Button variant="outline" type="button" disabled={busy} onClick={close}>{t('Batal')}</Button>
          <Button type="submit" disabled={busy}>{busy ? t('Menyimpan…') : t('Simpan akun')}</Button>
        </DialogFooter>
      </form>
    </AdminDialog>
  )
}

export default function UsersPanel({ token, users: records, onUsers, run, busy, error, clearError }: Props) {
  const users = records ?? []
  const [userId, setUserId] = useState('')
  const [validation, setValidation] = useState('')
  const [confirmation, setConfirmation] = useState<{ userId: string; mode: 'rotate' | 'revoke' | 'delete' } | null>(null)
  const [issued, setIssued] = useState<IssuedToken | null>(null)
  const [editor, setEditor] = useState<{ user: AccessUser | null } | null>(null)
  const [inspection, setInspection] = useState<UserInspection | null>(null)
  const [showDeleted, setShowDeleted] = useState(false)
  const [query, setQuery] = useState('')
  const [tokenStatus, setTokenStatus] = useState<Record<string, boolean>>({})
  const [notice, setNotice] = useState('')

  function updateUser(user: AccessUser) {
    onUsers([...users.filter((item) => item.user_id !== user.user_id), user]
      .sort((a, b) => a.user_id.localeCompare(b.user_id, getLocale())))
  }

  async function saveAccount(values: Partial<NewUser>) {
    if (!editor) return
    if (editor.user && !Object.keys(values).length) { setEditor(null); return }
    const id = editor.user?.user_id
    const saved = await run((signal) => id ? adminApi.updateUser(token, id, values, signal)
      : adminApi.createUser(token, values as NewUser, signal), t('Akun gagal disimpan. Periksa isian dan pastikan email belum digunakan.'))
    if (!saved) return
    updateUser({ ...editor.user, ...saved, enabled: true })
    if (!id) setTokenStatus((current) => ({ ...current, [saved.user_id]: false }))
    setEditor(null)
    setNotice(t('Akun disimpan.'))
  }

  async function issue(id: string) {
    const item = await run((signal) => adminApi.issueToken(token, id, signal), t('Token chat gagal diterbitkan. Coba lagi.'))
    if (!item) return
    const user = users.find(({ user_id }) => user_id === item.user_id)
    updateUser({ ...user, user_id: item.user_id, name: user?.name ?? null, email: user?.email ?? null, enabled: true })
    setTokenStatus((current) => ({ ...current, [item.user_id]: true }))
    setUserId('')
    setConfirmation(null)
    setIssued(item)
  }

  async function addUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    clearError()
    const id = userId.trim()
    if (!id || id === '.' || id === '..' || /[\/\\\u0000-\u001f\u007f]/.test(id)) {
      setValidation(t('Masukkan ID pengguna tanpa garis miring atau karakter kontrol.'))
      return
    }
    const existing = users.find((user) => user.user_id === id)
    if (existing?.deleted_at) {
      setValidation(t('ID ini milik akun yang sudah dihapus.'))
      return
    }
    if (existing?.enabled && (!existing.email || tokenStatus[id] !== false)) {
      setConfirmation({ userId: id, mode: 'rotate' })
      return
    }
    await issue(id)
  }

  async function confirm() {
    if (!confirmation) return
    if (confirmation.mode === 'rotate') {
      await issue(confirmation.userId)
      return
    }
    const id = confirmation.userId
    if (confirmation.mode === 'delete') {
      const deleted = await run(async (signal) => {
        await adminApi.deleteUser(token, id, signal)
        return true
      }, t('Akun gagal dihapus. Muat ulang daftar atau coba lagi.'))
      if (deleted) {
        const user = users.find(({ user_id }) => user_id === id)
        if (user) updateUser({ ...user, enabled: false, deleted_at: new Date().toISOString() })
        setNotice(t('Akun dihapus dan akses chat dicabut.'))
        setConfirmation(null)
      }
      return
    }
    const revoked = await run(async (signal) => {
      try {
        await adminApi.revokeToken(token, id, signal)
      } catch (cause) {
        if (!(cause instanceof ApiError) || cause.status !== 404) throw cause
      }
      return true
    }, t('Token pengguna belum bisa dicabut. Muat ulang daftar atau coba lagi.'))
    if (revoked) {
      const user = users.find(({ user_id }) => user_id === id)
      if (user && !user.email) updateUser({ ...user, enabled: false })
      setTokenStatus((current) => ({ ...current, [id]: false }))
      setNotice(t('Akses token chat dicabut.'))
      setConfirmation(null)
    }
  }

  async function inspect(user: AccessUser) {
    setNotice('')
    const result = await run(async (signal) => {
      const [conversations, log] = await Promise.all([
        adminApi.userConversations(token, user.user_id, 0, signal),
        adminApi.activityPage(token, { userId: user.user_id }, 1, signal),
      ])
      return { user, conversations, log }
    }, t('Riwayat pengguna gagal dimuat.'))
    if (result) setInspection(result)
  }

  const rotating = confirmation?.mode === 'rotate'
  const deleting = confirmation?.mode === 'delete'
  const term = query.trim().toLocaleLowerCase(getLocale())
  const visibleUsers = users.filter(({ deleted_at, name, email, user_id }) => !!deleted_at === showDeleted
    && [name, email, user_id].some((value) => value?.toLocaleLowerCase(getLocale()).includes(term)))

  return (
    <section className="admin-section" aria-labelledby="users-title">
      <div className="admin-section-header">
        <div><h2 id="users-title">{t('Pengguna workspace')}</h2><p>{t('Kelola akun email dan token chat.')}</p></div>
        <div className="admin-actions">
        <Button type="button" variant="outline" disabled={busy} onClick={async () => {
          const updated = await run((signal) => adminApi.users(token, signal), t('Daftar pengguna gagal dimuat. Coba lagi.'))
          if (updated) onUsers(updated)
        }}><RefreshCw /> {t('Muat ulang')}</Button>
        <Button type="button" disabled={busy} onClick={() => { clearError(); setEditor({ user: null }); setNotice('') }}><Plus /> {t('Tambah akun')}</Button>
        </div>
      </div>
      {!confirmation && !editor && !inspection && error && <p className="admin-error" role="alert">{error}</p>}
      <p role="status" className="admin-note">{notice}</p>
      <div className="users-toolbar">
        <div className="admin-actions" role="group" aria-label={t('Filter akun')}>
          <Button type="button" variant={showDeleted ? 'ghost' : 'secondary'} aria-pressed={!showDeleted}
            onClick={() => setShowDeleted(false)}>{t('Akun tersedia')}</Button>
          <Button type="button" variant={showDeleted ? 'secondary' : 'ghost'} aria-pressed={showDeleted}
            onClick={() => setShowDeleted(true)}>{t('Akun dihapus')}</Button>
        </div>
        <Input type="search" className="users-search h-11" aria-label={t('Cari pengguna')} placeholder={t('Cari nama, email, atau ID')}
          value={query} onChange={(event) => setQuery(event.currentTarget.value)} />
      </div>
      {records === null ? (!error && <p className="admin-note" role="status">{t('Memuat pengguna…')}</p>)
        : !visibleUsers.length ? (
          <p className="admin-note" role="status">{term ? t('Tidak ada akun yang cocok.')
            : showDeleted ? t('Belum ada akun yang dihapus.') : t('Belum ada pengguna.')}</p>
        ) : (
        <div className="users-data">
          <p className="admin-note mb-2" role="status">{t('Akun: {0}', visibleUsers.length)}</p>
          <Table className="users-table" containerProps={{
            className: 'users-table-scroll', tabIndex: 0, role: 'region', 'aria-label': t('Tabel akun di workspace'),
          }}>
            <TableCaption className="sr-only">{showDeleted ? t('Akun pengguna yang dihapus') : t('Daftar akun pengguna yang tersedia')}</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className="users-primary-col">{t('Pengguna')}</TableHead>
                <TableHead scope="col" className="users-status-col">{t('Status')}</TableHead>
                <TableHead scope="col">
                  <span className="users-wide">{t('Terakhir aktif')}</span><span className="users-compact">{t('Aktivitas')}</span>
                </TableHead>
                <TableHead scope="col" className="users-wide">{t('Login terakhir')}</TableHead>
                <TableHead scope="col" className="users-wide">{t('Chat terakhir')}</TableHead>
                <TableHead scope="col" className="users-action-cell"><span className="sr-only">{t('Tindakan')}</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleUsers.map((user) => {
                const { user_id, enabled, name, email, deleted_at, last_login_at, last_active_at, last_chat_at } = user
                const canRotate = email ? tokenStatus[user_id] !== false : enabled
                return (
                  <TableRow key={user_id}>
                    <TableHead scope="row" className="users-identity">
                      <strong>{name || user_id}</strong>
                      {email && <span>{email}</span>}
                      {name && <span>{user_id}</span>}
                      {!email && <span>{t('Token chat')}</span>}
                    </TableHead>
                    <TableCell>
                      <Badge variant="outline" className="users-status" data-enabled={enabled && !deleted_at}>
                        {deleted_at ? t('Dihapus') : enabled ? t('Aktif') : t('Nonaktif')}
                      </Badge>
                      {deleted_at && <p className="admin-note mt-1"><UserTime value={deleted_at} /></p>}
                    </TableCell>
                    <TableCell>
                      <span className="users-wide"><UserTime value={last_active_at} /></span>
                      <div className="users-compact">
                        <div><span className="text-muted-foreground">{t('Aktif')} </span><UserTime value={last_active_at} compact /></div>
                        <div><span className="text-muted-foreground">{t('Login')} </span><UserTime value={last_login_at} compact /></div>
                        <div><span className="text-muted-foreground">{t('Chat')} </span><UserTime value={last_chat_at} compact /></div>
                      </div>
                    </TableCell>
                    <TableCell className="users-wide"><UserTime value={last_login_at} /></TableCell>
                    <TableCell className="users-wide"><UserTime value={last_chat_at} /></TableCell>
                    <TableCell className="users-action-cell">
                      <UserActions user={user} busy={busy} canRotate={canRotate}
                        onHistory={() => void inspect(user)}
                        onEdit={() => { clearError(); setNotice(''); setEditor({ user }) }}
                        onIssue={() => {
                          clearError()
                          if (canRotate) setConfirmation({ userId: user_id, mode: 'rotate' })
                          else void issue(user_id)
                        }}
                        onRevoke={() => { clearError(); setConfirmation({ userId: user_id, mode: 'revoke' }) }}
                        onDelete={() => { clearError(); setConfirmation({ userId: user_id, mode: 'delete' }) }} />
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}
      {!showDeleted && <Collapsible>
        <CollapsibleTrigger asChild>
          <Button variant="ghost" type="button" className="users-token-trigger" disabled={busy}>
            <KeyRound aria-hidden="true" /> {t('Terbitkan token dari ID')} <ChevronDown className="users-token-chevron" aria-hidden="true" />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-2">
          <form className="admin-form" onSubmit={addUser}>
            <div className="admin-field">
              <Label htmlFor="user-id">{t('ID pengguna')}</Label>
              <div className="admin-inline">
                <Input id="user-id" value={userId} maxLength={128} required
                  aria-invalid={!!validation} aria-describedby={validation ? 'user-id-error' : undefined}
                  onChange={(event) => { setUserId(event.currentTarget.value); setValidation('') }} />
                <Button type="submit" disabled={busy || !userId.trim()}>{t('Terbitkan token')}</Button>
              </div>
              {validation && <p className="admin-error" id="user-id-error" role="alert">{validation}</p>}
            </div>
          </form>
        </CollapsibleContent>
      </Collapsible>}
      {confirmation && (
        <AdminDialog title={deleting ? t('Hapus akun?') : rotating ? t('Rotasi token?') : t('Cabut token?')}
          description={deleting
            ? t('Cabut semua akses akun {0}. Riwayat dan log masih bisa dibaca admin.', users.find((user) => user.user_id === confirmation.userId)?.name || confirmation.userId)
            : rotating ? t('Jika ada token chat lama untuk {0}, token itu langsung berhenti berlaku.', confirmation.userId)
              : t('Token chat {0} akan berhenti berlaku. Akun email dan riwayat tetap tersimpan.', confirmation.userId)}
          error={error} busy={busy} onClose={() => { setConfirmation(null); clearError() }}>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => { setConfirmation(null); clearError() }}>{t('Batal')}</Button>
            <Button type="button" variant="destructive" disabled={busy} onClick={() => void confirm()}>
              {busy ? t('Memproses…') : deleting ? t('Hapus akun') : rotating ? t('Rotasi token') : t('Cabut token')}
            </Button>
          </DialogFooter>
        </AdminDialog>
      )}
      {editor && <UserEditor user={editor.user} busy={busy} error={error}
        close={() => { setEditor(null); clearError() }} save={saveAccount} />}
      {issued && <TokenResult issued={issued} onClose={() => setIssued(null)} />}
      {inspection && <UserHistory token={token} initial={inspection} run={run} busy={busy} error={error}
        onClose={() => { setInspection(null); clearError() }} />}
    </section>
  )
}
