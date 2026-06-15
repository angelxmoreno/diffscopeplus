# diffscopeplus

A global CLI that wraps [diffscope](https://github.com/evalops/diffscope) and works around [v0.5.28's `model:` field bug](https://github.com/evalops/diffscope) by reading `model:` from `.diffscope.yml` and forwarding it to diffscope as `--model` on the command line.

Distributed as a single Bun-compiled native binary. Install once, use from any project.

---

## What it does

In diffscope 0.5.28, the top-level `model:` key in `.diffscope.yml` is silently ignored — diffscope hard-codes the primary review model to `claude-*`. The `base_url`, `model_weak`, `model_fast`, `model_reasoning`, `model_embedding`, tuning keys, and `exclude_patterns` all work as documented. Only the primary `model:` is broken.

`diffscope review --model ollama:qwen3.5:latest --base-url http://localhost:11434` works end-to-end. So the fix is straightforward: read `model:` from the YAML, pass it as `--model` on the CLI. That's what `diffscopeplus` does.

Without this wrapper, you either have to remember to add `--model` to every invocation (and the model string won't be in version control where your teammates can see it), or diffscope silently uses anthropic and your `bun run review` job fails on a missing API key.

---

## Install

### From a local clone (recommended for now)

```bash
git clone https://github.com/angelxmoreno/diffscopeplus.git
cd diffscopeplus
bun install
bun run build           # produces ./dist/diffscopeplus
bun link                # puts `diffscopeplus` on PATH

# Verify
which diffscopeplus
diffscopeplus           # should print usage / no-config error
```

### From npm (once published)

```bash
bun install -g diffscopeplus
# or
npm install -g diffscopeplus
```

---

## Usage

In any project, drop a `.diffscope.yml` at the repo root:

```yaml
model: ollama:qwen3.5:latest
base_url: http://localhost:11434
# ... other diffscope config
```

Then add scripts to that project's `package.json`:

```json
{
  "scripts": {
    "review": "diffscopeplus review",
    "review:staged": "diffscopeplus staged",
    "review:last-commit": "diffscopeplus last-commit",
    "review:branch": "diffscopeplus branch"
  }
}
```

Run from the project root:

```bash
bun run review               # reviews working-tree changes
bun run review:staged        # reviews staged changes
bun run review:last-commit   # reviews HEAD~1..HEAD
bun run review:branch        # reviews main...HEAD
BASE=develop bun run review:branch   # custom base
bun run review -- --strictness 3     # extra flags passed through to diffscope
```

The binary walks up from cwd to find `.diffscope.yml`, so monorepos and nested worktrees are fine.

---

## Modes

| Mode | Command | Git invocation |
|---|---|---|
| `working` (default) | `diffscopeplus` or `diffscopeplus review` | `git diff` |
| `staged` | `diffscopeplus staged` | `git diff --cached` |
| `last-commit` | `diffscopeplus last-commit` | `git diff HEAD~1` |
| `branch` | `diffscopeplus branch` | `git diff main...HEAD` (or `BASE=...`) |

The first positional arg is treated as the mode only if it doesn't start with `--`. So `diffscopeplus --strictness 3` is interpreted as "working mode + --strictness 3 passed through to diffscope", not as "mode = --strictness".

---

## Build from source

```bash
bun install
bun run build           # produces dist/diffscopeplus
./dist/diffscopeplus    # runs the binary directly
```

`build.ts` runs `bun build --compile --target=bun --outfile ./dist/diffscopeplus src/index.ts`. The resulting binary is self-contained (~30-50MB) with the Bun runtime embedded — no system Bun required to run the installed binary.

---

## Development

```bash
bun run dev             # runs src/index.ts with hot reload
bun test                # 13 config tests
bun run check           # lint:fix + check:types + test
bun run lint:fix        # biome autofix
```

---

## License

MIT. See [LICENSE](./LICENSE).
