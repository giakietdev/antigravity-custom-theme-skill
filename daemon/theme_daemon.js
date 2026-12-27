#!/usr/bin/env node
'use strict';

/**
 * Antigravity Custom Theme Daemon v3.0 (Windows / macOS / Linux)
 * - Connects to Antigravity CDP (DevToolsActivePort), injects dist/theme_payload.js,
 *   lazy-loads dist/studio_payload.js on demand via CDP binding agyLoadStudio,
 *   persists user theme preferences in theme_config.json, and hot-reloads on rebuild.
 * - Serves local user-uploaded media (mp4/webm/webp/gif/png/jpg) from <repo>/user_media/,
 *   de-inlined preset assets from <repo>/themes/assets/, read-only Anime Chibi companion
 *   assets from <repo>/assets/, and locked Native /theme plugin CRUD routes over a
 *   loopback-only (127.0.0.1:0) tokenized HTTP Range server.
 */

const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const { filterCandidateTargets, WORKBENCH_VERIFY_EXPR } = require('../scripts/cdp_targets');
const {
    DEFAULT_PLUGIN_DIR,
    DEFAULT_PLUGIN_DIR_NAME,
    MAX_SVG_BYTES,
    MAX_RASTER_BYTES,
    createPluginStore,
    isValidThemeId,
    validateAssetFilename,
} = require('../scripts/native_theme_compiler');

const ROOT_DIR = path.resolve(__dirname, '..');
const PID_FILE = path.join(ROOT_DIR, 'daemon.pid');
const CONFIG_FILE = process.env.AGY_CONFIG_PATH || path.join(ROOT_DIR, 'theme_config.json');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PAYLOAD_PATH = path.join(DIST_DIR, 'theme_payload.js');
const STUDIO_PAYLOAD_PATH = path.join(DIST_DIR, 'studio_payload.js');
const MEDIA_DIR = path.join(ROOT_DIR, 'user_media');
const ASSETS_DIR = path.join(ROOT_DIR, 'assets');
const THEME_ASSETS_DIR = path.join(ROOT_DIR, 'themes', 'assets');
const LOG_FILE = path.join(ROOT_DIR, 'daemon.log');
const DEFAULT_CONFIG = {};

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB hard cap
const MAX_CONFIG_BYTES = 4 * 1024 * 1024; // 4 MB hard cap on agySaveThemeConfig payload
const MAX_NATIVE_THEME_BODY_BYTES = 256 * 1024; // 256 KiB hard cap on PUT /native-themes/:id JSON
const REJECTED_TARGET_TTL_MS = 30_000;
const ALLOWED_STUDIO_ACTIONS = new Set(['open', 'toggle']);
const ALLOWED_STUDIO_TABS = new Set(['native', 'appearance', 'fx', 'companion']);
const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]{1,120}$/;
const SAFE_ASSET_SUBPATH_RE = /^companions\/[a-z0-9_-]{1,40}\/[a-z0-9_-]{1,40}\.(webp|png|gif)$/;
const SAFE_THEME_ASSET_RE = /^[a-zA-Z0-9._-]{1,120}\.(webp|png|jpg|jpeg|gif|avif|svg)$/;
const LOOPBACK_127_ORIGIN_RE = /^https?:\/\/(127\.0\.0\.1|\[::1\])(:\d+)?$/i;
const SVG_STRICT_CSP = "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'";
const STUDIO_STATE_EXPR = `(() => {
    const dlg = document.getElementById('agy-custom-theme-modal-dialog');
    const activeBtn = dlg ? dlg.querySelector('.agy-tab-btn[aria-selected="true"]') : null;
    const activeTab = activeBtn ? activeBtn.getAttribute('data-tab') : null;
    return {
        wasLoaded: Boolean(window.__AGY_STUDIO_LOADED__),
        wasOpen: Boolean(dlg && dlg.open),
        activeTab: activeTab || null,
    };
})()`;

const ALLOWED_CONFIG_KEYS = new Set([
    'themeName', 'bubbleName', 'inputStyle', 'dimming', 'wpEnabled', 'customWp',
    'userAvatar', 'agentAvatar', 'glassBlur', 'avatarSize', 'avatarRadius',
    'customPalette', 'customVideo', 'ambientFx', 'ambientDensity', 'composerAura',
    'typingSparks', 'companionEnabled', 'companionPreset', 'companionDock',
    'companionSize', 'companionQuips', 'companionCustom', 'companionChar', 'chatFont',
    'chatFontSize', 'bubbleRadius', 'autoColorScheme', 'dayTheme', 'nightTheme', 'language',
    'colorMode', 'accentMode', 'horizonGlow',
]);

const MEDIA_MIME_MAP = {
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
};

const THEME_ASSET_MIME_MAP = {
    ...MEDIA_MIME_MAP,
    '.avif': 'image/avif',
    '.svg': 'image/svg+xml',
};

function normalizePathForCompare(p) {
    return process.platform === 'win32' ? String(p).toLowerCase() : String(p);
}

function verifyRealPathWithinRoot(filePath, rootDir, cb) {
    fs.realpath(rootDir, (rootErr, realRoot) => {
        if (rootErr) {
            cb(rootErr, null, false);
            return;
        }
        fs.realpath(filePath, (fileErr, realFile) => {
            if (fileErr) {
                cb(fileErr, null, false);
                return;
            }
            const normRoot = normalizePathForCompare(realRoot);
            const normRootWithSep = normRoot.endsWith(path.sep) ? normRoot : normRoot + path.sep;
            const normFile = normalizePathForCompare(realFile);
            if (normFile === normRoot || !normFile.startsWith(normRootWithSep)) {
                cb(null, null, true);
                return;
            }
            cb(null, realFile, false);
        });
    });
}

function resolveOriginChecker(allowedOrigins) {
    if (typeof allowedOrigins === 'function') return allowedOrigins;
    if (allowedOrigins instanceof Set) return (origin) => allowedOrigins.has(origin);
    if (Array.isArray(allowedOrigins)) {
        const set = new Set(allowedOrigins);
        return (origin) => set.has(origin);
    }
    return (origin) => LOOPBACK_127_ORIGIN_RE.test(origin);
}

function sanitizeConfigPatch(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = {};
    for (const key of Object.keys(raw)) {
        if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
        if (!ALLOWED_CONFIG_KEYS.has(key)) continue;
        if (Object.prototype.hasOwnProperty.call(raw, key)) {
            out[key] = raw[key];
        }
    }
    return out;
}

function sortJsonValue(value) {
    if (Array.isArray(value)) {
        return value.map(sortJsonValue);
    }
    if (value && typeof value === 'object') {
        const sorted = Object.create(null);
        for (const key of Object.keys(value).sort()) {
            if (value[key] !== undefined) {
                sorted[key] = sortJsonValue(value[key]);
            }
        }
        return sorted;
    }
    return value;
}

function canonicalJson(value) {
    return JSON.stringify(sortJsonValue(value));
}

function isValidMediaFilename(name) {
    if (typeof name !== 'string' || !name) return false;
    if (name.startsWith('.') || name.includes('..') || name.includes('/') || name.includes('\\')) {
        return false;
    }
    return SAFE_FILENAME_RE.test(name);
}

function isAllowedMediaExt(name) {
    const ext = path.extname(String(name || '')).toLowerCase();
    return Boolean(ext && Object.prototype.hasOwnProperty.call(MEDIA_MIME_MAP, ext));
}

