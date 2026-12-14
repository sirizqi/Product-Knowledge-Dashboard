import { t } from '@/i18n'
import { BookOpen, ClipboardList, CornerDownLeft, FileText, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'

const topics = [
  { icon: BookOpen, question: 'Di mana saya bisa menemukan panduan onboarding?' },
  { icon: ClipboardList, question: 'Bagaimana cara meminta akses ke sebuah proyek?' },
  { icon: FileText, question: 'Di mana kebijakan internal didokumentasikan?' },
  { icon: Users, question: 'Siapa pemilik proses persetujuan perubahan?' },
]

export default function Welcome({ onTopic }: { onTopic: (question: string) => void }) {
  return (
    <section className="welcome" aria-labelledby="welcome-title">
      <h2 id="welcome-title">{t('Apa yang ingin kamu ketahui?')}</h2>
      <p>{t('Cari jawaban dari sumber pengetahuan workspace ini.')}</p>
      <ul className="welcome-topics" aria-label={t('Contoh pertanyaan')}>
        {topics.map(({ question, icon: Icon }) => (
          <li key={question}>
            <Button variant="ghost" className="welcome-topic" type="button" onClick={() => onTopic(t(question))}>
              <Icon className="welcome-topic-icon" aria-hidden="true" />
              <span>{t(question)}</span>
              <CornerDownLeft className="welcome-topic-action" aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
