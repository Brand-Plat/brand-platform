# The image `pnpm ci:local` runs each CI job in (tools/ci-local/run.mjs). It stands in for GitHub's ubuntu-latest
# runner: Ubuntu 24.04, git, Python 3.12 with venv, the PostgreSQL client, the libraries Chromium needs, and the node and
# pnpm versions that package.json pins in devEngines (the build arguments; run.mjs passes them and tags the image with them).
FROM ubuntu:24.04@sha256:b70dd3c4c01054b2d52f59986b17a9b070612a0a8eee1bc8a8dde885bd120e18

ARG NODE_VERSION
ARG PNPM_VERSION
ARG PLAYWRIGHT_VERSION

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl git xz-utils python3 python3-venv python3-pip \
    python-is-python3 postgresql-client jq libatomic1 \
 && rm -rf /var/lib/apt/lists/*

# Node from nodejs.org, checked against the release's published SHA-256 list.
RUN set -eu; cd /tmp; \
    file="node-v${NODE_VERSION}-linux-x64.tar.xz"; \
    curl -fsSLO "https://nodejs.org/dist/v${NODE_VERSION}/${file}"; \
    curl -fsSLO "https://nodejs.org/dist/v${NODE_VERSION}/SHASUMS256.txt"; \
    grep " ${file}\$" SHASUMS256.txt | sha256sum -c -; \
    tar -xJf "${file}" -C /usr/local --strip-components=1; \
    rm -f "${file}" SHASUMS256.txt; \
    npm install -g "pnpm@${PNPM_VERSION}"; \
    node --version; pnpm --version

# The system libraries of Chromium, as the pinned Playwright lists them; the job downloads the browser itself (T0-148).
RUN npx --yes "playwright@${PLAYWRIGHT_VERSION}" install-deps chromium \
 && rm -rf /var/lib/apt/lists/* /root/.npm

# GitHub's runner works as a non-root user; some tests (file permissions, git safe.directory) behave differently as root.
RUN useradd --create-home --shell /bin/bash runner
USER runner
WORKDIR /home/runner
# the pnpm store is a named volume (run.mjs); created here so the volume belongs to runner
RUN mkdir -p /home/runner/.local/share/pnpm
