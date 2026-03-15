#!/usr/bin/env bash
# ============================================================
# LocalCI Guard — Release Script
# Usage: ./scripts/release.sh [patch|minor|major]
#
# This script:
#   1. Bumps the version in package.json
#   2. Updates CHANGELOG.md
#   3. Commits and tags the release
#   4. Pushes to GitHub → triggers the release.yml workflow
# ============================================================
set -euo pipefail

BUMP="${1:-patch}"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

cd "$REPO_ROOT"

# ---- Colours ----
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
CYAN='\033[0;36m'
BOLD='\033[1m'
RESET='\033[0m'

info()    { echo -e "${CYAN}→ $*${RESET}"; }
success() { echo -e "${GREEN}✅ $*${RESET}"; }
warn()    { echo -e "${YELLOW}⚠️  $*${RESET}"; }
error()   { echo -e "${RED}❌ $*${RESET}"; exit 1; }

# ---- Checks ----
command -v node  >/dev/null || error "node is required"
command -v npm   >/dev/null || error "npm is required"
command -v git   >/dev/null || error "git is required"

# Ensure working tree is clean
if [[ -n "$(git status --porcelain)" ]]; then
  error "Working tree is not clean. Commit or stash changes first."
fi

# Ensure on main branch
BRANCH=$(git rev-parse --abbrev-ref HEAD)
if [[ "$BRANCH" != "main" ]]; then
  warn "You are on branch '$BRANCH', not 'main'. Continue? (y/N)"
  read -r confirm
  [[ "$confirm" == "y" ]] || exit 1
fi

# ---- Bump version ----
info "Bumping $BUMP version..."
npm version "$BUMP" --no-git-tag-version

VERSION=$(node -p "require('./package.json').version")
TAG="v$VERSION"

echo ""
echo -e "${BOLD}Preparing release $TAG${RESET}"
echo ""

# ---- Update CHANGELOG ----
TODAY=$(date +%Y-%m-%d)
CHANGELOG="CHANGELOG.md"

if grep -q "\[Unreleased\]" "$CHANGELOG"; then
  info "Updating CHANGELOG.md..."
  # Move [Unreleased] items to new version section
  sed -i.bak \
    "s/## \[Unreleased\]/## [Unreleased]\n\n## [$VERSION] - $TODAY/" \
    "$CHANGELOG"
  rm -f "${CHANGELOG}.bak"

  # Update comparison links at bottom
  if grep -q "\[Unreleased\]:" "$CHANGELOG"; then
    PREV_TAG=$(git describe --tags --abbrev=0 2>/dev/null || echo "")
    if [[ -n "$PREV_TAG" ]]; then
      sed -i.bak \
        "s|\[Unreleased\]: .*|\[Unreleased\]: https://github.com/your-org/localci-guard/compare/$TAG...HEAD\n[$VERSION]: https://github.com/your-org/localci-guard/compare/$PREV_TAG...$TAG|" \
        "$CHANGELOG"
      rm -f "${CHANGELOG}.bak"
    fi
  fi
  success "CHANGELOG.md updated"
else
  warn "No [Unreleased] section found in CHANGELOG.md — skipping update"
fi

# ---- Git commit + tag ----
info "Committing version bump..."
git add package.json "$CHANGELOG"
git commit -m "chore: release $TAG"

info "Creating tag $TAG..."
git tag -a "$TAG" -m "Release $TAG"

# ---- Summary ----
echo ""
echo -e "${BOLD}${GREEN}Release $TAG prepared!${RESET}"
echo ""
echo "Pending actions:"
echo "  git push origin main --tags"
echo ""
echo "This will trigger:"
echo "  1. GitHub Actions: lint → build → test → Docker push"
echo "  2. VSIX package build"
echo "  3. GitHub Release creation with .vsix attached"
echo "  4. VS Code Marketplace publish (stable releases)"
echo ""

read -rp "Push now? (y/N) " push_confirm
if [[ "$push_confirm" == "y" ]]; then
  info "Pushing to GitHub..."
  git push origin main --tags
  success "Pushed! Monitor at: https://github.com/your-org/localci-guard/actions"
else
  warn "Not pushed. Run: git push origin main --tags"
fi
