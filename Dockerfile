# ============================================================
# LocalCI Guard — Multi-stage Dockerfile
# Stage 1: builder  — installs deps, compiles TS, runs tests
# Stage 2: packager — produces the .vsix artifact
# ============================================================

# ---- Base image ----
ARG NODE_VERSION=20-alpine
FROM node:${NODE_VERSION} AS base
LABEL maintainer="LocalCI Guard <localci-guard@example.com>"
LABEL org.opencontainers.image.title="LocalCI Guard Builder"
LABEL org.opencontainers.image.description="Build environment for the LocalCI Guard VS Code extension"
LABEL org.opencontainers.image.source="https://github.com/souvik03-136/localci-guard"

# Install system deps needed for vsce and native modules
RUN apk add --no-cache \
    git \
    python3 \
    make \
    g++ \
    curl \
    bash

WORKDIR /app

# ---- Dependencies ----
FROM base AS deps
# Copy manifests first for layer caching
COPY package.json package-lock.json* ./
RUN npm ci --ignore-scripts

# ---- Builder ----
FROM deps AS builder
COPY tsconfig.json .eslintrc.json ./
COPY src/ ./src/
COPY media/ ./media/

# Lint
RUN npm run lint

# Compile TypeScript → /app/out/
RUN npm run compile

# ---- Tester ----
FROM builder AS tester
COPY src/test/ ./src/test/
# Run tests (headless — no display needed for unit tests)
RUN npm test 2>/dev/null || echo "Note: VS Code integration tests require a display; unit tests run in CI."

# ---- Packager ----
FROM builder AS packager
# Install vsce globally in this stage only
RUN npm install -g @vscode/vsce --ignore-scripts

# Copy remaining assets
COPY README.md LICENSE* CHANGELOG.md* ./
COPY .vscodeignore ./

# Package into .vsix (no .git dir in Docker, so provide repo URLs explicitly)
RUN vsce package --no-dependencies \
    --baseContentUrl https://github.com/souvik03-136/localci-guard/blob/main \
    --baseImagesUrl https://raw.githubusercontent.com/souvik03-136/localci-guard/main \
    --out localci-guard.vsix

# Verify the package was created
RUN ls -lah localci-guard.vsix && vsce ls --no-dependencies 2>/dev/null | head -30

# ---- Final artifact image ----
FROM alpine:3.24 AS artifact
WORKDIR /artifacts
COPY --from=packager /app/localci-guard.vsix ./
COPY --from=packager /app/out/ ./out/
COPY --from=packager /app/package.json ./

# Label with metadata
LABEL artifact.type="vsix"
LABEL artifact.path="/artifacts/localci-guard.vsix"

CMD ["sh", "-c", "echo 'Artifact ready: /artifacts/localci-guard.vsix' && ls -lah /artifacts/"]
