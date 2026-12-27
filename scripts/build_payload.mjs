#!/usr/bin/env node
/**
 * Pure Node.js (>= 22, zero dependencies) multi-module bundler for Antigravity Custom Theme v3.0.
 * Default Split-Bundle mode:
 *   - BOOT_MODULES (8 modules)   -> dist/theme_payload.js (< 320 KB)
 *   - STUDIO_MODULES (on-demand) -> dist/studio_payload.js (< 260 KB)
 * Standalone mode (--single-bundle / --inline-assets):
 *   - Merges all modules into a single self-contained IIFE for DevTools Console pasting.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const ASSET_KEYS = ['wallpaper', 'sticker', 'cornerSvg', 'userAvatar', 'agentAvatar'];
export const BOOT_MODULES = [
    'i18n.js',
    'palette.js',
    'host_bridge.js',
    'char_builder.js',
    'fx_ambient.js',
    'pixel_companions.js',
    'companion.js',
    'core.js',
];
export const STUDIO_MODULES = [
    'native_editor.js',
    'studio.js',
];
const OPTIONAL_STUDIO_MODULES = new Set(['native_editor.js']);
const MODULE_ORDER = [
    'i18n.js',
    'palette.js',
    'host_bridge.js',
    'char_builder.js',
    'fx_ambient.js',
    'pixel_companions.js',
    'companion.js',
    'native_editor.js',
    'studio.js',
    'core.js',
];

const RASTER_MIME_MAP = {
    '.webp': 'image/webp',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.avif': 'image/avif',
};

const SAFE_THEME_RASTER_RE = /^[a-zA-Z0-9._-]{1,120}\.(webp|png|jpg|jpeg|gif|avif)$/;

function normalizeDirPath(p) {
    return process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p);
}

function encodeSvg(svgPath) {
    const svgText = fs.readFileSync(svgPath, 'utf8');
    return 'data:image/svg+xml,' + encodeURIComponent(svgText);
}

function encodeRaster(imgPath) {
    const raw = fs.readFileSync(imgPath);
    const ext = path.extname(imgPath).toLowerCase();
    const mime = RASTER_MIME_MAP[ext] || 'image/png';
    return `data:${mime};base64,${raw.toString('base64')}`;
}

export function resolveAssetValue(value, themesDir, { inlineAssets = false } = {}) {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    if (
        !trimmed ||
        trimmed.startsWith('data:') ||
        trimmed.startsWith('http://') ||
        trimmed.startsWith('https://') ||
        trimmed.startsWith('theme-asset://')
    ) {
        return trimmed;
    }

    const assetPath = path.isAbsolute(trimmed)
        ? trimmed
        : path.resolve(themesDir, trimmed);

    if (!fs.existsSync(assetPath) || !fs.statSync(assetPath).isFile()) {
        throw new Error(`Theme asset not found: ${trimmed} (resolved: ${assetPath})`);
    }

    if (path.extname(assetPath).toLowerCase() === '.svg') {
        return encodeSvg(assetPath);
    }

    if (!inlineAssets) {
        const expectedAssetsDir = normalizeDirPath(path.join(themesDir, 'assets'));
        const actualDir = normalizeDirPath(path.dirname(assetPath));
        const baseName = path.basename(assetPath);
        if (actualDir === expectedAssetsDir && SAFE_THEME_RASTER_RE.test(baseName)) {
            return `theme-asset://${baseName}`;
        }
    }

    return encodeRaster(assetPath);
}

/**
 * Safely strip block comments and comment-only/blank lines outside strings & template literals.
 * Preserves template literal content verbatim and never breaks http:// or regex literals.
 */