function tokenMatches(provided, expected) {
    if (typeof provided !== 'string' || typeof expected !== 'string' || !provided || !expected) {
        return false;
    }
    const a = Buffer.from(provided, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

function applyCorsHeaders(req, res, isOriginAllowed) {
    // Always vary on Origin even when no Origin header is sent, preventing no-CORS cache poisoning
    res.setHeader('Vary', 'Origin');
    const origin = req.headers.origin;
    if (!origin) return true;
    const checker = typeof isOriginAllowed === 'function'
        ? isOriginAllowed
        : (o) => LOOPBACK_127_ORIGIN_RE.test(o);
    if (checker(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, PUT, DELETE, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Agy-Token');
        res.setHeader('Access-Control-Max-Age', '600');
        return true;
    }
    return false;
}

function sendJson(res, statusCode, payload, options = {}) {
    if (res.headersSent) return;
    const body = JSON.stringify(payload);
    const headers = {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(body),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
    };
    if (options && options.closeConnection) {
        headers.Connection = 'close';
    }
    res.writeHead(statusCode, headers);
    res.end(body, () => {
        if (options && options.closeConnection && options.destroyReq) {
            try {
                options.destroyReq.destroy();
            } catch (_) {}
        }
    });
}

function hasRawTraversal(rawUrlPath) {
    if (typeof rawUrlPath !== 'string') return true;
    const lower = rawUrlPath.toLowerCase();
    return (
        lower.includes('..') ||
        lower.includes('%2e') ||
        lower.includes('%2f') ||
        lower.includes('%5c') ||
        lower.includes('\\') ||
        lower.includes('\0') ||
        lower.includes('%00')
    );
}

function parseByteRange(rangeHeader, totalSize) {
    if (typeof rangeHeader !== 'string' || !rangeHeader.startsWith('bytes=')) return null;
    const spec = rangeHeader.slice(6).split(',')[0].trim();
    const match = /^(\d*)-(\d*)$/.exec(spec);
    if (!match) return { invalid: true };
    const [, startStr, endStr] = match;
    if (startStr === '' && endStr === '') return { invalid: true };

    let start;
    let end;
    if (startStr === '') {
        // Suffix byte range: bytes=-N
        const suffix = parseInt(endStr, 10);
        if (!Number.isFinite(suffix) || suffix <= 0) return { invalid: true };
        start = Math.max(0, totalSize - suffix);
        end = totalSize - 1;
    } else {
        start = parseInt(startStr, 10);
        end = endStr === '' ? totalSize - 1 : parseInt(endStr, 10);
    }

    if (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start < 0 ||
        end < start ||
        start >= totalSize
    ) {
        return { invalid: true };
    }
    return { start, end: Math.min(end, totalSize - 1) };
}

function readRequestBody(req, maxBytes, cb) {
    const declaredLen = parseInt(String(req.headers['content-length'] || ''), 10);
    if (Number.isFinite(declaredLen) && declaredLen > maxBytes) {
        req.pause();
        cb({ statusCode: 413, error: 'Payload too large' }, null);
        return;
    }
    const chunks = [];
    let total = 0;
    let finished = false;
    const done = (err, buf) => {
        if (finished) return;
        finished = true;
        cb(err, buf);
    };
    req.on('data', (chunk) => {
        if (finished) return;
        total += chunk.length;
        if (total > maxBytes) {
            req.pause();
            done({ statusCode: 413, error: 'Payload too large' }, null);
            return;
        }
        chunks.push(chunk);
    });
    req.on('aborted', () => done({ statusCode: 400, error: 'Request aborted' }, null));
    req.on('error', () => done({ statusCode: 400, error: 'Request stream error' }, null));
    req.on('end', () => done(null, Buffer.concat(chunks)));
}

function sendStoreError(res, err, fallbackStatus = 500) {
    const status = err && Number.isInteger(err.statusCode) ? err.statusCode : fallbackStatus;
    sendJson(res, status, {
        ok: false,
        error: (err && err.message) || 'Internal error',
        code: (err && err.code) || undefined,
    });
}

function parseStudioLoadRequest(rawPayload) {
    let action = 'open';
    let tab = null;
    if (typeof rawPayload === 'string' && rawPayload.trim() && Buffer.byteLength(rawPayload, 'utf8') <= 4096) {
        try {
            const parsed = JSON.parse(rawPayload);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                if (typeof parsed.action === 'string' && ALLOWED_STUDIO_ACTIONS.has(parsed.action)) {
                    action = parsed.action;
                }
                if (typeof parsed.tab === 'string' && ALLOWED_STUDIO_TABS.has(parsed.tab)) {
                    tab = parsed.tab;
                }
            }
        } catch (_) {}
    }
    return { action, tab };
}

function buildStudioInvokeExpr(action, tab) {
    const safeAction = ALLOWED_STUDIO_ACTIONS.has(action) ? action : 'open';
    const safeTabArg = typeof tab === 'string' && ALLOWED_STUDIO_TABS.has(tab) ? JSON.stringify(tab) : '';
    return `(() => { const r = window.__AGY_RUNTIME__; if (r && r.mod && r.mod.studio && typeof r.mod.studio.${safeAction} === 'function') { r.mod.studio.${safeAction}(${safeTabArg}); } })()`;
}

/**
 * Create the loopback-only tokenized HTTP media & Native /theme CRUD server (not yet listening).
 * Supports GET/HEAD with HTTP 206 Range, POST /upload (<=50 MB), DELETE /media/<name>,
 * read-only GET/HEAD /assets/companions/<pack>/<pose>.(webp|png|gif),
 * and locked Native /theme plugin CRUD under /native-themes/*.
 */
function createMediaServer(mediaDir = MEDIA_DIR, options = {}) {
    const resolvedMediaDir = path.resolve(mediaDir);
    const resolvedAssetsDir = path.resolve(options.assetsDir || ASSETS_DIR);
    const resolvedThemeAssetsDir = path.resolve(options.themeAssetsDir || THEME_ASSETS_DIR);
    // Hard-locked plugin directory (never derived from HTTP request input)
    const nativeStore = createPluginStore(options.nativePluginDir || DEFAULT_PLUGIN_DIR);
    const token = options.token || crypto.randomBytes(24).toString('hex');
    const maxUploadBytes = Number.isFinite(options.maxUploadBytes) ? options.maxUploadBytes : MAX_UPLOAD_BYTES;
    const logger = typeof options.log === 'function' ? options.log : () => {};
    const isOriginAllowed = resolveOriginChecker(options.allowedOrigins);

    const server = http.createServer((req, res) => {
        const rawUrl = String(req.url || '/');
        const qIdx = rawUrl.indexOf('?');
        const rawPath = qIdx === -1 ? rawUrl : rawUrl.slice(0, qIdx);
        const rawQuery = qIdx === -1 ? '' : rawUrl.slice(qIdx + 1);
        const corsAllowed = applyCorsHeaders(req, res, isOriginAllowed);

        if (req.method === 'OPTIONS') {
            res.writeHead(corsAllowed ? 204 : 403);
            res.end();
            return;
        }

        if (!corsAllowed) {
            sendJson(res, 403, { ok: false, error: 'Origin not allowed' });
            return;
        }

        if (hasRawTraversal(rawPath)) {
            sendJson(res, 400, { ok: false, error: 'Invalid path' });
            return;
        }

        const params = new URLSearchParams(rawQuery);
        const providedToken = params.get('t') || String(req.headers['x-agy-token'] || '');
        if (!providedToken) {
            sendJson(res, 401, { ok: false, error: 'Missing authentication token' });
            return;
        }
        if (!tokenMatches(providedToken, token)) {
            sendJson(res, 403, { ok: false, error: 'Invalid authentication token' });
            return;
        }

        // POST /upload?t=<token>&name=<safeName>
        if (req.method === 'POST' && rawPath === '/upload') {
            const rawName = params.get('name') || '';
            if (hasRawTraversal(rawName) || !isValidMediaFilename(rawName)) {
                sendJson(res, 400, { ok: false, error: 'Invalid filename' });
                return;
            }
            if (!isAllowedMediaExt(rawName)) {
                sendJson(res, 415, { ok: false, error: 'Unsupported media extension' });
                return;
            }

            const targetPath = path.resolve(resolvedMediaDir, rawName);
            if (!targetPath.startsWith(resolvedMediaDir + path.sep)) {
                sendJson(res, 403, { ok: false, error: 'Forbidden path' });
                return;
            }

            const declaredLen = parseInt(String(req.headers['content-length'] || ''), 10);
            if (Number.isFinite(declaredLen) && declaredLen > maxUploadBytes) {
                req.pause();
                sendJson(res, 413, { ok: false, error: 'Payload too large' }, { closeConnection: true, destroyReq: req });
                return;
            }

            try {
                fs.mkdirSync(resolvedMediaDir, { recursive: true });
            } catch (err) {
                logger(`Failed creating user_media directory: ${err.message}`);
                sendJson(res, 500, { ok: false, error: 'Storage initialization failed' });
                return;
            }

            try {
                const existingStat = fs.lstatSync(targetPath);
                if (existingStat.isSymbolicLink()) {
                    sendJson(res, 403, { ok: false, error: 'Forbidden symlink target' });
                    req.resume();
                    return;
                }
            } catch (err) {
                if (err && err.code !== 'ENOENT') {
                    sendJson(res, 500, { ok: false, error: 'Failed to inspect target path' });
                    req.resume();
                    return;
                }
            }

            const tmpPath = path.join(
                resolvedMediaDir,
                `.upload_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.tmp`
            );
            const writeStream = fs.createWriteStream(tmpPath);
            let totalBytes = 0;
            let aborted = false;

            const cleanupTmp = () => {
                try {
                    if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
                } catch (_) {}
            };

            const failUpload = (status, error) => {
                if (aborted) return;
                aborted = true;
                writeStream.destroy();
                cleanupTmp();
                const is413 = status === 413;
                sendJson(
                    res,
                    status,
                    { ok: false, error },
                    is413 ? { closeConnection: true, destroyReq: req } : undefined
                );
            };

            req.on('data', (chunk) => {
                if (aborted) return;
                totalBytes += chunk.length;
                if (totalBytes > maxUploadBytes) {
                    failUpload(413, 'Payload too large');
                    req.pause();
                    return;
                }
                if (!writeStream.write(chunk)) {
                    req.pause();
                    writeStream.once('drain', () => {
                        if (!aborted) req.resume();
                    });
                }
            });

            req.on('aborted', () => {
                aborted = true;
                writeStream.destroy();
                cleanupTmp();
            });

            req.on('error', () => {
                failUpload(400, 'Upload stream error');
            });

            req.on('end', () => {
                if (aborted) return;
                writeStream.end();
            });

            writeStream.on('error', (err) => {
                logger(`Media write error: ${err.message}`);
                failUpload(500, 'Failed to write media file');
            });

            writeStream.on('finish', () => {
                if (aborted) {
                    cleanupTmp();
                    return;
                }
                if (totalBytes === 0) {
                    cleanupTmp();
                    sendJson(res, 400, { ok: false, error: 'Empty upload body' });
                    return;
                }
                try {
                    try {
                        const preRenameStat = fs.lstatSync(targetPath);
                        if (preRenameStat.isSymbolicLink()) {
                            cleanupTmp();
                            sendJson(res, 403, { ok: false, error: 'Forbidden symlink target' });
                            return;
                        }
                    } catch (statErr) {
                        if (statErr && statErr.code !== 'ENOENT') throw statErr;
                    }
                    fs.renameSync(tmpPath, targetPath);
                    sendJson(res, 200, {
                        ok: true,
                        filename: rawName,
                        size: totalBytes,
                        url: `/media/${encodeURIComponent(rawName)}`,
                    });
                } catch (err) {
                    cleanupTmp();
                    logger(`Media rename error: ${err.message}`);
                    sendJson(res, 500, { ok: false, error: 'Failed to finalize upload' });
                }
            });
            return;
        }

        // GET / HEAD / DELETE /media/<filename>
        if (rawPath.startsWith('/media/')) {
            const rawSegment = rawPath.slice('/media/'.length);
            if (!rawSegment || rawSegment.includes('/')) {
                sendJson(res, 400, { ok: false, error: 'Invalid media filename' });
                return;
            }
            let filename;
            try {
                filename = decodeURIComponent(rawSegment);
            } catch (_) {
                sendJson(res, 400, { ok: false, error: 'Malformed media filename' });
                return;
            }
            if (!isValidMediaFilename(filename)) {
                sendJson(res, 400, { ok: false, error: 'Invalid media filename' });
                return;
            }
            if (!isAllowedMediaExt(filename)) {
                sendJson(res, 415, { ok: false, error: 'Unsupported media extension' });
                return;
            }

            const filePath = path.resolve(resolvedMediaDir, filename);
            if (!filePath.startsWith(resolvedMediaDir + path.sep)) {
                sendJson(res, 403, { ok: false, error: 'Forbidden path' });
                return;
            }

            if (req.method === 'DELETE') {
                fs.lstat(filePath, (statErr, lstat) => {
                    if (statErr) {
                        if (statErr.code === 'ENOENT') {
                            sendJson(res, 404, { ok: false, error: 'Media not found' });
                        } else {
                            sendJson(res, 500, { ok: false, error: 'Failed to inspect media' });
                        }
                        return;
                    }
                    if (lstat.isSymbolicLink()) {
                        sendJson(res, 403, { ok: false, error: 'Forbidden symlink target' });
                        return;
                    }
                    fs.unlink(filePath, (err) => {
                        if (err) {
                            if (err.code === 'ENOENT') {
                                sendJson(res, 404, { ok: false, error: 'Media not found' });
                            } else {
                                sendJson(res, 500, { ok: false, error: 'Failed to delete media' });
                            }
                            return;
                        }
                        sendJson(res, 200, { ok: true, deleted: filename });
                    });
                });
                return;
            }

            if (req.method === 'GET' || req.method === 'HEAD') {
                verifyRealPathWithinRoot(filePath, resolvedMediaDir, (realErr, realFile, forbidden) => {
                    if (forbidden) {
                        sendJson(res, 403, { ok: false, error: 'Forbidden path' });
                        return;
                    }
                    if (realErr || !realFile) {
                        sendJson(res, 404, { ok: false, error: 'Media not found' });
                        return;
                    }
                    fs.stat(realFile, (err, stat) => {
                        if (err || !stat.isFile()) {
                            sendJson(res, 404, { ok: false, error: 'Media not found' });
                            return;
                        }

                        const ext = path.extname(filename).toLowerCase();
                        const contentType = MEDIA_MIME_MAP[ext] || 'application/octet-stream';
                        const totalSize = stat.size;
                        const rangeHeader = req.headers.range;

                        if (rangeHeader) {
                            const range = parseByteRange(rangeHeader, totalSize);
                            if (range && range.invalid) {
                                res.writeHead(416, {
                                    'Content-Range': `bytes */${totalSize}`,
                                    'Accept-Ranges': 'bytes',
                                    'X-Content-Type-Options': 'nosniff',
                                });
                                res.end();
                                return;
                            }
                            if (range) {
                                const chunkSize = range.end - range.start + 1;
                                res.writeHead(206, {
                                    'Content-Type': contentType,
                                    'Content-Length': chunkSize,
                                    'Content-Range': `bytes ${range.start}-${range.end}/${totalSize}`,
                                    'Accept-Ranges': 'bytes',
                                    'Cache-Control': 'private, max-age=3600',
                                    'X-Content-Type-Options': 'nosniff',
                                });
                                if (req.method === 'HEAD') {
                                    res.end();
                                    return;
                                }
                                const stream = fs.createReadStream(realFile, {
                                    start: range.start,
                                    end: range.end,
                                });
                                stream.on('error', () => {
                                    if (!res.headersSent) res.writeHead(500);
                                    res.end();
                                });
                                stream.pipe(res);
                                return;
                            }
                        }

                        res.writeHead(200, {
                            'Content-Type': contentType,
                            'Content-Length': totalSize,
                            'Accept-Ranges': 'bytes',
                            'Cache-Control': 'private, max-age=3600',
                            'X-Content-Type-Options': 'nosniff',
                        });
                        if (req.method === 'HEAD') {
                            res.end();
                            return;
                        }
                        const stream = fs.createReadStream(realFile);
                        stream.on('error', () => {
                            if (!res.headersSent) res.writeHead(500);
                            res.end();
                        });
                        stream.pipe(res);
                    });
                });
                return;
            }
        }

        // Read-only GET / HEAD /assets/<subpath> (Anime Chibi companion packs)
        if (rawPath.startsWith('/assets/')) {
            if (req.method !== 'GET' && req.method !== 'HEAD') {
                res.setHeader('Allow', 'GET, HEAD');
                sendJson(res, 405, { ok: false, error: 'Method not allowed' });
                return;
            }

            const subpath = rawPath.slice('/assets/'.length);
            if (!SAFE_ASSET_SUBPATH_RE.test(subpath)) {
                sendJson(res, 400, { ok: false, error: 'Invalid asset path' });
                return;
            }

            const filePath = path.resolve(resolvedAssetsDir, subpath);
            if (!filePath.startsWith(resolvedAssetsDir + path.sep)) {
                sendJson(res, 403, { ok: false, error: 'Forbidden path' });
                return;
            }

            verifyRealPathWithinRoot(filePath, resolvedAssetsDir, (realErr, realFile, forbidden) => {
                if (forbidden) {
                    sendJson(res, 403, { ok: false, error: 'Forbidden path' });
                    return;
                }
                if (realErr || !realFile) {
                    sendJson(res, 404, { ok: false, error: 'Asset not found' });
                    return;
                }
                fs.stat(realFile, (err, stat) => {
                    if (err || !stat.isFile()) {
                        sendJson(res, 404, { ok: false, error: 'Asset not found' });
                        return;
                    }

                    const ext = path.extname(subpath).toLowerCase();
                    const contentType = MEDIA_MIME_MAP[ext] || 'application/octet-stream';
                    res.writeHead(200, {
                        'Content-Type': contentType,
                        'Content-Length': stat.size,
                        'Cache-Control': 'private, max-age=86400',
                        'X-Content-Type-Options': 'nosniff',
                    });
                    if (req.method === 'HEAD') {
                        res.end();
                        return;
                    }
                    const stream = fs.createReadStream(realFile);
                    stream.on('error', () => {
                        if (!res.headersSent) res.writeHead(500);
                        res.end();
                    });
                    stream.pipe(res);
                });
            });
            return;
        }

        // Read-only GET / HEAD /theme-assets/<filename> (built-in preset wallpapers & ornaments)
        if (rawPath.startsWith('/theme-assets/')) {
            if (req.method !== 'GET' && req.method !== 'HEAD') {
                res.setHeader('Allow', 'GET, HEAD');
                sendJson(res, 405, { ok: false, error: 'Method not allowed' });
                return;
            }

            const rawSegment = rawPath.slice('/theme-assets/'.length);
            if (!rawSegment || rawSegment.includes('/')) {
                sendJson(res, 400, { ok: false, error: 'Invalid theme asset filename' });
                return;
            }
            let filename;
            try {
                filename = decodeURIComponent(rawSegment);
            } catch (_) {
                sendJson(res, 400, { ok: false, error: 'Malformed theme asset filename' });
                return;
            }
            if (
                filename.startsWith('.') ||
                filename.includes('..') ||
                !SAFE_THEME_ASSET_RE.test(filename)
            ) {
                sendJson(res, 400, { ok: false, error: 'Invalid theme asset filename' });
                return;
            }

            const filePath = path.resolve(resolvedThemeAssetsDir, filename);
            if (!filePath.startsWith(resolvedThemeAssetsDir + path.sep)) {
                sendJson(res, 403, { ok: false, error: 'Forbidden path' });
                return;
            }

            verifyRealPathWithinRoot(filePath, resolvedThemeAssetsDir, (realErr, realFile, forbidden) => {
                if (forbidden) {
                    sendJson(res, 403, { ok: false, error: 'Forbidden path' });
                    return;
                }
                if (realErr || !realFile) {
                    sendJson(res, 404, { ok: false, error: 'Theme asset not found' });
                    return;
                }
                fs.stat(realFile, (err, stat) => {
                    if (err || !stat.isFile()) {
                        sendJson(res, 404, { ok: false, error: 'Theme asset not found' });
                        return;
                    }

                    const ext = path.extname(filename).toLowerCase();
                    const contentType = THEME_ASSET_MIME_MAP[ext] || 'application/octet-stream';
                    const headers = {
                        'Content-Type': contentType,
                        'Content-Length': stat.size,
                        'Cache-Control': 'private, max-age=86400',
                        'X-Content-Type-Options': 'nosniff',
                    };
                    if (ext === '.svg') {
                        headers['Content-Security-Policy'] = SVG_STRICT_CSP;
                    }
                    res.writeHead(200, headers);
                    if (req.method === 'HEAD') {
                        res.end();
                        return;
                    }
                    const stream = fs.createReadStream(realFile);
                    stream.on('error', () => {
                        if (!res.headersSent) res.writeHead(500);
                        res.end();
                    });
                    stream.pipe(res);
                });
            });
            return;
        }

        // Native /theme Plugin CRUD (locked to single plugin directory; never touches config.json)
        // GET /native-themes
        if (rawPath === '/native-themes') {
            if (req.method !== 'GET') {
                res.setHeader('Allow', 'GET');
                sendJson(res, 405, { ok: false, error: 'Method not allowed' });
                return;
            }
            try {
                const listing = nativeStore.listThemes();
                sendJson(res, 200, { ok: true, ...listing });
            } catch (err) {
                sendStoreError(res, err);
            }
            return;
        }

        // POST /native-themes/assets?name=<safe>
        if (rawPath === '/native-themes/assets') {
            if (req.method !== 'POST') {
                res.setHeader('Allow', 'POST');
                sendJson(res, 405, { ok: false, error: 'Method not allowed' });
                return;
            }
            const rawName = params.get('name') || '';
            if (hasRawTraversal(rawName)) {
                sendJson(res, 400, { ok: false, error: 'Invalid asset filename' });
                return;
            }
            let fileInfo;
            try {
                fileInfo = validateAssetFilename(rawName);
            } catch (err) {
                sendStoreError(res, err, 400);
                return;
            }
            const capBytes = fileInfo.ext === '.svg' ? MAX_SVG_BYTES : MAX_RASTER_BYTES;
            readRequestBody(req, capBytes, (readErr, buf) => {
                if (readErr) {
                    const is413 = readErr.statusCode === 413;
                    sendJson(
                        res,
                        readErr.statusCode || 400,
                        { ok: false, error: readErr.error },
                        is413 ? { closeConnection: true, destroyReq: req } : undefined
                    );
                    return;
                }
                try {
                    const saved = nativeStore.saveAsset(fileInfo.filename, buf);
                    sendJson(res, 200, {
                        ...saved,
                        url: `/native-themes/assets/${encodeURIComponent(saved.filename)}`,
                    });
                } catch (err) {
                    sendStoreError(res, err, 400);
                }
            });
            return;
        }

        // GET / HEAD /native-themes/assets/<filename>
        if (rawPath.startsWith('/native-themes/assets/')) {
            if (req.method !== 'GET' && req.method !== 'HEAD') {
                res.setHeader('Allow', 'GET, HEAD');
                sendJson(res, 405, { ok: false, error: 'Method not allowed' });
                return;
            }
            const rawSeg = rawPath.slice('/native-themes/assets/'.length);
            if (!rawSeg || rawSeg.includes('/')) {
                sendJson(res, 400, { ok: false, error: 'Invalid asset filename' });
                return;
            }
            let filename;
            try {
                filename = decodeURIComponent(rawSeg);
            } catch (_) {
                sendJson(res, 400, { ok: false, error: 'Malformed asset filename' });
                return;
            }
            if (hasRawTraversal(filename)) {
                sendJson(res, 400, { ok: false, error: 'Invalid asset filename' });
                return;
            }
            let assetInfo;
            try {
                assetInfo = nativeStore.getAssetInfo(filename);
            } catch (err) {
                sendStoreError(res, err, 404);
                return;
            }
            const headers = {
                'Content-Type': assetInfo.contentType,
                'Content-Length': assetInfo.size,
                'Cache-Control': 'private, max-age=3600',
                'X-Content-Type-Options': 'nosniff',
            };
            if (assetInfo.isSvg) {
                headers['Content-Security-Policy'] = SVG_STRICT_CSP;
            }
            res.writeHead(200, headers);
            if (req.method === 'HEAD') {
                res.end();
                return;
            }
            const stream = fs.createReadStream(assetInfo.filePath);
            stream.on('error', () => {
                if (!res.headersSent) res.writeHead(500);
                res.end();
            });
            stream.pipe(res);
            return;
        }

        // GET / PUT / DELETE /native-themes/:id
        if (rawPath.startsWith('/native-themes/')) {
            const rawSeg = rawPath.slice('/native-themes/'.length);
            if (!rawSeg || rawSeg.includes('/')) {
                sendJson(res, 400, { ok: false, error: 'Invalid theme id' });
                return;
            }
            let themeId;
            try {
                themeId = decodeURIComponent(rawSeg);
            } catch (_) {
                sendJson(res, 400, { ok: false, error: 'Malformed theme id' });
                return;
            }
            if (!isValidThemeId(themeId)) {
                sendJson(res, 400, { ok: false, error: 'Invalid theme id' });
                return;
            }

            if (req.method === 'GET') {
                try {
                    const data = nativeStore.getTheme(themeId);
                    sendJson(res, 200, data);
                } catch (err) {
                    sendStoreError(res, err, 404);
                }
                return;
            }

            if (req.method === 'PUT') {
                readRequestBody(req, MAX_NATIVE_THEME_BODY_BYTES, (readErr, buf) => {
                    if (readErr) {
                        const is413 = readErr.statusCode === 413;
                        sendJson(
                            res,
                            readErr.statusCode || 400,
                            { ok: false, error: readErr.error },
                            is413 ? { closeConnection: true, destroyReq: req } : undefined
                        );
                        return;
                    }
                    let parsed;
                    try {
                        parsed = JSON.parse(buf.toString('utf8'));
                    } catch (_) {
                        sendJson(res, 400, { ok: false, error: 'Invalid JSON body' });
                        return;
                    }
                    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                        sendJson(res, 400, { ok: false, error: 'Theme payload must be a JSON object' });
                        return;
                    }
                    try {
                        const saved = nativeStore.saveTheme(themeId, parsed);
                        sendJson(res, 200, saved);
                    } catch (err) {
                        sendStoreError(res, err, 400);
                    }
                });
                return;
            }

            if (req.method === 'DELETE') {
                try {
                    const keepAssets = params
                        .getAll('keep')
                        .flatMap((v) => String(v || '').split(','))
                        .map((s) => s.trim())
                        .filter(Boolean);
                    const removed = nativeStore.deleteTheme(themeId, { keepAssets });
                    sendJson(res, 200, removed);
                } catch (err) {
                    sendStoreError(res, err, 404);
                }
                return;
            }

            res.setHeader('Allow', 'GET, PUT, DELETE');
            sendJson(res, 405, { ok: false, error: 'Method not allowed' });
            return;
        }

        sendJson(res, 404, { ok: false, error: 'Not found' });
    });

    return {
        server,
        token,
        mediaDir: resolvedMediaDir,
        assetsDir: resolvedAssetsDir,
        themeAssetsDir: resolvedThemeAssetsDir,
        nativePluginDir: nativeStore.pluginDir,
    };
}

function startMediaServer(mediaDir = MEDIA_DIR, options = {}) {
    return new Promise((resolve, reject) => {
        const {
            server,
            token,
            mediaDir: resolvedDir,
            assetsDir: resolvedAssetsDir,
            themeAssetsDir: resolvedThemeAssetsDir,
            nativePluginDir,
        } = createMediaServer(mediaDir, options);
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => {
            server.removeListener('error', reject);
            const addr = server.address();
            const port = addr && typeof addr === 'object' ? addr.port : 0;
            const baseUrl = `http://127.0.0.1:${port}`;
            resolve({
                server,
                port,
                baseUrl,
                token,
                mediaDir: resolvedDir,
                assetsDir: resolvedAssetsDir,
                themeAssetsDir: resolvedThemeAssetsDir,
                nativePluginDir,
            });
        });
    });
}

