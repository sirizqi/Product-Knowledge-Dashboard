import { t, localizedDate, localizedNumber } from '@/i18n'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { ACTIVITY_PAGE_SIZE, adminApi } from '@/api'
import type { ActivityAction, ActivityEvent, ActivityFilter, ActivityPage, Analytics } from '@/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Pagination, PaginationContent, PaginationItem } from '@/components/ui/pagination'
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { AdminRequest } from './AdminDialog'

const labels: Record<ActivityAction, string> = {
  login_success: 'Login berhasil',
  login_failed: 'Login gagal',
  logout: 'Keluar',
  conversation_created: 'Percakapan dibuat',
  conversation_deleted: 'Percakapan dihapus',
  conversation_purged: 'Percakapan dihapus permanen',
  turn_deleted: 'Pesan dihapus',
  turn_purged: 'Pesan dihapus permanen',
  chat_sent: 'Pertanyaan dikirim',
  chat_completed: 'Jawaban selesai',
  chat_failed: 'Jawaban gagal',
  user_deleted: 'Akun telah dihapus',
}

const timestamp = localizedDate({ dateStyle: 'medium', timeStyle: 'short' })
const number = localizedNumber()
export const formatActivityTime = (value: string) => timestamp.format(new Date(value))
const seconds = localizedNumber({ maximumFractionDigits: 1 })

