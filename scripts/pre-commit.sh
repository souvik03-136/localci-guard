#!/bin/sh
# LocalCI Guard — Development pre-commit hook (for contributors)
# Installed via: make hooks

set -e

echo ""
echo "┌─────────────────────────────────────┐"
echo "│  LocalCI Guard — Pre-Commit Check   │"
echo "└─────────────────────────────────────┘"

FAILED=0

echo ""
echo "1/2 Linting..."
npm run lint 2>&1
if [ $? -ne 0 ]; then
  echo "❌ Lint failed."
  FAILED=1
else
  echo "✅ Lint passed."
fi

echo ""
echo "2/2 Type-checking..."
npx tsc --noEmit 2>&1
if [ $? -ne 0 ]; then
  echo "❌ Type-check failed."
  FAILED=1
else
  echo "✅ Type-check passed."
fi

echo ""

if [ "$FAILED" -ne 0 ]; then
  echo "╔══════════════════════════════════════╗"
  echo "║  ❌  Pre-commit checks FAILED        ║"
  echo "╚══════════════════════════════════════╝"
  echo ""
  echo "Fix the issues above, then: git add . && git commit"
  echo "To bypass: git commit --no-verify"
  exit 1
fi

echo "╔══════════════════════════════════════╗"
echo "║  ✅  Pre-commit checks PASSED        ║"
echo "╚══════════════════════════════════════╝"
echo ""
exit 0
