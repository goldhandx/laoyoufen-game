#!/usr/bin/env python3
"""
Package 《老友，别催了！》 into:
1. release/老友别催了-双击直接玩.html  (Zero-dependency single-file HTML with WebP-inlined art & music)
2. release/老友别催了-好友分享包/     (Folder with standalone HTML + Mac/Windows one-click launchers)
3. release/老友别催了-好友分享包.zip  (Ready-to-send zip archive for friends)
"""

import base64
import json
import os
import re
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path

ROOT = Path("/Users/goldhandx/game")
IMG_DIR = ROOT / "assets" / "img"
RELEASE_DIR = ROOT / "release"
BUNDLE_NAME = "老友别催了-好友分享包"
STANDALONE_NAME = "老友别催了-双击直接玩.html"


def encode_image_webp_data_uri(img_path: Path) -> str:
    """Compress JPG/PNG to crisp WebP (preserving full alpha) and return data URI."""
    is_png = img_path.suffix.lower() == ".png"
    with tempfile.NamedTemporaryFile(suffix=".webp", delete=False) as tmp:
        tmp_path = Path(tmp.name)
    try:
        cmd = [
            "ffmpeg",
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(img_path),
            "-c:v",
            "libwebp",
            "-quality",
            "86" if is_png else "82",
            "-compression_level",
            "6",
            str(tmp_path),
        ]
        subprocess.run(cmd, check=True)
        raw = tmp_path.read_bytes()
        mime = "image/webp"
    except Exception:
        raw = img_path.read_bytes()
        mime = "image/png" if is_png else "image/jpeg"
    finally:
        if tmp_path.exists():
            tmp_path.unlink()
    b64 = base64.b64encode(raw).decode("ascii")
    return f"data:{mime};base64,{b64}"


