# `themes/themes.json` Schema, v2.1 Config & Antigravity DOM Reference

`themes/themes.json` is a JSON object keyed by display preset name (e.g. `"WLOP Cosmic"`, `"Midnight Obsidian"`, `"Porcelain Daylight"`, `"Tokyo Neon"`, `"Matcha Zen"`). The first entry becomes the default fallback theme when no `theme_config.json` selection is stored.

## Preset Fields (`themes/themes.json`)

| Key | Type | Required | Purpose |
| :--- | :--- | :--- | :--- |
| `concept` | string | Yes | Short subtitle shown in the Custom Theme Studio |
| `primary` | hex/css color | Yes | Primary accent color (composer focus border, active highlights, accents) |
| `secondary` | hex/css color | Yes | Secondary accent color (paired gradient highlight) |
| `glow` | rgba string | Yes | Primary ambient glow behind active composer / bubbles |
| `secondaryGlow` | rgba string | Yes | Secondary ambient glow |
| `bg` | css background | Yes | User chat bubble gradient/background |
| `frameBg` | css background | Yes | Border/frame gradient around user message / composer frame |
| `textColor` | hex string | Yes | Foreground text inside user bubble (`#f8fafc` dark / `#0f172a` light) |
| `borderColor` | rgba string | Yes | Subtle border color for composer & interactive cards |
| `innerBorder` | css border | Yes | Inner border shorthand for cards/frames |
| `clearBackdrop` | boolean | Yes | Removes heavy default opaque panels so wallpaper / pureBg breathes |
| `overlayRgb` | `"R, G, B"` | Yes | Base RGB triplet for wallpaper tint/scrim and unified glass overlay |
| `bgPosition` | css background-position | Optional | Focal point alignment (`"center center"`, `"center 20%"`, etc.) |
| `pureBg` | css background | Optional | Pure-CSS multi-layer gradient used when `wallpaper` is `""` |
| `wallpaper` | string | Yes | Relative asset path (`"assets/foo.webp"`), `data:` URI, or `""` for CSS-only |
| `sidebarBg` | rgba string | Yes | Left navigation rail tint |
| `sidebarBlur` | string | Optional | Passed only to offscreen pre-baked texture sampler (`syncPrebakedGlass`) — never applied as live CSS `backdrop-filter` |
| `sidebarHoverBg` | rgba string | Yes | Hover highlight on sidebar conversation rows |
| `sidebarEnhanceText` | boolean | Optional | Adds crisp text-shadow contrast boost on bright/detailed wallpapers |
| `aiCardBg` | rgba string | Yes | Scrim over AI response cards & markdown panels |
| `aiCardBorder` | rgba string | Yes | Border tint for AI response cards |
| `headerBg` | rgba string | Yes | Top bar tint matching the L-shaped unified glass frame |
| `headerBlur` | string | Optional | Pre-bake blur hint for top header glass |
| `headerBorder` | rgba string | Yes | Bottom hairline border of the top bar |
| `unifiedGlass` | boolean | Yes | Enables seamless unified L-glass spanning sidebar + top header |
| `btnBg` | rgba string | Yes | Composer pill/button surface |
| `inputGlassBg` | rgba string | Yes | Composer glass backdrop |
| `inputCardBg` | css background | Yes | Composer container gradient |
| `modalBg` | rgba string | Yes | Studio dialog surface (`rgba(..., 0.96+)` keeps text razor sharp) |
| `modalHeaderBg` | rgba string | Yes | Studio dialog header gradient/color |
| `cardBg` | rgba string | Yes | Theme card background inside Studio |
| `cardSelectedBg` | rgba string | Yes | Active theme card background inside Studio |
| `isOrnament` | boolean | Optional | True when decorative SVG flourishes (`cornerSvg` / `sticker`) are used |
| `cornerSvg` | string | Optional | Asset path (`"assets/corner.svg"`) or `data:image/svg+xml,...` for corner badges |
| `sticker` | string | Optional | Asset path (`"assets/ornament.svg"`) or `data:image/svg+xml,...` above composer |
| `stickerW`, `stickerH` | number | Optional | Rendered px width & height for `sticker` |
| `stickerTop`, `stickerRight` | number | Optional | Offset px above/right of the composer box |
| `userAvatar` | string | Optional | Circular avatar (`assets/...` or `data:`) rendered next to `[data-testid="user-message"]` |
| `agentAvatar` | string | Optional | Circular avatar (`assets/...` or `data:`) rendered top-left of `[data-testid="agent-response"]` |
| `isLight` | boolean | Optional | Enables Light Mode Glass typography (`#0f172a` ink, frosted light pills, dark window controls) |
| `uiTextColor`, `uiMutedColor` | css color | Optional | Override header/sidebar/body primary and muted ink (defaults adapt to `isLight`) |
| `pillBg`, `pillHoverBg`, `pillTextColor`, `pillBorder` | css color | Optional | Custom styling for composer strip pills (`No Project`, `Local Checkout`, branch trigger) |