function resolvePortFile() {
    if (process.env.AGY_PORT_FILE) {
        return process.env.AGY_PORT_FILE;
    }

    const home = os.homedir();
    let candidates;
    if (process.platform === 'win32') {
        const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
        candidates = [
            path.join(appData, 'antigravity', 'DevToolsActivePort'),
            path.join(appData, 'Antigravity', 'DevToolsActivePort'),
        ];
    } else if (process.platform === 'darwin') {
        const appSupport = path.join(home, 'Library', 'Application Support');
        candidates = [
            path.join(appSupport, 'antigravity', 'DevToolsActivePort'),
            path.join(appSupport, 'Antigravity', 'DevToolsActivePort'),
        ];
    } else {
        const xdgConfig = process.env.XDG_CONFIG_HOME || path.join(home, '.config');
        candidates = [
            path.join(xdgConfig, 'antigravity', 'DevToolsActivePort'),
            path.join(xdgConfig, 'Antigravity', 'DevToolsActivePort'),
        ];
    }

    return candidates.find((p) => fs.existsSync(p)) || candidates[0];
}

function log(msg) {
    const line = `[${new Date().toISOString()}] ${msg}\n`;
    try {
        if (fs.existsSync(LOG_FILE) && fs.statSync(LOG_FILE).size > 512 * 1024) {
            fs.writeFileSync(LOG_FILE, '');
        }
        fs.appendFileSync(LOG_FILE, line);
    } catch (_) {}
    if (process.stdout.isTTY || process.env.AGY_DAEMON_STDOUT === '1') {
        process.stdout.write(line);
    }
}

