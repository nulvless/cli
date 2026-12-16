import type { Command } from 'commander';
import { resources } from '../api/resources';
import type { ContextFactory } from '../context';
import { CliError } from '../errors';
import { examples } from '../ui/help';

export function registerAppCommands(program: Command, context: ContextFactory) {
  const apps = program
    .command('apps')
    .description('Add services from the marketplace to a project, such as Storage or Webhooks')
    .addHelpText('after', examples(['nulvless apps list', 'nulvless apps install webhooks']));

  apps
    .command('list')
    .description('List the apps a project can install and which it has')
    .action(async (_options: unknown, command: Command) => {
      const { api, scope, output } = await context(command.optsWithGlobals());

      const target = await scope();
      output.table(
        await output.task(`Loading apps of ${target.project}`, () => resources.applications(api, target)),
        [
          { header: 'APP', value: (app) => app.code },
          { header: 'NAME', value: (app) => app.name },
          { header: 'INSTALLED', value: (app) => (app.installed ? 'yes' : '') },
          { header: 'ABOUT', value: (app) => app.tagline },
        ],
        { message: 'No apps are available for this project.' },
      );
    });

  apps
    .command('install')
    .description('Install an app in every environment of the project')
    .argument('<app>', 'app from `apps list`, such as webhooks')
    .action(async (code: string, _options: unknown, command: Command) => {
      const { api, scope, output, confirm } = await context(command.optsWithGlobals());

      const target = await scope();
      const available = await output.task(`Loading apps of ${target.project}`, () => resources.applications(api, target));
      const app = available.find((candidate) => candidate.code === code);
      if (!app) {
        throw new CliError(`There is no app called ${code}.`, { hint: 'See the apps you can install with `nulvless apps list`.' });
      }
      if (app.installed) {
        if (output.json) return output.data(app);
        return output.success(`${app.name} is already installed in ${target.project}.`);
      }

      await confirm(`Install ${app.name} in every environment of ${target.project}?`);
      await output.task(`Installing ${app.name}`, () => resources.installApplication(api, target, app.code));
      if (output.json) return output.data({ ...app, installed: true });
      output.success(`Installed ${app.name} in ${target.project}.`);
      output.note('Its environments are set up in a new deploy. Follow it with `nulvless deployments list`.');
    });
}