export function ActivityTable({ events, filtered = false }: { events: ActivityEvent[]; filtered?: boolean }) {
  if (!events.length) return <p className="admin-note">{filtered ? t('Tidak ada aktivitas yang cocok dengan filter ini.') : t('Belum ada aktivitas yang tercatat.')}</p>
  return (
    <div className="activity-table-wrap">
      <p className="admin-note activity-scroll-hint">{t('Geser tabel untuk melihat kolom lain.')}</p>
      <Table className="activity-log-table" containerProps={{
        className: 'activity-scroll', tabIndex: 0, role: 'region', 'aria-label': t('Daftar entri aktivitas'),
      }}>
        <TableCaption className="sr-only">{t('Log aktivitas, terbaru lebih dulu')}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">{t('Waktu')}</TableHead>
            <TableHead scope="col">{t('Aktivitas')}</TableHead>
            <TableHead scope="col">{t('Pelaku')}</TableHead>
            <TableHead scope="col">{t('Model AI')}</TableHead>
            <TableHead scope="col" className="text-right">{t('Durasi')}</TableHead>
            <TableHead scope="col">{t('Detail')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {events.map((event) => {
            const actor = event.actor_role === 'admin' ? t('Admin') : event.user_name || event.user_id || t('Pengguna tidak teridentifikasi')
            return (
              <TableRow key={event.id}>
                <TableCell className="activity-time"><time dateTime={event.occurred_at}>{formatActivityTime(event.occurred_at)}</time></TableCell>
                <TableHead scope="row" className="font-semibold">{t(labels[event.action])}</TableHead>
                <TableCell className="activity-identity">
                  <span>{actor}</span>
                  {event.actor_role === 'user' && event.user_name && event.user_id && event.user_name !== event.user_id &&
                    <span className="admin-note">{event.user_id}</span>}
                </TableCell>
                <TableCell className="activity-model-id">{event.model || '—'}</TableCell>
                <TableCell className="activity-duration text-right">
                  {event.latency_ms === null ? '—' : t('{0} dtk', seconds.format(event.latency_ms / 1000))}
                </TableCell>
                <TableCell className="activity-detail">
                  {event.target_user_id && <div>{t('Akun')} {event.target_user_id}</div>}
                  {event.failure_code && <div>{event.failure_code}</div>}
                  {!event.target_user_id && !event.failure_code && '—'}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}

export function ActivityPagination({ page, busy, onChange, label }: {
  page: ActivityPage; busy: boolean; onChange: (number: number) => void; label: string
}) {
  const start = (page.number - 1) * ACTIVITY_PAGE_SIZE
  const pageCount = Math.ceil(page.total / ACTIVITY_PAGE_SIZE)
  return (
    <div className="activity-pagination">
      <p className="admin-note" role="status">
        {page.events.length > 0
          ? t('Entri {0}–{1} dari {2}', number.format(start + 1), number.format(start + page.events.length), number.format(page.total))
          : t('{0} entri', number.format(page.total))}
      </p>
      {pageCount > 0 && <Pagination className="w-auto mx-0" aria-label={label}>
        <PaginationContent>
          <PaginationItem>
            <Button type="button" variant="outline" size="icon" className="icon-control aria-disabled:opacity-50"
              aria-label={t('Halaman sebelumnya')} aria-disabled={busy || page.number === 1}
              onClick={() => { if (!busy && page.number > 1) onChange(page.number - 1) }}>
              <ChevronLeft aria-hidden="true" />
            </Button>
          </PaginationItem>
          <PaginationItem><span className="admin-note px-1 whitespace-nowrap" aria-current="page">
            {t('Halaman {0} dari {1}', page.number, pageCount)}
          </span></PaginationItem>
          <PaginationItem>
            <Button type="button" variant="outline" size="icon" className="icon-control aria-disabled:opacity-50"
              aria-label={t('Halaman berikutnya')} aria-disabled={busy || page.number >= pageCount}
              onClick={() => { if (!busy && page.number < pageCount) onChange(page.number + 1) }}>
              <ChevronRight aria-hidden="true" />
            </Button>
          </PaginationItem>
        </PaginationContent>
      </Pagination>}
    </div>
  )
}

export type ActivitySnapshot = { analytics: Analytics; log: ActivityPage }

export default function ActivityPanel({ token, snapshot, run, busy, error, reload }: {
  token: string; snapshot: ActivitySnapshot | null; run: AdminRequest; busy: boolean; error: string; reload: () => void
}) {
  const [range, setRange] = useState(30)
  const [customReport, setCustomReport] = useState<Analytics | null>(null)
  const [filter, setFilter] = useState<ActivityFilter>({})
  const [userId, setUserId] = useState('')
  const [customPage, setCustomPage] = useState<ActivityPage | null>(null)
  const [errorSection, setErrorSection] = useState<'overview' | 'log'>('log')
  const report = customReport ?? snapshot?.analytics
  const page = customPage ?? snapshot?.log

  async function changeRange(days: number) {
    setErrorSection('overview')
    const next = await run((signal) => adminApi.analytics(token, days, signal), t('Ringkasan aktivitas gagal dimuat.'))
    if (next) {
      setRange(days)
      setCustomReport(next)
    }
  }

  async function loadEvents(nextFilter: ActivityFilter, number = 1) {
    if (busy) return
    setErrorSection('log')
    const next = await run((signal) => adminApi.activityPage(token, nextFilter, number, signal),
      t('Log aktivitas gagal dimuat.'))
    if (next) {
      setFilter(nextFilter)
      setCustomPage(next)
    }
  }

  if (!report) return (
    <section className="admin-section" aria-label={t('Aktivitas')}>
      {error ? <><p role="alert" className="admin-error">{error}</p>
        <Button variant="outline" className="admin-submit" onClick={reload} disabled={busy}>{t('Coba lagi')}</Button></>
        : <p role="status">{t('Memuat aktivitas…')}</p>}
    </section>
  )

  const metrics = [
    [t('Pengguna aktif'), number.format(report.active_users)],
    [t('Pertanyaan pengguna'), number.format(report.questions)],
    [t('Balasan selesai'), number.format(report.completed_answers)],
    [t('Rata-rata waktu jawab'), report.avg_response_ms === null ? '—' : t('{0} dtk', seconds.format(report.avg_response_ms / 1000))],
  ]
  const otherMetrics = [
    [t('Login pengguna'), report.logins],
    [t('Login admin'), report.admin_logins],
    [t('Login gagal'), report.failed_logins],
    [t('Percakapan pengguna baru'), report.conversations_started],
    [t('Jawaban pengguna gagal'), report.failed_answers],
  ] as const
  const peak = Math.max(1, ...report.daily.flatMap(({ logins, questions }) => [logins, questions]))
  return (
    <>
      <div className="activity-overview">
        <section className="admin-section" aria-labelledby="analytics-heading" aria-busy={busy}>
          <div className="admin-section-header">
            <div><h2 id="analytics-heading">{t('Ringkasan penggunaan')}</h2><p>{t('Aktivitas dari chat pengguna.')}</p></div>
            <div className="admin-field">
              <label className="sr-only" htmlFor="analytics-range">{t('Rentang ringkasan')}</label>
              <NativeSelect id="analytics-range" className="admin-select" value={range} disabled={busy}
                onChange={(event) => void changeRange(Number(event.target.value))}>
                <NativeSelectOption value={7}>{t('{0} hari', 7)}</NativeSelectOption>
                <NativeSelectOption value={30}>{t('{0} hari', 30)}</NativeSelectOption>
                <NativeSelectOption value={90}>{t('{0} hari', 90)}</NativeSelectOption>
              </NativeSelect>
            </div>
          </div>
          {error && errorSection === 'overview' && <p className="admin-error" role="alert">{error}</p>}
          <dl className="activity-metrics">
            {metrics.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
          <details className="activity-breakdown">
            <summary>{t('Login, percakapan, dan jawaban gagal')}</summary>
            <dl className="activity-breakdown-stats">
              {otherMetrics.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{number.format(value)}</dd></div>)}
            </dl>
            {report.recorded_since && <p className="admin-note">{t('Mulai tercatat')} {formatActivityTime(report.recorded_since)}</p>}
          </details>
          <details className="activity-breakdown">
            <summary>{t('Tren harian (UTC)')}</summary>
            <div className="activity-chart" aria-hidden="true">
              {report.daily.map(({ day, logins, questions }) => (
                <div key={day} className="activity-chart-day" title={t('{0} · {1} login · {2} pertanyaan', day, logins, questions)}>
                  <i className="activity-login" style={{height: `${logins / peak * 100}%`}} />
                  <i className="activity-question" style={{height: `${questions / peak * 100}%`}} />
                </div>
              ))}
            </div>
            <div className="activity-chart-legend admin-note" aria-hidden="true">
              <span><i className="activity-login" /> {t('Login pengguna')}</span><span><i className="activity-question" /> {t('Pertanyaan')}</span>
            </div>
            <Table className="activity-daily-table">
              <TableCaption className="sr-only">{t('Login dan pertanyaan pengguna per hari dalam UTC')}</TableCaption>
              <TableHeader>
                <TableRow><TableHead scope="col">{t('Tanggal')}</TableHead><TableHead scope="col">{t('Login')}</TableHead>
                  <TableHead scope="col">{t('Pertanyaan')}</TableHead></TableRow>
              </TableHeader>
              <TableBody>{[...report.daily].reverse().map((day) => (
                <TableRow key={day.day}><TableHead scope="row">{day.day}</TableHead>
                  <TableCell>{number.format(day.logins)}</TableCell><TableCell>{number.format(day.questions)}</TableCell></TableRow>
              ))}</TableBody>
            </Table>
          </details>
        </section>

        <section className="admin-section" aria-labelledby="model-usage-heading" aria-busy={busy}>
          <div className="admin-section-header">
            <div><h2 id="model-usage-heading">{t('Penggunaan model AI')}</h2>
              <p>{t('Balasan dengan info model dari chat pengguna dan admin selama {0} hari.', range)}</p></div>
          </div>
          {report.models.length > 0 ? (
            <Table className="activity-model-table" containerProps={{ className: 'activity-scroll' }}>
              <TableCaption className="sr-only">{t('Balasan per model dan peran')}</TableCaption>
              <TableHeader>
                <TableRow><TableHead scope="col">{t('Model')}</TableHead>
                  <TableHead scope="col" className="text-right">{t('Pengguna')}</TableHead>
                  <TableHead scope="col" className="text-right">{t('Admin')}</TableHead>
                  <TableHead scope="col" className="text-right">{t('Total')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>{report.models.map(({ model, user_answers, admin_answers, answers }) => (
                <TableRow key={model}>
                  <TableHead scope="row" className="activity-model-id">{model}</TableHead>
                  <TableCell className="text-right tabular-nums">{number.format(user_answers)}</TableCell>
                  <TableCell className="text-right tabular-nums">{number.format(admin_answers)}</TableCell>
                  <TableCell className="text-right tabular-nums font-semibold">{number.format(answers)}</TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          ) : <p className="admin-note">{t('Belum ada balasan dengan info model dalam rentang ini.')}</p>}
        </section>
      </div>
      <section className="admin-section" aria-labelledby="activity-heading" aria-busy={busy}>
        <div className="admin-section-header">
          <h2 id="activity-heading">{t('Log aktivitas')}</h2>
          <Button variant="outline" disabled={busy} onClick={() => void loadEvents(filter)}>{t('Muat ulang log')}</Button>
        </div>
        <div className="admin-actions activity-filters">
          <div className="admin-field">
            <label htmlFor="activity-role">{t('Peran')}</label>
            <NativeSelect id="activity-role" className="admin-select" value={filter.role ?? ''} disabled={busy}
              onChange={(event) => void loadEvents({ ...filter, role: event.target.value as ActivityFilter['role'] })}>
              <NativeSelectOption value="">{t('Semua peran')}</NativeSelectOption><NativeSelectOption value="user">{t('Pengguna')}</NativeSelectOption><NativeSelectOption value="admin">{t('Admin')}</NativeSelectOption>
            </NativeSelect>
          </div>
          <div className="admin-field">
            <label htmlFor="activity-action">{t('Aktivitas')}</label>
            <NativeSelect id="activity-action" className="admin-select" value={filter.action ?? ''} disabled={busy}
              onChange={(event) => void loadEvents({ ...filter, action: event.target.value as ActivityFilter['action'] })}>
              <NativeSelectOption value="">{t('Semua aktivitas')}</NativeSelectOption>
              {Object.entries(labels).map(([key, label]) => <NativeSelectOption key={key} value={key}>{t(label)}</NativeSelectOption>)}
            </NativeSelect>
          </div>
          <form className="admin-field" onSubmit={(event) => {
            event.preventDefault()
            void loadEvents({ ...filter, userId: userId.trim() })
          }}>
            <label htmlFor="activity-user">{t('ID pengguna')}</label>
            <div className="admin-inline">
              <Input className="h-11" id="activity-user" value={userId} maxLength={128}
                disabled={busy} onChange={(event) => setUserId(event.target.value)} placeholder={t('Semua pengguna')} />
              <Button variant="outline" type="submit" disabled={busy || userId.trim() === (filter.userId ?? '')}>{t('Cari')}</Button>
            </div>
          </form>
        </div>
        {error && errorSection === 'log' && <p className="admin-error" role="alert">{error}</p>}
        {page && <ActivityPagination page={page} busy={busy} label={t('Paginasi log aktivitas')}
          onChange={(next) => void loadEvents(filter, next)} />}
        <ActivityTable events={page?.events ?? []} filtered={!!(filter.role || filter.action || filter.userId)} />
      </section>
    </>
  )
}
