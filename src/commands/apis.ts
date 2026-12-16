import type { Command } from 'commander';
import { resources, type ProtectedApi, type Scope } from '../api/resources';
import type { Api } from '../api/http';
import type { ContextFactory } from '../context';
import { CliError } from '../errors';
import { environmentLabel, environmentOption } from '../environment-option';
import { examples } from '../ui/help';

interface EnvironmentFlag {
  env: string;
}

interface ApiFlags extends EnvironmentFlag {
  name?: string;
  description?: string;
}

async function protectedApiOf(api: Api, target: Scope, environment: string, identifierOrId: string): Promise<ProtectedApi> {
  const apis = await resources.protectedApis(api, target, environment);
  const found = apis.find((candidate) => candidate.identifier === identifierOrId || candidate.id === identifierOrId);
  if (!found) {
    throw new CliError(`There is no API ${identifierOrId} in ${environment}.`, { hint: 'See the APIs with `nulvless apis list`.' });
  }
  return found;
}

export function registerProtectedApiCommands(program: Command, context: ContextFactory) {
  const apis = program
    .command('apis')
    .description('Register the APIs your project protects and the permissions each one defines')
    .addHelpText(
      'after',
      examples([
        'nulvless apis create https://api.acme.com --name "Acme API"',
        'nulvless apis permissions add https://api.acme.com project:read --description "Read projects"',
        'nulvless apis permissions list https://api.acme.com',
      ]),
    );

  apis
    .command('list')
    .description('List the APIs')
    .addOption(environmentOption())
    .action(async (options: EnvironmentFlag, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      const target = await scope();
      output.table(
        await output.task(`Loading APIs of ${options.env}`, () => resources.protectedApis(api, target, options.env)),
        [
          { header: 'IDENTIFIER', value: (item) => item.identifier },
          { header: 'NAME', value: (item) => item.name },
          { header: 'ID', value: (item) => item.id },
        ],
        { message: `${options.env} has no APIs yet.`, hint: 'Register one with `nulvless apis create <identifier> --name <name>`.' },
      );
    });

  apis
    .command('create')
    .description('Register an API; access tokens issued for it carry its identifier as aud')
    .argument('<identifier>', 'URI that identifies the API, such as https://api.acme.com; it cannot change later')
    .option('--name <name>', 'name to recognize it by')
    .option('--description <text>', 'what the API is for')
    .addOption(environmentOption())
    .action(async (identifier: string, options: ApiFlags, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      if (!options.name) throw new CliError('An API needs a name.', { hint: 'Pass --name, such as --name "Acme API".' });

      const target = await scope();
      const created = await output.task(`Registering ${identifier}`, () =>
        resources.createProtectedApi(api, target, options.env, {
          identifier,
          name: options.name!,
          ...(options.description ? { description: options.description } : {}),
        }),
      );
      if (output.json) return output.data(created);
      output.success(`Registered ${created.identifier} in ${environmentLabel(options.env)}.`);
    });

  apis
    .command('update')
    .description('Rename an API or change its description')
    .argument('<api>', 'identifier or id')
    .option('--name <name>', 'new name')
    .option('--description <text>', 'new description')
    .addOption(environmentOption())
    .action(async (identifierOrId: string, options: ApiFlags, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      const body = {
        ...(options.name ? { name: options.name } : {}),
        ...(options.description ? { description: options.description } : {}),
      };
      if (!Object.keys(body).length) throw new CliError('Nothing to update.', { hint: 'Pass --name or --description.' });

      const target = await scope();
      const current = await protectedApiOf(api, target, options.env, identifierOrId);
      const updated = await output.task(`Updating ${current.identifier}`, () =>
        resources.updateProtectedApi(api, target, options.env, current.id, body),
      );
      if (output.json) return output.data(updated);
      output.success(`Updated ${updated.identifier}.`);
    });

  apis
    .command('delete')
    .description('Delete an API with its permissions')
    .argument('<api>', 'identifier or id')
    .addOption(environmentOption())
    .action(async (identifierOrId: string, options: EnvironmentFlag, command: Command) => {
      const { api, scope, output, confirm } = await context(command.optsWithGlobals());

      const target = await scope();
      const current = await protectedApiOf(api, target, options.env, identifierOrId);
      await confirm(`Delete ${current.identifier} and its permissions? (${environmentLabel(options.env)})`);
      await output.task(`Deleting ${current.identifier}`, () => resources.deleteProtectedApi(api, target, options.env, current.id));
      output.success(`Deleted ${current.identifier}.`);
    });

  const permissions = apis.command('permissions').description('Manage the permissions an API defines, such as project:read');

  permissions
    .command('list')
    .description('List the permissions of an API')
    .argument('<api>', 'identifier or id')
    .addOption(environmentOption())
    .action(async (identifierOrId: string, options: EnvironmentFlag, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      const target = await scope();
      const current = await protectedApiOf(api, target, options.env, identifierOrId);
      output.table(
        await output.task(`Loading permissions of ${current.identifier}`, () =>
          resources.apiPermissions(api, target, options.env, current.id),
        ),
        [
          { header: 'PERMISSION', value: (permission) => permission.value },
          { header: 'DESCRIPTION', value: (permission) => permission.description ?? '' },
          { header: 'ID', value: (permission) => permission.id },
        ],
        {
          message: `${current.identifier} has no permissions yet.`,
          hint: 'Add one with `nulvless apis permissions add <api> <permission>`.',
        },
      );
    });

  permissions
    .command('add')
    .description('Add a permission to an API')
    .argument('<api>', 'identifier or id')
    .argument('<permission>', 'such as project:read')
    .option('--description <text>', 'what the permission allows')
    .addOption(environmentOption())
    .action(async (identifierOrId: string, value: string, options: ApiFlags, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      const target = await scope();
      const current = await protectedApiOf(api, target, options.env, identifierOrId);
      const added = await output.task(`Adding ${value}`, () =>
        resources.addApiPermission(api, target, options.env, current.id, {
          value,
          ...(options.description ? { description: options.description } : {}),
        }),
      );
      if (output.json) return output.data(added);
      output.success(`Added ${added.value} to ${current.identifier}.`);
    });

  permissions
    .command('update')
    .description('Change the description of a permission')
    .argument('<api>', 'identifier or id')
    .argument('<permission>', 'permission, such as project:read, or its id')
    .option('--description <text>', 'what the permission allows')
    .addOption(environmentOption())
    .action(async (identifierOrId: string, permission: string, options: ApiFlags, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      if (!options.description) throw new CliError('Nothing to update.', { hint: 'Pass --description.' });

      const target = await scope();
      const current = await protectedApiOf(api, target, options.env, identifierOrId);
      const id = await permissionIdOf(api, target, options.env, current, permission);
      const updated = await output.task(`Updating ${permission}`, () =>
        resources.updateApiPermission(api, target, options.env, current.id, id, { description: options.description! }),
      );
      if (output.json) return output.data(updated);
      output.success(`Updated ${updated.value}.`);
    });

  permissions
    .command('remove')
    .description('Remove a permission from an API')
    .argument('<api>', 'identifier or id')
    .argument('<permission>', 'permission, such as project:read, or its id')
    .addOption(environmentOption())
    .action(async (identifierOrId: string, permission: string, options: EnvironmentFlag, command: Command) => {
      const { api, scope, output, confirm } = await context(command.optsWithGlobals());

      const target = await scope();
      const current = await protectedApiOf(api, target, options.env, identifierOrId);
      const id = await permissionIdOf(api, target, options.env, current, permission);
      await confirm(`Remove ${permission} from ${current.identifier}? (${environmentLabel(options.env)})`);
      await output.task(`Removing ${permission}`, () => resources.removeApiPermission(api, target, options.env, current.id, id));
      output.success(`Removed ${permission} from ${current.identifier}.`);
    });
}

async function permissionIdOf(api: Api, target: Scope, environment: string, owner: ProtectedApi, valueOrId: string) {
  const permissions = await resources.apiPermissions(api, target, environment, owner.id);
  const found = permissions.find((candidate) => candidate.value === valueOrId || candidate.id === valueOrId);
  if (!found) {
    throw new CliError(`${owner.identifier} has no permission ${valueOrId}.`, {
      hint: `See its permissions with \`nulvless apis permissions list ${owner.identifier}\`.`,
    });
  }
  return found.id;
}
