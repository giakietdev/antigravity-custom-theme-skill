#!/usr/bin/env python3
"""
Compile themes/themes.json + engine modules for Antigravity Custom Theme v3.0.
Default Split-Bundle mode:
  - BOOT_MODULES (8 modules)   -> dist/theme_payload.js (< 320 KB)
  - STUDIO_MODULES (on-demand) -> dist/studio_payload.js (< 260 KB)
Standalone mode (--single-bundle / --inline-assets):
  - Merges all modules into a single-IIFE dist/theme_payload.js for DevTools Console pasting.
"""

from __future__ import annotations

import argparse
import base64
import io
import json
import mimetypes
import os
import re
import secrets
import sys
import time
import urllib.parse
from pathlib import Path

ASSET_KEYS = ("wallpaper", "sticker", "cornerSvg", "userAvatar", "agentAvatar")
AVATAR_KEYS = {"userAvatar", "agentAvatar"}
AVATAR_MAX_DIM = 256
DEFAULT_MAX_DIM = 2560
WEBP_QUALITY = 88
SAFE_THEME_RASTER_RE = re.compile(r"^[a-zA-Z0-9._-]{1,120}\.(webp|png|jpg|jpeg|gif|avif)$")

BOOT_MODULES = (
    "i18n.js",
    "palette.js",
    "host_bridge.js",
    "char_builder.js",
    "fx_ambient.js",
    "pixel_companions.js",
    "companion.js",
    "core.js",
)
STUDIO_MODULES = (
    "native_editor.js",
    "studio.js",
)
OPTIONAL_STUDIO_MODULES = {"native_editor.js"}
MODULE_ORDER = (
    "i18n.js",
    "palette.js",
    "host_bridge.js",
    "char_builder.js",
    "fx_ambient.js",
    "pixel_companions.js",
    "companion.js",
    "native_editor.js",
    "studio.js",
    "core.js",
)


def encode_svg(svg_path: Path) -> str:
    svg_text = svg_path.read_text(encoding="utf-8")
    return "data:image/svg+xml," + urllib.parse.quote(svg_text, safe="")


def encode_raster(img_path: Path, max_dim: int) -> str:
    try:
        from PIL import Image, ImageOps
    except ImportError:
        raw = img_path.read_bytes()
        mime, _ = mimetypes.guess_type(str(img_path))
        if not mime:
            mime = "image/png"
        if len(raw) > 2 * 1024 * 1024:
            print(
                f"[build_payload] Warning: Pillow not installed; embedding raw {img_path.name} "
                f"({len(raw) // 1024} KB). Install Pillow to auto-compress to 2K WebP.",
                file=sys.stderr,
            )
        return f"data:{mime};base64,{base64.b64encode(raw).decode('ascii')}"

    with Image.open(img_path) as img:
        img = ImageOps.exif_transpose(img)
        has_alpha = img.mode in ("RGBA", "LA", "PA") or (
            img.mode == "P" and "transparency" in img.info
        )
        img = img.convert("RGBA" if has_alpha else "RGB")

        w, h = img.size
        longest = max(w, h)
        if max_dim > 0 and longest > max_dim:
            scale = max_dim / float(longest)
            new_size = (max(1, int(round(w * scale))), max(1, int(round(h * scale))))
            resample = getattr(getattr(Image, "Resampling", Image), "LANCZOS")
            img = img.resize(new_size, resample)

        # Keep existing small WebP bytes untouched if already within budget and not resized.
        if img_path.suffix.lower() == ".webp" and longest <= max_dim:
            raw = img_path.read_bytes()
            if len(raw) <= 1.2 * 1024 * 1024:
                return f"data:image/webp;base64,{base64.b64encode(raw).decode('ascii')}"

        buf = io.BytesIO()
        img.save(buf, format="WEBP", quality=WEBP_QUALITY, method=4)
        encoded = base64.b64encode(buf.getvalue()).decode("ascii")
        return f"data:image/webp;base64,{encoded}"


