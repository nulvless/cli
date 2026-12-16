import type { Command } from 'commander';
import { resources, type Role, type RoleChanges, type RolePermission, type Scope } from '../api/resources';
import type { Api } from '../api/http';
import type { ContextFactory } from '../context';
import { CliError } from '../errors';
import { environmentLabel, environmentOption } from '../environment-option';
import { examples } from '../ui/help';

interface EnvironmentFlag {
  env: string;
}

interface RoleFlags extends EnvironmentFlag {
  name?: string;
  description?: string;
  context?: string;
  fullAccess?: boolean;
  permission?: RolePermission[];
}

function permissionOf(value: string, previous: RolePermission[] = []): RolePermission[] {
  const separator = value.indexOf('@');
  if (separator < 1 || separator === value.length - 1) {
    throw new CliError(`${value} is not a permission of an API.`, {
      hint: 'Write it as <permission>@<api>, such as project:read@https://api.acme.com.',
    });
  }
  return [...previous, { value: value.slice(0, separator), resource_server: value.slice(separator + 1) }];
}

function accessOf(options: RoleFlags): RoleChanges {
  if (options.fullAccess && options.permission?.length) {
    throw new CliError('Choose --full-access or --permission, not both.');
  }
  if (options.fullAccess) return { full_access: true, scopes: [] };
  if (options.permission?.length) return { full_access: false, scopes: options.permission };
  return {};
}

const accessLabel = (role: Role) => (role.full_access ? 'full access' : `${role.scopes.length} permission(s)`);

async function roleOf(api: Api, target: Scope, environment: string, keyOrId: string) {
  const roles = await resources.roles(api, target, environment);
  const role = roles.find((candidate) => candidate.key === keyOrId || candidate.id === keyOrId);
  if (!role) {
    throw new CliError(`There is no role ${keyOrId} in ${environment}.`, { hint: 'See the roles with `nulvless roles list`.' });
  }
  return role;
}

const permissionOption = (command: Command) =>
  command
    .option('--full-access', 'every permission of every API')
    .option('--permission <permission@api>', 'a permission of one of your APIs (repeat for more)', permissionOf)
    .addOption(environmentOption());

export function registerRoleCommands(program: Command, context: ContextFactory) {
  const roles = program
    .command('roles')
    .description('Group the permissions users get on a resource, such as an organization')
    .addHelpText(
      'after',
      examples([
        'nulvless roles list',
        'nulvless roles create admin --name Admin --context org --full-access',
        'nulvless roles create viewer --name Viewer --context org --permission project:read@https://api.acme.com',
      ]),
    );

  roles
    .command('list')
    .description('List the roles')
    .addOption(environmentOption())
    .action(async (options: EnvironmentFlag, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      const target = await scope();
      output.table(
        await output.task(`Loading roles of ${options.env}`, () => resources.roles(api, target, options.env)),
        [
          { header: 'KEY', value: (role) => role.key },
          { header: 'NAME', value: (role) => role.name },
          { header: 'RESOURCE', value: (role) => role.context },
          { header: 'ACCESS', value: accessLabel },
        ],
        { message: `${options.env} has no roles yet.`, hint: 'Create one with `nulvless roles create <key>`.' },
      );
    });

  roles
    .command('get')
    .description('Show one role with its permissions')
    .argument('<role>', 'role key or id')
    .addOption(environmentOption())
    .action(async (keyOrId: string, options: EnvironmentFlag, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      const target = await scope();
      output.data(await output.task(`Loading ${keyOrId}`, () => roleOf(api, target, options.env, keyOrId)));
    });

  permissionOption(
    roles
      .command('create')
      .description('Create a role')
      .argument('<key>', 'lowercase letters, numbers and hyphens; your code checks roles by it')
      .option('--name <name>', 'letters and numbers only')
      .option('--context <resource>', 'resource type the role applies to, such as org; it cannot change later')
      .option('--description <text>', 'what the role is for'),
  ).action(async (key: string, options: RoleFlags, command: Command) => {
    const { api, scope, output } = await context(command.optsWithGlobals());

    if (!options.name || !options.context) {
      throw new CliError('A role needs a name and the resource it applies to.', {
        hint: 'Pass --name and --context, such as --name Admin --context org.',
      });
    }

    const target = await scope();
    const role = await output.task(`Creating ${key}`, () =>
      resources.createRole(api, target, options.env, {
        key,
        name: options.name!,
        context: options.context!,
        ...(options.description ? { description: options.description } : {}),
        ...accessOf(options),
      }),
    );
    if (output.json) return output.data(role);
    output.success(`Created the role ${role.key} in ${environmentLabel(options.env)} with ${accessLabel(role)}.`);
  });

  permissionOption(
    roles
      .command('update')
      .description('Change a role; --permission replaces its permissions, anything not passed stays')
      .argument('<role>', 'role key or id')
      .option('--name <name>', 'letters and numbers only')
      .option('--description <text>', 'what the role is for'),
  ).action(async (keyOrId: string, options: RoleFlags, command: Command) => {
    const { api, scope, output } = await context(command.optsWithGlobals());

    const body: RoleChanges = {
      ...(options.name ? { name: options.name } : {}),
      ...(options.description ? { description: options.description } : {}),
      ...accessOf(options),
    };
    if (!Object.keys(body).length) {
      throw new CliError('Nothing to update.', { hint: 'Pass at least one option. See `nulvless roles update --help`.' });
    }

    const target = await scope();
    const current = await roleOf(api, target, options.env, keyOrId);
    const role = await output.task(`Updating ${current.key}`, () => resources.updateRole(api, target, options.env, current.id, body));
    if (output.json) return output.data(role);
    output.success(`Updated the role ${role.key}.`);
  });

  roles
    .command('delete')
    .description('Delete a role')
    .argument('<role>', 'role key or id')
    .addOption(environmentOption())
    .action(async (keyOrId: string, options: EnvironmentFlag, command: Command) => {
      const { api, scope, output, confirm } = await context(command.optsWithGlobals());

      const target = await scope();
      const role = await roleOf(api, target, options.env, keyOrId);
      await confirm(`Delete the role ${role.key}? (${environmentLabel(options.env)})`);
      await output.task(`Deleting ${role.key}`, () => resources.deleteRole(api, target, options.env, role.id));
      output.success(`Deleted the role ${role.key}.`);
    });
}
