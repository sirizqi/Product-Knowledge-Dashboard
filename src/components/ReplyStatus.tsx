import { t } from '@/i18n'
import { CircleAlert, CircleCheck, CircleHelp, MessageCircle, ShieldOff } from 'lucide-react'
import type { ReplyType } from '@/api'
import { Badge } from '@/components/ui/badge'

const replies = {
  answer: { label: 'Terverifikasi', icon: CircleCheck, tone: 'verified' },
  clarification: { label: 'Butuh detail', icon: CircleHelp, tone: 'detail' },
  unverified: { label: 'Belum terverifikasi', icon: CircleAlert, tone: 'warning' },
  greeting: { label: 'Sapaan', icon: MessageCircle, tone: 'neutral' },
  out_of_scope: { label: 'Di luar cakupan', icon: ShieldOff, tone: 'neutral' },
} as const satisfies Record<ReplyType, { label: string; icon: typeof CircleCheck; tone: string }>

export function ReplyBadge({ type, includeGreeting = false }: { type?: ReplyType | null; includeGreeting?: boolean }) {
  if (!type || (!includeGreeting && type === 'greeting') || !Object.hasOwn(replies, type)) return null
  const { label, icon: Icon, tone } = replies[type]
  return (
    <Badge variant="outline" className="reply-type" data-tone={tone}>
      <Icon aria-hidden="true" />{t(label)}
    </Badge>
  )
}

export function turnFailureMessage(code: string | null) {
  switch (code) {
    case 'server_restart': return t('Layanan sempat dimulai ulang sebelum balasan selesai. Kamu bisa kirim lagi pertanyaannya.')
    case 'model_rate_limited': return t('Batas penggunaan model tercapai.')
    case 'conversation_deleted': return t('Percakapan sudah dihapus.')
    default: return t('Belum bisa membuat balasan. Coba lagi, ya.')
  }
}
