import { t } from '@/i18n'
import { RefreshCw, Server } from 'lucide-react'
import type { HarnessStatus } from '@/api'
import openCodeIcon from '@/assets/connectors/opencode.svg'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ConnectorIcon, ConnectorStatus, connectorLabel } from './ConnectorIdentity'

export default function HarnessPanel({ harness, busy, error, reload }: {
  harness: HarnessStatus | null
  busy: boolean
  error: string
  reload: () => void
}) {
  const servers = harness?.mcp_servers?.filter(({ name }) => name !== 'supplemental')

  return (
    <section className="admin-section" aria-labelledby="harness-heading">
      <div className="admin-section-header">
        <div><h2 id="harness-heading">{t('Harness AI')}</h2><p>{t('Lihat runtime yang menjalankan agent, model, dan sesi chat.')}</p></div>
        <Button type="button" variant="outline" disabled={busy} onClick={reload}><RefreshCw aria-hidden="true" /> {t('Muat ulang')}</Button>
      </div>
      {error && <p className="admin-error" role="alert">{error}</p>}
      {!harness && !error && <p className="admin-note" role="status">{t('Memuat harness…')}</p>}
      {harness && <>
        <div className="admin-row">
          <div className="connector-identity">
            <span className="connector-icon" aria-hidden="true">
              {harness.id === 'opencode' ? <img src={openCodeIcon} alt="" width="21" height="21" /> : <Server size={19} />}
            </span>
            <div className="admin-row-label">
              <strong>{harness.name}</strong>
              <span>{harness.version ? t('Versi {0}', harness.version) : t('Runtime chat')}</span>
            </div>
          </div>
          <div className="admin-actions">
            <Badge variant="outline">{t('Runtime terpilih')}</Badge>
            <ConnectorStatus status={harness.status} />
          </div>
        </div>
        {servers && servers.length > 0 && <>
          <h3 className="activity-subheading">{t('Server MCP runtime')}</h3>
          <ul className="admin-list" aria-label={t('Server MCP runtime')}>
          {servers.map(({ name, status }) => (
            <li className="admin-row" key={name}>
              <div className="connector-identity">
                <ConnectorIcon name={name} />
                <div className="admin-row-label"><strong>{connectorLabel(name)}</strong></div>
              </div>
              <ConnectorStatus status={status} />
            </li>
          ))}
          </ul>
        </>}
      </>}
    </section>
  )
}
