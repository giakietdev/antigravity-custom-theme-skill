'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const REPO_ROOT = path.resolve(__dirname, '..');

function createFakeElement(tagName, id = '', className = '') {
    const styleMap = new Map();
    const attrs = new Map();
    const children = [];
    const el = {
        tagName: String(tagName || 'DIV').toUpperCase(),
        nodeType: 1,
        id,
        className,
        dataset: {},
        textContent: '',
        innerHTML: '',
        parentNode: null,
        parentElement: null,
        children,
        firstChild: null,
        style: {
            setProperty(k, v) { styleMap.set(k, String(v)); },
            getPropertyValue(k) { return styleMap.get(k) || ''; },
            removeProperty(k) { styleMap.delete(k); },
            _map: styleMap,
        },
        classList: {
            _set: new Set(String(className).split(/\s+/).filter(Boolean)),
            add(c) { this._set.add(c); },
            remove(c) { this._set.delete(c); },
            toggle(c, force) {
                if (force === undefined) {
                    if (this._set.has(c)) { this._set.delete(c); return false; }
                    this._set.add(c); return true;
                }
                if (force) this._set.add(c); else this._set.delete(c);
                return Boolean(force);
            },
            contains(c) { return this._set.has(c); },
        },
        setAttribute(k, v) { attrs.set(k, String(v)); },
        getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
        removeAttribute(k) { attrs.delete(k); },
        appendChild(child) {
            child.parentNode = el;
            child.parentElement = el;
            children.push(child);
            el.firstChild = children[0] || null;
            return child;
        },
        insertBefore(child, ref) {
            child.parentNode = el;
            child.parentElement = el;
            const idx = ref ? children.indexOf(ref) : -1;
            if (idx >= 0) children.splice(idx, 0, child);
            else children.unshift(child);
            el.firstChild = children[0] || null;
            return child;
        },
        remove() {
            if (el.parentNode && Array.isArray(el.parentNode.children)) {
                const idx = el.parentNode.children.indexOf(el);
                if (idx >= 0) el.parentNode.children.splice(idx, 1);
                el.parentNode.firstChild = el.parentNode.children[0] || null;
            }
            el.parentNode = null;
            el.parentElement = null;
        },
        addEventListener() {},
        removeEventListener() {},
        querySelector() { return null; },
        querySelectorAll() { return []; },
        closest() { return null; },
        getBoundingClientRect() { return { left: 0, top: 0, right: 1280, bottom: 800, width: 1280, height: 800 }; },
        load() {},
        pause() {},
        play() { return Promise.resolve(); },
    };
    return el;
}

function createSandbox({ themes = null, initialConfig = {}, mediaApi = null } = {}) {
    const store = new Map();
    const localStorage = {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => { store.set(String(k), String(v)); },
        removeItem: (k) => { store.delete(String(k)); },
    };

    const head = createFakeElement('HEAD');
    const body = createFakeElement('BODY');
    const shell = createFakeElement('DIV', '', 'agy-shell');
    body.appendChild(shell);

    function walk(root, fn) {
        for (const ch of root.children) {
            if (fn(ch)) return ch;
            const nested = walk(ch, fn);
            if (nested) return nested;
        }
        return null;
    }

    const document = {
        head,
        body,
        documentElement: head,
        hidden: false,
        createElement: (tag) => createFakeElement(tag),
        getElementById(id) {
            return walk(head, (el) => el.id === id) || walk(body, (el) => el.id === id);
        },
        querySelector(sel) {
            if (sel === '.agy-shell') return shell;
            if (sel.startsWith('#')) return document.getElementById(sel.slice(1));
            return null;
        },
        querySelectorAll() { return []; },
        addEventListener() {},
        removeEventListener() {},
    };

    const savedPayloads = [];
    const windowObj = {
        document,
        localStorage,
        innerWidth: 1280,
        innerHeight: 800,
        devicePixelRatio: 1,
        __AGY_INITIAL_CONFIG__: { ...initialConfig },
        __AGY_MEDIA_API__: mediaApi,
        agySaveThemeConfig: (payload) => { savedPayloads.push(payload); },
        addEventListener() {},
        removeEventListener() {},
        matchMedia: () => ({ matches: false, addEventListener() {} }),
    };

    const loadedThemes = themes || JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'themes', 'themes.json'), 'utf8'));
    const AGY = { THEMES: loadedThemes, mod: {} };

    class FakeObserver {
        constructor() { this.disconnected = false; }
        observe() {}
        disconnect() { this.disconnected = true; }
    }

    const sandbox = {
        AGY,
        window: windowObj,
        document,
        localStorage,
        AbortController,
        MutationObserver: FakeObserver,
        ResizeObserver: FakeObserver,
        Image: class FakeImage { set src(_) {} },
        getComputedStyle: () => ({ visibility: 'visible', backdropFilter: 'none' }),
        setTimeout: () => 1,
        clearTimeout() {},
        requestAnimationFrame: () => 1,
        cancelAnimationFrame() {},
        console,
        Math,
        Date,
        JSON,
        Set,
        Map,
        Array,
        Object,
        Number,
        String,
        Boolean,
        RegExp,
        Error,
        parseInt,
        parseFloat,
        encodeURIComponent,
        decodeURIComponent,
    };

    const ctx = vm.createContext(sandbox);
    const loadModule = (relPath) => {
        const src = fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
        vm.runInContext(src, ctx, { filename: relPath });
    };

    return { ctx, AGY, windowObj, document, shell, savedPayloads, loadModule };
}

