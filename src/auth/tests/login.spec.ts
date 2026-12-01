import type { CredentialStore, StoredSession } from '../../credentials/credential-store';
import { LoginNotConfiguredError } from '../../errors';
import type { Platform } from '../../platform';
import { login } from '../login';

const authorize = jest.fn();
const exchangeCodeForToken = jest.fn();
const dispose = jest.fn();

jest.mock('@nulvless/nulvless-js', () => ({
  Storage: { Memory: 'memory' },
  createClient: () => ({ auth: { dispose, oauth: { authorize, exchangeCodeForToken } } }),
}));

const platform: Platform = {
  issuer: 'https://io.example.com',
  publishableKey: 'pk-test',
  apiUrl: 'https://api.example.com',
  apiAudience: 'https://api.example.com',
  clientId: 'cli-client',
  docsUrl: 'https://www.example.com',
  examplesUrl: 'https://examples.example.com',
  consoleUrl: 'https://cloud.example.com',
};

function memoryStore(): CredentialStore & { current: StoredSession | null } {
  return {
    location: 'memory',
    current: null,
    async read() {
      return this.current;
    },
    async write(session) {
      this.current = session;
    },
    async clear() {
      this.current = null;
    },
  };
}

const catalog = jest.fn(async (_url: URL, _init?: RequestInit) =>
  Response.json([
    { value: 'functions:write', description: 'Create, update and delete functions' },
    { value: 'projects:delete', description: 'Delete projects' },
  ]),
) as unknown as jest.Mock & typeof fetch;

let browserLanding: Promise<Response>;

async function browserApproves(url: string) {
  const request = new URL(url);
  const redirect = new URL(request.searchParams.get('redirect_uri') ?? '');
  redirect.searchParams.set('code', 'code-123');
  redirect.searchParams.set('state', request.searchParams.get('state') ?? '');
  browserLanding = fetch(redirect, { redirect: 'manual' });
}

describe('login', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    authorize.mockImplementation(async (params: Record<string, string>) => {
      const url = new URL('https://io.example.com/oauth/authorize');
      for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
      return { data: { url: url.toString() }, error: null };
    });
    exchangeCodeForToken.mockResolvedValue({
      data: { access_token: 'access-1', refresh_token: 'refresh-1', expires_in: 900, token_type: 'Bearer', scope: 'openid' },
      error: null,
    });
  });

  it('runs PKCE through the browser and stores the session', async () => {
    const store = memoryStore();
    const shown: string[] = [];

    const waitForApproval = jest.fn((approval: Promise<string>) => approval) as unknown as <T>(approval: Promise<T>) => Promise<T>;

    await login({ platform, store, showUrl: (url) => shown.push(url), openBrowser: browserApproves, waitForApproval, fetchImpl: catalog });

    expect(waitForApproval).toHaveBeenCalledTimes(1);

    const params = authorize.mock.calls[0]?.[0] as Record<string, string>;
    expect(params).toMatchObject({
      client_id: 'cli-client',
      redirect_uri: expect.stringMatching(/^http:\/\/127\.0\.0\.1:\d+\/callback$/),
      code_challenge_method: 'S256',
      resource: 'https://api.example.com',
    });
    expect(String(params.scope).split(' ')).toEqual(['openid', 'email', 'profile', 'functions:write', 'projects:delete']);
    expect(String(catalog.mock.calls[0]?.[0])).toBe('https://api.example.com/platform/permissions');
    expect(exchangeCodeForToken).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'code-123', client_id: 'cli-client', redirect_uri: params.redirect_uri }),
    );
    expect(exchangeCodeForToken.mock.calls[0]?.[0].code_verifier).toEqual(expect.any(String));
    expect(store.current).toMatchObject({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      audience: 'https://api.example.com',
    });
    expect(shown).toHaveLength(1);
    expect(new URL(shown[0]!).searchParams.has('prompt')).toBe(false);
    expect(dispose).toHaveBeenCalled();
  });

  it('sends the browser to the hosted success page once the session is stored', async () => {
    await login({ platform, store: memoryStore(), showUrl: () => undefined, openBrowser: browserApproves, fetchImpl: catalog });

    const landing = await browserLanding;
    expect(landing.status).toBe(302);
    expect(landing.headers.get('location')).toBe('https://cloud.example.com/cli/authorized');
  });

  it('keeps going when the browser cannot be opened', async () => {
    const store = memoryStore();
    let shown = '';
    const pending = login({
      platform,
      store,
      showUrl: (url) => (shown = url),
      openBrowser: async () => {
        throw new Error('no display');
      },
      fetchImpl: catalog,
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    await browserApproves(shown);

    await pending;
    expect(store.current?.accessToken).toBe('access-1');
  });

  it('explains a failed exchange', async () => {
    exchangeCodeForToken.mockResolvedValueOnce({ data: null, error: { message: 'invalid_grant' } });

    await expect(
      login({ platform, store: memoryStore(), showUrl: () => undefined, openBrowser: browserApproves, fetchImpl: catalog }),
    ).rejects.toThrow('Could not finish the sign-in: invalid_grant');

    const landing = await browserLanding;
    expect(landing.status).toBe(400);
    expect(await landing.text()).toContain('Could not finish the sign-in: invalid_grant');
  });

  it('stops before opening the browser when the API does not list its permissions', async () => {
    const openBrowser = jest.fn();
    const unavailable = jest.fn(async () => new Response('', { status: 503 })) as unknown as typeof fetch;

    await expect(
      login({ platform, store: memoryStore(), showUrl: jest.fn(), openBrowser, fetchImpl: unavailable }),
    ).rejects.toThrow('The Nulvless API did not list its permissions (status 503).');
    expect(authorize).not.toHaveBeenCalled();
    expect(openBrowser).not.toHaveBeenCalled();
  });

  it('explains when the API cannot be reached', async () => {
    const offline = jest.fn(async () => {
      throw new TypeError('fetch failed');
    }) as unknown as typeof fetch;

    await expect(
      login({ platform, store: memoryStore(), showUrl: jest.fn(), openBrowser: jest.fn(), fetchImpl: offline }),
    ).rejects.toThrow('Could not reach the Nulvless API at api.example.com to start the sign-in.');
  });

  it('needs an OAuth client', async () => {
    await expect(
      login({ platform: { ...platform, clientId: '' }, store: memoryStore(), showUrl: jest.fn(), openBrowser: jest.fn() }),
    ).rejects.toBeInstanceOf(LoginNotConfiguredError);
  });
});
