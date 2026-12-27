# Antigravity Custom Theme Studio v3.0 — Technical Reference

Complete technical specification of the v3.0 Dual-Track architecture, Native `/theme` Visual Editor, 18-token Prism syntax synthesis, locked plugin security model, Split-Bundle lazy loading (`agyLoadStudio`), Pure Zero-Clash `Follow Host`, loopback HTTP API, platform setup, and repository structure. See [`../references/theme-schema.md`](../references/theme-schema.md) for the exact schemas and config keys.

---

## v3.0 Dual-Track Architecture

1. **Track A — No-CDP Native `/theme` Generator (`scripts/export_native_theme.js` + `scripts/native_theme_compiler.js`):**
   - Pure Node.js ≥ 22, zero dependencies, zero CDP flags, zero background daemon.
   - Compiles the 5 built-in presets, `.agytheme.json` packs, or paired Dark + Light variants directly into Antigravity's native `/theme` plugin directory (`~/.gemini/config/plugins/antigravity-custom-theme-studio/`) with WCAG AA contrast and all 18 Prism `syntax` tokens.
2. **Track B — CDP Live Visual Studio & Pure Zero-Clash Supercharger (`daemon/theme_daemon.js` + Split-Bundle `dist/`):**
   - **Split-Bundle Lazy Loading (`agyLoadStudio`):** Separates the 8 always-needed boot modules (`dist/theme_payload.js`, `< 320 KB`) from the 2 Studio modules (`dist/studio_payload.js`, `< 260 KB`). Pressing `Ctrl+Alt+T` or clicking the sidebar button calls CDP binding `agyLoadStudio`, which verifies the workbench session, injects `dist/studio_payload.js` via `Runtime.evaluate` (100% immune to Electron CSP), and opens Studio with a 1.5s inflight lock.
   - **Zero-Recalc Isolated Overlay (`#agy-glass-layer` & `#agy-hole-layer`):** Appended leaf layers with `contain: strict`, rAF-coalesced `ResizeObserver`, per-property memoization, zero inherited layout vars on `.agy-shell`, and JS-synced `data-agy-panel-hole` / `data-agy-sheet-hole` / `data-agy-main-hole` attributes (zero `:has([data-browser-hole])` selectors).
   - **Pure Zero-Clash `Follow Host`:** Fresh `v3.0` installs default to `colorMode: "follow_host"` (existing `v2.x` configs stay on `"preset"`). Native `/theme` colors, 18 syntax tokens, and native wallpapers remain untouched while opt-in Video, Reactive Companion, `Follow Model` Accent, `Bottom Horizon Glow`, Typing Sparks, Particle FX, opt-in Composer Ornament (border-only, never overriding `--card`), Custom Font, and Avatars layer cleanly on top.
   - **Zero Live Blur (60fps Scroll):** Offscreen pre-baked glass (`syncPrebakedGlass`) replaces CSS `backdrop-filter: blur()` in both `preset` and `follow_host` modes.
   - **Bilingual EN / VI (`EN | VI`):** Live header switcher in Studio plus `--lang vi` / `AGY_LANG=vi` in `agy-theme.bat` and `scripts/doctor.js`.

---

## Native `<dialog>` 4-Tab Custom Theme Studio (`Ctrl+Alt+T`)

Open via the **Custom theme** sidebar button or **`Ctrl + Alt + T`** (Windows/Linux) / **`Cmd + Option + T`** (macOS). Default initial tab is **`Native /theme`** when `colorMode === "follow_host"` and **`Appearance`** when `colorMode === "preset"`.

### 1. Native `/theme` Tab (`engine/native_editor.js`)