def _norm_dir(path: Path) -> str:
    resolved = str(path.resolve())
    return resolved.lower() if os.name == "nt" else resolved


def resolve_asset_value(
    value: object,
    themes_dir: Path,
    max_dim: int,
    inline_assets: bool = False,
) -> object:
    if not isinstance(value, str):
        return value
    trimmed = value.strip()
    if (
        not trimmed
        or trimmed.startswith("data:")
        or trimmed.startswith("http://")
        or trimmed.startswith("https://")
        or trimmed.startswith("theme-asset://")
    ):
        return trimmed

    asset_path = Path(trimmed)
    if not asset_path.is_absolute():
        asset_path = (themes_dir / asset_path).resolve()
    if not asset_path.is_file():
        raise FileNotFoundError(f"Theme asset not found: {trimmed} (resolved: {asset_path})")

    if asset_path.suffix.lower() == ".svg":
        return encode_svg(asset_path)

    if not inline_assets:
        expected_dir = _norm_dir(themes_dir / "assets")
        actual_dir = _norm_dir(asset_path.parent)
        if actual_dir == expected_dir and SAFE_THEME_RASTER_RE.match(asset_path.name):
            return f"theme-asset://{asset_path.name}"

    return encode_raster(asset_path, max_dim)


def minify_js_safe(src: str) -> str:
    """State-machine safe JS whitespace/comment trimmer matching scripts/build_payload.mjs."""
    n = len(src)
    out: list[str] = []
    i = 0
    state = "code"  # 'code' | 'single' | 'double' | 'template'
    template_brace_stack: list[int] = []
    at_line_start = True

    while i < n:
        ch = src[i]
        nxt = src[i + 1] if i + 1 < n else ""

        if state == "single":
            out.append(ch)
            if ch == "\\" and i + 1 < n:
                out.append(src[i + 1])
                i += 2
                continue
            if ch in ("'", "\n"):
                state = "code"
            if ch == "\n":
                at_line_start = True
            i += 1
            continue

        if state == "double":
            out.append(ch)
            if ch == "\\" and i + 1 < n:
                out.append(src[i + 1])
                i += 2
                continue
            if ch in ('"', "\n"):
                state = "code"
            if ch == "\n":
                at_line_start = True
            i += 1
            continue

        if state == "template":
            if ch == "\\" and i + 1 < n:
                out.append(ch)
                out.append(src[i + 1])
                i += 2
                continue
            if ch == "`":
                out.append(ch)
                state = "code"
                i += 1
                continue
            if ch == "$" and nxt == "{":
                out.append("${")
                template_brace_stack.append(0)
                state = "code"
                i += 2
                continue
            out.append(ch)
            i += 1
            continue

        # state == 'code'
        if ch == "'":
            out.append(ch)
            state = "single"
            at_line_start = False
            i += 1
            continue
        if ch == '"':
            out.append(ch)
            state = "double"
            at_line_start = False
            i += 1
            continue
        if ch == "`":
            out.append(ch)
            state = "template"
            at_line_start = False
            i += 1
            continue

        if template_brace_stack:
            if ch == "{":
                template_brace_stack[-1] += 1
            elif ch == "}":
                if template_brace_stack[-1] == 0:
                    template_brace_stack.pop()
                    out.append("}")
                    state = "template"
                    i += 1
                    continue
                template_brace_stack[-1] -= 1

        if at_line_start and ch == "/" and nxt == "/":
            i += 2
            while i < n and src[i] != "\n":
                i += 1
            continue

        if ch == "/" and nxt == "*":
            prev_char = src[i - 1] if i > 0 else ""
            if prev_char not in ("[", "\\"):
                i += 2
                saw_newline = False
                while i < n and not (src[i] == "*" and (i + 1 < n and src[i + 1] == "/")):
                    if src[i] == "\n":
                        saw_newline = True
                    i += 1
                if i < n:
                    i += 2
                out.append("\n" if saw_newline else " ")
                if saw_newline:
                    at_line_start = True
                continue

        if ch == "\r":
            i += 1
            continue
        if ch == "\n":
            out.append("\n")
            at_line_start = True
            i += 1
            continue
        if at_line_start and ch in (" ", "\t"):
            i += 1
            continue

        at_line_start = False
        out.append(ch)
        i += 1

    cleaned: list[str] = []
    for line in "".join(out).split("\n"):
        if not line.strip():
            continue
        cleaned.append(line.rstrip(" \t"))
    return "\n".join(cleaned)


