#!/usr/bin/env bash
set -euo pipefail
PORT=${1:-5173}
npm install
npm run dev -- --host 0.0.0.0 --port "$PORT"
