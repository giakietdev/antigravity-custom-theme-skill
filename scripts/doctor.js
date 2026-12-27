#!/usr/bin/env node
'use strict';

/**
 * Antigravity Custom Theme v3.0 — 5-Layer Cross-Platform Health Diagnostic CLI.
 * Usage: node scripts/doctor.js [--json] [--lang en|vi]
 *
 * Layers checked:
 *   1. Node >= 22, dist/theme_payload.js + dist/studio_payload.js, & Native /theme plugin dir
 *   2. Antigravity process & --remote-debugging-port shortcut/flag check
 *   3. DevToolsActivePort & CDP /json target reachability
 *   4. Daemon PID liveness & daemon.log error scan
 *   5. Live CDP DOM selector health & Zero-Live-Blur compliance
 */

const { execFileSync, execSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { filterCandidateTargets, WORKBENCH_VERIFY_EXPR } = require('./cdp_targets');
const { DEFAULT_PLUGIN_DIR, createPluginStore } = require('./native_theme_compiler');

const ROOT_DIR = path.resolve(__dirname, '..');
const PAYLOAD_PATH = path.join(ROOT_DIR, 'dist', 'theme_payload.js');
const STUDIO_PAYLOAD_PATH = path.join(ROOT_DIR, 'dist', 'studio_payload.js');
const PID_FILE = path.join(ROOT_DIR, 'daemon.pid');
const LOG_FILE = path.join(ROOT_DIR, 'daemon.log');
const CONFIG_FILE = path.join(ROOT_DIR, 'theme_config.json');

function resolveLanguage(argv) {
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--lang' && argv[i + 1]) {
            return String(argv[i + 1]).toLowerCase() === 'vi' ? 'vi' : 'en';
        }
        if (arg.startsWith('--lang=')) {
            return arg.slice(7).toLowerCase() === 'vi' ? 'vi' : 'en';
        }
    }
    if (process.env.AGY_LANG) {
        return String(process.env.AGY_LANG).toLowerCase() === 'vi' ? 'vi' : 'en';
    }
    try {
        if (fs.existsSync(CONFIG_FILE)) {
            const cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
            if (cfg && typeof cfg.language === 'string') {
                return cfg.language.toLowerCase() === 'vi' ? 'vi' : 'en';
            }
        }
    } catch (_) {}
    return 'en';
}

const LANG = resolveLanguage(process.argv.slice(2));
const VI = LANG === 'vi';

function msg(en, vi) {
    return VI ? vi : en;
}

function resolvePortFile() {
    if (process.env.AGY_PORT_FILE) return process.env.AGY_PORT_FILE;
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
        const xdg = process.env.XDG_CONFIG_HOME || path.join(home, '.config');
        candidates = [
            path.join(xdg, 'antigravity', 'DevToolsActivePort'),
            path.join(xdg, 'Antigravity', 'DevToolsActivePort'),
        ];
    }
    return candidates.find((p) => fs.existsSync(p)) || candidates[0];
}

