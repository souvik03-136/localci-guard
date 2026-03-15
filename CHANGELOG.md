# Changelog

All notable changes to LocalCI Guard are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
This project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

## [1.0.0] - 2024-01-01

### Added
- Automatic `.github/workflows/*.yml` detection and YAML validation
- Inline diagnostic errors for invalid workflow files
- `act` CLI integration to run GitHub Actions locally
- Run entire workflow, individual jobs, or specific events (`push`, `pull_request`, `workflow_dispatch`)
- Streaming log output to **LocalCI Guard Logs** output panel
- Pre-push git hook — blocks push if CI fails
- Pre-commit git hook — runs lint + tests before every commit
- Status bar indicator: Idle / Running / Passing / Failing
- Sidebar tree view listing workflows, jobs, and steps
- Context menu actions: Run Workflow, Run Job
- Docker & `act` dependency checker with installation guide
- Multi-language support: Go (`golangci-lint`, `go test`), Python (`flake8`, `pytest`), Node.js (`eslint`, `npm test`), Generic
- Full configuration via `settings.json` (`localci.*` namespace)
- Auto-run CI on workflow file save (`localci.autoRunOnSave`)
- Backup of existing git hooks before overwriting
- Shell argument sanitisation to prevent injection
- Dockerised build pipeline (multi-stage `Dockerfile`)
- `docker-compose.yml` for build / lint / test / package / release services
- GitHub Actions release workflow: lint → build → test → Docker push → VSIX package → GitHub Release → Marketplace publish
- Dependabot config for automated dependency updates
- Full unit test suite (no VS Code required)
- `Makefile` with targets for all dev and CI tasks
- `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`

[Unreleased]: https://github.com/your-org/localci-guard/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/your-org/localci-guard/releases/tag/v1.0.0
