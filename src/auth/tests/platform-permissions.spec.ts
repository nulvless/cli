import type { Platform } from '../../platform';
import { permissionsMissingFrom } from '../platform-permissions';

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
