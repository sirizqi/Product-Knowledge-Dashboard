import { t, localizedDate, getLocale } from '@/i18n'
import { ArrowUpRight, ChevronRight, CircleCheck, Plus, RefreshCw } from 'lucide-react'
import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { adminApi } from '@/api'
import type { Connector, ConnectorField, ConnectorInput, ConnectorPlatform, CoreConnectorUpdate } from '@/api'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Label } from '@/components/ui/label'
import AdminDialog from './AdminDialog'
import type { AdminRequest } from './AdminDialog'
import { ConnectorIcon, ConnectorStatus, connectorLabel, connectorStatusRank } from './ConnectorIdentity'

const validTool = /^[a-zA-Z0-9_.-]{1,128}$/
const validArgument = /^[a-zA-Z][a-zA-Z0-9_.-]{0,63}$/
const validName = /^[a-z][a-z0-9_-]{1,48}$/
const isCore = (platform: string): platform is 'outline' | 'azure_devops' => platform === 'outline' || platform === 'azure_devops'
const formatCheck = localizedDate({dateStyle: 'medium', timeStyle: 'short'})
const affineUrl = 'AFFINE_MCP_URL'
const affineToken = 'AFFINE_MCP_TOKEN'
type AffineField = typeof affineUrl | typeof affineToken

const connectionLabel = (connector: Connector) =>
  connector.label || connector.configuration.organization || (isCore(connector.platform) && connector.configuration.url
    ? endpointHost(connector.configuration.url) : connectorLabel(connector.name))

function validEndpoint(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !!url.hostname && !url.username && !url.password && !/[?#]/.test(value)
  } catch {
    return false
  }
}

function affineFormatError(field: AffineField, value: string) {
  if (field === affineUrl) {
    return validEndpoint(value) && /^\/api\/workspaces\/[a-zA-Z0-9_-]{1,128}\/mcp\/?$/.test(new URL(value).pathname)
      ? '' : 'Gunakan URL HTTPS MCP dari workspace AFFiNE.'
  }
  return /^aff_mcp_v1\.[a-zA-Z0-9_.-]+$/.test(value) ? '' : 'Masukkan token MCP yang diawali aff_mcp_v1. tanpa kata Bearer.'
}

