import { t, getLocale } from '@/i18n'
import { ChevronRight, Ellipsis, Pencil, Pin, PinOff, Plus, Search, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Branding, Conversation } from '@/api'
import type { useChat } from '@/useChat'
import { Button } from '@/components/ui/button'
import { Brand } from '@/components/Brand'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupLabel,
  SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar,
} from '@/components/ui/sidebar'
import { Skeleton } from '@/components/ui/skeleton'

type Props = {
  branding: Branding
  token: string
  profileName?: string
  adminMode: boolean
  state: ReturnType<typeof useChat>
  onSelect: (id: string | null) => void
  onAccess: (opener: HTMLElement) => void
  onDelete: (conversation: Conversation, opener: HTMLElement) => void
  onRename: (conversation: Conversation, opener: HTMLElement) => void
  onPin: (conversation: Conversation) => void
  onMobileClose: (event: Event) => void
}

function groupByDate(items: Conversation[]) {
  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  const labels = [t('Hari ini'), t('Kemarin'), t('Sebelumnya')]
  const groups: Conversation[][] = [[], [], []]
  const pinned: Conversation[] = []
  for (const item of items) {
    if (item.pinned_at) {
      pinned.push(item)
      continue
    }
    const day = new Date(item.created_at).toDateString()
    const index = day === today.toDateString() ? 0 : day === yesterday.toDateString() ? 1 : 2
    groups[index].push(item)
  }
  return [{ label: t('Disematkan'), entries: pinned }, ...groups.map((entries, index) => ({ label: labels[index], entries }))]
    .filter(({ entries }) => entries.length > 0)
}