const LOCK_APP_ID = 'antigravity-custom-theme-daemon';

// Build a deterministic per-user, per-repo kernel IPC endpoint:
// - Windows: Named Pipe (\\.\pipe\...) lives solely in kernel memory and is destroyed
//   instantly by the OS when the owning process dies or reboots (immune to PID recycling).
// - macOS/Linux: 0600 UNIX domain socket in os.tmpdir() (keeps repo clean & < 104B sun_path).
function resolveLockEndpoint(rootDir = ROOT_DIR) {
    const normalizedRoot = process.platform === 'win32'
        ? path.resolve(rootDir).toLowerCase()
        : path.resolve(rootDir);
    let userTag = '';
    try {
        userTag = typeof process.getuid === 'function'
            ? `u${process.getuid()}`
            : String(os.userInfo().username || process.env.USERNAME || 'user').toLowerCase();
    } catch (_) {
        userTag = String(process.env.USERNAME || process.env.USER || 'user').toLowerCase();
    }
    const hash = crypto
        .createHash('sha256')
        .update(`${userTag}\0${normalizedRoot}`)
        .digest('hex')
        .slice(0, 16);
    if (process.platform === 'win32') {
        return `\\\\.\\pipe\\agy-theme-daemon-${hash}`;
    }
    return path.join(os.tmpdir(), `agy-theme-daemon-${hash}.sock`);
}

