'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const {
    isCandidateTargetUrl,
    filterCandidateTargets,
    WORKBENCH_VERIFY_EXPR,
} = require('../scripts/cdp_targets');

const {
    startMediaServer,
    saveConfig,
    readConfig,
    sanitizeConfigPatch,
    canonicalJson,
    resolveLockEndpoint,
    acquireInstanceLock,
    parseStudioLoadRequest,
    buildStudioInvokeExpr,
    flushPayloadReloadQueue,
    SVG_STRICT_CSP,
    ALLOWED_CONFIG_KEYS,
    MAX_CONFIG_BYTES,
    MAX_NATIVE_THEME_BODY_BYTES,
} = require('../daemon/theme_daemon');

function rawHttpRequest({ port, method = 'GET', rawPath = '/', headers = {}, body = null }) {
    return new Promise((resolve, reject) => {
        const req = http.request(
            {
                hostname: '127.0.0.1',
                port,
                method,
                path: rawPath,
                headers,
                timeout: 5000,
            },
            (res) => {
                const chunks = [];
                res.on('data', (c) => chunks.push(c));
                res.on('end', () => {
                    resolve({
                        statusCode: res.statusCode,
                        headers: res.headers,
                        body: Buffer.concat(chunks),
                    });
                });
            }
        );
        req.on('timeout', () => req.destroy(new Error('HTTP timeout')));
        req.on('error', reject);
        if (body !== null) req.write(body);
        req.end();
    });
}

describe('CDP target filter (scripts/cdp_targets.js)', () => {
    it('accepts valid loopback and workbench/launchpad file URLs', () => {
        assert.equal(isCandidateTargetUrl('http://127.0.0.1:49688/c/abc?project=123'), true);
        assert.equal(isCandidateTargetUrl('http://[::1]:49688/'), true);
        assert.equal(isCandidateTargetUrl('vscode-file://vscode-app/c:/app/workbench.html'), true);
        assert.equal(isCandidateTargetUrl('file:///Applications/Antigravity/launchpad/index.html'), true);
    });

    it('rejects external origins, localhost, devtools, extensions, data, and daemon media port', () => {
        assert.equal(isCandidateTargetUrl('https://evil.com/workbench'), false);
        assert.equal(isCandidateTargetUrl('https://evil.com/?ref=127.0.0.1'), false);
        assert.equal(isCandidateTargetUrl('http://localhost:3000/'), false);
        assert.equal(isCandidateTargetUrl('devtools://devtools/bundled/inspector.html'), false);
        assert.equal(isCandidateTargetUrl('chrome-extension://abcdef/popup.html'), false);
        assert.equal(isCandidateTargetUrl('data:text/html,<h1>hi</h1>'), false);
        assert.equal(isCandidateTargetUrl('about:blank'), false);
        assert.equal(isCandidateTargetUrl('not a url'), false);
        assert.equal(isCandidateTargetUrl('http://127.0.0.1:54321/media/a.mp4', { mediaServerPort: 54321 }), false);
    });

    it('filterCandidateTargets filters only page targets with debugger URL and valid target URL', () => {
        const targets = [
            { id: '1', type: 'page', url: 'http://127.0.0.1:49688/', webSocketDebuggerUrl: 'ws://127.0.0.1/1' },
            { id: '2', type: 'worker', url: 'http://127.0.0.1:49688/', webSocketDebuggerUrl: 'ws://127.0.0.1/2' },
            { id: '3', type: 'page', url: 'https://evil.com/workbench', webSocketDebuggerUrl: 'ws://127.0.0.1/3' },
            { id: '4', type: 'page', url: 'http://127.0.0.1:55555/', webSocketDebuggerUrl: 'ws://127.0.0.1/4' },
        ];
        const filtered = filterCandidateTargets(targets, { mediaServerPort: 55555 });
        assert.equal(filtered.length, 1);
        assert.equal(filtered[0].id, '1');
        assert.equal(typeof WORKBENCH_VERIFY_EXPR, 'string');
        assert.ok(WORKBENCH_VERIFY_EXPR.includes('electronNative'));
    });
});

