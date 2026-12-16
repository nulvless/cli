import type { Session } from '@nulvless/nulvless-js';
import type { Api } from './http';
import { MAX_PAGE_SIZE, type Page, type PageRequest } from '../pagination';

export interface Organization {
  slug: string;
  name: string;
}

export interface Environment {
  slug: string;
  name: string;
  status: string;
  url: string;
  version: string | null;
}

export interface Project {
  slug: string;
  name: string;
  status?: string;
  environments: Environment[];
}

export interface EdgeFunction {
  id?: string;
  slug: string;
  name: string;
  status: string;
  version: string;
  short_version: string;
}

export interface PipelineStep {
  name: string;
  status: string;
  started_at: string | null;
  ended_at: string | null;
  detail?: Record<string, unknown> | null;
}

export interface Deployment {
  id: string;
  context?: 'functions' | 'environments';
  scope?: string;
  metadata?: Record<string, unknown> | null;
  pipeline?: PipelineStep[];
  version: string;
  short_version: string;
  promote_available?: boolean;
  trigger: string;
  status: string;
  created_by: string | null;
  created_at: string;
}

export interface EnvironmentChange {
  field: string;
  before: unknown;
  after: unknown;
}

export interface ApiKey {
  id: string;
  name: string;
  type: 'public' | 'private';
  alias?: string;
  key?: string | null;
  created_at: string;
}

export interface SigningKey {
  id: string;
  algorithm: string;
  status: string;
  promoted_at: string | null;
  retired_at?: string | null;
}

export interface OAuthSettings {
  enabled: boolean;
  allow_dynamic_clients: boolean;
  authorization_path: string;
  issuer: string;
  authorization_base_url?: string;
  site_url?: string;
}

export interface OAuthClient {
  client_id: string;
  client_name?: string | null;
  client_type: 'public' | 'confidential';
  token_endpoint_auth_method?: string;
  redirect_uris: string[];
  grant_types?: string[];
  client_uri?: string | null;
  logo_uri?: string | null;
  default_max_age?: number | null;
  client_secret?: string | null;
  created_at?: string | null;
}

export interface ServiceHealth {
  service: string;
  status: 'up' | 'down';
  latency_ms?: number;
  error?: { reason: string; message: string } | null;
}

export interface ProjectHealth {
  status: 'ok' | 'degraded' | 'down';
  checked_at: string;
  services: ServiceHealth[];
}

export type OverviewIssueCode =
  | 'project_failed'
  | 'project_pause_stalled'
  | 'project_delete_stalled'
  | 'environment_failed'
  | 'deployment_failed'
  | 'function_errors'
  | 'email_provider_missing'
  | 'sms_provider_missing'
  | 'social_provider_unconfigured'
  | 'signing_key_missing'
  | 'site_url_localhost'
  | 'payment_gateway_unconfigured'
  | 'payment_webhook_missing'
  | 'custom_domain_failed'
  | 'custom_domain_suspended';

export interface OverviewIssue {
  code: OverviewIssueCode;
  severity: 'warning' | 'problem';
  environment?: string;
  service?: string;
  deployment_id?: string;
  function_slug?: string | null;
  provider?: string;
  value?: number;
  hostname?: string;
}

export interface OverviewEnvironment {
  name: string;
  slug: string;
  production: boolean;
  status: string;
  url: string | null;
  failed_services: string[];
  custom_domain?: { hostname: string; status: string } | null;
}

export type OverviewStepCode = 'api_key' | 'sign_in' | 'email_provider' | 'first_function' | 'payment_gateway';

export interface ProjectOverview {
  environment: string;
  environments: OverviewEnvironment[];
  issues: OverviewIssue[];
  steps: { code: OverviewStepCode; done: boolean }[];
  pulse: {
    users: { sign_ups: number; active_users: number; total_users: number } | null;
    functions: { invocations: number; errors: number; error_rate: number } | null;
    messages: { sent: number; failed: number; trend: number[] } | null;
    events: { total: number; errors: number; trend: number[] } | null;
  };
}

