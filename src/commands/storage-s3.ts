import type { Command } from 'commander';
import { resources } from '../api/resources';
import type { ContextFactory } from '../context';
import { environmentLabel, environmentOption } from '../environment-option';

interface EnvironmentFlag {
  env: string;
}

const date = (value: string | null) => (value ? new Date(value).toLocaleString() : 'never');

export function registerStorageS3Commands(storage: Command, context: ContextFactory) {
  const s3 = storage
    .command('s3')
    .description('Show how S3 tools such as the AWS CLI or rclone reach the storage')
    .addOption(environmentOption())
    .action(async (options: EnvironmentFlag, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      const target = await scope();
      const connection = await output.task(`Loading the S3 address of ${options.env}`, () =>
        resources.s3Connection(api, target, options.env),
      );
      if (output.json) return output.data(connection);

      output.print(
        [
          `Endpoint    ${connection.endpoint ?? 'not available yet'}`,
          `Region      ${connection.region}`,
          `Path style  ${connection.force_path_style ? 'yes' : 'no'}`,
        ].join('\n'),
      );
      output.note('Create keys with `nulvless storage s3 credentials create`.');
    });

  const credentials = s3.command('credentials').description('Manage the keys S3 tools sign in with');

  credentials
    .command('list')
    .description('List the S3 keys')
    .addOption(environmentOption())
    .action(async (options: EnvironmentFlag, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      const target = await scope();
      output.table(
        await output.task(`Loading S3 keys of ${options.env}`, () => resources.s3Credentials(api, target, options.env)),
        [
          { header: 'ID', value: (credential) => credential.id },
          { header: 'ACCESS KEY ID', value: (credential) => credential.access_key_id },
          { header: 'DESCRIPTION', value: (credential) => credential.description ?? '' },
          { header: 'LAST USED', value: (credential) => date(credential.last_used_at) },
        ],
        { message: `${options.env} has no S3 keys yet.`, hint: 'Create one with `nulvless storage s3 credentials create`.' },
      );
    });

  credentials
    .command('create')
    .description('Create an S3 key; its secret is shown once')
    .option('--description <text>', 'what the key is for, such as backups')
    .addOption(environmentOption())
    .action(async (options: EnvironmentFlag & { description?: string }, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      const target = await scope();
      const credential = await output.task('Creating an S3 key', () =>
        resources.createS3Credential(api, target, options.env, options.description ? { description: options.description } : {}),
      );
      if (output.json) return output.data(credential);

      output.success(`Created the S3 key ${credential.access_key_id} in ${environmentLabel(options.env)}.`);
      output.print(credential.secret_access_key);
      output.note('That is the secret access key. Save it now: it is not shown again.');
    });

  credentials
    .command('revoke')
    .description('Revoke an S3 key; tools using it can no longer sign in')
    .argument('<id>', 'key id from `storage s3 credentials list`')
    .addOption(environmentOption())
    .action(async (id: string, options: EnvironmentFlag, command: Command) => {
      const { api, scope, output, confirm } = await context(command.optsWithGlobals());

      const target = await scope();
      await confirm(`Revoke the S3 key ${id}? Tools using it stop working. (${environmentLabel(options.env)})`);
      await output.task(`Revoking ${id}`, () => resources.revokeS3Credential(api, target, options.env, id));
      output.success(`Revoked the S3 key ${id}.`);
    });
}
