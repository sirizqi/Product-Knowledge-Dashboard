import { getLocale, t } from '@/i18n'
import type { Locale } from '@/i18n'
export type Conversation = {
  id: string
  title: string
  created_at: string
  pinned_at: string | null
  deleted_at: string | null
}

export type ReplyType = 'answer' | 'clarification' | 'unverified' | 'greeting' | 'out_of_scope'

export type Turn = {
  id: string
  question: string
  answer: string | null
  model: string | null
  reply_type: ReplyType | null
  sources: string[]
  created_at: string
  status: 'running' | 'completed' | 'failed'
  finished_at: string | null
  failure_code: string | null
  retry_at: string | null
  pinned_at: string | null
  deleted_at: string | null
}

type AcceptedTurn = {
  id: string
  events_url: string
}

type ChatEvent =
  | { name: 'done'; data: { answer: string; sources: string[]; model: string | null; reply_type: ReplyType | null } }
  | { name: 'failed'; data: { code: string; retry_at?: string } }

export class ApiError extends Error {
  constructor(public status: number) {
    super(`API HTTP ${status}`)
  }
}

export function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    switch (error.status) {
      case 401: return t('Token akses ditolak. Periksa token dan coba lagi.')
      case 404: return t('Percakapan ini tidak tersedia.')
      case 409: return t('Masih ada pertanyaan yang diproses di percakapan ini.')
      case 422: return t('Periksa kembali panjang pertanyaan dan token akses.')
    }
  }

  return t('Layanan sedang tidak dapat dijangkau. Coba lagi dalam beberapa saat.')
}

export function isUnauthorized(error: unknown) {
  return error instanceof ApiError && error.status === 401
}

async function apiFetch(path: string, token: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers)
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (options.body) headers.set('Content-Type', 'application/json')

  const response = await fetch(`/api${path}`, { ...options, headers, cache: 'no-store' })
  if (!response.ok) throw new ApiError(response.status)
  return response
}

async function json<T>(path: string, token: string, options?: RequestInit): Promise<T> {
  return (await apiFetch(path, token, options)).json()
}

const chatPath = (id: string) => `/conversations/${encodeURIComponent(id)}`
export const eventsPath = (chatId: string, turnId: string) =>
  `${chatPath(chatId)}/turns/${encodeURIComponent(turnId)}/events`

export const PAGE_SIZE = 30
export const ACTIVITY_PAGE_SIZE = 10

export type Branding = {
  name: string
  icon_url: string | null
  browser_title: string | null
  favicon_url: string | null
  sidebar_title: string | null
  sidebar_description: string | null
}
export type UserProfile = { user_id: string; name: string; email: string }
export type AccessUser = {
  user_id: string; name: string | null; email: string | null; enabled: boolean
  deleted_at?: string | null; last_login_at?: string | null; last_chat_at?: string | null; last_active_at?: string | null
}
export type ActivityAction =
  | 'login_success' | 'login_failed' | 'logout' | 'conversation_created' | 'conversation_deleted'
  | 'chat_sent' | 'chat_completed' | 'chat_failed' | 'turn_deleted' | 'turn_purged' | 'conversation_purged' | 'user_deleted'