describe('Loopback Media Server security, CORS, Range, and /theme-assets', () => {
    let tmpRoot;
    let mediaDir;
    let assetsDir;
    let themeAssetsDir;
    let outsideFile;
    let srv;
    let port;
    let token;
    const allowedOrigin = 'http://127.0.0.1:49688';

    before(async () => {
        tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-daemon-test-'));
        mediaDir = path.join(tmpRoot, 'user_media');
        assetsDir = path.join(tmpRoot, 'assets');
        themeAssetsDir = path.join(tmpRoot, 'themes_assets');
        fs.mkdirSync(mediaDir, { recursive: true });
        fs.mkdirSync(path.join(assetsDir, 'companions', 'demo'), { recursive: true });
        fs.mkdirSync(themeAssetsDir, { recursive: true });

        fs.writeFileSync(path.join(assetsDir, 'companions', 'demo', 'idle.webp'), Buffer.from('RIFFdemoWEBP'));
        fs.writeFileSync(path.join(themeAssetsDir, 'sample_bg.webp'), Buffer.from('RIFFbgWEBP1234'));
        fs.writeFileSync(path.join(themeAssetsDir, 'ornament.svg'), '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
        outsideFile = path.join(tmpRoot, 'secret_outside.webp');
        fs.writeFileSync(outsideFile, Buffer.from('TOP_SECRET_DATA'));

        const started = await startMediaServer(mediaDir, {
            assetsDir,
            themeAssetsDir,
            maxUploadBytes: 128,
            allowedOrigins: new Set([allowedOrigin]),
        });
        srv = started.server;
        port = started.port;
        token = started.token;
    });

    after(() => {
        if (srv) srv.close();
        if (tmpRoot && fs.existsSync(tmpRoot)) {
            fs.rmSync(tmpRoot, { recursive: true, force: true });
        }
    });

    it('enforces authentication (401 missing token, 403 invalid token)', async () => {
        const noTok = await rawHttpRequest({ port, rawPath: '/theme-assets/sample_bg.webp' });
        assert.equal(noTok.statusCode, 401);

        const badTok = await rawHttpRequest({ port, rawPath: '/theme-assets/sample_bg.webp?t=wrong' });
        assert.equal(badTok.statusCode, 403);
    });

    it('sets Vary: Origin unconditionally and enforces strict allowedOrigins CORS', async () => {
        const noOrigin = await rawHttpRequest({
            port,
            rawPath: `/theme-assets/sample_bg.webp?t=${token}`,
        });
        assert.equal(noOrigin.statusCode, 200);
        assert.equal(noOrigin.headers.vary, 'Origin');

        const evilOrigin = await rawHttpRequest({
            port,
            rawPath: `/theme-assets/sample_bg.webp?t=${token}`,
            headers: { Origin: 'https://evil.com' },
        });
        assert.equal(evilOrigin.statusCode, 403);
        assert.equal(evilOrigin.headers.vary, 'Origin');

        const otherLoopback = await rawHttpRequest({
            port,
            rawPath: `/theme-assets/sample_bg.webp?t=${token}`,
            headers: { Origin: 'http://127.0.0.1:3000' },
        });
        assert.equal(otherLoopback.statusCode, 403);

        const okOrigin = await rawHttpRequest({
            port,
            rawPath: `/theme-assets/sample_bg.webp?t=${token}`,
            headers: { Origin: allowedOrigin },
        });
        assert.equal(okOrigin.statusCode, 200);
        assert.equal(okOrigin.headers['access-control-allow-origin'], allowedOrigin);
        assert.equal(okOrigin.headers.vary, 'Origin');
    });

    it('serves /theme-assets/* read-only with safe headers and rejects non-GET/HEAD', async () => {
        const webpRes = await rawHttpRequest({
            port,
            rawPath: `/theme-assets/sample_bg.webp?t=${token}`,
        });
        assert.equal(webpRes.statusCode, 200);
        assert.equal(webpRes.headers['content-type'], 'image/webp');
        assert.equal(webpRes.headers['cache-control'], 'private, max-age=86400');
        assert.equal(webpRes.headers['x-content-type-options'], 'nosniff');
        assert.equal(webpRes.headers.vary, 'Origin');

        const svgRes = await rawHttpRequest({
            port,
            rawPath: `/theme-assets/ornament.svg?t=${token}`,
        });
        assert.equal(svgRes.statusCode, 200);
        assert.equal(svgRes.headers['content-type'], 'image/svg+xml');
        assert.equal(svgRes.headers['content-security-policy'], SVG_STRICT_CSP);
        assert.ok(String(svgRes.headers['content-security-policy']).includes("default-src 'none'"));

        const postTheme = await rawHttpRequest({
            port,
            method: 'POST',
            rawPath: `/theme-assets/sample_bg.webp?t=${token}`,
            body: 'x',
        });
        assert.equal(postTheme.statusCode, 405);

        const delAsset = await rawHttpRequest({
            port,
            method: 'DELETE',
            rawPath: `/assets/companions/demo/idle.webp?t=${token}`,
        });
        assert.equal(delAsset.statusCode, 405);

        const badName = await rawHttpRequest({
            port,
            rawPath: `/theme-assets/bad%20name!.exe?t=${token}`,
        });
        assert.equal(badName.statusCode, 400);
    });

    it('rejects raw path traversal vectors on /media/* and /theme-assets/*', async () => {
        const vectors = [
            `/media/../secret_outside.webp?t=${token}`,
            `/media/%2e%2e/secret_outside.webp?t=${token}`,
            `/media/%2fsecret.png?t=${token}`,
            `/media/a%5cb.png?t=${token}`,
            `/media/a%00.png?t=${token}`,
            `/theme-assets/%2e%2e/secret_outside.webp?t=${token}`,
        ];
        for (const rawPath of vectors) {
            const res = await rawHttpRequest({ port, rawPath });
            assert.ok(res.statusCode === 400 || res.statusCode === 403, `Expected 400/403 for ${rawPath}, got ${res.statusCode}`);
        }
    });

    it('blocks symlink escape in /media/* and /theme-assets/*', async (t) => {
        const mediaLink = path.join(mediaDir, 'escape_link.webp');
        const themeLink = path.join(themeAssetsDir, 'escape_theme.webp');
        try {
            fs.symlinkSync(outsideFile, mediaLink);
            fs.symlinkSync(outsideFile, themeLink);
        } catch (err) {
            if (err && (err.code === 'EPERM' || err.code === 'ENOTSUP')) {
                t.skip(`Symlink privilege unavailable on this host (${err.code})`);
                return;
            }
            throw err;
        }

        const mediaRes = await rawHttpRequest({ port, rawPath: `/media/escape_link.webp?t=${token}` });
        assert.equal(mediaRes.statusCode, 403);

        const themeRes = await rawHttpRequest({ port, rawPath: `/theme-assets/escape_theme.webp?t=${token}` });
        assert.equal(themeRes.statusCode, 403);

        const uploadOverLink = await rawHttpRequest({
            port,
            method: 'POST',
            rawPath: `/upload?t=${token}&name=escape_link.webp`,
            body: Buffer.from('overwrite'),
        });
        assert.equal(uploadOverLink.statusCode, 403);
    });

    it('supports POST /upload, HTTP 206 Range, 416 invalid Range, 413 cap, 415 ext, DELETE', async () => {
        const payload = Buffer.from('0123456789ABCDEF');
        const up = await rawHttpRequest({
            port,
            method: 'POST',
            rawPath: `/upload?t=${token}&name=clip_test.mp4`,
            headers: { 'Content-Length': String(payload.length) },
            body: payload,
        });
        assert.equal(up.statusCode, 200);
        const upJson = JSON.parse(up.body.toString('utf8'));
        assert.equal(upJson.ok, true);
        assert.equal(upJson.filename, 'clip_test.mp4');

        const partial = await rawHttpRequest({
            port,
            rawPath: `/media/clip_test.mp4?t=${token}`,
            headers: { Range: 'bytes=0-3' },
        });
        assert.equal(partial.statusCode, 206);
        assert.equal(partial.body.toString('utf8'), '0123');
        assert.equal(partial.headers['content-range'], 'bytes 0-3/16');

        const badRange = await rawHttpRequest({
            port,
            rawPath: `/media/clip_test.mp4?t=${token}`,
            headers: { Range: 'bytes=9999-10000' },
        });
        assert.equal(badRange.statusCode, 416);

        const tooBig = await rawHttpRequest({
            port,
            method: 'POST',
            rawPath: `/upload?t=${token}&name=big.mp4`,
            body: Buffer.alloc(256, 0x41),
        });
        assert.equal(tooBig.statusCode, 413);
        assert.equal(tooBig.headers.connection, 'close');

        const badExt = await rawHttpRequest({
            port,
            method: 'POST',
            rawPath: `/upload?t=${token}&name=evil.svg`,
            body: Buffer.from('<svg></svg>'),
        });
        assert.equal(badExt.statusCode, 415);

        const del = await rawHttpRequest({
            port,
            method: 'DELETE',
            rawPath: `/media/clip_test.mp4?t=${token}`,
        });
        assert.equal(del.statusCode, 200);
    });
});

describe('Config persistence hardening', () => {
    it('sanitizes config patches against ALLOWED_CONFIG_KEYS and blocks prototype pollution', () => {
        const raw = JSON.parse('{"themeName":"WLOP Cosmic","dimming":55,"colorMode":"follow_host","accentMode":"follow_model","horizonGlow":true,"unknownKey":"drop","__proto__":{"polluted":true},"constructor":"bad"}');
        const cleaned = sanitizeConfigPatch(raw);
        assert.equal(cleaned.themeName, 'WLOP Cosmic');
        assert.equal(cleaned.dimming, 55);
        assert.equal(cleaned.colorMode, 'follow_host');
        assert.equal(cleaned.accentMode, 'follow_model');
        assert.equal(cleaned.horizonGlow, true);
        assert.equal('unknownKey' in cleaned, false);
        assert.equal(Object.prototype.hasOwnProperty.call(cleaned, '__proto__'), false);
        assert.equal(Object.prototype.hasOwnProperty.call(cleaned, 'constructor'), false);
        assert.equal(({}).polluted, undefined);
        assert.equal(ALLOWED_CONFIG_KEYS.size, 34);
        assert.equal(MAX_CONFIG_BYTES, 4 * 1024 * 1024);
    });

    it('writes config atomically without leaving .tmp files and canonicalizes key order', () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-cfg-test-'));
        try {
            const cfgPath = path.join(tmpDir, 'theme_config.json');
            const saved = saveConfig({ themeName: 'Tokyo Neon', dimming: 60, bogus: 123 }, cfgPath);
            assert.equal(saved.themeName, 'Tokyo Neon');
            assert.equal(saved.dimming, 60);
            assert.equal('bogus' in saved, false);

            const onDisk = readConfig(cfgPath);
            assert.equal(onDisk.themeName, 'Tokyo Neon');

            const leftoverTmp = fs.readdirSync(tmpDir).filter((f) => f.endsWith('.tmp'));
            assert.equal(leftoverTmp.length, 0);

            const a = canonicalJson({ b: 1, a: { d: 2, c: 3 } });
            const b = canonicalJson({ a: { c: 3, d: 2 }, b: 1 });
            assert.equal(a, b);
            const protoInput = JSON.parse('{"__proto__":{"polluted":true},"a":1}');
            assert.doesNotThrow(() => canonicalJson(protoInput));
            assert.equal(({}).polluted, undefined);
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });
});

describe('Single-instance OS kernel IPC lock (PID recycling defense)', () => {
    it('acquires lock despite recycled live PID in daemon.pid, blocks true second instance, and re-acquires after release', async () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-lock-test-'));
        const pidFile = path.join(tmpDir, 'daemon.pid');
        let lock1 = null;
        let lock3 = null;
        try {
            const epA = resolveLockEndpoint(path.join(tmpDir, 'repo-a'));
            const epB = resolveLockEndpoint(path.join(tmpDir, 'repo-b'));
            assert.notEqual(epA, epB);
            if (process.platform === 'win32') {
                assert.ok(epA.startsWith('\\\\.\\pipe\\agy-theme-daemon-'));
            } else {
                assert.ok(epA.endsWith('.sock'));
            }

            // Simulate Windows/OS reboot PID recycling: daemon.pid holds a currently LIVE
            // unrelated process PID (our parent/current process) while no daemon owns the IPC lock.
            const liveUnrelatedPid = process.ppid && process.ppid > 0 ? process.ppid : process.pid;
            fs.writeFileSync(pidFile, String(liveUnrelatedPid), 'utf8');

            lock1 = await acquireInstanceLock({
                rootDir: tmpDir,
                pidFile,
                ownerPid: 42424,
            });
            assert.equal(lock1.acquired, true);
            assert.equal(fs.readFileSync(pidFile, 'utf8').trim(), '42424');

            // A genuine second daemon instance targeting the same repo MUST be rejected
            // with the verified ownerPid from the kernel IPC lock.
            const lock2 = await acquireInstanceLock({
                rootDir: tmpDir,
                pidFile,
                ownerPid: 55555,
            });
            assert.equal(lock2.acquired, false);
            assert.equal(lock2.ownerPid, 42424);
            assert.equal(fs.readFileSync(pidFile, 'utf8').trim(), '42424');

            // Releasing lock1 removes daemon.pid and frees the kernel endpoint for re-acquisition.
            await lock1.release();
            lock1 = null;
            assert.equal(fs.existsSync(pidFile), false);

            lock3 = await acquireInstanceLock({
                rootDir: tmpDir,
                pidFile,
                ownerPid: 55555,
            });
            assert.equal(lock3.acquired, true);
            assert.equal(fs.readFileSync(pidFile, 'utf8').trim(), '55555');
            await lock3.release();
            lock3 = null;
            assert.equal(fs.existsSync(pidFile), false);
        } finally {
            if (lock1) await lock1.release();
            if (lock3) await lock3.release();
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });
});

describe('Native /theme Plugin HTTP CRUD & agyLoadStudio allowlist (v3.0)', () => {
    let tmpRoot;
    let nativePluginDir;
    let srv;
    let port;
    let token;
    const allowedOrigin = 'http://127.0.0.1:49688';

    before(async () => {
        tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-native-http-'));
        const mediaDir = path.join(tmpRoot, 'media');
        nativePluginDir = path.join(tmpRoot, 'antigravity-custom-theme-studio');
        fs.mkdirSync(mediaDir, { recursive: true });

        const started = await startMediaServer(mediaDir, {
            nativePluginDir,
            allowedOrigins: new Set([allowedOrigin]),
        });
        srv = started.server;
        port = started.port;
        token = started.token;
    });

    after(() => {
        if (srv) srv.close();
        if (tmpRoot && fs.existsSync(tmpRoot)) {
            fs.rmSync(tmpRoot, { recursive: true, force: true });
        }
    });

    it('enforces auth, CORS (including PUT), traversal guards, and full Native /theme CRUD + orphan GC', async () => {
        // OPTIONS preflight advertises PUT
        const preflight = await rawHttpRequest({
            port,
            method: 'OPTIONS',
            rawPath: '/native-themes/demo-theme',
            headers: { Origin: allowedOrigin },
        });
        assert.equal(preflight.statusCode, 204);
        assert.ok(String(preflight.headers['access-control-allow-methods']).includes('PUT'));

        // Auth & Origin checks
        const unauth = await rawHttpRequest({ port, rawPath: '/native-themes' });
        assert.equal(unauth.statusCode, 401);
        const badOrigin = await rawHttpRequest({
            port,
            rawPath: `/native-themes?t=${token}`,
            headers: { Origin: 'https://evil.example' },
        });
        assert.equal(badOrigin.statusCode, 403);
        const trav = await rawHttpRequest({
            port,
            rawPath: `/native-themes/%2e%2e%2fsecret?t=${token}`,
        });
        assert.equal(trav.statusCode, 400);

        // Initial GET /native-themes -> 0 themes
        const list0 = await rawHttpRequest({ port, rawPath: `/native-themes?t=${token}` });
        assert.equal(list0.statusCode, 200);
        const list0Json = JSON.parse(list0.body.toString('utf8'));
        assert.equal(list0Json.count, 0);
        assert.equal(list0Json.maxThemes, 32);

        // POST /native-themes/assets?name=bg.svg (valid SVG, XSS SVG rejected, GIF rejected)
        const goodSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16"/></svg>';
        const upSvg = await rawHttpRequest({
            port,
            method: 'POST',
            rawPath: `/native-themes/assets?t=${token}&name=bg.svg`,
            body: goodSvg,
        });
        assert.equal(upSvg.statusCode, 200);
        const upSvgJson = JSON.parse(upSvg.body.toString('utf8'));
        assert.equal(upSvgJson.src, 'assets/bg.svg');

        const badSvg = await rawHttpRequest({
            port,
            method: 'POST',
            rawPath: `/native-themes/assets?t=${token}&name=xss.svg`,
            body: '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
        });
        assert.equal(badSvg.statusCode, 400);

        const badGif = await rawHttpRequest({
            port,
            method: 'POST',
            rawPath: `/native-themes/assets?t=${token}&name=anim.gif`,
            body: 'GIF89a',
        });
        assert.equal(badGif.statusCode, 415);

        // GET & HEAD /native-themes/assets/bg.svg include strict SVG CSP (sandbox + default-src 'none')
        const getAsset = await rawHttpRequest({
            port,
            rawPath: `/native-themes/assets/bg.svg?t=${token}`,
        });
        assert.equal(getAsset.statusCode, 200);
        assert.equal(getAsset.headers['content-security-policy'], SVG_STRICT_CSP);
        assert.ok(String(getAsset.headers['content-security-policy']).includes("default-src 'none'"));
        assert.equal(getAsset.headers['content-type'], 'image/svg+xml');

        const headAsset = await rawHttpRequest({
            port,
            method: 'HEAD',
            rawPath: `/native-themes/assets/bg.svg?t=${token}`,
        });
        assert.equal(headAsset.statusCode, 200);
        assert.equal(headAsset.body.length, 0);

        // PUT /native-themes/demo-dark
        const putRes = await rawHttpRequest({
            port,
            method: 'PUT',
            rawPath: `/native-themes/demo-dark?t=${token}`,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                label: 'Dracula', // reserved label -> disambiguated with warning
                mode: 'dark',
                seeds: { background: '#0b1020', primary: '#38bdf8' },
                wallpapers: { home: { src: 'assets/bg.svg', opacity: 0.85 } },
            }),
        });
        assert.equal(putRes.statusCode, 200);
        const putJson = JSON.parse(putRes.body.toString('utf8'));
        assert.equal(putJson.ok, true);
        assert.equal(putJson.theme.label, 'Dracula (Studio)');
        assert.equal(Object.keys(putJson.theme.syntax).length, 18);
        assert.equal(putJson.audit.ok, true);

        // Reject Windows reserved device name & oversized > 256 KiB JSON
        const badId = await rawHttpRequest({
            port,
            method: 'PUT',
            rawPath: `/native-themes/con?t=${token}`,
            body: '{}',
        });
        assert.equal(badId.statusCode, 400);

        const hugeBody = Buffer.alloc(MAX_NATIVE_THEME_BODY_BYTES + 128, 0x20);
        const tooBig = await rawHttpRequest({
            port,
            method: 'PUT',
            rawPath: `/native-themes/demo-dark?t=${token}`,
            body: hugeBody,
        });
        assert.equal(tooBig.statusCode, 413);
        assert.equal(tooBig.headers.connection, 'close');

        // GET /native-themes/demo-dark
        const getRes = await rawHttpRequest({ port, rawPath: `/native-themes/demo-dark?t=${token}` });
        assert.equal(getRes.statusCode, 200);
        const getJson = JSON.parse(getRes.body.toString('utf8'));
        assert.equal(getJson.theme.id, 'demo-dark');
        assert.equal(getJson.audit.ok, true);

        // DELETE /native-themes/demo-dark prunes orphaned bg.svg
        const delRes = await rawHttpRequest({
            port,
            method: 'DELETE',
            rawPath: `/native-themes/demo-dark?t=${token}`,
        });
        assert.equal(delRes.statusCode, 200);
        const delJson = JSON.parse(delRes.body.toString('utf8'));
        assert.deepEqual(delJson.prunedAssets, ['bg.svg']);

        const missingAsset = await rawHttpRequest({
            port,
            rawPath: `/native-themes/assets/bg.svg?t=${token}`,
        });
        assert.equal(missingAsset.statusCode, 404);

        // [P1-02] DELETE /native-themes/:id?keep=<draft> protects active draft asset while pruning old theme's orphan
        const keepSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"></svg>';
        await rawHttpRequest({ port, method: 'POST', rawPath: `/native-themes/assets?t=${token}&name=draft_keep.svg`, body: keepSvg });
        await rawHttpRequest({ port, method: 'POST', rawPath: `/native-themes/assets?t=${token}&name=old_drop.svg`, body: keepSvg });
        const putOld = await rawHttpRequest({
            port,
            method: 'PUT',
            rawPath: `/native-themes/old-drop?t=${token}`,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                label: 'Old Drop',
                mode: 'dark',
                seeds: { background: '#0b1020', primary: '#38bdf8' },
                wallpapers: { home: { src: 'assets/old_drop.svg', opacity: 1 } },
            }),
        });
        assert.equal(putOld.statusCode, 200);
        const delWithKeep = await rawHttpRequest({
            port,
            method: 'DELETE',
            rawPath: `/native-themes/old-drop?t=${token}&keep=draft_keep.svg`,
        });
        assert.equal(delWithKeep.statusCode, 200);
        const delKeepJson = JSON.parse(delWithKeep.body.toString('utf8'));
        assert.deepEqual(delKeepJson.prunedAssets, ['old_drop.svg']);
        const checkKept = await rawHttpRequest({ port, rawPath: `/native-themes/assets/draft_keep.svg?t=${token}` });
        assert.equal(checkKept.statusCode, 200);
    });

    it('[P1-03] flushPayloadReloadQueue sequentially reinjects boot then restores loaded/open Studio & activeTab', async () => {
        const events = [];
        const loadedOpenSession = {
            id: 'page-open',
            verified: true,
            async getStudioState() {
                events.push('open:getStudioState');
                return { wasLoaded: true, wasOpen: true, activeTab: 'native' };
            },
            async reinject() {
                events.push('open:reinject');
            },
            async injectStudio(opts) {
                events.push(`open:injectStudio:${opts.openAction}:${opts.tab}:${opts.onlyIfLoaded}`);
            },
        };
        const unloadedSession = {
            id: 'page-unloaded',
            verified: true,
            async getStudioState() {
                events.push('unloaded:getStudioState');
                return { wasLoaded: false, wasOpen: false, activeTab: null };
            },
            async reinject() {
                events.push('unloaded:reinject');
            },
            async injectStudio() {
                events.push('unloaded:injectStudio');
            },
        };

        await flushPayloadReloadQueue([loadedOpenSession, unloadedSession], { boot: true, studio: true, onLog: () => {} });
        assert.deepEqual(events, [
            'open:getStudioState',
            'open:reinject',
            'open:injectStudio:open:native:false',
            'unloaded:getStudioState',
            'unloaded:reinject',
        ]);
    });

    it('strictly allowlists agyLoadStudio action and tab values', () => {
        assert.deepEqual(parseStudioLoadRequest('{"action":"toggle","tab":"native"}'), { action: 'toggle', tab: 'native' });
        assert.deepEqual(parseStudioLoadRequest('{"action":"eval(1)","tab":"evil\\");alert(1)//"}'), { action: 'open', tab: null });
        assert.deepEqual(parseStudioLoadRequest('not json'), { action: 'open', tab: null });

        const safeExpr = buildStudioInvokeExpr('toggle', 'native');
        assert.ok(safeExpr.includes('r.mod.studio.toggle("native")'));

        const hostileExpr = buildStudioInvokeExpr('alert(1)', 'x");alert(1);//');
        assert.ok(hostileExpr.includes('r.mod.studio.open()'));
        assert.ok(!hostileExpr.includes('alert(1)'));
    });
});
