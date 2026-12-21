import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { minifyJsSafe, buildPayload } from '../scripts/build_payload.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const THEMES_PATH = path.join(REPO_ROOT, 'themes', 'themes.json');
const ENGINE_DIR = path.join(REPO_ROOT, 'engine');

describe('Payload Builder (scripts/build_payload.mjs)', () => {
    it('minifyJsSafe strips comments while preserving URLs, regexes, and template literals', () => {
        const sample = [
            '// standalone comment',
            'const url = "http://127.0.0.1:49688/api";',
            '/* block comment',
            '   spanning lines */',
            'const rx = /https?:\\/\\/foo\\/*bar/i;',
            'const tpl = `line1\\n${url} // inside template`;',
        ].join('\n');

        const minified = minifyJsSafe(sample);
        assert.ok(!minified.includes('standalone comment'));
        assert.ok(!minified.includes('block comment'));
        assert.ok(minified.includes('http://127.0.0.1:49688/api'));
        assert.ok(minified.includes('/https?:\\/\\/foo\\/*bar/i'));
        assert.ok(minified.includes('${url} // inside template'));
    });

    it('de-inlines local raster theme assets by default, stays under 400 KB, and passes node --check', () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-build-test-'));
        try {
            const outPath = path.join(tmpDir, 'theme_payload.js');
            const res = buildPayload({
                themes: THEMES_PATH,
                engineDir: ENGINE_DIR,
                out: outPath,
                minify: true,
                inlineAssets: false,
            });
            const code = fs.readFileSync(outPath, 'utf8');
            assert.ok(code.includes('theme-asset://wlop_cosmic_2k.webp'));
            assert.ok(!code.includes('data:image/webp;base64,'));
            assert.ok(code.includes('AGY.mod.hostBridge'), '9-module build must include host_bridge.js');
            assert.ok(code.includes('AGY.mod.pixelCompanions'), '9-module build must include pixel_companions.js');
            assert.ok(code.includes('AGY.COMPANION_PACKS'), '9-module build must define AGY.COMPANION_PACKS SSOT');
            assert.ok(res.sizeKb < 400, `Expected payload < 400 KB, got ${res.sizeKb.toFixed(1)} KB`);

            execFileSync(process.execPath, ['--check', outPath], { stdio: 'pipe' });
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });

    it('supports --inline-assets mode by embedding data:image/webp;base64', () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-build-inline-'));
        try {
            const outPath = path.join(tmpDir, 'theme_payload_inline.js');
            buildPayload({
                themes: THEMES_PATH,
                engineDir: ENGINE_DIR,
                out: outPath,
                minify: true,
                inlineAssets: true,
            });
            const code = fs.readFileSync(outPath, 'utf8');
            assert.ok(code.includes('data:image/webp;base64,'));
            assert.ok(!code.includes('theme-asset://wlop_cosmic_2k.webp'));
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });

    it('validates themes/themes.json schema, asset existence, and WLOP Cosmic pureBg fallback', () => {
        const themes = JSON.parse(fs.readFileSync(THEMES_PATH, 'utf8'));
        const themesDir = path.dirname(THEMES_PATH);
        const requiredFields = ['concept', 'primary', 'secondary', 'bg', 'frameBg', 'textColor', 'borderColor', 'overlayRgb'];
        const assetKeys = ['wallpaper', 'sticker', 'cornerSvg', 'userAvatar', 'agentAvatar'];

        for (const [name, cfg] of Object.entries(themes)) {
            for (const field of requiredFields) {
                assert.equal(typeof cfg[field], 'string', `Theme '${name}' missing string field '${field}'`);
                assert.ok(cfg[field].trim().length > 0, `Theme '${name}' has empty field '${field}'`);
            }
            for (const key of assetKeys) {
                const val = cfg[key];
                if (typeof val === 'string' && val.trim() && !val.startsWith('data:') && !val.startsWith('http')) {
                    const resolved = path.resolve(themesDir, val.trim());
                    assert.ok(fs.existsSync(resolved), `Missing asset for '${name}.${key}': ${val}`);
                }
            }
        }

        assert.ok(themes['WLOP Cosmic'], 'WLOP Cosmic preset must exist');
        assert.equal(typeof themes['WLOP Cosmic'].pureBg, 'string');
        assert.ok(themes['WLOP Cosmic'].pureBg.trim().length > 20, 'WLOP Cosmic must define a non-empty pureBg fallback');
    });
});