function CoreEditor({ connector, platform, connections, busy, error, close, save }: {
  connector: Connector | null; platform: ConnectorPlatform; connections: Connector[]
  busy: boolean; error: string; close: () => void
  save: (name: string, changes: CoreConnectorUpdate) => Promise<void>
}) {
  const outline = platform.id === 'outline'
  const field = outline ? 'url' : 'organization'
  const endpointField = platform.fields.find(({ key }) => key === field)
  const projectsField = platform.fields.find(({ key }) => key === 'projects')
  const tokenField = platform.fields.find(({ key }) => key === 'token')
  const original = connector?.configuration[field] ?? ''
  const [endpoint, setEndpoint] = useState(original)
  const [credential, setCredential] = useState('')
  const connectionId = useRef(connector?.name)
  const host = endpointHost(endpoint)
  const alternatives = connections.filter((item) => item.platform === platform.id && item.name !== connector?.name
    && item.credential_override && (!outline || (host && endpointHost(item.configuration.url) === host)))
  const needsToken = !credential && (!connector?.credential_override || (outline && !!host && host !== endpointHost(original)))
  const [validation, setValidation] = useState('')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setValidation('')
    const data = new FormData(event.currentTarget)
    const value = String(data.get(field) ?? '').trim()
    const token = String(data.get('token') ?? '').trim()
    const label = String(data.get('label') ?? '').trim()
    if (!label || !value) {
      setValidation(t('Isi nama koneksi dan alamat platform.'))
      return
    }
    const update: CoreConnectorUpdate = { label }
    if (outline && !validEndpoint(value)) {
        setValidation(t('Gunakan URL HTTPS tanpa kredensial, query, atau fragmen.'))
        return
    }
    if (!outline && !/^[a-zA-Z0-9][a-zA-Z0-9-]{0,63}$/.test(value)) {
        setValidation(t('Gunakan nama organisasi Azure DevOps, dengan huruf, angka, atau tanda hubung.'))
        return
    }
    update[field] = value
    if (!outline) update.projects = [...new Set(String(data.get('projects') ?? '').split(',').map((name) => name.trim()).filter(Boolean))]
    if (credential) update.credential_from = credential
    if (token) update.token = token
    if (update.projects && (update.projects.length > 20 || update.projects.some((name) => name.length > 100))) {
      setValidation(t('Masukkan hingga 20 proyek, maksimal 100 karakter per nama.'))
      return
    }
    if (!connectionId.current) {
      const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 23) || 'koneksi'
      const suffix = crypto.getRandomValues(new Uint32Array(1))[0].toString(36)
      connectionId.current = `${platform.id}_${slug}_${suffix}`
    }
    void save(connectionId.current, update)
  }

  return (
    <AdminDialog title={`${connector ? t('Konfigurasi') : t('Tambah koneksi')} ${t(platform.label)}`}
      description={t('Atur cakupan dan kredensial untuk koneksi ini.')}
      busy={busy} error={error} onClose={close}>
      <form className="admin-form" onSubmit={submit}>
        <fieldset disabled={busy} className="admin-form">
          <div className="admin-field"><Label htmlFor="core-label">{t('Nama koneksi')}</Label>
            <Input id="core-label" name="label" maxLength={120} defaultValue={connector ? connectionLabel(connector) : ''} required /></div>
          <div className="admin-field"><Label htmlFor="core-connection">{t(endpointField?.label ?? (outline ? 'URL Outline MCP' : 'Organisasi Azure DevOps'))}</Label>
            <Input id="core-connection" name={field} type={endpointField?.type ?? (outline ? 'url' : 'text')} value={endpoint} required onChange={(event) => {
              const next = event.currentTarget.value
              if (outline && endpointHost(next) !== host) setCredential('')
              setEndpoint(next)
            }} />
            {outline && <p className="admin-note">{t('Token tersimpan bisa dipakai ulang untuk host Outline yang sama.')}</p>}
          </div>
          {!outline && <div className="admin-field"><Label htmlFor="core-projects">{t(projectsField?.label ?? 'Proyek Azure DevOps')} {t('(opsional)')}</Label>
            <Input id="core-projects" name="projects" defaultValue={connector?.configuration.projects} aria-describedby="core-project-help" />
            <p className="admin-note" id="core-project-help">{t('Pisahkan nama proyek dengan koma. Kosongkan untuk memakai akses organisasi pada PAT.')}</p></div>}
          {alternatives.length > 0 && (
            <div className="admin-field">
              <Label htmlFor="core-credential">{t('Kredensial')}</Label>
              <NativeSelect className="admin-select" id="core-credential" value={credential} onChange={(event) => setCredential(event.currentTarget.value)}>
                <NativeSelectOption value="">{connector?.credential_override ? t('Pertahankan atau ganti token') : t('Masukkan token baru')}</NativeSelectOption>
                {alternatives.map((item) => <NativeSelectOption key={item.name} value={item.name}>{t('Pakai token dari {0}', connectionLabel(item))}</NativeSelectOption>)}
              </NativeSelect>
            </div>
          )}
          {!credential && <div className="admin-field"><Label htmlFor="core-token">
            {t(tokenField?.label ?? (outline ? 'API key Outline' : 'Personal access token'))}{!needsToken && <> {t('(opsional)')}</>}
          </Label>
            <Input id="core-token" name="token" type="password" autoComplete="off" required={needsToken} aria-describedby="core-token-help" />
            <p className="admin-note" id="core-token-help">{needsToken ? (outline ? t('Gunakan API key dengan akses baca.') : t('Masukkan PAT Azure DevOps.')) :
              t('Kosongkan untuk mempertahankan token. Token baru berlaku untuk koneksi ini.')}</p></div>}
        </fieldset>
        {validation && <p className="admin-error" role="alert">{validation}</p>}
        <DialogFooter>
          <Button variant="outline" type="button" disabled={busy} onClick={close}>{t('Batal')}</Button>
          <Button type="submit" disabled={busy}>{busy ? t('Menyimpan…') : t('Simpan koneksi')}</Button>
        </DialogFooter>
      </form>
    </AdminDialog>
  )
}

function endpointHost(value?: string) {
  try { return value ? new URL(value).host : '' } catch { return '' }
}

