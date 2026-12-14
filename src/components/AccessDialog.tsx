import { t, localizedDate } from '@/i18n'
import { KeyRound, LoaderCircle, LogOut } from 'lucide-react'
import type { UserProfile } from '@/api'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

type Props = {
  open: boolean
  adminMode: boolean
  profile: UserProfile | null
  expiresAt: string | null
  signingOut: boolean
  logoutError: string
  onClose: () => void
  onDisconnect: () => void
  restoreFocus: () => void
}

const expiryFormat = localizedDate({ dateStyle: 'medium', timeStyle: 'short' })

export default function AccessDialog(props: Props) {
  const { open, adminMode, profile, expiresAt, signingOut, logoutError, onClose, restoreFocus, onDisconnect } = props
  const expires = expiresAt ? Date.parse(expiresAt) : NaN
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !signingOut) onClose() }}>
      <DialogContent className="access-dialog workspace-access-dialog" showCloseButton={false}
        onCloseAutoFocus={(event) => { event.preventDefault(); restoreFocus() }}>
        <DialogHeader>
          <span className="dialog-icon"><KeyRound size={21} aria-hidden="true" /></span>
          <DialogTitle>{adminMode ? t('Sesi admin') : t('Akun chat')}</DialogTitle>
          <DialogDescription>{adminMode ? t('Chat ini masuk ke riwayat admin.') : t('Sesi chatmu aktif di tab ini.')}</DialogDescription>
        </DialogHeader>
        {profile && !adminMode && <div className="account-identity">
          <strong>{profile.name}</strong><span>{profile.email}</span>
          <p className="admin-note">{t('Kalau mau ganti info akun atau kata sandi, hubungi admin workspace.')}</p>
        </div>}
        {expiresAt && Number.isFinite(expires) &&
          <p className="admin-note">{t('Sesi berakhir')} <time dateTime={expiresAt}>{expiryFormat.format(expires)}</time>.</p>}
        {adminMode && <Button asChild variant="outline"><a href="/admin">{t('Buka administrasi')}</a></Button>}
        {logoutError && <p className="form-error" role="alert">{logoutError}</p>}
        <DialogFooter>
          <DialogClose asChild><Button variant="outline" type="button" disabled={signingOut}>{t('Tutup')}</Button></DialogClose>
          <Button type="button" variant="destructive" disabled={signingOut} onClick={onDisconnect}>
            {signingOut ? <LoaderCircle className="spin" /> : <LogOut />} {signingOut ? t('Lagi keluar…') : t('Keluar')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
