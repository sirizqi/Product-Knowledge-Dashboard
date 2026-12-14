import { t } from '@/i18n'
import { useEffect, useState } from 'react'
import { api, isUnauthorized, PAGE_SIZE } from '@/api'
import type { Turn } from '@/api'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export default function PinnedMessagesDialog({ token, id, onUnauthorized, onClose }: {
  token: string; id: string; onUnauthorized: () => void; onClose: () => void
}) {
  const [turns, setTurns] = useState<Turn[]>([])
  const [offset, setOffset] = useState(0)
  const [more, setMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    api.history(token, id, offset, controller.signal, true).then((page) => {
      if (controller.signal.aborted) return
      setTurns((current) => offset ? [...current, ...page.filter((item) => !current.some(({ id }) => id === item.id))] : page)
      setMore(page.length === PAGE_SIZE)
    }).catch((cause) => {
      if (controller.signal.aborted) return
      if (isUnauthorized(cause)) onUnauthorized()
      else setError(true)
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [token, id, offset, onUnauthorized])

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="access-dialog max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('Pesan yang disematkan')}</DialogTitle>
          <DialogDescription>{t('Pertanyaan dan jawaban yang disematkan di percakapan ini.')}</DialogDescription>
        </DialogHeader>
        {loading && <p role="status">{t('Memuat…')}</p>}
        {error && <p role="alert">{t('Riwayat percakapan gagal dimuat.')}</p>}
        {!loading && !error && turns.length === 0 && <p>{t('Belum ada pesan yang disematkan.')}</p>}
        <div className="grid gap-2">
          {turns.map((turn) => <details key={turn.id} className="min-w-0 rounded-md border p-3">
            <summary className="cursor-pointer break-words font-medium">{turn.question}</summary>
            <p className="mt-2 whitespace-pre-wrap break-words">{turn.answer || t('Jawaban tidak tersedia.')}</p>
          </details>)}
        </div>
        {more && !error && <Button type="button" variant="outline" disabled={loading} onClick={() => {
          setLoading(true)
          setOffset(turns.length)
        }}>{t('Muat pesan sebelumnya')}</Button>}
      </DialogContent>
    </Dialog>
  )
}