export interface Domain {
  hostname: string;
  status: string;
  verification?: string;
  certificate?: string;
  dns?: { type: string; name: string; value: string };
}

export interface Member {
  id: string;
  name?: string;
  email?: string;
  username?: string;
  membership: { id: string; key: string; status: string };
}

export interface MemberRole {
  id: string;
  name: string;
  key?: string;
}

export interface ProjectUser {
  id: string;
  email?: string;
  phone?: { code?: string; number?: string } | string;
  username?: string;
  profile?: { name?: string };
  is_confirmed?: boolean;
  is_banned?: boolean;
  last_sign_in_at?: string | null;
}

export interface UserFactor {
  id: string;
  type: string;
  created_at?: string;
}

export interface Secret {
  key: string;
  version: number;
  updated_at: string | null;
}

export interface TemplateTranslation {
  language: string;
  subject?: string | null;
  content?: string;
  created_at?: string;
}

export interface StoredTemplate {
  slug: string;
  channel: 'email' | 'sms';
  name?: string | null;
  description?: string | null;
  common: boolean;
  customized: boolean;
  translations: TemplateTranslation[];
}

export interface TemplateKey {
  slug: string;
  channel: string;
}

export interface TranslationBody {
  subject?: string;
  content: string;
}

export interface TemplateDetails {
  name?: string;
  description?: string;
}

export interface NewTemplate extends TemplateKey, TemplateDetails, TranslationBody {
  language: string;
}

export interface StorageOverview {
  status: 'active' | 'suspended';
  usage: { buckets: number; files: number; used_bytes: number };
  limits: {
    max_file_size: number;
    storage_bytes: number | null;
    single_upload_max_size: number;
    signed_url_max_ttl: number;
  };
}

export interface StorageBucket {
  id: string;
  versioning: 'disabled' | 'enabled' | 'suspended';
  max_file_size: number | null;
  usage: { bytes: number; files: number };
  created_at: string;
}

export interface StorageFile {
  bucket: string;
  path: string;
  size: number;
  content_type: string;
  updated_at: string;
}

export interface StorageFilePage {
  folders: { prefix: string; name: string }[];
  files: StorageFile[];
  next: string | null;
}

export interface StorageSignedUrl {
  path: string;
  token: string;
  url: string | null;
  expires_at: string;
}

export interface Webhook {
  id: string;
  name: string;
  url: string;
  events: string[];
  buckets: string[];
  enabled: boolean;
  disabled_reason: 'failures' | 'gone' | null;
  consecutive_failures: number;
  created_at: string;
}

export interface WebhookWithSecret extends Webhook {
  secret: string;
}

export interface WebhookChanges {
  name?: string;
  url?: string;
  events?: string[];
  buckets?: string[];
  enabled?: boolean;
}

export interface WebhookDelivery {
  id: string;
  event_id: string;
  event_type: string;
  status: 'pending' | 'succeeded' | 'failed';
  attempts: number;
  next_attempt_at: string | null;
  last_status_code: number | null;
  created_at: string;
}

type CommonTemplates = Record<string, { key: string }[]>;

export interface Scope {
  organization: string;
  project: string;
}

async function allPages<T>(api: Api, path: string, organization: string, filters: Record<string, string> = {}) {
  const items: T[] = [];

  for (let page = 1; ; page++) {
    const result = await api.get<Page<T>>(path, { organization, query: { ...filters, page, page_size: MAX_PAGE_SIZE } });
    items.push(...result.items);
    const lastPage = result.total === undefined ? result.items.length < MAX_PAGE_SIZE : items.length >= result.total;
    if (lastPage || !result.items.length) return items;
  }
}

async function pageOf<T>(
  api: Api,
  path: string,
  organization: string,
  filters: Record<string, string>,
  request: PageRequest,
): Promise<Page<T>> {
  const sorted = { ...filters, sort: request.sort };
  if (request.all) {
    const items = await allPages<T>(api, path, organization, sorted);
    return { items, total: items.length };
  }
  return api.get<Page<T>>(path, { organization, query: { ...sorted, page: request.page, page_size: request.limit } });
}

