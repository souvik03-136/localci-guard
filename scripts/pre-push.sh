#!/bin/sh
# LocalCI Guard — Development pre-push hook (for contributors)
# Installed via: make hooks

set -e

echo ""
echo "┌─────────────────────────────────────┐"
echo "│   LocalCI Guard — Pre-Push Check    │"
echo "└─────────────────────────────────────┘"

FAILED=0

echo ""
echo "1/3 Lint..."
npm run lint 2>&1
if [ $? -ne 0 ]; then
  echo "❌ Lint failed."
  FAILED=1
else
  echo "✅ Lint passed."
fi

echo ""
echo "2/3 Compile..."
npm run compile 2>&1
if [ $? -ne 0 ]; then
  echo "❌ Compile failed."
  FAILED=1
else
  echo "✅ Compile passed."
fi

echo ""
echo "3/3 Tests..."
npm test 2>&1
if [ $? -ne 0 ]; then
  echo "❌ Tests failed."
  FAILED=1
else
  echo "✅ Tests passed."
fi

echo ""

if [ "$FAILED" -ne 0 ]; then
  echo "╔══════════════════════════════════════╗"
  echo "║   ❌  Pre-push checks FAILED         ║"
  echo "╚══════════════════════════════════════╝"
  echo ""
  echo "Fix the issues above before pushing."
  echo "To bypass: git push --no-verify"
  exit 1
fi

echo "╔══════════════════════════════════════╗"
echo "║   ✅  Pre-push checks PASSED         ║"
echo "╚══════════════════════════════════════╝"
echo ""
exit 0
