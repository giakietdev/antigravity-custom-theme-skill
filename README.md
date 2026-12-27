<div align="center">

# Antigravity Custom Theme Studio v3.0

**Dual-Track Native `/theme` Visual Studio & 60fps Zero-Clash Supercharger for Antigravity — Zero Dependencies (Node.js ≥ 22).**

[![GitHub Stars](https://img.shields.io/github/stars/giakietdev/antigravity-custom-theme-skill?style=for-the-badge&logo=github&color=fbbf24)](https://github.com/giakietdev/antigravity-custom-theme-skill/stargazers)
[![License: MIT](https://img.shields.io/badge/License-MIT-38bdf8?style=for-the-badge)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A522_(Zero_Deps)-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](#quick-start)
[![Platform](https://img.shields.io/badge/OS-Win_%7C_macOS_%7C_Linux-6366f1?style=for-the-badge)](#quick-start)

[**Dual-Track**](#dual-track-architecture) · [**Presets**](#preset-showcase) · [**Quick Start**](#quick-start) · [**Commands**](#command-reference) · [**Full Docs**](./docs/FEATURES.md)

</div>

---

## Dual-Track Architecture

Pick **Track A** for zero-daemon, update-proof Native `/theme` plugins, or add **Track B** for the live in-app Visual Studio (`Ctrl+Alt+T`) and opt-in runtime effects:

| Track | Requirements | What You Get |
| :--- | :--- | :--- |
| **Track A — No-CDP Native `/theme` CLI** | Node.js ≥ 22 only *(no CDP, no daemon)* | Export presets, `.agytheme.json` packs, or paired Dark+Light themes into Antigravity's native `/theme` plugin store with automatic **WCAG AA contrast** and **18 Prism `syntax` tokens** — 100% immune to auto-updates. |
| **Track B — CDP Visual Studio & Supercharger** | Node.js ≥ 22 + `--remote-debugging-port=0` | 4-tab `<dialog>` Studio (`Ctrl+Alt+T`) with **Live Native `/theme` Visual Editor** (0-residue preview, image extraction, Pro Drawer, 1-click hot-reload Save), **Split-Bundle** (`~297 KB` boot + lazy Studio), **Pure Zero-Clash `Follow Host`**, `Follow Model` accent, local Video wallpapers, 30fps FX, and `32×32` Pixel-Art / Anime Chibi companions. |

```mermaid
flowchart LR
    CLI["Track A: scripts/export_native_theme.js"] --> COMP["scripts/native_theme_compiler.js\n(WCAG AA + 18 Prism Syntax + SVG Guard)"]
    DMN["Track B: daemon/theme_daemon.js\n(CDP agyLoadStudio + 6 /native-themes/* Routes)"] --> COMP
    COMP -->|Atomic Write <=32 themes| PLUG["~/.gemini/config/plugins/\nantigravity-custom-theme-studio/"]
    DMN -->|Boot ~297 KB| BOOT["dist/theme_payload.js (8 Boot Modules)"]
    DMN -->|Lazy on Ctrl+Alt+T| ST["dist/studio_payload.js (Native Editor + Studio)"]
```

---

## Preset Showcase

5 built-in Dark & Light presets (`themes/themes.json`) available in both **Native `/theme`** export and **Studio**:

| Preset | Mode | Style |
| :--- | :---: | :--- |
| **WLOP Cosmic** | Dark | 2K Starlight Wallpaper + Custom SVG Ornaments |
| **Midnight Obsidian** | Dark | Zero-Image Pure CSS Deep Slate/Violet Gradient |
| **Porcelain Daylight** | Light | Crisp Alabaster & Sky Frosted Glass (`isLight: true`) |
| **Tokyo Neon** | Dark | Cyberpunk Deep Indigo with Cyan & Magenta Filigree |
| **Matcha Zen** | Light | Warm Paper & Kyoto Sage Low-Glare Reading Glass (`isLight: true`) |

<table>
  <tr>
    <td width="50%"><img src="./docs/screenshots/preset-wlop-cosmic.png" alt="WLOP Cosmic Preset Preview" /></td>
    <td width="50%"><img src="./docs/screenshots/preset-midnight-obsidian.png" alt="Midnight Obsidian Preset Preview" /></td>
  </tr>
  <tr>
    <td align="center"><b>WLOP Cosmic</b> — 2K Wallpaper + SVG Ornaments</td>
    <td align="center"><b>Midnight Obsidian</b> — Zero-Image CSS Gradient</td>
  </tr>
</table>

### Opt-In Companions *(0% Idle Overhead)*

3 illustrated Anime Chibi 2D packs (`lumina_chibi`, `kitsune_miko`, `astral_neko`), 3 theme-reactive `32×32` Pixel-Art packs (`pixel_neko`, `pixel_bot`, `pixel_spirit`), plus a Cel-Shaded SVG Character Builder:

<table>
  <tr>
    <td width="33%" align="center"><img src="./assets/companions/lumina_chibi/idle.webp" width="110" alt="Lumina Chibi" /></td>
    <td width="33%" align="center"><img src="./assets/companions/kitsune_miko/idle.webp" width="110" alt="Sakura Kitsune Chibi" /></td>
    <td width="33%" align="center"><img src="./assets/companions/astral_neko/idle.webp" width="110" alt="Kuro-Neko Chibi" /></td>
  </tr>
</table>

---

## Quick Start

### Track A — No-CDP Native `/theme` Plugin (Fastest, Update-Proof)

```bash
# Export all 5 built-in presets with 18 WCAG AA Prism syntax tokens
node scripts/export_native_theme.js --all-presets

# Or export a paired Dark + Light theme or .agytheme.json pack
node scripts/export_native_theme.js --preset "Tokyo Neon" --mode pair
node scripts/export_native_theme.js --from-pack ./my-pack.agytheme.json
```

Then enable **`Antigravity Custom Theme Studio`** once in **Customizations > Plugins** and pick your theme in **Settings > Appearance > Preset** (never modifies `config.json`).

### Track B — Live Visual Studio (`Ctrl+Alt+T`) & Supercharger

Requires **Node.js ≥ 22** and **Antigravity** running with `--remote-debugging-port=0`:

```bash
node scripts/build_payload.mjs       # Builds split-bundle dist/theme_payload.js + dist/studio_payload.js
agy-theme.bat --install              # Windows (or bash scripts/install-unix.sh on macOS/Linux)
node scripts/doctor.js               # 5-layer health check (add --lang vi for Vietnamese)
node scripts/verify_cdp.js           # Live CDP assertions
```

---

## Command Reference

| Command | Purpose |
| :--- | :--- |
| `node scripts/export_native_theme.js --all-presets` | Compile & install all 5 presets into locked Native `/theme` plugin dir |
| `node scripts/export_native_theme.js --list` / `--delete <id>` | Inspect quota (`N / 32`) or delete a theme & prune orphaned assets |
| `node scripts/build_payload.mjs` | Build split-bundle boot (`< 320 KB`) + lazy Studio (`< 260 KB`) |
| `node scripts/build_payload.mjs --single-bundle` | Build standalone single-IIFE payload for DevTools Console pasting |
| `node scripts/doctor.js [--lang vi]` | Diagnose Node, split bundles, CDP flags, daemon, and live DOM |
| `node scripts/uninstall.js` | Stop daemon, remove auto-start hooks, and restore default UI |

- **Deep Docs:** [**`docs/FEATURES.md`**](./docs/FEATURES.md) · [**`references/theme-schema.md`**](./references/theme-schema.md) · [**`SKILL.md`**](./SKILL.md)

## License

MIT
