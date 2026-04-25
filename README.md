# OpenClearML

A cross-platform native client for [ClearML](https://github.com/clearml/clearml). Connects to any self-hosted ClearML server and displays its web UI in a native webview.

**Platforms:** macOS, Linux, Windows, Android, iOS

Built with [Tauri v2](https://v2.tauri.app/) (Rust) and [SolidJS](https://www.solidjs.com/).

## Features

- Connect to any ClearML server by URL
- Save and manage multiple server connections
- Native webview rendering of the ClearML web UI
- Light/dark theme (follows system preference)
- Minimal footprint (~10MB binary)

## Prerequisites

- [Rust](https://rustup.rs/) (latest stable)
- [Node.js](https://nodejs.org/) (v18+)
- Platform-specific requirements:
  - **macOS:** Xcode (for iOS builds)
  - **Linux:** `libwebkit2gtk-4.1-dev`, `libappindicator3-dev`
  - **Windows:** WebView2 (pre-installed on Windows 10/11)
  - **Android:** Android Studio + NDK
  - **iOS:** Xcode + CocoaPods

## Getting Started

```bash
# Install dependencies
npm install

# Run in development mode (desktop)
cargo tauri dev

# Build for production (desktop)
cargo tauri build

# Android
cargo tauri android dev
cargo tauri android build

# iOS
cargo tauri ios dev
cargo tauri ios build
```

## Project Structure

```
src/                  # SolidJS frontend
  pages/              # ConnectionPage, WebViewPage
  components/         # ServerCard, NavToolbar
  lib/                # Tauri command wrappers
  styles/             # Global CSS with theming
src-tauri/            # Rust backend
  src/
    lib.rs            # App entry point (mobile + desktop)
    main.rs           # Desktop entry
    commands.rs       # Tauri commands (validate, save, list, delete servers)
```

## License

MIT
