# Contributing to LocalCI Guard

Thank you for your interest in contributing! This document covers everything you need to get started.

---

## Table of Contents

- [Development Setup](#development-setup)
- [Project Structure](#project-structure)
- [Workflow](#workflow)
- [Coding Standards](#coding-standards)
- [Testing](#testing)
- [Submitting a PR](#submitting-a-pr)
- [Release Process](#release-process)

---

## Development Setup

### Prerequisites

- **Node.js** 20+ and **npm** 10+
- **VS Code** 1.85+
- **Docker** (for Dockerised builds)
- **Git**

### Option A — Local setup

```bash
git clone https://github.com/souvik03-136/localci-guard
cd localci-guard
npm install
npm run compile
```

Press **F5** in VS Code to launch the Extension Development Host.

### Option B — Docker (no Node.js required on host)

```bash
# Build
make docker-build

# Lint
make docker-lint

# Test
make docker-test

# Package → dist/
make docker-package
```

---

## Project Structure

```
localci-guard/
├── src/
│   ├── extension.ts            # Entry point — wires all services together
│   ├── commands/
│   │   ├── runCI.ts            # Run CI / workflow / job commands
│   │   └── installHooks.ts     # Git hook install/uninstall
│   ├── services/
│   │   ├── actRunner.ts        # Runs `act`, streams output, manages state
│   │   ├── workflowParser.ts   # Parses YAML, validates, emits diagnostics
│   │   ├── gitHookManager.ts   # Writes pre-push / pre-commit hook scripts
│   │   └── dockerChecker.ts    # Checks Docker + act availability
│   ├── ui/
│   │   ├── statusBar.ts        # Bottom-bar status indicator
│   │   └── workflowTreeView.ts # Sidebar tree provider
│   └── utils/
│       ├── logger.ts           # Output channel wrapper
│       └── shell.ts            # Safe process execution + sanitisation
├── src/test/
│   ├── runTest.ts              # Standalone test runner
│   └── suite/
│       ├── index.ts            # Mocha runner
│       └── extension.test.ts  # Unit tests
├── .github/
│   ├── workflows/
│   │   ├── release.yml         # CI/CD + GitHub Release + Marketplace publish
│   │   └── pr-validate.yml     # PR validation
│   ├── ISSUE_TEMPLATE/
│   ├── PULL_REQUEST_TEMPLATE.md
│   └── dependabot.yml
├── Dockerfile                  # Multi-stage build
├── docker-compose.yml          # Dev/CI services
├── Makefile                    # Developer task runner
├── package.json
└── tsconfig.json
```

---

## Workflow

```
feature branch → PR → pr-validate.yml → review → merge to main
                                                        ↓
                                               release.yml (lint/build/test/docker)
                                                        ↓
                                               git tag v1.x.x
                                                        ↓
                                       GitHub Release + Marketplace publish
```

---

## Coding Standards

- **TypeScript strict mode** — no `any`, no unused variables
- **No shell injection** — always use `execFile`/`spawn` with `shell: false`; sanitise all args with `sanitizeArg()`
- **Services are stateless** where possible; state lives in `ActRunner`
- **All public methods** must have JSDoc comments
- **Errors** should be caught, logged with `logger.error()`, and surfaced to the user via `vscode.window.showErrorMessage()`
- **No `console.log`** — use `logger` from `src/utils/logger.ts`

### ESLint

```bash
npm run lint        # check
npm run lint -- --fix   # auto-fix
```

---

## Testing

### Unit tests (no VS Code required)

```bash
npm run compile
npm test
```

### Manual testing in VS Code

1. Press **F5** to open Extension Development Host
2. Open a project that has `.github/workflows/`
3. Run commands via the Command Palette (`Ctrl+Shift+P`)
4. Check the **LocalCI Guard Logs** output panel

### Adding a test

Add your test to `src/test/suite/extension.test.ts` using `describe` / `it` / `assert`.

---

## Submitting a PR

1. Fork the repo and create a branch: `git checkout -b feat/my-feature`
2. Make your changes following the coding standards above
3. Run `npm run lint && npm run compile && npm test`
4. Commit with a conventional commit message: `feat: add X`, `fix: correct Y`
5. Push and open a PR against `main`
6. Fill in the PR template

---

## Release Process

Releases are fully automated via GitHub Actions. To cut a release:

```bash
# Bump version (choose one)
make bump-patch   # 1.0.0 → 1.0.1
make bump-minor   # 1.0.0 → 1.1.0
make bump-major   # 1.0.0 → 2.0.0

# Commit + tag
git add package.json CHANGELOG.md
git commit -m "chore: release v$(node -p "require('./package.json').version")"
git tag "v$(node -p "require('./package.json').version")"
git push origin main --tags
```

The `release.yml` workflow will then:
1. Lint, build, and test
2. Push a Docker image to GHCR
3. Package the `.vsix`
4. Create a GitHub Release with the VSIX attached
5. Publish to the VS Code Marketplace (stable tags only)

---

## Questions?

Open a [Discussion](https://github.com/souvik03-136/localci-guard/discussions) or file an [Issue](https://github.com/souvik03-136/localci-guard/issues).
