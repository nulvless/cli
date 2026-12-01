# AGENTS.md

Guidance for AI agents working on this repository.

## Commands

```bash
npm install
npm run build        # bundles src/ to dist/index.js with tsup
npm test             # jest; specs in src/**/tests/*.spec.ts
npm run typecheck
npm run lint
node dist/index.js --help
```

Run `npm test`, `npm run typecheck` and `npm run lint` before finishing a change.

## Releasing

Bump `version` in `package.json` and `package-lock.json`, commit, then push a
matching tag (`v0.3.14`). `.github/workflows/release.yml` checks the tag against
`package.json`, runs the checks, publishes to npm with provenance through
trusted publishing and creates the GitHub release. Versions with a pre-release
suffix (`1.0.0-beta.1`) go to the `next` dist-tag. Never run `npm publish` by
hand.

## Conventions

- TypeScript, ESM, Node.js 20+. Commands live in `src/commands/`, one file per
  group, and stay thin: parse arguments, call `src/api/resources.ts`, print
  through `Output`.
- Results go to stdout, everything else to stderr. Every command supports
  `--json`; in JSON mode nothing but JSON is written.
- Never prompt when `prompter.interactive` is false. Fail with a `CliError`
  whose hint names the flag or variable to pass.
- Errors are `CliError` subclasses from `src/errors.ts` with a user-facing
  message and a hint. Messages describe what the user tried to do, never
  internal details.
- Commands on one environment use `environmentOption()` from
  `src/environment-option.ts` (`--env`, default `main`) and name the
  environment in every confirmation.
- Sudo is handled by the API client: a `protected_action_denied` answer asks
  for the code and repeats the request once. Commands do nothing special.
- Print results through `output.print`, `output.data` or `output.table`, never
  `process.stdout` directly.
- Do not use `requiredOption` or `makeOptionMandatory` on subcommands: they
  exit without the CLI's error format. Check the value in the action and throw
  a `CliError` with a hint.
- Write the failing spec first, then the code.
- No comments in code; prefer clearer names.
- The CLI never bundles, downloads or runs the Nulvless edge runtime.