- **Plugin Manager Strip:** Lists installed themes from `GET /native-themes` with quota badge (`N / 32`), plus **New**, **Clone Host Theme** (reads live `:root` seeds and all 18 `--syntax-*` tokens via `hostBridge`), **Import Built-in Preset**, **Import `.agytheme.json`**, and **Delete** (with orphan asset GC). Gracefully falls back to **Standalone · Download JSON** mode when running without `theme_daemon.js`. Includes a dismissible one-time activation callout (never modifies `config.json`).
- **Tier 1 — Quick Mode:**
  - `Theme Label` (live warning if colliding with any of Antigravity's 17 reserved built-in preset labels), auto-slug `id`, and `Mode` (`Dark` / `Light` / `Paired Dark + Light`).
  - **Extract from Image:** Runs `64×64` canvas quantization in `palette.js` + client-side WCAG AA syntax harmonizer to populate all 5 core `seeds`, 13 extra `seeds`, and 18 `syntax` tokens in one click.
  - **5 Core `seeds` Pickers** (`background`, `foreground`, `primary`, `primaryForeground`, `codeForeground`) with live WCAG contrast ratio pills (`PASS ≥ 4.5` / `WARN`) and 1-click **Auto-Fix Contrast**.
  - **Live Mini Code Preview Card (`#agy-native-code-preview`):** Isolated scoped CSS vars rendering live JS/CSS/Diff syntax highlighting at 60fps across all 18 `--syntax-*` tokens.
  - **Live App Preview Toggle (0-Residue Rollback):** rAF-throttled `<style id="agy-native-preview-vars">` applying strictly hex-validated `:root` seeds and `--syntax-*` tokens onto the live Antigravity window without writing inline styles to `:root`. Automatically removed via `clearLivePreview()` on **Revert Preview**, `Esc`, backdrop click, `close()`, or `destroy()`.
- **Tier 2 — Expandable Pro Drawer:**
  - **13 Extra `seeds` Grid:** Color picker + alpha slider (`#rrggbbaa`) for `sidebar`, `card`, `homeGlow`, `border`, `cardBorder`, `link`, `success`, `warning`, `error`, plus collapsible 4 `*Strong` contrast variants (`sidebarStrong`, `cardStrong`, `borderStrong`, `cardBorderStrong`).
  - **18 Prism `syntax` Tokens:** Organized in 4 groups (*Comments & Punctuation*, *Keywords & Operators*, *Strings, Numbers & Constants*, *Functions, Types & Diff*) with live WCAG `>= 3.0` status and **Re-Harmonize Syntax**.
  - **Native Wallpapers (`home`, `chat`, `chatColumn`):** Upload `.svg` (≤ 512 KiB) or `.webp`/`.png`/`.jpg` (≤ 4 MiB; `.gif` blocked) via `POST /native-themes/assets?name=<safe>`, thumbnail preview, `opacity` (`0.05–1.00`), `rendering` (`auto` | `pixelated`), and Clear.
- **Footer Actions:** **`Save to /theme Plugin`** (`PUT /native-themes/:id`, saving both `<base>-dark` and `<base>-light` with shared `label` in Paired mode), **`Export .agytheme.json`** (bidirectional v3 pack conversion), and **`Revert Preview`**.

### 2. Appearance Tab

- **Scene Presets Sub-Bar (`#agy-scene-bar`):** Stateless 1-click macros across all tabs — **`Full Visuals`** (restores saved snapshot from `localStorage['agy_last_visual_profile_v5']`), **`Deep Focus`** (wallpaper + subtle Horizon Glow, pauses particles & companion), and **`Silent Eco`** (`Follow Host`, 0% GPU FX, 0 companion DOM).
- **Hybrid Color & Model Accent:** Switch between **Theme Presets** and **`Follow Host (/theme)`**, and toggle **Theme Accent** vs **`Follow Model`** (micro-observer on `button[data-testid="model-selector-trigger"]` writing `<style id="agy-accent-vars">` in `< 1 ms`).
- **5 Built-In Presets, Wallpapers, Local Video & Auto-Match:** Dimming, pre-baked blur, custom image or `.mp4`/`.webm`/`.webp` video, WCAG ≥ 4.5:1 Auto-Match Colors, custom avatars, typography, bubble radius pills (`Auto` / `6px` / `14px` / `20px`), and Auto Day/Night.

### 3. Motion & FX Tab *(Opt-In, OFF by default = 0% CPU/GPU)*

- **Ambient Particles (30fps-capped):** `Stardust`, `Sakura`, `Snowfall`, `Cyber Rain`, and GPU `Aurora Drift`.
- **Composer & View FX:** Composer Living Aura, Typing Sparks (≤ 24 pooled particles), and pure-CSS **`Bottom Horizon Glow`** (0 `blur()`, reacts to `Follow Model`).
- **Power & Accessibility:** Auto-pauses when hidden or under `prefers-reduced-motion: reduce`, plus WCAG 2.2.2 Pause button.

### 4. Companion & Packs Tab *(Opt-In, OFF by default = 0 DOM nodes)*

- **3 Anime Chibi 2D Packs:** `lumina_chibi`, `kitsune_miko`, `astral_neko` (4 poses each via `/assets/companions/...`).
- **3 `32×32` Pixel-Art Packs *(Theme-Reactive)*:** `pixel_neko`, `pixel_bot`, `pixel_spirit` (`crispEdges` SVG, `data-pixel="1"`, 16px snapping, stepped `steps(2, end)` animations).
- **Cel-Shaded Chibi SVG Presets & Parametric Builder:** `astro_cat`, `cyber_fox`, `cosmic_wisp`, `builder` (6 bodies, 6 ears, 6 eyes, 5 mouths, 7 accessories, 4 starter templates, Randomize, 5 live expression previews), and 3-slot Custom Sprites.
- **Theme Pack I/O:** Bidirectional `.agytheme.json` export/import (supports v1, v2, and v3 packs).

---

## Locked Plugin Directory Security Model & Loopback HTTP API

`daemon/theme_daemon.js` binds exclusively to `127.0.0.1:0` with a per-session 192-bit timing-safe token (`X-Agy-Token` header or `?t=` query) and verified-origin CORS (`GET, HEAD, POST, PUT, DELETE, OPTIONS`):

- **Hard-Locked Plugin Root:** All Native `/theme` CRUD routes operate strictly inside `~/.gemini/config/plugins/antigravity-custom-theme-studio/` — never accepts directory paths from HTTP input, never reads or writes `~/.gemini/config/config.json`.
- **Hard Limits & Validation:** Max `32` themes (`409` on 33rd), max `64 KiB` JSONC per theme (`256 KiB` HTTP PUT cap), `.svg <= 512 KiB` (strict UTF-8 root `<svg xmlns="http://www.w3.org/2000/svg">`, rejects `<!DOCTYPE`, `<!ENTITY`, `<script`, `<foreignObject`, `javascript:`, `data:text/html`, and inline `on*=` handlers including quote-adjacent forms), raster `.webp`/`.png`/`.jpg`/`.jpeg <= 4 MiB`, `.gif` rejected (`415`), Windows device names blocked, symlink escapes blocked via `lstatSync` + `realpathSync`, atomic temp+rename writes, and automatic orphan asset GC on delete.
- **6 Native `/theme` HTTP Routes:**
  - `GET /native-themes` — list installed themes & quota (`count / 32`).
  - `GET /native-themes/:id` — read theme JSON & live WCAG contrast audit.
  - `PUT /native-themes/:id` — compile, validate & atomically save theme.
  - `DELETE /native-themes/:id` — delete theme & prune unreferenced `assets/*`.
  - `POST /native-themes/assets?name=<safe>` — validate & upload wallpaper asset.
  - `GET / HEAD /native-themes/assets/<filename>` — read-only preview serving (`Content-Security-Policy: sandbox` on `.svg`).
- **Media & Bundled Assets:** `/upload` (50 MB cap), `/media/<file>` (HTTP `206 Partial Content` Range), `/theme-assets/<file>` (de-inlined preset rasters), and `/assets/companions/<pack>/<pose>.(webp|png|gif)` (read-only).

---

## Platform Installation, Diagnostics & Clean Removal

### Prerequisites

- **Track A (CLI only):** Node.js ≥ 22.
- **Track B (Live Studio & Supercharger):** Node.js ≥ 22 + Antigravity launched with `--remote-debugging-port=0`. *(Optional: Python 3.9+ with Pillow for `>2560px` WebP resizing in `scripts/build_payload.py`.)*

### Windows / macOS / Linux

```bash
# Windows (interactive EN/VI menu or CLI flags)
agy-theme.bat --install
agy-theme.bat --doctor --lang vi

# macOS (LaunchAgent) & Linux (systemd --user)
bash scripts/install-unix.sh

# Clean uninstall (stops daemon, removes auto-start, restores Antigravity UI)
node scripts/uninstall.js
```

Run `node scripts/doctor.js` (add `--lang vi` for Vietnamese) to verify all 5 layers: Node & Split-Bundle payloads (`theme_payload.js` + `studio_payload.js`), Antigravity process & CDP shortcut flags, `DevToolsActivePort`, OS-locked daemon health & Native plugin status, and live CDP DOM assertions.

---

## Repository Structure

```text
antigravity-custom-theme-skill/
├── SKILL.md                      # Agent skill definition (Track A CLI + Track B Studio)
├── README.md                     # Dual-Track overview, presets & quick start
├── LICENSE                       # MIT
├── agy-theme.bat                 # Interactive Windows menu & CLI launcher
├── docs/
│   ├── FEATURES.md               # Deep v3.0 architecture, security model & reference
│   └── screenshots/              # Preset preview images
├── references/
│   └── theme-schema.md           # Native /theme spec, themes.json, v3 config & HTTP routes
├── assets/
│   └── companions/               # Bundled 2D Anime Chibi sprite packs
├── themes/
│   ├── themes.json               # 5 built-in Dark/Light presets
│   └── assets/                   # De-inlined wallpapers & SVG ornaments
├── engine/
│   ├── i18n.js                   # Bilingual EN/VI dictionary (including native.* strings)
│   ├── palette.js                # 64x64 quantizer + WCAG >= 4.5 solver + Color 4 parser
│   ├── host_bridge.js            # Follow Host (seeds + 18 --syntax-*) & Follow Model accent
│   ├── char_builder.js           # Cel-Shaded Chibi SVG Character Builder
│   ├── fx_ambient.js             # Opt-in 30fps Ambient FX, Video, setAccent & Typing Sparks
│   ├── pixel_companions.js       # AGY.COMPANION_PACKS SSOT & 32x32 Pixel-Art SVG pack
│   ├── companion.js              # Opt-in Reactive Agent Companion
│   ├── core.js                   # Boot orchestrator, Zero-Recalc Overlay & lazy agyLoadStudio
│   ├── native_editor.js          # Lazy Native /theme Visual Editor (Quick Mode + Pro Drawer)
│   └── studio.js                 # Lazy 4-tab <dialog> Studio + Scene Presets + 0-residue close
├── daemon/
│   └── theme_daemon.js           # OS-locked CDP injector, agyLoadStudio & loopback HTTP server
├── scripts/
│   ├── native_theme_compiler.js  # Shared Native /theme compiler, WCAG AA & locked plugin store
│   ├── export_native_theme.js    # Track A No-CDP CLI exporter
│   ├── build_payload.mjs         # Primary pure Node.js (>=22) split/single-bundle builder
│   ├── build_payload.py          # Lockstep Python split/single-bundle builder (+ Pillow resize)
│   ├── process_sprites.py        # Pillow 2x2 chroma-key slicer & transparent WebP exporter
│   ├── doctor.js                 # 5-layer cross-platform health diagnostic CLI
│   ├── verify_cdp.js             # Live CDP diagnostic & assertion check
│   ├── install-win.ps1           # Windows Startup launcher & shortcut patcher
│   ├── install-unix.sh           # macOS LaunchAgent / Linux systemd user setup
│   └── uninstall.js              # Clean cross-platform removal
├── tests/
│   ├── native_theme.test.js      # Compiler, 17 reserved labels, 18 syntax WCAG, store & CLI tests
│   ├── daemon.test.js            # Loopback media, 6 /native-themes/* routes, CORS & auth tests
│   ├── build_payload.test.mjs    # Split-bundle (<320 KB / <260 KB) & single-bundle parity tests
│   └── engine.test.js            # Palette, Host Bridge, Zero-Recalc, Native Editor, XSS & PM-005
├── user_media/                   # Gitignored local uploaded videos/sprites
└── dist/                         # Gitignored compiled boot & lazy studio bundles
```