function probeLockOwner(endpoint, timeoutMs = 600) {
    return new Promise((resolve) => {
        let settled = false;
        let connected = false;
        let buf = '';
        const finish = (result) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            try {
                socket.destroy();
            } catch (_) {}
            resolve(result);
        };
        const socket = net.createConnection(endpoint);
        const timer = setTimeout(() => {
            finish({ alive: connected, pid: null, code: 'TIMEOUT' });
        }, timeoutMs);
        if (typeof timer.unref === 'function') timer.unref();

        socket.on('connect', () => {
            connected = true;
        });
        socket.on('data', (chunk) => {
            if (buf.length < 512) {
                buf += chunk.toString('utf8');
            }
            if (buf.includes('\n')) {
                try {
                    const parsed = JSON.parse(buf.split('\n')[0].trim());
                    const pid = parsed && parsed.app === LOCK_APP_ID && Number.isInteger(parsed.pid)
                        ? parsed.pid
                        : null;
                    finish({ alive: true, pid });
                } catch (_) {
                    finish({ alive: true, pid: null });
                }
            }
        });
        socket.on('end', () => {
            let pid = null;
            try {
                const parsed = JSON.parse(buf.trim());
                if (parsed && parsed.app === LOCK_APP_ID && Number.isInteger(parsed.pid)) {
                    pid = parsed.pid;
                }
            } catch (_) {}
            finish({ alive: connected, pid });
        });
        socket.on('error', (err) => {
            finish({ alive: connected, pid: null, code: err && err.code ? err.code : 'ERROR' });
        });
    });
}

