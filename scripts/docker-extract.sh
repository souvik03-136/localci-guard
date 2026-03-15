#!/usr/bin/env bash
# ============================================================
# LocalCI Guard — Extract .vsix from Docker artifact image
# Usage: ./scripts/docker-extract.sh [output-dir]
# ============================================================
set -euo pipefail

OUTPUT_DIR="${1:-dist}"
IMAGE="localci-guard-artifact"
CONTAINER_NAME="localci-extract-$$"

mkdir -p "$OUTPUT_DIR"

echo "🐳 Building artifact image..."
docker build --target artifact -t "$IMAGE" .

echo "📦 Extracting .vsix..."
docker create --name "$CONTAINER_NAME" "$IMAGE" > /dev/null
docker cp "$CONTAINER_NAME:/artifacts/." "$OUTPUT_DIR/"
docker rm "$CONTAINER_NAME" > /dev/null

echo ""
echo "✅ Artifacts extracted to $OUTPUT_DIR/"
ls -lah "$OUTPUT_DIR"/*.vsix 2>/dev/null || echo "No .vsix found — check build logs"
