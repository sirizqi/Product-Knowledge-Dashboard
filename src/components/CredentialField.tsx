import { t } from '@/i18n'
import { Eye, EyeOff } from 'lucide-react'
import { useId, useState } from 'react'
import type { ComponentProps } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export default function CredentialField({ label, id: providedId, ...input }: ComponentProps<typeof Input> & { label: string }) {
  const generatedId = useId()
  const id = providedId ?? generatedId
  const [visible, setVisible] = useState(false)

  return (
    <div className="admin-field">
      <Label htmlFor={id}>{label}</Label>
      <div className="token-field">
        <Input {...input} id={id} type={visible ? 'text' : 'password'} autoCapitalize="none" spellCheck={false} />
        <Button variant="ghost" size="icon" type="button" aria-label={`${visible ? t('Sembunyikan') : t('Tampilkan')} ${label.toLowerCase()}`}
          aria-controls={id} onClick={() => setVisible(!visible)}>{visible ? <EyeOff /> : <Eye />}</Button>
      </div>
    </div>
  )
}
