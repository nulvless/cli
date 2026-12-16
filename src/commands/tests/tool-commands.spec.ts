import { EventEmitter } from 'node:events';
import { spawn } from 'node:child_process';
import { stripVTControlCharacters as plain } from 'node:util';
import type { Context, GlobalFlags } from '../../context';
import { readDocs } from '../../docs';
import { runChecks, type Check } from '../../doctor';
import { createOutput } from '../../output';
import { buildProgram } from '../../program';
import { planUpgrade } from '../../upgrade';
import { latestVersion } from '../../version-check';

jest.mock('open', () => jest.fn());
jest.mock('node:child_process', () => ({ spawn: jest.fn() }));
jest.mock('../../docs', () => ({ readDocs: jest.fn() }));
jest.mock('../../doctor', () => ({ runChecks: jest.fn() }));
jest.mock('../../version-check', () => ({ ...jest.requireActual('../../version-check'), latestVersion: jest.fn() }));
jest.mock('../../upgrade', () => ({ ...jest.requireActual('../../upgrade'), planUpgrade: jest.fn() }));

const mocked = {
  readDocs: readDocs as jest.MockedFunction<typeof readDocs>,
  runChecks: runChecks as jest.MockedFunction<typeof runChecks>,
  latestVersion: latestVersion as jest.MockedFunction<typeof latestVersion>,
  planUpgrade: planUpgrade as jest.MockedFunction<typeof planUpgrade>,
  spawn: spawn as unknown as jest.Mock,
};

const get = jest.fn();

function tokenWith(claims: Record<string, unknown>) {
  return `header.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.signature`;
}

function harness() {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const context = async (flags: GlobalFlags): Promise<Context> =>
    ({
      env: {},
      cwd: process.cwd(),
      platform: { apiUrl: 'https://api.example.com', docsUrl: 'https://docs.example.com' },
      store: { location: 'memory' },
      token: async () => tokenWith({ sub: 'usr_1', email: 'ada@example.com' }),
      api: { get },
      output: createOutput(Boolean(flags.json), {
        stdout: { write: (text: string) => stdout.push(plain(text)) },
        stderr: { write: (text: string) => stderr.push(plain(text)) },
      }),
    }) as unknown as Context;

  return {
    stdout,
    stderr,
    run: async (...args: string[]) => {
      const program = buildProgram(context, '0.4.0').exitOverride();
      await program.parseAsync(['node', 'nulvless', ...args]);
    },
  };
}

function installerExiting(code: number) {
  const installer = new EventEmitter();
  setImmediate(() => installer.emit('close', code));
  return installer;
}

afterEach(() => jest.clearAllMocks());

describe('docs', () => {
  let write: jest.SpyInstance;

  beforeEach(() => {
    write = jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
  });

  afterEach(() => write.mockRestore());

  it('prints a page as Markdown ending in a newline', async () => {
    mocked.readDocs.mockResolvedValueOnce('# Auth');

    await harness().run('docs', 'sdk/auth');

    expect(mocked.readDocs).toHaveBeenCalledWith('https://docs.example.com', 'sdk/auth');
    expect(write).toHaveBeenCalledWith('# Auth\n');
  });

  it('wraps the page in JSON with its path', async () => {
    mocked.readDocs.mockResolvedValueOnce('# Index\n');
    const cli = harness();

    await cli.run('docs', '--json');

    expect(JSON.parse(cli.stdout.join(''))).toEqual({ path: null, markdown: '# Index\n' });
    expect(write).not.toHaveBeenCalled();
  });
});

describe('doctor', () => {
  const passing: Check[] = [{ name: 'Node.js', status: 'ok', detail: '24.0.0' }];

  it('prints each check and confirms the setup', async () => {
    mocked.runChecks.mockResolvedValueOnce(passing);
    const cli = harness();

    await cli.run('doctor');

    expect(cli.stdout.join('')).toMatch(/Node\.js\s+ok\s+24\.0\.0/);
    expect(cli.stderr.join('')).toContain('Everything needed to use the CLI is in place.');
  });

  it('fails with the fix of each problem', async () => {
    mocked.runChecks.mockResolvedValueOnce([
      ...passing,
      { name: 'Sign-in', status: 'fail', detail: 'not signed in', fix: 'run `nulvless login`' },
    ]);
    const cli = harness();

    await expect(cli.run('doctor')).rejects.toMatchObject({
      message: '1 check(s) found a problem.',
      hint: 'Run the fix shown for each one.',
    });
    expect(cli.stderr.join('')).toContain('Sign-in: run `nulvless login`');
  });

  it('gives the probes the CLI version and the session location', async () => {
    mocked.runChecks.mockResolvedValueOnce(passing);

    await harness().run('doctor');

    expect(mocked.runChecks).toHaveBeenCalledWith(
      expect.objectContaining({ cliVersion: '0.4.0', usingToken: false, sessionLocation: 'memory' }),
    );
  });
});

