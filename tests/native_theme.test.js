'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
    RESERVED_LABELS,
    CORE_SEED_KEYS,
    EXTRA_SEED_KEYS,
    SYNTAX_KEYS,
    MAX_THEMES_PER_PLUGIN,
    MAX_SVG_BYTES,
    MAX_RASTER_BYTES,
    isReservedLabel,
    disambiguateLabel,
    isValidThemeId,
    generateSyntaxPalette,
    auditThemeContrast,
    compileNativeTheme,
    compileFromBuiltInPreset,
    compileFromAgyThemePack,
    validateAssetBuffer,
    createPluginStore,
} = require('../scripts/native_theme_compiler');

const REPO_ROOT = path.resolve(__dirname, '..');
const THEMES_PATH = path.join(REPO_ROOT, 'themes', 'themes.json');
const CLI_PATH = path.join(REPO_ROOT, 'scripts', 'export_native_theme.js');

describe('Native /theme Compiler — Reserved Labels, Seeds & 18 Prism Syntax WCAG AA', () => {
    it('detects, disambiguates, and optionally rejects all 17 Antigravity reserved labels', () => {
        assert.equal(RESERVED_LABELS.length, 17);
        for (const label of RESERVED_LABELS) {
            assert.equal(isReservedLabel(label), true, `Expected "${label}" to be reserved`);
            assert.equal(isReservedLabel(label.toUpperCase()), true, `Expected case-insensitive match for "${label}"`);

            const dis = disambiguateLabel(label);
            assert.equal(dis.disambiguated, true);
            assert.equal(isReservedLabel(dis.label), false);
            assert.ok(dis.label.endsWith('(Studio)'));

            const compiled = compileNativeTheme({ label, mode: 'dark' });
            assert.equal(compiled.theme.label, dis.label);
            assert.ok(compiled.warnings.some((w) => w.includes('reserved')));

            assert.throws(
                () => compileNativeTheme({ label, mode: 'dark' }, { rejectReserved: true }),
                (err) => err && err.code === 'RESERVED_LABEL' && err.statusCode === 400
            );
        }
        assert.equal(isReservedLabel('WLOP Cosmic'), false);
    });

    it('enforces opaque #rrggbb on all 5 core seeds and preserves alpha on 13 extra seeds', () => {
        const { theme } = compileNativeTheme({
            id: 'alpha-test',
            label: 'Alpha Test',
            mode: 'dark',
            seeds: {
                background: '#0b1020cc',
                foreground: 'rgba(248, 250, 252, 0.85)',
                primary: '#38bdf8aa',
                primaryForeground: '#090d16ee',
                codeForeground: 'rgba(226, 232, 240, 0.9)',
                homeGlow: '#38bdf844',
                border: 'rgba(148, 163, 184, 0.25)',
                cardBorder: '#fbbf2433',
            },
        });

        for (const key of CORE_SEED_KEYS) {
            assert.match(theme.seeds[key], /^#[0-9a-f]{6}$/, `Core seed ${key} must be strict opaque #rrggbb, got ${theme.seeds[key]}`);
        }
        for (const key of EXTRA_SEED_KEYS) {
            assert.match(theme.seeds[key], /^#[0-9a-f]{6}([0-9a-f]{2})?$/, `Extra seed ${key} must be #rrggbb or #rrggbbaa, got ${theme.seeds[key]}`);
        }
        assert.equal(theme.seeds.homeGlow, '#38bdf844');
        assert.equal(theme.seeds.cardBorder, '#fbbf2433');
        assert.equal(theme.seeds.border.length, 9, 'rgba border should convert to #rrggbbaa');
    });

    it('synthesizes all 18 Prism syntax tokens meeting WCAG AA over both background and card (Dark & Light)', () => {
        assert.equal(SYNTAX_KEYS.length, 18);

        for (const mode of ['dark', 'light']) {
            const bg = mode === 'dark' ? '#090d18' : '#f8fafc';
            const card = mode === 'dark' ? '#141c2f' : '#ffffff';
            const syntax = generateSyntaxPalette({
                background: bg,
                card,
                foreground: mode === 'dark' ? '#f1f5f9' : '#0f172a',
                primary: mode === 'dark' ? '#fbbf24' : '#2563eb',
                secondary: mode === 'dark' ? '#38bdf8' : '#0891b2',
                mode,
            });
            assert.equal(Object.keys(syntax).length, 18);
            for (const key of SYNTAX_KEYS) {
                assert.match(syntax[key], /^#[0-9a-f]{6}$/);
            }

            const { theme, audit } = compileNativeTheme({
                id: `wcag-${mode}`,
                label: `WCAG ${mode}`,
                mode,
                seeds: { background: bg, card },
            });
            assert.equal(audit.ok, true, `WCAG audit failed for ${mode}: ${JSON.stringify(audit.failures)}`);
            assert.ok(audit.minBodyRatio >= 4.5);
            assert.ok(audit.minControlRatio >= 4.5);
            assert.ok(audit.minSyntaxRatio >= 3.0);
            assert.equal(Object.keys(theme.syntax).length, 18);
        }

        // Verify all 5 built-in presets pass WCAG AA in both native mode and paired Dark+Light mode
        const presets = JSON.parse(fs.readFileSync(THEMES_PATH, 'utf8'));
        for (const [name, cfg] of Object.entries(presets)) {
            const pair = compileFromBuiltInPreset(name, cfg, { mode: 'pair' });
            assert.equal(pair.paired, true);
            assert.equal(pair.themes.length, 2);
            assert.equal(pair.themes[0].label, pair.themes[1].label, 'Paired Dark+Light must share one label');
            assert.equal(pair.themes[0].mode, 'dark');
            assert.equal(pair.themes[1].mode, 'light');
            assert.ok(pair.themes[0].id.endsWith('-dark'));
            assert.ok(pair.themes[1].id.endsWith('-light'));
            for (const theme of pair.themes) {
                const audit = auditThemeContrast(theme);
                assert.equal(audit.ok, true, `Preset ${name} (${theme.mode}) failed WCAG: ${JSON.stringify(audit.failures)}`);
            }
        }
    });

    it('compiles legacy .agytheme.json pack cleanly', () => {
        const presets = JSON.parse(fs.readFileSync(THEMES_PATH, 'utf8'));
        const res = compileFromAgyThemePack(
            {
                version: 2,
                name: 'My Custom Neon',
                config: {
                    themeName: 'Tokyo Neon',
                    customPalette: { isLight: false, primary: '#f472b6', secondary: '#22d3ee' },
                },
            },
            { builtInThemes: presets }
        );
        assert.equal(res.themes.length, 1);
        assert.equal(res.themes[0].label, 'My Custom Neon');
        assert.equal(auditThemeContrast(res.themes[0]).ok, true);
    });
});

describe('Native /theme Plugin Store — Security, Caps, SVG Guard, Symlinks & Orphan GC', () => {
    it('validates theme IDs and blocks Windows reserved device names', () => {
        assert.equal(isValidThemeId('wlop-cosmic'), true);
        assert.equal(isValidThemeId('my_theme_01'), true);
        assert.equal(isValidThemeId('BadUpper'), false);
        assert.equal(isValidThemeId('../escape'), false);
        assert.equal(isValidThemeId('a'.repeat(49)), false);
        for (const dev of ['con', 'nul', 'prn', 'aux', 'com1', 'com9', 'lpt1', 'lpt9']) {
            assert.equal(isValidThemeId(dev), false, `Windows device name "${dev}" must be rejected`);
        }
    });

    it('enforces 32-theme cap (409 on 33rd), 64 KiB JSON cap, and never touches config.json', () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-native-store-'));
        try {
            const pluginDir = path.join(tmpDir, 'antigravity-custom-theme-studio');
            const store = createPluginStore(pluginDir);

            for (let i = 1; i <= MAX_THEMES_PER_PLUGIN; i++) {
                const id = `theme-${String(i).padStart(2, '0')}`;
                const saved = store.saveTheme(id, { label: `Theme ${i}`, mode: 'dark' });
                assert.equal(saved.ok, true);
            }

            assert.equal(store.listThemes().count, 32);

            // Updating an existing theme when at 32/32 MUST succeed
            const updated = store.saveTheme('theme-01', { label: 'Theme 1 Updated', mode: 'light' });
            assert.equal(updated.ok, true);
            assert.equal(updated.theme.mode, 'light');

            // Adding a 33rd distinct theme MUST fail with 409
            assert.throws(
                () => store.saveTheme('theme-33', { label: 'Theme 33', mode: 'dark' }),
                (err) => err && err.code === 'THEME_LIMIT_EXCEEDED' && err.statusCode === 409
            );

            // Never creates config.json anywhere in tmpDir
            assert.equal(fs.existsSync(path.join(tmpDir, 'config.json')), false);
            assert.equal(fs.existsSync(path.join(pluginDir, 'config.json')), false);

            // Verify 64 KiB read cap on manually bloated JSONC file
            const bloatedPath = path.join(pluginDir, 'themes', 'theme-02.json');
            fs.writeFileSync(bloatedPath, '// ' + 'x'.repeat(65 * 1024) + '\n{}', 'utf8');
            assert.throws(
                () => store.getTheme('theme-02'),
                (err) => err && err.code === 'THEME_TOO_LARGE' && err.statusCode === 413
            );
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });

    it('rejects SVG DTD/ENTITY/XSS, oversized SVG (>512 KiB), .gif, and oversized raster (>4 MiB)', () => {
        const goodSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>', 'utf8');
        assert.equal(validateAssetBuffer('clean.svg', goodSvg).contentType, 'image/svg+xml');

        const badSvgs = [
            '<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><svg xmlns="http://www.w3.org/2000/svg"></svg>',
            '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
            '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>',
            '<svg xmlns="http://www.w3.org/2000/svg" width="10"onload="alert(1)"></svg>',
            "<svg xmlns='http://www.w3.org/2000/svg' width='10'onerror='alert(1)'></svg>",
            '<svg/onload="alert(1)" xmlns="http://www.w3.org/2000/svg"></svg>',
            '<svg xmlns="http://www.w3.org/2000/svg"><a href="javascript:alert(1)"></a></svg>',
            '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><div>hi</div></foreignObject></svg>',
            '<svg viewBox="0 0 10 10"></svg>', // missing xmlns
        ];
        for (const bad of badSvgs) {
            assert.throws(
                () => validateAssetBuffer('bad.svg', Buffer.from(bad, 'utf8')),
                (err) => err && err.statusCode === 400
            );
        }

        const bigSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg">${'a'.repeat(MAX_SVG_BYTES + 100)}</svg>`, 'utf8');
        assert.throws(
            () => validateAssetBuffer('huge.svg', bigSvg),
            (err) => err && err.code === 'SVG_TOO_LARGE' && err.statusCode === 413
        );

        assert.throws(
            () => validateAssetBuffer('anim.gif', Buffer.from('GIF89a')),
            (err) => err && err.code === 'UNSUPPORTED_GIF' && err.statusCode === 415
        );

        const bigRaster = Buffer.alloc(MAX_RASTER_BYTES + 16, 0x20);
        assert.throws(
            () => validateAssetBuffer('huge.webp', bigRaster),
            (err) => err && err.code === 'ASSET_TOO_LARGE' && err.statusCode === 413
        );
    });

    it('garbage-collects orphaned assets on deleteTheme while keeping shared referenced assets', () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-native-gc-'));
        try {
            const store = createPluginStore(path.join(tmpDir, 'plugin'));
            const svgBuf = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"></svg>', 'utf8');
            store.saveAsset('shared.svg', svgBuf);
            store.saveAsset('only_a.svg', svgBuf);

            store.saveTheme('theme-a', {
                label: 'Theme A',
                mode: 'dark',
                wallpapers: {
                    home: { src: 'assets/shared.svg', opacity: 0.8 },
                    chat: { src: 'assets/only_a.svg', opacity: 0.4 },
                },
            });
            store.saveTheme('theme-b', {
                label: 'Theme B',
                mode: 'dark',
                wallpapers: {
                    home: { src: 'assets/shared.svg', opacity: 0.9 },
                },
            });

            const delA = store.deleteTheme('theme-a');
            assert.deepEqual(delA.prunedAssets, ['only_a.svg']);
            assert.equal(fs.existsSync(path.join(store.assetsDir, 'only_a.svg')), false);
            assert.equal(fs.existsSync(path.join(store.assetsDir, 'shared.svg')), true);

            const delB = store.deleteTheme('theme-b');
            assert.deepEqual(delB.prunedAssets, ['shared.svg']);
            assert.equal(fs.existsSync(path.join(store.assetsDir, 'shared.svg')), false);
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });

    it('blocks symlink escapes in themes/ and assets/', (t) => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-native-sym-'));
        try {
            const outside = path.join(tmpDir, 'outside.svg');
            fs.writeFileSync(outside, '<svg xmlns="http://www.w3.org/2000/svg"></svg>', 'utf8');
            const store = createPluginStore(path.join(tmpDir, 'plugin'));
            store.ensurePluginStructure();

            const linkAsset = path.join(store.assetsDir, 'escape.svg');
            const linkTheme = path.join(store.themesDir, 'escape.json');
            try {
                fs.symlinkSync(outside, linkAsset);
                fs.symlinkSync(outside, linkTheme);
            } catch (err) {
                if (err && (err.code === 'EPERM' || err.code === 'ENOTSUP')) {
                    t.skip(`Symlink privilege unavailable on this host (${err.code})`);
                    return;
                }
                throw err;
            }

            assert.throws(
                () => store.getAssetInfo('escape.svg'),
                (err) => err && err.statusCode === 403
            );
            assert.throws(
                () => store.getTheme('escape'),
                (err) => err && err.statusCode === 403
            );
            assert.throws(
                () => store.saveTheme('escape', { label: 'Overwrite', mode: 'dark' }),
                (err) => err && err.statusCode === 403
            );
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });
});

describe('No-CDP CLI (scripts/export_native_theme.js)', () => {
    it('exports --all-presets, paired Dark+Light, --list, and --delete strictly into temp dir', () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-cli-test-'));
        try {
            const outDir = path.join(tmpDir, 'antigravity-custom-theme-studio');
            const allRaw = execFileSync(process.execPath, [CLI_PATH, '--all-presets', '--out', outDir, '--json'], {
                encoding: 'utf8',
            });
            const allRes = JSON.parse(allRaw);
            assert.equal(allRes.ok, true);
            assert.equal(allRes.exportedCount, 5);
            assert.ok(fs.existsSync(path.join(outDir, 'plugin.json')));
            assert.ok(fs.existsSync(path.join(outDir, 'assets', 'wlop_cosmic_2k.webp')));
            for (const item of allRes.exported) {
                assert.equal(item.wcagOk, true);
                assert.equal(item.syntaxCount, 18);
            }

            // Paired export
            const pairRaw = execFileSync(
                process.execPath,
                [CLI_PATH, '--preset', 'Tokyo Neon', '--mode', 'pair', '--id', 'neon-duo', '--label', 'Neon Duo', '--out', outDir, '--json'],
                { encoding: 'utf8' }
            );
            const pairRes = JSON.parse(pairRaw);
            assert.equal(pairRes.ok, true);
            assert.equal(pairRes.exportedCount, 2);
            assert.equal(pairRes.exported[0].id, 'neon-duo-dark');
            assert.equal(pairRes.exported[1].id, 'neon-duo-light');
            assert.equal(pairRes.exported[0].label, 'Neon Duo');
            assert.equal(pairRes.exported[1].label, 'Neon Duo');

            // --list
            const listRaw = execFileSync(process.execPath, [CLI_PATH, '--list', '--out', outDir, '--json'], {
                encoding: 'utf8',
            });
            const listRes = JSON.parse(listRaw);
            assert.equal(listRes.count, 7);

            // --delete
            const delRaw = execFileSync(process.execPath, [CLI_PATH, '--delete', 'wlop-cosmic', '--out', outDir, '--json'], {
                encoding: 'utf8',
            });
            const delRes = JSON.parse(delRaw);
            assert.equal(delRes.ok, true);
            assert.deepEqual(delRes.prunedAssets, ['wlop_cosmic_2k.webp']);
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });
});
