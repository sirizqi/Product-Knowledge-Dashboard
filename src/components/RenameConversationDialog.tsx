import { t } from '@/i18n'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export default function RenameConversationDialog({ title, pending, onClose, onClosed, onConfirm }: {
  title: string
  pending: boolean
  onClose: () => void
  onClosed: () => void
  onConfirm: (title: string) => Promise<string | undefined>
}) {
  const [value, setValue] = useState(title)
  const [error, setError] = useState('')

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent className="access-dialog" onCloseAutoFocus={(event) => { event.preventDefault(); onClosed() }}
        onEscapeKeyDown={(event) => { if (pending) event.preventDefault() }}>
        <DialogHeader>
          <DialogTitle>{t('Ubah nama percakapan')}</DialogTitle>
          <DialogDescription>{t('Judul baru akan muncul di riwayat percakapanmu.')}</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={async (event) => {
          event.preventDefault()
          if (!pending && value.trim()) setError(await onConfirm(value.trim()) ?? '')
        }}>
          <div className="grid gap-2">
            <Label htmlFor="conversation-title">{t('Judul percakapan')}</Label>
            <Input id="conversation-title" value={value} maxLength={160} required disabled={pending}
              onFocus={(event) => event.currentTarget.select()} onChange={(event) => setValue(event.currentTarget.value)} />
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>{t('Batal')}</Button>
            <Button type="submit" disabled={pending || !value.trim() || value.trim() === title}>{t('Simpan')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
