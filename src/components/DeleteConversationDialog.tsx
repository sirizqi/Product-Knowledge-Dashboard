import { t } from '@/i18n'
import { LoaderCircle, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'

type Props = {
  open: boolean
  pending: boolean
  title: string
  permanent: boolean
  turn?: boolean
  onClose: () => void
  onClosed: () => void
  onConfirm: () => Promise<string | undefined>
}

export default function DeleteConversationDialog({ open, pending, title, permanent, turn, onClose, onClosed, onConfirm }: Props) {
  const [error, setError] = useState('')

  async function confirm() {
    if (pending) return
    setError('')
    const message = await onConfirm()
    if (message) setError(message)
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => { if (!next && !pending) onClose() }}>
      <AlertDialogContent className="access-dialog"
        onEscapeKeyDown={(event) => { if (pending) event.preventDefault() }}
        onCloseAutoFocus={(event) => { event.preventDefault(); onClosed() }}>
        <AlertDialogHeader>
          <AlertDialogTitle>{turn ? t('Hapus pesan?') : t('Hapus percakapan?')}</AlertDialogTitle>
          <AlertDialogDescription>
            {turn
              ? (permanent ? t('Pertanyaan dan jawabannya akan dihapus permanen.') : t('Pertanyaan dan jawabannya akan hilang dari riwayatmu. Admin masih bisa melihatnya.'))
              : (permanent ? t('Percakapan “{0}” dan seluruh pesannya akan dihapus permanen.', title)
                : t('Percakapan “{0}” akan hilang dari riwayatmu. Admin masih bisa melihatnya.', title))}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && <p className="form-error" role="alert">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{t('Batal')}</AlertDialogCancel>
          <Button type="button" variant="destructive" disabled={pending} onClick={() => void confirm()}>
            {pending ? <LoaderCircle className="spin" /> : <Trash2 />}
            {pending ? t('Menghapus…') : permanent ? t('Hapus permanen') : turn ? t('Hapus pesan') : t('Hapus percakapan')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