describe('doctor probes', () => {
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    fetchSpy = jest.spyOn(globalThis, 'fetch');
  });

  afterEach(() => fetchSpy.mockRestore());

  async function probes() {
    mocked.runChecks.mockResolvedValueOnce([]);
    await harness().run('doctor');
    return mocked.runChecks.mock.calls[0]![0];
  }

  it('names the signed-in account by its email', async () => {
    const { account } = await probes();

    await expect(account()).resolves.toBe('ada@example.com');
  });

  it('reports whether the API answers', async () => {
    const { apiReachable } = await probes();
    fetchSpy.mockResolvedValueOnce(new Response(null, { status: 404 })).mockRejectedValueOnce(new TypeError('fetch failed'));

    await expect(apiReachable()).resolves.toBe(true);
    await expect(apiReachable()).resolves.toBe(false);
    expect(fetchSpy).toHaveBeenCalledWith('https://api.example.com');
  });

  it('reports whether the linked project can be read', async () => {
    const { projectAccessible } = await probes();
    get.mockResolvedValueOnce({ slug: 'shop' }).mockRejectedValueOnce(new Error('forbidden'));

    await expect(projectAccessible('acme', 'shop')).resolves.toBe(true);
    await expect(projectAccessible('acme', 'shop')).resolves.toBe(false);
    expect(get).toHaveBeenCalledWith('/projects/shop', { organization: 'acme' });
  });
});

describe('upgrade', () => {
  it('explains when the npm registry cannot be reached', async () => {
    mocked.latestVersion.mockResolvedValueOnce(null);

    await expect(harness().run('upgrade')).rejects.toMatchObject({
      message: 'Could not reach the npm registry to check the latest version.',
    });
  });

  it('says what to run when the CLI came from npx', async () => {
    mocked.latestVersion.mockResolvedValueOnce('0.5.0');
    mocked.planUpgrade.mockReturnValueOnce({ action: 'temporary' });

    await expect(harness().run('upgrade')).rejects.toMatchObject({
      message: 'This run came from npx, so there is no installed CLI to upgrade.',
      hint: 'Run `npx @nulvless/cli@0.5.0` to use it.',
    });
  });

  it('leaves a CLI installed in a project to that project', async () => {
    mocked.latestVersion.mockResolvedValueOnce('0.5.0');
    mocked.planUpgrade.mockReturnValueOnce({ action: 'project' });

    await expect(harness().run('upgrade')).rejects.toMatchObject({
      message: 'This CLI is installed as a dependency of a project.',
      hint: 'Update @nulvless/cli in that project, such as with `npm install @nulvless/cli@0.5.0`.',
    });
    expect(mocked.spawn).not.toHaveBeenCalled();
  });

  it('runs the package manager that installed the CLI', async () => {
    mocked.latestVersion.mockResolvedValueOnce('0.5.0');
    mocked.planUpgrade.mockReturnValueOnce({ action: 'run', command: 'npm', args: ['install', '-g', '@nulvless/cli@0.5.0'] });
    mocked.spawn.mockReturnValueOnce(installerExiting(0));
    const cli = harness();

    await cli.run('upgrade');

    expect(mocked.spawn).toHaveBeenCalledWith('npm', ['install', '-g', '@nulvless/cli@0.5.0'], expect.anything());
    expect(cli.stderr.join('')).toContain('Nulvless CLI upgraded to 0.5.0.');
  });

  it('points to the installer when it fails', async () => {
    mocked.latestVersion.mockResolvedValueOnce('0.5.0');
    mocked.planUpgrade.mockReturnValueOnce({ action: 'run', command: 'npm', args: ['install', '-g', '@nulvless/cli@0.5.0'] });
    mocked.spawn.mockReturnValueOnce(installerExiting(1));

    await expect(harness().run('upgrade')).rejects.toMatchObject({
      message: 'npm could not upgrade the CLI.',
      hint: 'Run `npm install -g @nulvless/cli@0.5.0` yourself to see what went wrong.',
    });
  });

  it('reports the current version when it is the latest', async () => {
    mocked.latestVersion.mockResolvedValueOnce('0.4.0');
    mocked.planUpgrade.mockReturnValueOnce({ action: 'none' });
    const cli = harness();

    await cli.run('upgrade', '--json');

    expect(JSON.parse(cli.stdout.join(''))).toEqual({ current: '0.4.0', latest: '0.4.0', upgraded: false });
  });
});
