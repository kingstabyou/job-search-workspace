# jobspy-cli

Indeed / Glassdoor search for any country python-jobspy supports, wrapped in the portal-skill CLI contract. Personal use only.

```bash
bun run src/cli.ts search -q "software developer" -c uk -l "Manchester" --jobage 14 --format table
bun run src/cli.ts detail in-08d8bf62cb788db3 --format plain
```

Needs a Python environment with `python-jobspy==1.2.0`; see `../SKILL.md` Setup. `JOBSPY_PYTHON` overrides the interpreter path.

## Development

```bash
bun install          # dev types only
bun run typecheck
bun run test         # unit + flag validation + one small live Indeed search
```