function HistoryActions({ label, disabled, pinned, onDelete, onRename, onPin }: {
  label: string
  disabled: boolean
  pinned: boolean
  onDelete: (opener: HTMLElement) => void
  onRename: (opener: HTMLElement) => void
  onPin: () => void
}) {
  const trigger = useRef<HTMLButtonElement>(null)
  const dialogAction = useRef<((opener: HTMLElement) => void) | null>(null)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button ref={trigger} className="history-action" size="icon" variant="ghost" type="button"
          aria-label={t('Tindakan untuk “{0}”', label)} disabled={disabled}><Ellipsis aria-hidden="true" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onCloseAutoFocus={(event) => {
        if (!dialogAction.current || !trigger.current) return
        event.preventDefault()
        const action = dialogAction.current
        dialogAction.current = null
        action(trigger.current)
      }}>
        <DropdownMenuItem className="min-h-11" onSelect={() => { dialogAction.current = onRename }}>
          <Pencil aria-hidden="true" /> {t('Ubah nama percakapan')}
        </DropdownMenuItem>
        <DropdownMenuItem className="min-h-11" onSelect={onPin}>
          {pinned ? <PinOff aria-hidden="true" /> : <Pin aria-hidden="true" />}
          {pinned ? t('Lepas sematan') : t('Sematkan')}
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" className="min-h-11" onSelect={() => { dialogAction.current = onDelete }}>
          <Trash2 aria-hidden="true" /> {t('Hapus percakapan')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export default function AppSidebar({ branding, token, profileName, adminMode, state, onSelect, onAccess, onDelete, onRename, onPin, onMobileClose }: Props) {
  const { isMobile, setOpenMobile } = useSidebar()
  const [query, setQuery] = useState('')
  const term = query.trim().toLocaleLowerCase(getLocale())
  const { deleting, hasMore, listLoading, listError, loadConversations } = state
  const matches = state.conversations.filter(({ title }) => (title || t('Percakapan tanpa judul')).toLocaleLowerCase(getLocale()).includes(term))
  const searching = !!term && !listError && (hasMore || listLoading)

  useEffect(() => {
    if (!term || !hasMore || listLoading || listError || deleting) return
    const timer = window.setTimeout(() => { void loadConversations() }, 200)
    return () => window.clearTimeout(timer)
  }, [term, hasMore, listLoading, listError, deleting, loadConversations])

  return (
    <Sidebar id="workspace-sidebar" role="complementary" aria-label={t('Navigasi percakapan')} onMobileCloseAutoFocus={onMobileClose}>
      <SidebarHeader className="sidebar-header">
        <div className="brand">
          <Brand branding={branding} sidebar />
          {isMobile && (
            <Button type="button" variant="ghost" size="icon" className="icon-control ml-auto" aria-label={t('Tutup navigasi')}
              onClick={() => setOpenMobile(false)}><X /></Button>
          )}
        </div>
        <Button className="new-chat" type="button" disabled={state.sending}
          onClick={() => { setQuery(''); onSelect(null) }}><Plus /> {t('Percakapan baru')}</Button>
        <InputGroup className="history-search">
          <InputGroupInput type="search" aria-label={t('Cari percakapan')} placeholder={t('Cari percakapan')}
            disabled={!token} value={query} onChange={(event) => setQuery(event.currentTarget.value)} />
          <InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon>
        </InputGroup>
      </SidebarHeader>

      <SidebarContent className="sidebar-history" role="navigation" aria-label={t('Riwayat percakapan')}>
        {groupByDate(matches).map(({ label, entries }) => (
          <SidebarGroup key={label}>
            <SidebarGroupLabel asChild><h2>{label}</h2></SidebarGroupLabel>
            <SidebarMenu aria-label={label}>
              {entries.map((conversation) => {
                const { id, title } = conversation
                const label = title || t('Percakapan tanpa judul')
                return (
                  <SidebarMenuItem key={id} className="history-row" data-current={state.chat.id === id}>
                    <SidebarMenuButton type="button" className="history-item" isActive={state.chat.id === id}
                      aria-current={state.chat.id === id ? 'true' : undefined} title={label} disabled={state.sending}
                      onClick={() => onSelect(id)}><span>{label}</span></SidebarMenuButton>
                    <HistoryActions label={label} disabled={state.sending || state.editing || state.deleting} pinned={!!conversation.pinned_at}
                      onDelete={(opener) => onDelete(conversation, opener)} onRename={(opener) => onRename(conversation, opener)}
                      onPin={() => onPin(conversation)} />
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroup>
        ))}
        {searching && <p className="history-feedback" role="status">{t('Mencari percakapan…')}</p>}
        {!term && listLoading && (
          <div className="history-feedback" role="status">
            <span className="sr-only">{t('Memuat riwayat…')}</span>
            <Skeleton className="h-8 w-full" /><Skeleton className="h-8 w-4/5" />
          </div>
        )}
        {listError && (
          <div className="history-feedback">
            <p role="alert">{listError}</p>
            <Button type="button" variant="link" className="inline-action justify-start"
              onClick={() => void loadConversations(!matches.length)}>{t('Muat ulang')}</Button>
          </div>
        )}
        {!searching && !listLoading && !listError && !matches.length && (
          <p className="history-feedback" role="status">
            {term ? t('Tidak ada percakapan yang cocok.') : token ? t('Belum ada percakapan.') : t('Masuk untuk membuka riwayat.')}
          </p>
        )}
        {!term && hasMore && !listLoading && !listError && (
          <Button type="button" variant="ghost" className="min-h-11 self-start"
            onClick={() => void loadConversations()}>{t('Lihat lebih banyak')}</Button>
        )}
      </SidebarContent>

      <SidebarFooter className="sidebar-footer">
        <Button type="button" variant="outline" className="access-button"
          onClick={(event) => onAccess(event.currentTarget)}>
          <span className="access-copy"><strong>{adminMode ? t('Sesi admin') : token ? t('Akun chat') : t('Masuk ke chat')}</strong><small>
            {token && <span className="access-dot" aria-hidden="true" />}{token ? (profileName || t('Sesi aktif')) : t('Buka riwayat chatmu')}
          </small></span>
          <ChevronRight className="access-arrow" aria-hidden="true" />
        </Button>
      </SidebarFooter>
    </Sidebar>
  )
}