export type ActivityEvent = {
  id: number; actor_role: 'user' | 'admin'; user_id: string | null; user_name: string | null
  target_user_id: string | null; action: ActivityAction; occurred_at: string
  conversation_id: string | null; turn_id: string | null; model: string | null
  failure_code: string | null; latency_ms: number | null
}
export type ActivityFilter = { role?: 'user' | 'admin' | ''; action?: ActivityAction | ''; userId?: string }
export type ActivityPage = { events: ActivityEvent[]; number: number; total: number }
export type Analytics = {
  active_users: number; logins: number; admin_logins: number; failed_logins: number
  conversations_started: number; questions: number; completed_answers: number; failed_answers: number
  avg_response_ms: number | null; recorded_since: string | null
  daily: { day: string; logins: number; questions: number }[]
  models: { model: string; answers: number; user_answers: number; admin_answers: number }[]
}
export type NewUser = { name: string; email: string; password: string }
type LoginResult = { access_token: string; token_type: 'bearer'; expires_at: string; user: UserProfile; role: 'user' }
export type AdminSession = {
  access_token: string
  token_type: 'bearer'
  expires_at: string
  role: 'admin'
}
export type IssuedToken = { user_id: string; token: string }
export type ModelSelection = { provider_id: string; model_id: string; variant: string | null }
export type ActiveModel = { active: ModelSelection; origin: 'admin' | 'deployment' }
export type RouterProtocol = 'openai-compatible' | 'anthropic-compatible'
export type AIRouterInput = { name: string; protocol: RouterProtocol; base_url: string; model_ids: string[]; api_key?: string }
export type AIRouterProfile = Omit<AIRouterInput, 'api_key'> & { slug: string; provider_id: string; has_api_key: boolean }
export type OAuthAnswer = string | boolean | number | string[]
export type OAuthField = {
  key: string; title?: string; description?: string; required?: boolean; placeholder?: string
  type: 'string' | 'number' | 'integer' | 'boolean' | 'multiselect' | 'external'
  format?: string; default?: OAuthAnswer; url?: string; custom?: boolean
  options?: { value: string; label: string }[]
  when?: { key: string; op: 'eq' | 'neq'; value: OAuthAnswer }[]
}
export type OAuthMethod = { id: string; label: string; fields: OAuthField[] }
export type OAuthAttempt = { attempt_id: string; url: string; instructions: string; mode: 'auto' | 'code'; paste: boolean }
export type OAuthState = 'pending' | 'complete' | 'failed' | 'expired'
export type AIProvider = {
  id: string; name: string; supports_api_key: boolean; credential_connected: boolean; oauth_methods: OAuthMethod[]
}
export type AISettings = ActiveModel & {
  providers: AIProvider[]
  models: { provider_id: string; model_id: string; name: string; variants: string[]; free_tier: boolean }[]
}
export type AgentPolicy = {
  display_name: string; persona: string; scope: string; prohibited_topics: string
  language: 'auto' | Locale; language_register: 'formal' | 'neutral' | 'casual'
  personality: 'friendly' | 'direct' | 'empathetic' | 'light_humor'
  answer_length: 'concise' | 'detailed'; format_instructions: string; allow_emoji: boolean
  strategy: 'tools' | 'context' | 'rag'; cite_sources: boolean; live_connector: string
  context_text: string; context_url: string | null; context_updated_on: string | null
  knowledge_owner: string; max_age_days: number | null
  escalation_team: string; refusal_message: string; unknown_message: string
}
export type AgentProfile = {
  id: 'product-knowledge' | 'scope-classifier'; name: string; instructions: string; updated_at: string | null; policy: AgentPolicy | null
}
export type KnowledgeInput = { title: string; url: string; owner: string; updated_on: string; text: string }
export type KnowledgeDocument = Omit<KnowledgeInput, 'text'> & { id: string; indexed_at: string }
export type ConnectorCheck = { status: 'verified' | 'failed'; checked_at: string; detail: string | null }
type ConnectorSummary = { name: string; kind: 'builtin' | 'mcp'; enabled: boolean }
export type Connector = ConnectorSummary & {
  platform: string
  label: string | null
  credential_group: string | null
  check: ConnectorCheck | null
  origin: string
  status: string
  editable: boolean
  configuration: Record<string, string>
  credential_override: boolean
}
export type CoreConnectorUpdate = {
  url?: string; organization?: string; token?: string; label?: string; projects?: string[]; credential_from?: string
}
export type ConnectorField = { key: string; label: string; type: 'text' | 'url' | 'email' | 'password'; optional: boolean }
export type ConnectorPlatform = {
  id: string
  label: string
  kind: 'core' | 'builtin' | 'mcp'
  fields: ConnectorField[]
  numeric_scope: string | null
  connections: Connector[]
}
export type HarnessStatus = {
  id: string
  name: string
  version: string | null
  status: 'connected' | 'unavailable'
  mcp_servers: { name: string; status: string }[] | null
}
export type ConnectorInput =
  | { kind: 'builtin'; provider: string; settings: Record<string, string>; enabled: boolean }
  | { kind: 'mcp'; url: string; tool: string; query_argument: string; bearer_token?: string | null; enabled: boolean }

const userPath = (user: string) => `/admin/users/${encodeURIComponent(user)}`
const userTokenPath = (user: string) => `${userPath(user)}/token`
const connectorPath = (name: string) => `/admin/connectors/${encodeURIComponent(name)}`
const oauthPath = (id: string) => `/admin/ai/providers/${encodeURIComponent(id)}/oauth`
const documentsPath = '/admin/agents/product-knowledge/documents'