const usersPath = (scope: Scope) => `/projects/${encodeURIComponent(scope.project)}/users`;

const environmentPath = (scope: Scope, environment: string) =>
  `/projects/${encodeURIComponent(scope.project)}/${encodeURIComponent(environment)}`;

const templatesPath = (scope: Scope, environment: string) =>
  `/projects/${encodeURIComponent(scope.project)}/${encodeURIComponent(environment)}/templates`;

const templatePath = (scope: Scope, environment: string, template: TemplateKey) =>
  `${templatesPath(scope, environment)}/${template.channel}/${encodeURIComponent(template.slug)}`;

const storagePath = (scope: Scope, environment: string) => `${environmentPath(scope, environment)}/storage`;

const bucketPath = (scope: Scope, environment: string, bucket: string) =>
  `${storagePath(scope, environment)}/buckets/${encodeURIComponent(bucket)}`;

const webhooksPath = (scope: Scope, environment: string) => `${environmentPath(scope, environment)}/webhooks`;

const webhookPath = (scope: Scope, environment: string, id: string) =>
  `${webhooksPath(scope, environment)}/${encodeURIComponent(id)}`;

const functionPath = (scope: Scope, fn: string) =>
  `/projects/${encodeURIComponent(scope.project)}/functions/${encodeURIComponent(fn)}`;

