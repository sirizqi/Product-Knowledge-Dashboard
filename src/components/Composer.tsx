import { t, getLocale } from '@/i18n'
import { ArrowBigUp, ArrowUp, CornerDownLeft, LoaderCircle, LockKeyhole, Plus, TriangleAlert, WrapText, X } from 'lucide-react'
import type { FormEvent, RefObject } from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { Label } from '@/components/ui/label'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupTextarea } from '@/components/ui/input-group'

const MAX_QUESTION = 8000

type Props = {
  input: RefObject<HTMLTextAreaElement | null>
  draft: string
  signedIn: boolean
  sending: boolean
  waiting: boolean
  actionError: string
  streamError: string
  onChange: (draft: string) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onAccess: (opener: HTMLElement) => void
  onReload?: () => void
  onDismissError: () => void
  onReconnect: () => void
}

export default function Composer({
  input, draft, signedIn, sending, waiting, actionError, streamError, onChange,
  onSubmit, onAccess, onReload, onDismissError, onReconnect,
}: Props) {
  const nearLimit = draft.length >= MAX_QUESTION - 200

  return (
    <footer className="composer-area">
      <div className="content">
        {actionError && (
          <Alert variant="destructive" className="composer-notice">
            <TriangleAlert aria-hidden="true" />
            <AlertDescription>
              <p>{actionError}</p>
              {onReload && <Button type="button" variant="link" className="inline-action" onClick={onReload}>{t('Muat ulang')}</Button>}
            </AlertDescription>
            <Button type="button" variant="ghost" size="icon" className="notice-close icon-control"
              aria-label={t('Tutup pemberitahuan')} onClick={onDismissError}><X /></Button>
          </Alert>
        )}
        {streamError && (
          <Alert variant="destructive" className="composer-notice">
            <TriangleAlert aria-hidden="true" />
            <AlertDescription>
              <p>{streamError}</p>
              <Button type="button" variant="link" className="inline-action" onClick={onReconnect}>{t('Sambungkan kembali')}</Button>
            </AlertDescription>
          </Alert>
        )}

        <form aria-label={t('Kirim pertanyaan')} onSubmit={onSubmit}>
          <Label htmlFor="question" className="sr-only">{t('Pertanyaan')}</Label>
          <InputGroup className="composer">
            <InputGroupTextarea ref={input} id="question" rows={1} maxLength={MAX_QUESTION}
              placeholder={t('Tanyakan tentang produk, proyek, atau proses…')} value={draft}
              aria-describedby={[signedIn && 'composer-keys-description', nearLimit && 'question-count'].filter(Boolean).join(' ') || undefined}
              enterKeyHint="send"
              onChange={(event) => onChange(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  event.currentTarget.form?.requestSubmit()
                }
              }} />
            <InputGroupAddon align="inline-end" className="composer-actions">
              <InputGroupButton variant="default" className="send-button" size="icon-sm" type="submit"
                aria-label={t('Kirim')} title={t('Kirim')} disabled={waiting || !draft.trim()}>
                {sending ? <LoaderCircle aria-hidden="true" className="spin" /> : <ArrowUp aria-hidden="true" />}
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
        </form>
        <div className="composer-hint">
          {signedIn ? (
            <>
              <span className="sr-only" id="composer-keys-description">{t('Tekan Enter buat kirim, atau Shift dan Enter buat baris baru.')}</span>
              <span className="keyboard-hint" aria-hidden="true">
                <span className="key-hint" title={t('Enter · Kirim')}>
                  <ArrowUp size={14} /><Kbd><CornerDownLeft /></Kbd>
                </span>
                <span className="key-hint" title={t('Shift + Enter · Baris baru')}>
                  <WrapText size={14} /><Kbd><ArrowBigUp /></Kbd><Plus size={11} /><Kbd><CornerDownLeft /></Kbd>
                </span>
              </span>
            </>
          ) : (
            <Button type="button" className="sign-in-link" variant="link"
              onClick={(event) => onAccess(event.currentTarget)}>
              <LockKeyhole aria-hidden="true" /> {t('Masuk buat kirim')}
            </Button>
          )}
          {signedIn && <span className="source-hint">{t('Cek sumbernya sebelum ambil keputusan.')}</span>}
          {nearLimit && <span className="question-count" id="question-count">{draft.length.toLocaleString(getLocale())} / {MAX_QUESTION.toLocaleString(getLocale())}</span>}
        </div>
      </div>
    </footer>
  )
}