export const adminApi = {
  agents(token: string, signal: AbortSignal) {
    return json<AgentProfile[]>('/admin/agents', token, { signal })
  },
  saveAgent(token: string, id: AgentProfile['id'], instructions: string, policy: AgentPolicy | null, signal: AbortSignal) {
    return json<AgentProfile>(`/admin/agents/${id}`, token, {
      method: 'PUT', body: JSON.stringify({ instructions, policy }), signal,
    })
  },
  resetAgent(token: string, id: AgentProfile['id'], signal: AbortSignal) {
    return json<AgentProfile>(`/admin/agents/${id}/override`, token, { method: 'DELETE', signal })
  },
  knowledgeDocuments(token: string, signal: AbortSignal) {
    return json<KnowledgeDocument[]>(documentsPath, token, { signal })
  },
  knowledgeDocument(token: string, id: string, signal: AbortSignal) {
    return json<KnowledgeDocument & { text: string }>(`${documentsPath}/${id}`, token, { signal })
  },
  saveKnowledgeDocument(token: string, id: string | null, body: KnowledgeInput, signal: AbortSignal) {
    return json<KnowledgeDocument>(id ? `${documentsPath}/${id}` : documentsPath, token, {
      method: id ? 'PUT' : 'POST', body: JSON.stringify(body), signal,
    })
  },
  async deleteKnowledgeDocument(token: string, id: string, signal: AbortSignal) {
    await apiFetch(`${documentsPath}/${id}`, token, { method: 'DELETE', signal })
  },
  testConnector(token: string, name: string, signal: AbortSignal) {
    return json<ConnectorCheck>(`${connectorPath(name)}/test`, token, { method: 'POST', signal })
  },
  aiRouters(token: string, signal: AbortSignal) {
    return json<AIRouterProfile[]>('/admin/ai/routers', token, { signal })
  },
  saveAiRouter(token: string, slug: string, profile: AIRouterInput, signal: AbortSignal) {
    return json<AIRouterProfile>(`/admin/ai/routers/${encodeURIComponent(slug)}`, token, {
      method: 'PUT', body: JSON.stringify(profile), signal,
    })
  },
  async deleteAiRouter(token: string, slug: string, signal: AbortSignal) {
    await apiFetch(`/admin/ai/routers/${encodeURIComponent(slug)}`, token, { method: 'DELETE', signal })
  },
  aiSettings(token: string, signal: AbortSignal) {
    return json<AISettings>('/admin/ai', token, { signal })
  },
  saveModel(token: string, model: ModelSelection, signal: AbortSignal) {
    return json<ActiveModel>('/admin/ai/model', token, { method: 'PUT', body: JSON.stringify(model), signal })
  },
  resetModel(token: string, signal: AbortSignal) {
    return json<ActiveModel>('/admin/ai/model', token, { method: 'DELETE', signal })
  },
  async testModel(token: string, model: ModelSelection, signal: AbortSignal) {
    await apiFetch('/admin/ai/model/test', token, { method: 'POST', body: JSON.stringify(model), signal })
  },
  async connectAiProvider(token: string, provider: string, apiKey: string, signal: AbortSignal) {
    await apiFetch(`/admin/ai/providers/${encodeURIComponent(provider)}/key`, token, {
      method: 'POST', body: JSON.stringify({ api_key: apiKey }), signal,
    })
  },
  beginProviderSignIn(token: string, provider: string, method: string, answers: Record<string, OAuthAnswer>, signal: AbortSignal) {
    return json<OAuthAttempt>(oauthPath(provider), token, {
      method: 'POST', body: JSON.stringify({ method_id: method, answers }), signal,
    })
  },
  providerSignInStatus(token: string, provider: string, attempt: string, signal: AbortSignal) {
    return json<{ status: OAuthState }>(oauthPath(provider) + '/' + encodeURIComponent(attempt), token, { signal })
  },
  async completeProviderSignIn(token: string, provider: string, attempt: string, code: string, signal: AbortSignal) {
    await apiFetch(oauthPath(provider) + '/' + encodeURIComponent(attempt) + '/complete', token, {
      method: 'POST', body: JSON.stringify({ code }), signal,
    })
  },
  async cancelProviderSignIn(token: string, provider: string, attempt: string, signal: AbortSignal) {
    await apiFetch(oauthPath(provider) + '/' + encodeURIComponent(attempt), token, { method: 'DELETE', signal })
  },
  login(token: string, signal: AbortSignal) {
    return json<AdminSession>('/auth/admin/login', '', { method: 'POST', body: JSON.stringify({ token }), signal })
  },
  async logout(token: string, signal: AbortSignal) {
    await apiFetch('/auth/admin/session', token, { method: 'DELETE', signal })
  },
  saveBranding(token: string, branding: Branding, signal: AbortSignal) {
    return json<Branding>('/admin/branding', token, { method: 'PUT', body: JSON.stringify(branding), signal })
  },
  users(token: string, signal: AbortSignal) {
    return json<AccessUser[]>('/admin/users?include_deleted=true', token, { signal })
  },
  createUser(token: string, input: NewUser, signal: AbortSignal) {
    return json<UserProfile>('/admin/users', token, { method: 'POST', body: JSON.stringify(input), signal })
  },
  updateUser(token: string, user: string, input: Partial<NewUser>, signal: AbortSignal) {
    return json<UserProfile>(userPath(user), token, { method: 'PATCH', body: JSON.stringify(input), signal })
  },
  async deleteUser(token: string, user: string, signal: AbortSignal) {
    await apiFetch(userPath(user), token, { method: 'DELETE', signal })
  },
  userConversations(token: string, user: string, offset: number, signal: AbortSignal, includeDeleted = true) {
    return json<Conversation[]>(`${userPath(user)}/conversations?limit=${PAGE_SIZE}&offset=${offset}&include_deleted=${includeDeleted}`, token, { signal })
  },
  userHistory(token: string, user: string, conversation: string, offset: number, signal: AbortSignal, includeDeleted = true) {
    return json<Turn[]>(`${userPath(user)}${chatPath(conversation)}/turns?limit=${PAGE_SIZE}&offset=${offset}&include_deleted=${includeDeleted}`, token, { signal })
  },
  async purgeUserChat(token: string, user: string, conversation: string, turn: string | undefined, signal: AbortSignal) {
    const path = `${userPath(user)}${chatPath(conversation)}`
    await apiFetch(turn ? `${path}/turns/${encodeURIComponent(turn)}` : path, token, { method: 'DELETE', signal })
  },
  async activityPage(token: string, filter: ActivityFilter, number: number, signal: AbortSignal): Promise<ActivityPage> {
    const offset = (number - 1) * ACTIVITY_PAGE_SIZE
    const query = new URLSearchParams({ limit: String(ACTIVITY_PAGE_SIZE), offset: String(offset) })
    if (filter.role) query.set('role', filter.role)
    if (filter.action) query.set('action', filter.action)
    if (filter.userId) query.set('user_id', filter.userId)
    const result = await apiFetch(`/admin/activity?${query}`, token, { signal })
    const count = result.headers.get('X-Total-Count')
    const total = count === null ? NaN : Number(count)
    if (!Number.isSafeInteger(total) || total < 0) throw new Error('Invalid activity count')
    const events: ActivityEvent[] = await result.json()
    return { events, number, total }
  },
  analytics(token: string, days: number, signal: AbortSignal) {
    return json<Analytics>(`/admin/analytics?days=${days}`, token, { signal })
  },
  issueToken(token: string, user: string, signal: AbortSignal) {
    return json<IssuedToken>(userTokenPath(user), token, { method: 'POST', signal })
  },
  async revokeToken(token: string, user: string, signal: AbortSignal) {
    await apiFetch(userTokenPath(user), token, { method: 'DELETE', signal })
  },
  connectors(token: string, signal: AbortSignal) {
    return json<Connector[]>('/admin/connectors', token, { signal })
  },
  connectorPlatforms(token: string, signal: AbortSignal) {
    return json<ConnectorPlatform[]>('/admin/connector-platforms', token, { signal })
  },
  harness(token: string, signal: AbortSignal) {
    return json<HarnessStatus>('/admin/harness', token, { signal })
  },
  saveConnector(token: string, name: string, config: ConnectorInput, signal: AbortSignal) {
    return json<ConnectorSummary>(connectorPath(name), token, { method: 'PUT', body: JSON.stringify(config), signal })
  },
  async removeConnector(token: string, name: string, signal: AbortSignal) {
    await apiFetch(connectorPath(name), token, { method: 'DELETE', signal })
  },
  updateCoreConnector(token: string, name: string, config: CoreConnectorUpdate, signal: AbortSignal) {
    return json<Connector>(connectorPath(name), token, { method: 'PATCH', body: JSON.stringify(config), signal })
  },
  async resetCoreConnector(token: string, name: string, signal: AbortSignal) {
    await apiFetch(`${connectorPath(name)}/override`, token, { method: 'DELETE', signal })
  },
}

