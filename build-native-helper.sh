#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HELPER_DIR="$ROOT_DIR/native/ar-reminders-helper"
BIN_DIR="$ROOT_DIR/bin"

echo "[ar-helper] Building native helper via SwiftPM…"

if ! command -v swift >/dev/null 2>&1; then
	echo "[ar-helper] Error: 'swift' command not found. Please install Xcode or the Swift toolchain." >&2
	exit 1
fi

if [ ! -d "$HELPER_DIR" ]; then
	echo "[ar-helper] Error: helper package directory not found at '$HELPER_DIR'." >&2
	exit 1
fi

cd "$HELPER_DIR"

swift build -c release

# SwiftPM puts the binary under .build/release/
PRODUCT_PATH="$HELPER_DIR/.build/release/ar-reminders-helper"

if [ ! -f "$PRODUCT_PATH" ]; then
	echo "[ar-helper] Error: built binary not found at '$PRODUCT_PATH'." >&2
	exit 1
fi

mkdir -p "$BIN_DIR"
cp "$PRODUCT_PATH" "$BIN_DIR/ar-reminders-helper"
chmod +x "$BIN_DIR/ar-reminders-helper"

echo "[ar-helper] Native helper installed to: $BIN_DIR/ar-reminders-helper"
echo "[ar-helper] You can now set Integration backend → Native or Automatic in the plugin settings."

