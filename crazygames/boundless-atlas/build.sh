#!/usr/bin/env bash
# Builds crazygames/boundless-atlas/boundless-atlas-crazygames.zip from this repo. Run from anywhere.
set -euo pipefail
cd "$(dirname "$0")/../.."
npm run build:crazygames
python crazygames/tools/pack.py dist-crazygames crazygames/boundless-atlas/boundless-atlas-crazygames.zip crazygames