## Persisted Runtime Config (`theme_config.json` / `.agytheme.json` Packs)

All v1 keys remain 100% backward compatible (`themeName`, `bubbleName`, `inputStyle`, `dimming`, `wpEnabled`, `customWp`, `userAvatar`, `agentAvatar`, `glassBlur`, `avatarSize`, `avatarRadius`).

v2.0 / v2.1 adds opt-in keys (all safe defaults = OFF / empty / preset):

| Key | Type | Default | Purpose |
| :--- | :--- | :--- | :--- |
| `colorMode` | `"preset" \| "follow_host"` | `"preset"` | `"preset"` applies full theme styling; `"follow_host"` reads native Antigravity `/theme` `:root` CSS vars and leaves native wallpapers intact (`localStorage`: `agy_color_mode_v5`) |
| `accentMode` | `"theme" \| "follow_model"` | `"theme"` | `"follow_model"` maps the active AI model selector (`button[data-testid="model-selector-trigger"]`) to WCAG ≥ 4.5:1 reactive accent vars (`<style id="agy-accent-vars">`, `localStorage`: `agy_accent_mode_v5`) |
| `horizonGlow` | boolean | `false` | Opt-in pure CSS `radial-gradient` Bottom Horizon Glow (0 `blur()`) on Conversation & Home views (`localStorage`: `agy_horizon_glow_v5`) |
| `language` | `"en" \| "vi"` | `"en"` | Bilingual Studio, Sidebar, FX & Companion UI language (`localStorage`: `agy_language_v4`; live header `EN \| VI` switcher; CLI `--lang vi` / `AGY_LANG=vi`) |
| `customPalette` | `object \| null` | `null` | Auto-Match Colors token overrides merged over the active preset |
| `customVideo` | string | `""` | Filename stored in gitignored `user_media/` served by daemon Range server |
| `ambientFx` | string | `"off"` | `"off"`, `"stardust"`, `"sakura"`, `"snow"`, `"cyber_rain"`, or `"aurora"` |
| `ambientDensity` | string | `"medium"` | `"low"` (24), `"medium"` (45), or `"high"` (72) particle cap |
| `composerAura` | boolean | `false` | Gentle >= 2.8s breathing aura on `.surface-composer[data-agy-working="1"]` |
| `typingSparks` | boolean | `false` | Pooled (<= 24) subtle keypress sparks inside `.surface-composer` |
| `companionEnabled` | boolean | `false` | Enables reactive Agent Companion (`false` = 0 DOM nodes, 0 timers) |
| `companionPreset` | string | `"astro_cat"` | Illustrated Anime 2D packs (`"lumina_chibi"`, `"kitsune_miko"`, `"astral_neko"`), `32×32` Pixel-Art packs (`"pixel_neko"`, `"pixel_bot"`, `"pixel_spirit"`), Cel-Shaded Chibi SVGs (`"astro_cat"`, `"cyber_fox"`, `"cosmic_wisp"`), `"builder"` (Cel-Shaded Chibi SVG Builder), or `"custom"` |
| `companionChar` | `object` | `{ name: "Mochi", body: "cat", ... }` | Parametric Cel-Shaded Chibi SVG Builder config (`128x128` viewBox with state-driven expressions, `localStorage`: `agy_companion_char_v4`, exportable in `.agytheme.json`); see schema below |
| `companionDock` | string | `"composer"` | `"composer"` (anchored above composer) or `"corner"` (draggable fixed) |
| `companionSize` | number | `68` | Companion width/height in px (`44`–`128`) |
| `companionQuips` | boolean | `true` | Shows brief speech bubbles on click/poke or task completion |
| `companionCustom` | object | `{ idle: "", working: "", done: "" }` | Data URLs or `user_media/` filenames for custom companion sprites |
| `chatFont` | string | `""` | Optional chat font family override |
| `chatFontSize` | number | `0` | Optional chat font size override (`13`–`17` px, `0` = default) |
| `bubbleRadius` | number | `0` | Optional bubble border radius (`6`–`20` px, `0` = default) |
| `autoColorScheme` | boolean | `false` | Automatically switches between `dayTheme` and `nightTheme` via `prefers-color-scheme` |
| `dayTheme`, `nightTheme` | string | `"Porcelain Daylight"` / `"WLOP Cosmic"` | Paired presets used when `autoColorScheme` is `true` |

