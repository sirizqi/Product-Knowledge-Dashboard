import { t, useLocale, localizedDate, getLocale } from '@/i18n'
import { LoaderCircle, MessageCircle, Pin } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Dispatch, FormEvent, RefObject, SetStateAction } from 'react'
import { api, isUnauthorized } from '@/api'
import type { AdminSession, Branding, Conversation, UserProfile } from '@/api'
import { ADMIN_ACTIVE_CHAT, ADMIN_EXPIRED_NOTICE, clearAdminSession, readAdminSession, revokeAdminSession } from '@/adminSession'
import AccessDialog from '@/components/AccessDialog'
import UserLogin from '@/components/UserLogin'
import type { WorkspaceSession } from '@/components/UserLogin'
import AppSidebar from '@/components/AppSidebar'
import Composer from '@/components/Composer'
import DeleteConversationDialog from '@/components/DeleteConversationDialog'
import RenameConversationDialog from '@/components/RenameConversationDialog'
import PinnedMessagesDialog from '@/components/PinnedMessagesDialog'
import ThemeToggle from '@/components/ThemeToggle'
import LanguagePicker from '@/components/LanguagePicker'
import { useBranding } from '@/components/Brand'
import Welcome from '@/components/Welcome'
import { Button } from '@/components/ui/button'
import { SidebarInset, SidebarProvider, SidebarTrigger, useSidebar } from '@/components/ui/sidebar'
import { Skeleton } from '@/components/ui/skeleton'
import { ACTIVE_CHAT, useChat } from '@/useChat'

const TOKEN_KEY = 'product-knowledge.token'
const EXPIRY_KEY = 'product-knowledge.expires-at'
const AdminPage = lazy(() => import('@/components/admin/AdminPage'))
const Thread = lazy(() => import('@/components/Thread'))
const headerTime = localizedDate({ hour: '2-digit', minute: '2-digit' })
const isLoginPath = () => /^\/login\/?$/.test(window.location.pathname)

function ChatLoading() {
  return (
    <div className="chat-loading" role="status">
      <p><LoaderCircle className="spin" size={16} aria-hidden="true" /> {t('Memuat percakapan…')}</p>
      <Skeleton className="ml-auto h-14 w-2/3 rounded-xl" />
      <Skeleton className="h-5 w-1/2" /><Skeleton className="h-5 w-3/4" />
    </div>
  )
}

type WorkspaceProps = {
  branding: Branding
  assistantName: string
  token: string
  profile: UserProfile | null
  adminMode: boolean
  draft: string
  input: RefObject<HTMLTextAreaElement | null>
  setDraft: Dispatch<SetStateAction<string>>
  onAccess: (opener: HTMLElement | null) => void
  onUnauthorized: () => void
}

