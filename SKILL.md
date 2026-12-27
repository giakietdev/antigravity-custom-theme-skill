---
name: antigravity-custom-theme
description: Use when the user wants to design, generate, customize, install, update, or troubleshoot an Antigravity Native /theme plugin (No-CDP CLI) or CDP Live Visual Studio theme (wallpaper, WCAG palette, 18 Prism syntax tokens, Follow Host, Follow Model, ambient FX, or companion).
---

# Antigravity Custom Theme Skill (v3.0)

Dual-track visual theme system for Antigravity with zero external dependencies (Node.js ≥ 22):

- **Track A — No-CDP Native `/theme` Generator (CLI & Compiler):** Compiles built-in presets, `.agytheme.json` packs, or custom color/image seeds into Antigravity's native `/theme` plugin format (`plugin.json` + `themes/<id>.json` + `assets/*`) with automatic **WCAG AA contrast** and **18 Prism `syntax` tokens**. Requires zero CDP flags, zero daemon, and is 100% immune to Antigravity auto-updates.
- **Track B — CDP Live Visual Studio (`Ctrl+Alt+T`) & Pure Zero-Clash Supercharger:** Split-bundle runtime (`dist/theme_payload.js` `< 320 KB` boot + on-demand `dist/studio_payload.js` `< 260 KB` via CDP `agyLoadStudio`) delivering a 4-tab `<dialog>` Studio (including the live **`Native /theme`** visual editor), Zero-Recalc Overlay, Pure Zero-Clash `Follow Host`, `Follow Model` accent, local Video wallpapers, opt-in 30fps FX, and Pixel-Art / Anime Chibi companions.

## Repository Layout

- `scripts/native_theme_compiler.js` — Shared zero-dependency SSOT compiler & locked plugin store (`~/.gemini/config/plugins/antigravity-custom-theme-studio/`): 17 reserved labels guard, 5 opaque core `seeds`, 13 extra `seeds` (`#rrggbbaa`), 18 WCAG AA Prism `syntax` tokens, `.svg` (≤ 512 KiB, zero DTD/XSS) & raster (≤ 4 MiB, no `.gif`) validation, symlink rejection, atomic writes, orphan asset GC, and zero `config.json` writes.
- `scripts/export_native_theme.js` — **Track A No-CDP CLI** (`--all-presets`, `--preset "<Name>" [--mode dark|light|pair]`, `--from-pack <file>`, `--list`, `--delete <id>`, `--out <dir>`, `--json`).
- `themes/themes.json` & `themes/assets/` — 5 built-in Dark/Light presets (`WLOP Cosmic`, `Midnight Obsidian`, `Porcelain Daylight`, `Tokyo Neon`, `Matcha Zen`) + de-inlined wallpapers and SVG ornaments.
- `assets/companions/` — Bundled 2D Anime Chibi illustrated companion packs (`lumina_chibi`, `kitsune_miko`, `astral_neko`) served read-only at `/assets/companions/...`.
- `engine/` — 10 modular client files compiled into a **Split-Bundle**:
  - **Boot Bundle (`dist/theme_payload.js`, 8 modules):**
    - `engine/i18n.js` — Bilingual EN/VI dictionary (`language: "en" | "vi"`), including full `native.*` UI keys.
    - `engine/palette.js` — `64×64` canvas quantizer + WCAG ≥ 4.5:1 solver + CSS Color 4 parser.
    - `engine/host_bridge.js` — `Follow Host` token reader (`readRawHostTokens`, `readHostTheme`, `readHostSyntaxTokens` for all 18 `--syntax-*`) & `Follow Model` reactive accent (`<style id="agy-accent-vars">`).
    - `engine/char_builder.js` — Cel-Shaded Chibi SVG Character Builder (`128×128`).
    - `engine/fx_ambient.js` — Opt-in 30fps Ambient Motion (`stardust`, `sakura`, `snow`, `cyber_rain`, `aurora`), local `<video>` wallpaper, typing sparks, WCAG pause (`Off` = 0% GPU).
    - `engine/pixel_companions.js` — `AGY.COMPANION_PACKS` SSOT & `32×32` `crispEdges` Pixel-Art SVG renderer (`pixel_neko`, `pixel_bot`, `pixel_spirit`).
    - `engine/companion.js` — Opt-in reactive Agent Companion (`Off` = 0 DOM nodes).
    - `engine/core.js` — Orchestrator, smart `colorMode` default (`follow_host` fresh / `preset` legacy), lazy `openStudio`/`toggleStudio` (`agyLoadStudio` with 1.5s inflight lock), Zero-Recalc isolated overlay layers (`#agy-glass-layer` / `#agy-hole-layer`), Pure Zero-Clash `Follow Host`, and `Ctrl+Alt+T` shortcut.
  - **Lazy Studio Bundle (`dist/studio_payload.js`, 2 modules — loaded on first `Ctrl+Alt+T`):**
    - `engine/native_editor.js` — Visual **`Native /theme`** Editor (Plugin Manager Strip + `N/32` quota, Clone Host Theme, Extract from Image, 5 Core Seeds + WCAG pills + Auto-Fix Contrast, Live Mini Code Preview, rAF-throttled 0-residue Live App Preview, Pro Drawer for 13 Extra Seeds / 18 Prism Syntax / Native Wallpapers, Paired Dark+Light Save, bidirectional `.agytheme.json`).
    - `engine/studio.js` — Native `<dialog closedby="any">` 4-tab Studio (`Native /theme`, `Appearance`, `Motion & FX`, `Companion & Packs`), Scene Presets bar (`Full Visuals` | `Deep Focus` | `Silent Eco`), and guaranteed live-preview rollback on `Esc`, backdrop click, `close()`, and `destroy()`.
