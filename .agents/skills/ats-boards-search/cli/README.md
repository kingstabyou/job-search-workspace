# ats-boards-cli

Search one country's postings on employers' own career boards (Greenhouse, Lever, Ashby, SmartRecruiters, Workday, Oracle Recruiting Cloud, Njoyn) through their public job-board APIs. Zero runtime dependencies; Bun only.

```bash
bun run src/cli.ts search --country gb -q "software engineer" --format table
bun run src/cli.ts detail <id|url> --country gb --format plain
bun run src/cli.ts employers --country gb
bun run src/cli.ts detect "Acme Ltd" --country gb --add
```

The employer list and country come from `07-markets/<cc>/employers.json` at the workspace root (written by `/market-setup`), or from `--employers <path>`. Schema and flags: `../SKILL.md`. Endpoints: `../url-reference.md`.

## Development

```bash
bun install          # dev types only (typescript, @types/bun)
bun test             # unit tests + one live test (a public Ashby board, filtered to the UK)
bunx tsc --noEmit    # type-check
```

If `bun install` leaves `node_modules/@types/bun` empty (a Bun cache issue seen on Windows), reinstall with a fresh cache: `BUN_INSTALL_CACHE_DIR=<empty dir> bun install --backend=copyfile`.

Source layout: `src/market.ts` (country matching), `src/registry.ts` (employers.json), `src/ats.ts` (one adapter per ATS), `src/helpers.ts` (fetching, text, dates), `src/commands/*` (search, detail, employers + detect).