export const resources = {
  organizations: (api: Api) => api.get<Organization[]>('/organizations'),

  projects: (api: Api, organization: string) => api.get<Project[]>('/projects', { organization }),

  project: (api: Api, scope: Scope) =>
    api.get<Project>(`/projects/${encodeURIComponent(scope.project)}`, { organization: scope.organization }),

  createEnvironment: (api: Api, scope: Scope, environment: { name: string; slug: string }) =>
    api.post<Environment>(`/projects/${encodeURIComponent(scope.project)}/environments`, {
      organization: scope.organization,
      body: environment,
    }),

  deleteEnvironment: (api: Api, scope: Scope, environment: string) =>
    api.delete<void>(`/projects/${encodeURIComponent(scope.project)}/environments/${encodeURIComponent(environment)}`, {
      organization: scope.organization,
    }),

  functions: (api: Api, scope: Scope, filters: Record<string, string> = {}) =>
    allPages<EdgeFunction>(api, `/projects/${encodeURIComponent(scope.project)}/functions`, scope.organization, filters),

  commonTemplates: (api: Api, scope: Scope) =>
    api.get<CommonTemplates>('/projects/templates/commons', { organization: scope.organization }),

  storedTemplates: (api: Api, scope: Scope, environment: string, filters: Record<string, string> = {}) =>
    allPages<StoredTemplate>(api, templatesPath(scope, environment), scope.organization, filters),

  platformTemplates: (api: Api, scope: Scope, environment: string, filters: Record<string, string>) =>
    api.get<Page<StoredTemplate>>(templatesPath(scope, environment), {
      organization: scope.organization,
      query: { source: 'platform', ...filters },
    }),

  template: (api: Api, scope: Scope, environment: string, template: TemplateKey) =>
    api.get<StoredTemplate>(templatePath(scope, environment, template), { organization: scope.organization }),

  createTemplate: (api: Api, scope: Scope, environment: string, body: NewTemplate) =>
    api.post<StoredTemplate>(templatesPath(scope, environment), { organization: scope.organization, body }),

  updateTemplateDetails: (api: Api, scope: Scope, environment: string, template: TemplateKey, body: TemplateDetails) =>
    api.patch<StoredTemplate>(templatePath(scope, environment, template), { organization: scope.organization, body }),

  putTemplateTranslation: (
    api: Api,
    scope: Scope,
    environment: string,
    template: TemplateKey,
    language: string,
    body: TranslationBody,
  ) =>
    api.put<StoredTemplate>(`${templatePath(scope, environment, template)}/${language}`, {
      organization: scope.organization,
      body,
    }),

  deleteTemplate: (api: Api, scope: Scope, environment: string, template: TemplateKey) =>
    api.delete<StoredTemplate>(templatePath(scope, environment, template), { organization: scope.organization }),

  deleteTemplateTranslation: (api: Api, scope: Scope, environment: string, template: TemplateKey, language: string) =>
    api.delete<StoredTemplate>(`${templatePath(scope, environment, template)}/${language}`, {
      organization: scope.organization,
    }),

  functionSource: (api: Api, scope: Scope, fn: string) =>
    api.get<{ files: { path: string; content: string }[] }>(`${functionPath(scope, fn)}/source`, {
      organization: scope.organization,
    }),

  revealSecret: (api: Api, scope: Scope, fn: string, key: string) =>
    api.get<{ value: string }>(`${functionPath(scope, fn)}/secrets/${encodeURIComponent(key)}/reveal`, {
      organization: scope.organization,
    }),

  projectDeployments: (api: Api, scope: Scope, filters: Record<string, string>, request: PageRequest) =>
    pageOf<Deployment>(api, `/projects/${encodeURIComponent(scope.project)}/deployments`, scope.organization, filters, request),

  deployment: (api: Api, scope: Scope, id: string) =>
    api.get<Deployment>(`/projects/${encodeURIComponent(scope.project)}/deployments/${encodeURIComponent(id)}`, {
      organization: scope.organization,
    }),

  environmentsDiff: (api: Api, scope: Scope, origin: string, destination: string) =>
    api.get<Record<string, EnvironmentChange[]>>(
      `/projects/${encodeURIComponent(scope.project)}/diff/${encodeURIComponent(origin)}/into/${encodeURIComponent(destination)}`,
      { organization: scope.organization },
    ),

  mergeEnvironments: (api: Api, scope: Scope, origin: string, destination: string) =>
    api.post<Deployment>(
      `/projects/${encodeURIComponent(scope.project)}/merge/${encodeURIComponent(origin)}/into/${encodeURIComponent(destination)}`,
      { organization: scope.organization },
    ),

  apiKeys: (api: Api, scope: Scope, environment: string) =>
    api.get<ApiKey[]>(`${environmentPath(scope, environment)}/api-keys`, { organization: scope.organization }),

  createApiKey: (api: Api, scope: Scope, environment: string, body: { name: string; type?: string }) =>
    api.post<ApiKey>(`${environmentPath(scope, environment)}/api-keys`, { organization: scope.organization, body }),

  revokeApiKey: (api: Api, scope: Scope, environment: string, id: string) =>
    api.delete(`${environmentPath(scope, environment)}/api-keys/${encodeURIComponent(id)}`, {
      organization: scope.organization,
    }),

  signingKeys: (api: Api, scope: Scope, environment: string) =>
    api.get<SigningKey[]>(`${environmentPath(scope, environment)}/auth/signing-keys`, { organization: scope.organization }),

  createSigningKey: (api: Api, scope: Scope, environment: string, body: { algorithm?: string }) =>
    api.post<SigningKey>(`${environmentPath(scope, environment)}/auth/signing-keys`, { organization: scope.organization, body }),

  signingKeyAction: (
    api: Api,
    scope: Scope,
    environment: string,
    kid: string,
    action: 'promote' | 'restore' | 'revoke' | 'delete',
  ) => {
    const path = `${environmentPath(scope, environment)}/auth/signing-keys/${encodeURIComponent(kid)}`;
    const request = { organization: scope.organization };
    if (action === 'promote' || action === 'restore') return api.patch(`${path}/${action}`, request);
    return api.delete(action === 'delete' ? `${path}/permanent` : path, request);
  },

  oauthSettings: (api: Api, scope: Scope, environment: string) =>
    api.get<OAuthSettings>(`${environmentPath(scope, environment)}/oauth/settings`, { organization: scope.organization }),

  updateOAuthSettings: (api: Api, scope: Scope, environment: string, body: Record<string, unknown>) =>
    api.patch<OAuthSettings>(`${environmentPath(scope, environment)}/oauth/settings`, { organization: scope.organization, body }),

  oauthClients: (api: Api, scope: Scope, environment: string) =>
    api.get<OAuthClient[]>(`${environmentPath(scope, environment)}/oauth/clients`, { organization: scope.organization }),

  oauthClient: (api: Api, scope: Scope, environment: string, clientId: string) =>
    api.get<OAuthClient>(`${environmentPath(scope, environment)}/oauth/clients/${encodeURIComponent(clientId)}`, {
      organization: scope.organization,
    }),

  createOAuthClient: (api: Api, scope: Scope, environment: string, body: Record<string, unknown>) =>
    api.post<OAuthClient>(`${environmentPath(scope, environment)}/oauth/clients`, { organization: scope.organization, body }),

  updateOAuthClient: (api: Api, scope: Scope, environment: string, clientId: string, body: Record<string, unknown>) =>
    api.put<OAuthClient>(`${environmentPath(scope, environment)}/oauth/clients/${encodeURIComponent(clientId)}`, {
      organization: scope.organization,
      body,
    }),

  deleteOAuthClient: (api: Api, scope: Scope, environment: string, clientId: string) =>
    api.delete(`${environmentPath(scope, environment)}/oauth/clients/${encodeURIComponent(clientId)}`, {
      organization: scope.organization,
    }),

  rotateOAuthClientSecret: (api: Api, scope: Scope, environment: string, clientId: string) =>
    api.post<OAuthClient>(
      `${environmentPath(scope, environment)}/oauth/clients/${encodeURIComponent(clientId)}/regenerate-secret`,
      { organization: scope.organization },
    ),

  createProject: (api: Api, organization: string, body: { name: string; services: string[] }) =>
    api.post<Project>('/projects', { organization, body }),

  projectAction: (api: Api, organization: string, project: string, action: 'pause' | 'restore') =>
    api.patch<Project>(`/projects/${encodeURIComponent(project)}/${action}`, { organization }),

  deleteProject: (api: Api, organization: string, project: string) =>
    api.delete(`/projects/${encodeURIComponent(project)}`, { organization }),

  projectHealth: (api: Api, scope: Scope) =>
    api.get<ProjectHealth>(`/projects/${encodeURIComponent(scope.project)}/health`, { organization: scope.organization }),

  projectOverview: (api: Api, scope: Scope, environment: string) =>
    api.get<ProjectOverview>(`/projects/${encodeURIComponent(scope.project)}/overview`, {
      organization: scope.organization,
      query: { environment },
    }),

  domains: (api: Api, scope: Scope) =>
    api.get<Domain[]>(`/projects/${encodeURIComponent(scope.project)}/domains`, { organization: scope.organization }),

  addDomain: (api: Api, scope: Scope, hostname: string) =>
    api.post<Domain>(`/projects/${encodeURIComponent(scope.project)}/domains`, {
      organization: scope.organization,
      body: { hostname },
    }),

  removeDomain: (api: Api, scope: Scope, hostname: string) =>
    api.delete(`/projects/${encodeURIComponent(scope.project)}/domains/${encodeURIComponent(hostname)}`, {
      organization: scope.organization,
    }),

  members: (api: Api, organization: string) =>
    api.get<Record<string, Member[]>>(`/organizations/${encodeURIComponent(organization)}/members`, { organization }),

  memberRoles: (api: Api, organization: string) => api.get<MemberRole[]>('/organizations/members/roles', { organization }),

  inviteMembers: (
    api: Api,
    organization: string,
    body: { invites: { email: string; role_id: string }[]; redirect_uri: string },
  ) => api.post<Member[]>(`/organizations/${encodeURIComponent(organization)}/members/invites`, { organization, body }),

  removeMember: (api: Api, organization: string, membershipId: string) =>
    api.delete(`/organizations/${encodeURIComponent(organization)}/members/${encodeURIComponent(membershipId)}`, {
      organization,
    }),

  users: (api: Api, scope: Scope, environment: string, filters: Record<string, string>, request: PageRequest) =>
    pageOf<ProjectUser>(api, usersPath(scope), scope.organization, { environment, ...filters }, request),

  user: (api: Api, scope: Scope, environment: string, id: string) =>
    api.get<ProjectUser>(`${usersPath(scope)}/${encodeURIComponent(id)}`, {
      organization: scope.organization,
      query: { environment },
    }),

  createUser: (api: Api, scope: Scope, environment: string, body: Record<string, unknown>) =>
    api.post<ProjectUser>(usersPath(scope), { organization: scope.organization, query: { environment }, body }),

  userAction: (
    api: Api,
    scope: Scope,
    environment: string,
    id: string,
    action: 'ban' | 'unban' | 'delete' | 'sign-out',
  ) => {
    const path = `${usersPath(scope)}/${encodeURIComponent(id)}`;
    const request = { organization: scope.organization, query: { environment } };
    if (action === 'ban' || action === 'unban') return api.patch(`${path}/${action}`, request);
    return api.delete(action === 'sign-out' ? `${path}/sessions` : path, request);
  },

  endUserSession: (api: Api, scope: Scope, environment: string, id: string, sessionId: string) =>
    api.delete(`${usersPath(scope)}/${encodeURIComponent(id)}/sessions/${encodeURIComponent(sessionId)}`, {
      organization: scope.organization,
      query: { environment },
    }),

  userSessions: (api: Api, scope: Scope, environment: string, id: string) =>
    api.get<Session[]>(`${usersPath(scope)}/${encodeURIComponent(id)}/sessions`, {
      organization: scope.organization,
      query: { environment },
    }),

  userFactors: (api: Api, scope: Scope, environment: string, id: string) =>
    api.get<UserFactor[]>(`${usersPath(scope)}/${encodeURIComponent(id)}/factors`, {
      organization: scope.organization,
      query: { environment },
    }),

  removeUserFactor: (api: Api, scope: Scope, environment: string, id: string, factorId: string) =>
    api.delete(`${usersPath(scope)}/${encodeURIComponent(id)}/factors/${encodeURIComponent(factorId)}`, {
      organization: scope.organization,
      query: { environment },
    }),

  function: (api: Api, scope: Scope, fn: string) =>
    api.get<EdgeFunction>(functionPath(scope, fn), { organization: scope.organization }),

  promoteDeployment: (api: Api, scope: Scope, fn: string, deploymentId: string) =>
    api.post<EdgeFunction>(`${functionPath(scope, fn)}/deployments/${encodeURIComponent(deploymentId)}/promote`, {
      organization: scope.organization,
    }),

  deployments: (api: Api, scope: Scope, fn: string, filters: Record<string, string>, request: PageRequest) =>
    pageOf<Deployment>(api, `${functionPath(scope, fn)}/deployments`, scope.organization, filters, request),

  createFunction: (api: Api, scope: Scope, form: FormData) =>
    api.post<EdgeFunction>(`/projects/${encodeURIComponent(scope.project)}/functions`, {
      organization: scope.organization,
      form,
    }),
  updateFunction: (api: Api, scope: Scope, fn: string, form: FormData) =>
    api.put<EdgeFunction>(functionPath(scope, fn), { organization: scope.organization, form }),
  deleteFunction: (api: Api, scope: Scope, fn: string) =>
    api.delete<EdgeFunction>(functionPath(scope, fn), { organization: scope.organization }),

  secrets: (api: Api, scope: Scope, fn: string) => allPages<Secret>(api, `${functionPath(scope, fn)}/secrets`, scope.organization),

  setSecret: (api: Api, scope: Scope, fn: string, key: string, value: string) =>
    api.post<Secret>(`${functionPath(scope, fn)}/secrets`, { organization: scope.organization, body: { key, value } }),

  unsetSecret: (api: Api, scope: Scope, fn: string, key: string) =>
    api.delete<{ removed: boolean }>(`${functionPath(scope, fn)}/secrets/${encodeURIComponent(key)}`, {
      organization: scope.organization,
    }),

  storage: (api: Api, scope: Scope, environment: string) =>
    api.get<StorageOverview>(storagePath(scope, environment), { organization: scope.organization }),

  buckets: (api: Api, scope: Scope, environment: string) =>
    api.get<StorageBucket[]>(`${storagePath(scope, environment)}/buckets`, { organization: scope.organization }),

  createBucket: (api: Api, scope: Scope, environment: string, body: { id: string; versioning?: string }) =>
    api.post<StorageBucket>(`${storagePath(scope, environment)}/buckets`, { organization: scope.organization, body }),

  deleteBucket: (api: Api, scope: Scope, environment: string, bucket: string) =>
    api.delete(bucketPath(scope, environment, bucket), { organization: scope.organization }),

  emptyBucket: (api: Api, scope: Scope, environment: string, bucket: string) =>
    api.post<{ deleted_files: number }>(`${bucketPath(scope, environment, bucket)}/empty`, {
      organization: scope.organization,
    }),

  files: (api: Api, scope: Scope, environment: string, bucket: string, query: Record<string, string>) =>
    api.get<StorageFilePage>(`${bucketPath(scope, environment, bucket)}/files`, { organization: scope.organization, query }),

  deleteFile: (api: Api, scope: Scope, environment: string, bucket: string, path: string) =>
    api.delete(`${bucketPath(scope, environment, bucket)}/file`, { organization: scope.organization, query: { path } }),

  signDownload: (api: Api, scope: Scope, environment: string, bucket: string, body: { path: string; expires_in: number }) =>
    api.post<StorageSignedUrl>(`${bucketPath(scope, environment, bucket)}/signed-urls`, {
      organization: scope.organization,
      body,
    }),

  signUpload: (api: Api, scope: Scope, environment: string, bucket: string, body: { path: string; overwrite: boolean }) =>
    api.post<StorageSignedUrl>(`${bucketPath(scope, environment, bucket)}/signed-upload-urls`, {
      organization: scope.organization,
      body,
    }),

  webhooks: (api: Api, scope: Scope, environment: string) =>
    api.get<Webhook[]>(webhooksPath(scope, environment), { organization: scope.organization }),

  webhookEvents: (api: Api, scope: Scope, environment: string) =>
    api.get<{ events: string[] }>(`${webhooksPath(scope, environment)}/events`, { organization: scope.organization }),

  webhook: (api: Api, scope: Scope, environment: string, id: string) =>
    api.get<Webhook>(webhookPath(scope, environment, id), { organization: scope.organization }),

  createWebhook: (
    api: Api,
    scope: Scope,
    environment: string,
    body: { name: string; url: string; events: string[]; buckets?: string[] },
  ) => api.post<WebhookWithSecret>(webhooksPath(scope, environment), { organization: scope.organization, body }),

  updateWebhook: (api: Api, scope: Scope, environment: string, id: string, body: WebhookChanges) =>
    api.patch<Webhook>(webhookPath(scope, environment, id), { organization: scope.organization, body }),

  deleteWebhook: (api: Api, scope: Scope, environment: string, id: string) =>
    api.delete(webhookPath(scope, environment, id), { organization: scope.organization }),

  rotateWebhookSecret: (api: Api, scope: Scope, environment: string, id: string) =>
    api.post<WebhookWithSecret>(`${webhookPath(scope, environment, id)}/secret`, { organization: scope.organization }),

  testWebhook: (api: Api, scope: Scope, environment: string, id: string) =>
    api.post<WebhookDelivery>(`${webhookPath(scope, environment, id)}/test`, { organization: scope.organization }),

  webhookDeliveries: (api: Api, scope: Scope, environment: string, id: string) =>
    api.get<WebhookDelivery[]>(`${webhookPath(scope, environment, id)}/deliveries`, { organization: scope.organization }),

  resendWebhookDelivery: (api: Api, scope: Scope, environment: string, deliveryId: string) =>
    api.post<WebhookDelivery>(`${webhooksPath(scope, environment)}/deliveries/${encodeURIComponent(deliveryId)}/resend`, {
      organization: scope.organization,
    }),
};
