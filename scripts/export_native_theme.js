#!/usr/bin/env node
'use strict';

/**
 * Antigravity Native /theme No-CDP Exporter CLI (v3.0)
 * Compiles built-in presets or .agytheme.json packs into a spec-compliant Antigravity
 * /theme plugin directory without requiring CDP flags, background daemon, or editing config.json.
 *
 * Usage:
 *   node scripts/export_native_theme.js --all-presets [--out <dir>] [--json]
 *   node scripts/export_native_theme.js --preset "<Name>" [--mode dark|light|pair] [--id <slug>] [--label "<Label>"] [--out <dir>] [--json]
 *   node scripts/export_native_theme.js --from-pack <file.agytheme.json> [--mode dark|light|pair] [--id <slug>] [--label "<Label>"] [--out <dir>] [--json]
 *   node scripts/export_native_theme.js --list [--out <dir>] [--json]
 *   node scripts/export_native_theme.js --delete <id> [--out <dir>] [--json]
 */

const fs = require('fs');
const path = require('path');
const {
    DEFAULT_PLUGIN_DIR,
    DEFAULT_PLUGIN_NAME,
    NATIVE_ASSET_MIME_MAP,
    WALLPAPER_SURFACES,
    compileFromBuiltInPreset,
    compileFromAgyThemePack,
    parseJsonc,
    createPluginStore,
} = require('./native_theme_compiler');

const REPO_ROOT = path.resolve(__dirname, '..');
const THEMES_JSON_PATH = path.join(REPO_ROOT, 'themes', 'themes.json');
const THEMES_DIR = path.dirname(THEMES_JSON_PATH);

function printHelp() {
    console.log([
        'Antigravity Native /theme Exporter CLI (v3.0 — No-CDP)',
        '',
        'Usage:',
        '  node scripts/export_native_theme.js --all-presets [--mode auto|dark|light|pair] [--out <dir>] [--json]',
        '  node scripts/export_native_theme.js --preset "<Name>" [--mode auto|dark|light|pair] [--id <slug>] [--label "<Label>"] [--out <dir>] [--json]',
        '  node scripts/export_native_theme.js --from-pack <file.agytheme.json> [--mode auto|dark|light|pair] [--id <slug>] [--label "<Label>"] [--out <dir>] [--json]',
        '  node scripts/export_native_theme.js --list [--out <dir>] [--json]',
        '  node scripts/export_native_theme.js --delete <id> [--out <dir>] [--json]',
        '',
        'Options:',
        `  --out <dir>       Target plugin directory (default: ${DEFAULT_PLUGIN_DIR})`,
        '  --mode <mode>     auto (default), dark, light, or pair (Dark + Light sharing one label)',
        '  --id <slug>       Override theme id slug',
        '  --label <label>   Override display label',
        '  --no-wallpapers   Export colors + 18 syntax tokens only without copying preset wallpaper assets',
        '  --json            Emit machine-readable JSON output',
        '  -h, --help        Show this help message',
    ].join('\n'));
}

function parseArgs(argv) {
    const opts = {
        allPresets: false,
        preset: null,
        fromPack: null,
        list: false,
        deleteId: null,
        mode: 'auto',
        id: null,
        label: null,
        out: DEFAULT_PLUGIN_DIR,
        includeWallpapers: true,
        json: false,
        help: false,
    };

    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--all-presets') {
            opts.allPresets = true;
        } else if (arg === '--preset' && argv[i + 1]) {
            opts.preset = argv[++i];
        } else if (arg === '--from-pack' && argv[i + 1]) {
            opts.fromPack = path.resolve(argv[++i]);
        } else if (arg === '--list') {
            opts.list = true;
        } else if (arg === '--delete' && argv[i + 1]) {
            opts.deleteId = argv[++i];
        } else if (arg === '--mode' && argv[i + 1]) {
            opts.mode = String(argv[++i]).toLowerCase();
        } else if (arg === '--id' && argv[i + 1]) {
            opts.id = argv[++i];
        } else if (arg === '--label' && argv[i + 1]) {
            opts.label = argv[++i];
        } else if (arg === '--out' && argv[i + 1]) {
            opts.out = path.resolve(argv[++i]);
        } else if (arg === '--no-wallpapers') {
            opts.includeWallpapers = false;
        } else if (arg === '--json') {
            opts.json = true;
        } else if (arg === '-h' || arg === '--help') {
            opts.help = true;
        } else {
            throw new Error(`Unknown or incomplete argument: ${arg}`);
        }
    }

    if (!['auto', 'dark', 'light', 'pair'].includes(opts.mode)) {
        throw new Error(`Invalid --mode "${opts.mode}". Expected auto, dark, light, or pair.`);
    }
    return opts;
}