function listenLockServer(endpoint, ownerPid) {
    return new Promise((resolve, reject) => {
        const server = net.createServer((socket) => {
            socket.on('error', () => {});
            try {
                socket.end(`${JSON.stringify({ app: LOCK_APP_ID, pid: ownerPid })}\n`);
            } catch (_) {}
        });
        const onError = (err) => {
            server.removeListener('listening', onListening);
            try {
                server.close();
            } catch (_) {}
            reject(err);
        };
        const onListening = () => {
            server.removeListener('error', onError);
            server.on('error', () => {});
            if (process.platform !== 'win32') {
                try {
                    fs.chmodSync(endpoint, 0o600);
                } catch (_) {}
            }
            resolve(server);
        };
        server.once('error', onError);
        server.once('listening', onListening);
        server.listen(endpoint);
    });
}

function removePidFileIfOwned(pidFile = PID_FILE, ownerPid = process.pid) {
    try {
        if (pidFile && fs.existsSync(pidFile)) {
            const pid = parseInt(fs.readFileSync(pidFile, 'utf8').trim(), 10);
            if (pid === ownerPid) {
                fs.unlinkSync(pidFile);
            }
        }
    } catch (_) {}
}

function removeUnixSocketIfPresent(endpoint) {
    if (process.platform === 'win32' || !endpoint) return;
    try {
        const st = fs.lstatSync(endpoint);
        if (st.isSocket()) {
            fs.unlinkSync(endpoint);
        }
    } catch (_) {}
}

// Acquire an OS-enforced single-instance lock via Named Pipe / UNIX socket.
// Never trusts daemon.pid + kill(pid, 0) alone because Windows/OS PID recycling
// after a reboot can assign the old PID to an unrelated process and silently block startup.
async function acquireInstanceLock(options = {}) {
    const rootDir = options.rootDir || ROOT_DIR;
    const pidFile = options.pidFile === undefined ? PID_FILE : options.pidFile;
    const endpoint = options.endpoint || resolveLockEndpoint(rootDir);
    const ownerPid = Number.isInteger(options.ownerPid) ? options.ownerPid : process.pid;

    let server = null;
    try {
        server = await listenLockServer(endpoint, ownerPid);
    } catch (err) {
        if (!err || err.code !== 'EADDRINUSE') {
            throw err;
        }
        const probe = await probeLockOwner(endpoint);
        if (probe.alive || process.platform === 'win32') {
            return { acquired: false, ownerPid: probe.pid, endpoint, server: null, release: () => {} };
        }
        // POSIX only: stale socket left behind after crash/reboot — unlink only if genuine socket.
        removeUnixSocketIfPresent(endpoint);
        try {
            server = await listenLockServer(endpoint, ownerPid);
        } catch (retryErr) {
            if (retryErr && retryErr.code === 'EADDRINUSE') {
                const retryProbe = await probeLockOwner(endpoint);
                return { acquired: false, ownerPid: retryProbe.pid, endpoint, server: null, release: () => {} };
            }
            throw retryErr;
        }
    }

    if (pidFile) {
        fs.writeFileSync(pidFile, String(ownerPid), 'utf8');
    }

    let released = false;
    const release = () => {
        if (released) return Promise.resolve();
        released = true;
        removePidFileIfOwned(pidFile, ownerPid);
        const srv = server;
        server = null;
        if (!srv) {
            removeUnixSocketIfPresent(endpoint);
            return Promise.resolve();
        }
        return new Promise((resolve) => {
            try {
                srv.close(() => {
                    removeUnixSocketIfPresent(endpoint);
                    resolve();
                });
            } catch (_) {
                removeUnixSocketIfPresent(endpoint);
                resolve();
            }
        });
    };

    return { acquired: true, ownerPid, endpoint, server, release };
}

let activeInstanceLock = null;

function releaseInstanceLock() {
    if (activeInstanceLock) {
        const lock = activeInstanceLock;
        activeInstanceLock = null;
        lock.release();
        // Ensure synchronous POSIX socket cleanup when called from process.on('exit').
        removeUnixSocketIfPresent(lock.endpoint);
        return;
    }
    removePidFileIfOwned(PID_FILE, process.pid);
}

function readConfig(configPath = CONFIG_FILE) {
    try {
        if (fs.existsSync(configPath)) {
            const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                return { ...DEFAULT_CONFIG, ...parsed };
            }
        }
    } catch (err) {
        log(`Failed reading theme_config.json: ${err.message}`);
    }
    return { ...DEFAULT_CONFIG };
}

