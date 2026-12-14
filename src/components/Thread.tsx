import { t, localizedDate } from '@/i18n'
import { ArrowUpRight, Check, Copy, Ellipsis, LoaderCircle, MessageSquarePlus, Pin, PinOff, RotateCcw, ThumbsUp, Trash2, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Element, Root } from 'hast'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { Turn } from '@/api'
import type { DisplayTurn } from '@/useChat'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { ReplyBadge, turnFailureMessage } from '@/components/ReplyStatus'

const dateFormat = localizedDate({ dateStyle: 'medium', timeStyle: 'short' })
const timeFormat = localizedDate({ hour: '2-digit', minute: '2-digit' })

function safeLink(href?: string) {
  if (!href) return
  try {
    const url = new URL(href)
    if (url.protocol === 'http:' || url.protocol === 'https:') return url
  } catch {
    // The API's source references are absolute document URLs.
  }
}

function collectSources(turn: Turn) {
  const titles = new Map<string, string>()
  const links = turn.answer?.matchAll(/(?<!!)\[([^\]\n]+)\]\((<?https?:\/\/[^\s)>]+>?)\)/g) ?? []
  for (const [, label, href] of links) {
    const url = safeLink(href.replace(/^<|>$/g, ''))
    if (url && !/^\d+$/.test(label) && !label.startsWith('http')) titles.set(url.href, label)
  }

  const sources = new Map<string, URL>()
  for (const reference of turn.sources) {
    const url = safeLink(reference)
    if (url) sources.set(url.href, url)
  }
  return Array.from(sources.values(), (url, index) => ({
    url, number: index + 1, title: titles.get(url.href) ?? t('Dokumen {0}', index + 1),
  }))
}

function Failure({ turn, onRetry }: { turn: Turn; onRetry: () => void }) {
  const limited = turn.failure_code === 'model_rate_limited'
  return (
    <Alert variant="destructive" className="failure">
      <TriangleAlert aria-hidden="true" />
      <AlertDescription>
        <p>{turnFailureMessage(turn.failure_code)}</p>
        {limited && turn.retry_at && <p>{t('Coba lagi setelah {0}.', dateFormat.format(new Date(turn.retry_at)))}</p>}
        {turn.failure_code !== 'conversation_deleted' && (
          <Button variant="link" className="inline-action" type="button" onClick={onRetry}><RotateCcw /> {t('Isi ulang pertanyaan')}</Button>
        )}
      </AlertDescription>
    </Alert>
  )
}