function loadBuiltInThemes() {
    if (!fs.existsSync(THEMES_JSON_PATH)) {
        throw new Error(`Built-in themes.json not found at ${THEMES_JSON_PATH}`);
    }
    return JSON.parse(fs.readFileSync(THEMES_JSON_PATH, 'utf8'));
}

function copyPresetWallpaperToStore(rawWallpaper, store) {
    if (!rawWallpaper || typeof rawWallpaper !== 'string') return {};
    const trimmed = rawWallpaper.trim();
    if (!trimmed || trimmed.startsWith('data:') || /^https?:\/\//i.test(trimmed)) return {};

    const sourcePath = path.isAbsolute(trimmed) ? trimmed : path.resolve(THEMES_DIR, trimmed);
    if (!fs.existsSync(sourcePath) || !fs.statSync(sourcePath).isFile()) return {};

    const filename = path.basename(sourcePath);
    const ext = path.extname(filename).toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(NATIVE_ASSET_MIME_MAP, ext)) return {};

    const buf = fs.readFileSync(sourcePath);
    const saved = store.saveAsset(filename, buf);
    return {
        home: { src: saved.src, rendering: 'auto', opacity: 0.92 },
        chat: { src: saved.src, rendering: 'auto', opacity: 0.34 },
    };
}

function printActivationSteps(store) {
    console.log('');
    console.log('Next steps to activate in Antigravity (zero config.json edits needed):');
    console.log(`  1. Open Customizations -> Plugins and enable "${DEFAULT_PLUGIN_NAME}" (folder: ${store.pluginDirName}) [one-time].`);
    console.log('  2. Open Settings > Appearance > Preset (or Themes under the plugin card) and click Apply.');
    console.log('     Subsequent exports/saves hot-reload natively without restarting Antigravity.');
}

