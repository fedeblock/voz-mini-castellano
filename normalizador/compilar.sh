#!/bin/sh
# Compila el normalizador y lo deja en datos/. Necesita Rust y: rustup target add wasm32-unknown-unknown
set -e
cd "$(dirname "$0")"
cargo build --release --target wasm32-unknown-unknown
gzip -9nc target/wasm32-unknown-unknown/release/normalizar.wasm > ../datos/normalizar.wasm.gz
