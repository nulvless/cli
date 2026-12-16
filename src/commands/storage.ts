import { basename, resolve } from 'node:path';
import { stat } from 'node:fs/promises';
import type { Command } from 'commander';
import { resources, type StorageFilePage } from '../api/resources';
import { formatBytes } from '../bytes';
import type { ContextFactory } from '../context';
import { CliError } from '../errors';
import { environmentLabel, environmentOption } from '../environment-option';
import { wholeNumber } from '../pagination';
import { contentTypeOf, downloadFile, uploadFile } from '../storage-transfer';
import { examples } from '../ui/help';
import { pathExists } from '../workspace';

const DEFAULT_LINK_SECONDS = 3600;

interface EnvironmentFlag {
  env: string;
}

interface UploadFlags extends EnvironmentFlag {
  path?: string;
  overwrite?: boolean;
  contentType?: string;
}

const linkOf = (url: string | null) => {
  if (!url) {
    throw new CliError('This environment has no public address for signed links yet.', {
      hint: 'Check that the environment is active with `nulvless projects health`.',
    });
  }
  return url;
};

const date = (value: string) => new Date(value).toLocaleString();

function listingRows(page: StorageFilePage) {
  return [
    ...page.folders.map((folder) => ({ path: folder.prefix, size: '-', type: 'folder', updated: '-' })),
    ...page.files.map((file) => ({
      path: file.path,
      size: formatBytes(file.size),
      type: file.content_type,
      updated: date(file.updated_at),
    })),
  ];
}