function runCli(argv = process.argv.slice(2)) {
    const opts = parseArgs(argv);
    if (opts.help) {
        printHelp();
        return { ok: true, help: true };
    }

    const store = createPluginStore(opts.out);

    if (opts.list) {
        const listing = store.listThemes();
        if (opts.json) {
            console.log(JSON.stringify({ ok: true, ...listing }, null, 2));
        } else {
            console.log(`Plugin dir: ${listing.pluginDir} (${listing.count}/${listing.maxThemes} themes)`);
            if (listing.themes.length === 0) {
                console.log('  (no themes installed yet)');
            } else {
                for (const t of listing.themes) {
                    console.log(`  - ${t.id}  [${t.mode}]  "${t.label}" (${(t.bytes / 1024).toFixed(1)} KiB)`);
                }
            }
        }
        return { ok: true, ...listing };
    }

    if (opts.deleteId) {
        const deleted = store.deleteTheme(opts.deleteId);
        if (opts.json) {
            console.log(JSON.stringify(deleted, null, 2));
        } else {
            console.log(`Deleted theme "${deleted.deleted}" from ${store.pluginDir}`);
            if (deleted.prunedAssets.length > 0) {
                console.log(`Pruned orphaned asset(s): ${deleted.prunedAssets.join(', ')}`);
            }
        }
        return deleted;
    }

    const builtInThemes = loadBuiltInThemes();
    const exported = [];
    const allWarnings = [];

    if (opts.allPresets) {
        for (const [name, cfg] of Object.entries(builtInThemes)) {
            const wallpapers = opts.includeWallpapers ? copyPresetWallpaperToStore(cfg.wallpaper, store) : {};
            const compiled = compileFromBuiltInPreset(name, cfg, {
                mode: opts.mode,
                wallpapers,
            });
            allWarnings.push(...compiled.warnings);
            for (const theme of compiled.themes) {
                const saved = store.saveTheme(theme.id, theme);
                exported.push({
                    id: saved.id,
                    label: saved.theme.label,
                    mode: saved.theme.mode,
                    path: saved.path,
                    bytes: saved.bytes,
                    wcagOk: saved.audit.ok,
                    syntaxCount: Object.keys(saved.theme.syntax || {}).length,
                    wallpapers: saved.theme.wallpapers || {},
                });
            }
        }
    } else if (opts.preset) {
        const matchedName = Object.keys(builtInThemes).find(
            (k) => k === opts.preset || k.toLowerCase() === opts.preset.toLowerCase()
        );
        if (!matchedName) {
            throw new Error(
                `Preset "${opts.preset}" not found. Available presets: ${Object.keys(builtInThemes).join(', ')}`
            );
        }
        const cfg = builtInThemes[matchedName];
        const wallpapers = opts.includeWallpapers ? copyPresetWallpaperToStore(cfg.wallpaper, store) : {};
        const compiled = compileFromBuiltInPreset(matchedName, cfg, {
            mode: opts.mode,
            id: opts.id,
            label: opts.label,
            wallpapers,
        });
        allWarnings.push(...compiled.warnings);
        for (const theme of compiled.themes) {
            const saved = store.saveTheme(theme.id, theme);
            exported.push({
                id: saved.id,
                label: saved.theme.label,
                mode: saved.theme.mode,
                path: saved.path,
                bytes: saved.bytes,
                wcagOk: saved.audit.ok,
                syntaxCount: Object.keys(saved.theme.syntax || {}).length,
                wallpapers: saved.theme.wallpapers || {},
            });
        }
    } else if (opts.fromPack) {
        if (!fs.existsSync(opts.fromPack)) {
            throw new Error(`Pack file not found: ${opts.fromPack}`);
        }
        const packObj = parseJsonc(fs.readFileSync(opts.fromPack, 'utf8'));
        const compiled = compileFromAgyThemePack(packObj, {
            builtInThemes,
            mode: opts.mode,
            id: opts.id,
            label: opts.label,
            wallpapers: opts.includeWallpapers ? undefined : {},
        });
        allWarnings.push(...compiled.warnings);
        for (const theme of compiled.themes) {
            if (theme.wallpapers && typeof theme.wallpapers === 'object') {
                const keptWallpapers = {};
                for (const surface of WALLPAPER_SURFACES) {
                    const entry = theme.wallpapers[surface];
                    if (!entry || typeof entry.src !== 'string' || !entry.src.startsWith('assets/')) continue;
                    const relName = entry.src.slice('assets/'.length);
                    const assetPath = path.join(store.assetsDir, relName);
                    if (fs.existsSync(assetPath) && fs.lstatSync(assetPath).isFile()) {
                        keptWallpapers[surface] = entry;
                    } else {
                        allWarnings.push(
                            `Skipped missing wallpaper.${surface} asset "${entry.src}" (file not found in ${store.assetsDir}).`
                        );
                    }
                }
                if (Object.keys(keptWallpapers).length > 0) {
                    theme.wallpapers = keptWallpapers;
                } else {
                    delete theme.wallpapers;
                }
            }
            const saved = store.saveTheme(theme.id, theme);
            exported.push({
                id: saved.id,
                label: saved.theme.label,
                mode: saved.theme.mode,
                path: saved.path,
                bytes: saved.bytes,
                wcagOk: saved.audit.ok,
                syntaxCount: Object.keys(saved.theme.syntax || {}).length,
                wallpapers: saved.theme.wallpapers || {},
            });
        }
    } else {
        printHelp();
        throw new Error('Specify one of: --all-presets, --preset "<Name>", --from-pack <file>, --list, or --delete <id>.');
    }

    const result = {
        ok: true,
        pluginDir: store.pluginDir,
        pluginDirName: store.pluginDirName,
        manifestPath: store.manifestPath,
        exportedCount: exported.length,
        exported,
        warnings: allWarnings,
        activationSteps: [
            `Enable "${DEFAULT_PLUGIN_NAME}" (${store.pluginDirName}) once in Customizations -> Plugins.`,
            'Apply the exported theme in Settings > Appearance > Preset (or the plugin Themes card).',
        ],
    };

    if (opts.json) {
        console.log(JSON.stringify(result, null, 2));
    } else {
        console.log(`Exported ${exported.length} Native /theme file(s) to ${store.pluginDir}:`);
        for (const item of exported) {
            console.log(`  - ${item.id}.json [${item.mode}] "${item.label}" (${(item.bytes / 1024).toFixed(1)} KiB, WCAG=${item.wcagOk ? 'PASS' : 'WARN'}, syntax=${item.syntaxCount})`);
        }
        if (allWarnings.length > 0) {
            console.log('Warnings:');
            for (const w of allWarnings) console.log(`  ! ${w}`);
        }
        printActivationSteps(store);
    }

    return result;
}

module.exports = { runCli, parseArgs };

if (require.main === module) {
    try {
        runCli(process.argv.slice(2));
    } catch (err) {
        if (process.argv.includes('--json')) {
            console.error(JSON.stringify({ ok: false, error: err.message, code: err.code || 'CLI_ERROR' }));
        } else {
            console.error(`[export_native_theme] Error: ${err.message}`);
        }
        process.exit(1);
    }
}
