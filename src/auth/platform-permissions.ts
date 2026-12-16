import { type CliError, type ForbiddenError, OutdatedSignInError, SignInError } from '../errors';
import type { Platform } from '../platform';
import { claimsOf } from '../jwt';

interface PlatformPermission {
  value: string;
  description: string;
}

export async function platformPermissionsOf(platform: Platform, fetchImpl: typeof fetch): Promise<string[]> {
  const url = new URL('/platform/permissions', platform.apiUrl);
  let response: Response;
  try {
    response = await fetchImpl(url, { headers: { Accept: 'application/json' } });
  } catch {
    throw new SignInError(`Could not reach the Nulvless API at ${url.host} to start the sign-in.`);
  }
  if (!response.ok) throw new SignInError(`The Nulvless API did not list its permissions (status ${response.status}).`);

  const permissions = (await response.json()) as PlatformPermission[];
  return permissions.map((permission) => permission.value);
}

function scopesOf(token: string): string[] {
  const { scope } = claimsOf(token);
  if (Array.isArray(scope)) return scope.filter((value): value is string => typeof value === 'string');
  return typeof scope === 'string' ? scope.split(' ') : [];
}

export async function permissionsMissingFrom(token: string, platform: Platform, fetchImpl: typeof fetch): Promise<string[]> {
  const granted = new Set(scopesOf(token));
  const catalog = await platformPermissionsOf(platform, fetchImpl);
  return catalog.filter((permission) => !granted.has(permission));
}

export function forbiddenExplainer(token: () => Promise<string>, platform: Platform, fetchImpl: typeof fetch) {
  return async (failure: ForbiddenError): Promise<CliError> => {
    const missing = await permissionsMissingFrom(await token(), platform, fetchImpl).catch(() => []);
    return missing.length ? new OutdatedSignInError(missing) : failure;
  };
}
