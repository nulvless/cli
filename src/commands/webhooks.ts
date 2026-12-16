import type { Command } from 'commander';
import { resources, type Webhook, type WebhookChanges, type WebhookWithSecret } from '../api/resources';
import type { ContextFactory } from '../context';
import type { Output } from '../output';
import { CliError } from '../errors';
import { environmentLabel, environmentOption } from '../environment-option';
import { examples } from '../ui/help';

interface EnvironmentFlag {
  env: string;
}

interface EndpointFlags extends EnvironmentFlag {
  name?: string;
  url?: string;
  event?: string[];
  bucket?: string[];
}

interface UpdateFlags extends EndpointFlags {
  enable?: boolean;
  disable?: boolean;
}

const collect = (value: string, previous: string[] = []) => [...previous, value];

const date = (value: string | null) => (value ? new Date(value).toLocaleString() : '-');

function state(webhook: Webhook) {
  if (webhook.enabled) return 'enabled';
  if (webhook.disabled_reason === 'failures') return 'disabled: failed too often';
  if (webhook.disabled_reason === 'gone') return 'disabled: answered 410';
  return 'disabled';
}

function changesFrom(options: UpdateFlags): WebhookChanges {
  if (options.enable && options.disable) {
    throw new CliError('Choose --enable or --disable, not both.');
  }
  return {
    ...(options.name ? { name: options.name } : {}),
    ...(options.url ? { url: options.url } : {}),
    ...(options.event ? { events: options.event } : {}),
    ...(options.bucket ? { buckets: options.bucket } : {}),
    ...(options.enable ? { enabled: true } : {}),
    ...(options.disable ? { enabled: false } : {}),
  };
}

function printSecret(output: Output, webhook: WebhookWithSecret, done: string) {
  if (output.json) return output.data(webhook);
  output.success(done);
  output.print(webhook.secret);
  output.note('Save this signing secret now. It is not shown again.');
}

