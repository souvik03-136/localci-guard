# 🛡️ LocalCI Guard

> Run GitHub Actions CI/CD checks locally **before** pushing to GitHub — built right into VS Code.

[![CI](https://github.com/your-org/localci-guard/actions/workflows/release.yml/badge.svg)](https://github.com/your-org/localci-guard/actions/workflows/release.yml)
[![VS Code Marketplace](https://img.shields.io/visual-studio-marketplace/v/localci-guard.localci-guard?label=marketplace)](https://marketplace.visualstudio.com/items?itemName=localci-guard.localci-guard)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Docker](https://img.shields.io/badge/docker-ready-blue?logo=docker)](Dockerfile)

---

## ✨ Features

| | Feature | Description |
|--|---------|-------------|
| 🔍 | **Workflow Detection** | Auto-discovers `.github/workflows/*.yml` with live YAML validation |
| ⚡ | **Local Act Runner** | Runs full workflows, individual jobs, or specific events via `act` |
| 🔒 | **Pre-Push Hook** | Automatically blocks pushes when CI fails |
| ✅ | **Pre-Commit Hook** | Runs lint + tests before every commit |
| 📊 | **Status Bar** | Live CI status: Idle / Running / Passing / Failing |
| 🌲 | **Workflow Sidebar** | Browse and run workflows, jobs, and steps visually |
| 🐳 | **Docker & act Check** | Validates dependencies, shows guided install instructions |
| ❌ | **Error Highlighting** | Inline YAML diagnostics in the editor |
| 🌐 | **Multi-Language** | Go, Python, Node.js, and generic project support |
| 🐋 | **Dockerised Build** | Full multi-stage Docker build pipeline, no local Node.js needed |

---

## 📋 Requirements

### Docker

`act` requires Docker to spin up containers.

| Platform | Command |
|----------|---------|
| macOS | `brew install --cask docker` |
| Ubuntu/Debian | `sudo apt-get install docker.io && sudo systemctl start docker` |
| Windows | [Docker Desktop](https://www.docker.com/products/docker-desktop) |

### act

| Platform | Command |
|----------|---------|
| macOS | `brew install act` |
| Linux | `curl https://raw.githubusercontent.com/nektos/act/master/install.sh \| sudo bash` |
| Windows | `choco install act-cli` or `scoop install act` |

---

## 🚀 Quick Start

### Install from VSIX

```bash
# 1 — Clone
git clone https://github.com/souvok03-136/localci-guard
cd localci-guard

# 2 — Build (requires Node.js 20+)
npm install && npm run compile

# 3 — Package
npm run package
# → localci-guard-1.0.0.vsix

# 4 — Install in VS Code
code --install-extension localci-guard-1.0.0.vsix
```

### Build with Docker (no Node.js required)

```bash
# Build and extract .vsix in one command
make docker-package
# → dist/localci-guard.vsix

# Or with docker compose directly
docker compose run --rm package
```

### Development mode

```bash
npm install
# Press F5 in VS Code → Extension Development Host opens
```

---

## 🛠️ Commands

Open the Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`):

| Command | Description |
|---------|-------------|
| `LocalCI Guard: Run Local CI` | Run CI with the default event |
| `LocalCI Guard: Run Workflow` | Pick a workflow and run it |
| `LocalCI Guard: Install Git Hooks` | Install pre-push and pre-commit hooks |
| `LocalCI Guard: Open CI Logs` | Show the output panel |
| `LocalCI Guard: Check Dependencies` | Verify Docker and act |
| `LocalCI Guard: Stop Running CI` | Cancel active run |
| `LocalCI Guard: Refresh Workflows` | Reload the sidebar |

---

## ⚙️ Configuration

```jsonc
// .vscode/settings.json or global settings.json
{
  "localci.autoRunOnSave": false,
  "localci.runOnPush": true,
  "localci.enablePreCommit": true,
  "localci.defaultEvent": "push",
  "localci.actPath": "act",
  "localci.dockerPath": "docker",
  "localci.timeout": 300,
  "localci.verbose": false
}
```

---

## 🌐 Multi-Language Support

| Language | Detected By | Lint | Tests |
|----------|-------------|------|-------|
| **Go** | `go.mod` | `golangci-lint` / `go vet` | `go test ./... -short` |
| **Python** | `requirements.txt` / `pyproject.toml` | `flake8` | `pytest -q` |
| **Node.js** | `package.json` | `eslint` / `npm run lint` | `npm test` |
| **Generic** | fallback | workflow only | workflow only |

---

## 🐳 Docker

### Build targets

| Target | Purpose |
|--------|---------|
| `base` | Alpine + system deps |
| `deps` | npm ci layer |
| `builder` | TypeScript compiled |
| `tester` | Tests run |
| `packager` | .vsix built |
| `artifact` | Minimal image with just the .vsix |

```bash
# Build the artifact image
docker build --target artifact -t localci-guard-artifact .

# Extract the .vsix from the image
./scripts/docker-extract.sh dist/
```

### docker compose services

```bash
docker compose run --rm lint      # ESLint
docker compose run --rm test      # unit tests
docker compose run --rm package   # build .vsix → dist/
docker compose run --rm release   # full pipeline
```

---

## 🏗️ Architecture

```
src/
├── extension.ts             entry point, wires everything
├── commands/
│   ├── runCI.ts             Run CI / workflow / job commands
│   └── installHooks.ts      git hook install/uninstall
├── services/
│   ├── actRunner.ts         spawns act, streams logs, owns CIStatus
│   ├── workflowParser.ts    parses YAML, validates, emits diagnostics
│   ├── gitHookManager.ts    writes pre-push/pre-commit scripts
│   └── dockerChecker.ts     checks docker + act, shows install guide
├── ui/
│   ├── statusBar.ts         bottom-bar status indicator
│   └── workflowTreeView.ts  sidebar tree provider
└── utils/
    ├── logger.ts            output channel wrapper
    └── shell.ts             safe spawn/execFile + sanitisation
```

---

## 🔒 Security

- All shell commands use `spawn` / `execFile` with **`shell: false`** — no injection possible
- User arguments pass through `sanitizeArg()` (strips metacharacters) before use
- Path traversal prevented by `validatePath()` checks
- Existing git hooks are **backed up** before overwriting
- No credentials or tokens are ever written to logs
- Nothing executes without explicit user action

---

## 📦 Publishing a GitHub Release

### 1. Add GitHub repository secrets

Go to your repo → **Settings → Secrets and variables → Actions** and add:

| Secret | Value |
|--------|-------|
| `VSCE_PAT` | Your VS Code Marketplace Personal Access Token |
| `OVSX_TOKEN` | Your Open VSX token (optional) |

Create a **GitHub Actions environment** named `marketplace`.

### 2. Cut a release

```bash
# Automated (recommended)
./scripts/release.sh patch    # bumps 1.0.0 → 1.0.1, commits, tags, pushes

# Manual
npm version patch
git add package.json CHANGELOG.md
git commit -m "chore: release v1.0.1"
git tag v1.0.1
git push origin main --tags
```

### 3. What happens automatically

```
git push tag
    │
    ▼
GitHub Actions: release.yml
    ├── lint
    ├── build (TypeScript compile)
    ├── test (unit tests)
    ├── docker (build + push image to GHCR)
    ├── package (build .vsix)
    ├── release (create GitHub Release, attach .vsix)
    └── publish-marketplace (VS Code Marketplace + Open VSX)
```

---

## 🛠️ Makefile Reference

```bash
make help           # list all targets
make install        # npm ci
make build          # compile TypeScript
make lint           # run ESLint
make test           # run unit tests
make package        # build .vsix locally → dist/
make release        # lint + test + package (local)
make publish        # publish to marketplace (needs VSCE_PAT)

make docker-build   # build Docker image
make docker-lint    # lint in Docker
make docker-test    # tests in Docker
make docker-package # build .vsix in Docker → dist/
make docker-release # full pipeline in Docker

make bump-patch     # 1.0.0 → 1.0.1
make bump-minor     # 1.0.0 → 1.1.0
make bump-major     # 1.0.0 → 2.0.0

make check-deps     # verify node/npm/docker/act/git
make clean          # remove out/ and dist/
make clean-all      # remove everything including node_modules
```

---

## 🤝 Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for development setup, coding standards, and PR process.

## 📜 Changelog

See [CHANGELOG.md](CHANGELOG.md).

## 🔐 Security

See [SECURITY.md](SECURITY.md) to report vulnerabilities privately.

## 📄 License

[MIT](LICENSE) © LocalCI Guard Contributors