export function minifyJsSafe(src) {
    const len = src.length;
    let out = '';
    let i = 0;
    let state = 'code'; // 'code' | 'single' | 'double' | 'template'
    const templateBraceStack = [];
    let atLineStart = true;

    while (i < len) {
        const ch = src[i];
        const next = i + 1 < len ? src[i + 1] : '';

        if (state === 'single') {
            out += ch;
            if (ch === '\\' && i + 1 < len) {
                out += src[i + 1];
                i += 2;
                continue;
            }
            if (ch === "'" || ch === '\n') state = 'code';
            if (ch === '\n') atLineStart = true;
            i++;
            continue;
        }

        if (state === 'double') {
            out += ch;
            if (ch === '\\' && i + 1 < len) {
                out += src[i + 1];
                i += 2;
                continue;
            }
            if (ch === '"' || ch === '\n') state = 'code';
            if (ch === '\n') atLineStart = true;
            i++;
            continue;
        }

        if (state === 'template') {
            if (ch === '\\' && i + 1 < len) {
                out += ch + src[i + 1];
                i += 2;
                continue;
            }
            if (ch === '`') {
                out += ch;
                state = 'code';
                i++;
                continue;
            }
            if (ch === '$' && next === '{') {
                out += '${';
                templateBraceStack.push(0);
                state = 'code';
                i += 2;
                continue;
            }
            out += ch;
            i++;
            continue;
        }

        // state === 'code'
        if (ch === "'") {
            out += ch;
            state = 'single';
            atLineStart = false;
            i++;
            continue;
        }
        if (ch === '"') {
            out += ch;
            state = 'double';
            atLineStart = false;
            i++;
            continue;
        }
        if (ch === '`') {
            out += ch;
            state = 'template';
            atLineStart = false;
            i++;
            continue;
        }

        if (templateBraceStack.length > 0) {
            if (ch === '{') {
                templateBraceStack[templateBraceStack.length - 1]++;
            } else if (ch === '}') {
                if (templateBraceStack[templateBraceStack.length - 1] === 0) {
                    templateBraceStack.pop();
                    out += '}';
                    state = 'template';
                    i++;
                    continue;
                }
                templateBraceStack[templateBraceStack.length - 1]--;
            }
        }

        // Strip comment-only // lines safely without touching http:// or inline regexes
        if (atLineStart && ch === '/' && next === '/') {
            i += 2;
            while (i < len && src[i] !== '\n') i++;
            continue;
        }

        // Strip /* ... */ block comments outside strings/templates (valid regex never starts with /*)
        if (ch === '/' && next === '*') {
            const prevChar = i > 0 ? src[i - 1] : '';
            if (prevChar !== '[' && prevChar !== '\\') {
                i += 2;
                let sawNewline = false;
                while (i < len && !(src[i] === '*' && src[i + 1] === '/')) {
                    if (src[i] === '\n') sawNewline = true;
                    i++;
                }
                if (i < len) i += 2;
                out += sawNewline ? '\n' : ' ';
                if (sawNewline) atLineStart = true;
                continue;
            }
        }

        if (ch === '\r') {
            i++;
            continue;
        }
        if (ch === '\n') {
            out += '\n';
            atLineStart = true;
            i++;
            continue;
        }
        if (atLineStart && (ch === ' ' || ch === '\t')) {
            i++;
            continue;
        }

        atLineStart = false;
        out += ch;
        i++;
    }

    // Drop blank lines outside template literals by collapsing consecutive empty lines in code
    const lines = out.split('\n');
    const cleaned = [];
    for (const line of lines) {
        if (line.trim() === '') continue;
        cleaned.push(line.replace(/[ \t]+$/, ''));
    }
    return cleaned.join('\n');
}

function parseArgs(argv) {
    const opts = {
        themes: path.join(REPO_ROOT, 'themes', 'themes.json'),
        engineDir: path.join(REPO_ROOT, 'engine'),
        out: path.join(REPO_ROOT, 'dist', 'theme_payload.js'),
        studioOut: null,
        minify: true,
        inlineAssets: false,
        singleBundle: false,
    };

    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--no-minify') {
            opts.minify = false;
        } else if (arg === '--inline-assets') {
            opts.inlineAssets = true;
            opts.singleBundle = true;
        } else if (arg === '--single-bundle') {
            opts.singleBundle = true;
        } else if (arg === '--themes' && argv[i + 1]) {
            opts.themes = path.resolve(argv[++i]);
        } else if (arg === '--out' && argv[i + 1]) {
            opts.out = path.resolve(argv[++i]);
        } else if (arg === '--studio-out' && argv[i + 1]) {
            opts.studioOut = path.resolve(argv[++i]);
        } else if (arg === '--engine-dir' && argv[i + 1]) {
            opts.engineDir = path.resolve(argv[++i]);
        } else if (arg === '--help' || arg === '-h') {
            console.log(
                'Usage: node scripts/build_payload.mjs [--themes <path>] [--out <path>] [--studio-out <path>] [--engine-dir <dir>] [--single-bundle] [--no-minify] [--inline-assets]'
            );
            process.exit(0);
        } else {
            throw new Error(`Unknown argument: ${arg}`);
        }
    }
    return opts;
}

function readModules(engineDir, moduleList, { minify = true, optionalSet = OPTIONAL_STUDIO_MODULES } = {}) {
    let rawBytes = 0;
    let minBytes = 0;
    const bodies = [];
    const included = [];

    for (const modFile of moduleList) {
        const modPath = path.join(engineDir, modFile);
        if (!fs.existsSync(modPath)) {
            if (optionalSet.has(modFile)) continue;
            throw new Error(`Engine module not found: ${modPath}`);
        }
        const rawSrc = fs.readFileSync(modPath, 'utf8');
        rawBytes += Buffer.byteLength(rawSrc, 'utf8');
        const processed = minify ? minifyJsSafe(rawSrc) : rawSrc.replace(/\r\n/g, '\n');
        minBytes += Buffer.byteLength(processed, 'utf8');
        bodies.push(processed);
        included.push(modFile);
    }
    return { rawBytes, minBytes, bodies, included };
}

