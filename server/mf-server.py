#!/usr/bin/env python3
import argparse
import hmac
import json
import os
import re
import secrets
import sys
from http import HTTPStatus
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Dict, List, Optional
from urllib.parse import parse_qs, urlparse

SKIP_DIRS = {".git", ".jj", "node_modules", "__pycache__", ".venv", ".mypy_cache", ".pytest_cache"}
VCS_ALLOWED_EXACT = {".git", ".git/HEAD", ".git/packed-refs", ".git/refs", ".git/objects", ".jj"}
VCS_ALLOWED_PREFIXES = (".git/refs/", ".git/objects/")


def is_vcs_allowed(rel_posix: str) -> bool:
    norm = rel_posix.strip("/")
    return norm in VCS_ALLOWED_EXACT or norm.startswith(VCS_ALLOWED_PREFIXES)


def resolve_safe_path(root_real: Path, rel_path: str) -> Optional[Path]:
    clean = rel_path.replace("\\", "/").lstrip("/")
    if not clean:
        return root_real
    candidate = Path(os.path.realpath(root_real / clean))
    try:
        candidate.relative_to(root_real)
    except ValueError:
        return None
    return candidate


def make_handler(root_real: Path, viewer_path: Path, bridge_path: Path, token: str, server_name: str, guide_path: Optional[Path] = None):
    class MfServeHandler(BaseHTTPRequestHandler):
        server_version = "MFViewerServe/1.0"

        def log_message(self, format, *args):
            pass

        def _check_origin_and_host(self) -> bool:
            host = self.headers.get("Host", "")
            port = self.server.server_port
            if host and host not in {f"127.0.0.1:{port}", f"localhost:{port}"}:
                self.send_error(HTTPStatus.FORBIDDEN, "Forbidden host")
                return False
            origin = self.headers.get("Origin")
            if origin and origin not in {f"http://127.0.0.1:{port}", f"http://localhost:{port}"}:
                self.send_error(HTTPStatus.FORBIDDEN, "Forbidden origin")
                return False
            return True

        def _is_token_valid(self, qs: Dict[str, List[str]]) -> bool:
            cookie_tok = ""
            raw_cookie = self.headers.get("Cookie", "")
            if raw_cookie:
                c = SimpleCookie()
                try:
                    c.load(raw_cookie)
                    if "mf_token" in c:
                        cookie_tok = c["mf_token"].value
                except Exception:
                    pass
            supplied = self.headers.get("X-MF-Token", "") or (qs.get("token") or [""])[0] or cookie_tok
            return bool(supplied and hmac.compare_digest(supplied, token))

        def _check_token(self, qs: Dict[str, List[str]]) -> bool:
            if not self._is_token_valid(qs):
                self.send_error(HTTPStatus.FORBIDDEN, "Invalid or missing token")
                return False
            return True

        def _send_json(self, obj, status=HTTPStatus.OK):
            body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(body)

        def _send_bytes(self, data: bytes, content_type: str, extra_headers: Optional[List[tuple]] = None):
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            if extra_headers:
                for k, v in extra_headers:
                    self.send_header(k, v)
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            if not self._check_origin_and_host():
                return
            parsed = urlparse(self.path)
            qs = parse_qs(parsed.query)
            route = parsed.path

            if route in ("/", "/viewer.html"):
                if not self._is_token_valid(qs):
                    login_html = (
                        "<!DOCTYPE html><html lang='ja'><head><meta charset='UTF-8'>"
                        "<title>MF Viewer - Token Required</title>"
                        "<style>body{font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0;"
                        "display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;}"
                        ".card{background:#1e293b;border:1px solid #334155;border-radius:12px;padding:24px;max-width:420px;width:90%;}"
                        "h2{margin:0 0 10px;font-size:18px;}p{margin:0 0 14px;font-size:13px;color:#94a3b8;line-height:1.5;}"
                        "input{width:100%;box-sizing:border-box;padding:9px 10px;border-radius:6px;border:1px solid #475569;"
                        "background:#0f172a;color:#f8fafc;font-size:13px;margin-bottom:10px;}"
                        "button{width:100%;padding:9px 12px;border:none;border-radius:6px;background:#2563eb;color:#fff;"
                        "font-size:13px;font-weight:600;cursor:pointer;}button:hover{background:#1d4ed8;}</style></head>"
                        "<body><div class='card'><h2>🔒 MF Viewer 認証</h2>"
                        "<p>サーバー起動時のターミナルに表示された <code>Token</code> を入力するか、<code>/?token=...</code> 付き URL を開いてください。</p>"
                        "<form method='GET' action='/'><input name='token' placeholder='Token を貼り付け' autofocus required>"
                        "<button type='submit'>開く</button></form></div></body></html>"
                    )
                    self._send_bytes(login_html.encode("utf-8"), "text/html; charset=utf-8")
                    return
                if not viewer_path.is_file():
                    self.send_error(HTTPStatus.NOT_FOUND, "viewer.html not found")
                    return
                html = viewer_path.read_text(encoding="utf-8")
                html = re.sub(
                    r'<meta\s+http-equiv="Content-Security-Policy"\s+content="[^"]*">',
                    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\' \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob: https: http:; font-src data:; frame-src blob: data:; object-src blob: data:; connect-src \'self\'; base-uri \'none\'; form-action \'none\';">',
                    html,
                    count=1,
                )
                tag = f'<script src="/mf-server-bridge.js?token={token}"></script>\n</body>'
                idx = html.rfind("</body>")
                html = (html[:idx] + tag + html[idx + 7:]) if idx != -1 else (html + "\n" + tag)
                cookie_hdr = [("Set-Cookie", f"mf_token={token}; HttpOnly; SameSite=Strict; Path=/")]
                self._send_bytes(html.encode("utf-8"), "text/html; charset=utf-8", cookie_hdr)
                return

            if route == "/mf-server-bridge.js":
                if not self._check_token(qs):
                    return
                if not bridge_path.is_file():
                    self.send_error(HTTPStatus.NOT_FOUND, "server-bridge.js not found")
                    return
                self._send_bytes(bridge_path.read_bytes(), "application/javascript; charset=utf-8")
                return

            if not self._check_token(qs):
                return

            if route == "/api/health":
                self._send_json({
                    "ok": True,
                    "mode": "mf-serve",
                    "rootName": root_real.name,
                    "serverName": server_name,
                    "hasGuide": bool(guide_path and guide_path.is_file()),
                })
                return

            if route == "/api/guide":
                if not guide_path or not guide_path.is_file():
                    self.send_error(HTTPStatus.NOT_FOUND, "Guide not found")
                    return
                self._send_bytes(guide_path.read_bytes(), "application/octet-stream")
                return

            if route == "/api/browse":
                sub = (qs.get("dir") or [""])[0].strip("/")
                target_dir = resolve_safe_path(root_real, sub) if sub else root_real
                if not target_dir or not target_dir.is_dir():
                    self.send_error(HTTPStatus.NOT_FOUND, "Directory not found")
                    return
                dirs = []
                files = []
                for ent in sorted(target_dir.iterdir(), key=lambda p: p.name.lower()):
                    if ent.name in SKIP_DIRS or ent.name.startswith(".git") or ent.name == ".jj":
                        continue
                    if ent.is_symlink():
                        try:
                            Path(os.path.realpath(ent)).relative_to(root_real)
                        except ValueError:
                            continue
                    rel_p = ent.relative_to(root_real).as_posix()
                    if ent.is_dir():
                        dirs.append({"name": ent.name, "path": rel_p})
                    elif ent.is_file():
                        try:
                            st = ent.stat()
                            files.append({"name": ent.name, "path": rel_p, "size": st.st_size, "lastModified": int(st.st_mtime * 1000)})
                        except OSError:
                            pass
                self._send_json({
                    "rootName": root_real.name,
                    "dir": "" if target_dir == root_real else target_dir.relative_to(root_real).as_posix(),
                    "dirs": dirs,
                    "files": files
                })
                return

            if route == "/api/tree":
                sub = (qs.get("sub") or [""])[0].strip("/")
                base_dir = resolve_safe_path(root_real, sub) if sub else root_real
                if not base_dir or not base_dir.is_dir():
                    self.send_error(HTTPStatus.NOT_FOUND, "Directory not found")
                    return
                files = []
                for dirpath, dirnames, filenames in os.walk(base_dir, followlinks=False):
                    dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS and not d.startswith(".git"))
                    rel_dir = Path(dirpath).relative_to(base_dir)
                    for fname in sorted(filenames):
                        fpath = Path(dirpath) / fname
                        if fpath.is_symlink():
                            try:
                                Path(os.path.realpath(fpath)).relative_to(root_real)
                            except ValueError:
                                continue
                        try:
                            st = fpath.stat()
                        except OSError:
                            continue
                        rel_posix = (rel_dir / fname).as_posix() if str(rel_dir) != "." else fname
                        files.append({"path": rel_posix, "size": st.st_size, "lastModified": int(st.st_mtime * 1000)})
                dir_name = root_real.name if not sub else base_dir.name
                self._send_json({"rootName": dir_name, "sub": sub, "files": files})
                return

            if route == "/api/file":
                rel = (qs.get("path") or [""])[0]
                if not rel or rel.startswith(".git") or rel.startswith(".jj"):
                    self.send_error(HTTPStatus.FORBIDDEN, "Access denied")
                    return
                target = resolve_safe_path(root_real, rel)
                if not target or not target.is_file():
                    self.send_error(HTTPStatus.NOT_FOUND, "File not found")
                    return
                head_param = (qs.get("head") or [""])[0]
                if head_param.isdigit():
                    with target.open("rb") as f:
                        data = f.read(min(int(head_param), 65536))
                else:
                    data = target.read_bytes()
                self._send_bytes(data, "application/octet-stream")
                return

            if route == "/api/vcs/stat":
                rel = (qs.get("path") or [""])[0].strip("/")
                if not is_vcs_allowed(rel):
                    self.send_error(HTTPStatus.FORBIDDEN, "VCS path not allowed")
                    return
                target = resolve_safe_path(root_real, rel)
                if not target or not target.exists():
                    self._send_json({"exists": False})
                    return
                if target.is_dir():
                    self._send_json({"exists": True, "kind": "directory"})
                    return
                st = target.stat()
                self._send_json({"exists": True, "kind": "file", "size": st.st_size, "lastModified": int(st.st_mtime * 1000)})
                return

            if route == "/api/vcs/list":
                rel = (qs.get("dir") or [""])[0].strip("/")
                if not is_vcs_allowed(rel):
                    self.send_error(HTTPStatus.FORBIDDEN, "VCS path not allowed")
                    return
                target = resolve_safe_path(root_real, rel)
                if not target or not target.is_dir():
                    self._send_json({"entries": []})
                    return
                entries = [
                    {"name": ent.name, "kind": "directory" if ent.is_dir() else "file"}
                    for ent in sorted(target.iterdir(), key=lambda p: p.name)
                    if is_vcs_allowed(f"{rel}/{ent.name}")
                ]
                self._send_json({"entries": entries})
                return

            if route == "/api/vcs/file":
                rel = (qs.get("path") or [""])[0].strip("/")
                if not is_vcs_allowed(rel):
                    self.send_error(HTTPStatus.FORBIDDEN, "VCS path not allowed")
                    return
                target = resolve_safe_path(root_real, rel)
                if not target or not target.is_file():
                    self.send_error(HTTPStatus.NOT_FOUND, "VCS file not found")
                    return
                self._send_bytes(target.read_bytes(), "application/octet-stream")
                return

            self.send_error(HTTPStatus.NOT_FOUND, "Not found")

    return MfServeHandler