- `scripts/build_payload.mjs` & `scripts/build_payload.py` — Lockstep split-bundle builders (plus `--single-bundle` / `--inline-assets` for DevTools Console pasting).
- `daemon/theme_daemon.js` — Cross-platform CDP injector (OS Kernel IPC lock, `agyLoadStudio` binding, dual-file `fs.watch`) + loopback `127.0.0.1:0` tokenized HTTP server serving `/upload`, `/media/*`, `/assets/*`, `/theme-assets/*`, and 6 locked `/native-themes/*` CRUD routes.
- `scripts/doctor.js`, `scripts/verify_cdp.js`, `scripts/install-win.ps1`, `scripts/install-unix.sh`, `scripts/uninstall.js`, `agy-theme.bat` — Diagnostics, verification, OS setup, and clean removal.
- `references/theme-schema.md` — Native `/theme` plugin spec, `themes.json` schema, v3.0 config keys, and HTTP API reference.

## Workflow — Track A (No-CDP Native `/theme` Export)

Use when the user wants an update-proof Native `/theme` plugin without enabling CDP or running a daemon:

1. **Export built-in presets or a `.agytheme.json` pack:**
   ```bash
   node scripts/export_native_theme.js --all-presets
   node scripts/export_native_theme.js --preset "WLOP Cosmic" --mode pair
   node scripts/export_native_theme.js --from-pack path/to/theme.agytheme.json
   ```
2. **Manage installed plugin themes (`<= 32` cap):**
   ```bash
   node scripts/export_native_theme.js --list
   node scripts/export_native_theme.js --delete <id>
   ```
3. **Activate once in Antigravity (never edit `~/.gemini/config/config.json`):**
   - Enable **`Antigravity Custom Theme Studio`** in **Customizations > Plugins**.
   - Select the exported theme in **Settings > Appearance > Preset**. Subsequent saves hot-reload automatically.

## Workflow — Track B (CDP Daemon & Live Visual Studio `Ctrl+Alt+T`)

Use when the user wants interactive visual editing, `Follow Model` accent, local video wallpapers, ambient FX, or companions:

1. **Edit presets or engine modules** (`themes/themes.json` + `themes/assets/` for data-only presets; `engine/*` for runtime features).
2. **Compile & syntax-check Split-Bundle:**
   ```bash
   node scripts/build_payload.mjs
   node --check dist/theme_payload.js
   node --check dist/studio_payload.js
   ```
   *(Use `--single-bundle --inline-assets` only for standalone DevTools Console paste without daemon.)*
3. **Run / hot-reload daemon:**
   - **Windows:** `powershell -ExecutionPolicy Bypass -File scripts/install-win.ps1` (or `agy-theme.bat --install`)
   - **macOS / Linux:** `bash scripts/install-unix.sh`
   - Rebuilding `dist/theme_payload.js` or `dist/studio_payload.js` hot-reloads automatically via `fs.watch`.
4. **Open Visual Studio (`Ctrl+Alt+T` / `Cmd+Option+T`):**
   - Fresh installs default to `colorMode: "follow_host"` and open on the **`Native /theme`** tab; legacy `v2.x` setups keep `preset` mode and open on **`Appearance`**.
   - Edit colors/syntax with **Live App Preview**, click **`Save to /theme Plugin`** (or **Download Theme JSON** when standalone), and close cleanly (0-residue rollback).
5. **Verify live via Doctor & CDP:**
   ```bash
   node scripts/doctor.js
   node scripts/verify_cdp.js
   ```

## Non-Negotiable Architecture & Security Rules

- **Locked Plugin Directory & Zero `config.json` Touch:** All Native `/theme` writes are hard-locked to `~/.gemini/config/plugins/antigravity-custom-theme-studio/` with symlink guards, strict ID/filename validation, 32-theme / 64 KiB JSONC / 512 KiB SVG / 4 MiB raster caps, `.gif` rejection, and SVG DTD/script/event-handler blocking. Never read or edit `~/.gemini/config/config.json`.
- **Zero Live Blur & Zero-Recalc Overlay:** Never add CSS `backdrop-filter: blur(...)` to `.agy-shell` or scrollable panes, never write inherited layout CSS vars onto `.agy-shell`, and never use `:has([data-browser-hole])` in live CSS. Keep `#agy-glass-layer` and `#agy-hole-layer` (`contain: strict`) isolated.
- **0-Residue Live Preview & XSS Guard:** Escape all user/API strings with `AGY.escapeHtml()`, validate all preview colors against `/^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i`, and always remove `#agy-native-preview-vars` on `close()`, `destroy()`, `Esc`, and backdrop dismissal.
- **0% Idle Overhead:** Ambient Motion (`ambientFx: "off"`) and Agent Companion (`companionEnabled: false`) default to OFF; Studio loads lazily on demand via `agyLoadStudio`.
- **No Personal Data Leakage:** Never commit personal paths, `theme_config.json`, or `user_media/`.

## Troubleshooting: Theme Disappeared After Antigravity Update

Run `node scripts/doctor.js` first — it diagnoses all 5 layers and prints the exact fix.

- **Track A users** (Native `/theme` plugin only) are unaffected by Antigravity updates.
- **Track B users** (Antigravity v2.33.0+ auto-updater drops `--remote-debugging-port=0` on relaunch):
  - **Windows:** Re-run `agy-theme.bat --install`, quit Antigravity completely from the System Tray, and reopen from the Start Menu (re-pin Taskbar icon from Start Menu if pinned directly to `.exe`).
  - **macOS / Linux:** Launch Antigravity with `--remote-debugging-port=0`.