describe('Engine palette.js', () => {
    it('parses #rgb, #rrggbb, legacy rgb/rgba, and CSS Color 4 rgb(r g b / a) formats', () => {
        const { AGY, loadModule } = createSandbox();
        loadModule('engine/palette.js');
        const { toRgbTuple, buildPaletteFromSamples, contrastRatio } = AGY.mod.palette;

        assert.deepEqual(Array.from(toRgbTuple('#abc')), [170, 187, 204]);
        assert.deepEqual(Array.from(toRgbTuple('#1a2b3c')), [26, 43, 60]);
        assert.deepEqual(Array.from(toRgbTuple('rgb(10, 20, 30)')), [10, 20, 30]);
        assert.deepEqual(Array.from(toRgbTuple('rgba(12, 34, 56, 0.8)')), [12, 34, 56]);
        assert.deepEqual(Array.from(toRgbTuple('rgb(255 128 0 / 0.5)')), [255, 128, 0]);
        assert.deepEqual(Array.from(toRgbTuple('rgb(100% 50% 0%)')), [255, 128, 0]);
        assert.deepEqual(Array.from(toRgbTuple('not-a-color')), [0, 0, 0]);

        const darkSamples = Array.from({ length: 40 }, () => [12, 18, 36]).concat(
            Array.from({ length: 15 }, () => [250, 190, 40])
        );
        const darkPal = buildPaletteFromSamples(darkSamples);
        assert.equal(darkPal.isLight, false);
        assert.ok(contrastRatio(darkPal.primary, darkPal.modalBg) >= 4.5);
        assert.ok(contrastRatio(darkPal.uiTextColor, darkPal.modalBg) >= 4.5);

        const lightSamples = Array.from({ length: 40 }, () => [242, 246, 252]).concat(
            Array.from({ length: 15 }, () => [37, 99, 235])
        );
        const lightPal = buildPaletteFromSamples(lightSamples);
        assert.equal(lightPal.isLight, true);
        assert.ok(contrastRatio(lightPal.primary, lightPal.modalBg) >= 4.5);
        assert.ok(contrastRatio(lightPal.uiTextColor, lightPal.modalBg) >= 4.5);
    });
});

describe('Engine char_builder.js', () => {
    it('sanitizes XSS/malicious fields and clamps unknown parts to safe whitelist', () => {
        const { AGY, loadModule } = createSandbox();
        loadModule('engine/char_builder.js');
        const { sanitizeChar, renderSvg } = AGY.mod.charBuilder;

        const clean = sanitizeChar({
            name: '<script>alert(1)</script>',
            body: 'dragon" onload="x',
            ears: 'evil',
            eyes: 'laser',
            mouth: 'fang',
            accessory: 'bomb',
            bodyColor: 'javascript:alert(1)',
            accentColor: '"><svg/onload=alert(1)>',
            cheekColor: 'red;position:fixed',
            customQuips: 'hi <img src=x onerror=alert(1)>',
        });

        assert.equal(clean.body, 'cat');
        assert.equal(clean.ears, 'pointy');
        assert.equal(clean.bodyColor, '#fff8ef');
        assert.equal(clean.accentColor, 'theme');
        assert.ok(!clean.name.includes('<') && !clean.name.includes('>'));
        assert.ok(!clean.customQuips.includes('<') && !clean.customQuips.includes('>'));

        const svg = renderSvg(clean);
        assert.ok(svg.startsWith('<svg '));
        assert.ok(!svg.includes('<script'));
        assert.ok(!svg.includes('onerror='));
    });
});

