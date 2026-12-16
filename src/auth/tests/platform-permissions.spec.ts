import type { Platform } from '../../platform';
import { ForbiddenError, OutdatedSignInError } from '../../errors';
import { forbiddenExplainer, permissionsMissingFrom } from '../platform-permissions';

const platform = { apiUrl: 'https://api.example.com' } as Platform;

const tokenWith = (scope: string) =>
  ['header', Buffer.from(JSON.stringify({ scope })).toString('base64url'), 'signature'].join('.');

const catalog = jest.fn(async (_url: URL, _init?: RequestInit) =>
  Response.json([
    { value: 'functions:write', description: 'Create, update and delete functions' },
    { value: 'environments:merge', description: 'Merge one environment into another' },
    { value: 'communications:read', description: 'Read communication providers, rate limits and templates' },
  ]),
) as unknown as typeof fetch;

describe('permissionsMissingFrom', () => {
  it('lists the permissions of the catalog the sign-in does not carry', async () => {
    const missing = await permissionsMissingFrom(tokenWith('openid email functions:write'), platform, catalog);

    expect(missing).toEqual(['environments:merge', 'communications:read']);
  });

  it('finds nothing missing for a sign-in made with the current catalog', async () => {
    const token = tokenWith('openid functions:write environments:merge communications:read');

    await expect(permissionsMissingFrom(token, platform, catalog)).resolves.toEqual([]);
  });
});

describe('forbiddenExplainer', () => {
  const refused = new ForbiddenError('Only owners can do this.');

  it('asks to sign in again when the sign-in lacks permissions added since', async () => {
    const explain = forbiddenExplainer(async () => tokenWith('openid functions:write'), platform, catalog);

    const explained = await explain(refused);

    expect(explained).toBeInstanceOf(OutdatedSignInError);
    expect(explained).toMatchObject({
      message: 'Your sign-in was made before Nulvless added environments:merge, communications:read.',
      hint: 'Run `nulvless login` to sign in again with every permission your role holds.',
    });
  });

  it('keeps the refusal when the sign-in already holds every permission', async () => {
    const explain = forbiddenExplainer(
      async () => tokenWith('openid functions:write environments:merge communications:read'),
      platform,
      catalog,
    );

    await expect(explain(refused)).resolves.toBe(refused);
  });

  it('keeps the refusal when the catalog cannot be read', async () => {
    const unreachable = jest.fn(async () => {
      throw new TypeError('fetch failed');
    }) as unknown as typeof fetch;
    const explain = forbiddenExplainer(async () => tokenWith('openid'), platform, unreachable);

    await expect(explain(refused)).resolves.toBe(refused);
  });
});