### `companionChar` Schema (Cel-Shaded Chibi SVG Builder)

Used when `companionPreset` is `"builder"`. Renders a `128x128` Cel-Shaded Chibi SVG with state-driven expression groups (`.agy-expr-default`, `.agy-expr-working`, `.agy-expr-done`, `.agy-expr-sleeping`, `.agy-expr-poke`, `.agy-pet-paws`, `.agy-pet-sparkles`, `.agy-pet-sleep-bubble`) and Disney Squash & Stretch CSS animations. Persisted in `theme_config.json`, `localStorage` (`agy_companion_char_v4`), and `.agytheme.json` Theme Packs.

| Field | Type | Allowed Values / Notes |
| :--- | :--- | :--- |
| `name` | string | Character display name (up to 24 chars, e.g. `"Mochi"`) |
| `body` | string | `"cat"`, `"fox"`, `"bunny"`, `"bot"`, `"ghost"`, `"slime"` |
| `ears` | string | `"none"`, `"pointy"`, `"round"`, `"floppy"`, `"antenna"`, `"horns"` |
| `eyes` | string | `"sparkle"`, `"happy"`, `"chill"`, `"visor"`, `"star"`, `"sleepy"` |
| `mouth` | string | `"smile"`, `"cat"`, `"open"`, `"smirk"`, `"none"` |
| `accessory` | string | `"none"`, `"headphones"`, `"halo"`, `"crown"`, `"glasses"`, `"bow"`, `"cap"` |
| `bodyColor` | hex string | Primary character body fill color |
| `accentColor` | hex string \| `"theme"` \| `"none"` | Accent fill/trim (`"theme"` = Auto Theme primary color, `"none"` = neutral trim; `""` treated as `"theme"`) |
| `cheekColor` | hex string | Cheek blush tint |
| `customQuips` | string | Optional custom poke quips separated by `\|` or newlines (falls back to localized EN/VI quips when empty) |

## Multi-Module Bundling (`scripts/build_payload.mjs` & `scripts/build_payload.py`)

Both builders emit an identical single-IIFE `dist/theme_payload.js` wrapping 9 modules in exact order:
1. `const THEMES = <compact JSON>;` and `const AGY = { THEMES, mod: {} };`
2. `engine/i18n.js` -> `AGY.mod.i18n` (+ `AGY.t`, `AGY.getLang`, `AGY.setLang`)
3. `engine/palette.js` -> `AGY.mod.palette`
4. `engine/host_bridge.js` -> `AGY.mod.hostBridge`
5. `engine/char_builder.js` -> `AGY.mod.charBuilder`
6. `engine/fx_ambient.js` -> `AGY.mod.fx`
7. `engine/pixel_companions.js` -> `AGY.COMPANION_PACKS` + `AGY.mod.pixelCompanions`
8. `engine/companion.js` -> `AGY.mod.companion`
9. `engine/studio.js` -> `AGY.mod.studio`
10. `engine/core.js` -> orchestrator & boot lifecycle

