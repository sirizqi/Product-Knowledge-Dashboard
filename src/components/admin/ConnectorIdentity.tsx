import { t } from '@/i18n'
import { AlertCircle, CircleCheck, CircleMinus, Clock3, Settings2 } from 'lucide-react'
import affine from '@/assets/connectors/affine.png'
import azure from '@/assets/connectors/azuredevops.svg'
import bloomfire from '@/assets/connectors/bloomfire.png'
import confluence from '@/assets/connectors/confluence.svg'
import docsio from '@/assets/connectors/docsio.png'
import gitbook from '@/assets/connectors/gitbook.png'
import github from '@/assets/connectors/github.svg'
import helpjuice from '@/assets/connectors/helpjuice.png'
import jira from '@/assets/connectors/jira.svg'
import linear from '@/assets/connectors/linear.svg'
import notion from '@/assets/connectors/notion.svg'
import outline from '@/assets/connectors/outline.svg'
import plane from '@/assets/connectors/plane.svg'
import mcp from '@/assets/connectors/modelcontextprotocol.svg'
import trello from '@/assets/connectors/trello.svg'
import asana from '@/assets/connectors/asana.svg'
import clickup from '@/assets/connectors/clickup.svg'
import monday from '@/assets/connectors/monday.png'
import slite from '@/assets/connectors/slite.png'
import taiga from '@/assets/connectors/taiga.png'
import teamwork from '@/assets/connectors/teamwork.svg'
import tettra from '@/assets/connectors/tettra.png'
import wrike from '@/assets/connectors/wrike.png'
import zendesk from '@/assets/connectors/zendesk.png'
import zohoDesk from '@/assets/connectors/zoho-desk.png'

const connectors = new Map<string, { name: string; icon: string }>([
  ['affine', { name: 'AFFiNE', icon: affine }],
  ['outline', { name: 'Outline', icon: outline }],
  ['azure_devops', { name: 'Azure DevOps', icon: azure }],
  ['mcp', { name: 'MCP eksternal', icon: mcp }],
  ['confluence', { name: 'Confluence Cloud', icon: confluence }],
  ['github', { name: 'GitHub Issues', icon: github }],
  ['jira', { name: 'Jira Cloud', icon: jira }],
  ['notion', { name: 'Notion', icon: notion }],
  ['plane', { name: 'Plane', icon: plane }],
  ['supplemental', { name: 'Gateway konektor', icon: mcp }],
  ['trello', { name: 'Trello', icon: trello }],
  ['monday', { name: 'Monday.com', icon: monday }],
  ['asana', { name: 'Asana', icon: asana }],
  ['clickup', { name: 'ClickUp', icon: clickup }],
  ['linear', { name: 'Linear', icon: linear }],
  ['taiga', { name: 'Taiga', icon: taiga }],
  ['wrike', { name: 'Wrike', icon: wrike }],
  ['teamwork', { name: 'Teamwork.com', icon: teamwork }],
  ['slite', { name: 'Slite', icon: slite }],
  ['tettra', { name: 'Tettra', icon: tettra }],
  ['gitbook', { name: 'GitBook', icon: gitbook }],
  ['docsio', { name: 'Docsio', icon: docsio }],
  ['zendesk', { name: 'Zendesk', icon: zendesk }],
  ['helpjuice', { name: 'Helpjuice', icon: helpjuice }],
  ['bloomfire', { name: 'Bloomfire', icon: bloomfire }],
  ['zoho_desk', { name: 'Zoho Desk', icon: zohoDesk }],
])

export function connectorLabel(key: string) {
  return t(connectors.get(key)?.name ?? key)
}

export function ConnectorIcon({ name }: { name: string }) {
  const platform = name.startsWith('outline_') ? 'outline' : name.startsWith('azure_devops_') ? 'azure_devops' : name
  return (
    <span className="connector-icon" aria-hidden="true">
      <img src={connectors.get(platform)?.icon ?? mcp} className="object-contain" width="21" height="21" alt="" />
    </span>
  )
}

const statusInfo = new Map([
  ['connected', { label: 'Terhubung', tone: 'success', rank: 0, icon: CircleCheck }],
  ['verified', { label: 'Akses baca terverifikasi', tone: 'success', rank: 0, icon: CircleCheck }],
  ['check_failed', { label: 'Uji akses gagal', tone: 'danger', rank: 1, icon: AlertCircle }],
  ['failed', { label: 'Gagal terhubung', tone: 'danger', rank: 1, icon: AlertCircle }],
  ['unavailable', { label: 'Runtime tidak tersedia', tone: 'danger', rank: 1, icon: AlertCircle }],
  ['needs_auth', { label: 'Perlu autentikasi', tone: 'warning', rank: 1, icon: AlertCircle }],
  ['needs_client_registration', { label: 'Perlu registrasi klien', tone: 'warning', rank: 1, icon: AlertCircle }],
  ['pending', { label: 'Menunggu koneksi', tone: 'warning', rank: 2, icon: Clock3 }],
  ['configured', { label: 'Terkonfigurasi', tone: 'neutral', rank: 2, icon: Settings2 }],
  ['unconfigured', { label: 'Belum dikonfigurasi', tone: 'muted', rank: 3, icon: CircleMinus }],
  ['disabled', { label: 'Nonaktif', tone: 'muted', rank: 3, icon: CircleMinus }],
  ['unknown', { label: 'Status belum tersedia', tone: 'muted', rank: 3, icon: Clock3 }],
])

export function connectorStatusRank(status: string) {
  return statusInfo.get(status)?.rank ?? 3
}

export function ConnectorStatus({ status }: { status: string }) {
  const { label, tone, icon: Icon } = statusInfo.get(status) ?? {
    label: 'Status belum tersedia', tone: 'muted', icon: Clock3,
  }
  return <span className="connector-status" data-tone={tone}><Icon size={15} aria-hidden="true" />{t(label)}</span>
}
