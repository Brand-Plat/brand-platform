#!/usr/bin/env bash
# One-time setup for running Claude Code with its sandbox in WSL2 Ubuntu (factory/DECISIONS.md FD-004). Native
# Windows has no Claude Code sandbox; Linux and WSL2 have one, built on bubblewrap and socat.
#
#   wsl -d Ubuntu -- bash tools/sandbox/setup-wsl.sh        (asks for your Ubuntu password once, for apt)
#
# Then, in Ubuntu, start Claude Code in a Linux clone of the repository (a clone under /mnt/c is slow and mixes
# Windows and Linux node_modules) with these settings on top of the project's own:
#
#   claude --settings tools/sandbox/claude-settings.json
#
# Claude Code refuses to start if the sandbox cannot run (failIfUnavailable), so a missing package shows at once.
set -euo pipefail
need=()
for pkg in bubblewrap socat python3.12-venv postgresql-client; do
  dpkg -s "$pkg" >/dev/null 2>&1 || need+=("$pkg")
done
if [ ${#need[@]} -gt 0 ]; then
  echo "installing: ${need[*]}"
  sudo apt-get update -q
  sudo apt-get install -y -q "${need[@]}"
fi
bwrap --ro-bind / / --dev /dev true && echo "bubblewrap runs" || {
  echo "bubblewrap cannot create a sandbox. On Ubuntu, AppArmor can block it; follow the Linux and WSL2 section of" >&2
  echo "Claude Code's sandbox setup page (code.claude.com/docs/en/sandbox-setup) rather than switching AppArmor off." >&2
  exit 1
}
command -v socat >/dev/null && echo "socat found"
command -v claude >/dev/null && claude --version || echo "Claude Code is not installed in this distro yet; install it with the official installer for Linux"
