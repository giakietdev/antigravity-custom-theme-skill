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

    it('builds split-bundle by default (boot < 320 KB, studio < 260 KB), de-inlines assets, and passes node --check on both', () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-build-test-'));
        try {
            const outPath = path.join(tmpDir, 'theme_payload.js');
            const studioOutPath = path.join(tmpDir, 'studio_payload.js');
            const res = buildPayload({
                themes: THEMES_PATH,
                engineDir: ENGINE_DIR,
                out: outPath,
                studioOut: studioOutPath,
                minify: true,
                inlineAssets: false,
            });
            const bootCode = fs.readFileSync(outPath, 'utf8');
            const studioCode = fs.readFileSync(studioOutPath, 'utf8');

            assert.equal(res.singleBundle, false);
            assert.ok(bootCode.includes('theme-asset://wlop_cosmic_2k.webp'));
            assert.ok(!bootCode.includes('data:image/webp;base64,'));
            assert.ok(bootCode.includes('__AGY_RUNTIME__'), 'Boot payload must expose window.__AGY_RUNTIME__');
            assert.ok(bootCode.includes('AGY.mod.hostBridge'), 'Boot payload must include host_bridge.js');
            assert.ok(bootCode.includes('AGY.mod.pixelCompanions'), 'Boot payload must include pixel_companions.js');
            assert.ok(bootCode.includes('AGY.COMPANION_PACKS'), 'Boot payload must define AGY.COMPANION_PACKS SSOT');
            assert.ok(!bootCode.includes('AGY.mod.studio='), 'Boot payload must NOT bundle studio.js in split mode');
            assert.ok(studioCode.includes('window.__AGY_RUNTIME__'), 'Studio payload must bind window.__AGY_RUNTIME__');
            assert.ok(studioCode.includes('window.__AGY_STUDIO_LOADED__'), 'Studio payload must mark __AGY_STUDIO_LOADED__');
            assert.ok(studioCode.includes('AGY.mod.studio'), 'Studio payload must register AGY.mod.studio');
            assert.ok(res.sizeKb < 320, `Expected boot payload < 320 KB, got ${res.sizeKb.toFixed(1)} KB`);
            assert.ok(res.studioSizeKb < 260, `Expected studio payload < 260 KB, got ${res.studioSizeKb.toFixed(1)} KB`);

            execFileSync(process.execPath, ['--check', outPath], { stdio: 'pipe' });
            execFileSync(process.execPath, ['--check', studioOutPath], { stdio: 'pipe' });
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });

    it('supports --single-bundle mode by merging boot + studio into 1 file passing node --check', () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-build-single-'));
        try {
            const outPath = path.join(tmpDir, 'theme_payload_single.js');
            const res = buildPayload({
                themes: THEMES_PATH,
                engineDir: ENGINE_DIR,
                out: outPath,
                minify: true,
                singleBundle: true,
            });
            const code = fs.readFileSync(outPath, 'utf8');
            assert.equal(res.singleBundle, true);
            assert.equal(res.studioOut, null);
            assert.ok(code.includes('AGY.mod.hostBridge'));
            assert.ok(code.includes('AGY.mod.studio'));
            assert.ok(code.includes('window.__AGY_STUDIO_LOADED__ = true'));
            assert.equal(fs.existsSync(path.join(tmpDir, 'studio_payload.js')), false);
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

    it('[P1-04][P2-03][P2-05a] atomic build leaves zero .tmp files, installers always rebuild both split bundles, and doctor/bat match v3.0', () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-atomic-build-'));
        try {
            const outPath = path.join(tmpDir, 'theme_payload.js');
            const studioOutPath = path.join(tmpDir, 'studio_payload.js');
            buildPayload({
                themes: THEMES_PATH,
                engineDir: ENGINE_DIR,
                out: outPath,
                studioOut: studioOutPath,
                minify: true,
            });
            const leftovers = fs.readdirSync(tmpDir).filter((f) => f.endsWith('.tmp'));
            assert.equal(leftovers.length, 0, 'Atomic payload write must leave zero .tmp files');
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }

        // Installers must always rebuild and verify both theme_payload.js & studio_payload.js (v2.x -> v3.0 upgrade fix)
        const winInstall = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'install-win.ps1'), 'utf8');
        const unixInstall = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'install-unix.sh'), 'utf8');
        assert.ok(!winInstall.includes('if (-not (Test-Path $PayloadJs))'), 'install-win.ps1 must not skip build when theme_payload.js exists');
        assert.ok(winInstall.includes('studio_payload.js'), 'install-win.ps1 must verify dist/studio_payload.js');
        assert.ok(!unixInstall.includes('if [ -f "$PAYLOAD_JS" ]; then\n        return 0'), 'install-unix.sh must not skip build when theme_payload.js exists');
        assert.ok(unixInstall.includes('studio_payload.js'), 'install-unix.sh must verify dist/studio_payload.js');

        // agy-theme.bat v3.0 banner + both payloads, doctor.js Layer 5 nativePluginApiReady check
        const batSrc = fs.readFileSync(path.join(REPO_ROOT, 'agy-theme.bat'), 'utf8');
        assert.ok(batSrc.includes('Antigravity Custom Theme v3.0'));
        assert.ok(batSrc.includes('studio_payload.js'));
        const doctorSrc = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'doctor.js'), 'utf8');
        assert.ok(doctorSrc.includes('!primary.nativePluginApiReady'));
    });
});