function saveConfig(next, configPath = CONFIG_FILE) {
    const sanitized = sanitizeConfigPatch(next);
    const merged = { ...readConfig(configPath), ...sanitized };
    const tmpPath = `${configPath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    try {
        fs.mkdirSync(path.dirname(configPath), { recursive: true });
        fs.writeFileSync(tmpPath, JSON.stringify(merged, null, 2), 'utf8');
        fs.renameSync(tmpPath, configPath);
        return merged;
    } catch (err) {
        try {
            if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
        } catch (_) {}
        log(`Failed saving theme_config.json: ${err.message}`);
        return null;
    }
}

let mediaServer = null;
let mediaApiInfo = null;
let missingPayloadLogged = false;

function buildInjectedSource() {
    if (!fs.existsSync(PAYLOAD_PATH)) {
        if (!missingPayloadLogged) {
            log(`Payload not built yet (${PAYLOAD_PATH}). Run: node scripts/build_payload.mjs`);
            missingPayloadLogged = true;
        }
        return null;
    }
    missingPayloadLogged = false;

    const cfgJson = JSON.stringify(readConfig());
    const mediaApiJson = JSON.stringify(
        mediaApiInfo
            ? {
                  baseUrl: mediaApiInfo.baseUrl,
                  token: mediaApiInfo.token,
                  nativePluginApi: true,
                  pluginDirName: DEFAULT_PLUGIN_DIR_NAME,
              }
            : null
    );
    const payloadCode = fs.readFileSync(PAYLOAD_PATH, 'utf8');
    return `window.__AGY_INITIAL_CONFIG__ = ${cfgJson};\nwindow.__AGY_MEDIA_API__ = ${mediaApiJson};\n${payloadCode}`;
}

function getPortInfo() {
    const portFile = resolvePortFile();
    if (!fs.existsSync(portFile)) return null;
    const lines = fs
        .readFileSync(portFile, 'utf8')
        .trim()
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
    const port = parseInt(lines[0], 10);
    if (!Number.isFinite(port) || port <= 0) return null;
    return { port, token: lines[1] || '' };
}

function fetchJson(url) {
    return new Promise((resolve, reject) => {
        const req = http.get(url, { timeout: 2000 }, (res) => {
            let body = '';
            res.on('data', (chunk) => {
                body += chunk;
            });
            res.on('end', () => {
                try {
                    resolve(JSON.parse(body));
                } catch (err) {
                    reject(err);
                }
            });
        });
        req.on('timeout', () => req.destroy(new Error('HTTP timeout')));
        req.on('error', reject);
    });
}

const sessions = new Map();
const verifiedWorkbenchOrigins = new Set();
const rejectedTargets = new Map();
let lastPort = null;
let payloadReloadTimer = null;
let bootDirty = false;
let studioDirty = false;
let isReloadingPayloads = false;

function recomputeVerifiedOrigins() {
    verifiedWorkbenchOrigins.clear();
    for (const s of sessions.values()) {
        if (s.verified && s.origin) {
            verifiedWorkbenchOrigins.add(s.origin);
        }
    }
}

function makeRejectKey(target) {
    return `${target.id}|${target.url || ''}`;
}

function createSession(target) {
    const ws = new globalThis.WebSocket(target.webSocketDebuggerUrl);
    let nextId = 1;
    const pending = new Map();
    const session = { id: target.id, ws, target, verified: false, origin: '', preloadScriptId: null };
    sessions.set(target.id, session);

    function send(method, params = {}) {
        return new Promise((resolve, reject) => {
            if (ws.readyState !== 1) {
                reject(new Error('WebSocket is not open'));
                return;
            }
            const id = nextId++;
            pending.set(id, { resolve, reject });
            ws.send(JSON.stringify({ id, method, params }));
        });
    }

    async function verifyWorkbench() {
        try {
            const res = await send('Runtime.evaluate', {
                expression: WORKBENCH_VERIFY_EXPR,
                returnByValue: true,
                awaitPromise: false,
            });
            return res && res.result ? res.result.value : { ok: false, reason: 'empty_result' };
        } catch (err) {
            return { ok: false, reason: err.message || 'eval_failed' };
        }
    }

    async function syncPreloadScript(src) {
        try {
            if (session.preloadScriptId) {
                await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: session.preloadScriptId }).catch(() => {});
                session.preloadScriptId = null;
            }
            const res = await send('Page.addScriptToEvaluateOnNewDocument', { source: src });
            if (res && res.identifier) {
                session.preloadScriptId = res.identifier;
            }
        } catch (_) {}
    }

    session.getStudioState = async () => {
        if (!session.verified) return { wasLoaded: false, wasOpen: false, activeTab: null };
        try {
            const res = await send('Runtime.evaluate', {
                expression: STUDIO_STATE_EXPR,
                returnByValue: true,
                awaitPromise: false,
            });
            const val = res && res.result ? res.result.value : null;
            if (val && typeof val === 'object') {
                return {
                    wasLoaded: Boolean(val.wasLoaded),
                    wasOpen: Boolean(val.wasOpen),
                    activeTab: typeof val.activeTab === 'string' && ALLOWED_STUDIO_TABS.has(val.activeTab)
                        ? val.activeTab
                        : null,
                };
            }
        } catch (_) {}
        return { wasLoaded: false, wasOpen: false, activeTab: null };
    };

    session.reinject = async () => {
        if (!session.verified) return;
        const src = buildInjectedSource();
        if (!src) return;
        await syncPreloadScript(src);
        try {
            await send('Runtime.evaluate', { expression: src, awaitPromise: false });
        } catch (_) {}
    };

    session.injectStudio = async ({ openAction = null, tab = null, onlyIfLoaded = false } = {}) => {
        if (!session.verified) return;
        if (!fs.existsSync(STUDIO_PAYLOAD_PATH)) {
            log(`Studio payload not built yet (${STUDIO_PAYLOAD_PATH}). Run: node scripts/build_payload.mjs`);
            return;
        }
        try {
            if (onlyIfLoaded) {
                const loadedRes = await send('Runtime.evaluate', {
                    expression: 'Boolean(window.__AGY_STUDIO_LOADED__)',
                    returnByValue: true,
                    awaitPromise: false,
                });
                if (!(loadedRes && loadedRes.result && loadedRes.result.value === true)) {
                    return;
                }
            }
            const studioSrc = fs.readFileSync(STUDIO_PAYLOAD_PATH, 'utf8');
            await send('Runtime.evaluate', { expression: studioSrc, awaitPromise: false });
            if (openAction) {
                await send('Runtime.evaluate', {
                    expression: buildStudioInvokeExpr(openAction, tab),
                    awaitPromise: false,
                });
            }
        } catch (err) {
            log(`Studio injection error for ${target.id}: ${err.message}`);
        }
    };

    session.syncConfig = async (merged) => {
        if (!session.verified) return;
        const src = buildInjectedSource();
        if (src) {
            syncPreloadScript(src).catch(() => {});
        }
        try {
            const expr = `if (typeof window.__ANTIGRAVITY_APPLY_CUSTOM_THEME__ === 'function') { window.__ANTIGRAVITY_APPLY_CUSTOM_THEME__(${JSON.stringify(merged)}, { persist: false }); }`;
            await send('Runtime.evaluate', { expression: expr, awaitPromise: false });
        } catch (_) {}
    };

    ws.addEventListener('message', async (event) => {
        let msg;
        try {
            msg = JSON.parse(String(event.data));
        } catch (_) {
            return;
        }

        if (msg.id && pending.has(msg.id)) {
            const p = pending.get(msg.id);
            pending.delete(msg.id);
            if (msg.error) p.reject(new Error(msg.error.message || 'CDP error'));
            else p.resolve(msg.result);
            return;
        }

        if (msg.method === 'Runtime.bindingCalled' && msg.params && msg.params.name === 'agySaveThemeConfig') {
            if (!session.verified) return;
            try {
                const rawPayload = String(msg.params.payload || '');
                if (Buffer.byteLength(rawPayload, 'utf8') > MAX_CONFIG_BYTES) {
                    log(`Rejected oversized theme config payload from ${target.id}`);
                    return;
                }
                const parsed = JSON.parse(rawPayload || '{}');
                const sanitized = sanitizeConfigPatch(parsed);
                const current = readConfig();
                const merged = { ...current, ...sanitized };
                if (fs.existsSync(CONFIG_FILE) && canonicalJson(current) === canonicalJson(merged)) {
                    return;
                }
                const saved = saveConfig(merged);
                if (!saved) return;
                for (const other of sessions.values()) {
                    if (other.id !== target.id && other.verified) {
                        other.syncConfig(saved);
                    }
                }
            } catch (err) {
                log(`Config binding error: ${err.message}`);
            }
            return;
        }

        if (msg.method === 'Runtime.bindingCalled' && msg.params && msg.params.name === 'agyLoadStudio') {
            if (!session.verified) return;
            const req = parseStudioLoadRequest(msg.params.payload);
            await session.injectStudio({ openAction: req.action, tab: req.tab, onlyIfLoaded: false });
            return;
        }

        if (msg.method === 'Page.frameNavigated' && msg.params && msg.params.frame && !msg.params.frame.parentId) {
            const check = await verifyWorkbench();
            if (!check || !check.ok) {
                session.verified = false;
                session.origin = '';
                recomputeVerifiedOrigins();
                if (session.preloadScriptId) {
                    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: session.preloadScriptId }).catch(() => {});
                    session.preloadScriptId = null;
                }
                try {
                    ws.close();
                } catch (_) {}
                return;
            }
            session.verified = true;
            if (typeof check.origin === 'string' && check.origin) {
                session.origin = check.origin;
            }
            recomputeVerifiedOrigins();
            await session.reinject();
        }
    });

    ws.addEventListener('open', async () => {
        try {
            await send('Page.enable');
            await send('Runtime.enable');
            const check = await verifyWorkbench();
            if (!check || !check.ok) {
                rejectedTargets.set(makeRejectKey(target), Date.now());
                log(`Rejected non-workbench target ${target.id} (${target.url}): ${(check && check.reason) || 'not_workbench'}`);
                try {
                    ws.close();
                } catch (_) {}
                return;
            }

            session.verified = true;
            session.origin = typeof check.origin === 'string' ? check.origin : '';
            recomputeVerifiedOrigins();

            try {
                await send('Runtime.addBinding', { name: 'agySaveThemeConfig' });
            } catch (_) {}
            try {
                await send('Runtime.addBinding', { name: 'agyLoadStudio' });
            } catch (_) {}

            const src = buildInjectedSource();
            if (src) {
                await syncPreloadScript(src);
                await send('Runtime.evaluate', { expression: src, awaitPromise: false });
            }
            log(`Attached verified workbench target ${target.id} (${target.url})`);
        } catch (err) {
            log(`Attach error for ${target.id}: ${err.message}`);
        }
    });

    const cleanup = () => {
        for (const p of pending.values()) {
            p.reject(new Error('WebSocket closed'));
        }
        pending.clear();
        sessions.delete(target.id);
        recomputeVerifiedOrigins();
    };
    ws.addEventListener('close', cleanup);
    ws.addEventListener('error', cleanup);
}

let isScanning = false;
let scanTimer = null;
const SCAN_ACTIVE_MS = 2000;
const SCAN_IDLE_MS = 4000;

function scheduleNextScan(delayMs) {
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = setTimeout(scanPages, delayMs);
}

async function scanPages() {
    if (isScanning) return;
    isScanning = true;
    let nextDelay = SCAN_IDLE_MS;
    try {
        const info = getPortInfo();
        if (!info) return;
        nextDelay = SCAN_ACTIVE_MS;

        if (lastPort !== null && lastPort !== info.port) {
            for (const s of sessions.values()) {
                try {
                    s.ws.close();
                } catch (_) {}
            }
            sessions.clear();
        }
        lastPort = info.port;

        let targets;
        try {
            targets = await fetchJson(`http://127.0.0.1:${info.port}/json`);
        } catch (_) {
            return;
        }
        if (!Array.isArray(targets)) return;

        const now = Date.now();
        for (const [key, ts] of rejectedTargets.entries()) {
            if (now - ts >= REJECTED_TARGET_TTL_MS) {
                rejectedTargets.delete(key);
            }
        }

        const pages = filterCandidateTargets(targets, {
            mediaServerPort: mediaApiInfo ? mediaApiInfo.port : undefined,
        });

        const liveIds = new Set(pages.map((p) => p.id));
        for (const [id, session] of sessions.entries()) {
            if (!liveIds.has(id)) {
                try {
                    session.ws.close();
                } catch (_) {}
                sessions.delete(id);
            }
        }
        recomputeVerifiedOrigins();

        for (const page of pages) {
            if (!sessions.has(page.id) && !rejectedTargets.has(makeRejectKey(page))) {
                createSession(page);
            }
        }
    } finally {
        isScanning = false;
        scheduleNextScan(nextDelay);
    }
}

