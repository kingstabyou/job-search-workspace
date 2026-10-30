# browser-careers-cli

Headless-Chrome search of one country's custom employer career sites, driven by declarative configs in `07-markets/<cc>/sites.json` (example: `../sites.example.json`). Uses the locally installed Chrome or Edge through `playwright-core`.

```bash
bun run src/cli.ts search --country gb -q "software engineer, software developer" --jobage 14 --format table
bun run src/cli.ts detail "https://careers.example.com/jobs/12345" --country gb --format plain
bun run src/cli.ts capture "https://careers.example.com/search?q=software" --scroll
bun run src/cli.ts sites --country gb
```

## Development

```bash
bun install          # playwright-core + dev types
bun run typecheck
bun run test         # unit tests + the three strategies against a local fixture site (needs Chrome or Edge)
```

If `bun install` leaves empty folders in `node_modules` (a broken global Bun cache), install with a fresh cache: `BUN_INSTALL_CACHE_DIR=<some temp dir> bun install --backend=copyfile`.