export function registerWebhookCommands(program: Command, context: ContextFactory) {
  const webhooks = program
    .command('webhooks')
    .description('Send the events of a project environment to your server')
    .addHelpText(
      'after',
      examples([
        'nulvless webhooks events',
        'nulvless webhooks create --name Orders --url https://example.com/hooks --event auth.user.created',
        'nulvless webhooks create --name Uploads --url https://example.com/files --event "storage.file.*" --bucket avatars',
        'nulvless webhooks test wh_123',
        'nulvless webhooks deliveries wh_123',
      ]),
    );

  webhooks
    .command('list')
    .description('List the endpoints')
    .addOption(environmentOption())
    .action(async (options: EnvironmentFlag, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      const target = await scope();
      output.table(
        await output.task(`Loading webhooks of ${options.env}`, () => resources.webhooks(api, target, options.env)),
        [
          { header: 'ID', value: (webhook) => webhook.id },
          { header: 'NAME', value: (webhook) => webhook.name },
          { header: 'URL', value: (webhook) => webhook.url },
          { header: 'EVENTS', value: (webhook) => webhook.events.join(', ') },
          { header: 'STATE', value: state, tone: (webhook) => (webhook.enabled ? 'plain' : 'bad') },
        ],
        {
          message: `${options.env} sends no webhooks yet.`,
          hint: 'Add one with `nulvless webhooks create --name <name> --url <url> --event <event>`.',
        },
      );
    });

  webhooks
    .command('events')
    .description('List the events the services of the project send')
    .addOption(environmentOption())
    .action(async (options: EnvironmentFlag, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      const target = await scope();
      const { events } = await output.task('Loading events', () => resources.webhookEvents(api, target, options.env));
      if (output.json) return output.data({ events });
      output.print(events.join('\n'));
    });

  webhooks
    .command('get')
    .description('Show one endpoint')
    .argument('<id>', 'webhook id')
    .addOption(environmentOption())
    .action(async (id: string, options: EnvironmentFlag, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      const target = await scope();
      output.data(await output.task(`Loading ${id}`, () => resources.webhook(api, target, options.env, id)));
    });

  webhooks
    .command('create')
    .description('Add an endpoint; its signing secret is shown once')
    .option('--name <name>', 'name to recognize it by')
    .option('--url <url>', 'public HTTPS URL that receives the events')
    .option('--event <event>', 'event or wildcard such as storage.file.*; repeat for more', collect)
    .option('--bucket <bucket>', 'only storage events of this bucket; repeat for more', collect)
    .addOption(environmentOption())
    .action(async (options: EndpointFlags, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      if (!options.name || !options.url || !options.event?.length) {
        throw new CliError('An endpoint needs a name, a URL and at least one event.', {
          hint: 'Pass --name, --url and --event. List the events with `nulvless webhooks events`.',
        });
      }

      const target = await scope();
      const { name, url, event: events, bucket: buckets } = options;
      const webhook = await output.task(`Adding ${name}`, () =>
        resources.createWebhook(api, target, options.env, { name, url, events, ...(buckets ? { buckets } : {}) }),
      );
      printSecret(output, webhook, `Added ${webhook.id} to ${environmentLabel(options.env)}.`);
    });

  webhooks
    .command('update')
    .description('Change an endpoint; enabling it again resets its failures')
    .argument('<id>', 'webhook id')
    .option('--name <name>', 'new name')
    .option('--url <url>', 'new URL')
    .option('--event <event>', 'replace the events; repeat for more', collect)
    .option('--bucket <bucket>', 'replace the buckets; repeat for more', collect)
    .option('--enable', 'start sending again')
    .option('--disable', 'stop sending')
    .addOption(environmentOption())
    .action(async (id: string, options: UpdateFlags, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      const changes = changesFrom(options);
      if (!Object.keys(changes).length) {
        throw new CliError('Nothing to change.', { hint: 'Pass --name, --url, --event, --bucket, --enable or --disable.' });
      }

      const target = await scope();
      const webhook = await output.task(`Updating ${id}`, () => resources.updateWebhook(api, target, options.env, id, changes));
      if (output.json) return output.data(webhook);
      output.success(`Updated ${webhook.id}.`);
    });

  webhooks
    .command('delete')
    .description('Remove an endpoint and its deliveries')
    .argument('<id>', 'webhook id')
    .addOption(environmentOption())
    .action(async (id: string, options: EnvironmentFlag, command: Command) => {
      const { api, scope, output, confirm } = await context(command.optsWithGlobals());

      const target = await scope();
      await confirm(`Remove the webhook ${id}? (${environmentLabel(options.env)})`);
      await output.task(`Removing ${id}`, () => resources.deleteWebhook(api, target, options.env, id));
      output.success(`Removed ${id}.`);
    });

  webhooks
    .command('rotate-secret')
    .description('Replace the signing secret; the old one stops working at once')
    .argument('<id>', 'webhook id')
    .addOption(environmentOption())
    .action(async (id: string, options: EnvironmentFlag, command: Command) => {
      const { api, scope, output, confirm } = await context(command.optsWithGlobals());

      const target = await scope();
      await confirm(`Replace the signing secret of ${id}? Your server must use the new one at once. (${environmentLabel(options.env)})`);
      const webhook = await output.task(`Rotating the secret of ${id}`, () =>
        resources.rotateWebhookSecret(api, target, options.env, id),
      );
      printSecret(output, webhook, `New signing secret for ${id}.`);
    });

  webhooks
    .command('test')
    .description('Send a webhook.test event to the endpoint')
    .argument('<id>', 'webhook id')
    .addOption(environmentOption())
    .action(async (id: string, options: EnvironmentFlag, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      const target = await scope();
      const delivery = await output.task(`Sending a test to ${id}`, () => resources.testWebhook(api, target, options.env, id));
      if (output.json) return output.data(delivery);
      output.success(`Queued the test delivery ${delivery.id}.`);
      output.note(`Follow it with \`nulvless webhooks deliveries ${id}\`.`);
    });

  webhooks
    .command('deliveries')
    .description('List the latest deliveries of an endpoint')
    .argument('<id>', 'webhook id')
    .addOption(environmentOption())
    .action(async (id: string, options: EnvironmentFlag, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      const target = await scope();
      output.table(
        await output.task(`Loading deliveries of ${id}`, () => resources.webhookDeliveries(api, target, options.env, id)),
        [
          { header: 'ID', value: (delivery) => delivery.id },
          { header: 'EVENT', value: (delivery) => delivery.event_type },
          {
            header: 'STATUS',
            value: (delivery) => delivery.status,
            tone: (delivery) => (delivery.status === 'failed' ? 'bad' : 'plain'),
          },
          { header: 'ATTEMPTS', value: (delivery) => String(delivery.attempts) },
          { header: 'LAST CODE', value: (delivery) => (delivery.last_status_code ? String(delivery.last_status_code) : '-') },
          { header: 'NEXT TRY', value: (delivery) => date(delivery.next_attempt_at) },
          { header: 'CREATED', value: (delivery) => date(delivery.created_at) },
        ],
        { message: `${id} has no deliveries yet.`, hint: `Send one with \`nulvless webhooks test ${id}\`.` },
      );
    });

  webhooks
    .command('resend')
    .description('Send a delivery again with the same event id')
    .argument('<delivery-id>', 'delivery id from `webhooks deliveries`')
    .addOption(environmentOption())
    .action(async (deliveryId: string, options: EnvironmentFlag, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      const target = await scope();
      const delivery = await output.task(`Resending ${deliveryId}`, () =>
        resources.resendWebhookDelivery(api, target, options.env, deliveryId),
      );
      if (output.json) return output.data(delivery);
      output.success(`Queued ${delivery.id}.`);
    });
}
