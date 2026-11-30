#!/usr/bin/env bash
# The singing voice's engine: CHIMERA (github.com/jamesondh/chimera-vocal-synth, MIT, Jameson Hodge), built to wasm
# at a pinned commit and copied to docs/assets/js/vendor/chimera/chimera.wasm (with its LICENSE). The browser
# (vocal.js, voice-worklet.js) and build/vocal.mjs both run that file. The English dictionary the build reads words
# with (build/chimera/cmudict.txt.gz, CMU Pronouncing Dictionary, BSD-style licence beside it) comes from the same
# commit. Needs Rust with the wasm32-unknown-unknown target (rustup target add wasm32-unknown-unknown).
#
#   bash build/chimera.sh [commit]
set -euo pipefail
COMMIT="${1:-1061b9872ef02d9d1be41ee0794a6487559ceb20}"
HERE="$(cd "$(dirname "$0")" && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
git -C "$WORK" init -q
git -C "$WORK" remote add origin https://github.com/jamesondh/chimera-vocal-synth
git -C "$WORK" fetch -q --depth 1 origin "$COMMIT"
git -C "$WORK" checkout -q FETCH_HEAD
(cd "$WORK" && cargo build -q -p chimera-wasm --release --target wasm32-unknown-unknown)
OUT="$HERE/../docs/assets/js/vendor/chimera"
mkdir -p "$OUT" "$HERE/chimera"
cp "$WORK/target/wasm32-unknown-unknown/release/chimera_wasm.wasm" "$OUT/chimera.wasm"
cp "$WORK/LICENSE" "$OUT/LICENSE"
cp "$WORK/public/data/cmudict.txt.gz" "$WORK/public/data/CMUDICT-LICENSE.txt" "$HERE/chimera/"
echo "chimera $COMMIT: $(wc -c < "$OUT/chimera.wasm") bytes"