def _read_modules(
    engine_dir: Path,
    module_list: tuple[str, ...],
    minify: bool = True,
) -> tuple[int, int, list[str], list[str]]:
    raw_bytes = 0
    min_bytes = 0
    bodies: list[str] = []
    included: list[str] = []

    for mod_file in module_list:
        mod_path = engine_dir / mod_file
        if not mod_path.is_file():
            if mod_file in OPTIONAL_STUDIO_MODULES:
                continue
            raise FileNotFoundError(f"Engine module not found: {mod_path}")
        raw_src = mod_path.read_text(encoding="utf-8")
        raw_bytes += len(raw_src.encode("utf-8"))
        processed = minify_js_safe(raw_src) if minify else raw_src.replace("\r\n", "\n")
        min_bytes += len(processed.encode("utf-8"))
        bodies.append(processed)
        included.append(mod_file)

    return raw_bytes, min_bytes, bodies, included


def _atomic_write_text(target_path: Path, content: str) -> None:
    target_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = target_path.parent / f".{target_path.name}.{os.getpid()}.{secrets.token_hex(4)}.tmp"
    try:
        tmp_path.write_text(content, encoding="utf-8", newline="\n")
        os.replace(tmp_path, target_path)
    except Exception:
        try:
            if tmp_path.exists():
                tmp_path.unlink()
        except OSError:
            pass
        raise