export function registerStorageCommands(program: Command, context: ContextFactory) {
  const storage = program
    .command('storage')
    .description('Manage the buckets and files of a project environment')
    .addHelpText(
      'after',
      examples([
        'nulvless storage usage',
        'nulvless storage buckets create avatars',
        'nulvless storage files avatars users/',
        'nulvless storage upload avatars ./me.png --path users/42/me.png',
        'nulvless storage download avatars users/42/me.png -o me.png',
        'nulvless storage link avatars users/42/me.png --expires 600',
      ]),
    );

  storage
    .command('usage')
    .description('Show what the storage of an environment holds and what it allows')
    .addOption(environmentOption())
    .action(async (options: EnvironmentFlag, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      const target = await scope();
      const overview = await output.task(`Loading storage of ${options.env}`, () =>
        resources.storage(api, target, options.env),
      );
      if (output.json) return output.data(overview);

      const { usage, limits } = overview;
      const quota = limits.storage_bytes === null ? '' : ` of ${formatBytes(limits.storage_bytes)}`;
      output.print(
        [
          `Status        ${overview.status}`,
          `Buckets       ${usage.buckets}`,
          `Files         ${usage.files}`,
          `Used          ${formatBytes(usage.used_bytes)}${quota}`,
          `Largest file  ${formatBytes(limits.max_file_size)}`,
        ].join('\n'),
      );
    });

  const buckets = storage.command('buckets').description('Manage the buckets of an environment');

  buckets
    .command('list')
    .description('List the buckets')
    .addOption(environmentOption())
    .action(async (options: EnvironmentFlag, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      const target = await scope();
      output.table(
        await output.task(`Loading buckets of ${options.env}`, () => resources.buckets(api, target, options.env)),
        [
          { header: 'BUCKET', value: (bucket) => bucket.id },
          { header: 'FILES', value: (bucket) => String(bucket.usage.files) },
          { header: 'SIZE', value: (bucket) => formatBytes(bucket.usage.bytes) },
          { header: 'VERSIONING', value: (bucket) => bucket.versioning },
          { header: 'CREATED', value: (bucket) => date(bucket.created_at) },
        ],
        { message: `${options.env} has no buckets yet.`, hint: 'Create one with `nulvless storage buckets create <name>`.' },
      );
    });

  buckets
    .command('create')
    .description('Create a bucket; files are private until a rule lets someone read them')
    .argument('<name>', 'bucket name, such as avatars')
    .option('--versioning', 'keep earlier revisions of every file')
    .addOption(environmentOption())
    .action(async (name: string, options: EnvironmentFlag & { versioning?: boolean }, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      const target = await scope();
      const bucket = await output.task(`Creating ${name}`, () =>
        resources.createBucket(api, target, options.env, {
          id: name,
          versioning: options.versioning ? 'enabled' : 'disabled',
        }),
      );
      if (output.json) return output.data(bucket);
      output.success(`Created the bucket ${bucket.id} in ${environmentLabel(options.env)}.`);
    });

  buckets
    .command('empty')
    .description('Delete every file of a bucket')
    .argument('<name>', 'bucket name')
    .addOption(environmentOption())
    .action(async (name: string, options: EnvironmentFlag, command: Command) => {
      const { api, scope, output, confirm } = await context(command.optsWithGlobals());

      const target = await scope();
      await confirm(`Delete every file of ${name}? (${environmentLabel(options.env)})`);
      const { deleted_files } = await output.task(`Emptying ${name}`, () =>
        resources.emptyBucket(api, target, options.env, name),
      );
      if (output.json) return output.data({ bucket: name, deleted_files });
      output.success(`Deleted ${deleted_files} file(s) from ${name}.`);
    });

  buckets
    .command('delete')
    .description('Delete an empty bucket')
    .argument('<name>', 'bucket name')
    .addOption(environmentOption())
    .action(async (name: string, options: EnvironmentFlag, command: Command) => {
      const { api, scope, output, confirm } = await context(command.optsWithGlobals());

      const target = await scope();
      await confirm(`Delete the bucket ${name}? (${environmentLabel(options.env)})`);
      await output.task(`Deleting ${name}`, () => resources.deleteBucket(api, target, options.env, name));
      output.success(`Deleted the bucket ${name}.`);
    });

  storage
    .command('files')
    .description('List one level of a bucket: files under the prefix and the next folders')
    .argument('<bucket>', 'bucket name')
    .argument('[prefix]', 'folder to list, such as users/42/')
    .option('--cursor <cursor>', 'continue from the previous page')
    .addOption(environmentOption())
    .action(async (bucket: string, prefix: string | undefined, options: EnvironmentFlag & { cursor?: string }, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      const target = await scope();
      const page = await output.task(`Loading ${bucket}`, () =>
        resources.files(api, target, options.env, bucket, {
          folders: 'true',
          ...(prefix ? { prefix } : {}),
          ...(options.cursor ? { cursor: options.cursor } : {}),
        }),
      );
      if (output.json) return output.data(page);

      output.table(
        listingRows(page),
        [
          { header: 'PATH', value: (row) => row.path },
          { header: 'SIZE', value: (row) => row.size },
          { header: 'TYPE', value: (row) => row.type },
          { header: 'UPDATED', value: (row) => row.updated },
        ],
        { message: prefix ? `Nothing in ${bucket} under ${prefix}.` : `${bucket} is empty.` },
      );
      if (page.next) output.note(`More files: pass --cursor ${page.next}`);
    });

  storage
    .command('upload')
    .description('Upload a file in one request')
    .argument('<bucket>', 'bucket name')
    .argument('<file>', 'local file')
    .option('--path <path>', 'path in the bucket (default: the file name)')
    .option('--overwrite', 'replace a file already at that path')
    .option('--content-type <type>', 'media type (default: from the file extension)')
    .addOption(environmentOption())
    .action(async (bucket: string, file: string, options: UploadFlags, command: Command) => {
      const { api, cwd, scope, output } = await context(command.optsWithGlobals());

      const source = resolve(cwd, file);
      if (!(await pathExists(source))) throw new CliError(`There is no file at ${source}.`);

      const path = options.path ?? basename(source);
      const target = await scope();
      const { size } = await stat(source);
      const { limits } = await output.task(`Checking the limits of ${options.env}`, () =>
        resources.storage(api, target, options.env),
      );
      if (size > limits.single_upload_max_size) {
        throw new CliError(`${basename(source)} is larger than ${formatBytes(limits.single_upload_max_size)}.`, {
          hint: 'Upload it from the console, which sends large files in parts.',
        });
      }

      const signed = await resources.signUpload(api, target, options.env, bucket, {
        path,
        overwrite: Boolean(options.overwrite),
      });
      await output.task(`Uploading ${formatBytes(size)} to ${bucket}/${path}`, () =>
        uploadFile(linkOf(signed.url), source, options.contentType ?? contentTypeOf(source)),
      );

      if (output.json) return output.data({ bucket, path, size });
      output.success(`Uploaded ${bucket}/${path} to ${environmentLabel(options.env)}.`);
    });

  storage
    .command('download')
    .description('Download a file')
    .argument('<bucket>', 'bucket name')
    .argument('<path>', 'path in the bucket')
    .option('-o, --output <file>', 'where to save it (default: the file name, here)')
    .addOption(environmentOption())
    .action(async (bucket: string, path: string, options: EnvironmentFlag & { output?: string }, command: Command) => {
      const { api, cwd, scope, output, confirm } = await context(command.optsWithGlobals());

      const destination = resolve(cwd, options.output ?? basename(path));
      if (await pathExists(destination)) await confirm(`Overwrite ${destination}?`);

      const target = await scope();
      const signed = await resources.signDownload(api, target, options.env, bucket, {
        path,
        expires_in: DEFAULT_LINK_SECONDS,
      });
      const size = await output.task(`Downloading ${bucket}/${path}`, () => downloadFile(linkOf(signed.url), destination));

      if (output.json) return output.data({ bucket, path, destination, size });
      output.success(`Saved ${formatBytes(size)} to ${destination}.`);
    });

  storage
    .command('link')
    .description('Sign a link that downloads a file without a key')
    .argument('<bucket>', 'bucket name')
    .argument('<path>', 'path in the bucket')
    .option('--expires <seconds>', 'how long the link works', wholeNumber, DEFAULT_LINK_SECONDS)
    .addOption(environmentOption())
    .action(async (bucket: string, path: string, options: EnvironmentFlag & { expires: number }, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      const target = await scope();
      const signed = await output.task(`Signing ${bucket}/${path}`, () =>
        resources.signDownload(api, target, options.env, bucket, { path, expires_in: options.expires }),
      );
      const url = linkOf(signed.url);

      if (output.json) return output.data({ url, expires_at: signed.expires_at });
      output.print(url);
      output.note(`Works until ${date(signed.expires_at)}.`);
    });

  storage
    .command('delete')
    .description('Delete a file; with versioning on, its revisions are kept')
    .argument('<bucket>', 'bucket name')
    .argument('<path>', 'path in the bucket')
    .addOption(environmentOption())
    .action(async (bucket: string, path: string, options: EnvironmentFlag, command: Command) => {
      const { api, scope, output, confirm } = await context(command.optsWithGlobals());

      const target = await scope();
      await confirm(`Delete ${bucket}/${path}? (${environmentLabel(options.env)})`);
      await output.task(`Deleting ${bucket}/${path}`, () => resources.deleteFile(api, target, options.env, bucket, path));
      output.success(`Deleted ${bucket}/${path}.`);
    });
}