function ConnectorEditor({ selected, platform, names, reservedNames, busy, error, onClose, onSave }: {
  selected: Connector | null
  platform: ConnectorPlatform
  names: Set<string>
  reservedNames: Set<string>
  busy: boolean
  error: string
  onClose: () => void
  onSave: (name: string, payload: ConnectorInput) => Promise<void>
}) {
  const [validation, setValidation] = useState('')
  const [affineErrors, setAffineErrors] = useState<Partial<Record<AffineField, string>>>({})
  const mcp = platform.kind === 'mcp'
  const affine = platform.id === 'affine'
  const keepStored = (field: ConnectorField) => selected?.origin === 'admin' && selected.credential_override &&
    (field.type === 'password' || field.type === 'email')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setValidation('')
    const data = new FormData(event.currentTarget)
    const value = (key: string) => String(data.get(key) ?? '').trim()
    const enabled = data.has('enabled')
    const name = selected?.name ?? value('name')
    if (!validName.test(name) || (!selected && reservedNames.has(name) && name !== platform.id) ||
      name === 'outline' || name === 'supplemental' || name.startsWith('outline_') ||
      name.startsWith('azure_devops_') || (!selected && names.has(name))) {
      setValidation(t('Gunakan nama unik dengan 2–49 karakter. Mulai dengan huruf kecil dan gunakan huruf kecil, angka, garis bawah, atau tanda hubung.'))
      return
    }

    if (mcp) {
      const url = value('url')
      const tool = value('tool')
      const queryArgument = value('query_argument') || 'query'
      if (!validEndpoint(url)) {
        setValidation(t('Masukkan URL HTTPS MCP tanpa kredensial, query, atau fragmen.'))
        return
      }
      if (!validTool.test(tool) || !validArgument.test(queryArgument)) {
        setValidation(t('Periksa nama tool dan argumen pencarian. Gunakan nama tanpa spasi.'))
        return
      }
      const credential = value('bearer_token')
      const clear = data.has('clear_token')
      if (credential && clear) {
        setValidation(t('Pilih salah satu tindakan untuk bearer token.'))
        return
      }
      if (selected?.credential_override && !credential && !clear && endpointHost(url) !== endpointHost(selected.configuration?.url)) {
        setValidation(t('Saat host berubah, masukkan bearer token baru atau pilih hapus token tersimpan.'))
        return
      }
      await onSave(name, {
        kind: 'mcp', url, tool, query_argument: queryArgument, enabled,
        ...(credential ? { bearer_token: credential } : clear ? { bearer_token: null } : {}),
      })
      return
    }

    const fields = platform.fields
    if (fields.some((field) => !field.optional && !keepStored(field) && !value(field.key))) {
      setValidation(t('Isi semua kolom wajib untuk konektor ini.'))
      return
    }
    const settings = Object.fromEntries(fields.map(({ key }) => [key, value(key)] as const).filter(([, input]) => !!input))
    if (affine) {
      const url = value(affineUrl)
      const token = value(affineToken)
      const urlError = affineFormatError(affineUrl, url)
      const changedHost = !urlError && endpointHost(url) !== endpointHost(selected?.configuration[affineUrl])
      const tokenError = token ? affineFormatError(affineToken, token)
        : selected?.credential_override && changedHost ? 'Masukkan token MCP baru saat mengganti host AFFiNE.' : ''
      setAffineErrors({ [affineUrl]: urlError, [affineToken]: tokenError })
      if (urlError || tokenError) {
        const input = event.currentTarget.elements.namedItem(urlError ? affineUrl : affineToken)
        if (input instanceof HTMLInputElement) requestAnimationFrame(() => input.focus())
        return
      }
    }
    const scope = platform.numeric_scope
    if (scope) {
      const ids = (settings[scope] ?? '').split(',').map((id) => id.trim()).filter(Boolean)
      if (!ids.length || ids.length > 8 || ids.some((id) => !/^[0-9]{1,32}$/.test(id))) {
        setValidation(t('Masukkan 1–8 ID berisi angka. Pisahkan dengan koma.'))
        return
      }
      settings[scope] = [...new Set(ids)].join(',')
    }
    await onSave(name, {
      kind: 'builtin', provider: platform.id, enabled, settings,
    })
  }

  return (
    <AdminDialog title={`${selected ? t('Konfigurasi') : t('Tambah koneksi')} ${t(platform.label)}`} busy={busy} error={error}
      description={t(affine ? 'Salin URL dan token akses baca dari pengaturan MCP workspace AFFiNE.' : 'Isi konfigurasi dan cakupan akses untuk koneksi ini.')}
      onClose={onClose}>
      <form className="admin-form" onSubmit={submit}>
        <fieldset disabled={busy} className="admin-form">
          {affine && <Button asChild variant="link" className="inline-action justify-self-start">
            <a href="https://affine.pro/mcp" target="_blank" rel="noreferrer">{t('Panduan MCP AFFiNE')} <ArrowUpRight aria-hidden="true" /></a>
          </Button>}
          {!selected && (
            <div className="admin-field">
              <Label htmlFor="connector-name">{t('Nama koneksi')}</Label>
              <Input id="connector-name" name="name" placeholder={t('misalnya: tim-operasional')}
                maxLength={49} autoCapitalize="none" spellCheck={false} required />
            </div>
          )}
          <div className="admin-form" key={platform.id}>
            {platform.fields.map((field) => {
              const affineField = affine && (field.key === affineUrl || field.key === affineToken) ? field.key : null
              const fieldId = `connector-field-${field.key}`
              const fieldError = affineField ? affineErrors[affineField] : undefined
              const stored = keepStored(field)
              const hint = affineField === affineUrl ? 'Gunakan path workspace /api/workspaces/{workspace-id}/mcp.'
                : platform.numeric_scope === field.key ? 'Maksimal 8 ID berisi angka.' : ''
              const description = [hint && `${fieldId}-hint`, stored && `${fieldId}-stored`, fieldError && `${fieldId}-error`].filter(Boolean).join(' ')
              return (
                <div className="admin-field" key={field.key}>
                  <Label htmlFor={fieldId}>{t(field.label)}{field.optional && <> {t('(opsional)')}</>}</Label>
                  <Input id={fieldId} type={field.type} name={field.key} autoComplete="off"
                    defaultValue={field.type === 'password' ? undefined
                      : selected?.configuration?.[field.key] ?? (mcp && field.key === 'query_argument' ? 'query' : undefined)}
                    placeholder={affineField === affineToken ? 'aff_mcp_v1.…' : undefined}
                    maxLength={mcp && field.key === 'query_argument' ? 64 : mcp && field.key === 'tool' ? 128 : undefined}
                    aria-describedby={description || undefined} aria-invalid={!!fieldError || undefined}
                    onChange={affineField && fieldError ? () => setAffineErrors((current) => ({ ...current, [affineField]: '' })) : undefined}
                    required={!field.optional && !stored} />
                  {hint && <p id={`${fieldId}-hint`} className="admin-note">{t(hint)}</p>}
                  {stored && <p id={`${fieldId}-stored`} className="admin-note">{t('Kosongkan untuk mempertahankan nilai tersimpan.')}</p>}
                  {fieldError && <p id={`${fieldId}-error`} className="admin-error" role="alert">{t(fieldError)}</p>}
                </div>
              )
            })}
            {mcp && selected?.credential_override &&
              <Label className="admin-checkbox"><input type="checkbox" name="clear_token" /> {t('Hapus token tersimpan')}</Label>}
          </div>
          <Label className="admin-checkbox"><input type="checkbox" name="enabled"
            defaultChecked={selected?.status === 'unconfigured' || (selected?.enabled ?? true)} /> {t('Aktifkan konektor')}</Label>
        </fieldset>
        {validation && <p className="admin-error" role="alert">{validation}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>{t('Batal')}</Button>
          <Button type="submit" disabled={busy}>{busy ? t('Menyimpan…') : t('Simpan konektor')}</Button>
        </DialogFooter>
      </form>
    </AdminDialog>
  )
}

