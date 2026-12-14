#!/usr/bin/env python3
"""
MF Viewer 配布用 ZIP パッケージ作成スクリプト

仕様:
- 事前に dev/build_viewer.py を実行して最新の viewer.html を生成（--skip-build で省略可）
- git ls-files (--cached --others --exclude-standard) により .gitignore 対象・.git/.jj を除外
- dev/ 配下および配布不要な隠しメタファイル（.gitignore 等）を除外
- macOS の NFD 濁点分離を防ぐためパスを NFC 正規化し、UTF-8 フラグ (Bit 11: 0x800) を
  付与して ZIP 圧縮することで macOS / Windows 双方での文字化けを防止
"""

from __future__ import annotations

import argparse
from datetime import datetime
from pathlib import Path
import re
import subprocess
import sys
import unicodedata
import zipfile


EXCLUDED_ROOT_FILES = {".gitignore"}
EXTRA_MAPPED_FILES = {"dev/libs/server-bridge.js": "server/server-bridge.js"}


def read_app_version(build_viewer_path: Path) -> str:
    text = build_viewer_path.read_text(encoding="utf-8")
    m = re.search(r'^APP_VERSION\s*=\s*["\']([^"\']+)["\']', text, re.MULTILINE)
    return m.group(1) if m else "0.0.0"


def list_non_ignored_files(repo_dir: Path) -> list[str]:
    res = subprocess.run(
        [
            "git",
            "-c",
            "core.quotepath=false",
            "ls-files",
            "--cached",
            "--others",
            "--exclude-standard",
            "-z",
        ],
        cwd=repo_dir,
        capture_output=True,
        check=True,
    )
    raw_items = res.stdout.split(b"\x00")
    paths: list[str] = []
    for item in raw_items:
        if not item:
            continue
        rel = item.decode("utf-8", errors="strict").replace("\\", "/")
        paths.append(rel)
    return sorted(set(paths))


def should_include(rel_path: str) -> bool:
    if rel_path in EXCLUDED_ROOT_FILES:
        return False
    if rel_path == "dev" or rel_path.startswith("dev/"):
        return False
    if rel_path == ".git" or rel_path.startswith(".git/"):
        return False
    if rel_path == ".jj" or rel_path.startswith(".jj/"):
        return False
    return True


def build_zip(repo_dir: Path, out_zip: Path, root_folder_name: str, files: list[str]) -> int:
    out_zip.parent.mkdir(parents=True, exist_ok=True)
    count = 0
    entries: list[tuple[str, str]] = [(rel, rel) for rel in files]
    for src_rel, dst_rel in EXTRA_MAPPED_FILES.items():
        if (repo_dir / src_rel).is_file():
            entries.append((src_rel, dst_rel))

    with zipfile.ZipFile(
        out_zip,
        mode="w",
        compression=zipfile.ZIP_DEFLATED,
        compresslevel=6,
    ) as zf:
        for src_rel, dst_rel in entries:
            src_path = repo_dir / src_rel
            if not src_path.is_file():
                continue

            # macOS (NFD) -> NFC 正規化し、Windows/macOS 共通で文字化けしない UTF-8 パスにする
            nfc_rel = unicodedata.normalize("NFC", dst_rel)
            arcname = f"{root_folder_name}/{nfc_rel}" if root_folder_name else nfc_rel

            st = src_path.stat()
            mtime = datetime.fromtimestamp(st.st_mtime)
            # ZIP 仕様の DOS 日時は 1980 年以降のみ表現可能
            date_time = (
                max(1980, mtime.year),
                mtime.month,
                mtime.day,
                mtime.hour,
                mtime.minute,
                mtime.second,
            )

            zinfo = zipfile.ZipInfo(filename=arcname, date_time=date_time)
            zinfo.compress_type = zipfile.ZIP_DEFLATED
            # パーミッションを保持しつつ、非 ASCII 文字を含む場合は UTF-8 フラグ (Bit 11) を明示
            zinfo.external_attr = (st.st_mode & 0xFFFF) << 16
            if not arcname.isascii():
                zinfo.flag_bits |= 0x800

            zf.writestr(zinfo, src_path.read_bytes())
            count += 1
    return count


def main() -> int:
    dev_dir = Path(__file__).resolve().parent
    repo_dir = dev_dir.parent
    build_viewer_path = dev_dir / "build_viewer.py"
    version = read_app_version(build_viewer_path)

    parser = argparse.ArgumentParser(
        description="MF Viewer の配布用 ZIP パッケージを作成します。"
    )
    parser.add_argument(
        "-o",
        "--output",
        type=Path,
        default=repo_dir / "dist" / f"mf-viewer-v{version}.zip",
        help="出力先 ZIP ファイルパス（既定: dist/mf-viewer-v<version>.zip）",
    )
    parser.add_argument(
        "--skip-build",
        action="store_true",
        help="事前の viewer.html 再ビルドをスキップします",
    )
    parser.add_argument(
        "--no-root-dir",
        action="store_true",
        help="ZIP 内のトップディレクトリ (mf-viewer-v<version>/) を付けずに格納します",
    )
    args = parser.parse_args()

    if not args.skip_build:
        subprocess.run([sys.executable, str(build_viewer_path)], cwd=repo_dir, check=True)

    all_paths = list_non_ignored_files(repo_dir)
    target_files = [p for p in all_paths if should_include(p)]

    out_zip = args.output if args.output.is_absolute() else (repo_dir / args.output)
    root_folder = "" if args.no_root_dir else f"mf-viewer-v{version}"
    count = build_zip(repo_dir, out_zip, root_folder, target_files)

    print(
        f"Created {out_zip} ({out_zip.stat().st_size:,} bytes, {count} files, root='{root_folder or '.'}')"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