describe('Engine core.js & fx_ambient.js contracts', () => {
    it('boot() does not echo agySaveThemeConfig and registers __AGY_DISPOSE_RUNTIME__', () => {
        const { windowObj, savedPayloads, loadModule } = createSandbox({
            mediaApi: { baseUrl: 'http://127.0.0.1:50000', token: 'tok123' },
        });
        loadModule('engine/fx_ambient.js');
        loadModule('engine/core.js');

        assert.equal(savedPayloads.length, 0, 'boot() must not call agySaveThemeConfig');
        assert.equal(typeof windowObj.__AGY_DISPOSE_RUNTIME__, 'function');

        windowObj.__ANTIGRAVITY_APPLY_CUSTOM_THEME__({ dimming: 50 }, { persist: false });
        assert.equal(savedPayloads.length, 0, 'applyTheme(..., { persist: false }) must never echo');
    });

    it('sets --agy-wp-image on .agy-shell and never embeds base64 wallpaper in <style>', () => {
        const { document, shell, windowObj, loadModule } = createSandbox({
            mediaApi: { baseUrl: 'http://127.0.0.1:50000', token: 'tok123' },
        });
        loadModule('engine/fx_ambient.js');
        loadModule('engine/core.js');

        const fakeBase64Wp = 'data:image/webp;base64,' + 'A'.repeat(2048);
        windowObj.__ANTIGRAVITY_APPLY_CUSTOM_THEME__({ customWp: fakeBase64Wp, wpEnabled: true }, { persist: false });

        const styleEl = document.getElementById('antigravity-custom-theme-active');
        assert.ok(styleEl);
        assert.ok(shell.style.getPropertyValue('--agy-wp-image').includes(fakeBase64Wp));
        assert.ok(!styleEl.textContent.includes('data:image/webp;base64,'), '<style> must not inline custom wallpaper base64');
        assert.ok(styleEl.textContent.includes('var(--agy-wp-image'));
    });

    it('wpEnabled: false preserves Split-Browser hole cutout and avoids hardcoded #111113', () => {
        const { document, windowObj, loadModule } = createSandbox();
        loadModule('engine/fx_ambient.js');
        loadModule('engine/core.js');

        windowObj.__ANTIGRAVITY_APPLY_CUSTOM_THEME__({ themeName: 'Porcelain Daylight', wpEnabled: false }, { persist: false });
        const styleEl = document.getElementById('antigravity-custom-theme-active');
        assert.ok(styleEl);
        assert.ok(!styleEl.textContent.includes('#111113'), 'wpEnabled: false must not emit hardcoded #111113');
        assert.ok(styleEl.textContent.includes('data-has-browser-hole="true"'), 'wpEnabled: false must preserve browser hole rule');
        assert.ok(styleEl.textContent.includes('rgb(244, 248, 253)'), 'Light mode wpEnabled: false must use theme overlayRgb');
    });

    it('fx_ambient.sync does not mount video when wpEnabled is false', () => {
        const { AGY, document, shell, loadModule } = createSandbox({
            mediaApi: { baseUrl: 'http://127.0.0.1:50000', token: 'tok123' },
        });
        loadModule('engine/fx_ambient.js');

        AGY.mod.fx.sync({ wpEnabled: false, customVideo: 'clip.mp4', ambientFx: 'off' }, {}, shell);
        assert.equal(document.getElementById('agy-bg-video'), null);

        AGY.mod.fx.sync({ wpEnabled: true, customVideo: 'clip.mp4', ambientFx: 'off' }, {}, shell);
        assert.ok(document.getElementById('agy-bg-video'), 'video should mount when wpEnabled is true');

        AGY.mod.fx.sync({ wpEnabled: false, customVideo: 'clip.mp4', ambientFx: 'off' }, {}, shell);
        assert.equal(document.getElementById('agy-bg-video'), null, 'video should unmount when wpEnabled turns false');
    });

    it('ignores dark customPalette when active theme is Light Mode (Auto Day/Night polarity guard)', () => {
        const { AGY, loadModule } = createSandbox({
            initialConfig: {
                themeName: 'Porcelain Daylight',
                customPalette: { isLight: false, primary: '#ff0000', textColor: '#ffffff' },
            },
        });
        loadModule('engine/fx_ambient.js');
        loadModule('engine/core.js');

        const eff = AGY.getEffectiveTheme();
        assert.equal(eff.isLight, true);
        assert.equal(eff.primary, '#2563eb');
    });
});

describe('PM-005 Public Docs Hygiene', () => {
    it('public docs contain zero internal LEAD references or personal machine paths', () => {
        const publicDocs = [
            'README.md',
            'SKILL.md',
            path.join('docs', 'FEATURES.md'),
            path.join('references', 'theme-schema.md'),
        ];
        const forbidden = ['LEAD_PLAYBOOK', 'LEAD_STATUS', 'C:\\Users\\', 'F:\\Desktop\\'];
        for (const rel of publicDocs) {
            const full = path.join(REPO_ROOT, rel);
            assert.ok(fs.existsSync(full), `Expected public doc to exist: ${rel}`);
            const text = fs.readFileSync(full, 'utf8');
            for (const token of forbidden) {
                assert.ok(!text.includes(token), `Public doc '${rel}' must not contain '${token}'`);
            }
        }
    });
});
