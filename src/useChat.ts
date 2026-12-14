import { t } from '@/i18n'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ApiError, errorMessage, eventsPath, isUnauthorized, PAGE_SIZE, streamTurn } from './api'
import type { Conversation, Turn } from './api'

export const ACTIVE_CHAT = 'product-knowledge.active-chat'

export type DisplayTurn = Turn & { streamPath?: string; revealAnswer?: boolean }
type Chat = {
  id: string | null
  turns: DisplayTurn[]
  loading: boolean
  hasOlder: boolean
}

const emptyChat: Chat = { id: null, turns: [], loading: false, hasOlder: false }

function orderConversations(items: Conversation[]) {
  return [...items].sort((a, b) => (b.pinned_at ?? '').localeCompare(a.pinned_at ?? '')
    || b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))
}

export function useChat(token: string, onUnauthorized: () => void, activeChatKey: string) {
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [chat, setChat] = useState<Chat>(() => {
    const id = token ? sessionStorage.getItem(activeChatKey) : null
    return { ...emptyChat, id, loading: !!id }
  })
  const [listLoading, setListLoading] = useState(!!token)
  const [hasMore, setHasMore] = useState(false)
  const [listError, setListError] = useState('')
  const [olderLoading, setOlderLoading] = useState(false)
  const [error, setError] = useState('')
  const [streamError, setStreamError] = useState('')
  const [streamAttempt, setStreamAttempt] = useState(0)
  const [sending, setSending] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [editing, setEditing] = useState(false)

  const lifetime = useRef<AbortController>(null)
  const listRequest = useRef<AbortController>(null)
  const listLoaded = useRef(false)
  const deleteLock = useRef(false)
  const editLock = useRef(false)
  const submitLock = useRef(false)
  const lastRequest = useRef<{ chatId: string; question: string; id: string }>(null)
  const runningTurn = chat.turns.find((turn) => turn.status === 'running')
  const turnId = runningTurn?.id
  const streamPath = runningTurn?.streamPath
  const { id: activeId, loading: historyLoading } = chat

  function handleError(cause: unknown, setMessage: (message: string) => void) {
    if (isUnauthorized(cause)) onUnauthorized()
    else setMessage(errorMessage(cause))
  }

  const loadList = useCallback(async (offset: number, preserveNew = false) => {
    if (deleteLock.current) return
    listRequest.current?.abort()
    const controller = new AbortController()
    listRequest.current = controller
    const signal = AbortSignal.any([lifetime.current!.signal, controller.signal])
    setListLoading(true)
    setListError('')
    try {
      const items = await api.conversations(token, offset, signal)
      if (signal.aborted) return
      listLoaded.current = true
      setConversations((current) => {
        if (preserveNew) return orderConversations([...current.filter((saved) => !items.some((item) => item.id === saved.id)), ...items])
        if (!offset) return items
        return [...current, ...items.filter((item) => !current.some((saved) => saved.id === item.id))]
      })
      setHasMore(items.length === PAGE_SIZE)
    } catch (cause) {
      if (!signal.aborted) {
        if (isUnauthorized(cause)) onUnauthorized()
        else setListError(errorMessage(cause))
      }
    } finally {
      if (!signal.aborted) setListLoading(false)
    }
  }, [token, onUnauthorized])

  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    if (token) void loadList(0, true)
    return () => controller.abort()
  }, [token, loadList])

  const loadConversations = useCallback((reset = false) => loadList(reset ? 0 : conversations.length),
    [conversations.length, loadList])

  useEffect(() => {
    if (!token || !activeId || !historyLoading) return

    const controller = new AbortController()
    api.history(token, activeId, 0, controller.signal).then((turns) => {
      setChat({ id: activeId, turns: turns.reverse(), loading: false, hasOlder: turns.length === PAGE_SIZE })
    }).catch((cause) => {
      if (controller.signal.aborted) return
      if (isUnauthorized(cause)) {
        onUnauthorized()
        return
      }
      if (cause instanceof ApiError && cause.status === 404) {
        sessionStorage.removeItem(activeChatKey)
        setChat(emptyChat)
      } else {
        setChat((current) => ({ ...current, loading: false }))
      }
      setError(errorMessage(cause))
    })
    return () => controller.abort()
  }, [token, activeId, historyLoading, onUnauthorized, activeChatKey])

  useEffect(() => {
    if (!activeId || !turnId) return

    const controller = new AbortController()
    const path = streamPath ?? eventsPath(activeId, turnId)
    setStreamError('')
    streamTurn(token, path, controller.signal, (event) => {
      setChat((current) => {
        if (current.id !== activeId) return current
        return {
          ...current,
          turns: current.turns.map((turn) => {
            if (turn.id !== turnId) return turn
            switch (event.name) {
              case 'done': return {
                ...turn, status: 'completed', answer: event.data.answer, sources: event.data.sources,
                model: event.data.model ?? null, reply_type: event.data.reply_type ?? null,
                finished_at: new Date().toISOString(), revealAnswer: true,
              }
              case 'failed': return {
                ...turn, status: 'failed', answer: null,
                failure_code: event.data.code, retry_at: event.data.retry_at ?? null, finished_at: new Date().toISOString(),
              }
            }
          }),
        }
      })
    }).catch((cause) => {
      if (controller.signal.aborted) return
      if (isUnauthorized(cause)) onUnauthorized()
      else setStreamError(t('Koneksi jawaban terputus. Sambungkan kembali untuk melanjutkan.'))
    })
    return () => controller.abort()
  }, [token, activeId, turnId, streamPath, streamAttempt, onUnauthorized])

  function select(id: string | null) {
    if (submitLock.current) return
    if (id) sessionStorage.setItem(activeChatKey, id)
    else sessionStorage.removeItem(activeChatKey)
    setError('')
    setStreamError('')
    setOlderLoading(false)
    setChat({ ...emptyChat, id, loading: !!id })
  }

  async function removeConversation(id: string) {
    if (!token || deleteLock.current || editLock.current || submitLock.current) {
      return { ok: false, message: t('Tunggu sebentar sebelum menghapus percakapan.') } as const
    }
    const signal = lifetime.current!.signal
    deleteLock.current = true
    setDeleting(true)
    listRequest.current?.abort()
    setListLoading(false)
    let alreadyGone = false
    try {
      try {
        await api.deleteConversation(token, id, signal)
      } catch (cause) {
        if (!(cause instanceof ApiError) || cause.status !== 404) throw cause
        alreadyGone = true
      }
      if (signal.aborted) return { ok: false, message: '' } as const
      setConversations((current) => current.filter((item) => item.id !== id))
      if (sessionStorage.getItem(activeChatKey) === id) select(null)
      if (lastRequest.current?.chatId === id) lastRequest.current = null
      return { ok: true, alreadyGone } as const
    } catch (cause) {
      if (signal.aborted) return { ok: false, message: '' } as const
      let message = t('Percakapan belum bisa dihapus. Coba lagi dalam beberapa saat.')
      if (isUnauthorized(cause)) onUnauthorized()
      if (cause instanceof ApiError && cause.status === 409) {
        message = t('Jawaban masih diproses. Coba hapus lagi setelah jawaban selesai.')
      }
      return { ok: false, message } as const
    } finally {
      deleteLock.current = false
      if (!signal.aborted) {
        setDeleting(false)
        if (!listLoaded.current) void loadList(0, true)
      }
    }
  }

  async function updateConversation(id: string, change: { title?: string; pinned?: boolean }) {
    if (!token || editLock.current || deleteLock.current) return t('Coba lagi dalam beberapa saat.')
    const signal = lifetime.current!.signal
    editLock.current = true
    setEditing(true)
    listRequest.current?.abort()
    setListLoading(false)
    try {
      const item = await api.updateConversation(token, id, change, signal)
      if (signal.aborted) return
      setConversations((current) => orderConversations(current.map((saved) => saved.id === id ? item : saved)))
      if (change.pinned !== undefined && hasMore) await loadList(0)
    } catch (cause) {
      if (!signal.aborted) {
        if (isUnauthorized(cause)) onUnauthorized()
        return t('Perubahan percakapan gagal disimpan.')
      }
    } finally {
      editLock.current = false
      if (!signal.aborted) setEditing(false)
    }
  }

  async function updateTurn(turn: string, pinned?: boolean) {
    if (!activeId || editLock.current || deleteLock.current || submitLock.current || olderLoading) return t('Coba lagi dalam beberapa saat.')
    const signal = lifetime.current!.signal
    editLock.current = true
    setEditing(true)
    try {
      const updated = pinned === undefined
        ? await api.deleteTurn(token, activeId, turn, signal)
        : await api.updateTurnPin(token, activeId, turn, pinned, signal)
      if (signal.aborted) return
      setChat((current) => current.id !== activeId ? current : {
        ...current,
        turns: updated
          ? current.turns.map((item) => item.id === turn ? { ...item, pinned_at: updated.pinned_at } : item)
          : current.turns.filter((item) => item.id !== turn),
      })
    } catch (cause) {
      if (!signal.aborted) {
        if (isUnauthorized(cause)) onUnauthorized()
        if (cause instanceof ApiError && cause.status === 409) return t('Jawaban masih diproses. Coba hapus lagi setelah jawaban selesai.')
        return t('Perubahan pesan gagal disimpan.')
      }
    } finally {
      editLock.current = false
      if (!signal.aborted) setEditing(false)
    }
  }

  async function loadOlder() {
    if (!activeId || olderLoading || editLock.current) return
    const signal = lifetime.current!.signal
    setOlderLoading(true)
    try {
      const items = await api.history(token, activeId, chat.turns.length, signal)
      setChat((current) => {
        if (current.id !== activeId) return current
        const previous = items.filter((item) => !current.turns.some((turn) => turn.id === item.id))
        return { ...current, turns: [...previous.reverse(), ...current.turns], hasOlder: items.length === PAGE_SIZE }
      })
    } catch (cause) {
      if (!signal.aborted && sessionStorage.getItem(activeChatKey) === activeId) handleError(cause, setError)
    } finally {
      if (!signal.aborted && sessionStorage.getItem(activeChatKey) === activeId) setOlderLoading(false)
    }
  }

  async function send(question: string) {
    if (!token || deleteLock.current || editLock.current || submitLock.current || runningTurn || historyLoading) return false
    submitLock.current = true
    setSending(true)
    setError('')

    const signal = lifetime.current!.signal
    let id = activeId
    try {
      if (!id) {
        const title = Array.from(question.replace(/\s+/g, ' ')).slice(0, 70).join('')
        const conversation = await api.create(token, title, signal)
        id = conversation.id
        setConversations((current) => orderConversations([conversation, ...current.filter((item) => item.id !== conversation.id)]))
        sessionStorage.setItem(activeChatKey, id)
        setChat({ ...emptyChat, id })
      }
      if (lastRequest.current?.chatId !== id || lastRequest.current.question !== question) {
        lastRequest.current = { chatId: id, question, id: crypto.randomUUID() }
      }
      const accepted = await api.ask(token, id, question, lastRequest.current.id, signal)
      lastRequest.current = null
      const turn: DisplayTurn = {
        id: accepted.id,
        streamPath: accepted.events_url,
        question,
        answer: null,
        model: null,
        reply_type: null,
        sources: [],
        created_at: new Date().toISOString(),
        finished_at: null,
        status: 'running',
        failure_code: null,
        retry_at: null,
        pinned_at: null,
        deleted_at: null,
      }
      setChat((current) => ({ ...current, turns: [...current.turns, turn] }))
      return true
    } catch (cause) {
      if (!signal.aborted) {
        handleError(cause, setError)
        if (cause instanceof ApiError && cause.status < 500) lastRequest.current = null
        if (cause instanceof ApiError && cause.status === 409) {
          setChat((current) => ({ ...current, loading: true }))
        }
      }
      return false
    } finally {
      submitLock.current = false
      if (!signal.aborted) setSending(false)
    }
  }

  return {
    conversations, chat, listLoading, hasMore, listError, olderLoading, error, streamError, sending, deleting, editing,
    runningTurn, loadConversations, loadOlder, select, send, removeConversation, updateConversation, updateTurn,
    reconnect: () => setStreamAttempt((attempt) => attempt + 1),
    dismissError: () => setError(''),
  }
}