function Workspace({ branding, assistantName, token, profile, adminMode, draft, input, setDraft, onAccess, onUnauthorized }: WorkspaceProps) {
  const state = useChat(token, onUnauthorized, adminMode ? ADMIN_ACTIVE_CHAT : ACTIVE_CHAT)
  const { isMobile, open, openMobile, setOpenMobile } = useSidebar()
  const [deleteTarget, setDeleteTarget] = useState<Conversation | null>(null)
  const [deleteTurnId, setDeleteTurnId] = useState<string | null>(null)
  const [renameTarget, setRenameTarget] = useState<Conversation | null>(null)
  const [pinsOpen, setPinsOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deletionNotice, setDeletionNotice] = useState('')
  const deleteOpener = useRef<HTMLElement | null>(null)
  const renameOpener = useRef<HTMLElement | null>(null)
  const sidebarTrigger = useRef<HTMLButtonElement>(null)
  const afterSidebarClose = useRef<(() => void) | null>(null)
  const scrollPane = useRef<HTMLDivElement>(null)
  const chatContent = useRef<HTMLDivElement>(null)
  const scrollToBottom = useRef(true)
  const olderScrollHeight = useRef<number>(null)
  const { chat } = state
  const currentTitle = state.conversations.find(({ id }) => id === chat.id)?.title
  const lastTurn = chat.turns.at(-1)
  const waiting = state.sending || !!state.runningTurn || chat.loading
  const sidebarOpen = isMobile ? openMobile : open
  const navigationToggle = (
    <SidebarTrigger ref={sidebarTrigger} className="icon-control" type="button"
      aria-label={sidebarOpen ? t('Tutup navigasi') : t('Buka navigasi')}
      aria-expanded={sidebarOpen} aria-controls={!isMobile || sidebarOpen ? 'workspace-sidebar' : undefined} />
  )

  useLayoutEffect(() => {
    const pane = scrollPane.current
    if (!pane) return
    if (!chat.id) {
      pane.scrollTop = 0
    } else if (olderScrollHeight.current !== null && !state.olderLoading) {
      pane.scrollTop += pane.scrollHeight - olderScrollHeight.current
      olderScrollHeight.current = null
    } else if (scrollToBottom.current) {
      pane.scrollTop = pane.scrollHeight
    }
  }, [chat.id, chat.turns, chat.loading, state.olderLoading])

  useEffect(() => {
    const pane = scrollPane.current
    const content = chatContent.current
    if (!chat.id || !pane || !content) return

    const resize = new ResizeObserver(() => {
      if (scrollToBottom.current && olderScrollHeight.current === null) pane.scrollTop = pane.scrollHeight
    })
    resize.observe(content)
    return () => resize.disconnect()
  }, [chat.id])

  useEffect(() => {
    if (!deletionNotice) return
    const timer = window.setTimeout(() => setDeletionNotice(''), 5000)
    return () => window.clearTimeout(timer)
  }, [deletionNotice])

  function startChat(id: string | null) {
    if (isMobile) setOpenMobile(false)
    if (id === chat.id && id !== null && !state.error) return
    setDraft('')
    olderScrollHeight.current = null
    scrollToBottom.current = !!id
    state.select(id)
    if (!id && !isMobile) input.current?.focus({ preventScroll: true })
  }

  function afterNavigation(opener: HTMLElement, action: (nextOpener: HTMLElement | null) => void) {
    if (!isMobile) {
      action(opener)
      return
    }
    afterSidebarClose.current = () => action(sidebarTrigger.current)
    setOpenMobile(false)
  }

  function confirmDeletion(conversation: Conversation, opener: HTMLElement) {
    afterNavigation(opener, (nextOpener) => {
      deleteOpener.current = nextOpener
      setDeletionNotice('')
      setDeleteTarget(conversation)
      setDeleteOpen(true)
    })
  }

  async function deleteConversation() {
    if (!deleteTarget) return
    const wasActive = chat.id === deleteTarget.id
    const result = await state.removeConversation(deleteTarget.id)
    if (!result.ok) return result.message
    if (wasActive) {
      setDraft('')
      olderScrollHeight.current = null
      scrollToBottom.current = false
      if (!isMobile) deleteOpener.current = input.current
    }
    setDeletionNotice(result.alreadyGone ? t('Percakapan sudah tidak tersedia.') : t('Percakapan dihapus.'))
    setDeleteOpen(false)
  }

  function renameConversation(conversation: Conversation, opener: HTMLElement) {
    afterNavigation(opener, (nextOpener) => {
      renameOpener.current = nextOpener
      setRenameTarget(conversation)
    })
  }

  function confirmTurnDeletion(turn: string, opener: HTMLElement) {
    deleteOpener.current = opener
    setDeleteTurnId(turn)
    setDeleteOpen(true)
  }

  function restoreSidebarFocus(event: Event) {
    event.preventDefault()
    const action = afterSidebarClose.current
    afterSidebarClose.current = null
    if (action) action()
    else sidebarTrigger.current?.focus({ preventScroll: true })
  }

  function fill(question: string) {
    setDraft(question)
    input.current?.focus({ preventScroll: true })
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const question = draft.trim()
    if (!question || waiting) return
    if (!token) {
      onAccess(document.activeElement instanceof HTMLElement ? document.activeElement : input.current)
      return
    }
    scrollToBottom.current = true
    if (await state.send(question)) {
      setDraft((current) => current.trim() === question ? '' : current)
    }
  }

  function answerAgain(question: string) {
    if (waiting) return
    scrollToBottom.current = true
    input.current?.focus({ preventScroll: true })
    void state.send(question)
  }

  function continueReply(question?: string) {
    if (question) setDraft((current) => current.trim() ? current : question)
    input.current?.focus({ preventScroll: true })
  }

  return (
    <>
      <a className="skip-link" href="#question">{t('Lewati ke kolom pertanyaan')}</a>
      <AppSidebar branding={branding} token={token} profileName={adminMode ? t('Administrator') : profile?.name}
        adminMode={adminMode} state={state} onSelect={startChat}
        onAccess={(opener) => afterNavigation(opener, onAccess)} onDelete={confirmDeletion} onRename={renameConversation}
        onPin={async (conversation) => {
          setDeletionNotice(await state.updateConversation(conversation.id, { pinned: !conversation.pinned_at })
            || (conversation.pinned_at ? t('Sematan dilepas.') : t('Percakapan disematkan.')))
        }} onMobileClose={restoreSidebarFocus} />

      <SidebarInset className="chat-main">
        <header className="topbar">
          <div className="topbar-label">
            {isMobile && navigationToggle}
            <div className="topbar-copy">
              <h1 className="topbar-title" title={currentTitle}>{currentTitle ?? (adminMode ? t('Chat admin') : t('Ruang tanya'))}</h1>
              {lastTurn && <p>{adminMode && <>{t('Chat admin')} · </>}{t('{0} pertanyaan · diperbarui {1}', chat.turns.length.toLocaleString(getLocale()) + (chat.hasOlder ? '+' : ''), headerTime.format(new Date(lastTurn.finished_at ?? lastTurn.created_at)))}</p>}
            </div>
          </div>
          <div className="topbar-actions">
            {!isMobile && navigationToggle}
            {chat.id && <Button type="button" variant="ghost" size="icon" className="icon-control"
              aria-label={t('Pesan yang disematkan')} title={t('Pesan yang disematkan')} onClick={() => setPinsOpen(true)}>
              <Pin aria-hidden="true" />
            </Button>}
            <LanguagePicker />
            <ThemeToggle />
          </div>
        </header>

        <div ref={scrollPane} className="main-scroll" onScroll={(event) => {
          const pane = event.currentTarget
          scrollToBottom.current = pane.scrollHeight - pane.clientHeight - pane.scrollTop < 100
        }}>
          <div ref={chatContent} className="content">
            {!chat.id && <Welcome onTopic={fill} />}
            {chat.loading && <ChatLoading />}
            {chat.id && !chat.loading && chat.turns.length === 0 && !state.error && (
              <div className="empty-chat">
                <span className="dialog-icon"><MessageCircle size={24} aria-hidden="true" /></span>
                <h2>{t('Belum ada pesan')}</h2><p>{t('Tulis pertanyaan untuk memulai percakapan ini.')}</p>
              </div>
            )}
            {chat.hasOlder && (
              <Button variant="outline" className="older-button" type="button" disabled={state.olderLoading} onClick={() => {
                olderScrollHeight.current = scrollPane.current?.scrollHeight ?? null
                void state.loadOlder()
              }}>{state.olderLoading ? t('Memuat…') : t('Muat pesan sebelumnya')}</Button>
            )}
            {chat.turns.length > 0 && (
              <Suspense fallback={<ChatLoading />}>
                <Thread assistantName={assistantName} turns={chat.turns} onRetry={fill}
                  onAnswerAgain={answerAgain} onContinue={continueReply} waiting={waiting}
                  editing={waiting || state.editing || state.deleting || state.olderLoading}
                  onDelete={confirmTurnDeletion} onPin={async (turn, pinned) => {
                    setDeletionNotice(await state.updateTurn(turn, pinned)
                      || (pinned ? t('Pesan disematkan.') : t('Sematan dilepas.')))
                  }} />
              </Suspense>
            )}
          </div>
        </div>

        <Composer input={input} draft={draft} signedIn={!!token} sending={state.sending} waiting={waiting}
          actionError={state.error} streamError={state.streamError} onChange={setDraft} onSubmit={submit}
          onAccess={onAccess} onDismissError={state.dismissError} onReconnect={state.reconnect}
          onReload={chat.id && chat.turns.length === 0 ? () => state.select(chat.id) : undefined} />
      </SidebarInset>
      {(deleteTarget || deleteTurnId) && (
        <DeleteConversationDialog open={deleteOpen} pending={state.deleting || state.editing}
          title={deleteTarget?.title || t('Percakapan tanpa judul')} turn={!!deleteTurnId} permanent={adminMode}
          onClose={() => setDeleteOpen(false)} onConfirm={async () => {
            if (!deleteTurnId) return deleteConversation()
            const error = await state.updateTurn(deleteTurnId)
            if (error) return error
            deleteOpener.current = input.current
            setDeletionNotice(t('Pesan dihapus.'))
            setDeleteOpen(false)
          }}
          onClosed={() => {
            const opener = deleteOpener.current
            if (opener?.isConnected) opener.focus({ preventScroll: true })
            else sidebarTrigger.current?.focus({ preventScroll: true })
            setDeleteTarget(null)
            setDeleteTurnId(null)
          }} />
      )}
      {renameTarget && <RenameConversationDialog title={renameTarget.title} pending={state.editing}
        onClose={() => setRenameTarget(null)} onClosed={() => renameOpener.current?.focus({ preventScroll: true })}
        onConfirm={async (title) => {
          const error = await state.updateConversation(renameTarget.id, { title })
          if (error) return error
          setRenameTarget(null)
          setDeletionNotice(t('Judul percakapan diperbarui.'))
        }} />}
      {pinsOpen && chat.id && <PinnedMessagesDialog token={token} id={chat.id} onUnauthorized={onUnauthorized}
        onClose={() => setPinsOpen(false)} />}
      <div role="status" className={deletionNotice ? 'deletion-notice' : 'sr-only'}>{deletionNotice}</div>
    </>
  )
}