function atomicWriteFileSync(targetPath, content) {
    const dir = path.dirname(targetPath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpName = `.${path.basename(targetPath)}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    const tmpPath = path.join(dir, tmpName);
    try {
        fs.writeFileSync(tmpPath, content, 'utf8');
        fs.renameSync(tmpPath, targetPath);
    } catch (err) {
        try {
            if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
        } catch (_) {}
        throw err;
    }
}

export function buildPayload({
    themes,
    engineDir,
    out,
    studioOut = null,
    minify = true,
    inlineAssets = false,
    singleBundle = undefined,
}) {
    const t0 = performance.now();
    if (!fs.existsSync(themes)) {
        throw new Error(`themes.json not found: ${themes}`);
    }

    const isSingle = singleBundle !== undefined ? Boolean(singleBundle) : Boolean(inlineAssets);
    const resolvedStudioOut = studioOut || path.join(path.dirname(out), 'studio_payload.js');

    const themesRaw = JSON.parse(fs.readFileSync(themes, 'utf8'));
    if (!themesRaw || typeof themesRaw !== 'object' || Array.isArray(themesRaw) || Object.keys(themesRaw).length === 0) {
        throw new Error('themes.json must be a non-empty JSON object keyed by theme name.');
    }

    const themesDir = path.dirname(themes);
    const resolvedThemes = {};
    for (const [name, cfg] of Object.entries(themesRaw)) {
        if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) {
            throw new Error(`Theme '${name}' must be a JSON object.`);
        }
        const copied = { ...cfg };
        for (const key of ASSET_KEYS) {
            if (Object.prototype.hasOwnProperty.call(copied, key)) {
                copied[key] = resolveAssetValue(copied[key], themesDir, { inlineAssets });
            }
        }
        resolvedThemes[name] = copied;
    }

    const themesJson = JSON.stringify(resolvedThemes);
    const themeNames = Object.keys(resolvedThemes);

    if (isSingle) {
        const all = readModules(engineDir, MODULE_ORDER, { minify });
        const compiled = [
            '(() => {',
            `const THEMES = ${themesJson};`,
            'const AGY = { THEMES, mod: {} };',
            'Object.defineProperty(window, \'__AGY_RUNTIME__\', { value: AGY, configurable: true, writable: true });',
            ...all.bodies,
            'window.__AGY_STUDIO_LOADED__ = true;',
            '})();',
            '',
        ].join('\n');

        atomicWriteFileSync(out, compiled);

        const elapsedMs = performance.now() - t0;
        const sizeKb = fs.statSync(out).size / 1024;
        console.log(
            `[build_payload.mjs] Built single-bundle ${out} (${sizeKb.toFixed(1)} KB, engine ${(all.rawBytes / 1024).toFixed(1)}->${(all.minBytes / 1024).toFixed(1)} KB, ${all.included.length} modules) ` +
            `in ${elapsedMs.toFixed(0)} ms with ${themeNames.length} theme(s): ${themeNames.join(', ')}`
        );

        return { out, studioOut: null, sizeKb, studioSizeKb: 0, singleBundle: true, elapsedMs, themes: themeNames };
    }

    const boot = readModules(engineDir, BOOT_MODULES, { minify });
    const studio = readModules(engineDir, STUDIO_MODULES, { minify });

    const bootCompiled = [
        '(() => {',
        `const THEMES = ${themesJson};`,
        'const AGY = { THEMES, mod: {} };',
        'Object.defineProperty(window, \'__AGY_RUNTIME__\', { value: AGY, configurable: true, writable: true });',
        'window.__AGY_STUDIO_LOADED__ = false;',
        ...boot.bodies,
        '})();',
        '',
    ].join('\n');

    const studioCompiled = [
        '(() => {',
        'const AGY = window.__AGY_RUNTIME__;',
        'if (!AGY || !AGY.mod) return;',
        ...studio.bodies,
        'window.__AGY_STUDIO_LOADED__ = true;',
        '})();',
        '',
    ].join('\n');

    atomicWriteFileSync(out, bootCompiled);
    atomicWriteFileSync(resolvedStudioOut, studioCompiled);

    const elapsedMs = performance.now() - t0;
    const sizeKb = fs.statSync(out).size / 1024;
    const studioSizeKb = fs.statSync(resolvedStudioOut).size / 1024;

    console.log(
        `[build_payload.mjs] Built split-bundle ${out} (${sizeKb.toFixed(1)} KB, ${boot.included.length} boot modules) + ${resolvedStudioOut} (${studioSizeKb.toFixed(1)} KB, ${studio.included.length} studio module(s)) ` +
        `in ${elapsedMs.toFixed(0)} ms with ${themeNames.length} theme(s): ${themeNames.join(', ')}`
    );

    return {
        out,
        studioOut: resolvedStudioOut,
        sizeKb,
        studioSizeKb,
        singleBundle: false,
        elapsedMs,
        themes: themeNames,
    };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
    try {
        const opts = parseArgs(process.argv.slice(2));
        buildPayload(opts);
    } catch (err) {
        console.error(`[build_payload.mjs] Error: ${err.message}`);
        process.exit(1);
    }
}