def build():
    RELEASE_DIR.mkdir(parents=True, exist_ok=True)
    bundle_dir = RELEASE_DIR / BUNDLE_NAME
    if bundle_dir.exists():
        shutil.rmtree(bundle_dir)
    bundle_dir.mkdir(parents=True)

    # 1. Encode all 10 images once
    asset_map = {}
    for p in sorted(IMG_DIR.iterdir()):
        if p.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}:
            rel = f"assets/img/{p.name}"
            asset_map[rel] = encode_image_webp_data_uri(p)
            print(f"Packed {rel} -> {len(asset_map[rel]) // 1024} KB (base64)")

    # 2. Load HTML, CSS, JS
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    css = (ROOT / "css" / "style.css").read_text(encoding="utf-8")
    audio_js = (ROOT / "js" / "audio.js").read_text(encoding="utf-8")
    data_js = (ROOT / "js" / "data.js").read_text(encoding="utf-8")
    game_js = (ROOT / "js" / "game.js").read_text(encoding="utf-8")

    # 3. Inline the 2 CSS background images directly (each appears only once)
    for rel, uri in asset_map.items():
        css = css.replace(f"url('../{rel}')", f"url('{uri}')")
        css = css.replace(f'url("../{rel}")', f'url("{uri}")')

    # 4. Inline cover_art directly on its single <img> (so even JS-blocked iOS QuickLook previews look crisp!),
    #    and use data-asset hydration for repeated character/dish sprites so zero base64 is duplicated!
    cover_key = "assets/img/cover_art.jpg"
    html = html.replace(f'src="{cover_key}"', f'src="{asset_map[cover_key]}"')
    html = re.sub(
        r'src="(assets/img/[^"]+)"',
        r'src="" data-asset="\1"',
        html,
    )

    # 5. Rewrite JS asset path literals in a single non-overlapping regex pass
    def rewrite_js_assets(code: str) -> str:
        # First handle HTML img src attributes inside JS template strings
        code = re.sub(
            r'src="(assets/img/[^"]+)"',
            lambda m: f"src=\"${{window.__PACKED_ASSETS['{m.group(1)}']}}\"",
            code,
        )
        # Then handle standalone JS string literals 'assets/img/...' or "assets/img/..."
        # skipping anything already inside window.__PACKED_ASSETS['...']
        code = re.sub(
            r"(?<!__PACKED_ASSETS\[)(['\"])(assets/img/[^'\"]+)\1",
            lambda m: f"window.__PACKED_ASSETS['{m.group(2)}']",
            code,
        )
        return code

    data_js = rewrite_js_assets(data_js)
    game_js = rewrite_js_assets(game_js)

    # Only put sprites needed by JS/HTML hydration into __PACKED_ASSETS (skip bg_* & cover_art already inlined!)
    js_assets = {
        k: v
        for k, v in asset_map.items()
        if not k.endswith(("bg_kitchen_station.jpg", "bg_front_hall.jpg", "cover_art.jpg"))
    }

    hydrator_js = (
        "window.__PACKED_ASSETS = "
        + json.dumps(js_assets, ensure_ascii=False)
        + ";\n"
        + "document.querySelectorAll('img[data-asset]').forEach(function(el){\n"
        + "  var key = el.getAttribute('data-asset');\n"
        + "  if (window.__PACKED_ASSETS[key]) el.src = window.__PACKED_ASSETS[key];\n"
        + "});\n"
    )

    # 6. Assemble single self-contained HTML
    html = html.replace(
        '<link rel="stylesheet" href="css/style.css" />',
        f"<style>\n{css}\n</style>",
    )
    script_bundle = (
        "<script>\n"
        + hydrator_js
        + "\n// --- audio.js ---\n"
        + audio_js
        + "\n// --- data.js ---\n"
        + data_js
        + "\n// --- game.js ---\n"
        + game_js
        + "\n</script>"
    )
    html = html.replace(
        '  <script src="js/audio.js"></script>\n  <script src="js/data.js"></script>\n  <script src="js/game.js"></script>',
        script_bundle,
    )

    standalone_path = RELEASE_DIR / STANDALONE_NAME
    standalone_path.write_text(html, encoding="utf-8")
    shutil.copy2(standalone_path, bundle_dir / STANDALONE_NAME)
    # Also publish single-file WebP bundle to docs/index.html for ultra-fast GitHub Pages loading!
    docs_dir = ROOT / "docs"
    docs_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy2(standalone_path, docs_dir / "index.html")
    print(f"Built standalone HTML: {standalone_path} ({standalone_path.stat().st_size / 1024 / 1024:.2f} MB)")
    print(f"Updated GitHub Pages entry: {docs_dir / 'index.html'}")

    # 7. Create super convenient Mac & Windows one-click launch buttons
    mac_cmd = (
        "#!/bin/bash\n"
        'DIR="$(cd "$(dirname "$0")" && pwd)"\n'
        f'open "$DIR/{STANDALONE_NAME}"\n'
    )
    mac_launcher = bundle_dir / "点我启动游戏(Mac).command"
    mac_launcher.write_text(mac_cmd, encoding="utf-8")
    os.chmod(mac_launcher, 0o755)

    # Also place a convenient Mac & Windows launcher in project root pointing to release standalone or index.html
    root_mac = ROOT / "点我启动游戏(Mac).command"
    root_mac.write_text(
        "#!/bin/bash\n"
        'DIR="$(cd "$(dirname "$0")" && pwd)"\n'
        'open "$DIR/index.html"\n',
        encoding="utf-8",
    )
    os.chmod(root_mac, 0o755)

    win_bat = (
        "@echo off\r\n"
        "chcp 65001 >nul\r\n"
        f'start "" "%~dp0{STANDALONE_NAME}"\r\n'
    )
    win_launcher = bundle_dir / "点我启动游戏(Windows).bat"
    win_launcher.write_bytes(win_bat.encode("utf-8"))

    root_win = ROOT / "点我启动游戏(Windows).bat"
    root_win.write_bytes(
        "@echo off\r\nchcp 65001 >nul\r\nstart \"\" \"%~dp0index.html\"\r\n".encode("utf-8")
    )

    readme_txt = (
        "=========================================\n"
        "   《老友，别催了！》— 阿琪的老友粉前厅大作战\n"
        "=========================================\n\n"
        "【怎么玩？超简单 1 秒开局】\n"
        f"1. 最推荐：直接双击【{STANDALONE_NAME}】，会自动用浏览器打开游戏！\n"
        "2. 也可以点击对应系统的快捷启动按钮：\n"
        "   - 苹果电脑 (Mac)：双击【点我启动游戏(Mac).command】\n"
        "   - 微软电脑 (Windows)：双击【点我启动游戏(Windows).bat】\n\n"
        "【操作小提示】\n"
        "- 进入画面后点击任意位置即可响起动感背景音乐！\n"
        "- 按「空格键」或屏幕左右橙色/绿色按钮，在【打包台】和【前厅】之间快速切换。\n"
        "- 打包最后一步记得「按住不放」压紧封盖，松手太早会漏汤哦！\n"
        "- 建议使用 Chrome / Safari / Edge 浏览器横屏游玩，体验最佳！\n"
    )
    (bundle_dir / "怎么玩-先看我.txt").write_text(readme_txt, encoding="utf-8")

    # 8. Zip the shareable bundle cleanly (preserving executable bit on .command!)
    zip_path = RELEASE_DIR / f"{BUNDLE_NAME}.zip"
    if zip_path.exists():
        zip_path.unlink()
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for file_path in sorted(bundle_dir.rglob("*")):
            if file_path.is_file():
                arcname = f"{BUNDLE_NAME}/{file_path.relative_to(bundle_dir)}"
                info = zipfile.ZipInfo.from_file(file_path, arcname)
                if file_path.suffix == ".command":
                    info.external_attr = 0o100755 << 16
                zf.writestr(info, file_path.read_bytes())

    print(f"Built share ZIP: {zip_path} ({zip_path.stat().st_size / 1024 / 1024:.2f} MB)")


if __name__ == "__main__":
    build()
