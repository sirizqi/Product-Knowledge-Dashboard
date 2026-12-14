import { useRef } from 'react'
import type { ReactNode } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export type AdminRequest = <T>(request: (signal: AbortSignal) => Promise<T>, fallback: string) => Promise<T | undefined>

export default function AdminDialog({ title, description, busy, error, onClose, children, wide }: {
  title: string
  description: string
  busy: boolean
  error?: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
}) {
  const opener = useRef<HTMLElement>(null)

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose() }}>
      <DialogContent className={wide ? 'admin-dialog admin-dialog-wide' : 'admin-dialog'} showCloseButton={false}
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => { if (busy) event.preventDefault() }}
        onOpenAutoFocus={() => { opener.current = document.activeElement as HTMLElement | null }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          const target = opener.current?.isConnected && !opener.current.matches(':disabled')
            ? opener.current : document.getElementById('admin-heading')
          target?.focus({ preventScroll: true })
        }}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {error && <p className="admin-error" role="alert">{error}</p>}
        {children}
      </DialogContent>
    </Dialog>
  )
}