export const api = {
  login(email: string, password: string, signal: AbortSignal) {
    return json<LoginResult>('/auth/login', '', { method: 'POST', body: JSON.stringify({ email, password }), signal })
  },
  loginWithToken(token: string, signal: AbortSignal) {
    return json<Omit<LoginResult, 'user'>>('/auth/token/login', token, { method: 'POST', signal })
  },
  async logout(token: string, signal: AbortSignal) {
    await apiFetch('/auth/session', token, { method: 'DELETE', signal })
  },
  profile(token: string, signal: AbortSignal) {
    return json<UserProfile>('/me', token, { signal })
  },
  settings(signal: AbortSignal) {
    return json<Branding & { assistant_name: string }>('/settings', '', { signal })
  },
  async health(signal: AbortSignal) {
    await apiFetch('/health', '', { signal })
  },
  conversations(token: string, offset = 0, signal?: AbortSignal) {
    return json<Conversation[]>(`/conversations?limit=${PAGE_SIZE}&offset=${offset}`, token, { signal })
  },
  create(token: string, title: string, signal: AbortSignal) {
    return json<Conversation>('/conversations', token, {
      method: 'POST',
      body: JSON.stringify({ title }),
      signal,
    })
  },
  async deleteConversation(token: string, id: string, signal: AbortSignal) {
    await apiFetch(chatPath(id), token, { method: 'DELETE', signal })
  },
  updateConversation(token: string, id: string, change: { title?: string; pinned?: boolean }, signal: AbortSignal) {
    return json<Conversation>(chatPath(id), token, { method: 'PATCH', body: JSON.stringify(change), signal })
  },
  updateTurnPin(token: string, id: string, turn: string, pinned: boolean, signal: AbortSignal) {
    return json<Turn>(`${chatPath(id)}/turns/${encodeURIComponent(turn)}`, token, {
      method: 'PATCH', body: JSON.stringify({ pinned }), signal,
    })
  },
  async deleteTurn(token: string, id: string, turn: string, signal: AbortSignal) {
    await apiFetch(`${chatPath(id)}/turns/${encodeURIComponent(turn)}`, token, { method: 'DELETE', signal })
  },
  history(token: string, id: string, offset: number, signal: AbortSignal, pinnedOnly = false) {
    return json<Turn[]>(`${chatPath(id)}/turns?limit=${PAGE_SIZE}&offset=${offset}&pinned_only=${pinnedOnly}`, token, { signal })
  },
  ask(token: string, id: string, question: string, requestId: string, signal: AbortSignal) {
    return json<AcceptedTurn>(`${chatPath(id)}/turns`, token, {
      method: 'POST',
      body: JSON.stringify({ question, request_id: requestId, preferred_language: getLocale() }),
      signal,
    })
  },
}

export async function streamTurn(
  token: string,
  path: string,
  signal: AbortSignal,
  onEvent: (event: ChatEvent) => void,
) {
  const response = await apiFetch(path, token, {
    signal,
    headers: { Accept: 'text/event-stream' },
  })
  if (!response.body || !response.headers.get('content-type')?.includes('text/event-stream')) {
    throw new Error('Unexpected stream response')
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) throw new Error('Stream closed before terminal event')
      buffer += value

      let separator = /\r?\n\r?\n/.exec(buffer)
      while (separator) {
        const frame = buffer.slice(0, separator.index)
        buffer = buffer.slice(separator.index + separator[0].length)
        const lines = frame.split(/\r?\n/)
        const name = lines.find((line) => line.startsWith('event:'))?.slice(6).trim()
        if (name === 'done' || name === 'failed') {
          const payload = lines.filter((line) => line.startsWith('data:'))
            .map((line) => line.slice(5).replace(/^ /, '')).join('\n')
          onEvent({ name, data: JSON.parse(payload) } as ChatEvent)
          return
        }
        separator = /\r?\n\r?\n/.exec(buffer)
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}
