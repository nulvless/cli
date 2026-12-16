import type { Command } from 'commander';
import { resources } from '../api/resources';
import { formatBytes } from '../bytes';
import type { ContextFactory } from '../context';
import { environmentLabel, environmentOption } from '../environment-option';

interface EnvironmentFlag {
  env: string;
}

const date = (value: string) => new Date(value).toLocaleString();

export function registerStorageTrashCommands(storage: Command, context: ContextFactory) {
  const trash = storage
    .command('trash')
    .description('Bring back or remove for good the files deleted while versioning was on');

  trash
    .command('list')
    .description('List the deleted files of a bucket, newest first')
    .argument('<bucket>', 'bucket name')
    .argument('[prefix]', 'only paths that start with this')
    .option('--cursor <cursor>', 'continue from the previous page')
    .addOption(environmentOption())
    .action(async (bucket: string, prefix: string | undefined, options: EnvironmentFlag & { cursor?: string }, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      const target = await scope();
      const page = await output.task(`Loading deleted files of ${bucket}`, () =>
        resources.deletedFiles(api, target, options.env, bucket, {
          ...(prefix ? { prefix } : {}),
          ...(options.cursor ? { before: options.cursor } : {}),
        }),
      );
      if (output.json) return output.data(page);

      output.table(
        page.files,
        [
          { header: 'ID', value: (file) => file.id },
          { header: 'PATH', value: (file) => file.path },
          { header: 'SIZE', value: (file) => formatBytes(file.size) },
          { header: 'DELETED', value: (file) => date(file.deleted_at) },
        ],
        { message: `${bucket} has no deleted files.`, hint: 'Deleted files are kept only while versioning is on.' },
      );
      if (page.next) output.note(`More files: pass --cursor ${page.next}`);
    });

  trash
    .command('restore')
    .description('Bring a deleted file back at its path')
    .argument('<bucket>', 'bucket name')
    .argument('<id>', 'deleted file id from `storage trash list`')
    .option('--revision <revision-id>', 'revision to bring back (default: the last one)')
    .addOption(environmentOption())
    .action(async (bucket: string, id: string, options: EnvironmentFlag & { revision?: string }, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      const target = await scope();
      const file = await output.task(`Restoring ${id}`, () =>
        resources.restoreDeletedFile(api, target, options.env, bucket, id, options.revision ? { revision_id: options.revision } : {}),
      );
      if (output.json) return output.data(file);
      output.success(`Restored ${bucket}/${file.path}.`);
    });

  trash
    .command('purge')
    .description('Remove a deleted file and its revisions for good')
    .argument('<bucket>', 'bucket name')
    .argument('<id>', 'deleted file id from `storage trash list`')
    .addOption(environmentOption())
    .action(async (bucket: string, id: string, options: EnvironmentFlag, command: Command) => {
      const { api, scope, output, confirm } = await context(command.optsWithGlobals());

      const target = await scope();
      await confirm(`Remove ${id} from ${bucket} for good? It cannot be brought back. (${environmentLabel(options.env)})`);
      await output.task(`Removing ${id}`, () => resources.purgeDeletedFile(api, target, options.env, bucket, id));
      output.success(`Removed ${id} for good.`);
    });
}