type Props = {
  token: string
  platforms: ConnectorPlatform[] | null
  onPlatforms: (platforms: ConnectorPlatform[]) => void
  reload: () => void
  run: AdminRequest
  busy: boolean
  error: string
  clearError: () => void
}

export default function ConnectorsPanel({ token, platforms, onPlatforms, reload, run, busy, error, clearError }: Props) {
  const [editor, setEditor] = useState<{ connector: Connector | null; platform: ConnectorPlatform } | null>(null)
  const [remove, setRemove] = useState<Connector | null>(null)
  const [testing, setTesting] = useState('')
  const [notice, setNotice] = useState('')
  const connectors = platforms?.flatMap(({ connections }) => connections) ?? []
  const names = new Set(connectors.map(({ name }) => name))
  const reservedNames = new Set(platforms?.filter(({ kind }) => kind === 'builtin').map(({ id }) => id))
  const connectedCount = connectors.filter(({ check }) => check?.status === 'verified').length
  const ordered = [...(platforms ?? [])].sort((a, b) =>
    Number(b.connections.length > 0) - Number(a.connections.length > 0) || a.label.localeCompare(b.label, getLocale()))

  function configure(platform: ConnectorPlatform, connector: Connector | null) {
    clearError()
    setNotice('')
    setEditor({ connector, platform })
  }

  async function save(name: string, payload: ConnectorInput) {
    const saved = await run((signal) => adminApi.saveConnector(token, name, payload, signal), t('Konektor gagal disimpan. Periksa isian lalu coba lagi.'))
    if (!saved) return
    setEditor(null)
    setNotice(t('Konektor {0} disimpan. Jalankan Uji koneksi untuk memeriksa akses.', connectorLabel(saved.name)))
    reload()
  }

  async function saveCore(name: string, payload: CoreConnectorUpdate) {
    const saved = await run((signal) => adminApi.updateCoreConnector(token, name, payload, signal),
      t('Koneksi gagal disimpan. Periksa URL, organisasi, atau format token.'))
    if (!saved) return
    setEditor(null)
    setNotice(t('Koneksi {0} disimpan.', connectionLabel(saved)))
    reload()
  }

  async function test(connector: Connector) {
    setNotice('')
    setTesting(connector.name)
    const check = await run((signal) => adminApi.testConnector(token, connector.name, signal), t('Uji koneksi sedang tidak tersedia.'))
    setTesting('')
    if (!check) return
    onPlatforms((platforms ?? []).map((platform) => platform.id === connector.platform ? {
      ...platform, connections: platform.connections.map((item) => item.name === connector.name ? { ...item, check } : item),
    } : platform))
    setNotice(check.status === 'verified' ? t('Akses baca {0} berhasil diuji.', connectionLabel(connector))
      : t('Uji {0} gagal. Periksa token dan hak akses platform.', connectionLabel(connector)))
  }

  async function removeSelected() {
    if (!remove) return
    const { name } = remove
    const deleted = await run(async (signal) => {
      if (isCore(remove.platform)) await adminApi.resetCoreConnector(token, name, signal)
      else await adminApi.removeConnector(token, name, signal)
      return true
    }, t('Konektor gagal dihapus. Muat ulang daftar atau coba lagi.'))
    if (!deleted) return
    setRemove(null)
    setNotice(t('Koneksi {0} dihapus.', connectionLabel(remove)))
    reload()
  }

  return (
    <section className="admin-section" aria-labelledby="connectors-title">
      <div className="admin-section-header">
        <div><h2 id="connectors-title">{t('Konektor pengetahuan')}</h2><p>{t('Pilih platform untuk menghubungkan sumber pengetahuan.')}</p></div>
        <Button type="button" variant="outline" disabled={busy} onClick={reload}><RefreshCw aria-hidden="true" /> {t('Muat ulang')}</Button>
      </div>
      {!editor && !remove && error && <p className="admin-error" role="alert">{error}</p>}
      <p className="admin-note" role="status">{notice || (busy && platforms === null ? t('Memuat katalog…') : '')}</p>
      {ordered.length > 0 && (
        <>
        <div className="connector-summary" data-connected={connectedCount > 0} role="status">
          <CircleCheck size={19} aria-hidden="true" />
          <span>{t('Konektor lolos uji platform: {0}', connectedCount)}</span>
        </div>
        <div className="connector-groups" aria-label={t('Koneksi per platform')}>
          {ordered.map((platform) => {
            const rows = [...platform.connections].sort((a, b) =>
              connectorStatusRank(a.check?.status === 'verified' ? 'verified' : a.status)
              - connectorStatusRank(b.check?.status === 'verified' ? 'verified' : b.status)
              || connectionLabel(a).localeCompare(connectionLabel(b), getLocale()))
            if (rows.length === 0) return (
              <article className="connector-group connector-group-empty" key={platform.id} aria-label={t(platform.label)}>
                <ConnectorIcon name={platform.id} />
                <div className="admin-row-label"><strong>{t(platform.label)}</strong><small>{t('Belum ada koneksi')}</small></div>
                <Button type="button" variant="outline" disabled={busy} onClick={() => configure(platform, null)}
                  aria-label={t('Hubungkan {0}', t(platform.label))}>{t('Hubungkan')}</Button>
              </article>
            )
            const credentials = new Set(rows.map((row) => row.credential_group).filter(Boolean)).size
            const verified = rows.filter(({ check }) => check?.status === 'verified').length
            return <details className="connector-group" key={platform.id}>
              <summary>
                <ConnectorIcon name={platform.id} />
                <span><strong>{t(platform.label)}</strong><small>{t('Koneksi: {0}', rows.length)}{credentials > 0 && <> · {t('Kredensial: {0}', credentials)}</>}
                  {verified > 0 && <> · <span className="connector-group-verified">{t('Terverifikasi: {0}', verified)}</span></>}
                </small></span>
                <ChevronRight size={18} aria-hidden="true" />
              </summary>
              <ul className="admin-list connector-list" aria-label={t('Koneksi {0}', t(platform.label))}>
          {rows.map((connector) => (
            <li className="admin-row connector-row" data-connected={connector.status === 'connected' || connector.check?.status === 'verified'}
              key={connector.name}>
              <div className="connector-identity">
                <div className="admin-row-label">
                  <div className="connector-title">
                    <strong>{connectionLabel(connector)}</strong><ConnectorStatus status={connector.status} />
                    {connector.check && <ConnectorStatus status={connector.check.status === 'verified' ? 'verified' : 'check_failed'} />}
                  </div>
                  {connector.editable && connector.enabled && <span>{connector.check
                    ? <>{t('Diuji')} <time dateTime={connector.check.checked_at}>{formatCheck.format(new Date(connector.check.checked_at))}</time></>
                    : t('Akses platform belum diuji')}</span>}
                  {connector.check?.detail?.startsWith('Platform HTTP ') && <span>{connector.check.detail}</span>}
                  {(connector.configuration?.organization || connector.configuration?.url) &&
                    <span>{connector.configuration.organization
                      ? t('Organisasi {0}', connector.configuration.organization) : connector.configuration.url}</span>}
                  {connector.configuration.projects && <span>{t('Proyek')} {connector.configuration.projects}</span>}
                  {connector.platform === 'affine' && connector.configuration[affineUrl] && <span>{connector.configuration[affineUrl]}</span>}
                  {connector.credential_group && rows.some((other) => other.name !== connector.name
                    && other.credential_group === connector.credential_group) &&
                    <span>{t('Berbagi kredensial dengan koneksi lain')}</span>}
                </div>
              </div>
              <div className="admin-actions">
                {connector.editable && connector.enabled && <Button type="button" variant="outline" disabled={busy}
                  onClick={() => void test(connector)}>{testing === connector.name ? t('Lagi menguji…') : t('Uji koneksi')}</Button>}
                {connector.editable && <Button type="button" variant="outline" disabled={busy}
                  onClick={() => configure(platform, connector)}>{t('Konfigurasi')}</Button>}
                {connector.editable && connector.origin === 'admin' && <Button type="button" variant="ghost" className="admin-danger" disabled={busy} onClick={() => {
                  clearError(); setNotice(''); setRemove(connector)
                }}>{t('Hapus')}</Button>}
              </div>
            </li>
          ))}
              </ul>
              <Button type="button" variant="outline" disabled={busy} onClick={() => configure(platform, null)}>
                <Plus aria-hidden="true" /> {t('Tambah koneksi')}
              </Button>
            </details>
          })}
        </div>
        </>
      )}
      {editor && (isCore(editor.platform.id) ? (
        <CoreEditor connector={editor.connector} platform={editor.platform} connections={connectors}
          busy={busy} error={error} close={() => { setEditor(null); clearError() }} save={saveCore} />
      ) : (
        <ConnectorEditor selected={editor.connector} platform={editor.platform}
          names={names} reservedNames={reservedNames} busy={busy} error={error}
          onClose={() => { setEditor(null); clearError() }} onSave={save} />
      ))}
      {remove && (
        <AdminDialog title={t('Hapus koneksi?')}
          description={t('{0} akan dihapus dari {1}.', connectionLabel(remove), connectorLabel(remove.platform))}
          error={error} busy={busy} onClose={() => { setRemove(null); clearError() }}>
          <DialogFooter>
            <Button variant="outline" type="button" disabled={busy} onClick={() => { setRemove(null); clearError() }}>{t('Batal')}</Button>
            <Button variant="destructive" type="button" disabled={busy} onClick={() => void removeSelected()}>
              {busy ? t('Memproses…') : t('Hapus koneksi')}
            </Button>
          </DialogFooter>
        </AdminDialog>
      )}
    </section>
  )
}