function AnswerActions({ turn, onAnswerAgain, waiting }: {
  turn: Turn
  onAnswerAgain?: () => void
  waiting: boolean
}) {
  const key = `product-knowledge.helpful.${turn.id}`
  const [helpful, setHelpful] = useState(() => sessionStorage.getItem(key) === 'true')
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle')

  async function copy() {
    if (!turn.answer) return
    try {
      await navigator.clipboard.writeText(turn.answer)
      setCopyStatus('copied')
    } catch {
      setCopyStatus('failed')
    }
  }

  return (
    <>
      <div className="answer-actions" aria-label={t('Tindakan jawaban')}>
        <Button variant="ghost" type="button" onClick={() => void copy()}>
          {copyStatus === 'copied' ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {copyStatus === 'copied' ? t('Tersalin') : t('Salin')}
        </Button>
        <Button variant="ghost" type="button" aria-pressed={helpful} title={t('Tandai di sesi tab ini')} onClick={() => {
          if (helpful) sessionStorage.removeItem(key)
          else sessionStorage.setItem(key, 'true')
          setHelpful(!helpful)
        }}><ThumbsUp aria-hidden="true" /> {t('Membantu')}</Button>
        {onAnswerAgain && (
          <Button variant="ghost" type="button" disabled={waiting} onClick={onAnswerAgain}>
            <RotateCcw aria-hidden="true" /> {t('Jawab ulang')}
          </Button>
        )}
      </div>
      <span role="status" className={copyStatus === 'failed' ? 'copy-error' : 'sr-only'}>
        {copyStatus === 'copied' ? t('Jawaban tersalin.') : copyStatus === 'failed' ? t('Clipboard tidak tersedia. Pilih teks jawaban untuk menyalinnya.') : ''}
      </span>
    </>
  )
}

// Trimming rendered text keeps Markdown links, tables and code formatted during the reveal.
function revealMarkdown(limit: number) {
  return (tree: Root) => {
    let remaining = limit

    function reveal(parent: Root | Element) {
      parent.children = parent.children.filter((node) => {
        if (remaining <= 0) return false
        if (node.type === 'text') {
          const characters = Array.from(node.value)
          node.value = characters.slice(0, remaining).join('')
          remaining -= characters.length
        }
        if (node.type === 'element') reveal(node)
        return true
      })
    }

    reveal(tree)
  }
}

const reducedMotion = '(prefers-reduced-motion: reduce)'

function useAnswerReveal(answer: string | null, enabled: boolean) {
  const [limit, setLimit] = useState<number | null>(() =>
    enabled && answer && !window.matchMedia(reducedMotion).matches ? 0 : null,
  )

  useEffect(() => {
    if (!enabled || !answer) return
    const preference = window.matchMedia(reducedMotion)
    if (preference.matches) return

    const characters = Array.from(answer).length
    const duration = Math.min(2350, Math.max(240, characters * 11))
    const start = performance.now()
    const timer = window.setInterval(() => {
      const progress = Math.min(1, (performance.now() - start) / duration)
      if (progress === 1) window.clearInterval(timer)
      setLimit((current) => current === null || progress === 1 ? null : Math.ceil(characters * progress))
    }, 32)

    function finishForReducedMotion() {
      if (preference.matches) {
        window.clearInterval(timer)
        setLimit(null)
      }
    }
    preference.addEventListener('change', finishForReducedMotion)
    return () => {
      window.clearInterval(timer)
      preference.removeEventListener('change', finishForReducedMotion)
    }
  }, [answer, enabled])

  return { limit, finish: () => setLimit(null) }
}

type ThreadProps = {
  assistantName: string
  turns: DisplayTurn[]
  onRetry: (question: string) => void
  onAnswerAgain: (question: string) => void
  onContinue: (question?: string) => void
  waiting: boolean
}

type TurnActionsProps = {
  editing: boolean
  onPin: (turn: string, pinned: boolean) => void
  onDelete: (turn: string, opener: HTMLElement) => void
}

function TurnActions({ turn, editing, onPin, onDelete }: TurnActionsProps & { turn: DisplayTurn }) {
  const trigger = useRef<HTMLButtonElement>(null)
  const deleting = useRef(false)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button ref={trigger} type="button" variant="ghost" size="icon" className="min-h-11 min-w-11"
          aria-label={t('Tindakan pesan')} disabled={editing}><Ellipsis aria-hidden="true" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onCloseAutoFocus={(event) => {
        if (!deleting.current || !trigger.current) return
        event.preventDefault()
        deleting.current = false
        onDelete(turn.id, trigger.current)
      }}>
        <DropdownMenuItem className="min-h-11" onSelect={() => onPin(turn.id, !turn.pinned_at)}>
          {turn.pinned_at ? <PinOff aria-hidden="true" /> : <Pin aria-hidden="true" />}
          {turn.pinned_at ? t('Lepas sematan') : t('Sematkan')}
        </DropdownMenuItem>
        <DropdownMenuItem className="min-h-11" variant="destructive" onSelect={() => { deleting.current = true }}>
          <Trash2 aria-hidden="true" /> {t('Hapus pesan')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function CompletedAnswer({ turn, sources, isLatest, onRetry, onAnswerAgain, onContinue, waiting }: {
  turn: DisplayTurn
  sources: ReturnType<typeof collectSources>
  isLatest: boolean
} & Omit<ThreadProps, 'turns' | 'assistantName'>) {
  const { limit, finish } = useAnswerReveal(turn.answer, !!turn.revealAnswer)
  const revealing = limit !== null
  const factualOrLegacy = turn.reply_type === 'answer' || turn.reply_type == null
  const needsDetail = turn.reply_type === 'clarification'
  const unverified = turn.reply_type === 'unverified'
  const prompts = [
    { label: t('Ringkas jawaban ini'), question: t('Bisa ringkas jawaban tadi menjadi poin-poin utama?') },
    { label: t('Apa langkah selanjutnya?'), question: t('Berdasarkan jawaban tadi, apa langkah berikutnya yang perlu saya lakukan?') },
    ...(sources.length ? [{ label: t('Dokumen mana yang perlu dibaca?'), question: t('Dari sumber yang kamu kutip tadi, dokumen mana yang perlu saya baca dan bagian mana yang relevan?') }] : []),
  ]
  return (
    <>
      <span role="status" className="sr-only">
        {!revealing && turn.revealAnswer && (needsDetail ? t('Butuh detail tambahan.') : t('Balasan siap.'))}
      </span>
      {turn.answer && (
        <div className="markdown" inert={revealing}>
          <Markdown
            remarkPlugins={[remarkGfm]}
            rehypePlugins={limit === null ? undefined : [[revealMarkdown, limit]]}
            components={{
              p({ node, children }) {
                const first = node?.children[0]
                const text = first?.type === 'element' ? first.children[0] : first
                const summary = text?.type === 'text'
                  && /^(?:kesimpulan|conclusion|conclusión|resumen|结论|总结|結論|まとめ|결론|요약)\s*[:：]/i.test(text.value)
                return <p className={summary ? 'answer-summary' : undefined}>{children}</p>
              },
              a({ href, children, title }) {
                const link = safeLink(href)
                if (!link) return <span>{children}</span>
                const source = sources.find(({ url }) => url.href === link.href)
                const numeric = typeof children === 'string' && /^\d+$/.test(children)
                return (
                  <a href={link.href} title={title} target="_blank" rel="noreferrer"
                    aria-label={numeric && source ? t('Sumber {0}', source.number) : undefined}>
                    {(!numeric || !source) && children}
                    {source && <span className="source-number citation-number" aria-hidden="true">{source.number}</span>}
                  </a>
                )
              },
              img({ alt }) { return alt ? <span>{alt}</span> : null },
              table({ children }) { return <div className="table-scroll" tabIndex={0} role="region" aria-label={t('Tabel jawaban')}><table>{children}</table></div> },
            }}
          >{turn.answer}</Markdown>
        </div>
      )}
      {revealing ? (
        <Button type="button" variant="ghost" className="answer-reveal-skip" onClick={(event) => {
          event.currentTarget.closest('article')?.focus({ preventScroll: true })
          finish()
        }}>{t('Tampilkan langsung')}</Button>
      ) : (
        <>
          {sources.length > 0 && (
            <section className="sources" aria-label={t('Sumber jawaban')}>
              <h2>{t('Sumber')}</h2>
              <ul>
                {sources.map(({ url, number, title }) => (
                  <li key={url.href}>
                    <Button variant="outline" className="source-link" asChild>
                      <a href={url.href} target="_blank" rel="noreferrer" title={url.href}>
                        <span className="source-number" aria-hidden="true">{number}</span>
                        <span>{title}<small>{url.hostname}</small></span>
                        <ArrowUpRight aria-hidden="true" />
                      </a>
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {turn.answer && factualOrLegacy && (
            <>
              <AnswerActions turn={turn} waiting={waiting}
                onAnswerAgain={isLatest ? () => onAnswerAgain(turn.question) : undefined} />
              {isLatest && (
                <div className="followups" aria-label={t('Pertanyaan lanjutan')}>
                  {prompts.map(({ label, question }) => (
                    <Button variant="outline" type="button" className="suggestion" key={label}
                      onClick={() => onRetry(question)}>{label}</Button>
                  ))}
                </div>
              )}
            </>
          )}
          {isLatest && (needsDetail || unverified) && (
            <div className="followups">
              <Button type="button" variant="outline" className="suggestion" disabled={waiting}
                onClick={() => onContinue(unverified ? turn.question : undefined)}>
                <MessageSquarePlus aria-hidden="true" /> {needsDetail ? t('Jawab pertanyaannya') : t('Tambah konteks')}
              </Button>
            </div>
          )}
        </>
      )}
    </>
  )
}

export default function Thread({ assistantName, turns, onRetry, editing, onPin, onDelete, ...actions }: ThreadProps & TurnActionsProps) {
  return (
    <div className="thread" aria-label={t('Pesan percakapan')}>
      {turns.map((turn, index) => {
        const final = turn.status === 'completed'
        const sources = final ? collectSources(turn) : []
        return (
          <div className="turn" key={turn.id}>
            <article className="message question" aria-label={t('Pertanyaan kamu')}>
              <div className="message-body">
                <p>{turn.question}</p>
                <time dateTime={turn.created_at}>{timeFormat.format(new Date(turn.created_at))}</time>
              </div>
            </article>
            <article className="message answer" tabIndex={-1} aria-label={t('Jawaban {0}', assistantName)}>
              <header>
                <strong>{assistantName}</strong>
                {turn.pinned_at && <span className="inline-flex items-center gap-1"><Pin size={14} aria-hidden="true" /> {t('Disematkan')}</span>}
                {final && <ReplyBadge type={turn.reply_type} />}
                {sources.length > 0 && <span>{t('· dijawab dari {0} dokumen', sources.length)}</span>}
                {final && turn.model && (
                  <span className="answer-model">{t('Model AI')} <span>{turn.model}</span></span>
                )}
                {turn.status !== 'running' && <TurnActions turn={turn} editing={editing} onPin={onPin} onDelete={onDelete} />}
              </header>
              {final && <CompletedAnswer turn={turn} sources={sources} isLatest={index === turns.length - 1} onRetry={onRetry} {...actions} />}
              <div role="status">
                {turn.status === 'running' && (
                  <p className="working"><LoaderCircle className="spin" size={16} aria-hidden="true" />
                    {t('Lagi menyiapkan balasan…')}
                  </p>
                )}
              </div>
              {turn.status === 'failed' && <Failure turn={turn} onRetry={() => onRetry(turn.question)} />}
            </article>
          </div>
        )
      })}
    </div>
  )
}