function Chat({ branding, assistantName, adminSession }: { branding: Branding; assistantName: string; adminSession?: AdminSession }) {
  const adminMode = !!adminSession
  const [token, setToken] = useState(() => adminSession?.access_token ?? sessionStorage.getItem(TOKEN_KEY) ?? '')
  const [expiresAt, setExpiresAt] = useState(() => adminSession?.expires_at ?? sessionStorage.getItem(EXPIRY_KEY))
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [draft, setDraft] = useState('')
  const [accessOpen, setAccessOpen] = useState(false)
  const [loginPage, setLoginPage] = useState(() => !adminMode && isLoginPath())
  const [notice, setNotice] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const input = useRef<HTMLTextAreaElement>(null)
  const accessOpener = useRef<HTMLElement | null>(null)
  const focusChat = useRef(false)

  const showLogin = useCallback(() => {
    setAccessOpen(false)
    if (!isLoginPath()) window.history.pushState({ fromChat: true }, '', '/login')
    setLoginPage(true)
  }, [])

  const returnToChat = useCallback(() => {
    focusChat.current = true
    window.history.replaceState(null, '', '/')
    setLoginPage(false)
  }, [])

  function cancelLogin() {
    if (window.history.state?.fromChat) window.history.back()
    else returnToChat()
  }

  useEffect(() => {
    if (adminMode) return
    function updatePage() {
      const login = isLoginPath()
      focusChat.current = !login
      if (login && token) {
        returnToChat()
      } else {
        setLoginPage(login)
      }
    }
    window.addEventListener('popstate', updatePage)
    return () => window.removeEventListener('popstate', updatePage)
  }, [adminMode, token, returnToChat])

  useEffect(() => {
    if (loginPage && token) returnToChat()
  }, [loginPage, token, returnToChat])

  useLayoutEffect(() => {
    if (loginPage || !focusChat.current) return
    focusChat.current = false
    const field = input.current
    if (!field) return
    field.focus({ preventScroll: true })
    field.setSelectionRange(field.value.length, field.value.length)
  }, [loginPage])

  function openAccess(opener: HTMLElement | null) {
    setNotice('')
    if (!token) {
      showLogin()
      return
    }
    accessOpener.current = opener
    setLogoutError('')
    setAccessOpen(true)
  }

  function closeAccess() {
    setAccessOpen(false)
  }

  function connect(session: WorkspaceSession) {
    sessionStorage.removeItem(ACTIVE_CHAT)
    sessionStorage.setItem(TOKEN_KEY, session.token)
    sessionStorage.setItem(EXPIRY_KEY, session.expiresAt)
    accessOpener.current = null
    setToken(session.token)
    setExpiresAt(session.expiresAt)
    setProfile(session.profile ?? null)
    returnToChat()
  }

  const clearToken = useCallback(() => {
    sessionStorage.removeItem(TOKEN_KEY)
    sessionStorage.removeItem(EXPIRY_KEY)
    sessionStorage.removeItem(ACTIVE_CHAT)
    setToken('')
    setExpiresAt(null)
    setProfile(null)
  }, [])

  const unauthorized = useCallback(() => {
    if (adminMode) {
      clearAdminSession()
      window.location.replace('/admin/chat?reason=expired')
      return
    }
    clearToken()
    accessOpener.current = null
    setNotice(t('Sesi chatmu sudah habis. Masuk lagi buat lanjut, ya.'))
    showLogin()
  }, [adminMode, clearToken, showLogin])

  async function disconnect() {
    if (adminMode) {
      if (signingOut) return
      setSigningOut(true)
      setLogoutError('')
      try {
        await revokeAdminSession(token, AbortSignal.timeout(5000))
        window.location.replace('/admin/chat')
      } catch {
        setLogoutError(t('Belum bisa keluar dari sesi admin. Cek koneksi, lalu coba lagi.'))
        setSigningOut(false)
      }
      return
    }
    if (signingOut) return
    setSigningOut(true)
    setLogoutError('')
    try {
      await api.logout(token, AbortSignal.timeout(5000))
    } catch (error) {
      if (!isUnauthorized(error)) {
        setLogoutError(t('Sesi belum bisa diakhiri. Cek koneksi lalu coba lagi.'))
        return
      }
    } finally {
      setSigningOut(false)
    }
    clearToken()
    setDraft('')
    closeAccess()
  }

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    const remaining = expiresAt ? Date.parse(expiresAt) - Date.now() : NaN
    if (remaining <= 0 || (!adminMode && !Number.isFinite(remaining))) {
      unauthorized()
      return
    }
    const timer = Number.isFinite(remaining) ? window.setTimeout(unauthorized, remaining) : undefined
    const checkExpiry = () => { if (expiresAt && Date.parse(expiresAt) <= Date.now()) unauthorized() }
    document.addEventListener('visibilitychange', checkExpiry)
    window.addEventListener('focus', checkExpiry)
    if (!adminMode) {
      void api.profile(token, controller.signal).then((user) => {
        if (!controller.signal.aborted) setProfile(user)
      }).catch((error: unknown) => {
        if (!controller.signal.aborted && isUnauthorized(error)) unauthorized()
      })
    }
    return () => {
      controller.abort()
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', checkExpiry)
      window.removeEventListener('focus', checkExpiry)
    }
  }, [token, expiresAt, adminMode, unauthorized])

  if (!adminMode && loginPage) {
    return <UserLogin branding={branding} notice={t(notice)} onConnect={connect} onBack={cancelLogin} />
  }

  return (
    <SidebarProvider className="workspace">
      <Workspace branding={branding} assistantName={assistantName} key={token} token={token} profile={profile} adminMode={adminMode}
        draft={draft} input={input} setDraft={setDraft}
        onUnauthorized={unauthorized} onAccess={openAccess} />
      <AccessDialog open={accessOpen} adminMode={adminMode} profile={profile}
        expiresAt={expiresAt} signingOut={signingOut} logoutError={logoutError}
        onClose={closeAccess}
        restoreFocus={() => {
          const opener = accessOpener.current
          if (opener?.isConnected) opener.focus({ preventScroll: true })
          else input.current?.focus({ preventScroll: true })
        }}
        onDisconnect={() => void disconnect()} />
    </SidebarProvider>
  )
}

export default function App() {
  useLocale()
  const [branding, setBranding, assistantName] = useBranding()
  const adminChat = /^\/admin\/chat\/?$/.test(window.location.pathname)
  const adminRoute = adminChat || /^\/admin\/?$/.test(window.location.pathname)
  const [savedAdmin] = useState(() => adminRoute ? readAdminSession() : { session: null, expired: false })

  useEffect(() => {
    if (!adminRoute) return
    function restore(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload()
    }
    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [adminRoute])

  if (adminChat && savedAdmin.session) return <Chat branding={branding} assistantName={assistantName} adminSession={savedAdmin.session} />
  if (adminRoute) {
    const expired = savedAdmin.expired || new URLSearchParams(window.location.search).get('reason') === 'expired'
    return (
      <Suspense fallback={<p className="p-6" role="status">{t('Memuat administrasi…')}</p>}>
        <AdminPage branding={branding} onBranding={setBranding} initialSession={savedAdmin.session}
          initialNotice={expired ? ADMIN_EXPIRED_NOTICE : ''} destination={adminChat ? 'chat' : 'settings'} />
      </Suspense>
    )
  }
  return <Chat branding={branding} assistantName={assistantName} />
}