async function flushPayloadReloadQueue(sessionList, { boot = false, studio = false, onLog = log } = {}) {
    for (const s of sessionList) {
        if (!s || !s.verified) continue;
        try {
            if (boot) {
                const st = typeof s.getStudioState === 'function'
                    ? await s.getStudioState()
                    : { wasLoaded: false, wasOpen: false, activeTab: null };
                await s.reinject();
                if (st && st.wasLoaded) {
                    const tab = st.activeTab && ALLOWED_STUDIO_TABS.has(st.activeTab) ? st.activeTab : null;
                    await s.injectStudio({
                        openAction: st.wasOpen ? 'open' : null,
                        tab,
                        onlyIfLoaded: false,
                    });
                }
            } else if (studio) {
                const st = typeof s.getStudioState === 'function'
                    ? await s.getStudioState()
                    : { wasLoaded: true, wasOpen: false, activeTab: null };
                if (st && st.wasLoaded) {
                    const tab = st.activeTab && ALLOWED_STUDIO_TABS.has(st.activeTab) ? st.activeTab : null;
                    await s.injectStudio({
                        openAction: st.wasOpen ? 'open' : null,
                        tab,
                        onlyIfLoaded: false,
                    });
                }
            }
        } catch (err) {
            onLog(`Hot-reload error for ${s.id || 'session'}: ${err.message}`);
        }
    }
}

async function drainPayloadReload() {
    if (isReloadingPayloads) return;
    isReloadingPayloads = true;
    try {
        while (bootDirty || studioDirty) {
            const runBoot = bootDirty;
            const runStudio = studioDirty;
            bootDirty = false;
            studioDirty = false;
            if (runBoot && runStudio) {
                log('Detected dist/theme_payload.js + dist/studio_payload.js update; hot-reloading sequentially.');
            } else if (runBoot) {
                log('Detected dist/theme_payload.js update; hot-reloading attached pages.');
            } else if (runStudio) {
                log('Detected dist/studio_payload.js update; hot-reloading loaded studio pages.');
            }
            await flushPayloadReloadQueue(Array.from(sessions.values()), {
                boot: runBoot,
                studio: runStudio,
                onLog: log,
            });
        }
    } finally {
        isReloadingPayloads = false;
    }
}

function schedulePayloadReload() {
    if (payloadReloadTimer) clearTimeout(payloadReloadTimer);
    payloadReloadTimer = setTimeout(() => {
        payloadReloadTimer = null;
        drainPayloadReload();
    }, 280);
}

function watchPayload() {
    try {
        if (!fs.existsSync(DIST_DIR)) {
            fs.mkdirSync(DIST_DIR, { recursive: true });
        }
        fs.watch(DIST_DIR, (_eventType, filename) => {
            if (filename && filename !== 'theme_payload.js' && filename !== 'studio_payload.js') return;
            if (!filename || filename === 'theme_payload.js') bootDirty = true;
            if (!filename || filename === 'studio_payload.js') studioDirty = true;
            schedulePayloadReload();
        });
    } catch (err) {
        log(`fs.watch skipped: ${err.message}`);
    }
}

function shutdown(signal) {
    log(`Shutting down on ${signal}.`);
    if (scanTimer) clearTimeout(scanTimer);
    if (payloadReloadTimer) clearTimeout(payloadReloadTimer);
    for (const s of sessions.values()) {
        try {
            s.ws.close();
        } catch (_) {}
    }
    sessions.clear();
    if (mediaServer) {
        try {
            mediaServer.close();
        } catch (_) {}
        mediaServer = null;
    }
    releaseInstanceLock();
    process.exit(0);
}

async function startDaemon() {
    if (typeof globalThis.WebSocket !== 'function') {
        console.error('[theme-daemon] Node.js >= 22 with built-in WebSocket is required.');
        process.exit(1);
    }

    try {
        activeInstanceLock = await acquireInstanceLock();
    } catch (err) {
        log(`Failed to acquire daemon instance lock: ${err.message}`);
        process.exit(1);
    }
    if (!activeInstanceLock.acquired) {
        const holder = activeInstanceLock.ownerPid ? `PID ${activeInstanceLock.ownerPid}` : 'active IPC lock';
        log(`Another daemon instance is already running (${holder}). Exiting.`);
        process.exit(0);
    }

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('exit', releaseInstanceLock);

    try {
        const started = await startMediaServer(MEDIA_DIR, {
            log,
            themeAssetsDir: THEME_ASSETS_DIR,
            allowedOrigins: (origin) => (
                verifiedWorkbenchOrigins.size > 0
                    ? verifiedWorkbenchOrigins.has(origin)
                    : LOOPBACK_127_ORIGIN_RE.test(origin)
            ),
        });
        mediaServer = started.server;
        mediaApiInfo = { baseUrl: started.baseUrl, token: started.token, port: started.port };
        log(`Loopback media server listening on ${started.baseUrl} (dir=${started.mediaDir}).`);
    } catch (err) {
        log(`Loopback media server failed to start (continuing without local video server): ${err.message}`);
    }

    log(`Theme daemon started (PID ${process.pid}, platform=${process.platform}, portFile=${resolvePortFile()}).`);
    watchPayload();
    scanPages();
}

module.exports = {
    createMediaServer,
    startMediaServer,
    isValidMediaFilename,
    isAllowedMediaExt,
    readConfig,
    saveConfig,
    sanitizeConfigPatch,
    canonicalJson,
    resolveLockEndpoint,
    acquireInstanceLock,
    probeLockOwner,
    parseStudioLoadRequest,
    buildStudioInvokeExpr,
    flushPayloadReloadQueue,
    SVG_STRICT_CSP,
    ASSETS_DIR,
    THEME_ASSETS_DIR,
    STUDIO_PAYLOAD_PATH,
    SAFE_ASSET_SUBPATH_RE,
    SAFE_THEME_ASSET_RE,
    MEDIA_MIME_MAP,
    THEME_ASSET_MIME_MAP,
    MAX_UPLOAD_BYTES,
    MAX_CONFIG_BYTES,
    MAX_NATIVE_THEME_BODY_BYTES,
    ALLOWED_CONFIG_KEYS,
    ALLOWED_STUDIO_ACTIONS,
    ALLOWED_STUDIO_TABS,
};

if (require.main === module) {
    startDaemon();
}