def main():
    script_dir = Path(__file__).resolve().parent
    default_bridge = script_dir / "server-bridge.js"
    if not default_bridge.is_file():
        default_bridge = script_dir.parent / "dev" / "libs" / "server-bridge.js"
    parser = argparse.ArgumentParser(description="MF Viewer 読み取り専用リモートブリッジサーバー")
    parser.add_argument("root", nargs="?", default=".", help="公開するフォルダ（デフォルト: .）")
    parser.add_argument("--name", required=True, help="メニューバーに表示するサーバー名（必須）")
    parser.add_argument("--port", type=int, default=8765, help="待受ポート（0で自動、デフォルト: 8765）")
    parser.add_argument("--viewer", type=Path, default=script_dir.parent / "viewer.html")
    parser.add_argument("--bridge", type=Path, default=default_bridge)
    args = parser.parse_args()

    root_real = Path(os.path.realpath(args.root))
    guide_path = (script_dir.parent / "samples" / "01_guide.md").resolve()
    token = secrets.token_urlsafe(24)
    server = ThreadingHTTPServer(
        ("127.0.0.1", args.port),
        make_handler(root_real, args.viewer.resolve(), args.bridge.resolve(), token, args.name, guide_path=guide_path),
    )
    port = server.server_port
    print(f"MF Viewer Server [{args.name}] (Read-Only): http://127.0.0.1:{port}/?token={token}")
    print(f"Token: {token}")
    print(f"Root : {root_real}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