def build_payload(
    themes_path: Path,
    engine_dir: Path,
    out_path: Path,
    max_dim: int,
    minify: bool = True,
    inline_assets: bool = False,
    studio_out_path: Path | None = None,
    single_bundle: bool | None = None,
) -> None:
    t0 = time.perf_counter()
    if not themes_path.is_file():
        raise FileNotFoundError(f"themes.json not found: {themes_path}")
    if engine_dir.is_file():
        engine_dir = engine_dir.parent
    if not engine_dir.is_dir():
        raise FileNotFoundError(f"engine directory not found: {engine_dir}")

    is_single = bool(inline_assets) if single_bundle is None else bool(single_bundle)
    resolved_studio_out = studio_out_path if studio_out_path is not None else out_path.parent / "studio_payload.js"

    themes_raw = json.loads(themes_path.read_text(encoding="utf-8"))
    if not isinstance(themes_raw, dict) or not themes_raw:
        raise ValueError("themes.json must be a non-empty JSON object keyed by theme name.")

    themes_dir = themes_path.parent
    resolved_themes: dict[str, dict] = {}
    for name, cfg in themes_raw.items():
        if not isinstance(cfg, dict):
            raise ValueError(f"Theme '{name}' must be a JSON object.")
        copied = dict(cfg)
        for key in ASSET_KEYS:
            if key in copied:
                target_dim = min(max_dim, AVATAR_MAX_DIM) if key in AVATAR_KEYS else max_dim
                copied[key] = resolve_asset_value(copied[key], themes_dir, target_dim, inline_assets=inline_assets)
        resolved_themes[name] = copied

    themes_json = json.dumps(resolved_themes, ensure_ascii=False, separators=(",", ":"))

    if is_single:
        raw_bytes, min_bytes, module_bodies, included = _read_modules(engine_dir, MODULE_ORDER, minify=minify)
        compiled = "\n".join(
            [
                "(() => {",
                f"const THEMES = {themes_json};",
                "const AGY = { THEMES, mod: {} };",
                "Object.defineProperty(window, '__AGY_RUNTIME__', { value: AGY, configurable: true, writable: true });",
                *module_bodies,
                "window.__AGY_STUDIO_LOADED__ = true;",
                "})();",
                "",
            ]
        )

        _atomic_write_text(out_path, compiled)

        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        size_kb = out_path.stat().st_size / 1024.0
        print(
            f"[build_payload.py] Built single-bundle {out_path} ({size_kb:.1f} KB, engine {raw_bytes / 1024.0:.1f}->{min_bytes / 1024.0:.1f} KB, {len(included)} modules) "
            f"in {elapsed_ms:.0f} ms with {len(resolved_themes)} theme(s): "
            + ", ".join(resolved_themes.keys())
        )
        return

    _, _, boot_bodies, boot_included = _read_modules(engine_dir, BOOT_MODULES, minify=minify)
    _, _, studio_bodies, studio_included = _read_modules(engine_dir, STUDIO_MODULES, minify=minify)

    boot_compiled = "\n".join(
        [
            "(() => {",
            f"const THEMES = {themes_json};",
            "const AGY = { THEMES, mod: {} };",
            "Object.defineProperty(window, '__AGY_RUNTIME__', { value: AGY, configurable: true, writable: true });",
            "window.__AGY_STUDIO_LOADED__ = false;",
            *boot_bodies,
            "})();",
            "",
        ]
    )
    studio_compiled = "\n".join(
        [
            "(() => {",
            "const AGY = window.__AGY_RUNTIME__;",
            "if (!AGY || !AGY.mod) return;",
            *studio_bodies,
            "window.__AGY_STUDIO_LOADED__ = true;",
            "})();",
            "",
        ]
    )

    _atomic_write_text(out_path, boot_compiled)
    _atomic_write_text(resolved_studio_out, studio_compiled)

    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    size_kb = out_path.stat().st_size / 1024.0
    studio_kb = resolved_studio_out.stat().st_size / 1024.0
    print(
        f"[build_payload.py] Built split-bundle {out_path} ({size_kb:.1f} KB, {len(boot_included)} boot modules) + "
        f"{resolved_studio_out} ({studio_kb:.1f} KB, {len(studio_included)} studio module(s)) "
        f"in {elapsed_ms:.0f} ms with {len(resolved_themes)} theme(s): "
        + ", ".join(resolved_themes.keys())
    )


def main() -> int:
    repo_root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(
        description="Compile themes.json + engine modules into split-bundle dist/{theme,studio}_payload.js (or --single-bundle)"
    )
    parser.add_argument("--themes", type=Path, default=repo_root / "themes" / "themes.json")
    parser.add_argument("--engine-dir", type=Path, default=repo_root / "engine")
    parser.add_argument("--engine", type=Path, default=None, help="Legacy alias for --engine-dir")
    parser.add_argument("--out", type=Path, default=repo_root / "dist" / "theme_payload.js")
    parser.add_argument("--studio-out", type=Path, default=None, help="Override studio payload output path")
    parser.add_argument("--max-dim", type=int, default=DEFAULT_MAX_DIM)
    parser.add_argument("--no-minify", action="store_true", help="Keep original comments and indentation")
    parser.add_argument("--single-bundle", action="store_true", help="Merge all boot + studio modules into a single IIFE file")
    parser.add_argument("--inline-assets", action="store_true", help="Base64-inline local raster theme assets (implies single-bundle)")
    args = parser.parse_args()

    engine_dir = args.engine if args.engine is not None else args.engine_dir
    build_payload(
        args.themes,
        engine_dir,
        args.out,
        args.max_dim,
        minify=not args.no_minify,
        inline_assets=args.inline_assets,
        studio_out_path=args.studio_out,
        single_bundle=True if (args.single_bundle or args.inline_assets) else False,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