Asset resolution rules:
- Values under `wallpaper`, `sticker`, `cornerSvg`, `userAvatar`, and `agentAvatar` pointing to relative paths (under `themes/`):
  - `.svg` files are inlined directly as URL-encoded `data:image/svg+xml,...`.
  - Raster wallpapers (`.webp`, `.png`, `.jpg`, `.jpeg`, `.gif`, `.avif`) are **de-inlined by default** into `theme-asset://<filename>` tokens (keeping `dist/theme_payload.js` `< 400 KB`) and served read-only over loopback `GET /theme-assets/<filename>?t=<token>`. Pass `--inline-assets` to `build_payload.mjs` or `build_payload.py` to embed rasters as base64 `data:<mime>;base64,...` URIs instead.
- `build_payload.py` additionally resizes rasters >`2560px` (`256px` for avatars) to WebP (`quality=88`) when Pillow is installed.
- Leave `wallpaper` as `""` and supply `pureBg` for zero-image gradient presets.

## Loopback Media Server (`daemon/theme_daemon.js`)

- Binds exclusively to `127.0.0.1` on ephemeral port `0` with a per-session 192-bit random hex token injected as `window.__AGY_MEDIA_API__ = { baseUrl, token }`.
- Endpoints:
  - `POST /upload?t=<token>&name=<safeName>` — 50 MB cap, strict `/^[a-zA-Z0-9._-]{1,120}$/` filename validation, allowlisted extensions (`.mp4`, `.webm`, `.webp`, `.gif`, `.png`, `.jpg`, `.jpeg`).
  - `GET /media/<filename>?t=<token>` — supports `HTTP 206 Partial Content` (`Range: bytes=start-end`) for smooth `<video>` looping/seeking.
  - `DELETE /media/<filename>?t=<token>` — deletes user-uploaded media from gitignored `user_media/`.
  - `GET` / `HEAD /theme-assets/<filename>?t=<token>` — read-only route serving de-inlined preset wallpapers and theme assets from `<repo>/themes/assets/` resolved from `theme-asset://<filename>` via `AGY.resolveThemeAssetUrl(val)` (attaches `Content-Security-Policy: sandbox` on `.svg`, `Cache-Control: private, max-age=86400`, `X-Content-Type-Options: nosniff`, `405` on mutating methods).
  - `GET` / `HEAD /assets/companions/<pack>/<pose>.(webp|png|gif)?t=<token>` — read-only route serving bundled Anime Chibi companion sprite packs (`lumina_chibi`, `kitsune_miko`, `astral_neko` with `idle`/`working`/`done`/`sleeping` WebP poses) from `<repo>/assets/`. Enforces strict regex `/^companions\/[a-z0-9_-]{1,40}\/[a-z0-9_-]{1,40}\.(webp|png|gif)$/`, path confinement, `Cache-Control: private, max-age=86400`, `X-Content-Type-Options: nosniff`, and rejects `POST`/`DELETE` (`405 Method Not Allowed`). Resolved client-side via `AGY.resolveAssetUrl(relPath)`.

## Antigravity UI Targets Handled by `engine/`

- **Root Shell:** `.agy-shell` receives wallpaper/pureBg framing with `data-agy-hole-active="1"` + `clip-path: polygon(evenodd, ...)` whenever Antigravity opens the split embedded browser (`body[data-has-browser-hole="true"]`). FX canvas, Aurora, and `<video>` mirror `--agy-hole-clip`.
- **Pre-baked Glass:** Offscreen canvas generates blurred sidebar/header strips only when theme/wallpaper/dimensions change, avoiding per-frame `backdrop-filter: blur(...)` scroll jank.
- **Composer Top Strip Pills:** `[data-testid="project-selector-trigger"]`, `[aria-label="Select Environment"]`, `[data-testid="branch-pill-trigger"]` adapt cleanly between Dark and Light Glass modes.
- **Resilient Studio Entry:** Sidebar trigger `#agy-custom-theme-sidebar-btn` mounts right before `[data-testid="settings-button"]` (with fallbacks to `[data-testid="sidebar-navigation-items"]` and legacy labels) plus global shortcut **`Ctrl+Alt+T`** (`Cmd+Option+T` on macOS).
- **Live AI State Detection:** `[data-testid="input-cancel-button"]` and `[data-testid="status-loading-spinner"]` drive Agent Companion (`working` -> `done` -> `idle` -> `sleeping`) and `.surface-composer[data-agy-working="1"]`.