function fetchJson(url) {
    return new Promise((resolve, reject) => {
        const req = http.get(url, { timeout: 2500 }, (res) => {
            let body = '';
            res.on('data', (c) => {
                body += c;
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

function evaluatePage(wsUrl, expression) {
    return new Promise((resolve, reject) => {
        if (typeof globalThis.WebSocket !== 'function') {
            reject(new Error(msg('WebSocket unavailable (Node >= 22 required)', 'Không có WebSocket (yêu cầu Node >= 22)')));
            return;
        }
        const ws = new globalThis.WebSocket(wsUrl);
        const timer = setTimeout(() => {
            try {
                ws.close();
            } catch (_) {}
            reject(new Error(msg('CDP evaluation timeout', 'Hết thời gian chờ thực thi CDP')));
        }, 4000);

        ws.addEventListener('open', () => {
            ws.send(
                JSON.stringify({
                    id: 1,
                    method: 'Runtime.evaluate',
                    params: { expression, returnByValue: true, awaitPromise: true },
                })
            );
        });
        ws.addEventListener('message', (event) => {
            try {
                const parsed = JSON.parse(String(event.data));
                if (parsed.id === 1) {
                    clearTimeout(timer);
                    ws.close();
                    if (parsed.error) reject(new Error(parsed.error.message));
                    else if (parsed.result && parsed.result.exceptionDetails) {
                        reject(new Error(parsed.result.exceptionDetails.text || 'Runtime exception'));
                    } else {
                        resolve(parsed.result && parsed.result.result ? parsed.result.result.value : null);
                    }
                }
            } catch (_) {}
        });
        ws.addEventListener('error', (err) => {
            clearTimeout(timer);
            reject(err);
        });
    });
}

function checkLayer1NodePayload() {
    const layer = msg('1. Node & Payload', '1. Node & Payload');
    const major = parseInt(process.versions.node.split('.')[0], 10);
    const hasWs = typeof globalThis.WebSocket === 'function';
    if (!Number.isFinite(major) || major < 22 || !hasWs) {
        return {
            layer,
            status: 'FAIL',
            detail: msg(
                `Node v${process.versions.node} detected (requires >= 22 with native WebSocket).`,
                `Phát hiện Node v${process.versions.node} (yêu cầu >= 22 có WebSocket tích hợp).`
            ),
            fix: msg(
                'Install Node.js 22+ and ensure it is first in PATH.',
                'Cài đặt Node.js 22+ và đảm bảo nằm đầu trong PATH.'
            ),
        };
    }

    if (!fs.existsSync(PAYLOAD_PATH)) {
        return {
            layer,
            status: 'FAIL',
            detail: msg(
                `Node v${process.versions.node} OK, but dist/theme_payload.js is missing.`,
                `Node v${process.versions.node} OK, nhưng thiếu tệp dist/theme_payload.js.`
            ),
            fix: msg(
                'Run: node scripts/build_payload.mjs',
                'Chạy lệnh: node scripts/build_payload.mjs'
            ),
        };
    }

    const stat = fs.statSync(PAYLOAD_PATH);
    if (stat.size < 200) {
        return {
            layer,
            status: 'FAIL',
            detail: msg(
                `dist/theme_payload.js looks truncated (${stat.size} bytes).`,
                `dist/theme_payload.js có vẻ bị lỗi/thiếu dữ liệu (${stat.size} bytes).`
            ),
            fix: msg(
                'Rebuild payload: node scripts/build_payload.mjs',
                'Build lại payload: node scripts/build_payload.mjs'
            ),
        };
    }

    if (!fs.existsSync(STUDIO_PAYLOAD_PATH)) {
        return {
            layer,
            status: 'FAIL',
            detail: msg(
                `dist/theme_payload.js (${(stat.size / 1024).toFixed(1)} KB) OK, but dist/studio_payload.js is missing.`,
                `dist/theme_payload.js (${(stat.size / 1024).toFixed(1)} KB) OK, nhưng thiếu tệp dist/studio_payload.js.`
            ),
            fix: msg(
                'Run: node scripts/build_payload.mjs',
                'Chạy lệnh: node scripts/build_payload.mjs'
            ),
        };
    }

    const studioStat = fs.statSync(STUDIO_PAYLOAD_PATH);
    if (studioStat.size < 200) {
        return {
            layer,
            status: 'FAIL',
            detail: msg(
                `dist/studio_payload.js looks truncated (${studioStat.size} bytes).`,
                `dist/studio_payload.js có vẻ bị lỗi/thiếu dữ liệu (${studioStat.size} bytes).`
            ),
            fix: msg(
                'Rebuild payload: node scripts/build_payload.mjs',
                'Build lại payload: node scripts/build_payload.mjs'
            ),
        };
    }

    let pluginSummary = msg('Native /theme plugin: not initialized (optional)', 'Plugin Native /theme: chưa khởi tạo (tùy chọn)');
    try {
        if (fs.existsSync(DEFAULT_PLUGIN_DIR)) {
            const listing = createPluginStore(DEFAULT_PLUGIN_DIR).listThemes();
            pluginSummary = msg(
                `Native /theme plugin: ${listing.count}/${listing.maxThemes} theme(s)`,
                `Plugin Native /theme: ${listing.count}/${listing.maxThemes} theme`
            );
        }
    } catch (_) {}

    return {
        layer,
        status: 'PASS',
        detail: `Node v${process.versions.node} + boot ${(stat.size / 1024).toFixed(1)} KB + studio ${(studioStat.size / 1024).toFixed(1)} KB (${pluginSummary}).`,
        fix: '',
    };
}

function checkLayer2ProcessAndFlags() {
    const layer = msg('2. Process & Flags', '2. Tiến trình & Cờ');
    if (process.platform === 'win32') {
        try {
            const psScript = [
                "$ErrorActionPreference = 'SilentlyContinue'",
                "$procs = @(Get-CimInstance Win32_Process -Filter \"Name='Antigravity.exe'\" | Select-Object ProcessId, CommandLine)",
                "$wsh = New-Object -ComObject WScript.Shell",
                "$flatDirs = @([Environment]::GetFolderPath('DesktopDirectory'), [Environment]::GetFolderPath('CommonDesktopDirectory'), (Join-Path $env:APPDATA 'Microsoft\\Internet Explorer\\Quick Launch\\User Pinned\\TaskBar')) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -Unique",
                "$menuDirs = @([Environment]::GetFolderPath('Programs'), [Environment]::GetFolderPath('CommonPrograms')) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -Unique",
                "$totalLnk = 0; $patchedLnk = 0; $lnks = @()",
                "foreach ($d in $flatDirs) { $lnks += @(Get-ChildItem -Path $d -Filter '*.lnk') }",
                "foreach ($d in $menuDirs) { $lnks += @(Get-ChildItem -Path $d -Recurse -Depth 2 -Filter '*.lnk') }",
                "foreach ($f in $lnks) { try { $sc = $wsh.CreateShortcut($f.FullName); if ($sc.TargetPath -imatch '\\\\Antigravity\\.exe$') { $totalLnk++; if ($sc.Arguments -match '--remote-debugging-port') { $patchedLnk++ } } } catch {} }",
                "$mainProcs = @($procs | Where-Object { $_.CommandLine -and $_.CommandLine -notmatch '--type=' })",
                "$cdpRunning = @($procs | Where-Object { $_.CommandLine -match '--remote-debugging-port' }).Count",
                "@{ procCount = $procs.Count; mainCount = $mainProcs.Count; cdpRunning = $cdpRunning; totalLnk = $totalLnk; patchedLnk = $patchedLnk } | ConvertTo-Json -Compress",
            ].join('; ');

            const raw = execFileSync(
                'powershell.exe',
                ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psScript],
                { encoding: 'utf8', timeout: 12000, stdio: ['ignore', 'pipe', 'ignore'] }
            ).trim();
            const info = raw ? JSON.parse(raw) : null;

            if (!info) {
                return {
                    layer,
                    status: 'WARN',
                    detail: msg(
                        'Could not inspect Antigravity process/shortcuts via PowerShell.',
                        'Không thể kiểm tra tiến trình/shortcut Antigravity qua PowerShell.'
                    ),
                    fix: msg(
                        'Run scripts/install-win.ps1 to ensure shortcuts include --remote-debugging-port=0.',
                        'Chạy scripts/install-win.ps1 để đảm bảo shortcut có cờ --remote-debugging-port=0.'
                    ),
                };
            }

            if (info.procCount > 0 && info.cdpRunning === 0) {
                return {
                    layer,
                    status: 'FAIL',
                    detail: msg(
                        `Antigravity.exe is running (${info.procCount} proc) WITHOUT --remote-debugging-port (${info.patchedLnk}/${info.totalLnk} shortcuts patched).`,
                        `Antigravity.exe đang chạy (${info.procCount} tiến trình) NHƯNG THIẾU --remote-debugging-port (${info.patchedLnk}/${info.totalLnk} shortcut đã vá).`
                    ),
                    fix: msg(
                        'Run scripts/install-win.ps1, Quit Antigravity from System Tray, and reopen from Start Menu.',
                        'Chạy scripts/install-win.ps1, thoát hẳn Antigravity ở khay hệ thống (System Tray) và mở lại từ Start Menu.'
                    ),
                };
            }

            if (info.totalLnk > 0 && info.patchedLnk < info.totalLnk) {
                return {
                    layer,
                    status: 'WARN',
                    detail: msg(
                        `CDP active (${info.cdpRunning} proc), but only ${info.patchedLnk}/${info.totalLnk} Windows shortcuts have --remote-debugging-port.`,
                        `CDP đang bật (${info.cdpRunning} tiến trình), nhưng chỉ ${info.patchedLnk}/${info.totalLnk} shortcut Windows có --remote-debugging-port.`
                    ),
                    fix: msg(
                        'Run: powershell -ExecutionPolicy Bypass -File scripts/install-win.ps1',
                        'Chạy: powershell -ExecutionPolicy Bypass -File scripts/install-win.ps1'
                    ),
                };
            }

            if (info.procCount === 0) {
                return {
                    layer,
                    status: 'WARN',
                    detail: msg(
                        `Antigravity.exe is not currently running (${info.patchedLnk}/${info.totalLnk} shortcuts patched).`,
                        `Antigravity.exe hiện chưa chạy (${info.patchedLnk}/${info.totalLnk} shortcut đã vá).`
                    ),
                    fix: msg(
                        'Launch Antigravity from your patched Start Menu or Desktop shortcut.',
                        'Mở Antigravity từ shortcut đã vá ở Start Menu hoặc Desktop.'
                    ),
                };
            }

            return {
                layer,
                status: 'PASS',
                detail: msg(
                    `Antigravity running with CDP flag (${info.patchedLnk}/${info.totalLnk} shortcuts patched).`,
                    `Antigravity đang chạy với cờ CDP (${info.patchedLnk}/${info.totalLnk} shortcut đã vá).`
                ),
                fix: '',
            };
        } catch (err) {
            return {
                layer,
                status: 'WARN',
                detail: msg(
                    `Process/shortcut probe skipped (${err.message}).`,
                    `Bỏ qua kiểm tra tiến trình/shortcut (${err.message}).`
                ),
                fix: msg(
                    'Ensure Antigravity launches with --remote-debugging-port=0.',
                    'Đảm bảo Antigravity khởi chạy kèm cờ --remote-debugging-port=0.'
                ),
            };
        }
    }

    // macOS / Linux process check
    try {
        const out = execSync('ps -ax -o args=', { encoding: 'utf8', timeout: 4000 });
        const lines = out
            .split(/\r?\n/)
            .filter((l) => /antigravity/i.test(l) && !/theme_daemon|doctor\.js/i.test(l));
        if (lines.length === 0) {
            return {
                layer,
                status: 'WARN',
                detail: msg('Antigravity process not detected.', 'Không phát hiện tiến trình Antigravity.'),
                fix: msg(
                    'Launch Antigravity with --remote-debugging-port=0.',
                    'Khởi chạy Antigravity kèm cờ --remote-debugging-port=0.'
                ),
            };
        }
        const hasFlag = lines.some((l) => /--remote-debugging-port/i.test(l));
        if (!hasFlag) {
            return {
                layer,
                status: 'FAIL',
                detail: msg(
                    `Antigravity is running (${lines.length} proc) without --remote-debugging-port.`,
                    `Antigravity đang chạy (${lines.length} tiến trình) nhưng thiếu --remote-debugging-port.`
                ),
                fix:
                    process.platform === 'darwin'
                        ? msg(
                              'Quit Antigravity and launch: open -a Antigravity --args --remote-debugging-port=0',
                              'Thoát Antigravity và chạy: open -a Antigravity --args --remote-debugging-port=0'
                          )
                        : msg(
                              'Add --remote-debugging-port=0 to your Antigravity .desktop Exec= line and restart.',
                              'Thêm --remote-debugging-port=0 vào dòng Exec= trong file .desktop của Antigravity rồi khởi động lại.'
                          ),
            };
        }
        return {
            layer,
            status: 'PASS',
            detail: msg(
                `Antigravity running with --remote-debugging-port (${lines.length} proc).`,
                `Antigravity đang chạy với --remote-debugging-port (${lines.length} tiến trình).`
            ),
            fix: '',
        };
    } catch (err) {
        return {
            layer,
            status: 'WARN',
            detail: msg(
                `Could not inspect processes (${err.message}).`,
                `Không thể kiểm tra tiến trình (${err.message}).`
            ),
            fix: msg(
                'Ensure Antigravity is started with --remote-debugging-port=0.',
                'Đảm bảo Antigravity được mở kèm --remote-debugging-port=0.'
            ),
        };
    }
}

async function checkLayer3CdpPort() {
    const layer = msg('3. CDP Port & /json', '3. Cổng CDP & /json');
    const portFile = resolvePortFile();
    if (!fs.existsSync(portFile)) {
        return {
            result: {
                layer,
                status: 'FAIL',
                detail: msg(
                    `DevToolsActivePort not found at ${portFile}.`,
                    `Không tìm thấy DevToolsActivePort tại ${portFile}.`
                ),
                fix: msg(
                    'Quit Antigravity completely and reopen with --remote-debugging-port=0 (or set AGY_PORT_FILE).',
                    'Thoát hẳn Antigravity và mở lại kèm --remote-debugging-port=0 (hoặc đặt biến AGY_PORT_FILE).'
                ),
            },
            pages: [],
        };
    }

    const firstLine = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/)[0];
    const port = parseInt(firstLine, 10);
    if (!Number.isFinite(port) || port <= 0) {
        return {
            result: {
                layer,
                status: 'FAIL',
                detail: msg(
                    `Invalid port value in ${portFile}.`,
                    `Giá trị cổng không hợp lệ trong ${portFile}.`
                ),
                fix: msg(
                    'Restart Antigravity so it regenerates DevToolsActivePort.',
                    'Khởi động lại Antigravity để tạo mới DevToolsActivePort.'
                ),
            },
            pages: [],
        };
    }

    try {
        const targets = await fetchJson(`http://127.0.0.1:${port}/json`);
        const pages = filterCandidateTargets(targets);
        if (pages.length === 0) {
            return {
                result: {
                    layer,
                    status: 'WARN',
                    detail: msg(
                        `CDP port ${port} reachable, but 0 Antigravity page targets found.`,
                        `Kết nối được cổng CDP ${port}, nhưng không tìm thấy cửa sổ Antigravity nào.`
                    ),
                    fix: msg(
                        'Open an Antigravity window and re-run doctor.',
                        'Mở một cửa sổ Antigravity và chạy lại doctor.'
                    ),
                },
                pages: [],
            };
        }
        return {
            result: {
                layer,
                status: 'PASS',
                detail: msg(
                    `Port ${port} reachable with ${pages.length} Antigravity page target(s).`,
                    `Kết nối cổng ${port} thành công với ${pages.length} cửa sổ Antigravity.`
                ),
                fix: '',
            },
            pages,
        };
    } catch (err) {
        return {
            result: {
                layer,
                status: 'FAIL',
                detail: msg(
                    `DevToolsActivePort points to ${port}, but /json failed (${err.message}).`,
                    `DevToolsActivePort trỏ tới cổng ${port}, nhưng gọi /json thất bại (${err.message}).`
                ),
                fix: msg(
                    'Stale DevToolsActivePort — quit Antigravity completely and reopen from patched shortcut.',
                    'DevToolsActivePort đã cũ — thoát hẳn Antigravity và mở lại từ shortcut đã vá.'
                ),
            },
            pages: [],
        };
    }
}

function checkLayer4DaemonHealth() {
    const layer = msg('4. Daemon Health', '4. Trạng thái Daemon');
    if (!fs.existsSync(PID_FILE)) {
        return {
            layer,
            status: 'FAIL',
            detail: msg(
                'daemon.pid not found — background daemon is not running.',
                'Không tìm thấy daemon.pid — dịch vụ nền (daemon) chưa chạy.'
            ),
            fix:
                process.platform === 'win32'
                    ? msg(
                          'Run: powershell -ExecutionPolicy Bypass -File scripts/install-win.ps1',
                          'Chạy: powershell -ExecutionPolicy Bypass -File scripts/install-win.ps1'
                      )
                    : msg('Run: bash scripts/install-unix.sh', 'Chạy: bash scripts/install-unix.sh'),
        };
    }

    const pid = parseInt(fs.readFileSync(PID_FILE, 'utf8').trim(), 10);
    let alive = false;
    if (Number.isFinite(pid) && pid > 0) {
        try {
            process.kill(pid, 0);
            alive = true;
        } catch (_) {
            alive = false;
        }
    }

    if (!alive) {
        return {
            layer,
            status: 'FAIL',
            detail: msg(
                `Stale daemon.pid (PID ${pid || '?'} is not running).`,
                `daemon.pid đã cũ (tiến trình PID ${pid || '?'} không còn chạy).`
            ),
            fix:
                process.platform === 'win32'
                    ? msg(
                          'Restart daemon: powershell -ExecutionPolicy Bypass -File scripts/install-win.ps1',
                          'Khởi động lại daemon: powershell -ExecutionPolicy Bypass -File scripts/install-win.ps1'
                      )
                    : msg(
                          'Restart daemon: bash scripts/install-unix.sh',
                          'Khởi động lại daemon: bash scripts/install-unix.sh'
                      ),
        };
    }

    let recentErrors = [];
    if (fs.existsSync(LOG_FILE)) {
        const lines = fs.readFileSync(LOG_FILE, 'utf8').trim().split(/\r?\n/).slice(-40);
        recentErrors = lines.filter((l) => /\b(error|failed|not built|exception)\b/i.test(l));
    }

    if (recentErrors.length > 0) {
        const lastErr = recentErrors[recentErrors.length - 1].slice(0, 110);
        return {
            layer,
            status: 'WARN',
            detail: msg(
                `Daemon alive (PID ${pid}), but ${recentErrors.length} recent error line(s) in daemon.log (last: ${lastErr}).`,
                `Daemon đang chạy (PID ${pid}), nhưng có ${recentErrors.length} dòng lỗi gần đây trong daemon.log (mới nhất: ${lastErr}).`
            ),
            fix: msg(
                'Inspect daemon.log or rebuild payload via: node scripts/build_payload.mjs',
                'Kiểm tra daemon.log hoặc build lại payload: node scripts/build_payload.mjs'
            ),
        };
    }

    return {
        layer,
        status: 'PASS',
        detail: msg(
            `Daemon alive (PID ${pid}), 0 recent errors in daemon.log.`,
            `Daemon hoạt động tốt (PID ${pid}), 0 lỗi gần đây trong daemon.log.`
        ),
        fix: '',
    };
}

const DOM_HEALTH_EXPR = `(() => {
    const shell = document.querySelector('.agy-shell');
    const composer = document.querySelector('.surface-composer');
    const settingsBtn = document.querySelector('[data-testid="settings-button"]');
    const triggerBtn = document.getElementById('agy-custom-theme-sidebar-btn');
    const styleEl = document.getElementById('antigravity-custom-theme-active');
    const scrollers = Array.from(document.querySelectorAll('.overflow-y-auto, [data-main-content-body], [data-side-panel-body]'));
    const liveBlurScrollers = scrollers.filter((el) => /blur\\(/i.test(getComputedStyle(el).backdropFilter || ''));
    const shellBackdrop = shell ? (getComputedStyle(shell).backdropFilter || 'none') : 'none';
    const hasLiveBlurRule = /blur\\(/i.test(shellBackdrop) || liveBlurScrollers.length > 0;
    const fxCanvas = document.getElementById('agy-fx-canvas');
    const fxAurora = document.getElementById('agy-fx-aurora');
    const compRoot = document.getElementById('agy-companion-root');
    return {
        themeActive: Boolean(styleEl),
        activeTheme: localStorage.getItem('agy_theme_v3') || null,
        shellFound: Boolean(shell),
        composerFound: Boolean(composer),
        settingsAnchorFound: Boolean(settingsBtn),
        sidebarTriggerFound: Boolean(triggerBtn),
        hasLiveBlurRule,
        mediaApiReady: Boolean(window.__AGY_MEDIA_API__ && window.__AGY_MEDIA_API__.baseUrl),
        nativePluginApiReady: Boolean(window.__AGY_MEDIA_API__ && window.__AGY_MEDIA_API__.nativePluginApi === true),
        studioLazySplit: typeof window.agyLoadStudio === 'function',
        studioReady: typeof window.__ANTIGRAVITY_OPEN_THEME_MODAL__ === 'function' && (
            Boolean(window.__AGY_STUDIO_LOADED__) ||
            Boolean(window.__AGY_RUNTIME__ && window.__AGY_RUNTIME__.mod && window.__AGY_RUNTIME__.mod.studio) ||
            typeof window.agyLoadStudio === 'function' ||
            !window.__AGY_RUNTIME__
        ),
        fxActive: Boolean(fxCanvas || fxAurora),
        companionActive: Boolean(compRoot),
    };
})()`;

async function checkLayer5DomHealth(pages) {
    const layer = msg('5. Live DOM Health', '5. Sức khỏe DOM');
    if (!pages || pages.length === 0) {
        return {
            layer,
            status: 'FAIL',
            detail: msg(
                'Skipped because no CDP page targets were reachable in Layer 3.',
                'Bỏ qua vì không kết nối được cửa sổ CDP ở tầng 3.'
            ),
            fix: msg(
                'Resolve Layer 3 first so doctor can inspect live Antigravity selectors.',
                'Xử lý tầng 3 trước để doctor có thể kiểm tra DOM trực tiếp của Antigravity.'
            ),
        };
    }

    const reports = [];
    for (const page of pages) {
        try {
            const check = await evaluatePage(page.webSocketDebuggerUrl, WORKBENCH_VERIFY_EXPR);
            if (!check || !check.ok) continue;
            const r = await evaluatePage(page.webSocketDebuggerUrl, DOM_HEALTH_EXPR);
            if (r) reports.push(r);
        } catch (_) {}
    }

    if (reports.length === 0) {
        return {
            layer,
            status: 'FAIL',
            detail: msg(
                'Failed to evaluate DOM health over CDP WebSocket.',
                'Không thể kiểm tra DOM qua CDP WebSocket.'
            ),
            fix: msg(
                'Confirm Antigravity is responsive and re-run node scripts/doctor.js.',
                'Đảm bảo Antigravity đang phản hồi và chạy lại node scripts/doctor.js.'
            ),
        };
    }

    const themed = reports.filter((r) => r.themeActive);
    if (themed.length === 0) {
        return {
            layer,
            status: 'FAIL',
            detail: msg(
                `0/${reports.length} page(s) have #antigravity-custom-theme-active injected.`,
                `0/${reports.length} cửa sổ đã được nhúng #antigravity-custom-theme-active.`
            ),
            fix: msg(
                'Ensure daemon is running and dist/theme_payload.js is built (node scripts/build_payload.mjs).',
                'Đảm bảo daemon đang chạy và đã build dist/theme_payload.js (node scripts/build_payload.mjs).'
            ),
        };
    }

    if (themed.some((r) => r.hasLiveBlurRule)) {
        return {
            layer,
            status: 'FAIL',
            detail: msg(
                'Zero-Live-Blur violation: backdrop-filter blur detected on .agy-shell or scroller.',
                'Vi phạm Zero-Live-Blur: phát hiện backdrop-filter blur trên .agy-shell hoặc vùng cuộn.'
            ),
            fix: msg(
                'Rebuild clean payload from engine/ (node scripts/build_payload.mjs) and avoid live CSS blur.',
                'Build lại payload sạch từ engine/ (node scripts/build_payload.mjs) và tránh dùng CSS live blur.'
            ),
        };
    }

    const primary = themed.find((r) => r.shellFound) || themed[0];
    const issues = [];
    if (!primary.shellFound) issues.push(msg('.agy-shell missing', 'thiếu .agy-shell'));
    if (primary.settingsAnchorFound && !primary.sidebarTriggerFound) {
        issues.push(
            msg(
                '#agy-custom-theme-sidebar-btn missing near [data-testid="settings-button"]',
                'thiếu nút #agy-custom-theme-sidebar-btn gần [data-testid="settings-button"]'
            )
        );
    }
    if (!primary.mediaApiReady) {
        issues.push(
            msg(
                '__AGY_MEDIA_API__ not injected (restart daemon for v3.0)',
                'chưa nhúng __AGY_MEDIA_API__ (khởi động lại daemon v3.0)'
            )
        );
    } else if (!primary.nativePluginApiReady) {
        issues.push(
            msg(
                '__AGY_MEDIA_API__.nativePluginApi not enabled (restart daemon for v3.0)',
                'chưa bật __AGY_MEDIA_API__.nativePluginApi (khởi động lại daemon v3.0)'
            )
        );
    }
    if (!primary.studioReady) {
        issues.push(
            msg(
                'Studio lazy loader (agyLoadStudio) not bound (restart daemon for v3.0)',
                'chưa đăng ký agyLoadStudio cho Split-Bundle (khởi động lại daemon v3.0)'
            )
        );
    }

    if (issues.length > 0) {
        return {
            layer,
            status: 'WARN',
            detail: msg(
                `Theme "${primary.activeTheme || 'default'}" active, zero live blur, but: ${issues.join('; ')}.`,
                `Theme "${primary.activeTheme || 'default'}" đang bật, không live blur, nhưng: ${issues.join('; ')}.`
            ),
            fix: msg(
                'Restart daemon & rebuild payload (node scripts/build_payload.mjs) so v3.0 runtime & agyLoadStudio reload.',
                'Khởi động lại daemon và build lại payload (node scripts/build_payload.mjs) để nạp runtime v3.0 & agyLoadStudio.'
            ),
        };
    }

    return {
        layer,
        status: 'PASS',
        detail: msg(
            `Theme "${primary.activeTheme || 'default'}" active on ${themed.length}/${reports.length} page(s), Zero Live Blur OK, Sidebar Trigger OK, Media API OK, FX=${primary.fxActive ? 'on' : 'off'}, Companion=${primary.companionActive ? 'on' : 'off'}.`,
            `Theme "${primary.activeTheme || 'default'}" hoạt động trên ${themed.length}/${reports.length} cửa sổ, Zero Live Blur OK, Nút Sidebar OK, Media API OK, FX=${primary.fxActive ? 'bật' : 'tắt'}, Companion=${primary.companionActive ? 'bật' : 'tắt'}.`
        ),
        fix: '',
    };
}

function padRight(str, width) {
    const s = String(str);
    return s.length >= width ? s : s + ' '.repeat(width - s.length);
}

function printTable(results) {
    console.log('');
    console.log(
        msg(
            'Antigravity Custom Theme v3.0 — Doctor Health Check',
            'Antigravity Custom Theme v3.0 — Kiểm Tra Sức Khỏe (Doctor)'
        )
    );
    console.log('='.repeat(78));
    for (const r of results) {
        const badge = `[${r.status}]`;
        console.log(`${padRight(badge, 7)} ${padRight(r.layer, 22)} ${r.detail}`);
        if (r.fix) {
            console.log(`        -> ${msg('Fix', 'Khắc phục')}: ${r.fix}`);
        }
    }
    console.log('='.repeat(78));
    const fails = results.filter((r) => r.status === 'FAIL').length;
    const warns = results.filter((r) => r.status === 'WARN').length;
    const passes = results.filter((r) => r.status === 'PASS').length;
    console.log(
        msg(
            `Summary: ${passes} PASS, ${warns} WARN, ${fails} FAIL`,
            `Tổng kết: ${passes} PASS, ${warns} WARN, ${fails} FAIL`
        )
    );
    console.log('');
}

async function main() {
    const asJson = process.argv.includes('--json');
    const results = [];
    results.push(checkLayer1NodePayload());
    results.push(checkLayer2ProcessAndFlags());
    const layer3 = await checkLayer3CdpPort();
    results.push(layer3.result);
    results.push(checkLayer4DaemonHealth());
    results.push(await checkLayer5DomHealth(layer3.pages));

    if (asJson) {
        console.log(JSON.stringify(results, null, 2));
    } else {
        printTable(results);
    }

    const hasFail = results.some((r) => r.status === 'FAIL');
    process.exit(hasFail ? 1 : 0);
}

main().catch((err) => {
    console.error(`[doctor] ${msg('Unexpected error', 'Lỗi không mong muốn')}: ${err.message}`);
    process.exit(1);
});
