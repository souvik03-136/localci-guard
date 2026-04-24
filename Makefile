# ============================================================
# LocalCI Guard — Makefile
# Usage: make <target>
# ============================================================

SHELL := /bin/bash
.ONESHELL:

# Config
IMAGE_NAME     := localci-guard
REGISTRY       := ghcr.io/souvik03-136
VERSION        := $(shell node -p "require('./package.json').version" 2>/dev/null || echo "0.0.0")
VSIX_NAME      := localci-guard-$(VERSION).vsix
DIST_DIR       := dist
DOCKER_BUILDER := $(IMAGE_NAME)-builder

# Colors
BOLD   := \033[1m
RESET  := \033[0m
GREEN  := \033[32m
YELLOW := \033[33m
RED    := \033[31m
CYAN   := \033[36m

.PHONY: all help install build lint test package release publish \
        docker-build docker-lint docker-test docker-package docker-release \
        clean clean-all dev watch version bump-patch bump-minor bump-major \
        hooks check-deps

# Default
all: build

## help: Show this help
help:
	@echo ""
	@echo "$(BOLD)LocalCI Guard $(VERSION) — Available targets$(RESET)"
	@echo ""
	@grep -E '^## ' Makefile | sed 's/## /  /' | column -t -s ':'
	@echo ""

# ============================================================
# Local development (requires Node.js)
# ============================================================

## install: Install npm dependencies
install:
	@echo "$(CYAN)Installing dependencies...$(RESET)"
	npm ci

## build: Compile TypeScript
build: install
	@echo "$(CYAN)Compiling TypeScript...$(RESET)"
	npm run compile
	@echo "$(GREEN)✅ Build complete → out/$(RESET)"

## lint: Run ESLint
lint: install
	@echo "$(CYAN)Running lint...$(RESET)"
	npm run lint
	@echo "$(GREEN)✅ Lint passed$(RESET)"

## test: Run tests
test: build
	@echo "$(CYAN)Running tests...$(RESET)"
	npm test
	@echo "$(GREEN)✅ Tests passed$(RESET)"

## watch: Watch mode (dev)
watch: install
	@echo "$(CYAN)Starting TypeScript watch...$(RESET)"
	npm run watch

## package: Build .vsix package locally
package: lint test
	@echo "$(CYAN)Packaging extension...$(RESET)"
	mkdir -p $(DIST_DIR)
	npx vsce package --no-dependencies --out $(DIST_DIR)/$(VSIX_NAME)
	@echo "$(GREEN)✅ Package ready: $(DIST_DIR)/$(VSIX_NAME)$(RESET)"

# ============================================================
# Docker-based builds (no Node.js required on host)
# ============================================================

## docker-build: Build Docker image
docker-build:
	@echo "$(CYAN)Building Docker image...$(RESET)"
	docker build --target builder -t $(DOCKER_BUILDER) .
	@echo "$(GREEN)✅ Docker image built$(RESET)"

## docker-lint: Run lint inside Docker
docker-lint:
	@echo "$(CYAN)Running lint in Docker...$(RESET)"
	docker compose run --rm lint
	@echo "$(GREEN)✅ Lint passed$(RESET)"

## docker-test: Run tests inside Docker
docker-test:
	@echo "$(CYAN)Running tests in Docker...$(RESET)"
	docker compose run --rm test
	@echo "$(GREEN)✅ Tests passed$(RESET)"

## docker-package: Build .vsix inside Docker → dist/
docker-package:
	@echo "$(CYAN)Packaging in Docker...$(RESET)"
	mkdir -p $(DIST_DIR)
	docker compose run --rm -v "$(PWD)/$(DIST_DIR):/artifacts" package
	@echo "$(GREEN)✅ Package ready: $(DIST_DIR)/localci-guard.vsix$(RESET)"

## docker-release: Full release pipeline in Docker
docker-release:
	@echo "$(CYAN)Running full release pipeline in Docker...$(RESET)"
	mkdir -p $(DIST_DIR)
	docker compose run --rm -v "$(PWD)/$(DIST_DIR):/artifacts" release
	# Rename to versioned filename
	if [ -f "$(DIST_DIR)/localci-guard.vsix" ]; then \
	  cp "$(DIST_DIR)/localci-guard.vsix" "$(DIST_DIR)/$(VSIX_NAME)"; \
	  echo "$(GREEN)✅ Release ready: $(DIST_DIR)/$(VSIX_NAME)$(RESET)"; \
	fi

## docker-publish: Publish to VS Code Marketplace via Docker
docker-publish:
	@if [ -z "$(VSCE_PAT)" ]; then echo "$(RED)❌ VSCE_PAT not set$(RESET)"; exit 1; fi
	@echo "$(CYAN)Publishing to VS Code Marketplace...$(RESET)"
	docker compose run --rm -e VSCE_PAT="$(VSCE_PAT)" publish
	@echo "$(GREEN)✅ Published$(RESET)"

# ============================================================
# Release management
# ============================================================

## release: Full local release (lint + test + package)
release: lint test package
	@echo ""
	@echo "$(GREEN)$(BOLD)✅ Release $(VERSION) ready$(RESET)"
	@echo "   Artifact: $(DIST_DIR)/$(VSIX_NAME)"
	@echo ""
	@echo "Next steps:"
	@echo "  1. git tag v$(VERSION)"
	@echo "  2. git push origin v$(VERSION)"
	@echo "  3. GitHub Actions will publish the release automatically"

## publish: Publish to VS Code Marketplace
publish: release
	@if [ -z "$(VSCE_PAT)" ]; then echo "$(RED)❌ VSCE_PAT not set. Export VSCE_PAT=<token>$(RESET)"; exit 1; fi
	@echo "$(CYAN)Publishing to VS Code Marketplace...$(RESET)"
	npx vsce publish --no-dependencies --pat "$(VSCE_PAT)"
	@echo "$(GREEN)✅ Published$(RESET)"

## bump-patch: Bump patch version (0.0.X)
bump-patch:
	npm version patch --no-git-tag-version
	@echo "$(GREEN)✅ Bumped to $(shell node -p "require('./package.json').version")$(RESET)"

## bump-minor: Bump minor version (0.X.0)
bump-minor:
	npm version minor --no-git-tag-version
	@echo "$(GREEN)✅ Bumped to $(shell node -p "require('./package.json').version")$(RESET)"

## bump-major: Bump major version (X.0.0)
bump-major:
	npm version major --no-git-tag-version
	@echo "$(GREEN)✅ Bumped to $(shell node -p "require('./package.json').version")$(RESET)"

## version: Show current version
version:
	@echo "$(VERSION)"

# ============================================================
# Git hooks
# ============================================================

## hooks: Install development git hooks (using pre-commit framework)
hooks:
	@echo "$(CYAN)Installing git hooks...$(RESET)"
	@if command -v pre-commit >/dev/null 2>&1; then \
	  pre-commit install; \
	else \
	  echo "$(YELLOW)pre-commit not installed. Using custom hooks.$(RESET)"; \
	  cp scripts/pre-commit.sh .git/hooks/pre-commit && chmod +x .git/hooks/pre-commit; \
	  cp scripts/pre-push.sh .git/hooks/pre-push && chmod +x .git/hooks/pre-push; \
	fi
	@echo "$(GREEN)✅ Hooks installed$(RESET)"

# ============================================================
# Utilities
# ============================================================

## check-deps: Verify all required tools are installed
check-deps:
	@echo "$(CYAN)Checking dependencies...$(RESET)"
	@command -v node >/dev/null 2>&1 && echo "$(GREEN)✅ node: $$(node --version)$(RESET)" || echo "$(RED)❌ node not found$(RESET)"
	@command -v npm  >/dev/null 2>&1 && echo "$(GREEN)✅ npm:  $$(npm --version)$(RESET)"  || echo "$(RED)❌ npm not found$(RESET)"
	@command -v docker >/dev/null 2>&1 && echo "$(GREEN)✅ docker: $$(docker --version | head -1)$(RESET)" || echo "$(YELLOW)⚠️  docker not found$(RESET)"
	@command -v act  >/dev/null 2>&1 && echo "$(GREEN)✅ act:  $$(act --version)$(RESET)"  || echo "$(YELLOW)⚠️  act not found (optional for dev)$(RESET)"
	@command -v git  >/dev/null 2>&1 && echo "$(GREEN)✅ git:  $$(git --version)$(RESET)"  || echo "$(RED)❌ git not found$(RESET)"

## clean: Remove build output
clean:
	@echo "$(CYAN)Cleaning build output...$(RESET)"
	rm -rf out/ $(DIST_DIR)/
	@echo "$(GREEN)✅ Cleaned$(RESET)"

## clean-all: Remove build output + node_modules + docker volumes
clean-all: clean
	@echo "$(CYAN)Deep cleaning...$(RESET)"
	rm -rf node_modules/
	docker compose down -v 2>/dev/null || true
	docker rmi $(DOCKER_BUILDER) $(IMAGE_NAME)-packager 2>/dev/null || true
	@echo "$(GREEN)✅ Deep clean complete$(RESET)"
