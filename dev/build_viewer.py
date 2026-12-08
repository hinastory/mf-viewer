from datetime import datetime
from pathlib import Path

APP_VERSION = "0.9.1"
version_str = f"{APP_VERSION}.{datetime.now().strftime('%Y%m%d%H%M%S')}"

dev_dir = Path(__file__).resolve().parent
repo_dir = dev_dir.parent
libs_dir = dev_dir / "libs"
out_path = repo_dir / "viewer.html"

def load_lib(name: str) -> str:
    text = (libs_dir / name).read_text(encoding="utf-8")
    # Prevent premature closing of <script> tags
    return text.replace("</script>", "<\\/script>").replace("</SCRIPT>", "<\\/SCRIPT>")

marked_js = load_lib("marked.min.js")
papa_js = load_lib("papaparse.min.js")
mermaid_js = load_lib("mermaid.min.js")
mathjax_js = load_lib("tex-svg.js")
hljs_js = load_lib("highlight.min.js")
git_reader_js = load_lib("git-reader.js")
hljs_css = (libs_dir / "hljs-dark.min.css").read_text(encoding="utf-8")

html_template = r"""<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>MF Viewer</title>
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%2064%2064%22%3E%3Crect%20width%3D%2264%22%20height%3D%2264%22%20rx%3D%2214%22%20fill%3D%22%232563eb%22/%3E%3Ccircle%20cx%3D%2228%22%20cy%3D%2228%22%20r%3D%2214%22%20fill%3D%22none%22%20stroke%3D%22%23ffffff%22%20stroke-width%3D%226%22/%3E%3Cline%20x1%3D%2238%22%20y1%3D%2238%22%20x2%3D%2250%22%20y2%3D%2250%22%20stroke%3D%22%23ffffff%22%20stroke-width%3D%226%22%20stroke-linecap%3D%22round%22/%3E%3C/svg%3E">
<script>try{if(localStorage.getItem('mv_theme')==='dark')document.documentElement.setAttribute('data-theme','dark');if(localStorage.getItem('mv_last_dir_name')){document.documentElement.classList.add('mv-restoring');if(localStorage.getItem('mv_file_view_mode')==='true'||localStorage.getItem('mv_presentation_mode')==='true')document.documentElement.classList.add('mv-restoring-file-view');}}catch(_){}</script>
<style>
  :root {
    --bg: #f8fafc;
    --surface: #ffffff;
    --surface-2: #f1f5f9;
    --border: #e2e8f0;
    --text: #0f172a;
    --text-muted: #64748b;
    --accent: #2563eb;
    --accent-soft: #eff6ff;
    --code-bg: #1e293b;
    --code-text: #f8fafc;
    --shadow: 0 4px 16px rgba(15, 23, 42, 0.08);
  }
  [data-theme="dark"] {
    --bg: #0f172a;
    --surface: #1e293b;
    --surface-2: #334155;
    --border: #334155;
    --text: #f1f5f9;
    --text-muted: #94a3b8;
    --accent: #60a5fa;
    --accent-soft: #1e3a5f;
    --code-bg: #020617;
    --code-text: #e2e8f0;
    --shadow: 0 4px 20px rgba(0, 0, 0, 0.4);
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: "Segoe UI", "Hiragino Sans", "Yu Gothic UI", "Meiryo", sans-serif;
    background: var(--bg);
    color: var(--text);
    height: 100vh;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  header.topbar {
    height: 52px;
    background: var(--surface);
    border-bottom: 1px solid var(--border);
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 16px;
    gap: 12px;
    flex-shrink: 0;
  }
  .brand {
    flex: 1 1 0;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 10px;
    font-weight: 700;
    font-size: 15px;
    white-space: nowrap;
  }
  .brand-icon {
    width: 22px;
    height: 22px;
    flex-shrink: 0;
    display: block;
  }
  .badge {
    font-size: 11px;
    font-weight: 600;
    padding: 2px 7px;
    border-radius: 999px;
    background: var(--accent-soft);
    color: var(--accent);
  }
  .topbar-center {
    flex: 0 1 auto;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .toolbar-actions {
    flex: 1 1 0;
    min-width: 0;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    flex-wrap: wrap;
  }
  button.topbar-menu-btn {
    background: transparent;
    border: 1px solid transparent;
    color: var(--text);
    padding: 5px 10px;
    font-size: 13.5px;
    font-weight: 500;
  }
  button.topbar-menu-btn:hover {
    background: var(--surface-2);
    border-color: transparent;
  }
  #fileDropdownMenu {
    left: 50%;
    transform: translateX(-50%);
  }
  button, .btn {
    background: var(--surface-2);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 6px 12px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    white-space: nowrap;
    flex-shrink: 0;
    transition: background 0.15s, border-color 0.15s;
  }
  button:hover { border-color: var(--accent); }
  button.primary {
    background: var(--accent);
    color: #fff;
    border-color: var(--accent);
  }
  button.primary:hover { opacity: 0.92; }
  button.active {
    background: var(--accent-soft);
    color: var(--accent);
    border-color: var(--accent);
  }
  button:disabled { opacity: 0.45; cursor: not-allowed; }

  .workspace {
    display: flex;
    flex: 1;
    min-height: 0;
  }
  aside.sidebar {
    --sidebar-w: 280px;
    width: var(--sidebar-w);
    background: var(--surface);
    border-right: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    flex-shrink: 0;
    overflow: hidden;
    transition: width 0.22s cubic-bezier(0.4, 0, 0.2, 1), border-color 0.22s ease;
  }
  aside.sidebar.resizing {
    transition: none;
  }
  .sidebar.collapsed {
    width: 0;
    border-right-color: transparent;
  }
  .sidebar-inner {
    width: var(--sidebar-w);
    height: 100%;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .sidebar-resizer {
    width: 5px;
    cursor: col-resize;
    background: transparent;
    flex-shrink: 0;
    transition: background 0.15s;
    z-index: 10;
  }
  .sidebar-resizer:hover,
  .sidebar-resizer.dragging {
    background: var(--accent);
  }
  .sidebar.collapsed + .sidebar-resizer {
    display: none;
  }
  .sidebar-header {
    padding: 10px 12px;
    border-bottom: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .sidebar-tree-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }
  .sidebar-folder-name {
    font-size: 12px;
    font-weight: 600;
    color: var(--text-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    flex: 1;
    min-width: 0;
  }
  .sidebar-tree-actions {
    display: flex;
    gap: 4px;
    flex-shrink: 0;
  }
  .sidebar-tree-actions button {
    justify-content: center;
    padding: 4px 8px;
    font-size: 13px;
    line-height: 1;
  }
  .sidebar-tree-actions button.fav-btn {
    color: var(--text-muted);
    opacity: 0.7;
    transition: color 0.15s, background 0.15s, border-color 0.15s, opacity 0.15s;
  }
  .sidebar-tree-actions button.fav-btn:hover:not(:disabled) {
    opacity: 1;
    color: #eab308;
    border-color: rgba(234, 179, 8, 0.5);
  }
  .sidebar-tree-actions button.fav-btn.is-fav {
    opacity: 1;
    color: #eab308;
    border-color: rgba(234, 179, 8, 0.6);
    background: rgba(234, 179, 8, 0.14);
  }
  .sidebar-tree-actions button.fav-btn:disabled {
    opacity: 0.35;
    cursor: default;
  }
  .search-input {
    width: 100%;
    padding: 6px 10px;
    border-radius: 6px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text);
    font-size: 13px;
    outline: none;
  }
  .search-input:focus { border-color: var(--accent); }
  .file-list {
    flex: 1;
    overflow: auto;
    padding: 6px;
    outline: none;
  }
  .file-list:focus {
    box-shadow: inset 0 0 0 2px var(--accent-soft);
  }
  .tree-row.focused {
    outline: 1px solid var(--accent);
    outline-offset: -1px;
  }
  .tree-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 5px 8px;
    border-radius: 6px;
    cursor: pointer;
    font-size: 13px;
    gap: 6px;
    user-select: none;
    width: calc(var(--fl-cw, 100%) + var(--fl-sl, 0px));
    max-width: max(var(--fl-cw, 100%), var(--fl-max, 100%));
  }
  .file-list.measuring .tree-row {
    width: max-content !important;
    max-width: none !important;
  }
  .tree-scroll-spacer {
    height: 1px;
    pointer-events: none;
    flex-shrink: 0;
  }
  .tree-row:hover { background: var(--surface-2); }
  .tree-row.active {
    background: var(--accent-soft);
    color: var(--accent);
    font-weight: 600;
  }
  .tree-row.folder {
    font-weight: 600;
    color: var(--text);
  }
  .tree-label {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    flex: 1;
  }
  .tree-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tree-chevron {
    font-size: 10px;
    width: 12px;
    text-align: center;
    color: var(--text-muted);
    flex-shrink: 0;
  }
  .tree-icon {
    font-size: 14px;
    flex-shrink: 0;
    line-height: 1;
  }
  .file-ext {
    font-size: 10px;
    font-weight: 700;
    padding: 2px 5px;
    border-radius: 4px;
    background: var(--surface-2);
    color: var(--text-muted);
    text-transform: uppercase;
    flex-shrink: 0;
  }

  main.viewer-main {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
    overflow: hidden;
    position: relative;
  }
  .subbar {
    min-height: 44px;
    background: var(--surface);
    border-bottom: 1px solid var(--border);
    padding: 6px 16px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-shrink: 0;
    font-size: 13px;
    flex-wrap: wrap;
  }
  .subbar-left {
    flex: 1 1 0;
    min-width: 140px;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .subbar-center {
    flex: 0 1 auto;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .subbar-right {
    flex: 1 1 0;
    min-width: 0;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
  }
  .current-path {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .subbar-left .badge { flex-shrink: 0; }
  .file-meta-info {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 11px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    flex-shrink: 0;
  }
  .file-meta-badge {
    font-size: 11px;
    font-weight: 500;
    padding: 2px 7px;
    border-radius: 999px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    color: var(--text-muted);
    line-height: 1.3;
  }
  .perm-regrant-btn {
    font-size: 11.5px;
    font-weight: 600;
    padding: 3px 10px;
    border-radius: 999px;
    background: #fef3c7;
    color: #92400e;
    border: 1px solid #f59e0b;
    line-height: 1.3;
  }
  .perm-regrant-btn:hover {
    background: #fde68a;
    border-color: #d97706;
  }
  [data-theme="dark"] .perm-regrant-btn {
    background: #451a03;
    color: #fde68a;
    border-color: #d97706;
  }
  [data-theme="dark"] .perm-regrant-btn:hover {
    background: #78350f;
  }
  .find-bar {
    display: none;
    align-items: center;
    gap: 4px;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 2px 6px;
  }
  .find-bar:focus-within {
    border-color: var(--accent);
  }
  .find-bar.visible {
    display: flex;
  }
  .find-input {
    width: 170px;
    padding: 3px 4px;
    border: none;
    background: transparent;
    color: var(--text);
    font-size: 12.5px;
    outline: none;
  }
  .find-count {
    font-size: 11.5px;
    color: var(--text-muted);
    min-width: 44px;
    text-align: center;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .find-bar button {
    padding: 2px 6px;
    font-size: 11.5px;
    border: 1px solid transparent;
    background: transparent;
    border-radius: 5px;
  }
  .find-bar button:hover {
    background: var(--surface-2);
    border-color: var(--border);
  }
  .find-bar button.active {
    background: var(--accent-soft);
    color: var(--accent);
    border-color: var(--accent);
  }
  mark.find-hl {
    background: #fef08a;
    color: #0f172a;
    border-radius: 2px;
    padding: 0 1px;
  }
  [data-theme="dark"] mark.find-hl {
    background: #854d0e;
    color: #fef9c3;
  }
  mark.find-hl.current {
    background: #f97316;
    color: #ffffff;
    outline: 2px solid #ea580c;
    border-radius: 2px;
  }
  td.csv-find-current {
    outline: 2px solid #f97316;
    outline-offset: -2px;
  }
  .viewer-body {
    flex: 1;
    display: flex;
    min-height: 0;
    overflow: hidden;
  }
  .content-scroll {
    flex: 1;
    min-width: 0;
    overflow: auto;
    padding: 24px;
  }
  .content-scroll:focus {
    outline: none;
  }
  .scroll-top-btn {
    position: absolute;
    right: 26px;
    bottom: 24px;
    z-index: 50;
    width: 40px;
    height: 40px;
    padding: 0;
    border-radius: 999px;
    justify-content: center;
    background: var(--surface);
    color: var(--text);
    border: 1px solid var(--border);
    box-shadow: var(--shadow);
    font-size: 18px;
    font-weight: 700;
    line-height: 1;
    opacity: 0;
    pointer-events: none;
    transform: translateY(8px);
    transition: opacity 0.18s ease, transform 0.18s ease, background 0.15s, border-color 0.15s, color 0.15s;
  }
  .scroll-top-btn.visible {
    opacity: 1;
    pointer-events: auto;
    transform: translateY(0);
  }
  .scroll-top-btn.visible:hover {
    border-color: var(--accent);
    color: var(--accent);
    background: var(--accent-soft);
    transform: translateY(-2px);
  }
  .outline-dock {
    --outline-w: 240px;
    position: relative;
    display: flex;
    flex-shrink: 0;
    min-height: 0;
  }
  .outline-dock.hidden {
    display: none;
  }
  .outline-pane {
    width: var(--outline-w);
    background: var(--surface);
    border-right: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    min-height: 0;
    transition: width 0.22s cubic-bezier(0.4, 0, 0.2, 1), border-color 0.22s ease;
  }
  .outline-dock.resizing .outline-pane {
    transition: none;
  }
  .outline-dock.collapsed .outline-pane {
    width: 0;
    border-right-color: transparent;
  }
  .outline-pane-inner {
    width: var(--outline-w);
    height: 100%;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .outline-resizer {
    width: 5px;
    cursor: col-resize;
    background: transparent;
    flex-shrink: 0;
    transition: background 0.15s;
    z-index: 15;
    margin-left: -2px;
  }
  .outline-resizer:hover,
  .outline-resizer.dragging {
    background: var(--accent);
  }
  .outline-dock.collapsed .outline-resizer {
    display: none;
  }
  .outline-header {
    padding: 10px 12px;
    border-bottom: 1px solid var(--border);
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 12px;
    font-weight: 700;
    color: var(--text-muted);
    flex-shrink: 0;
  }
  .outline-edge-toggle {
    position: absolute;
    top: 10px;
    left: 100%;
    z-index: 20;
    width: 22px;
    height: 34px;
    padding: 0;
    border-radius: 0 8px 8px 0;
    border: 1px solid var(--border);
    border-left: none;
    background: var(--surface);
    color: var(--text-muted);
    box-shadow: 2px 2px 6px rgba(15, 23, 42, 0.08);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 14px;
    line-height: 1;
    cursor: pointer;
    transition: color 0.15s, border-color 0.15s, background 0.15s;
  }
  .outline-edge-toggle:hover {
    color: var(--accent);
    border-color: var(--accent);
    background: var(--accent-soft);
  }
  .outline-list {
    flex: 1;
    overflow-y: auto;
    padding: 0;
  }
  .outline-section {
    border-bottom: 1px solid var(--border);
  }
  .outline-section:last-child {
    border-bottom: none;
  }
  .outline-sec-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding: 7px 10px;
    font-size: 11.5px;
    font-weight: 700;
    color: var(--text-muted);
    background: var(--surface-2);
    cursor: pointer;
    user-select: none;
    position: sticky;
    top: 0;
    z-index: 2;
  }
  .outline-sec-header:hover {
    color: var(--text);
  }
  .outline-sec-title {
    display: flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .outline-sec-count {
    font-size: 10.5px;
    font-weight: 600;
    padding: 1px 6px;
    border-radius: 999px;
    background: var(--surface);
    color: var(--text-muted);
    flex-shrink: 0;
  }
  .outline-sec-chev {
    display: inline-block;
    transition: transform 0.2s ease;
  }
  .outline-section.collapsed .outline-sec-chev {
    transform: rotate(-90deg);
  }
  .outline-sec-body-wrap {
    display: grid;
    grid-template-rows: 1fr;
    transition: grid-template-rows 0.2s cubic-bezier(0.4, 0, 0.2, 1);
  }
  .outline-section.collapsed .outline-sec-body-wrap {
    grid-template-rows: 0fr;
  }
  .outline-sec-body {
    overflow: hidden;
    padding: 4px 6px;
    opacity: 1;
    transition: padding 0.2s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.18s ease;
  }
  .outline-section.collapsed .outline-sec-body {
    padding-top: 0;
    padding-bottom: 0;
    opacity: 0;
  }
  .outline-link-missing {
    opacity: 0.6;
  }
  .outline-link-sub {
    font-size: 10.5px;
    color: var(--text-muted);
    margin-left: 4px;
    flex-shrink: 0;
    max-width: 90px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .outline-item {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px 8px;
    border-radius: 6px;
    font-size: 12.5px;
    line-height: 1.4;
    color: var(--text);
    cursor: pointer;
    user-select: none;
  }
  .outline-tree-chev,
  .outline-tree-spacer {
    width: 14px;
    height: 16px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    font-size: 11px;
    color: var(--text-muted);
    border-radius: 4px;
    transition: transform 0.18s ease, background 0.15s, color 0.15s;
  }
  .outline-tree-chev:hover {
    background: var(--surface-2);
    color: var(--text);
  }
  .outline-tree-node.collapsed > .outline-item .outline-tree-chev {
    transform: rotate(-90deg);
  }
  .outline-tree-children-wrap {
    display: grid;
    grid-template-rows: 1fr;
    transition: grid-template-rows 0.2s cubic-bezier(0.4, 0, 0.2, 1);
  }
  .outline-tree-node.collapsed > .outline-tree-children-wrap {
    grid-template-rows: 0fr;
  }
  .outline-tree-children {
    overflow: hidden;
  }
  .outline-item:hover {
    background: var(--surface-2);
  }
  .outline-item.active {
    background: var(--accent-soft);
    color: var(--accent);
    font-weight: 600;
  }
  .outline-item-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    flex: 1;
    min-width: 0;
  }
  .outline-slide-num {
    font-size: 11px;
    font-weight: 700;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
    flex-shrink: 0;
    min-width: 18px;
  }
  .outline-item.active .outline-slide-num {
    color: var(--accent);
  }

  /* Loading spinner */
  .viewer-loading {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 14px;
    min-height: 240px;
    height: 100%;
    color: var(--text-muted);
    font-size: 13.5px;
    user-select: none;
  }
  .loading-spinner {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    border: 3px solid var(--border);
    border-top-color: var(--accent);
    animation: mv-spin 0.75s linear infinite;
  }
  @keyframes mv-spin {
    to { transform: rotate(360deg); }
  }

  /* Dropzone / Empty state */
  .empty-state {
    max-width: 640px;
    margin: 48px auto;
    background: var(--surface);
    border: 2px dashed var(--border);
    border-radius: 14px;
    padding: 40px 32px;
    text-align: center;
  }
  .empty-state h2 { margin-top: 0; font-size: 20px; }
  .empty-state p { color: var(--text-muted); line-height: 1.6; font-size: 14px; }
  .drop-overlay {
    position: fixed;
    inset: 0;
    background: rgba(37, 99, 235, 0.14);
    border: 4px dashed var(--accent);
    z-index: 9999;
    display: none;
    align-items: center;
    justify-content: center;
    font-size: 22px;
    font-weight: 700;
    color: var(--accent);
    backdrop-filter: blur(2px);
  }
  .drop-overlay.visible { display: flex; }

  /* Markdown Document View */
  .md-body {
    max-width: 900px;
    margin: 0 auto;
    background: var(--surface);
    padding: 36px 44px;
    border-radius: 10px;
    box-shadow: var(--shadow);
    line-height: 1.75;
    font-size: 15px;
  }
  .md-body h1, .md-body h2, .md-body h3 {
    margin-top: 1.5em;
    margin-bottom: 0.6em;
    line-height: 1.3;
  }
  .md-body h1 { font-size: 1.9em; border-bottom: 1px solid var(--border); padding-bottom: 0.3em; margin-top: 0; }
  .md-body h2 { font-size: 1.45em; border-bottom: 1px solid var(--border); padding-bottom: 0.25em; }
  .md-body pre {
    background: var(--code-bg);
    color: var(--code-text);
    padding: 14px 16px;
    border-radius: 8px;
    overflow-x: auto;
    font-family: Consolas, "Cascadia Code", monospace;
    font-size: 13px;
    line-height: 1.5;
  }
  .md-body code {
    font-family: Consolas, "Cascadia Code", monospace;
    background: var(--surface-2);
    padding: 2px 5px;
    border-radius: 4px;
    font-size: 0.9em;
  }
  .md-body pre code { background: transparent; padding: 0; color: inherit; }
  .md-body table {
    border-collapse: collapse;
    width: 100%;
    margin: 16px 0;
    font-size: 14px;
  }
  .md-body th, .md-body td {
    border: 1px solid var(--border);
    padding: 8px 12px;
    text-align: left;
  }
  .md-body th { background: var(--surface-2); font-weight: 600; }
  .md-body blockquote {
    margin: 14px 0;
    padding: 8px 16px;
    border-left: 4px solid var(--accent);
    background: var(--surface-2);
    border-radius: 0 6px 6px 0;
  }
  .md-body img { max-width: 100%; height: auto; border-radius: 6px; }
  .md-body a,
  .md-body a:visited {
    color: var(--accent);
    text-decoration: underline;
    text-underline-offset: 2px;
  }
  .md-body a:hover {
    opacity: 0.82;
  }
  .marp-slide.theme-dark .marp-inner a,
  .marp-slide.theme-dark .marp-inner a:visited,
  .marp-slide.class-invert .marp-inner a,
  .marp-slide.class-invert .marp-inner a:visited {
    color: #60a5fa;
  }
  .md-body a.ext-link::after,
  .marp-inner a.ext-link::after {
    content: "";
    display: inline-block;
    width: 0.85em;
    height: 0.85em;
    margin-left: 0.2em;
    vertical-align: -0.08em;
    background-color: currentColor;
    opacity: 0.78;
    -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6'/%3E%3Cpolyline points='15 3 21 3 21 9'/%3E%3Cline x1='10' y1='14' x2='21' y2='3'/%3E%3C/svg%3E") no-repeat center / contain;
    mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6'/%3E%3Cpolyline points='15 3 21 3 21 9'/%3E%3Cline x1='10' y1='14' x2='21' y2='3'/%3E%3C/svg%3E") no-repeat center / contain;
  }
  .mermaid-wrap {
    margin: 16px 0;
    padding: 12px;
    background: #ffffff;
    border: 1px solid var(--border);
    border-radius: 8px;
    overflow-x: auto;
    text-align: center;
  }
  .mermaid-wrap svg { max-width: 100%; height: auto; }

  /* Marp Slide View */
  .slide-stage {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
  }
  .slide-deck-title {
    width: 100%;
    max-width: 960px;
    text-align: center;
    font-size: 16px;
    font-weight: 700;
    color: var(--text);
    line-height: 1.4;
    padding: 0 12px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .slide-controls {
    display: flex;
    align-items: center;
    gap: 10px;
    background: var(--surface);
    padding: 8px 14px;
    border-radius: 999px;
    border: 1px solid var(--border);
    box-shadow: var(--shadow);
  }
  .slide-counter {
    min-width: 64px;
    text-align: center;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .slide-deck-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(460px, 1fr));
    gap: 20px;
    width: 100%;
    max-width: 1400px;
  }
  .marp-slide-frame {
    flex-shrink: 0;
    position: relative;
    width: 100%;
    max-width: 960px;
  }
  .marp-slide {
    width: 100%;
    max-width: 960px;
    aspect-ratio: 16 / 9;
    background: #ffffff;
    color: #1e293b;
    border-radius: 10px;
    box-shadow: var(--shadow);
    border: 1px solid var(--border);
    position: relative;
    overflow: hidden;
    display: flex;
    flex-direction: row;
  }
  .slide-deck-grid .marp-slide {
    cursor: pointer;
    transition: transform 0.15s;
  }
  .slide-deck-grid .marp-slide:hover { transform: translateY(-2px); border-color: var(--accent); }
  .marp-slide.theme-dark, .marp-slide.class-invert {
    background: #0f172a;
    color: #f8fafc;
  }
  .marp-slide.theme-gaia {
    background: #fff8dc;
    color: #333;
  }
  .marp-slide.class-lead .marp-inner {
    justify-content: center;
    align-items: center;
    text-align: center;
  }
  .marp-inner {
    flex: 1;
    padding: 44px 52px;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    overflow-y: auto;
    position: relative;
    z-index: 2;
    font-size: 20px;
    line-height: 1.5;
  }
  .slide-deck-grid .marp-inner {
    padding: 32px 34px;
    font-size: 13px;
  }
  .slide-deck-grid .marp-inner img {
    max-height: 220px;
  }
  .slide-deck-grid .marp-header,
  .slide-deck-grid .marp-footer {
    left: 21px;
    right: 21px;
    font-size: 9.5px;
  }
  .slide-deck-grid .marp-header { top: 9px; }
  .slide-deck-grid .marp-footer { bottom: 9px; }
  .marp-inner h1 { font-size: 1.85em; margin: 0 0 0.45em 0; line-height: 1.2; }
  .marp-inner h2 { font-size: 1.35em; margin: 0 0 0.4em 0; color: #2563eb; }
  .marp-slide.class-invert .marp-inner h2 { color: #60a5fa; }
  .marp-inner ul, .marp-inner ol { margin: 0.4em 0; padding-left: 1.4em; }
  .marp-inner li { margin: 0.25em 0; }
  .marp-inner pre {
    background: #1e293b;
    color: #f8fafc;
    padding: 12px 14px;
    border-radius: 6px;
    font-size: 0.72em;
    overflow-x: auto;
  }
  .marp-inner table { border-collapse: collapse; width: 100%; font-size: 0.8em; margin: 10px 0; }
  .marp-inner th, .marp-inner td { border: 1px solid #cbd5e1; padding: 6px 10px; }
  .marp-inner img { max-width: 100%; max-height: 360px; object-fit: contain; border-radius: 4px; }
  .marp-bg-split {
    flex-shrink: 0;
    background-size: cover;
    background-position: center;
    background-repeat: no-repeat;
  }
  .marp-bg-full {
    position: absolute;
    inset: 0;
    background-size: cover;
    background-position: center;
    opacity: 0.25;
    z-index: 1;
  }
  .marp-header, .marp-footer {
    position: absolute;
    left: 32px;
    right: 32px;
    font-size: 12px;
    opacity: 0.65;
    z-index: 3;
    pointer-events: none;
  }
  .marp-header { top: 14px; }
  .marp-footer { bottom: 14px; display: flex; justify-content: space-between; }
  .marp-notes {
    width: 100%;
    max-width: 960px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 10px 16px;
    font-size: 13px;
  }
  .marp-notes summary { cursor: pointer; font-weight: 600; color: var(--text-muted); }

  /* CSV Table View */
  .csv-container {
    background: var(--surface);
    border-radius: 10px;
    box-shadow: var(--shadow);
    border: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    overflow: visible;
  }
  .csv-container > :first-child { border-top-left-radius: 10px; border-top-right-radius: 10px; }
  .csv-container > :last-child { border-bottom-left-radius: 10px; border-bottom-right-radius: 10px; }
  .csv-toolbar {
    padding: 12px 16px;
    border-bottom: 1px solid var(--border);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }
  .csv-table-wrap {
    overflow: auto;
    max-height: calc(100vh - 230px);
  }
  table.csv-table {
    border-collapse: collapse;
    width: 100%;
    font-size: 13px;
  }
  table.csv-table.has-col-widths {
    table-layout: fixed;
    width: auto;
  }
  table.csv-table.has-col-widths th,
  table.csv-table.has-col-widths td {
    max-width: none;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .csv-col-resizer {
    position: absolute;
    top: 0;
    right: 0;
    width: 6px;
    height: 100%;
    cursor: col-resize;
    z-index: 5;
    touch-action: none;
  }
  .csv-col-resizer:hover,
  .csv-col-resizer.dragging {
    background: var(--accent);
    opacity: 0.65;
  }
  table.csv-table th {
    position: sticky;
    top: 0;
    z-index: 3;
    background: var(--surface-2);
    border-bottom: 2px solid var(--border);
    border-right: 1px solid var(--border);
    padding: 8px 12px;
    text-align: left;
    cursor: pointer;
    user-select: none;
    white-space: nowrap;
  }
  table.csv-table th.csv-rn-th {
    left: 0;
    z-index: 4;
    text-align: right;
    cursor: default;
    color: var(--text-muted);
    min-width: 48px;
  }
  table.csv-table th.csv-rn-th:hover {
    color: var(--text-muted);
    background: var(--surface-2);
  }
  table.csv-table td.csv-rn {
    position: sticky;
    cursor: pointer;
    left: 0;
    z-index: 2;
    background: var(--surface-2);
    color: var(--text-muted);
    text-align: right;
    font-variant-numeric: tabular-nums;
    user-select: none;
    width: 1%;
    min-width: 48px;
  }
  table.csv-table th:hover { color: var(--accent); background: var(--accent-soft); }
  .csv-sort-icon {
    display: inline-block;
    margin-left: 6px;
    font-size: 11px;
    color: var(--text-muted);
    opacity: 0.6;
  }
  table.csv-table th.sorted .csv-sort-icon {
    color: var(--accent);
    opacity: 1;
    font-weight: 700;
  }
  table.csv-table td {
    border-bottom: 1px solid var(--border);
    border-right: 1px solid var(--border);
    padding: 0 12px;
    height: 31px;
    line-height: 31px;
    max-width: 360px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    box-sizing: border-box;
  }
  table.csv-table tr.csv-vspacer td {
    padding: 0 !important;
    border: none !important;
    height: 0;
    line-height: 0 !important;
    background: transparent !important;
  }
  table.csv-table tr:hover td { background: var(--accent-soft); }
  mark.csv-hl {
    background: #fef08a;
    color: #0f172a;
    padding: 0 2px;
    border-radius: 3px;
    font-weight: 600;
  }
  [data-theme="dark"] mark.csv-hl {
    background: #ca8a04;
    color: #ffffff;
  }

  /* JSON Tree View */
  .json-container {
    background: var(--surface);
    border-radius: 10px;
    box-shadow: var(--shadow);
    border: 1px solid var(--border);
    padding: 16px 20px;
    font-family: Consolas, "Cascadia Code", monospace;
    font-size: 13px;
    line-height: 1.6;
  }
  .json-node { margin-left: 18px; }
  .json-toggle {
    cursor: pointer;
    user-select: none;
    color: var(--text-muted);
    margin-right: 4px;
    display: inline-block;
    width: 14px;
  }
  .json-key { color: #2563eb; font-weight: 600; }
  [data-theme="dark"] .json-key { color: #93c5fd; }
  .json-str { color: #15803d; }
  [data-theme="dark"] .json-str { color: #86efac; }
  .json-num { color: #b45309; }
  [data-theme="dark"] .json-num { color: #fcd34d; }
  .json-bool { color: #9333ea; font-weight: 600; }
  [data-theme="dark"] .json-bool { color: #d8b4fe; }
  .json-null { color: #64748b; font-style: italic; }

  /* Image View */
  .image-viewer {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
  }
  .image-viewer img {
    max-width: 100%;
    max-height: calc(100vh - 180px);
    background: #fff;
    padding: 8px;
    border-radius: 8px;
    box-shadow: var(--shadow);
    border: 1px solid var(--border);
    user-select: none;
    -webkit-user-drag: none;
  }
  .panzoom-stage {
    width: 100%;
    height: calc(100vh - 148px);
    min-height: 360px;
    overflow: hidden;
    position: relative;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 10px;
    box-shadow: var(--shadow);
    cursor: grab;
    touch-action: none;
    user-select: none;
  }
  .panzoom-stage.dragging {
    cursor: grabbing;
  }
  .panzoom-target {
    position: absolute;
    top: 0;
    left: 0;
    transform-origin: 0 0;
    will-change: transform;
  }
  .panzoom-target img {
    display: block;
    max-width: none;
    max-height: none;
    background: #fff;
    border-radius: 4px;
    box-shadow: 0 2px 10px rgba(15, 23, 42, 0.1);
    user-select: none;
    -webkit-user-drag: none;
  }
  .panzoom-target.mermaid-panzoom {
    background: #ffffff;
    padding: 16px;
    border-radius: 8px;
    box-shadow: 0 2px 10px rgba(15, 23, 42, 0.08);
  }
  .panzoom-target.mermaid-panzoom svg {
    display: block;
    user-select: none;
  }
  .panzoom-zoom-label {
    font-size: 12px;
    font-weight: 600;
    min-width: 46px;
    text-align: center;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }
""" + hljs_css + """

  /* Code & Raw Text View */
  .code-viewer .hljs-section { color: #79c0ff; font-weight: 700; }
  .code-viewer .hljs-bullet { color: #ffa657; font-weight: 700; }
  .code-viewer .hljs-strong { color: #ffd866; font-weight: 700; }
  .code-viewer .hljs-emphasis { color: #d2a8ff; font-style: italic; }
  .code-viewer .hljs-code { color: #7ee787; }
  .code-viewer .hljs-link { color: #a5d6ff; text-decoration: underline; }
  .code-viewer .hljs-operator { color: #79c0ff; font-weight: 700; }
  .code-viewer .csv-delim { color: #ffa657; font-weight: 700; }
  .code-viewer .csv-header { color: #ffd866; font-weight: 700; }
  /* Compare Split View (Preview | Raw) */
  .content-scroll:has(.compare-split) {
    padding: 0;
    overflow: hidden;
  }
  .compare-split {
    display: flex;
    width: 100%;
    height: 100%;
    min-height: 0;
  }
  .compare-pane {
    flex: 1 1 50%;
    min-width: 240px;
    height: 100%;
    overflow: auto;
    padding: 18px 20px;
  }
  .compare-resizer {
    width: 5px;
    cursor: col-resize;
    background: var(--border);
    flex-shrink: 0;
    transition: background 0.15s;
    z-index: 10;
  }
  .compare-resizer:hover,
  .compare-resizer.dragging {
    background: var(--accent);
  }
  .compare-pane-right .code-viewer-wrap {
    max-height: none;
    overflow-y: visible;
    overflow-x: auto;
  }
  .compare-pane-left .panzoom-stage {
    height: calc(100% - 4px);
    min-height: 280px;
  }
  .compare-pane-left .csv-table-wrap {
    max-height: calc(100vh - 230px);
  }

  .code-viewer {
    background: #0d1117;
    color: #c9d1d9;
    border-radius: 10px;
    box-shadow: var(--shadow);
    border: 1px solid var(--border);
    overflow: hidden;
  }
  .code-viewer-wrap {
    overflow: auto;
    max-height: calc(100vh - 170px);
    padding: 14px 0;
    font-family: Consolas, "Cascadia Code", "Fira Code", monospace;
    font-size: 13px;
    line-height: 1.6;
  }
  .code-table {
    border-collapse: collapse;
    width: 100%;
  }
  .code-table td.ln {
    user-select: none;
    text-align: right;
    padding: 0 14px 0 16px;
    color: #6e7681;
    width: 1%;
    white-space: nowrap;
    vertical-align: top;
    border-right: 1px solid #21262d;
  }
  .code-table td.lc {
    padding: 0 16px;
    white-space: pre;
    vertical-align: top;
  }
  .code-viewer.wrap .code-table td.lc {
    white-space: pre-wrap;
    word-break: break-word;
  }
  .pdf-viewer-frame {
    width: 100%;
    height: calc(100vh - 140px);
    background: #525659;
    border: 1px solid var(--border);
    border-radius: 10px;
    box-shadow: var(--shadow);
  }
  .html-preview-frame {
    width: 100%;
    height: calc(100vh - 170px);
    background: #ffffff;
    border: 1px solid var(--border);
    border-radius: 10px;
    box-shadow: var(--shadow);
  }

  /* Open File Modal */
  .modal-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(15, 23, 42, 0.5);
    backdrop-filter: blur(2px);
    z-index: 10000;
    display: none;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }
  .modal-backdrop.visible { display: flex; }
  .modal-card {
    background: var(--surface);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 12px;
    box-shadow: var(--shadow);
    width: 100%;
    max-width: 460px;
    padding: 22px 24px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .modal-title {
    margin: 0;
    font-size: 16px;
    font-weight: 700;
  }
  .modal-dropzone {
    border: 2px dashed var(--border);
    border-radius: 10px;
    padding: 40px 20px;
    text-align: center;
    color: var(--text-muted);
    font-size: 14px;
    line-height: 1.6;
    background: var(--bg);
    transition: border-color 0.15s, background 0.15s, color 0.15s;
  }
  .modal-dropzone.dragover {
    border-color: var(--accent);
    background: var(--accent-soft);
    color: var(--accent);
  }
  .cell-modal-card {
    max-width: 640px;
  }
  .cell-modal-body {
    margin: 0;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 8px;
    max-height: 60vh;
    overflow: auto;
    user-select: text;
  }
  .cell-modal-pre {
    margin: 0;
    padding: 14px 16px;
    font-family: "Segoe UI", "Hiragino Sans", Consolas, monospace;
    font-size: 13px;
    line-height: 1.65;
    white-space: pre-wrap;
    word-break: break-word;
  }
  .row-detail-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 13px;
  }
  .row-detail-table th,
  .row-detail-table td {
    border-bottom: 1px solid var(--border);
    padding: 8px 12px;
    text-align: left;
    vertical-align: top;
  }
  .row-detail-table th {
    width: 34%;
    background: var(--surface-2);
    color: var(--text);
    font-weight: 600;
    border-right: 1px solid var(--border);
    word-break: break-word;
  }
  .row-detail-table td {
    white-space: pre-wrap;
    word-break: break-word;
    font-family: "Segoe UI", "Hiragino Sans", Consolas, monospace;
  }
  .row-detail-table tr:last-child th,
  .row-detail-table tr:last-child td {
    border-bottom: none;
  }
  .modal-actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
  }
  .about-modal-card {
    max-width: 310px;
    border-radius: 18px;
    padding: 22px 20px 18px;
    gap: 0;
    align-items: flex-start;
  }
  .about-icon {
    width: 58px;
    height: 58px;
    display: block;
    margin-bottom: 14px;
    flex-shrink: 0;
  }
  .about-title {
    margin: 0 0 8px;
    font-size: 16px;
    font-weight: 700;
    line-height: 1.3;
  }
  .about-meta {
    font-size: 13.5px;
    line-height: 1.5;
    color: var(--text);
  }
  .about-copyright {
    margin-top: 8px;
  }
  .about-actions {
    display: flex;
    gap: 10px;
    width: 100%;
    margin-top: 18px;
  }
  .about-actions button {
    flex: 1;
    justify-content: center;
    border-radius: 999px;
    padding: 8px 12px;
    font-size: 13.5px;
    font-weight: 600;
  }

  /* File Dropdown Menu */
  .dropdown {
    position: relative;
    display: inline-block;
  }
  .dropdown-menu {
    position: absolute;
    top: calc(100% + 6px);
    left: 0;
    min-width: 260px;
    max-width: 340px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 8px;
    box-shadow: var(--shadow);
    padding: 6px;
    z-index: 9500;
    display: none;
    flex-direction: column;
    gap: 2px;
  }
  .dropdown-menu.visible { display: flex; }
  .dropdown-menu-right { left: auto; right: 0; min-width: 210px; }
  .subbar-inline { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .subbar-more-btn { font-size: 16px; font-weight: 700; padding: 4px 10px; line-height: 1.2; }
  button.subbar-mode-btn {
    background: transparent;
    border: 1px solid transparent;
    color: var(--text);
    font-size: 13px;
    font-weight: 500;
    padding: 4px 10px;
    line-height: 1.3;
    white-space: nowrap;
  }
  button.subbar-mode-btn:hover {
    background: var(--surface-2);
    border-color: transparent;
  }
  .csv-col-menu { min-width: 220px; max-width: 300px; }
  .csv-col-list { max-height: 260px; overflow-y: auto; display: flex; flex-direction: column; gap: 2px; }
  .csv-col-item { display: flex; align-items: center; gap: 8px; padding: 5px 8px; border-radius: 6px; font-size: 12.5px; cursor: pointer; user-select: none; }
  .csv-col-item:hover { background: var(--surface-2); }
  .csv-col-item input[type="checkbox"] { margin: 0; flex-shrink: 0; accent-color: var(--accent); }
  .csv-col-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; min-width: 0; }
  #subbarMoreMenu .dropdown-item.active { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
  #subbarMoreTopItems .dropdown-item:not(.has-check),
  #subbarMoreFormatItems .dropdown-item:not(.has-check) { padding-left: 34px; }
  body.file-view-mode header.topbar { display: none; }
  body.file-view-mode aside.sidebar,
  body.file-view-mode .sidebar-resizer { display: none; }
  body.file-view-mode .csv-table-wrap { max-height: calc(100vh - 178px); }
  body.file-view-mode .image-viewer img { max-height: calc(100vh - 128px); }
  body.file-view-mode .panzoom-stage { height: calc(100vh - 96px); }
  body.file-view-mode .code-viewer-wrap { max-height: calc(100vh - 118px); }
  body.file-view-mode .pdf-viewer-frame { height: calc(100vh - 88px); }
  body.file-view-mode .html-preview-frame { height: calc(100vh - 118px); }
  body.presentation-mode header.topbar,
  body.presentation-mode aside.sidebar,
  body.presentation-mode .sidebar-resizer,
  body.presentation-mode .subbar,
  body.presentation-mode .scroll-top-btn,
  body.presentation-mode .slide-deck-title,
  body.presentation-mode .slide-controls,
  body.presentation-mode .marp-notes { display: none !important; }
  body.presentation-mode .content-scroll {
    padding: 20px 32px;
    cursor: none;
  }
  body.presentation-mode .content-scroll a,
  body.presentation-mode .content-scroll button,
  body.presentation-mode .content-scroll summary {
    cursor: none;
  }
  body.presentation-mode .md-body {
    max-width: 1040px;
    padding: 40px 56px;
    font-size: 17px;
  }
  body.presentation-mode {
    background: #0f172a;
  }
  body.presentation-mode .content-scroll:has(.slide-stage) {
    overflow: hidden;
    padding: 12px 16px;
  }
  body.presentation-mode .slide-stage {
    height: 100%;
    min-height: 100%;
    justify-content: center;
    align-items: center;
  }
  body.presentation-mode .slide-stage .marp-slide-frame {
    width: 960px !important;
    height: 540px !important;
    max-width: none !important;
  }
  body.presentation-mode .slide-stage .marp-slide {
    width: 960px;
    height: 540px;
    max-width: none;
    max-height: none;
    flex-shrink: 0;
    transform-origin: center center;
    border-color: transparent;
    box-shadow: 0 12px 48px rgba(0, 0, 0, 0.55);
  }
  .pres-exit-btn {
    position: fixed;
    left: 16px;
    bottom: 16px;
    z-index: 9800;
    width: 38px;
    height: 38px;
    padding: 0;
    border-radius: 999px;
    justify-content: center;
    background: var(--surface);
    color: var(--text);
    border: 1px solid var(--border);
    box-shadow: var(--shadow);
    opacity: 0.28;
    display: none;
    transition: opacity 0.18s ease, transform 0.15s ease, border-color 0.15s, color 0.15s, background 0.15s;
  }
  body.presentation-mode .pres-exit-btn {
    display: inline-flex;
  }
  body.presentation-mode .pres-exit-btn:hover,
  body.presentation-mode .pres-exit-btn.open {
    opacity: 0.95;
    border-color: var(--accent);
    color: var(--accent);
    background: var(--accent-soft);
    transform: translateY(-1px);
  }
  .pres-exit-menu {
    position: fixed;
    left: 16px;
    bottom: 62px;
    z-index: 9850;
    min-width: 184px;
    background: var(--surface);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 12px;
    box-shadow: 0 10px 30px rgba(15, 23, 42, 0.28);
    padding: 6px;
    display: none;
    flex-direction: column;
    gap: 2px;
    cursor: default;
  }
  .pres-exit-menu.open {
    display: flex;
  }
  .pres-tool-btn {
    position: fixed;
    left: 62px;
    bottom: 16px;
    z-index: 9800;
    width: 38px;
    height: 38px;
    padding: 0;
    border-radius: 999px;
    justify-content: center;
    background: var(--surface);
    color: var(--text);
    border: 1px solid var(--border);
    box-shadow: var(--shadow);
    opacity: 0.28;
    display: none;
    transition: opacity 0.18s ease, transform 0.15s ease, border-color 0.15s, color 0.15s, background 0.15s;
  }
  body.presentation-mode .pres-tool-btn {
    display: inline-flex;
  }
  body.presentation-mode .pres-tool-btn:hover,
  body.presentation-mode .pres-tool-btn.open {
    opacity: 0.95;
    border-color: var(--accent);
    color: var(--accent);
    background: var(--accent-soft);
    transform: translateY(-1px);
  }
  .pres-tool-color-dot {
    position: absolute;
    right: 3px;
    bottom: 3px;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    border: 1.5px solid var(--surface);
    display: none;
  }
  .pres-tool-color-dot.visible {
    display: block;
  }
  .pres-tool-menu {
    position: fixed;
    left: 62px;
    bottom: 62px;
    z-index: 9850;
    min-width: 224px;
    background: var(--surface);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 12px;
    box-shadow: 0 10px 30px rgba(15, 23, 42, 0.28);
    padding: 8px;
    display: none;
    flex-direction: column;
    gap: 3px;
    cursor: default;
  }
  .pres-tool-menu.open {
    display: flex;
  }
  .pres-tool-menu .dropdown-item.active {
    background: var(--accent-soft);
    color: var(--accent);
    font-weight: 600;
  }
  .pres-color-row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    flex-wrap: wrap;
  }
  .pres-color-swatch {
    width: 22px;
    height: 22px;
    padding: 0;
    border-radius: 999px;
    border: 2px solid var(--border);
    cursor: pointer;
    transition: transform 0.12s, box-shadow 0.12s;
  }
  .pres-color-swatch:hover {
    transform: scale(1.12);
  }
  .pres-color-swatch.active {
    transform: scale(1.15);
    border-color: var(--text);
    box-shadow: 0 0 0 2px var(--surface), 0 0 0 4px var(--accent);
  }
  .pres-hl-canvas,
  .pres-draw-canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    display: none;
  }
  .pres-hl-canvas {
    z-index: 49;
    mix-blend-mode: multiply;
  }
  .pres-draw-canvas {
    z-index: 50;
  }
  body.presentation-mode .pres-hl-canvas,
  body.presentation-mode .pres-draw-canvas {
    display: block;
  }
  .pres-hl-canvas-fixed,
  .pres-draw-canvas-fixed {
    position: fixed;
    inset: 0;
    width: 100vw;
    height: 100vh;
    pointer-events: none;
    display: none;
  }
  .pres-hl-canvas-fixed {
    z-index: 9699;
    mix-blend-mode: multiply;
  }
  .pres-draw-canvas-fixed {
    z-index: 9700;
  }
  body.presentation-mode.pres-has-fixed-canvas .pres-hl-canvas-fixed,
  body.presentation-mode.pres-has-fixed-canvas .pres-draw-canvas-fixed {
    display: block;
  }
  body.presentation-mode.pres-drawing-active .pres-draw-canvas,
  body.presentation-mode.pres-has-fixed-canvas.pres-drawing-active .pres-draw-canvas-fixed {
    pointer-events: auto;
    touch-action: none;
  }
  body.presentation-mode.pres-drawing-active .marp-slide,
  body.presentation-mode.pres-drawing-active .md-body {
    user-select: none;
  }
  body.presentation-mode.pres-tool-eraser .content-scroll {
    cursor: cell;
  }
  .pres-laser-dot {
    position: fixed;
    top: 0;
    left: 0;
    width: 12px;
    height: 12px;
    margin-left: -6px;
    margin-top: -6px;
    border-radius: 50%;
    background: radial-gradient(circle, #ffffff 0%, #ff4d4d 38%, #ef4444 75%, rgba(239, 68, 68, 0) 100%);
    box-shadow: 0 0 8px 3px rgba(239, 68, 68, 0.85), 0 0 22px 7px rgba(239, 68, 68, 0.45);
    pointer-events: none;
    z-index: 99999;
    opacity: 0;
    transform: translate3d(-100px, -100px, 0);
    transition: opacity 0.12s ease;
    will-change: transform, opacity;
  }
  .pres-laser-dot.visible {
    opacity: 1;
  }
  .pres-laser-dot.clicking {
    box-shadow: 0 0 12px 5px rgba(239, 68, 68, 0.95), 0 0 32px 12px rgba(239, 68, 68, 0.65);
  }
  .pres-laser-dot.pres-pointer-pen {
    width: 11px;
    height: 11px;
    margin-left: -5.5px;
    margin-top: -5.5px;
    border-radius: 50%;
    border: 1.5px solid #ffffff;
    box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.55), 0 1px 4px rgba(0, 0, 0, 0.25);
  }
  .pres-laser-dot.pres-pointer-pen.clicking {
    box-shadow: 0 0 0 1.5px rgba(15, 23, 42, 0.75), 0 2px 6px rgba(0, 0, 0, 0.35);
  }
  .pres-laser-dot.pres-pointer-highlighter {
    width: 7px;
    height: 22px;
    margin-left: -3.5px;
    margin-top: -11px;
    border-radius: 2px;
    background: rgba(255, 255, 0, 0.92);
    border: 1px solid rgba(15, 23, 42, 0.45);
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.22);
  }
  .pres-laser-dot.pres-pointer-highlighter.clicking {
    background: #ffff00;
    box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.6), 0 2px 6px rgba(0, 0, 0, 0.3);
  }
  .marp-notes-fab {
    position: fixed;
    right: 22px;
    bottom: 22px;
    z-index: 9800;
    width: 44px;
    height: 44px;
    padding: 0;
    border-radius: 999px;
    justify-content: center;
    background: var(--surface);
    color: var(--text);
    border: 1px solid var(--border);
    box-shadow: var(--shadow);
    display: none;
    transition: opacity 0.18s ease, transform 0.15s ease, border-color 0.15s, color 0.15s, background 0.15s;
  }
  .marp-notes-fab.visible {
    display: inline-flex;
  }
  .marp-notes-fab:hover,
  .marp-notes-fab.active {
    border-color: var(--accent);
    color: var(--accent);
    background: var(--accent-soft);
    transform: translateY(-2px);
  }
  body.presentation-mode .marp-notes-fab {
    opacity: 0.42;
  }
  body.presentation-mode .marp-notes-fab:hover,
  body.presentation-mode .marp-notes-fab.active {
    opacity: 0.96;
  }
  .marp-notes-badge {
    position: absolute;
    top: -4px;
    right: -4px;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 999px;
    background: var(--accent);
    color: #ffffff;
    font-size: 10.5px;
    font-weight: 700;
    line-height: 18px;
    text-align: center;
    display: none;
  }
  .marp-notes-badge.visible {
    display: inline-block;
  }
  .marp-notes-popup {
    position: fixed;
    right: 22px;
    bottom: 76px;
    z-index: 9850;
    width: min(380px, calc(100vw - 44px));
    max-height: min(48vh, 420px);
    background: var(--surface);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 12px;
    box-shadow: 0 10px 30px rgba(15, 23, 42, 0.22);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    opacity: 0;
    pointer-events: none;
    transform: translateY(14px) scale(0.92);
    transform-origin: bottom right;
    transition: opacity 0.2s cubic-bezier(0.16, 1, 0.3, 1), transform 0.22s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .marp-notes-popup.open {
    opacity: 1;
    pointer-events: auto;
    transform: translateY(0) scale(1);
  }
  .marp-notes-popup-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 10px 14px;
    background: var(--surface-2);
    border-bottom: 1px solid var(--border);
    flex-shrink: 0;
  }
  .marp-notes-popup-title {
    font-size: 12.5px;
    font-weight: 700;
    color: var(--text);
  }
  .marp-notes-close-btn {
    width: 26px;
    height: 26px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: 6px;
    background: transparent;
    color: var(--text-muted);
    font-size: 14px;
    line-height: 1;
    justify-content: center;
  }
  .marp-notes-close-btn:hover {
    background: var(--surface);
    color: var(--text);
    border-color: var(--border);
  }
  .marp-notes-popup-body {
    padding: 14px 16px;
    overflow-y: auto;
    font-size: 13.5px;
    line-height: 1.65;
    user-select: text;
    word-break: break-word;
  }
  .marp-notes-empty {
    color: var(--text-muted);
    font-size: 12.5px;
  }
  html.mv-restoring .empty-state { visibility: hidden; }
  html.mv-restoring-file-view header.topbar { display: none; }
  html.mv-restoring-file-view aside.sidebar,
  html.mv-restoring-file-view .sidebar-resizer { display: none; }
  .dropdown-item {
    width: 100%;
    background: transparent;
    border: none;
    border-radius: 6px;
    padding: 8px 10px;
    text-align: left;
    font-size: 13px;
    color: var(--text);
    cursor: pointer;
    display: flex;
    align-items: center;
    gap: 8px;
    justify-content: flex-start;
  }
  .dropdown-item:hover {
    background: var(--surface-2);
    border-color: transparent;
  }
  .dropdown-item .recent-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    flex: 1;
  }
  .dropdown-item .recent-kind {
    font-size: 10px;
    color: var(--text-muted);
    flex-shrink: 0;
  }
  .dropdown-item .recent-del {
    font-size: 11px;
    color: var(--text-muted);
    padding: 2px 4px;
    border-radius: 4px;
    flex-shrink: 0;
    opacity: 0.45;
    line-height: 1;
  }
  .dropdown-item:hover .recent-del {
    opacity: 0.85;
  }
  .dropdown-item .recent-del:hover {
    opacity: 1;
    background: var(--border);
    color: var(--text);
  }
  .dropdown-divider {
    height: 1px;
    background: var(--border);
    margin: 4px 2px;
  }
  .dropdown-section-label {
    font-size: 11px;
    font-weight: 600;
    color: var(--text-muted);
    padding: 4px 10px 2px;
  }
  .dropdown-empty {
    font-size: 12px;
    color: var(--text-muted);
    padding: 6px 10px;
  }

  /* Data Package Workbook Sheet Tabs */
  .dp-header {
    padding: 10px 16px;
    background: var(--surface-2);
    border-bottom: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .dp-title { font-weight: 700; font-size: 14px; }
  .dp-desc { font-size: 12px; color: var(--text-muted); }
  .sheet-tabs-bar {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 6px 12px;
    background: var(--surface-2);
    border-top: 1px solid var(--border);
    overflow-x: auto;
  }
  .sheet-tab {
    background: transparent;
    border: 1px solid transparent;
    border-radius: 6px;
    padding: 5px 12px;
    font-size: 12px;
    font-weight: 600;
    color: var(--text-muted);
    cursor: pointer;
    white-space: nowrap;
  }
  .sheet-tab:hover {
    background: var(--surface);
    color: var(--text);
  }
  .sheet-tab.active {
    background: var(--surface);
    color: var(--accent);
    border-color: var(--border);
    box-shadow: 0 1px 3px rgba(0,0,0,0.08);
  }
  /* --- VCS History & Diff Viewer --- */
  .vcs-history-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 9px;
    border-radius: 6px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
    flex-shrink: 0;
    transition: background 0.15s, border-color 0.15s, color 0.15s;
  }
  .vcs-history-btn:hover { background: var(--bg); border-color: var(--accent); }
  .vcs-history-btn.active { background: var(--accent-soft); border-color: var(--accent); color: var(--accent); }
  .vcs-badge {
    font-size: 10px;
    font-weight: 700;
    padding: 1px 6px;
    border-radius: 999px;
    background: var(--accent-soft);
    color: var(--accent);
    max-width: 110px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .vcs-past-banner {
    display: none;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 7px 16px;
    background: rgba(245, 158, 11, 0.14);
    border-bottom: 1px solid rgba(245, 158, 11, 0.45);
    color: var(--text);
    font-size: 12px;
    flex-shrink: 0;
  }
  .vcs-past-banner.visible { display: flex; }
  .vcs-past-banner-text {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
  }
  .vcs-back-latest-btn {
    padding: 4px 10px;
    border-radius: 6px;
    border: 1px solid var(--accent);
    background: var(--accent);
    color: #fff;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    flex-shrink: 0;
  }
  .vcs-back-latest-btn:hover { opacity: 0.9; }
  .vcs-dock {
    --vcs-w: 340px;
    position: relative;
    width: var(--vcs-w);
    max-width: 60vw;
    background: var(--surface);
    border-left: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    flex-shrink: 0;
    min-height: 0;
  }
  .vcs-dock.hidden { display: none; }
  .vcs-resizer {
    position: absolute;
    top: 0;
    bottom: 0;
    left: -2px;
    width: 5px;
    cursor: col-resize;
    background: transparent;
    z-index: 15;
    transition: background 0.15s;
  }
  .vcs-resizer:hover,
  .vcs-resizer.dragging {
    background: var(--accent);
  }
  .vcs-ref-picker-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 10.5px;
    font-weight: 700;
    padding: 2px 7px;
    border-radius: 999px;
    border: 1px solid transparent;
    background: var(--accent-soft);
    color: var(--accent);
    cursor: pointer;
    max-width: 170px;
    transition: border-color 0.15s, background 0.15s;
  }
  .vcs-ref-picker-btn:hover:not(:disabled) { border-color: var(--accent); }
  .vcs-ref-picker-btn:disabled { cursor: default; opacity: 0.85; }
  .vcs-ref-picker-btn > span:first-child {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .vcs-ref-popover {
    position: absolute;
    top: 44px;
    left: 10px;
    right: 10px;
    z-index: 40;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 8px;
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.2);
    padding: 6px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    max-height: 320px;
  }
  .vcs-ref-popover.hidden { display: none; }
  .vcs-ref-search {
    width: 100%;
    box-sizing: border-box;
    padding: 5px 8px;
    border-radius: 6px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text);
    font-size: 12px;
  }
  .vcs-ref-list {
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .vcs-ref-section {
    font-size: 10.5px;
    font-weight: 700;
    color: var(--text-muted);
    padding: 6px 6px 2px;
  }
  .vcs-ref-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
    text-align: left;
    padding: 5px 8px;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--text);
    font-size: 12px;
    cursor: pointer;
  }
  .vcs-ref-item:hover { background: var(--bg); }
  .vcs-ref-item.active { background: var(--accent-soft); color: var(--accent); font-weight: 700; }
  .vcs-ref-item > span:first-child {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .vcs-ref-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 7px 10px;
    border-radius: 7px;
    background: var(--accent-soft);
    border: 1px solid var(--accent);
    font-size: 11.5px;
  }
  .vcs-ref-pill {
    font-size: 10px;
    font-weight: 700;
    padding: 0 5px;
    border-radius: 4px;
    background: rgba(16, 185, 129, 0.14);
    color: #059669;
  }
  .vcs-ref-pill.is-tag {
    background: rgba(245, 158, 11, 0.16);
    color: #d97706;
  }
  .vcs-diff-menu-wrap {
    position: relative;
    display: inline-block;
  }
  .vcs-diff-menu {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    z-index: 45;
    min-width: 224px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 8px;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.2);
    padding: 4px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .vcs-diff-menu-item {
    display: block;
    width: 100%;
    text-align: left;
    padding: 5px 9px;
    border: none;
    border-radius: 5px;
    background: transparent;
    color: var(--text);
    font-size: 11.5px;
    font-weight: 500;
    cursor: pointer;
  }
  .vcs-diff-menu-item:hover {
    background: var(--accent-soft);
    color: var(--accent);
  }
  .vcs-diff-menu-divider {
    height: 1px;
    background: var(--border);
    margin: 3px 4px;
  }
  .vcs-diff-custom-row {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px 6px;
    font-size: 11.5px;
    color: var(--text-muted);
  }
  .vcs-diff-custom-input {
    width: 46px;
    padding: 3px 5px;
    border-radius: 5px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text);
    font-size: 11.5px;
    text-align: right;
  }
  .vcs-diff-dir-select {
    padding: 3px 4px;
    border-radius: 5px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text);
    font-size: 11.5px;
  }
  .vcs-header {
    padding: 10px 12px;
    border-bottom: 1px solid var(--border);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-shrink: 0;
  }
  .vcs-header-title {
    font-size: 13px;
    font-weight: 700;
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .vcs-close-btn {
    border: none;
    background: transparent;
    color: var(--text-muted);
    font-size: 15px;
    cursor: pointer;
    padding: 2px 6px;
    border-radius: 5px;
  }
  .vcs-close-btn:hover { background: var(--bg); color: var(--text); }
  .vcs-scope-tabs {
    display: flex;
    padding: 6px 10px;
    gap: 6px;
    border-bottom: 1px solid var(--border);
    flex-shrink: 0;
  }
  .vcs-scope-tab {
    flex: 1;
    padding: 5px 8px;
    border-radius: 6px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text-muted);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    text-align: center;
  }
  .vcs-scope-tab.active {
    background: var(--accent-soft);
    border-color: var(--accent);
    color: var(--accent);
  }
  .vcs-body {
    flex: 1;
    overflow-y: auto;
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .vcs-notice {
    padding: 10px 12px;
    border-radius: 8px;
    background: var(--bg);
    border: 1px solid var(--border);
    font-size: 12px;
    color: var(--text-muted);
    line-height: 1.5;
  }
  .vcs-dirty-card {
    padding: 10px 11px;
    border-radius: 8px;
    border: 1px solid rgba(245, 158, 11, 0.55);
    background: rgba(245, 158, 11, 0.1);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .vcs-dirty-title {
    font-size: 12px;
    font-weight: 700;
    color: var(--text);
  }
  .vcs-commit-card {
    padding: 10px 11px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--bg);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .vcs-commit-card.active-past {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
  .vcs-commit-title {
    font-size: 12.5px;
    font-weight: 700;
    color: var(--text);
    line-height: 1.4;
    word-break: break-word;
  }
  .vcs-commit-meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    font-size: 11px;
    color: var(--text-muted);
  }
  .vcs-oid {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    background: var(--surface);
    border: 1px solid var(--border);
    padding: 0 5px;
    border-radius: 4px;
    font-size: 10.5px;
  }
  .vcs-status-pill {
    font-size: 10px;
    font-weight: 700;
    padding: 0 5px;
    border-radius: 4px;
    background: var(--accent-soft);
    color: var(--accent);
  }
  .vcs-jj-summary {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding-top: 4px;
    border-top: 1px dashed var(--border);
    font-size: 11px;
    line-height: 1.45;
    color: var(--text);
  }
  .vcs-jj-row { display: flex; gap: 5px; align-items: flex-start; }
  .vcs-jj-label {
    flex-shrink: 0;
    font-size: 10px;
    font-weight: 700;
    padding: 1px 5px;
    border-radius: 4px;
    background: var(--accent-soft);
    color: var(--accent);
    margin-top: 1px;
  }
  .vcs-commit-actions {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    margin-top: 2px;
  }
  .vcs-action-btn {
    padding: 4px 8px;
    border-radius: 5px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
  }
  .vcs-action-btn:hover { border-color: var(--accent); color: var(--accent); }
  .vcs-repo-files {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-top: 4px;
    padding-top: 6px;
    border-top: 1px dashed var(--border);
  }
  .vcs-repo-file-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    font-size: 11px;
    padding: 3px 5px;
    border-radius: 4px;
  }
  .vcs-repo-file-row:hover { background: var(--surface); }
  .vcs-repo-file-path {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
    color: var(--text);
    flex: 1;
    min-width: 0;
  }
  .vcs-repo-file-path:hover { color: var(--accent); text-decoration: underline; }
  .vcs-diff-wrap {
    max-width: 1280px;
    margin: 0 auto;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 10px;
    overflow: hidden;
  }
  .vcs-diff-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
    padding: 10px 14px;
    background: var(--bg);
    border-bottom: 1px solid var(--border);
    font-size: 12px;
  }
  .vcs-diff-stats {
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 700;
  }
  .vcs-stat-add { color: #16a34a; }
  .vcs-stat-del { color: #dc2626; }
  .vcs-diff-mode-group { display: flex; gap: 4px; }
  .vcs-diff-table {
    width: 100%;
    border-collapse: collapse;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 12px;
    line-height: 1.5;
    table-layout: fixed;
  }
  .vcs-diff-table td {
    padding: 1px 8px;
    vertical-align: top;
    white-space: pre-wrap;
    word-break: break-all;
    border-bottom: 1px solid rgba(128, 128, 128, 0.08);
  }
  .vcs-diff-ln {
    width: 44px;
    text-align: right;
    color: var(--text-muted);
    user-select: none;
    background: var(--bg);
    border-right: 1px solid var(--border);
    font-size: 11px;
  }
  .vcs-diff-add { background: rgba(34, 197, 94, 0.14); }
  .vcs-diff-del { background: rgba(239, 68, 68, 0.14); }
  .vcs-diff-empty { background: rgba(128, 128, 128, 0.06); }
  .vcs-diff-fold-row td {
    background: var(--bg);
    text-align: center;
    padding: 4px 8px;
    color: var(--text-muted);
  }
  .vcs-diff-fold-btn {
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text-muted);
    font-size: 11px;
    padding: 2px 10px;
    border-radius: 999px;
    cursor: pointer;
  }
  .vcs-diff-fold-btn:hover { color: var(--accent); border-color: var(--accent); }
  .vcs-diff-img-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
    padding: 16px;
  }
  .vcs-diff-img-card {
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 10px;
    background: var(--bg);
    display: flex;
    flex-direction: column;
    gap: 8px;
    align-items: center;
  }
  .vcs-diff-img-card img {
    max-width: 100%;
    max-height: 60vh;
    object-fit: contain;
    border-radius: 4px;
  }
  body.presentation-mode .vcs-history-btn,
  body.presentation-mode .vcs-dock,
  body.presentation-mode .vcs-past-banner { display: none !important; }
</style>
</head>
<body>

<div class="drop-overlay" id="dropOverlay">ここにファイルまたはフォルダをドロップして開く</div>

<div class="modal-backdrop" id="openFileModal" role="dialog" aria-modal="true">
  <div class="modal-card">
    <h3 class="modal-title">📄 ファイルを開く</h3>
    <div class="modal-dropzone" id="modalDropzone">
      ここにファイルをドラッグ＆ドロップしてください<br>
      <span style="font-size:12px;">（Markdown・Marp・Mermaid・CSV・JSON・画像・コード等）</span>
    </div>
    <div class="modal-actions">
      <button id="modalCancelBtn">キャンセル</button>
      <button class="primary" id="modalSelectBtn">ファイルを選択</button>
    </div>
  </div>
</div>

<div class="modal-backdrop" id="cellDetailModal" role="dialog" aria-modal="true">
  <div class="modal-card cell-modal-card">
    <h3 class="modal-title" id="cellModalTitle">📋 セルの内容</h3>
    <div class="cell-modal-body" id="cellModalBody"></div>
    <div class="modal-actions">
      <button id="cellModalCancelBtn">キャンセル</button>
      <button class="primary" id="cellModalCopyBtn">📋 コピー</button>
    </div>
  </div>
</div>

<div class="modal-backdrop" id="guidePromptModal" role="dialog" aria-modal="true">
  <div class="modal-card">
    <h3 class="modal-title">📖 ご利用ガイドを開く</h3>
    <p style="margin:0;font-size:13.5px;line-height:1.65;color:var(--text);">
      ガイドを開くために <code>viewer.html</code> が含まれているフォルダ（<code>multi-viewer</code> 等）を指定してください。
    </p>
    <div class="modal-actions">
      <button id="guidePromptCancelBtn">キャンセル</button>
      <button class="primary" id="guidePromptOpenBtn">📁 開く</button>
    </div>
  </div>
</div>

<div class="modal-backdrop" id="guideErrorModal" role="dialog" aria-modal="true">
  <div class="modal-card">
    <h3 class="modal-title">⚠️ フォルダが一致しません</h3>
    <p id="guideErrorMsg" style="margin:0;font-size:13.5px;line-height:1.65;color:var(--text);"></p>
    <div class="modal-actions">
      <button class="primary" id="guideErrorCloseBtn">閉じる</button>
    </div>
  </div>
</div>

<div class="modal-backdrop" id="aboutModal" role="dialog" aria-modal="true" aria-labelledby="aboutModalTitle">
  <div class="modal-card about-modal-card">
    <svg class="about-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#2563eb"/><circle cx="28" cy="28" r="14" fill="none" stroke="#ffffff" stroke-width="6"/><line x1="38" y1="38" x2="50" y2="50" stroke="#ffffff" stroke-width="6" stroke-linecap="round"/></svg>
    <h3 class="about-title" id="aboutModalTitle">MF Viewer</h3>
    <div class="about-meta">Version """ + version_str + r"""</div>
    <div class="about-meta about-copyright">Copyright © hinastory</div>
    <div class="about-actions">
      <button type="button" id="aboutOkBtn">OK</button>
      <button type="button" id="aboutCopyBtn">Copy</button>
    </div>
  </div>
</div>

<header class="topbar">
  <div class="brand">
    <button id="toggleSidebarBtn" title="サイドバー切替">☰</button>
    <svg class="brand-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#2563eb"/><circle cx="28" cy="28" r="14" fill="none" stroke="#ffffff" stroke-width="6"/><line x1="38" y1="38" x2="50" y2="50" stroke="#ffffff" stroke-width="6" stroke-linecap="round"/></svg>
    <span>MF Viewer</span>
  </div>
  <div class="topbar-center">
    <div class="dropdown" id="fileMenuDropdown">
      <button class="topbar-menu-btn" id="fileMenuBtn">📁 ファイル ▾</button>
      <div class="dropdown-menu" id="fileDropdownMenu">
        <button class="dropdown-item" id="openFolderBtn">📁 フォルダを開く</button>
        <button class="dropdown-item" id="openFilesBtn">📄 ファイルを開く</button>
        <div class="dropdown-divider"></div>
        <button class="dropdown-item" id="autoReloadBtn" role="menuitemcheckbox" aria-checked="true" title="フォルダ・ファイルの自動更新（2.5秒ごと）を切り替えます"><span class="auto-reload-check" style="display:inline-block;width:16px;text-align:center;font-weight:700;color:var(--accent);">✓</span><span>⚡ 自動更新</span></button>
        <div class="dropdown-divider"></div>
        <div class="dropdown-section-label">★ お気に入り</div>
        <div id="favItemsContainer"></div>
        <div class="dropdown-divider"></div>
        <div class="dropdown-section-label">最近開いた項目（最大10件）</div>
        <div id="recentItemsContainer"></div>
      </div>
    </div>
  </div>
  <div class="toolbar-actions">
    <div class="dropdown" id="topbarMoreDropdown">
      <button id="topbarMoreBtn" class="subbar-more-btn" title="表示設定・ご利用ガイド" aria-label="設定メニュー">⋯</button>
      <div class="dropdown-menu dropdown-menu-right" id="topbarMoreMenu">
        <button class="dropdown-item" id="themeToggleBtn">🌙 ダークモード</button>
        <div class="dropdown-divider"></div>
        <button class="dropdown-item" id="openGuideBtn">📖 ご利用ガイド</button>
        <button class="dropdown-item" id="openAboutBtn">ℹ️ MF Viewerについて</button>
      </div>
    </div>
  </div>
  <input type="file" id="folderInput" webkitdirectory multiple hidden>
  <input type="file" id="filesInput" multiple  hidden>
</header>

<div class="workspace">
  <aside class="sidebar" id="sidebar">
    <div class="sidebar-inner">
      <div class="sidebar-header">
        <input type="text" class="search-input" id="fileFilterInput" placeholder="ファイル名で絞り込み...">
        <div class="sidebar-tree-bar">
          <span class="sidebar-folder-name" id="sidebarFolderName" title=""></span>
          <div class="sidebar-tree-actions">
            <button id="favFolderBtn" class="fav-btn" title="このフォルダをお気に入りに追加" aria-label="お気に入り" disabled>★</button>
            <button id="expandAllBtn" title="すべて展開" aria-label="すべて展開">⊞</button>
            <button id="collapseAllBtn" title="すべて閉じる" aria-label="すべて閉じる">⊟</button>
          </div>
        </div>
      </div>
      <div class="file-list" id="fileList" tabindex="0"></div>
    </div>
  </aside>
  <div class="sidebar-resizer" id="sidebarResizer" title="ドラッグして幅を調整"></div>

  <main class="viewer-main">
    <div class="subbar" id="subbar" style="display:none;">
      <div class="subbar-left">
        <span class="current-path" id="currentPath"></span>
        <span class="badge" id="currentTypeBadge"></span>
        <span class="file-meta-info" id="currentFileMeta"></span>
      </div>
      <div class="subbar-center">
        <div class="find-bar" id="findBar" role="search">
          <span style="font-size:12px;color:var(--text-muted);">🔍</span>
          <input type="text" class="find-input" id="findInput" placeholder="ドキュメント内を検索 (Ctrl+F)">
          <span class="find-count" id="findCount">0 / 0</span>
          <button id="findCaseBtn" title="大文字/小文字を区別">Aa</button>
          <button id="findPrevBtn" title="前の一致 (Shift+Enter)">▲</button>
          <button id="findNextBtn" title="次の一致 (Enter)">▼</button>
          <button id="findClearBtn" title="検索をクリア (Esc)">✕</button>
        </div>
      </div>
      <div class="subbar-right">
        <button type="button" class="perm-regrant-btn" id="permRegrantBtn" style="display:none;" title="フォルダ・ファイルの読み取り権限が切れています。クリックして再許可すると自動更新を再開します">🔒 自動更新を再開</button>
        <div class="subbar-inline" id="subbarControls"></div>
        <div class="dropdown" id="subbarMoreDropdown" style="display:inline-block;">
          <button id="subbarMoreBtn" class="subbar-mode-btn" title="表示モード切替メニュー" aria-label="表示モード">表示モード ▾</button>
          <div class="dropdown-menu dropdown-menu-right" id="subbarMoreMenu">
            <button class="dropdown-item" id="fileViewModeBtn" role="menuitemcheckbox" aria-checked="false" title="メニューバーとフォルダペインを隠してファイル表示に集中します"><span id="fileViewModeCheck" style="display:inline-block;width:16px;text-align:center;font-weight:700;color:var(--accent);"></span><span>📄 ファイル表示</span></button>
            <div id="subbarMoreTopItems"></div>
            <button class="dropdown-item has-check" id="vcsHistoryBtn" role="menuitemcheckbox" aria-checked="false" style="display:none;" title="Git / jj 履歴・差分パネルを開閉します"><span id="vcsHistoryCheck" style="display:inline-block;width:16px;text-align:center;font-weight:700;color:var(--accent);"></span><span>🕒 履歴表示</span></button>
            <div id="subbarMoreFormatItems"></div>
          </div>
        </div>
      </div>
    </div>
    <div class="vcs-past-banner" id="vcsPastBanner">
      <div class="vcs-past-banner-text" id="vcsPastBannerText"></div>
      <button type="button" class="vcs-back-latest-btn" id="vcsBackLatestBtn">最新に戻る</button>
    </div>
    <div class="viewer-body">
      <aside class="outline-dock hidden" id="outlineDock">
        <div class="outline-pane">
          <div class="outline-pane-inner">
            <div class="outline-header">
              <span>📑 ナビゲーション</span>
            </div>
            <div class="outline-list" id="outlineList"></div>
          </div>
        </div>
        <div class="outline-resizer" id="outlineResizer" title="ドラッグして幅を調整"></div>
        <button class="outline-edge-toggle" id="outlineEdgeToggle" title="アウトラインを閉じる" aria-label="アウトライン開閉">‹</button>
      </aside>
      <div class="content-scroll" id="contentArea" tabindex="-1">
        <div class="empty-state">
          <div id="restoreBanner" style="display:none;margin-bottom:20px;padding:14px;border-radius:10px;background:var(--accent-soft);border:1px solid var(--accent);"></div>
          <h2>ローカルファイルをそのまま閲覧</h2>
          <p>
            <strong>Markdown・Marpスライド・Mermaid図・数式・CSV・JSON・画像(PNG/SVG)</strong> を、<br>
            外部サーバーへ一切送信せずブラウザ内だけでレンダリングします。
          </p>
          <p>
            上の「📁 フォルダを開く」から作業フォルダを選ぶか、<br>
            見たいファイルをこの画面にドラッグ＆ドロップしてください。
          </p>
        </div>
      </div>
      <aside class="vcs-dock hidden" id="vcsDock" aria-label="バージョン履歴パネル">
        <div class="vcs-resizer" id="vcsResizer" title="ドラッグして幅を調整"></div>
        <div class="vcs-header">
          <div class="vcs-header-title">
            <span>🕒 履歴</span>
            <button type="button" class="vcs-ref-picker-btn" id="vcsRefPickerBtn" title="ブランチ・タグを切り替え">
              <span id="vcsDockBadge"></span>
              <span aria-hidden="true">▾</span>
            </button>
          </div>
          <button type="button" class="vcs-close-btn" id="vcsDockCloseBtn" title="履歴パネルを閉じる" aria-label="閉じる">✕</button>
        </div>
        <div class="vcs-ref-popover hidden" id="vcsRefPopover" role="dialog" aria-label="ブランチ・タグ選択">
          <input type="text" class="vcs-ref-search" id="vcsRefSearchInput" placeholder="ブランチ・タグを絞り込み..." style="display:none;">
          <div class="vcs-ref-list" id="vcsRefList"></div>
        </div>
        <div class="vcs-scope-tabs">
          <button type="button" class="vcs-scope-tab active" id="vcsScopeFileBtn">📄 このファイル</button>
          <button type="button" class="vcs-scope-tab" id="vcsScopeRepoBtn">📁 全体</button>
        </div>
        <div class="vcs-body" id="vcsDockBody"></div>
      </aside>
    </div>
    <button class="scroll-top-btn" id="scrollTopBtn" title="先頭へ戻る" aria-label="先頭へ戻る">↑</button>
  </main>
</div>
<button type="button" class="pres-exit-btn" id="presExitBtn" title="プレゼン表示メニュー" aria-label="プレゼン表示メニュー">
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/></svg>
</button>
<div class="pres-exit-menu" id="presExitMenu" role="menu" aria-label="プレゼン表示メニュー">
  <button type="button" class="dropdown-item" id="presExitConfirmBtn">🚪 プレゼンを終了</button>
</div>
<button type="button" class="pres-tool-btn" id="presToolBtn" title="ペン・ポインタツール" aria-label="ペン・ポインタツール">
  <span id="presToolIcon" style="display:inline-flex;align-items:center;justify-content:center;"></span>
  <span class="pres-tool-color-dot" id="presToolColorDot"></span>
</button>
<div class="pres-tool-menu" id="presToolMenu" role="menu" aria-label="プレゼンツール">
  <button type="button" class="dropdown-item active" data-pres-tool="laser">🔴 レーザーポインタ</button>
  <button type="button" class="dropdown-item" data-pres-tool="pen">✏️ ペン</button>
  <button type="button" class="dropdown-item" data-pres-tool="highlighter">🖍️ 蛍光ペン</button>
  <button type="button" class="dropdown-item" data-pres-tool="eraser">🧹 消しゴム</button>
  <div class="dropdown-divider"></div>
  <div class="dropdown-section-label">カラーパレット</div>
  <div class="pres-color-row" id="presColorRow">
    <button type="button" class="pres-color-swatch active" data-pres-color="#ef4444" style="background:#ef4444;" title="赤" aria-label="赤"></button>
    <button type="button" class="pres-color-swatch" data-pres-color="#2563eb" style="background:#2563eb;" title="青" aria-label="青"></button>
    <button type="button" class="pres-color-swatch" data-pres-color="#10b981" style="background:#10b981;" title="緑" aria-label="緑"></button>
    <button type="button" class="pres-color-swatch" data-pres-color="#eab308" style="background:#eab308;" title="黄" aria-label="黄"></button>
    <button type="button" class="pres-color-swatch" data-pres-color="#f97316" style="background:#f97316;" title="オレンジ" aria-label="オレンジ"></button>
    <button type="button" class="pres-color-swatch" data-pres-color="#0f172a" style="background:#0f172a;" title="黒" aria-label="黒"></button>
    <button type="button" class="pres-color-swatch" data-pres-color="#ffffff" style="background:#ffffff;" title="白" aria-label="白"></button>
  </div>
  <div class="dropdown-divider"></div>
  <button type="button" class="dropdown-item" id="presClearDrawBtn">🗑️ この画面の描画を消去</button>
</div>
<canvas class="pres-hl-canvas-fixed" id="presFixedHlCanvas"></canvas>
<canvas class="pres-draw-canvas-fixed" id="presFixedCanvas"></canvas>
<button type="button" class="marp-notes-fab" id="marpNotesBtn" title="発表者ノートを表示" aria-label="発表者ノートを表示">
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
  <span class="marp-notes-badge" id="marpNotesBadge"></span>
</button>
<div class="marp-notes-popup" id="marpNotesPopup" role="region" aria-label="発表者ノート">
  <div class="marp-notes-popup-header">
    <span class="marp-notes-popup-title" id="marpNotesPopupTitle">💬 発表者ノート</span>
    <button type="button" class="marp-notes-close-btn" id="marpNotesCloseBtn" title="閉じる" aria-label="発表者ノートを閉じる">✕</button>
  </div>
  <div class="marp-notes-popup-body" id="marpNotesPopupBody"></div>
</div>
<div class="pres-laser-dot" id="presLaserDot" aria-hidden="true"></div>

<script>
""" + hljs_js + "\n</script>\n<script>\n" + marked_js + "\n</script>\n<script>\n" + papa_js + "\n</script>\n<script>\n" + mermaid_js + "\n</script>\n<script>\nwindow.MathJax = { tex: { inlineMath: [['$', '$'], ['\\\\(', '\\\\)']], displayMath: [['$$', '$$'], ['\\\\[', '\\\\]']] }, svg: { fontCache: 'none' }, startup: { typeset: false } };\n" + mathjax_js + "\n</script>\n<script>\n" + git_reader_js + "\n</script>\n" + r"""
<script>
(() => {
  mermaid.initialize({ startOnLoad: false, theme: 'default', securityLevel: 'loose' });

  const savedSplitCompare = (() => { try { return localStorage.getItem('mv_split_compare') === 'true'; } catch (_) { return false; } })();
  const savedShowRaw = (() => { try { return localStorage.getItem('mv_show_raw') === 'true'; } catch (_) { return false; } })();
  const savedSlideGrid = (() => { try { return localStorage.getItem('mv_slide_grid') === 'true'; } catch (_) { return false; } })();
  const savedCodeWrap = (() => { try { return localStorage.getItem('mv_code_wrap') === 'true'; } catch (_) { return false; } })();

  const state = {
    files: new Map(), // relativePath -> { file, ext, url? }
    blobUrls: new Map(), // normalizedPath -> blobUrl
    activePath: null,
    activeSlideTitle: '',
    splitCompare: savedSplitCompare && !savedShowRaw,
    openSeq: 0,
    dirHandle: null,
    fileHandles: new Map(),
    autoReload: true,
    autoReloadRunning: false,
    rootFolderName: '',
    collapsedDirs: new Set(),
    selectedTreePath: null,
    visibleTreeItems: [],
    mdMode: 'auto', // 'auto' | 'doc' | 'slide'
    showRawPref: savedShowRaw,
    mdShowRaw: savedShowRaw,
    mdShowOutline: true,
    outlineScrollHandler: null,
    mmdShowRaw: savedShowRaw,
    slideIndex: 0,
    slideGrid: savedSlideGrid,
    csvEncoding: 'utf-8',
    csvHasHeader: true,
    csvShowRaw: savedShowRaw,
    codeWrapLines: savedCodeWrap,
    csvPage: 0,
    csvPageSize: 100,
    csvSortCol: null,
    csvSortAsc: true,
    csvSearch: '',
    csvSearchCols: null,
    csvColWidths: null,
    jsonRaw: false,
    findEnabled: false,
    findQuery: '',
    findCase: false,
    findMatches: [],
    findIndex: -1,
    csvFindApi: null,
    customStyleEl: null,
    fileViewMode: false,
    presentationMode: false,
    presShowOutline: false,
    presTool: 'laser',
    presColor: '#ef4444',
    presAnnotations: new Map(),
    marpNotesOpen: false,
    vcs: null,
    vcsOpen: (() => { try { return localStorage.getItem('mv_vcs_open') === 'true'; } catch (_) { return false; } })(),
    vcsScope: 'file',
    vcsMode: null,
    vcsDiffMode: 'split',
    vcsExpandedCommit: null,
    vcsSelectedRef: null,
    vcsRefsCache: null,
    vcsRefPopoverOpen: false
  };

  const el = {
    sidebar: document.getElementById('sidebar'),
    sidebarResizer: document.getElementById('sidebarResizer'),
    toggleSidebarBtn: document.getElementById('toggleSidebarBtn'),
    fileMenuDropdown: document.getElementById('fileMenuDropdown'),
    fileMenuBtn: document.getElementById('fileMenuBtn'),
    fileDropdownMenu: document.getElementById('fileDropdownMenu'),
    recentItemsContainer: document.getElementById('recentItemsContainer'),
    openFolderBtn: document.getElementById('openFolderBtn'),
    findBar: document.getElementById('findBar'),
    findInput: document.getElementById('findInput'),
    findCount: document.getElementById('findCount'),
    findCaseBtn: document.getElementById('findCaseBtn'),
    findPrevBtn: document.getElementById('findPrevBtn'),
    findNextBtn: document.getElementById('findNextBtn'),
    findClearBtn: document.getElementById('findClearBtn'),
    autoReloadBtn: document.getElementById('autoReloadBtn'),
    restoreBanner: document.getElementById('restoreBanner'),
    openFilesBtn: document.getElementById('openFilesBtn'),
    folderInput: document.getElementById('folderInput'),
    filesInput: document.getElementById('filesInput'),
    fileFilterInput: document.getElementById('fileFilterInput'),
    sidebarFolderName: document.getElementById('sidebarFolderName'),
    favItemsContainer: document.getElementById('favItemsContainer'),
    favFolderBtn: document.getElementById('favFolderBtn'),
    expandAllBtn: document.getElementById('expandAllBtn'),
    collapseAllBtn: document.getElementById('collapseAllBtn'),
    fileList: document.getElementById('fileList'),
    subbar: document.getElementById('subbar'),
    currentPath: document.getElementById('currentPath'),
    currentTypeBadge: document.getElementById('currentTypeBadge'),
    currentFileMeta: document.getElementById('currentFileMeta'),
    permRegrantBtn: document.getElementById('permRegrantBtn'),
    subbarControls: document.getElementById('subbarControls'),
    subbarMoreDropdown: document.getElementById('subbarMoreDropdown'),
    subbarMoreBtn: document.getElementById('subbarMoreBtn'),
    subbarMoreMenu: document.getElementById('subbarMoreMenu'),
    subbarMoreTopItems: document.getElementById('subbarMoreTopItems'),
    subbarMoreFormatItems: document.getElementById('subbarMoreFormatItems'),
    subbarMoreDivider: document.getElementById('subbarMoreDivider'),
    fileViewModeBtn: document.getElementById('fileViewModeBtn'),
    fileViewModeCheck: document.getElementById('fileViewModeCheck'),
    contentArea: document.getElementById('contentArea'),
    scrollTopBtn: document.getElementById('scrollTopBtn'),
    presExitBtn: document.getElementById('presExitBtn'),
    presExitMenu: document.getElementById('presExitMenu'),
    presExitConfirmBtn: document.getElementById('presExitConfirmBtn'),
    presToolBtn: document.getElementById('presToolBtn'),
    presToolIcon: document.getElementById('presToolIcon'),
    presToolColorDot: document.getElementById('presToolColorDot'),
    presToolMenu: document.getElementById('presToolMenu'),
    presColorRow: document.getElementById('presColorRow'),
    presClearDrawBtn: document.getElementById('presClearDrawBtn'),
    presFixedHlCanvas: document.getElementById('presFixedHlCanvas'),
    presFixedCanvas: document.getElementById('presFixedCanvas'),
    presLaserDot: document.getElementById('presLaserDot'),
    marpNotesBtn: document.getElementById('marpNotesBtn'),
    marpNotesBadge: document.getElementById('marpNotesBadge'),
    marpNotesPopup: document.getElementById('marpNotesPopup'),
    marpNotesPopupTitle: document.getElementById('marpNotesPopupTitle'),
    marpNotesPopupBody: document.getElementById('marpNotesPopupBody'),
    marpNotesCloseBtn: document.getElementById('marpNotesCloseBtn'),
    outlineDock: document.getElementById('outlineDock'),
    outlineList: document.getElementById('outlineList'),
    outlineResizer: document.getElementById('outlineResizer'),
    outlineEdgeToggle: document.getElementById('outlineEdgeToggle'),
    dropOverlay: document.getElementById('dropOverlay'),
    openFileModal: document.getElementById('openFileModal'),
    modalDropzone: document.getElementById('modalDropzone'),
    modalCancelBtn: document.getElementById('modalCancelBtn'),
    modalSelectBtn: document.getElementById('modalSelectBtn'),
    cellDetailModal: document.getElementById('cellDetailModal'),
    cellModalTitle: document.getElementById('cellModalTitle'),
    cellModalBody: document.getElementById('cellModalBody'),
    cellModalCancelBtn: document.getElementById('cellModalCancelBtn'),
    cellModalCopyBtn: document.getElementById('cellModalCopyBtn'),
    topbarMoreDropdown: document.getElementById('topbarMoreDropdown'),
    topbarMoreBtn: document.getElementById('topbarMoreBtn'),
    topbarMoreMenu: document.getElementById('topbarMoreMenu'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    openGuideBtn: document.getElementById('openGuideBtn'),
    guidePromptModal: document.getElementById('guidePromptModal'),
    guidePromptCancelBtn: document.getElementById('guidePromptCancelBtn'),
    guidePromptOpenBtn: document.getElementById('guidePromptOpenBtn'),
    guideErrorModal: document.getElementById('guideErrorModal'),
    guideErrorMsg: document.getElementById('guideErrorMsg'),
    guideErrorCloseBtn: document.getElementById('guideErrorCloseBtn'),
    openAboutBtn: document.getElementById('openAboutBtn'),
    aboutModal: document.getElementById('aboutModal'),
    aboutOkBtn: document.getElementById('aboutOkBtn'),
    aboutCopyBtn: document.getElementById('aboutCopyBtn'),
    vcsHistoryBtn: document.getElementById('vcsHistoryBtn'),
    vcsHistoryCheck: document.getElementById('vcsHistoryCheck'),
    vcsDock: document.getElementById('vcsDock'),
    vcsResizer: document.getElementById('vcsResizer'),
    vcsRefPickerBtn: document.getElementById('vcsRefPickerBtn'),
    vcsDockBadge: document.getElementById('vcsDockBadge'),
    vcsRefPopover: document.getElementById('vcsRefPopover'),
    vcsRefSearchInput: document.getElementById('vcsRefSearchInput'),
    vcsRefList: document.getElementById('vcsRefList'),
    vcsDockCloseBtn: document.getElementById('vcsDockCloseBtn'),
    vcsScopeFileBtn: document.getElementById('vcsScopeFileBtn'),
    vcsScopeRepoBtn: document.getElementById('vcsScopeRepoBtn'),
    vcsDockBody: document.getElementById('vcsDockBody'),
    vcsPastBanner: document.getElementById('vcsPastBanner'),
    vcsPastBannerText: document.getElementById('vcsPastBannerText'),
    vcsBackLatestBtn: document.getElementById('vcsBackLatestBtn')
  };

  const GUIDE_HANDLE_KEY = 'guideDir';

  // Theme toggle & persistence
  function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    el.themeToggleBtn.textContent = isDark ? '☀️ ライトモード' : '🌙 ダークモード';
  }
  try {
    const savedTheme = localStorage.getItem('mv_theme');
    if (savedTheme === 'dark' || savedTheme === 'light') applyTheme(savedTheme);
  } catch (_) {}

  el.themeToggleBtn.addEventListener('click', () => {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const nextTheme = isDark ? 'light' : 'dark';
    applyTheme(nextTheme);
    try { localStorage.setItem('mv_theme', nextTheme); } catch (_) {}
    closeTopbarMoreMenu();
  });

  el.toggleSidebarBtn.addEventListener('click', () => {
    el.sidebar.classList.toggle('collapsed');
  });


  // --- Folder Handle Persistence (IndexedDB) ---
  function openHandleDb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('IndexedDB unavailable'));
      const req = indexedDB.open('multi_viewer_db', 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('handles')) {
          req.result.createObjectStore('handles');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveDirHandle(handle) {
    try {
      const db = await openHandleDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('handles', 'readwrite');
        tx.objectStore('handles').put(handle, 'lastDir');
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      localStorage.setItem('mv_last_dir_name', handle.name || '');
    } catch (err) {
      console.warn('Failed to save dirHandle:', err);
    }
  }

  async function loadDirHandle() {
    try {
      const db = await openHandleDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('handles', 'readonly');
        const req = tx.objectStore('handles').get('lastDir');
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch (_) {
      return null;
    }
  }

  async function collectDirHandleFiles(dirHandle) {
    const collected = [];
    async function walk(handle, prefix) {
      for await (const entry of handle.values()) {
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.kind === 'file') {
          const f = await entry.getFile();
          collected.push({ rel, file: f });
        } else if (entry.kind === 'directory' && !entry.name.startsWith('.git') && entry.name !== '.jj' && entry.name !== 'node_modules') {
          await walk(entry, rel);
        }
      }
    }
    await walk(dirHandle, '');
    return collected;
  }

  async function loadFromDirHandle(dirHandle, preferPath = null, preserveViewState = false) {
    const collected = await collectDirHandleFiles(dirHandle);
    state.dirHandle = dirHandle;
    state.rootFolderName = dirHandle.name || '';
    el.sidebar.classList.remove('collapsed');
    updateFavButtonState();
    await initVcsForDirHandle(dirHandle);
    await loadFileEntries(collected, false, preferPath, { keepDirHandle: true, preserveViewState });
  }


  // --- Recent Items (Max 5) & File Menu Dropdown ---
  function getRecentItems() {
    try {
      const raw = localStorage.getItem('mv_recent_items');
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  async function saveHandleByKey(key, val) {
    try {
      const db = await openHandleDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('handles', 'readwrite');
        tx.objectStore('handles').put(val, key);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    } catch (err) {
      console.warn('saveHandleByKey failed:', err);
    }
  }

  async function loadHandleByKey(key) {
    try {
      const db = await openHandleDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('handles', 'readonly');
        const req = tx.objectStore('handles').get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch (_) {
      return null;
    }
  }

  async function recordRecentItem(item, handleOrFile = null) {
    const key = item.key;
    if (handleOrFile) {
      await saveHandleByKey(key, handleOrFile);
    }
    let list = getRecentItems().filter(x => x.key !== key);
    list.unshift({
      key,
      type: item.type,
      name: item.name,
      path: item.path || item.name,
      ext: item.ext || ''
    });
    list = list.slice(0, 10);
    try { localStorage.setItem('mv_recent_items', JSON.stringify(list)); } catch (_) {}
    renderRecentMenu();
  }

  function closeFileDropdown() {
    el.fileDropdownMenu.classList.remove('visible');
  }

  let recentPruneSeq = 0;
  function renderRecentMenu(skipPrune = false) {
    if (!el.recentItemsContainer) return;
    const list = getRecentItems();
    el.recentItemsContainer.innerHTML = '';
    if (!list.length) {
      el.recentItemsContainer.innerHTML = '<div class="dropdown-empty">履歴はまだありません</div>';
      return;
    }
    for (const item of list) {
      const btn = document.createElement('button');
      btn.className = 'dropdown-item';
      btn.title = item.path || item.name;
      const icon = item.type === 'folder' ? '📁' : getFileIcon(item.ext);
      const kind = item.type === 'folder' ? 'フォルダ' : (item.ext || 'file').toUpperCase();
      btn.innerHTML = `<span>${icon}</span><span class="recent-name">${escapeHtml(item.name)}</span><span class="recent-kind">${escapeHtml(kind)}</span><span class="recent-del" title="履歴から削除" aria-label="履歴から削除">✕</span>`;
      const delBtn = btn.querySelector('.recent-del');
      if (delBtn) {
        delBtn.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          removeRecentItem(item.key);
        };
      }
      btn.onclick = async () => {
        closeFileDropdown();
        await openRecentItem(item);
      };
      el.recentItemsContainer.appendChild(btn);
    }
    if (!skipPrune) {
      const seq = ++recentPruneSeq;
      pruneMissingRecentItems(list, seq);
    }
  }

  function getFavItems() {
    try {
      const raw = localStorage.getItem('mv_favorite_items');
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  function saveFavItems(list) {
    try { localStorage.setItem('mv_favorite_items', JSON.stringify(list)); } catch (_) {}
  }

  function updateFavButtonState() {
    if (!el.favFolderBtn) return;
    if (!state.dirHandle) {
      el.favFolderBtn.disabled = true;
      el.favFolderBtn.classList.remove('is-fav');
      el.favFolderBtn.title = 'フォルダを開くとお気に入りに登録できます';
      return;
    }
    el.favFolderBtn.disabled = false;
    const name = state.dirHandle.name || state.rootFolderName || '';
    const key = `dir:${name}`;
    const isFav = getFavItems().some(x => x.key === key);
    el.favFolderBtn.classList.toggle('is-fav', isFav);
    el.favFolderBtn.title = isFav ? 'お気に入りから解除' : 'このフォルダをお気に入りに追加';
  }

  function removeFavItem(key) {
    const list = getFavItems().filter(x => x.key !== key);
    saveFavItems(list);
    updateFavButtonState();
    renderFavMenu();
  }

  function renderFavMenu() {
    if (!el.favItemsContainer) return;
    const list = getFavItems();
    el.favItemsContainer.innerHTML = '';
    if (!list.length) {
      el.favItemsContainer.innerHTML = '<div class="dropdown-empty">お気に入りはまだありません</div>';
      return;
    }
    for (const item of list) {
      const btn = document.createElement('button');
      btn.className = 'dropdown-item';
      btn.title = item.path || item.name;
      btn.innerHTML = `<span>⭐</span><span class="recent-name">${escapeHtml(item.name)}</span><span class="recent-kind">お気に入り</span><span class="recent-del" title="お気に入りから削除" aria-label="お気に入りから削除">✕</span>`;
      const delBtn = btn.querySelector('.recent-del');
      if (delBtn) {
        delBtn.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          removeFavItem(item.key);
        };
      }
      btn.onclick = async () => {
        closeFileDropdown();
        await openRecentItem(item);
      };
      el.favItemsContainer.appendChild(btn);
    }
  }

  async function pruneMissingRecentItems(list, seq) {
    const missingKeys = [];
    for (const item of list) {
      if (seq !== recentPruneSeq) return;
      try {
        const stored = await loadHandleByKey(item.key);
        if (!stored) {
          missingKeys.push(item.key);
          continue;
        }
        if (typeof stored.queryPermission === 'function') {
          const perm = await stored.queryPermission({ mode: 'read' });
          if (perm === 'granted') {
            if (item.type === 'folder' && typeof stored.values === 'function') {
              await stored.values().next();
            } else if (item.type !== 'folder' && typeof stored.getFile === 'function') {
              await stored.getFile();
            }
          }
        }
      } catch (err) {
        if (err && (err.name === 'NotFoundError' || err.name === 'TypeMismatchError')) {
          missingKeys.push(item.key);
        }
      }
    }
    if (seq !== recentPruneSeq || !missingKeys.length) return;
    const filtered = getRecentItems().filter(x => !missingKeys.includes(x.key));
    try { localStorage.setItem('mv_recent_items', JSON.stringify(filtered)); } catch (_) {}
    renderRecentMenu(true);
  }

  function removeRecentItem(key) {
    const list = getRecentItems().filter(x => x.key !== key);
    try { localStorage.setItem('mv_recent_items', JSON.stringify(list)); } catch (_) {}
    renderRecentMenu(true);
  }

  async function openRecentItem(item) {
    if (item.type === 'folder') {
      const handle = await loadHandleByKey(item.key);
      if (!handle) {
        removeRecentItem(item.key);
        alert('このフォルダの参照が見つかりません。履歴から削除しました。もう一度「フォルダを開く」から選択してください。');
        return;
      }
      try {
        let perm = await handle.queryPermission({ mode: 'read' });
        if (perm !== 'granted') perm = await handle.requestPermission({ mode: 'read' });
        if (perm === 'granted') {
          await saveDirHandle(handle);
          await loadFromDirHandle(handle);
        }
      } catch (err) {
        console.warn('Failed to reopen recent folder:', err);
        if (err && (err.name === 'NotFoundError' || err.name === 'TypeMismatchError')) {
          removeRecentItem(item.key);
          alert(`フォルダ「${item.name}」は名前変更または削除されたため見つかりません。履歴から削除しました。`);
        }
      }
      return;
    }
    // File item
    if (state.files.has(item.path)) {
      await openFile(item.path);
      return;
    }
    const stored = await loadHandleByKey(item.key);
    if (!stored) {
      removeRecentItem(item.key);
      alert('このファイルの参照が見つかりません。履歴から削除しました。もう一度開いてください。');
      return;
    }
    try {
      let f = stored;
      if (typeof stored.getFile === 'function') {
        let perm = await stored.queryPermission({ mode: 'read' });
        if (perm !== 'granted') perm = await stored.requestPermission({ mode: 'read' });
        if (perm !== 'granted') return;
        f = await stored.getFile();
      }
      el.sidebar.classList.add('collapsed');
      loadFileEntries([{ rel: f.name, file: f, handle: typeof stored.getFile === 'function' ? stored : null }], false);
    } catch (err) {
      console.warn('Failed to reopen recent file:', err);
      if (err && (err.name === 'NotFoundError' || err.name === 'TypeMismatchError')) {
        removeRecentItem(item.key);
        alert(`ファイル「${item.name}」は名前変更または削除されたため見つかりません。履歴から削除しました。`);
      }
    }
  }

  function clearSubbarMenu() {
    if (el.subbarMoreTopItems) el.subbarMoreTopItems.innerHTML = '';
    if (el.subbarMoreFormatItems) el.subbarMoreFormatItems.innerHTML = '';
    if (el.subbarMoreDropdown) el.subbarMoreDropdown.style.display = 'inline-block';
  }
  function resetSubbarAll() {
    el.subbarControls.innerHTML = '';
    clearSubbarMenu();
  }
  function closeSubbarMoreMenu() {
    if (el.subbarMoreMenu) el.subbarMoreMenu.classList.remove('visible');
  }
  function addSubbarMenuBtn(btn, prepend = false, slot = 'format') {
    const container = slot === 'top' ? el.subbarMoreTopItems : el.subbarMoreFormatItems;
    if (!container || !el.subbarMoreDropdown) return;
    btn.classList.add('dropdown-item');
    if (prepend) container.prepend(btn);
    else container.appendChild(btn);
    el.subbarMoreDropdown.style.display = 'inline-block';
  }

  function updateCurrentPathDisplay() {
    if (!el.currentPath) return;
    const p = state.activePath || '';
    if (!p) {
      el.currentPath.textContent = '';
      el.currentPath.title = '';
      return;
    }
    const display = state.fileViewMode ? (p.split('/').pop() || p) : p;
    el.currentPath.textContent = display;
    el.currentPath.title = state.activeSlideTitle ? `${p} (${state.activeSlideTitle})` : p;
  }

  function setMenuCheckBtnState(btn, label, isActive) {
    if (!btn) return;
    btn.classList.add('has-check');
    btn.setAttribute('role', 'menuitemcheckbox');
    btn.setAttribute('aria-checked', String(!!isActive));
    btn.classList.toggle('active', !!isActive);
    btn.innerHTML = `<span style="display:inline-block;width:16px;text-align:center;font-weight:700;color:var(--accent);">${isActive ? '✓' : ''}</span><span>${escapeHtml(label)}</span>`;
  }

  function setCompareMenuBtnState(btn, isActive) {
    setMenuCheckBtnState(btn, '⚖️ 比較表示', isActive);
  }

  function setSplitCompare(val) {
    state.splitCompare = !!val;
    try { localStorage.setItem('mv_split_compare', String(state.splitCompare)); } catch (_) {}
    if (state.splitCompare) setShowRaw(false);
  }

  function setShowRaw(val) {
    const v = !!val;
    state.showRawPref = v;
    state.mdShowRaw = v;
    state.mmdShowRaw = v;
    state.csvShowRaw = v;
    state.jsonRaw = v;
    try { localStorage.setItem('mv_show_raw', String(v)); } catch (_) {}
    if (v) setSplitCompare(false);
  }

  function setSlideGrid(val) {
    state.slideGrid = !!val;
    try { localStorage.setItem('mv_slide_grid', String(state.slideGrid)); } catch (_) {}
  }

  function setCodeWrap(val) {
    state.codeWrapLines = !!val;
    try { localStorage.setItem('mv_code_wrap', String(state.codeWrapLines)); } catch (_) {}
  }

  function applyFileViewMode() {
    const active = !!(state.fileViewMode && state.activePath);
    document.body.classList.toggle('file-view-mode', active);
    if (el.fileViewModeBtn) {
      el.fileViewModeBtn.setAttribute('aria-checked', String(state.fileViewMode));
      el.fileViewModeBtn.classList.toggle('active', !!state.fileViewMode);
    }
    if (el.fileViewModeCheck) el.fileViewModeCheck.textContent = state.fileViewMode ? '✓' : '';
    updateCurrentPathDisplay();
  }

  function hidePresLaser() {
    if (el.presLaserDot) {
      el.presLaserDot.classList.remove('visible', 'clicking');
    }
  }

  function applyPresentationMode() {
    const active = !!(state.presentationMode && state.activePath);
    document.body.classList.toggle('presentation-mode', active);
    if (el.subbar) el.subbar.style.display = active ? 'none' : (state.activePath ? 'flex' : 'none');
    if (!active) hidePresLaser();
  }

  function updatePresentationSlideScale() {
    const stageEl = document.querySelector('.slide-stage');
    const frameEl = stageEl ? stageEl.querySelector('.marp-slide-frame') : null;
    const slideEl = stageEl ? stageEl.querySelector('.marp-slide') : null;
    if (!slideEl) return;
    if (state.presentationMode) {
      if (frameEl) { frameEl.style.width = ''; frameEl.style.height = ''; }
      slideEl.style.width = '';
      slideEl.style.height = '';
      slideEl.style.maxWidth = '';
      slideEl.style.transformOrigin = 'center center';
      const availW = Math.max(320, (el.contentArea ? el.contentArea.clientWidth : window.innerWidth) - 32);
      const availH = Math.max(180, (el.contentArea ? el.contentArea.clientHeight : window.innerHeight) - 24);
      const scale = Math.min(availW / 960, availH / 540);
      slideEl.style.transform = `scale(${scale})`;
      return;
    }
    const parentPane = stageEl.closest('.compare-pane-left') || el.contentArea;
    const cs = parentPane ? getComputedStyle(parentPane) : null;
    const padX = cs ? (parseFloat(cs.paddingLeft || 0) + parseFloat(cs.paddingRight || 0)) : 48;
    const availW = parentPane ? Math.max(240, parentPane.clientWidth - padX) : 960;
    if (availW >= 960) {
      if (frameEl) { frameEl.style.width = ''; frameEl.style.height = ''; }
      slideEl.style.width = '';
      slideEl.style.height = '';
      slideEl.style.maxWidth = '';
      slideEl.style.transformOrigin = '';
      slideEl.style.transform = '';
      return;
    }
    const targetW = Math.max(480, availW);
    const scale = targetW / 960;
    if (frameEl) {
      frameEl.style.width = `${Math.round(960 * scale)}px`;
      frameEl.style.height = `${Math.round(540 * scale)}px`;
    }
    slideEl.style.width = '960px';
    slideEl.style.height = '540px';
    slideEl.style.maxWidth = 'none';
    slideEl.style.transformOrigin = 'top left';
    slideEl.style.transform = `scale(${scale})`;
  }
  window.addEventListener('resize', updatePresentationSlideScale);

  let wasInFullscreen = false;
  function getFullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }
  function requestPresentationFullscreen() {
    try {
      if (getFullscreenElement()) return;
      const root = document.documentElement;
      const fn = root.requestFullscreen || root.webkitRequestFullscreen;
      if (fn) {
        const res = fn.call(root);
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch (_) {}
  }
  function exitPresentationFullscreen() {
    try {
      if (!getFullscreenElement()) return;
      const fn = document.exitFullscreen || document.webkitExitFullscreen;
      if (fn) {
        const res = fn.call(document);
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch (_) {}
  }
  function onFullscreenChange() {
    const inFs = !!getFullscreenElement();
    if (inFs) {
      wasInFullscreen = true;
      updatePresentationSlideScale();
      requestAnimationFrame(updatePresentationSlideScale);
    } else if (wasInFullscreen) {
      wasInFullscreen = false;
      if (state.presentationMode) exitPresentationMode();
    }
  }
  document.addEventListener('fullscreenchange', onFullscreenChange);
  document.addEventListener('webkitfullscreenchange', onFullscreenChange);

  const PRES_TOOL_ICONS = {
    laser: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3" fill="#ef4444" stroke="#ef4444"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12M4.93 19.07l2.12-2.12M16.95 7.05l2.12-2.12"/></svg>',
    pen: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    highlighter: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/></svg>',
    eraser: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/></svg>'
  };

  function closePresToolMenu() {
    if (el.presToolMenu) el.presToolMenu.classList.remove('open');
    if (el.presToolBtn) el.presToolBtn.classList.remove('open');
  }
  function closePresExitMenu() {
    if (el.presExitMenu) el.presExitMenu.classList.remove('open');
    if (el.presExitBtn) el.presExitBtn.classList.remove('open');
  }

  function applyPresToolState() {
    const t = state.presTool;
    const isDrawing = state.presentationMode && t !== 'laser';
    document.body.classList.toggle('pres-drawing-active', isDrawing);
    document.body.classList.toggle('pres-tool-pen', state.presentationMode && t === 'pen');
    document.body.classList.toggle('pres-tool-highlighter', state.presentationMode && t === 'highlighter');
    document.body.classList.toggle('pres-tool-eraser', state.presentationMode && t === 'eraser');
    if (t === 'eraser') hidePresLaser();
    if (el.presLaserDot) {
      el.presLaserDot.classList.toggle('pres-pointer-pen', t === 'pen');
      el.presLaserDot.classList.toggle('pres-pointer-highlighter', t === 'highlighter');
      el.presLaserDot.style.background = t === 'pen' ? state.presColor : '';
    }
    if (el.presToolIcon) el.presToolIcon.innerHTML = PRES_TOOL_ICONS[t] || PRES_TOOL_ICONS.laser;
    if (el.presToolColorDot) {
      const showDot = t === 'pen' || t === 'highlighter';
      el.presToolColorDot.classList.toggle('visible', showDot);
      el.presToolColorDot.style.background = t === 'highlighter' ? '#ffff00' : state.presColor;
    }
    if (el.presToolMenu) {
      el.presToolMenu.querySelectorAll('[data-pres-tool]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.presTool === t);
      });
    }
    if (el.presColorRow) {
      el.presColorRow.querySelectorAll('[data-pres-color]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.presColor === state.presColor);
      });
    }
  }

  function getPresAnnotationKey() {
    if (state.activeMarpSlides && !state.slideGrid) {
      return `${state.activePath || ''}::slide-${state.slideIndex}`;
    }
    return `${state.activePath || ''}::doc`;
  }

  function drawStrokeListOnCanvas(canvas, strokes) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!strokes || !strokes.length) return;
    for (const s of strokes) {
      if (!s.points || !s.points.length) continue;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = s.color;
      ctx.fillStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.globalAlpha = s.tool === 'highlighter' ? 0.88 : 1;
      if (s.points.length === 1) {
        ctx.beginPath();
        ctx.arc(s.points[0].x, s.points[0].y, s.width / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(s.points[0].x, s.points[0].y);
        for (let i = 1; i < s.points.length; i++) {
          ctx.lineTo(s.points[i].x, s.points[i].y);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function redrawPresCanvas(canvas, key) {
    if (!canvas) return;
    const strokes = state.presAnnotations.get(key) || [];
    const hlCanvas = canvas.previousElementSibling && (canvas.previousElementSibling.classList.contains('pres-hl-canvas') || canvas.previousElementSibling.id === 'presFixedHlCanvas')
      ? canvas.previousElementSibling
      : null;
    if (hlCanvas) {
      drawStrokeListOnCanvas(hlCanvas, strokes.filter(s => s.tool === 'highlighter'));
      drawStrokeListOnCanvas(canvas, strokes.filter(s => s.tool !== 'highlighter'));
    } else {
      drawStrokeListOnCanvas(canvas, strokes);
    }
  }

  function distToSegmentSq(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    if (dx === 0 && dy === 0) return (px - x1) * (px - x1) + (py - y1) * (py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
    const nx = x1 + t * dx;
    const ny = y1 + t * dy;
    return (px - nx) * (px - nx) + (py - ny) * (py - ny);
  }

  function erasePresAtPoint(canvas, key, x, y, radius = 22) {
    const strokes = state.presAnnotations.get(key);
    if (!strokes || !strokes.length) return;
    let changed = false;
    const kept = strokes.filter(s => {
      const thr = radius + (s.width || 6) / 2;
      const thrSq = thr * thr;
      const pts = s.points;
      if (!pts || !pts.length) return false;
      if (pts.length === 1) {
        if ((x - pts[0].x) ** 2 + (y - pts[0].y) ** 2 <= thrSq) { changed = true; return false; }
        return true;
      }
      for (let i = 0; i < pts.length - 1; i++) {
        if (distToSegmentSq(x, y, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y) <= thrSq) {
          changed = true;
          return false;
        }
      }
      return true;
    });
    if (changed) {
      if (kept.length) state.presAnnotations.set(key, kept);
      else state.presAnnotations.delete(key);
      redrawPresCanvas(canvas, key);
    }
  }

  function bindPresCanvasEvents(canvas) {
    if (!canvas || canvas.dataset.presBound === '1') return;
    canvas.dataset.presBound = '1';
    let activeStroke = null;
    let activeKey = '';
    let erasing = false;
    const getPt = (e) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
        y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height
      };
    };
    canvas.addEventListener('pointerdown', (e) => {
      if (!state.presentationMode || state.presTool === 'laser' || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      closePresToolMenu();
      activeKey = getPresAnnotationKey();
      const pt = getPt(e);
      canvas.setPointerCapture(e.pointerId);
      if (state.presTool === 'eraser') {
        erasing = true;
        erasePresAtPoint(canvas, activeKey, pt.x, pt.y);
        return;
      }
      const isHl = state.presTool === 'highlighter';
      activeStroke = {
        tool: state.presTool,
        color: isHl ? '#ffff00' : state.presColor,
        width: isHl ? 28 : 5,
        points: [pt]
      };
      const list = state.presAnnotations.get(activeKey) || [];
      list.push(activeStroke);
      state.presAnnotations.set(activeKey, list);
      redrawPresCanvas(canvas, activeKey);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!activeStroke && !erasing) return;
      const pt = getPt(e);
      if (erasing) {
        erasePresAtPoint(canvas, activeKey, pt.x, pt.y);
        return;
      }
      const prev = activeStroke.points[activeStroke.points.length - 1];
      if ((pt.x - prev.x) ** 2 + (pt.y - prev.y) ** 2 >= 4) {
        activeStroke.points.push(pt);
        redrawPresCanvas(canvas, activeKey);
      }
    });
    const endDraw = (e) => {
      activeStroke = null;
      erasing = false;
      try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
    };
    canvas.addEventListener('pointerup', endDraw);
    canvas.addEventListener('pointercancel', endDraw);
  }

  function syncPresCanvas() {
    const slideEl = document.querySelector('.slide-stage .marp-slide');
    if (slideEl && state.activeMarpSlides && !state.slideGrid) {
      document.body.classList.remove('pres-has-fixed-canvas');
      let hlCanvas = slideEl.querySelector('.pres-hl-canvas');
      if (!hlCanvas) {
        hlCanvas = document.createElement('canvas');
        hlCanvas.className = 'pres-hl-canvas';
        hlCanvas.width = 1920;
        hlCanvas.height = 1080;
        slideEl.appendChild(hlCanvas);
      }
      let canvas = slideEl.querySelector('.pres-draw-canvas');
      if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.className = 'pres-draw-canvas';
        canvas.width = 1920;
        canvas.height = 1080;
        slideEl.appendChild(canvas);
        bindPresCanvasEvents(canvas);
      }
      redrawPresCanvas(canvas, getPresAnnotationKey());
    } else if (state.presentationMode && el.presFixedCanvas) {
      document.body.classList.add('pres-has-fixed-canvas');
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(window.innerWidth * dpr);
      const h = Math.round(window.innerHeight * dpr);
      if (el.presFixedHlCanvas && (el.presFixedHlCanvas.width !== w || el.presFixedHlCanvas.height !== h)) {
        el.presFixedHlCanvas.width = w;
        el.presFixedHlCanvas.height = h;
      }
      if (el.presFixedCanvas.width !== w || el.presFixedCanvas.height !== h) {
        el.presFixedCanvas.width = w;
        el.presFixedCanvas.height = h;
      }
      bindPresCanvasEvents(el.presFixedCanvas);
      redrawPresCanvas(el.presFixedCanvas, getPresAnnotationKey());
    } else {
      document.body.classList.remove('pres-has-fixed-canvas');
    }
  }

  applyPresToolState();

  if (el.presToolBtn && el.presToolMenu) {
    el.presToolBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      closePresExitMenu();
      const isOpen = el.presToolMenu.classList.toggle('open');
      el.presToolBtn.classList.toggle('open', isOpen);
    });
    el.presToolMenu.addEventListener('click', (e) => e.stopPropagation());
    el.presToolMenu.querySelectorAll('[data-pres-tool]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.presTool = btn.dataset.presTool;
        applyPresToolState();
        closePresToolMenu();
      });
    });
    if (el.presColorRow) {
      el.presColorRow.querySelectorAll('[data-pres-color]').forEach(btn => {
        btn.addEventListener('click', () => {
          state.presColor = btn.dataset.presColor;
          if (state.presTool !== 'pen') {
            state.presTool = 'pen';
          }
          applyPresToolState();
          closePresToolMenu();
        });
      });
    }
    if (el.presClearDrawBtn) {
      el.presClearDrawBtn.addEventListener('click', () => {
        state.presAnnotations.delete(getPresAnnotationKey());
        syncPresCanvas();
        closePresToolMenu();
      });
    }
    window.addEventListener('click', (e) => {
      if (!el.presToolMenu.contains(e.target) && !el.presToolBtn.contains(e.target)) {
        closePresToolMenu();
      }
    });
  }

  function enterPresentationMode() {
    if (!state.activePath) return;
    state.presentationMode = true;
    state.presShowOutline = false;
    try { localStorage.setItem('mv_presentation_mode', 'true'); } catch (_) {}
    requestPresentationFullscreen();
    applyPresentationMode();
    applyPresToolState();
    applyOutlineState();
    updateScrollTopBtn();
    updatePresentationSlideScale();
    syncPresCanvas();
    requestAnimationFrame(updatePresentationSlideScale);
    if (el.contentArea) el.contentArea.focus({ preventScroll: true });
  }

  function exitPresentationMode() {
    if (!state.presentationMode) return;
    state.presentationMode = false;
    state.fileViewMode = true;
    state.presTool = 'laser';
    state.presAnnotations.clear();
    closePresToolMenu();
    closePresExitMenu();
    try {
      localStorage.setItem('mv_presentation_mode', 'false');
      localStorage.setItem('mv_file_view_mode', 'true');
    } catch (_) {}
    exitPresentationFullscreen();
    applyPresentationMode();
    applyPresToolState();
    applyFileViewMode();
    applyOutlineState();
    updateScrollTopBtn();
    updatePresentationSlideScale();
    syncPresCanvas();
  }

  if (el.presExitBtn && el.presExitMenu) {
    el.presExitBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      closePresToolMenu();
      const isOpen = el.presExitMenu.classList.toggle('open');
      el.presExitBtn.classList.toggle('open', isOpen);
    });
    el.presExitMenu.addEventListener('click', (e) => e.stopPropagation());
    if (el.presExitConfirmBtn) {
      el.presExitConfirmBtn.addEventListener('click', () => {
        closePresExitMenu();
        exitPresentationMode();
      });
    }
    window.addEventListener('click', (e) => {
      if (!el.presExitMenu.contains(e.target) && !el.presExitBtn.contains(e.target)) {
        closePresExitMenu();
      }
    });
  }

  function hideMarpNotesUI() {
    state.marpNotesOpen = false;
    if (el.marpNotesBtn) el.marpNotesBtn.classList.remove('visible', 'active');
    if (el.marpNotesBadge) { el.marpNotesBadge.textContent = ''; el.marpNotesBadge.classList.remove('visible'); }
    if (el.marpNotesPopup) el.marpNotesPopup.classList.remove('open');
  }

  function updateMarpNotesUI(notes, slideIdx, totalSlides) {
    if (!el.marpNotesBtn || !el.marpNotesPopup) return;
    const count = Array.isArray(notes) ? notes.length : 0;
    const showFab = count > 0 || state.marpNotesOpen;
    el.marpNotesBtn.classList.toggle('visible', showFab);
    el.marpNotesBtn.classList.toggle('active', state.marpNotesOpen);
    if (el.marpNotesBadge) {
      el.marpNotesBadge.textContent = count > 1 ? String(count) : '';
      el.marpNotesBadge.classList.toggle('visible', count > 1);
    }
    if (el.marpNotesPopupTitle) {
      el.marpNotesPopupTitle.textContent = `💬 発表者ノート (${slideIdx + 1} / ${totalSlides})`;
    }
    if (el.marpNotesPopupBody) {
      el.marpNotesPopupBody.innerHTML = count > 0
        ? escapeHtml(notes.join('\n\n')).replace(/\n/g, '<br>')
        : '<span class="marp-notes-empty">このスライドに発表者ノートはありません</span>';
    }
    el.marpNotesPopup.classList.toggle('open', state.marpNotesOpen);
  }

  if (el.marpNotesBtn) {
    el.marpNotesBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.marpNotesOpen = !state.marpNotesOpen;
      el.marpNotesBtn.classList.toggle('active', state.marpNotesOpen);
      if (el.marpNotesPopup) el.marpNotesPopup.classList.toggle('open', state.marpNotesOpen);
    });
  }
  if (el.marpNotesCloseBtn) {
    el.marpNotesCloseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.marpNotesOpen = false;
      if (el.marpNotesBtn) el.marpNotesBtn.classList.remove('active');
      if (el.marpNotesPopup) el.marpNotesPopup.classList.remove('open');
    });
  }

  const updatePresPointerPos = (e) => {
    if (!state.presentationMode || !el.presLaserDot || state.presTool === 'eraser') {
      hidePresLaser();
      return;
    }
    if (e.target && e.target.closest && e.target.closest('#outlineDock, #presExitBtn, #presExitMenu, #presToolBtn, #presToolMenu, #marpNotesBtn, #marpNotesPopup, .modal-backdrop')) {
      hidePresLaser();
      return;
    }
    el.presLaserDot.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
    el.presLaserDot.classList.add('visible');
  };
  window.addEventListener('pointermove', updatePresPointerPos, { passive: true });
  window.addEventListener('mousemove', updatePresPointerPos, { passive: true });
  window.addEventListener('mousedown', () => {
    if (state.presentationMode && el.presLaserDot && el.presLaserDot.classList.contains('visible')) {
      el.presLaserDot.classList.add('clicking');
    }
  });
  window.addEventListener('mouseup', () => {
    if (el.presLaserDot) el.presLaserDot.classList.remove('clicking');
  });
  document.addEventListener('mouseleave', hidePresLaser);
  window.addEventListener('blur', hidePresLaser);

  try {
    if (localStorage.getItem('mv_file_view_mode') === 'true') state.fileViewMode = true;
    if (localStorage.getItem('mv_presentation_mode') === 'true') state.presentationMode = true;
  } catch (_) {}
  applyFileViewMode();
  applyPresentationMode();

  if (el.fileViewModeBtn) {
    el.fileViewModeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.fileViewMode = !state.fileViewMode;
      try { localStorage.setItem('mv_file_view_mode', String(state.fileViewMode)); } catch (_) {}
      applyFileViewMode();
      closeSubbarMoreMenu();
    });
  }

  function closeTopbarMoreMenu() {
    if (el.topbarMoreMenu) el.topbarMoreMenu.classList.remove('visible');
  }

  if (el.topbarMoreBtn) {
    el.topbarMoreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeFileDropdown();
      closeSubbarMoreMenu();
      el.topbarMoreMenu.classList.toggle('visible');
    });
  }

  if (el.openGuideBtn) {
    el.openGuideBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      closeTopbarMoreMenu();
      await openGuide();
    });
  }

  function openAboutModal() {
    if (el.aboutCopyBtn) el.aboutCopyBtn.textContent = 'Copy';
    if (el.aboutModal) el.aboutModal.classList.add('visible');
  }
  function closeAboutModal() {
    if (el.aboutModal) el.aboutModal.classList.remove('visible');
  }
  if (el.openAboutBtn) {
    el.openAboutBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeTopbarMoreMenu();
      openAboutModal();
    });
  }
  if (el.aboutOkBtn) el.aboutOkBtn.addEventListener('click', closeAboutModal);
  if (el.aboutModal) {
    el.aboutModal.addEventListener('click', (e) => {
      if (e.target === el.aboutModal) closeAboutModal();
    });
  }
  if (el.aboutCopyBtn) {
    el.aboutCopyBtn.addEventListener('click', async () => {
      const aboutText = `MF Viewer\nVersion """ + version_str + r"""\nCopyright © hinastory`;
      try {
        await navigator.clipboard.writeText(aboutText);
        el.aboutCopyBtn.textContent = 'Copied!';
        setTimeout(() => { el.aboutCopyBtn.textContent = 'Copy'; }, 1500);
      } catch (_) {}
    });
  }

  if (el.subbarMoreBtn) {
    el.subbarMoreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeFileDropdown();
      closeTopbarMoreMenu();
      el.subbarMoreMenu.classList.toggle('visible');
    });
  }

  el.fileMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeSubbarMoreMenu();
    closeTopbarMoreMenu();
    renderRecentMenu();
    el.fileDropdownMenu.classList.toggle('visible');
  });

  window.addEventListener('click', (e) => {
    if (!el.fileMenuDropdown.contains(e.target)) {
      closeFileDropdown();
    }
    if (el.topbarMoreDropdown && !el.topbarMoreDropdown.contains(e.target)) {
      closeTopbarMoreMenu();
    }
    if (el.subbarMoreDropdown && !el.subbarMoreDropdown.contains(e.target)) {
      closeSubbarMoreMenu();
    }
    const csvColDd = document.getElementById('csvColDropdown');
    const csvColMenuEl = document.getElementById('csvColMenu');
    if (csvColMenuEl && csvColDd && !csvColDd.contains(e.target)) {
      csvColMenuEl.classList.remove('visible');
    }
  });

  // File loading
  el.openFolderBtn.addEventListener('click', async () => {
    closeFileDropdown();
    if (window.showDirectoryPicker) {
      try {
        const dirHandle = await window.showDirectoryPicker({ mode: 'read' });
        await saveDirHandle(dirHandle);
        await recordRecentItem({ key: `dir:${dirHandle.name}`, type: 'folder', name: dirHandle.name, path: dirHandle.name }, dirHandle);
        await loadFromDirHandle(dirHandle);
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }
    el.folderInput.click();
  });

  function applyAutoReloadBtn() {
    if (!el.autoReloadBtn) return;
    el.autoReloadBtn.setAttribute('aria-checked', String(state.autoReload));
    const chk = el.autoReloadBtn.querySelector('.auto-reload-check');
    if (chk) chk.textContent = state.autoReload ? '✓' : '';
  }
  try {
    const savedAuto = localStorage.getItem('mv_auto_reload');
    if (savedAuto === 'false') state.autoReload = false;
  } catch (_) {}
  applyAutoReloadBtn();

  el.autoReloadBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    state.autoReload = !state.autoReload;
    applyAutoReloadBtn();
    try { localStorage.setItem('mv_auto_reload', String(state.autoReload)); } catch (_) {}
    if (!state.autoReload) setPermRegrantVisible(false);
    else checkAutoReload();
  });

  function setPermRegrantVisible(show) {
    if (el.permRegrantBtn) el.permRegrantBtn.style.display = show ? 'inline-flex' : 'none';
  }

  if (el.permRegrantBtn) {
    el.permRegrantBtn.addEventListener('click', async () => {
      try {
        if (state.dirHandle) {
          const res = await state.dirHandle.requestPermission({ mode: 'read' });
          if (res === 'granted') {
            setPermRegrantVisible(false);
            await checkAutoReload();
          }
        } else if (state.fileHandles.size > 0) {
          let allGranted = true;
          for (const handle of state.fileHandles.values()) {
            let p = await handle.queryPermission({ mode: 'read' });
            if (p !== 'granted') p = await handle.requestPermission({ mode: 'read' });
            if (p !== 'granted') allGranted = false;
          }
          if (allGranted) {
            setPermRegrantVisible(false);
            await checkAutoReload();
          }
        }
      } catch (err) {
        console.warn('Permission re-grant failed:', err);
      }
    });
  }

  async function checkAutoReload() {
    if (!state.autoReload) { setPermRegrantVisible(false); return; }
    if (state.autoReloadRunning || document.hidden) return;
    if (!state.dirHandle && state.fileHandles.size === 0) { setPermRegrantVisible(false); return; }
    state.autoReloadRunning = true;
    try {
      if (state.dirHandle) {
        const perm = await state.dirHandle.queryPermission({ mode: 'read' });
        if (perm !== 'granted') { setPermRegrantVisible(true); return; }
        setPermRegrantVisible(false);
        const collected = await collectDirHandleFiles(state.dirHandle);
        const nextMap = new Map();
        for (const { rel, file } of collected) {
          const norm = rel.replace(/\\/g, '/').replace(/^\.\//, '').normalize('NFC');
          const ext = getExt(norm);
          if (!SUPPORTED_EXTS.has(ext)) continue;
          nextMap.set(norm, { file, ext });
        }
        let treeChanged = nextMap.size !== state.files.size;
        const updatedPaths = [];
        let imgUpdated = false;
        let cssUpdated = false;
        for (const [norm, nextInfo] of nextMap.entries()) {
          const prev = state.files.get(norm);
          if (!prev) {
            treeChanged = true;
            updatedPaths.push(norm);
            if (nextInfo.ext === 'css') cssUpdated = true;
          } else if (prev.file.lastModified !== nextInfo.file.lastModified || prev.file.size !== nextInfo.file.size) {
            updatedPaths.push(norm);
            if (IMG_EXTS.has(nextInfo.ext)) imgUpdated = true;
            if (nextInfo.ext === 'css') cssUpdated = true;
          }
        }
        if (!treeChanged && updatedPaths.length === 0) return;

        const rebuilt = new Map();
        const sortedKeys = Array.from(nextMap.keys()).sort((a, b) => a.localeCompare(b, 'ja'));
        for (const norm of sortedKeys) {
          const { file, ext } = nextMap.get(norm);
          const prev = state.files.get(norm);
          const unchanged = prev && prev.file.lastModified === file.lastModified && prev.file.size === file.size;
          const isMarp = unchanged ? prev.isMarp : ((ext === 'md' || ext === 'markdown') ? await detectMarpFile(file) : false);
          if (prev && prev.isMarp !== isMarp) treeChanged = true;
          rebuilt.set(norm, { file, ext, isMarp });
          if (IMG_EXTS.has(ext) && !unchanged) {
            const oldUrl = state.blobUrls.get(norm);
            if (oldUrl) URL.revokeObjectURL(oldUrl);
            state.blobUrls.set(norm, URL.createObjectURL(file));
          }
        }
        for (const [oldPath, oldUrl] of Array.from(state.blobUrls.entries())) {
          if (!rebuilt.has(oldPath)) {
            URL.revokeObjectURL(oldUrl);
            state.blobUrls.delete(oldPath);
          }
        }
        state.files = rebuilt;

        if (treeChanged) {
          const flScroll = el.fileList.scrollTop;
          renderFileList();
          el.fileList.scrollTop = flScroll;
        }
        if (state.activePath) {
          if (!state.files.has(state.activePath)) {
            if (el.currentFileMeta) el.currentFileMeta.textContent = '（ファイルが削除されました）';
          } else {
            const activeInfo = state.files.get(state.activePath);
            const activeIsMd = activeInfo && (activeInfo.ext === 'md' || activeInfo.ext === 'markdown');
            if (updatedPaths.includes(state.activePath) || (activeIsMd && (imgUpdated || cssUpdated))) {
              if (!state.vcsMode) {
                await openFile(state.activePath, { preserveViewState: true });
              }
            }
          }
        }
        await checkVcsAutoReload(updatedPaths.includes(state.activePath));
      } else if (state.fileHandles.size > 0) {
        let activeUpdated = false;
        let needsPerm = false;
        for (const [norm, handle] of state.fileHandles.entries()) {
          const perm = await handle.queryPermission({ mode: 'read' });
          if (perm !== 'granted') { needsPerm = true; continue; }
          const file = await handle.getFile();
          const prev = state.files.get(norm);
          if (!prev || prev.file.lastModified !== file.lastModified || prev.file.size !== file.size) {
            const ext = getExt(norm);
            const isMarp = (ext === 'md' || ext === 'markdown') ? await detectMarpFile(file) : false;
            state.files.set(norm, { file, ext, isMarp });
            if (IMG_EXTS.has(ext)) {
              const oldUrl = state.blobUrls.get(norm);
              if (oldUrl) URL.revokeObjectURL(oldUrl);
              state.blobUrls.set(norm, URL.createObjectURL(file));
            }
            if (norm === state.activePath) activeUpdated = true;
          }
        }
        setPermRegrantVisible(needsPerm);
        if (activeUpdated && state.activePath) {
          await openFile(state.activePath, { preserveViewState: true });
        }
      }
    } catch (err) {
      console.warn('Auto reload warning:', err);
    } finally {
      state.autoReloadRunning = false;
    }
  }

  setInterval(checkAutoReload, 2500);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && state.autoReload) checkAutoReload();
  });


  let currentCellText = '';
  function closeCellModal() {
    el.cellDetailModal.classList.remove('visible');
  }
  function openCellModal(title, text) {
    currentCellText = text;
    el.cellModalTitle.textContent = title;
    el.cellModalBody.innerHTML = `<pre class="cell-modal-pre">${highlightMatchHtml(text, state.csvSearch)}</pre>`;
    el.cellModalCopyBtn.textContent = '📋 コピー';
    el.cellDetailModal.classList.add('visible');
  }
  function openRowModal(title, headers, rowArr) {
    currentCellText = state.csvHasHeader ? Papa.unparse([headers, rowArr]) : Papa.unparse([rowArr]);
    el.cellModalTitle.textContent = title;
    const rowsHtml = headers.map((h, i) => {
      const colLabel = state.csvHasHeader
        ? `<span style="color:var(--text-muted);font-weight:500;margin-right:6px;">${i + 1}.</span>${escapeHtml(h)}`
        : escapeHtml(h);
      return `
      <tr>
        <th>${colLabel}</th>
        <td>${highlightMatchHtml(rowArr[i] ?? '', state.csvSearch)}</td>
      </tr>
    `;
    }).join('');
    el.cellModalBody.innerHTML = `<table class="row-detail-table"><tbody>${rowsHtml}</tbody></table>`;
    el.cellModalCopyBtn.textContent = '📋 コピー';
    el.cellDetailModal.classList.add('visible');
  }
  el.cellModalCancelBtn.addEventListener('click', closeCellModal);
  el.cellDetailModal.addEventListener('click', (e) => {
    if (e.target === el.cellDetailModal) closeCellModal();
  });
  el.cellModalCopyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(currentCellText);
      el.cellModalCopyBtn.textContent = '✅ コピー済み';
      setTimeout(() => { el.cellModalCopyBtn.textContent = '📋 コピー'; }, 1500);
    } catch (_) {}
  });

  function closeFileModal() {
    el.openFileModal.classList.remove('visible');
    el.modalDropzone.classList.remove('dragover');
  }

  el.openFilesBtn.addEventListener('click', () => {
    closeFileDropdown();
    el.openFileModal.classList.add('visible');
  });

  el.modalCancelBtn.addEventListener('click', closeFileModal);

  el.modalSelectBtn.addEventListener('click', async () => {
    closeFileModal();
    if (window.showOpenFilePicker) {
      try {
        const handles = await window.showOpenFilePicker({ multiple: true });
        if (handles && handles.length) {
          const entries = [];
          for (const h of handles) {
            const f = await h.getFile();
            entries.push({ rel: f.name, file: f, handle: h });
            await recordRecentItem({ key: `file:${f.name}`, type: 'file', name: f.name, path: f.name, ext: getExt(f.name) }, h);
          }
          el.sidebar.classList.add('collapsed');
          loadFileEntries(entries, false);
          return;
        }
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }
    el.filesInput.click();
  });

  el.openFileModal.addEventListener('click', (e) => {
    if (e.target === el.openFileModal) closeFileModal();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const csvColMenuEl = document.getElementById('csvColMenu');
      const hadOpenUi =
        el.openFileModal.classList.contains('visible') ||
        el.cellDetailModal.classList.contains('visible') ||
        (el.guidePromptModal && el.guidePromptModal.classList.contains('visible')) ||
        (el.guideErrorModal && el.guideErrorModal.classList.contains('visible')) ||
        (el.aboutModal && el.aboutModal.classList.contains('visible')) ||
        el.fileDropdownMenu.classList.contains('visible') ||
        (el.topbarMoreMenu && el.topbarMoreMenu.classList.contains('visible')) ||
        (el.subbarMoreMenu && el.subbarMoreMenu.classList.contains('visible')) ||
        (csvColMenuEl && csvColMenuEl.classList.contains('visible'));
      if (el.openFileModal.classList.contains('visible')) closeFileModal();
      if (el.cellDetailModal.classList.contains('visible')) closeCellModal();
      if (el.guidePromptModal && el.guidePromptModal.classList.contains('visible')) closeGuidePromptModal();
      if (el.guideErrorModal && el.guideErrorModal.classList.contains('visible')) closeGuideErrorModal();
      if (el.aboutModal && el.aboutModal.classList.contains('visible')) closeAboutModal();
      closeFileDropdown();
      closeTopbarMoreMenu();
      closeSubbarMoreMenu();
      if (csvColMenuEl) csvColMenuEl.classList.remove('visible');
      if (hadOpenUi) return;
      if ((el.presToolMenu && el.presToolMenu.classList.contains('open')) || (el.presExitMenu && el.presExitMenu.classList.contains('open'))) {
        e.preventDefault();
        closePresToolMenu();
        closePresExitMenu();
        return;
      }
      if (state.presentationMode) {
        e.preventDefault();
        exitPresentationMode();
        return;
      }

      const active = document.activeElement;
      if (active && (['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName) || active.isContentEditable)) return;
      if (document.body.classList.contains('file-view-mode')) return;
      if (!el.sidebar.classList.contains('collapsed') && state.visibleTreeItems.length && active !== el.fileList) {
        e.preventDefault();
        el.fileList.focus({ preventScroll: true });
      }
    }
  });

  el.modalDropzone.addEventListener('dragenter', (e) => {
    e.preventDefault();
    e.stopPropagation();
    el.modalDropzone.classList.add('dragover');
  });
  el.modalDropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.stopPropagation();
    el.modalDropzone.classList.add('dragover');
  });
  el.modalDropzone.addEventListener('dragleave', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!el.modalDropzone.contains(e.relatedTarget)) {
      el.modalDropzone.classList.remove('dragover');
    }
  });
  el.modalDropzone.addEventListener('drop', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    closeFileModal();
    dragCounter = 0;
    el.dropOverlay.classList.remove('visible');
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length) {
      el.sidebar.classList.add('collapsed');
      for (const f of files) {
        recordRecentItem({ key: `file:${f.name}`, type: 'file', name: f.name, path: f.name, ext: getExt(f.name) }, f);
      }
      loadFileEntries(files.map(f => ({ rel: f.name, file: f })), false);
    }
  });

  el.folderInput.addEventListener('change', async (e) => {
    const firstRel = e.target.files[0]?.webkitRelativePath || '';
    state.rootFolderName = firstRel.split('/')[0] || 'フォルダ';
    const entries = Array.from(e.target.files).map(f => ({
      rel: f.webkitRelativePath ? f.webkitRelativePath.split('/').slice(1).join('/') || f.name : f.name,
      file: f
    }));
    if (entries.length) el.sidebar.classList.remove('collapsed');
    await loadFileEntries(entries);
    e.target.value = '';
  });

  el.filesInput.addEventListener('change', (e) => {
    const entries = Array.from(e.target.files).map(f => ({ rel: f.name, file: f }));
    if (entries.length) {
      el.sidebar.classList.add('collapsed');
      for (const ent of entries) {
        recordRecentItem({ key: `file:${ent.file.name}`, type: 'file', name: ent.file.name, path: ent.file.name, ext: getExt(ent.file.name) }, ent.file);
      }
      loadFileEntries(entries, false);
    }
    e.target.value = '';
  });

  // Drag & Drop
  let dragCounter = 0;
  function hasDragFiles(e) {
    const types = e.dataTransfer && e.dataTransfer.types;
    return !!(types && Array.from(types).includes('Files'));
  }
  window.addEventListener('dragenter', (e) => {
    if (!hasDragFiles(e)) return;
    e.preventDefault();
    if (el.openFileModal.classList.contains('visible')) return;
    dragCounter++;
    el.dropOverlay.classList.add('visible');
  });
  window.addEventListener('dragleave', (e) => {
    if (!hasDragFiles(e)) return;
    e.preventDefault();
    dragCounter--;
    if (dragCounter <= 0) {
      dragCounter = 0;
      el.dropOverlay.classList.remove('visible');
    }
  });
  window.addEventListener('dragover', (e) => {
    if (!hasDragFiles(e)) return;
    e.preventDefault();
  });
  window.addEventListener('drop', async (e) => {
    if (!hasDragFiles(e)) return;
    e.preventDefault();
    dragCounter = 0;
    el.dropOverlay.classList.remove('visible');
    const items = Array.from(e.dataTransfer.items || []);
    const collected = [];
    async function traverseEntry(entry, prefix) {
      if (entry.isFile) {
        const f = await new Promise(res => entry.file(res));
        collected.push({ rel: prefix ? `${prefix}/${entry.name}` : entry.name, file: f });
      } else if (entry.isDirectory && !entry.name.startsWith('.git') && entry.name !== '.jj' && entry.name !== 'node_modules') {
        const reader = entry.createReader();
        const readAll = async () => {
          const batch = await new Promise(res => reader.readEntries(res));
          if (!batch.length) return;
          for (const child of batch) {
            await traverseEntry(child, prefix ? `${prefix}/${entry.name}` : entry.name);
          }
          await readAll();
        };
        await readAll();
      }
    }
    const entries = items.map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
    if (entries.length) {
      for (const ent of entries) {
        await traverseEntry(ent, '');
      }
      const filesOnly = entries.every(ent => ent.isFile);
      if (filesOnly) {
        el.sidebar.classList.add('collapsed');
      } else {
        const dirEnt = entries.find(ent => ent.isDirectory);
        state.rootFolderName = dirEnt ? dirEnt.name : 'フォルダ';
        el.sidebar.classList.remove('collapsed');
      }
      loadFileEntries(collected, false);
    } else if (e.dataTransfer.files?.length) {
      el.sidebar.classList.add('collapsed');
      loadFileEntries(Array.from(e.dataTransfer.files).map(f => ({ rel: f.name, file: f })), false);
    }
  });

  function getExt(name) {
    const m = name.toLowerCase().match(/\.([a-z0-9]+)$/);
    return m ? m[1] : '';
  }

  async function detectMarpFile(file) {
    try {
      const head = await file.slice(0, 1024).text();
      const m = head.match(/^---\r?\n([\s\S]*?)\r?\n---/);
      return !!(m && /^marp:\s*true\b/m.test(m[1]));
    } catch (_) {
      return false;
    }
  }

  const CODE_EXTS = new Set(['txt','log','html','htm','xml','css','scss','less','js','mjs','cjs','ts','tsx','jsx','py','rb','go','rs','java','kt','c','cpp','h','hpp','cs','php','sh','bash','zsh','ps1','bat','cmd','sql','yaml','yml','toml','ini','conf','env','diff','patch','dockerfile','makefile']);
  const SUPPORTED_EXTS = new Set(['md', 'markdown', 'mmd', 'mermaid', 'csv', 'tsv', 'json', 'jsonl', 'pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif', 'bmp', 'ico', ...CODE_EXTS]);
  const IMG_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif', 'bmp', 'ico']);

  async function loadFileEntries(entries, append = false, preferPath = null, options = {}) {
    if (!append) {
      for (const url of state.blobUrls.values()) URL.revokeObjectURL(url);
      state.files.clear();
      state.blobUrls.clear();
      state.fileHandles.clear();
      if (!options.keepDirHandle) {
        state.dirHandle = null;
        resetVcsState();
      }
    }
    let firstViewable = null;

    entries.sort((a, b) => a.rel.localeCompare(b.rel, 'ja'));
    for (const { rel, file, handle } of entries) {
      const norm = rel.replace(/\\/g, '/').replace(/^\.\//, '').normalize('NFC');
      const ext = getExt(norm);
      if (!SUPPORTED_EXTS.has(ext)) continue;
      const isMarp = (ext === 'md' || ext === 'markdown') ? await detectMarpFile(file) : false;
      state.files.set(norm, { file, ext, isMarp });
      if (handle) state.fileHandles.set(norm, handle);
      if (IMG_EXTS.has(ext)) {
        const url = URL.createObjectURL(file);
        state.blobUrls.set(norm, url);
      }
      if (!firstViewable && !IMG_EXTS.has(ext)) firstViewable = norm;
    }
    if (!firstViewable && entries.length) {
      firstViewable = Array.from(state.files.keys())[0];
    }
    renderFileList();
    const hashTarget = parseViewerHash(window.location.hash);
    const useHashFile = !preferPath && hashTarget.file && state.files.has(hashTarget.file);
    const targetPath = (preferPath && state.files.has(preferPath)) ? preferPath : (useHashFile ? hashTarget.file : firstViewable);
    const targetAnchor = (targetPath && targetPath === hashTarget.file) ? hashTarget.anchor : (options.anchor || '');
    if (targetPath) await openFile(targetPath, { preserveViewState: !!options.preserveViewState, replaceHistory: !options.preserveViewState, anchor: targetAnchor });
    if (!options.preserveViewState && !el.sidebar.classList.contains('collapsed')) {
      el.fileList.focus({ preventScroll: true });
    }
  }


  function syncFileListMetrics() {
    if (!el.fileList) return;
    const cs = getComputedStyle(el.fileList);
    const innerW = Math.max(0, el.fileList.clientWidth - parseFloat(cs.paddingLeft || 0) - parseFloat(cs.paddingRight || 0));
    el.fileList.style.setProperty('--fl-cw', `${innerW}px`);
    el.fileList.style.setProperty('--fl-sl', `${el.fileList.scrollLeft}px`);
  }
  el.fileList.addEventListener('scroll', syncFileListMetrics);
  if (window.ResizeObserver) {
    new ResizeObserver(syncFileListMetrics).observe(el.fileList);
  }

  el.fileFilterInput.addEventListener('input', renderFileList);

  el.expandAllBtn.addEventListener('click', () => {
    state.collapsedDirs.clear();
    renderFileList();
    el.fileList.focus({ preventScroll: true });
  });

  el.collapseAllBtn.addEventListener('click', () => {
    state.collapsedDirs.clear();
    for (const path of state.files.keys()) {
      const parts = path.split('/');
      for (let i = 0; i < parts.length - 1; i++) {
        state.collapsedDirs.add(parts.slice(0, i + 1).join('/'));
      }
    }
    renderFileList();
    el.fileList.focus({ preventScroll: true });
  });

  if (el.favFolderBtn) {
    el.favFolderBtn.addEventListener('click', async () => {
      if (!state.dirHandle) return;
      const name = state.dirHandle.name || state.rootFolderName || 'folder';
      const key = `dir:${name}`;
      let list = getFavItems();
      const exists = list.some(x => x.key === key);
      if (exists) {
        list = list.filter(x => x.key !== key);
      } else {
        await saveHandleByKey(key, state.dirHandle);
        list.unshift({ key, type: 'folder', name, path: name, ext: '' });
      }
      saveFavItems(list);
      updateFavButtonState();
      renderFavMenu();
    });
  }

  function getFileIcon(ext, isMarp = false, isPkg = false) {
    if (isPkg) return '📚';
    if (isMarp || ext === 'marp') return '🎞️';
    if (ext === 'md' || ext === 'markdown') return '📝';
    if (ext === 'mmd' || ext === 'mermaid') return '🔀';
    if (ext === 'csv' || ext === 'tsv') return '📊';
    if (ext === 'json' || ext === 'jsonl') return '🧩';
    if (['png','jpg','jpeg','gif','webp','svg','avif','bmp','ico'].includes(ext)) return '🖼️';
    if (ext === 'html' || ext === 'htm') return '🌐';
    if (['css','scss','less'].includes(ext)) return '🎨';
    if (ext === 'pdf') return '📕';
    if (['txt','log','ini','conf','env'].includes(ext)) return '📄';
    return '💻';
  }

  function renderFileList() {
    if (el.sidebarFolderName) {
      el.sidebarFolderName.textContent = state.rootFolderName ? `📁 ${state.rootFolderName}` : '';
      el.sidebarFolderName.title = state.rootFolderName ? `開いているフォルダ: ${state.rootFolderName}` : '';
    }
    const q = el.fileFilterInput.value.trim().toLowerCase();
    el.fileList.innerHTML = '';

    // Build nested tree
    const root = { dirs: new Map(), files: [] };
    for (const [path, info] of state.files.entries()) {
      if (q && !path.toLowerCase().includes(q)) continue;
      const parts = path.split('/');
      let node = root;
      for (let i = 0; i < parts.length - 1; i++) {
        const dName = parts[i];
        if (!node.dirs.has(dName)) {
          node.dirs.set(dName, { name: dName, path: parts.slice(0, i + 1).join('/'), dirs: new Map(), files: [] });
        }
        node = node.dirs.get(dName);
      }
      const fname = parts[parts.length - 1];
      node.files.push({ name: fname, path, ext: info.ext, isMarp: !!info.isMarp, isPkg: fname.toLowerCase() === 'datapackage.json' });
    }

    function renderNode(node, depth) {
      const sortedFiles = [...node.files].sort((a, b) => a.name.localeCompare(b.name, 'ja'));
      for (const f of sortedFiles) {
        const row = document.createElement('div');
        row.className = 'tree-row' + (f.path === state.activePath ? ' active' : '') + (f.path === state.selectedTreePath ? ' focused' : '');
        row.dataset.path = f.path;
        row.style.paddingLeft = `${depth * 14 + 22}px`;
        const labelExt = f.isPkg ? 'PKG' : (f.isMarp ? 'MARP' : f.ext);
        row.innerHTML = `
          <div class="tree-label">
            <span class="tree-icon">${getFileIcon(f.ext, f.isMarp, f.isPkg)}</span>
            <span class="tree-name" title="${escapeHtml(f.path)}">${escapeHtml(f.name)}</span>
          </div>
          <span class="file-ext">${escapeHtml(labelExt)}</span>
        `;
        state.visibleTreeItems.push({ type: 'file', path: f.path, parentPath: node.path || null });
        row.onclick = () => {
          state.selectedTreePath = f.path;
          openFile(f.path);
          el.fileList.focus();
        };
        el.fileList.appendChild(row);
      }

      const sortedDirs = Array.from(node.dirs.values()).sort((a, b) => a.name.localeCompare(b.name, 'ja'));
      for (const dir of sortedDirs) {
        const isCollapsed = !q && state.collapsedDirs.has(dir.path);
        const row = document.createElement('div');
        row.className = 'tree-row folder';
        row.style.paddingLeft = `${depth * 14 + 8}px`;
        row.innerHTML = `
          <div class="tree-label">
            <span class="tree-chevron">${isCollapsed ? '▸' : '▾'}</span>
            <span class="tree-icon">${isCollapsed ? '📁' : '📂'}</span>
            <span class="tree-name" title="${escapeHtml(dir.path)}">${escapeHtml(dir.name)}</span>
          </div>
        `;
        if (dir.path === state.selectedTreePath) row.classList.add('focused');
        row.dataset.path = dir.path;
        state.visibleTreeItems.push({ type: 'dir', path: dir.path, parentPath: node.path || null, collapsed: isCollapsed });
        row.onclick = () => {
          state.selectedTreePath = dir.path;
          if (state.collapsedDirs.has(dir.path)) state.collapsedDirs.delete(dir.path);
          else state.collapsedDirs.add(dir.path);
          renderFileList();
          el.fileList.focus();
        };
        el.fileList.appendChild(row);
        if (!isCollapsed) renderNode(dir, depth + 1);
      }
    }

    state.visibleTreeItems = [];
    renderNode(root, 0);
    el.fileList.classList.add('measuring');
    const maxW = el.fileList.scrollWidth;
    el.fileList.classList.remove('measuring');
    const spacer = document.createElement('div');
    spacer.className = 'tree-scroll-spacer';
    spacer.style.width = `${maxW}px`;
    el.fileList.appendChild(spacer);
    el.fileList.style.setProperty('--fl-max', `${maxW}px`);
    syncFileListMetrics();
    if (state.selectedTreePath) {
      const selEl = Array.from(el.fileList.children).find(c => c.dataset.path === state.selectedTreePath);
      if (selEl) selEl.scrollIntoView({ block: 'nearest' });
    }
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function highlightMatchHtml(raw, query) {
    const str = String(raw ?? '');
    const q = (query || '').trim();
    if (!q) return escapeHtml(str);
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    let out = '';
    let last = 0;
    let m;
    while ((m = re.exec(str)) !== null) {
      if (m.index > last) out += escapeHtml(str.slice(last, m.index));
      out += `<mark class="csv-hl">${escapeHtml(m[0])}</mark>`;
      last = m.index + m[0].length;
      if (m[0].length === 0) break;
    }
    if (last < str.length) out += escapeHtml(str.slice(last));
    return out;
  }

  function resolveAssetUrl(rawUrl, baseFilePath) {
    if (!rawUrl || /^(https?:|data:|blob:)/i.test(rawUrl)) return rawUrl;
    const clean = decodeURIComponent(rawUrl.split('#')[0].split('?')[0]).replace(/\\/g, '/').normalize('NFC');
    const baseParts = String(baseFilePath || '').normalize('NFC').split('/').slice(0, -1);
    for (const seg of clean.split('/')) {
      if (!seg || seg === '.') continue;
      if (seg === '..') baseParts.pop();
      else baseParts.push(seg);
    }
    const resolved = baseParts.join('/');
    if (state.blobUrls.has(resolved)) return state.blobUrls.get(resolved);
    // Fallback: match by suffix / basename
    const cleanSuffix = clean.replace(/^\.\//, '');
    for (const [k, v] of state.blobUrls.entries()) {
      if (k === cleanSuffix || k.endsWith('/' + cleanSuffix)) return v;
    }
    return rawUrl;
  }

  function formatBytesHuman(bytes) {
    if (bytes < 1024) return `${bytes.toLocaleString()} B`;
    const units = ['KB', 'MB', 'GB', 'TB'];
    let val = bytes / 1024;
    let idx = 0;
    while (val >= 1024 && idx < units.length - 1) {
      val /= 1024;
      idx++;
    }
    const formatted = val.toFixed(1).replace(/\.0$/, '');
    return `${formatted} ${units[idx]}`;
  }

  function formatModifiedTime(ts, withSeconds = false) {
    if (!ts || !Number.isFinite(ts)) return '';
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, '0');
    const base = `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    return withSeconds ? `${base}:${pad(d.getSeconds())}` : base;
  }

  function updateFileMeta(fileSize, text = null, dimensions = null) {
    if (!el.currentFileMeta) return;
    const size = Number(fileSize || 0);
    const bytesStr = `${size.toLocaleString()} B`;
    const sizeStr = formatBytesHuman(size);
    const activeFile = state.activePath ? state.files.get(state.activePath)?.file : null;
    const mtime = activeFile && activeFile.lastModified ? formatModifiedTime(activeFile.lastModified, false) : '';
    const mtimeFull = activeFile && activeFile.lastModified ? formatModifiedTime(activeFile.lastModified, true) : '';
    const parts = [];
    if (mtime) parts.push(mtime);
    if (typeof text === 'string') {
      const lineCount = text.length === 0 ? 0 : text.split(/\r?\n/).length;
      parts.push(`${lineCount.toLocaleString()} 行`);
    }
    if (dimensions && dimensions.width > 0 && dimensions.height > 0) {
      parts.push(`${Math.round(dimensions.width).toLocaleString()} × ${Math.round(dimensions.height).toLocaleString()} px`);
    }
    parts.push(sizeStr);
    el.currentFileMeta.innerHTML = parts.map(p => `<span class="file-meta-badge">${escapeHtml(p)}</span>`).join('');
    el.currentFileMeta.title = mtimeFull ? `変更日時: ${mtimeFull} / サイズ: ${bytesStr}` : bytesStr;
  }

  function initPanZoomStage(stageEl, targetEl, itemW, itemH) {
    const w = Math.max(1, Number(itemW) || 1);
    const h = Math.max(1, Number(itemH) || 1);
    let scale = 1;
    let tx = 0;
    let ty = 0;
    let fitScale = 1;

    el.subbarControls.querySelectorAll('.panzoom-sub-btn').forEach(b => b.remove());
    const zoomOutBtn = document.createElement('button');
    zoomOutBtn.className = 'panzoom-sub-btn';
    zoomOutBtn.textContent = '➖';
    zoomOutBtn.title = '縮小';

    const zoomLabel = document.createElement('span');
    zoomLabel.className = 'panzoom-zoom-label panzoom-sub-btn';

    const zoomInBtn = document.createElement('button');
    zoomInBtn.className = 'panzoom-sub-btn';
    zoomInBtn.textContent = '➕';
    zoomInBtn.title = '拡大';

    const fitBtn = document.createElement('button');
    fitBtn.className = 'panzoom-sub-btn';
    fitBtn.textContent = 'フィット';
    fitBtn.title = '表示枠に合わせる';

    const resetBtn = document.createElement('button');
    resetBtn.className = 'panzoom-sub-btn';
    resetBtn.textContent = '100%';
    resetBtn.title = '原寸 (100%) で表示';

    el.subbarControls.append(zoomOutBtn, zoomLabel, zoomInBtn, fitBtn, resetBtn);

    function applyTransform() {
      targetEl.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
      zoomLabel.textContent = `${Math.round(scale * 100)}%`;
    }

    function computeFit() {
      const sw = Math.max(100, stageEl.clientWidth - 32);
      const sh = Math.max(100, stageEl.clientHeight - 32);
      fitScale = Math.min(1, sw / w, sh / h);
      scale = fitScale;
      tx = (stageEl.clientWidth - w * scale) / 2;
      ty = (stageEl.clientHeight - h * scale) / 2;
      applyTransform();
    }

    function setScaleAt(nextScale, cx, cy) {
      const clamped = Math.max(0.1, Math.min(8, nextScale));
      const ratio = clamped / scale;
      tx = cx - (cx - tx) * ratio;
      ty = cy - (cy - ty) * ratio;
      scale = clamped;
      applyTransform();
    }

    function setCenterScale(nextScale) {
      setScaleAt(nextScale, stageEl.clientWidth / 2, stageEl.clientHeight / 2);
    }

    zoomOutBtn.onclick = () => setCenterScale(scale / 1.25);
    zoomInBtn.onclick = () => setCenterScale(scale * 1.25);
    fitBtn.onclick = () => computeFit();
    resetBtn.onclick = () => {
      scale = 1;
      tx = (stageEl.clientWidth - w) / 2;
      ty = (stageEl.clientHeight - h) / 2;
      applyTransform();
    };

    stageEl.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rect = stageEl.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      setScaleAt(scale * factor, mx, my);
    }, { passive: false });

    let dragging = false;
    let startX = 0;
    let startY = 0;
    let startTx = 0;
    let startTy = 0;
    stageEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      startTx = tx;
      startTy = ty;
      stageEl.classList.add('dragging');
      stageEl.setPointerCapture(e.pointerId);
    });
    stageEl.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      tx = startTx + (e.clientX - startX);
      ty = startTy + (e.clientY - startY);
      applyTransform();
    });
    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      stageEl.classList.remove('dragging');
      try { stageEl.releasePointerCapture(e.pointerId); } catch (_) {}
    };
    stageEl.addEventListener('pointerup', endDrag);
    stageEl.addEventListener('pointercancel', endDrag);

    stageEl.addEventListener('dblclick', (e) => {
      const rect = stageEl.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      if (Math.abs(scale - fitScale) < 0.05) {
        const targetScale = fitScale < 0.95 ? 1 : 2;
        setScaleAt(targetScale, mx, my);
      } else {
        computeFit();
      }
    });

    computeFit();
    requestAnimationFrame(() => computeFit());
  }

  function renderImagePanZoom(url, path, fileSize, svgText = null) {
    el.contentArea.innerHTML = `<div class="panzoom-stage" id="pzStage"><div class="panzoom-target" id="pzTarget"><img src="${url}" alt="${escapeHtml(path)}" draggable="false"></div></div>`;
    const stageEl = document.getElementById('pzStage');
    const targetEl = document.getElementById('pzTarget');
    const imgEl = targetEl.querySelector('img');
    const setup = () => {
      if (!stageEl.isConnected) return;
      const rect = imgEl.getBoundingClientRect();
      const w = imgEl.naturalWidth || rect.width || 800;
      const h = imgEl.naturalHeight || rect.height || 600;
      updateFileMeta(fileSize, svgText, { width: w, height: h });
      initPanZoomStage(stageEl, targetEl, w, h);
    };
    if (imgEl.complete) setup();
    else imgEl.onload = setup;
  }

  function updateFindCountDisplay() {
    if (!el.findCount) return;
    const total = state.findMatches.length;
    const cur = total > 0 && state.findIndex >= 0 ? state.findIndex + 1 : 0;
    el.findCount.textContent = `${cur} / ${total}`;
  }

  function clearFindHighlights() {
    const marks = el.contentArea.querySelectorAll('mark.find-hl');
    if (marks.length) {
      const parents = new Set();
      marks.forEach(m => {
        if (m.parentNode) {
          parents.add(m.parentNode);
          m.replaceWith(document.createTextNode(m.textContent));
        }
      });
      parents.forEach(p => { try { p.normalize(); } catch (_) {} });
    }
    el.contentArea.querySelectorAll('td.csv-find-current').forEach(td => td.classList.remove('csv-find-current'));
    state.findMatches = [];
    state.findIndex = -1;
    updateFindCountDisplay();
  }

  function focusCurrentFindMatch() {
    if (state.csvFindApi) {
      const match = state.findMatches[state.findIndex];
      if (match) state.csvFindApi.jumpToMatch(match);
      updateFindCountDisplay();
      return;
    }
    el.contentArea.querySelectorAll('mark.find-hl.current').forEach(m => m.classList.remove('current'));
    const cur = state.findMatches[state.findIndex];
    if (cur && cur.isConnected) {
      cur.classList.add('current');
      cur.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    }
    updateFindCountDisplay();
  }

  function runDocumentFind(keepIndex = false) {
    clearFindHighlights();
    const q = state.findQuery;
    if (!q) return;

    if (state.csvFindApi) {
      const matches = state.csvFindApi.findMatches(q, state.findCase);
      state.findMatches = matches;
      if (matches.length) {
        state.findIndex = keepIndex && state.findIndex >= 0 ? Math.min(state.findIndex, matches.length - 1) : 0;
        focusCurrentFindMatch();
      } else {
        state.csvFindApi.redraw();
        updateFindCountDisplay();
      }
      return;
    }

    const codeCells = el.contentArea.querySelectorAll('.code-table td.lc');
    const roots = codeCells.length ? Array.from(codeCells) : [el.contentArea];
    const textNodes = [];
    for (const root of roots) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          if (!node.nodeValue) return NodeFilter.FILTER_REJECT;
          const p = node.parentElement;
          if (!p || p.closest('script, style, svg, button, input, textarea, .marp-notes')) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });
      let n;
      while ((n = walker.nextNode()) !== null) textNodes.push(n);
    }

    const flags = state.findCase ? 'g' : 'gi';
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags);
    const matchedMarks = [];

    for (const tNode of textNodes) {
      const str = tNode.nodeValue;
      re.lastIndex = 0;
      if (!re.test(str)) continue;
      re.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let last = 0;
      let m;
      while ((m = re.exec(str)) !== null) {
        if (m.index > last) frag.appendChild(document.createTextNode(str.slice(last, m.index)));
        const mark = document.createElement('mark');
        mark.className = 'find-hl';
        mark.textContent = m[0];
        frag.appendChild(mark);
        matchedMarks.push(mark);
        last = m.index + m[0].length;
        if (!m[0].length) break;
      }
      if (last < str.length) frag.appendChild(document.createTextNode(str.slice(last)));
      tNode.parentNode.replaceChild(frag, tNode);
    }

    state.findMatches = matchedMarks;
    if (matchedMarks.length) {
      state.findIndex = keepIndex && state.findIndex >= 0 ? Math.min(state.findIndex, matchedMarks.length - 1) : 0;
      focusCurrentFindMatch();
    } else {
      updateFindCountDisplay();
    }
  }

  function stepDocumentFind(delta) {
    if (!state.findMatches.length) {
      if (state.findQuery) runDocumentFind(false);
      return;
    }
    const len = state.findMatches.length;
    state.findIndex = (state.findIndex + delta + len) % len;
    focusCurrentFindMatch();
  }

  function setFindEnabled(enabled) {
    state.findEnabled = !!enabled;
    if (el.findBar) el.findBar.classList.toggle('visible', state.findEnabled);
    if (!state.findEnabled) clearFindHighlights();
  }

  function focusFindBar() {
    if (!state.activePath || !state.findEnabled || !el.findInput) return;
    const sel = window.getSelection ? String(window.getSelection()).trim() : '';
    if (sel && !sel.includes('\n') && sel.length <= 80) {
      state.findQuery = sel;
      el.findInput.value = sel;
      runDocumentFind(false);
    }
    el.findInput.focus();
    el.findInput.select();
  }

  function clearFindInput() {
    if (!el.findInput) return;
    state.findQuery = '';
    el.findInput.value = '';
    clearFindHighlights();
    if (state.csvFindApi) state.csvFindApi.redraw();
  }

  if (el.findClearBtn) {
    el.findClearBtn.addEventListener('click', () => {
      clearFindInput();
      el.findInput.focus();
    });
  }
  if (el.findPrevBtn) {
    el.findPrevBtn.addEventListener('click', () => stepDocumentFind(-1));
  }
  if (el.findNextBtn) {
    el.findNextBtn.addEventListener('click', () => stepDocumentFind(1));
  }
  if (el.findCaseBtn) {
    el.findCaseBtn.addEventListener('click', () => {
      state.findCase = !state.findCase;
      el.findCaseBtn.classList.toggle('active', state.findCase);
      if (state.findQuery) runDocumentFind(false);
      el.findInput.focus();
    });
  }
  if (el.findInput) {
    let findComposing = false;
    el.findInput.addEventListener('compositionstart', () => { findComposing = true; });
    el.findInput.addEventListener('compositionend', (e) => {
      findComposing = false;
      state.findQuery = e.target.value;
      runDocumentFind(false);
    });
    el.findInput.addEventListener('input', (e) => {
      if (findComposing || e.isComposing) return;
      state.findQuery = e.target.value;
      runDocumentFind(false);
    });
    el.findInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        stepDocumentFind(e.shiftKey ? -1 : 1);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (state.findQuery) clearFindInput();
        else el.findInput.blur();
      }
    });
  }

  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      if (!state.activePath || !state.findEnabled) return;
      e.preventDefault();
      focusFindBar();
    }
  });

  function safeDecodeHashPart(s) {
    let cur = String(s || '');
    for (let i = 0; i < 2; i++) {
      try {
        const next = decodeURIComponent(cur);
        if (next === cur) break;
        cur = next;
      } catch (_) { break; }
    }
    return cur;
  }

  function encodeReadableHashVal(s) {
    return safeDecodeHashPart(s).replace(/[&=#?%\s]/g, ch => encodeURIComponent(ch));
  }

  function buildViewerHash(filePath, anchor = '') {
    if (!filePath) return '';
    const encFile = safeDecodeHashPart(filePath).split('/').map(seg => encodeReadableHashVal(seg)).join('/');
    let h = `#file=${encFile}`;
    if (anchor) h += `&anchor=${encodeReadableHashVal(anchor)}`;
    return h;
  }

  function parseViewerHash(rawHash = window.location.hash) {
    const h = (rawHash || '').replace(/^#/, '');
    if (!h) return { file: '', anchor: '' };
    const params = new URLSearchParams(h);
    return {
      file: safeDecodeHashPart(params.get('file') || ''),
      anchor: safeDecodeHashPart(params.get('anchor') || '')
    };
  }

  let historyScrollTimer = null;
  function saveScrollStateToHistory() {
    if (historyScrollTimer) {
      clearTimeout(historyScrollTimer);
      historyScrollTimer = null;
    }
    if (!state.activePath) return;
    try {
      const cur = (history.state && typeof history.state === 'object') ? history.state : { path: state.activePath, anchor: '' };
      if (cur.path && cur.path !== state.activePath) return;
      const cw = document.getElementById('csvTableWrap');
      const nextState = {
        ...cur,
        path: state.activePath,
        scrollTop: el.contentArea ? el.contentArea.scrollTop : 0,
        csvScrollTop: cw ? cw.scrollTop : 0,
        slideIndex: state.slideIndex,
        slideGrid: state.slideGrid
      };
      history.replaceState(nextState, '', window.location.hash || buildViewerHash(state.activePath, cur.anchor || ''));
    } catch (_) {}
  }

  function scheduleSaveScrollToHistory() {
    if (!state.activePath) return;
    if (historyScrollTimer) clearTimeout(historyScrollTimer);
    historyScrollTimer = setTimeout(saveScrollStateToHistory, 120);
  }
  el.contentArea.addEventListener('scroll', scheduleSaveScrollToHistory, { passive: true });

  function updateViewerHistory(filePath, anchor = '', replace = false) {
    const nextHash = buildViewerHash(filePath, anchor);
    if (!nextHash) return;
    const cleanAnchor = safeDecodeHashPart(anchor || '');
    const nextState = { path: filePath, anchor: cleanAnchor, scrollTop: 0, csvScrollTop: 0 };
    try {
      if (replace) {
        history.replaceState(nextState, '', nextHash);
      } else if (safeDecodeHashPart(window.location.hash) !== safeDecodeHashPart(nextHash)) {
        saveScrollStateToHistory();
        history.pushState(nextState, '', nextHash);
      }
    } catch (_) {
      try { if (!replace) window.location.hash = nextHash; } catch (__) {}
    }
  }

  function syncMarpSlideHistory(filePath, slideIdx) {
    if (!filePath || state.activePath !== filePath) return;
    const anchor = `slide-${slideIdx + 1}`;
    const nextHash = buildViewerHash(filePath, anchor);
    if (!nextHash) return;
    try {
      const cur = (history.state && typeof history.state === 'object') ? history.state : {};
      if (cur.path && cur.path !== filePath) return;
      const nextState = {
        ...cur,
        path: filePath,
        anchor,
        scrollTop: el.contentArea ? el.contentArea.scrollTop : 0,
        csvScrollTop: 0,
        slideIndex: slideIdx,
        slideGrid: false
      };
      history.replaceState(nextState, '', nextHash);
    } catch (_) {}
  }

  function openGuidePromptModal() {
    if (el.guidePromptModal) el.guidePromptModal.classList.add('visible');
  }
  function closeGuidePromptModal() {
    if (el.guidePromptModal) el.guidePromptModal.classList.remove('visible');
  }
  function showGuideError(msg) {
    if (el.guideErrorMsg) el.guideErrorMsg.textContent = msg;
    if (el.guideErrorModal) el.guideErrorModal.classList.add('visible');
  }
  function closeGuideErrorModal() {
    if (el.guideErrorModal) el.guideErrorModal.classList.remove('visible');
  }

  if (el.guidePromptCancelBtn) el.guidePromptCancelBtn.addEventListener('click', closeGuidePromptModal);
  if (el.guidePromptModal) {
    el.guidePromptModal.addEventListener('click', (e) => {
      if (e.target === el.guidePromptModal) closeGuidePromptModal();
    });
  }
  if (el.guideErrorCloseBtn) el.guideErrorCloseBtn.addEventListener('click', closeGuideErrorModal);
  if (el.guideErrorModal) {
    el.guideErrorModal.addEventListener('click', (e) => {
      if (e.target === el.guideErrorModal) closeGuideErrorModal();
    });
  }

  async function findGuidePathInDirHandle(dirHandle) {
    try {
      const samplesDir = await dirHandle.getDirectoryHandle('samples');
      await samplesDir.getFileHandle('01_guide.md');
      return 'samples/01_guide.md';
    } catch (_) {}
    try {
      await dirHandle.getFileHandle('01_guide.md');
      return '01_guide.md';
    } catch (_) {}
    return null;
  }

  async function loadGuideFromDirHandle(dirHandle, guidePath) {
    await saveHandleByKey(GUIDE_HANDLE_KEY, dirHandle);
    await saveDirHandle(dirHandle);
    await recordRecentItem({ key: `dir:${dirHandle.name}`, type: 'folder', name: dirHandle.name, path: dirHandle.name }, dirHandle);
    await loadFromDirHandle(dirHandle, guidePath);
  }

  if (el.guidePromptOpenBtn) {
    el.guidePromptOpenBtn.addEventListener('click', async () => {
      closeGuidePromptModal();
      if (!window.showDirectoryPicker) {
        showGuideError('お使いのブラウザはフォルダ選択機能に対応していません。Microsoft Edge または Google Chrome をご利用ください。');
        return;
      }
      try {
        const dirHandle = await window.showDirectoryPicker({ mode: 'read' });
        const guidePath = await findGuidePathInDirHandle(dirHandle);
        if (!guidePath) {
          showGuideError('選択されたフォルダ内にガイドファイル（samples/01_guide.md または 01_guide.md）が見つかりませんでした。viewer.html が含まれている正しいフォルダを指定してください。');
          return;
        }
        await loadGuideFromDirHandle(dirHandle, guidePath);
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        showGuideError('フォルダを開けませんでした: ' + (err?.message || String(err)));
      }
    });
  }

  async function openGuide() {
    let guideKey = null;
    for (const k of state.files.keys()) {
      if (k === '01_guide.md' || k.endsWith('/01_guide.md')) {
        guideKey = k;
        break;
      }
    }
    if (guideKey) {
      const parts = guideKey.split('/');
      for (let i = 0; i < parts.length - 1; i++) {
        state.collapsedDirs.delete(parts.slice(0, i + 1).join('/'));
      }
      await openFile(guideKey);
      return;
    }

    if (!window.showDirectoryPicker) {
      showGuideError('お使いのブラウザはフォルダ選択機能に対応していません。Microsoft Edge または Google Chrome をご利用ください。');
      return;
    }

    const cachedHandle = await loadHandleByKey(GUIDE_HANDLE_KEY);
    if (cachedHandle) {
      try {
        let perm = await cachedHandle.queryPermission({ mode: 'read' });
        if (perm !== 'granted') perm = await cachedHandle.requestPermission({ mode: 'read' });
        if (perm === 'granted') {
          const guidePath = await findGuidePathInDirHandle(cachedHandle);
          if (guidePath) {
            await loadGuideFromDirHandle(cachedHandle, guidePath);
            return;
          }
        }
      } catch (_) {}
    }

    openGuidePromptModal();
  }

  async function openFile(path, options = {}) {
    const isVirtual = !!options.virtualFile;
    const preserve = !!options.preserveViewState;
    const prevContentScroll = preserve ? el.contentArea.scrollTop : 0;
    const prevCsvWrap = preserve ? document.getElementById('csvTableWrap') : null;
    const prevCsvScroll = prevCsvWrap ? prevCsvWrap.scrollTop : 0;
    const restoreScroll = () => {
      if (!preserve) return;
      requestAnimationFrame(() => {
        el.contentArea.scrollTop = prevContentScroll;
        const cw = document.getElementById('csvTableWrap');
        if (cw && prevCsvScroll) cw.scrollTop = prevCsvScroll;
      });
    };

    const seq = ++state.openSeq;
    if (!preserve && !isVirtual && !options.skipHistory && !options.replaceHistory) {
      saveScrollStateToHistory();
    }
    state.activePath = path;
    state.selectedTreePath = path;
    if (!isVirtual) {
      try { localStorage.setItem('mv_last_file', path); } catch (_) {}
      if (!preserve && !options.skipHistory) {
        updateViewerHistory(path, options.anchor || '', !!options.replaceHistory);
      }
    }
    if (!options.preserveVcsMode && !isVirtual) {
      state.vcsMode = null;
    } else if (options.vcsMode) {
      state.vcsMode = options.vcsMode;
    }
    updateVcsBanner();

    if (!preserve) {
      state.mdMode = 'auto';
      state.mdShowRaw = !!state.showRawPref;
      state.mmdShowRaw = !!state.showRawPref;
      state.slideIndex = typeof options.restoreSlideIndex === 'number' ? options.restoreSlideIndex : 0;
      state.slideGrid = typeof options.restoreSlideGrid === 'boolean' ? options.restoreSlideGrid : !!state.slideGrid;
      state.csvPage = 0;
      state.csvSortCol = null;
      state.csvSearch = '';
      state.csvSearchCols = null;
      state.csvColWidths = null;
      state.csvHasHeader = true;
      state.csvShowRaw = !!state.showRawPref;
      state.jsonRaw = !!state.showRawPref;
      state.findQuery = '';
      if (el.findInput) el.findInput.value = '';
    }
    const flScroll = preserve ? el.fileList.scrollTop : null;
    renderFileList();
    if (flScroll !== null) el.fileList.scrollTop = flScroll;

    let info = state.files.get(path);
    if (isVirtual) {
      const ext = getExt(path);
      const isMarp = (ext === 'md' || ext === 'markdown') ? await detectMarpFile(options.virtualFile) : false;
      info = { file: options.virtualFile, ext, isMarp };
    }
    if (!info) return;
    if (state.vcsOpen && !isVirtual && !preserve) {
      renderVcsDock();
    }
    state.csvFindApi = null;
    state.activeMarpSlides = null;
    state.activeSlideTitle = '';
    if (!preserve) {
      state.presAnnotations.clear();
    }
    if (!preserve) hideMarpNotesUI();
    clearFindHighlights();
    if (state.presentationMode && info.ext !== 'md' && info.ext !== 'markdown') {
      state.presentationMode = false;
      state.fileViewMode = true;
      try {
        localStorage.setItem('mv_presentation_mode', 'false');
        localStorage.setItem('mv_file_view_mode', 'true');
      } catch (_) {}
    }
    updateScrollTopBtn();
    el.subbar.style.display = 'flex';
    applyPresentationMode();
    applyFileViewMode();
    el.currentTypeBadge.textContent = info.ext.toUpperCase();
    updateFileMeta(info.file.size, null);
    resetSubbarAll();
    clearOutline();
    if (state.customStyleEl) { state.customStyleEl.remove(); state.customStyleEl = null; }

    const LARGE_FILE_THRESHOLD = 50 * 1024;
    if (!preserve && info.file.size >= LARGE_FILE_THRESHOLD && info.ext !== 'pdf') {
      const fname = path.split('/').pop() || path;
      el.contentArea.innerHTML = `
        <div class="viewer-loading">
          <div class="loading-spinner"></div>
          <div><strong>${escapeHtml(fname)}</strong> (${escapeHtml(formatBytesHuman(info.file.size))}) を読み込み中...</div>
        </div>
      `;
      await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
      if (seq !== state.openSeq) return;
    }

    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp', 'ico'].includes(info.ext)) {
      setFindEnabled(false);
      const url = (!isVirtual && state.blobUrls.get(path)) || URL.createObjectURL(info.file);
      renderImagePanZoom(url, path, info.file.size, null);
      return;
    }
    if (info.ext === 'svg') {
      const text = await info.file.text();
      if (seq !== state.openSeq) return;
      updateFileMeta(info.file.size, text);
      const url = state.blobUrls.get(path) || URL.createObjectURL(info.file);
      const drawSvg = () => {
        const showCode = !!state.showRawPref;
        resetSubbarAll();
        const cmpBtn = document.createElement('button');
        setCompareMenuBtnState(cmpBtn, state.splitCompare && !showCode);
        cmpBtn.onclick = () => { closeSubbarMoreMenu(); setSplitCompare(!state.splitCompare); drawSvg(); };
        addSubbarMenuBtn(cmpBtn);
        const btn = document.createElement('button');
        setMenuCheckBtnState(btn, '📝 Raw表示', showCode);
        btn.onclick = () => { closeSubbarMoreMenu(); setShowRaw(!showCode); drawSvg(); };
        addSubbarMenuBtn(btn);
        setFindEnabled(showCode || state.splitCompare);
        if (showCode) {
          updateFileMeta(info.file.size, text, null);
          renderCodeView(text, 'xml', false);
          if (state.findEnabled && state.findQuery) runDocumentFind(false);
        } else {
          renderImagePanZoom(url, path, info.file.size, text);
          if (state.splitCompare) wrapCompareWithRaw(text, 'xml');
        }
      };
      drawSvg();
      restoreScroll();
      return;
    }

    if (info.ext === 'pdf') {
      setFindEnabled(false);
      let url = state.blobUrls.get(path);
      if (!url) {
        url = URL.createObjectURL(info.file);
        state.blobUrls.set(path, url);
      }
      el.contentArea.innerHTML = `<iframe class="pdf-viewer-frame" src="${url}" title="${escapeHtml(path)}"></iframe>`;
      return;
    }

    const applyHistoryScroll = () => {
      if (preserve || typeof options.restoreScrollTop !== 'number') return false;
      const targetTop = options.restoreScrollTop;
      const targetCsvTop = typeof options.restoreCsvScrollTop === 'number' ? options.restoreCsvScrollTop : 0;
      const applyPos = () => {
        if (seq !== state.openSeq) return;
        el.contentArea.scrollTop = targetTop;
        const cw = document.getElementById('csvTableWrap');
        if (cw && targetCsvTop) cw.scrollTop = targetCsvTop;
        if (state.outlineScrollHandler) state.outlineScrollHandler();
        updateScrollTopBtn();
      };
      applyPos();
      requestAnimationFrame(applyPos);
      el.contentArea.querySelectorAll('img').forEach(img => {
        if (!img.complete) img.addEventListener('load', applyPos, { once: true });
      });
      return true;
    };

    if (info.ext === 'csv' || info.ext === 'tsv') {
      setFindEnabled(true);
      await renderCsvFile(info.file, info.ext === 'tsv');
      if (state.findEnabled && state.findQuery) runDocumentFind(false);
      applyHistoryScroll();
      restoreScroll();
      return;
    }

    const text = await info.file.text();
    if (seq !== state.openSeq) return;
    updateFileMeta(info.file.size, text);
    if (path.toLowerCase().endsWith('datapackage.json')) {
      setFindEnabled(true);
      await renderDataPackageView(text, path);
    } else if (info.ext === 'json' || info.ext === 'jsonl') {
      setFindEnabled(true);
      renderJsonView(text, info.ext === 'jsonl');
    } else if (info.ext === 'mmd' || info.ext === 'mermaid') {
      await renderMermaidStandalone(text);
    } else if (info.ext === 'md' || info.ext === 'markdown') {
      setFindEnabled(true);
      await renderMarkdownFile(text, path, !preserve ? (options.anchor || '') : '');
    } else {
      setFindEnabled(true);
      renderCodeView(text, info.ext, true);
    }
    if (state.findEnabled && state.findQuery) runDocumentFind(false);
    if (applyHistoryScroll()) {
      // restored from history state
    } else if (!preserve && options.anchor) {
      scrollToHeadingAnchor(options.anchor);
      requestAnimationFrame(() => scrollToHeadingAnchor(options.anchor));
    } else if (!preserve && !options.anchor) {
      el.contentArea.scrollTop = 0;
    }
    restoreScroll();
  }

  // --- Markdown & Marp Renderer ---
  function parseFrontmatter(text) {
    const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
    if (!m) return { meta: {}, body: text };
    const meta = {};
    const lines = m[1].split(/\r?\n/);
    let currentKey = null;
    let blockLines = [];
    for (const line of lines) {
      if (currentKey && (/^\s+/.test(line) || line.trim() === '')) {
        blockLines.push(line);
        continue;
      } else if (currentKey) {
        meta[currentKey] = blockLines.join('\n').replace(/^ {2}/gm, '');
        currentKey = null;
        blockLines = [];
      }
      const kv = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
      if (kv) {
        const k = kv[1];
        const v = kv[2].trim();
        if (v === '|' || v === '>') {
          currentKey = k;
        } else {
          meta[k] = v.replace(/^['"]|['"]$/g, '');
        }
      }
    }
    if (currentKey) meta[currentKey] = blockLines.join('\n').replace(/^ {2}/gm, '');
    return { meta, body: m[2] };
  }

  function protectMathAndMermaid(mdText) {
    const mathTokens = [];
    // Protect fenced code blocks first so $ inside code isn't treated as math
    const codeTokens = [];
    let tmp = mdText.replace(/```[\s\S]*?```/g, (m) => {
      const id = `@@CODE_${codeTokens.length}@@`;
      codeTokens.push(m);
      return id;
    });
    tmp = tmp.replace(/`[^`\n]+`/g, (m) => {
      const id = `@@CODE_${codeTokens.length}@@`;
      codeTokens.push(m);
      return id;
    });
    // Protect display math $$...$$
    tmp = tmp.replace(/\$\$([\s\S]+?)\$\$/g, (m) => {
      const id = `@@MATH_${mathTokens.length}@@`;
      mathTokens.push(m);
      return id;
    });
    // Protect inline math $...$
    tmp = tmp.replace(/\$([^\n$]+?)\$/g, (m) => {
      const id = `@@MATH_${mathTokens.length}@@`;
      mathTokens.push(m);
      return id;
    });
    // Restore code tokens
    tmp = tmp.replace(/@@CODE_(\d+)@@/g, (_, i) => codeTokens[Number(i)]);
    return { text: tmp, mathTokens };
  }

  function renderMdToHtml(mdRaw, filePath) {
    const { text, mathTokens } = protectMathAndMermaid(mdRaw);
    const renderer = new marked.Renderer();
    const origCode = renderer.code.bind(renderer);
    renderer.code = function(code, infostring, escaped) {
      // marked v12+ passes object { text, lang } or (code, lang)
      let rawCode = typeof code === 'object' ? code.text : code;
      let lang = typeof code === 'object' ? (code.lang || '') : (infostring || '');
      if (lang.trim().toLowerCase() === 'mermaid') {
        return `<div class="mermaid-wrap"><div class="mermaid">${escapeHtml(rawCode)}</div></div>`;
      }
      return origCode(code, infostring, escaped);
    };
    renderer.image = function(href, title, text) {
      let url = typeof href === 'object' ? href.href : href;
      let alt = typeof href === 'object' ? (href.text || '') : (text || '');
      const resolved = resolveAssetUrl(url, filePath);
      let style = '';
      const wMatch = alt.match(/\bw:(\d+(?:px|%|cm|em|rem)?)/);
      const hMatch = alt.match(/\bh:(\d+(?:px|%|cm|em|rem)?)/);
      if (wMatch) style += `width:${wMatch[1]};`;
      if (hMatch) style += `height:${hMatch[1]};`;
      return `<img src="${escapeHtml(resolved)}" alt="${escapeHtml(alt)}" style="${style}">`;
    };
    let html = marked.parse(text, { renderer, gfm: true, breaks: false });
    html = html.replace(/@@MATH_(\d+)@@/g, (_, i) => escapeHtml(mathTokens[Number(i)]));
    return html;
  }

  async function finalizeDiagramsAndMath(container) {
    container.querySelectorAll('a[href]').forEach(a => {
      const h = (a.getAttribute('href') || '').trim();
      if (/^(https?:|mailto:|tel:)/i.test(h)) {
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
        if (/^https?:/i.test(h) && !a.querySelector('img, svg')) {
          a.classList.add('ext-link');
        }
      }
    });
    if (window.hljs) {
      container.querySelectorAll('pre code').forEach(block => {
        if (!block.closest('.mermaid')) {
          try { hljs.highlightElement(block); } catch (_) {}
        }
      });
    }
    const mermaidNodes = container.querySelectorAll('.mermaid');
    if (mermaidNodes.length) {
      try {
        await mermaid.run({ nodes: mermaidNodes });
      } catch (err) {
        console.warn('Mermaid render warning:', err);
      }
    }
    if (window.MathJax && MathJax.typesetPromise) {
      try {
        await MathJax.typesetPromise([container]);
      } catch (err) {
        console.warn('MathJax render warning:', err);
      }
    }
  }

  function slugifyHeading(s) {
    return String(s || '').toLowerCase().trim()
      .replace(/[^\w\u3041-\u3096\u30a1-\u30f6\u30fc\u4e00-\u9fff\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function findMarpSlideIndexForAnchor(slidesRaw, rawHash) {
    let hash = '';
    try { hash = decodeURIComponent(rawHash || '').trim(); } catch (_) { hash = (rawHash || '').trim(); }
    if (!hash) return -1;
    const sm = hash.match(/^slide-(\d+)$/i);
    if (sm) {
      const idx = Number(sm[1]) - 1;
      if (idx >= 0 && idx < slidesRaw.length) return idx;
    }
    const targetSlug = slugifyHeading(hash);
    const targetCompact = targetSlug.replace(/-/g, '');
    for (let i = 0; i < slidesRaw.length; i++) {
      const lines = slidesRaw[i].split(/\r?\n/);
      let inFence = false;
      for (const raw of lines) {
        const line = raw.trim();
        if (/^```/.test(line)) { inFence = !inFence; continue; }
        if (inFence) continue;
        const hm = line.match(/^#{1,6}\s+(.+)$/);
        if (hm) {
          const hText = hm[1].trim();
          const hSlug = slugifyHeading(hText);
          if (hText === hash || (targetSlug && hSlug === targetSlug) || (targetCompact && hSlug.replace(/-/g, '') === targetCompact)) {
            return i;
          }
        }
      }
    }
    return -1;
  }

  function scrollToHeadingAnchor(rawHash) {
    let hash = '';
    try { hash = decodeURIComponent(rawHash || '').trim(); } catch (_) { hash = (rawHash || '').trim(); }
    if (!hash) return;
    const targetSlug = slugifyHeading(hash);
    const targetCompact = targetSlug.replace(/-/g, '');
    const candidates = el.contentArea.querySelectorAll('[id], .md-body h1, .md-body h2, .md-body h3, .md-body h4, .md-body h5, .md-body h6, .marp-inner h1, .marp-inner h2, .marp-inner h3');
    for (const node of candidates) {
      const txt = (node.textContent || '').trim();
      const nodeSlug = slugifyHeading(txt);
      if (node.id === hash || txt === hash || (targetSlug && nodeSlug === targetSlug) || (targetCompact && nodeSlug.replace(/-/g, '') === targetCompact)) {
        node.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
  }

  function resolveLinkTarget(rawHref) {
    const hashIdx = rawHref.indexOf('#');
    const pathPart = (hashIdx >= 0 ? rawHref.slice(0, hashIdx) : rawHref).split('?')[0];
    const hashPart = hashIdx >= 0 ? rawHref.slice(hashIdx + 1) : '';
    let decoded = pathPart;
    try { decoded = decodeURIComponent(pathPart); } catch (_) {}
    let resolved = resolveRelativeFilePath(decoded, state.activePath || '');
    if (!state.files.has(resolved)) {
      const clean = decoded.replace(/^(\.\/|\/)+/, '');
      for (const k of state.files.keys()) {
        if (k === clean || k.endsWith('/' + clean)) {
          resolved = k;
          break;
        }
      }
    }
    return { resolved, decoded, hashPart };
  }

  async function navigateToHref(rawHref) {
    if (!rawHref) return;
    if (/^(https?:|mailto:|tel:)/i.test(rawHref)) {
      window.open(rawHref, '_blank', 'noopener,noreferrer');
      return;
    }
    if (rawHref.startsWith('#')) {
      const anchor = rawHref.slice(1);
      if (state.activeMarpSlides && !state.slideGrid) {
        const targetIdx = findMarpSlideIndexForAnchor(state.activeMarpSlides.slidesRaw, anchor);
        if (targetIdx >= 0 && targetIdx !== state.slideIndex) {
          state.slideIndex = targetIdx;
          await renderMarkdownFile(state.activeMarpSlides.rawText, state.activeMarpSlides.filePath);
        }
      }
      scrollToHeadingAnchor(anchor);
      if (state.activePath) updateViewerHistory(state.activePath, anchor, false);
      return;
    }
    const { resolved, decoded, hashPart } = resolveLinkTarget(rawHref);
    if (state.files.has(resolved)) {
      const parts = resolved.split('/');
      for (let i = 0; i < parts.length - 1; i++) {
        state.collapsedDirs.delete(parts.slice(0, i + 1).join('/'));
      }
      await openFile(resolved, { anchor: hashPart });
    } else if (el.currentFileMeta) {
      const prev = el.currentFileMeta.innerHTML;
      el.currentFileMeta.textContent = `リンク先が見つかりません: ${resolved || decoded}`;
      setTimeout(() => {
        if (el.currentFileMeta && el.currentFileMeta.textContent.startsWith('リンク先が見つかりません:')) {
          el.currentFileMeta.innerHTML = prev;
        }
      }, 3500);
    }
  }

  el.contentArea.addEventListener('click', async (e) => {
    const a = e.target.closest('a[href]');
    if (!a) return;
    const rawHref = (a.getAttribute('href') || '').trim();
    if (!rawHref) return;
    e.preventDefault();
    e.stopPropagation();
    await navigateToHref(rawHref);
  });

  try {
    const savedOutline = localStorage.getItem('mv_show_outline');
    if (savedOutline === 'false') state.mdShowOutline = false;
  } catch (_) {}

  function applyOutlineState() {
    if (!el.outlineDock || !el.outlineEdgeToggle) return;
    const show = state.presentationMode ? state.presShowOutline : state.mdShowOutline;
    el.outlineDock.classList.toggle('collapsed', !show);
    el.outlineEdgeToggle.textContent = show ? '‹' : '›';
    el.outlineEdgeToggle.title = show ? 'アウトラインを閉じる' : 'アウトラインを開く';
  }

  function clearOutline() {
    if (state.outlineScrollHandler) {
      el.contentArea.removeEventListener('scroll', state.outlineScrollHandler);
      state.outlineScrollHandler = null;
    }
    if (el.outlineDock) el.outlineDock.classList.add('hidden');
    if (el.outlineList) el.outlineList.innerHTML = '';
  }

  if (el.outlineEdgeToggle) {
    el.outlineEdgeToggle.addEventListener('click', () => {
      if (state.presentationMode) {
        state.presShowOutline = !state.presShowOutline;
      } else {
        state.mdShowOutline = !state.mdShowOutline;
        try { localStorage.setItem('mv_show_outline', String(state.mdShowOutline)); } catch (_) {}
      }
      applyOutlineState();
      if (state.presentationMode) {
        updatePresentationSlideScale();
        setTimeout(updatePresentationSlideScale, 240);
      }
    });
  }

  function attachOutlineToggleButton(hasItems) {
    if (!hasItems) {
      clearOutline();
      return;
    }
    if (el.outlineDock) el.outlineDock.classList.remove('hidden');
    applyOutlineState();
  }

  function createOutlineSection(secKey, title, count) {
    let collapsed = false;
    try { collapsed = localStorage.getItem(`mv_sec_${secKey}`) === 'false'; } catch (_) {}
    const sec = document.createElement('div');
    sec.className = 'outline-section' + (collapsed ? ' collapsed' : '');
    const hdr = document.createElement('div');
    hdr.className = 'outline-sec-header';
    hdr.innerHTML = `<span class="outline-sec-title"><span class="outline-sec-chev">▾</span><span>${escapeHtml(title)}</span></span><span class="outline-sec-count">${count}</span>`;
    const bodyWrap = document.createElement('div');
    bodyWrap.className = 'outline-sec-body-wrap';
    const body = document.createElement('div');
    body.className = 'outline-sec-body';
    bodyWrap.appendChild(body);
    hdr.onclick = () => {
      collapsed = !collapsed;
      sec.classList.toggle('collapsed', collapsed);
      try { localStorage.setItem(`mv_sec_${secKey}`, String(!collapsed)); } catch (_) {}
    };
    sec.append(hdr, bodyWrap);
    el.outlineList.appendChild(sec);
    return body;
  }

  function extractLinksFromSlides(slidesRaw) {
    const out = [];
    const linkRe = /(!?)\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|<(https?:\/\/[^>\s]+)>/g;
    slidesRaw.forEach((sRaw, idx) => {
      const stripped = sRaw
        .replace(/```[\s\S]*?```/g, '')
        .replace(/`[^`\n]+`/g, '');
      linkRe.lastIndex = 0;
      let m;
      while ((m = linkRe.exec(stripped)) !== null) {
        if (m[4]) {
          out.push({ href: m[4], label: m[4], slideIdx: idx });
        } else if (m[1] !== '!') {
          out.push({ href: m[3], label: m[2].trim(), slideIdx: idx });
        }
      }
    });
    return out;
  }

  function appendLinkSections(overrideRawLinks = null) {
    const rawEntries = overrideRawLinks || Array.from(el.contentArea.querySelectorAll('.md-body a[href], .marp-inner a[href]')).map(a => ({
      href: (a.getAttribute('href') || '').trim(),
      label: (a.textContent || '').trim()
    }));
    const anchorLinks = [];
    const relLinks = [];
    const extLinks = [];
    const seen = new Set();
    for (const ent of rawEntries) {
      const href = (ent.href || '').trim();
      if (!href) continue;
      const label = ent.label || href;
      const key = `${href}\0${label}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (/^(https?:|mailto:|tel:)/i.test(href)) {
        let host = '';
        try { host = new URL(href).hostname; } catch (_) {}
        extLinks.push({ href, label, host, slideIdx: ent.slideIdx });
      } else if (href.startsWith('#')) {
        anchorLinks.push({ href, label, slideIdx: ent.slideIdx });
      } else {
        const { resolved } = resolveLinkTarget(href);
        const missing = !state.files.has(resolved);
        relLinks.push({ href, label, missing, slideIdx: ent.slideIdx });
      }
    }

    if (anchorLinks.length) {
      const ancBody = createOutlineSection('anchor', '📌 内部ジャンプ', anchorLinks.length);
      anchorLinks.forEach((lk) => {
        const item = document.createElement('div');
        item.className = 'outline-item';
        const slideNote = lk.slideIdx !== undefined ? ` (スライド${lk.slideIdx + 1})` : '';
        item.title = lk.href + slideNote;
        const sub = lk.slideIdx !== undefined ? `<span class="outline-link-sub">P${lk.slideIdx + 1}</span>` : '';
        item.innerHTML = `<span class="outline-slide-num">§</span><span class="outline-item-text">${escapeHtml(lk.label)}</span>${sub}`;
        item.onclick = () => navigateToHref(lk.href);
        ancBody.appendChild(item);
      });
    }

    if (relLinks.length) {
      const relBody = createOutlineSection('rel', '🔗 相対リンク', relLinks.length);
      relLinks.forEach((lk) => {
        const item = document.createElement('div');
        item.className = 'outline-item' + (lk.missing ? ' outline-link-missing' : '');
        const slideNote = lk.slideIdx !== undefined ? ` (スライド${lk.slideIdx + 1})` : '';
        item.title = (lk.missing ? `未読込または存在しないパス: ${lk.href}` : lk.href) + slideNote;
        const icon = lk.missing ? '⚠' : '📄';
        const sub = lk.slideIdx !== undefined ? `<span class="outline-link-sub">P${lk.slideIdx + 1}</span>` : '';
        item.innerHTML = `<span class="outline-slide-num">${icon}</span><span class="outline-item-text">${escapeHtml(lk.label)}</span>${sub}`;
        item.onclick = () => navigateToHref(lk.href);
        relBody.appendChild(item);
      });
    }

    if (extLinks.length) {
      const extBody = createOutlineSection('ext', '🌐 外部リンク', extLinks.length);
      extLinks.forEach((lk) => {
        const item = document.createElement('div');
        item.className = 'outline-item';
        const slideNote = lk.slideIdx !== undefined ? ` (スライド${lk.slideIdx + 1})` : '';
        item.title = lk.href + slideNote;
        item.innerHTML = `<span class="outline-item-text">${escapeHtml(lk.label)}</span>${lk.host ? `<span class="outline-link-sub">${escapeHtml(lk.host)}</span>` : ''}`;
        item.onclick = () => navigateToHref(lk.href);
        extBody.appendChild(item);
      });
    }
    return anchorLinks.length + relLinks.length + extLinks.length;
  }

  function buildMarkdownOutline() {
    clearOutline();
    const headings = Array.from(el.contentArea.querySelectorAll('.md-body h1, .md-body h2, .md-body h3, .md-body h4'));
    if (headings.length) {
      const secBody = createOutlineSection('outline', '📑 アウトライン', headings.length);
      const root = { level: 0, children: [] };
      const stack = [root];
      headings.forEach((h, idx) => {
        if (!h.id) h.id = `mv-heading-${idx}`;
        const level = Number(h.tagName[1]);
        while (stack.length > 1 && stack[stack.length - 1].level >= level) {
          stack.pop();
        }
        const node = { h, idx, level, children: [] };
        stack[stack.length - 1].children.push(node);
        stack.push(node);
      });

      const items = new Array(headings.length);
      function renderTreeNodes(nodes, container, depth) {
        nodes.forEach((node) => {
          const wrap = document.createElement('div');
          wrap.className = 'outline-tree-node';
          const item = document.createElement('div');
          item.className = 'outline-item' + (node.idx === 0 ? ' active' : '');
          item.style.paddingLeft = `${depth * 12 + 4}px`;
          const title = node.h.textContent.trim();
          item.title = title;
          if (node.children.length) {
            const chev = document.createElement('span');
            chev.className = 'outline-tree-chev';
            chev.textContent = '▾';
            chev.title = '折りたたむ / 展開';
            chev.onclick = (e) => {
              e.stopPropagation();
              wrap.classList.toggle('collapsed');
            };
            item.appendChild(chev);
          } else {
            const sp = document.createElement('span');
            sp.className = 'outline-tree-spacer';
            item.appendChild(sp);
          }
          const txtSpan = document.createElement('span');
          txtSpan.className = 'outline-item-text';
          txtSpan.textContent = title;
          item.appendChild(txtSpan);
          item.onclick = () => {
            node.h.scrollIntoView({ behavior: 'smooth', block: 'start' });
            items.forEach((it, i) => it && it.classList.toggle('active', i === node.idx));
            const anchor = slugifyHeading(title) || node.h.id;
            if (state.activePath && anchor) updateViewerHistory(state.activePath, anchor, false);
          };
          wrap.appendChild(item);
          items[node.idx] = item;
          if (node.children.length) {
            const cWrap = document.createElement('div');
            cWrap.className = 'outline-tree-children-wrap';
            const cInner = document.createElement('div');
            cInner.className = 'outline-tree-children';
            renderTreeNodes(node.children, cInner, depth + 1);
            cWrap.appendChild(cInner);
            wrap.appendChild(cWrap);
          }
          container.appendChild(wrap);
        });
      }
      renderTreeNodes(root.children, secBody, 0);

      const onScroll = () => {
        const topEdge = el.contentArea.getBoundingClientRect().top + 48;
        let activeIdx = 0;
        if (el.contentArea.scrollTop > 0 && el.contentArea.scrollTop + el.contentArea.clientHeight >= el.contentArea.scrollHeight - 4) {
          activeIdx = headings.length - 1;
        } else {
          for (let i = 0; i < headings.length; i++) {
            if (headings[i].getBoundingClientRect().top <= topEdge) activeIdx = i;
            else break;
          }
        }
        items.forEach((it, i) => it.classList.toggle('active', i === activeIdx));
        if (items[activeIdx]) items[activeIdx].scrollIntoView({ block: 'nearest' });
      };
      state.outlineScrollHandler = onScroll;
      el.contentArea.addEventListener('scroll', onScroll, { passive: true });
    }
    const linkCount = appendLinkSections();
    if (headings.length + linkCount > 0) attachOutlineToggleButton(true);
  }

  function extractSlideTitle(slideMd, idx) {
    const lines = slideMd.split(/\r?\n/);
    let inFence = false;
    let fallback = '';
    for (const raw of lines) {
      const line = raw.trim();
      if (/^```/.test(line)) { inFence = !inFence; continue; }
      if (inFence || !line) continue;
      if (/^<!--/.test(line) || /^!\[/.test(line) || /^---+$/.test(line)) continue;
      const clean = (s) => s.replace(/<[^>]+>/g, '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*]+)\*/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
      const hm = line.match(/^#{1,6}\s+(.+)$/);
      if (hm) {
        const t = clean(hm[1]);
        if (t) return t;
      }
      if (!fallback) {
        const t = clean(line.replace(/^(?:[-*+]|\d+\.)\s+/, ''));
        if (t) fallback = t;
      }
    }
    return fallback || `スライド ${idx + 1}`;
  }

  function buildMarpOutline(slidesRaw, rawText, filePath, gridEl = null) {
    clearOutline();
    if (slidesRaw.length) {
      const secBody = createOutlineSection('outline', '📑 アウトライン', slidesRaw.length);
      const items = [];
      slidesRaw.forEach((sRaw, idx) => {
        const title = extractSlideTitle(sRaw, idx);
        const item = document.createElement('div');
        item.className = 'outline-item' + (!state.slideGrid && idx === state.slideIndex ? ' active' : '');
        item.title = `${idx + 1}. ${title}`;
        item.innerHTML = `<span class="outline-item-text">${escapeHtml(title)}</span>`;
        item.onclick = () => {
          if (state.slideGrid && gridEl && gridEl.children[idx]) {
            gridEl.children[idx].scrollIntoView({ behavior: 'smooth', block: 'center' });
            items.forEach((it, i) => it.classList.toggle('active', i === idx));
          } else {
            state.slideIndex = idx;
            renderMarkdownFile(rawText, filePath);
          }
          updateViewerHistory(filePath, `slide-${idx + 1}`, false);
        };
        secBody.appendChild(item);
        items.push(item);
      });
      if (!state.slideGrid && items[state.slideIndex]) {
        items[state.slideIndex].scrollIntoView({ block: 'nearest' });
      }
    }
    const linkCount = appendLinkSections(extractLinksFromSlides(slidesRaw));
    if (slidesRaw.length + linkCount > 0) attachOutlineToggleButton(true);
  }

  async function loadMarpThemeCss(themeName, baseFilePath) {
    if (!themeName) return '';
    const builtin = new Set(['default', 'dark', 'gaia', 'uncover']);
    if (builtin.has(themeName)) return '';
    const cssEntries = [];
    for (const [k, info] of state.files.entries()) {
      if (info.ext === 'css') cssEntries.push({ path: k, file: info.file });
    }
    if (!cssEntries.length) return '';

    const baseParts = (baseFilePath || '').split('/').slice(0, -1);
    const scoreEntry = (p) => {
      let s = 0;
      const fname = p.split('/').pop().toLowerCase();
      if (fname === `${themeName.toLowerCase()}.css`) s += 100;
      if (p.toLowerCase().includes('/themes/') || p.toLowerCase().startsWith('themes/')) s += 20;
      const pParts = p.split('/').slice(0, -1);
      let common = 0;
      while (common < baseParts.length && common < pParts.length && baseParts[common] === pParts[common]) common++;
      return s + common * 5;
    };
    cssEntries.sort((a, b) => scoreEntry(b.path) - scoreEntry(a.path));

    let matchedCss = '';
    for (const ent of cssEntries) {
      const text = await ent.file.text();
      const m = text.match(/\/\*\s*@theme\s+([^\s*]+)\s*\*\//);
      if (m && m[1].trim() === themeName) {
        matchedCss = text;
        break;
      }
    }
    if (!matchedCss) {
      const byName = cssEntries.find(e => e.path.split('/').pop().toLowerCase() === `${themeName.toLowerCase()}.css`);
      if (byName) matchedCss = await byName.file.text();
    }
    if (!matchedCss) return '';

    let css = matchedCss.replace(/@import\s+['"][^'"]+['"]\s*;/g, '');
    if (!css.includes('.marp-slide')) {
      const cls = `.marp-slide.theme-${themeName}`;
      css = css
        .replace(/(^|[},\s])section(\.[a-zA-Z0-9_-]+)?/g, (_, pre, mod) => `${pre}${cls}${mod ? `.class-${mod.slice(1)}` : ''}`)
        .replace(/(^|[},\s])header\b/g, `$1${cls} .marp-header`)
        .replace(/(^|[},\s])footer\b/g, `$1${cls} .marp-footer`);
    }
    return css;
  }

  async function renderMarkdownFile(rawText, filePath, initialAnchor = '') {
    const { meta, body } = parseFrontmatter(rawText);
    const useSlide = (meta.marp === 'true');

    let combinedCss = '';
    if (!state.mdShowRaw && useSlide && meta.theme) {
      combinedCss += await loadMarpThemeCss(meta.theme, filePath);
      if (state.activePath !== filePath) return;
    }
    if (!state.mdShowRaw && meta.style) {
      combinedCss += (combinedCss ? '\n' : '') + meta.style;
    }

    const canReuseSingleSlideUi = !!(
      useSlide &&
      !state.mdShowRaw &&
      !state.slideGrid &&
      state.activeMarpSlides &&
      state.activeMarpSlides.filePath === filePath &&
      state.activeMarpSlides.rawText === rawText &&
      el.contentArea &&
      el.contentArea.querySelector('.slide-stage') &&
      !el.contentArea.querySelector('.slide-deck-grid') &&
      el.outlineDock &&
      !el.outlineDock.classList.contains('hidden')
    );

    if (!canReuseSingleSlideUi) {
      resetSubbarAll();
      clearOutline();
      state.activeMarpSlides = null;
    }
    updateScrollTopBtn();

    if (combinedCss) {
      if (!state.customStyleEl || state.customStyleEl.textContent !== combinedCss) {
        if (state.customStyleEl) state.customStyleEl.remove();
        state.customStyleEl = document.createElement('style');
        state.customStyleEl.textContent = combinedCss;
        document.head.appendChild(state.customStyleEl);
      }
    } else if (state.customStyleEl) {
      state.customStyleEl.remove();
      state.customStyleEl = null;
    }

    if (!canReuseSingleSlideUi) {
      const compareBtn = document.createElement('button');
      setCompareMenuBtnState(compareBtn, state.splitCompare && !state.mdShowRaw);
      compareBtn.onclick = () => {
        closeSubbarMoreMenu();
        setSplitCompare(!state.splitCompare);
        renderMarkdownFile(rawText, filePath);
      };
      addSubbarMenuBtn(compareBtn);

      const rawToggleBtn = document.createElement('button');
      setMenuCheckBtnState(rawToggleBtn, '📝 Raw表示', state.mdShowRaw);
      rawToggleBtn.onclick = () => {
        closeSubbarMoreMenu();
        setShowRaw(!state.mdShowRaw);
        renderMarkdownFile(rawText, filePath);
      };
      addSubbarMenuBtn(rawToggleBtn);

      const presBtn = document.createElement('button');
      presBtn.textContent = '📽️ プレゼン表示';
      presBtn.onclick = async () => {
        closeSubbarMoreMenu();
        requestPresentationFullscreen();
        if (state.mdShowRaw || state.slideGrid || state.splitCompare) {
          setShowRaw(false);
          setSlideGrid(false);
          setSplitCompare(false);
          await renderMarkdownFile(rawText, filePath);
        }
        enterPresentationMode();
      };
      addSubbarMenuBtn(presBtn);
    }

    if (useSlide) {
      let deckTitle = (meta.title || '').trim();
      if (!deckTitle) {
        const firstSlide = splitMarpSlides(body)[0];
        if (firstSlide) {
          const extracted = extractSlideTitle(firstSlide, 0);
          if (extracted && extracted !== 'スライド 1') deckTitle = extracted;
        }
      }
      state.activeSlideTitle = deckTitle;
    } else {
      state.activeSlideTitle = '';
    }
    updateCurrentPathDisplay();

    if (state.mdShowRaw) {
      hideMarpNotesUI();
      el.currentTypeBadge.textContent = useSlide ? 'MARP (RAW)' : 'MD (RAW)';
      renderCodeView(rawText, 'md', false);
      return;
    }
    el.currentTypeBadge.textContent = useSlide ? 'MARP' : 'MD';

    if (!useSlide) {
      hideMarpNotesUI();
      const html = renderMdToHtml(body, filePath);
      el.contentArea.innerHTML = `<div class="md-body">${html}</div>`;
      await finalizeDiagramsAndMath(el.contentArea);
      buildMarkdownOutline();
      syncPresCanvas();
      if (state.splitCompare) wrapCompareWithRaw(rawText, 'md');
      return;
    }

    // Split slides by --- outside code fences
    const slidesRaw = splitMarpSlides(body);
    if (initialAnchor) {
      const anchorIdx = findMarpSlideIndexForAnchor(slidesRaw, initialAnchor);
      if (anchorIdx >= 0) state.slideIndex = anchorIdx;
    }
    state.activeMarpSlides = { slidesRaw, rawText, filePath };
    el.currentTypeBadge.textContent = `MARP (${slidesRaw.length}枚)`;

    if (!canReuseSingleSlideUi) {
      const gridBtn = document.createElement('button');
      setMenuCheckBtnState(gridBtn, '🗂️ 一覧表示', state.slideGrid);
      gridBtn.onclick = () => { closeSubbarMoreMenu(); setSlideGrid(!state.slideGrid); renderMarkdownFile(rawText, filePath); };
      addSubbarMenuBtn(gridBtn, false, 'top');
    }

    if (state.slideGrid) {
      hideMarpNotesUI();
      const grid = document.createElement('div');
      grid.className = 'slide-deck-grid';
      slidesRaw.forEach((sRaw, idx) => {
        const card = buildSlideElement(sRaw, idx, slidesRaw.length, meta, filePath);
        card.onclick = () => { state.slideIndex = idx; setSlideGrid(false); renderMarkdownFile(rawText, filePath); };
        grid.appendChild(card);
      });
      el.contentArea.innerHTML = '';
      el.contentArea.appendChild(grid);
      buildMarpOutline(slidesRaw, rawText, filePath, grid);
      await finalizeDiagramsAndMath(grid);
      if (state.splitCompare) wrapCompareWithRaw(rawText, 'md', { marpSlideIndex: -1 });
    } else {
      if (state.slideIndex >= slidesRaw.length) state.slideIndex = Math.max(0, slidesRaw.length - 1);
      const stage = document.createElement('div');
      stage.className = 'slide-stage';

      const controls = document.createElement('div');
      controls.className = 'slide-controls';
      const firstBtn = document.createElement('button');
      firstBtn.className = 'slide-first-btn';
      firstBtn.textContent = '⏮ 先頭';
      firstBtn.title = '先頭スライドへ (Home)';
      firstBtn.disabled = state.slideIndex === 0;
      firstBtn.onclick = () => { state.slideIndex = 0; renderMarkdownFile(rawText, filePath); };

      const prevBtn = document.createElement('button');
      prevBtn.className = 'slide-prev-btn';
      prevBtn.textContent = '◀ 前へ';
      prevBtn.disabled = state.slideIndex === 0;
      prevBtn.onclick = () => { state.slideIndex--; renderMarkdownFile(rawText, filePath); };

      const counter = document.createElement('span');
      counter.className = 'slide-counter';
      counter.textContent = `${state.slideIndex + 1} / ${slidesRaw.length}`;

      const nextBtn = document.createElement('button');
      nextBtn.className = 'slide-next-btn';
      nextBtn.textContent = '次へ ▶';
      nextBtn.disabled = state.slideIndex >= slidesRaw.length - 1;
      nextBtn.onclick = () => { state.slideIndex++; renderMarkdownFile(rawText, filePath); };

      const lastBtn = document.createElement('button');
      lastBtn.className = 'slide-last-btn';
      lastBtn.textContent = '最後 ⏭';
      lastBtn.title = '最終スライドへ (End)';
      lastBtn.disabled = state.slideIndex >= slidesRaw.length - 1;
      lastBtn.onclick = () => { state.slideIndex = slidesRaw.length - 1; renderMarkdownFile(rawText, filePath); };

      controls.append(firstBtn, prevBtn, counter, nextBtn, lastBtn);
      const slideEl = buildSlideElement(slidesRaw[state.slideIndex], state.slideIndex, slidesRaw.length, meta, filePath);
      if (state.activeSlideTitle) {
        const titleEl = document.createElement('div');
        titleEl.className = 'slide-deck-title';
        titleEl.textContent = state.activeSlideTitle;
        titleEl.title = state.activeSlideTitle;
        stage.appendChild(titleEl);
      }
      const slideFrame = document.createElement('div');
      slideFrame.className = 'marp-slide-frame';
      slideFrame.appendChild(slideEl);
      stage.append(slideFrame, controls);

      const notes = extractPresenterNotes(slidesRaw[state.slideIndex]);
      updateMarpNotesUI(notes, state.slideIndex, slidesRaw.length);

      el.contentArea.innerHTML = '';
      el.contentArea.appendChild(stage);
      syncMarpSlideHistory(filePath, state.slideIndex);
      updatePresentationSlideScale();
      syncPresCanvas();
      if (canReuseSingleSlideUi) {
        const outlineSec = el.outlineList && el.outlineList.querySelector('.outline-section');
        if (outlineSec) {
          const items = Array.from(outlineSec.querySelectorAll('.outline-item'));
          items.forEach((it, i) => it.classList.toggle('active', i === state.slideIndex));
          if (items[state.slideIndex]) items[state.slideIndex].scrollIntoView({ block: 'nearest' });
        }
      } else {
        buildMarpOutline(slidesRaw, rawText, filePath, null);
      }
      await finalizeDiagramsAndMath(slideEl);
      if (state.splitCompare) {
        wrapCompareWithRaw(rawText, 'md', { marpSlideIndex: state.slideIndex });
        updatePresentationSlideScale();
      }
    }
  }

  function splitMarpSlides(body) {
    const lines = body.split(/\r?\n/);
    const slides = [];
    let current = [];
    let inCode = false;
    for (const line of lines) {
      if (/^```/.test(line.trim())) inCode = !inCode;
      if (!inCode && /^---\s*$/.test(line.trim())) {
        slides.push(current.join('\n'));
        current = [];
      } else {
        current.push(line);
      }
    }
    slides.push(current.join('\n'));
    return slides.filter(s => s.trim().length > 0);
  }

  function extractPresenterNotes(slideMd) {
    const notes = [];
    const re = /<!--([\s\S]*?)-->/g;
    let m;
    while ((m = re.exec(slideMd)) !== null) {
      const inner = m[1].trim();
      if (/^(_?[a-zA-Z0-9_-]+:|fit$|scoped$)/.test(inner)) continue;
      if (inner) notes.push(inner);
    }
    return notes;
  }

  function buildSlideElement(slideMd, index, total, meta, filePath) {
    const slide = document.createElement('section');
    slide.className = 'marp-slide';
    if (meta.theme) slide.classList.add(`theme-${meta.theme}`);

    // Spot directives
    let bgColor = '';
    let textColor = '';
    let slideHeader = meta.header || '';
    let slideFooter = meta.footer || '';
    let slidePaginate = meta.paginate || '';
    const commentRe = /<!--([\s\S]*?)-->/g;
    let cm;
    while ((cm = commentRe.exec(slideMd)) !== null) {
      const lines = cm[1].split(/\r?\n/);
      for (const l of lines) {
        const kv = l.trim().match(/^_?(class|backgroundColor|color|header|footer|paginate):\s*(.*)$/);
        if (kv) {
          const val = kv[2].trim().replace(/^['"]|['"]$/g, '');
          if (kv[1] === 'class') val.split(/\s+/).filter(Boolean).forEach(c => slide.classList.add(`class-${c}`));
          if (kv[1] === 'backgroundColor') bgColor = val;
          if (kv[1] === 'color') textColor = val;
          if (kv[1] === 'header') slideHeader = val;
          if (kv[1] === 'footer') slideFooter = val;
          if (kv[1] === 'paginate') slidePaginate = val;
        }
      }
    }
    if (bgColor) slide.style.backgroundColor = bgColor;
    if (textColor) slide.style.color = textColor;

    // Detect Marp bg image syntax: ![bg left:40%](url) or ![bg right:45%](url) or ![bg](url)
    let splitLeft = null;
    let splitRight = null;
    let fullBg = null;
    const cleanedMd = slideMd.replace(/!\[([^\]]*bg[^\]]*)\]\(([^)]+)\)/gi, (full, alt, href) => {
      const resolved = resolveAssetUrl(href.trim(), filePath);
      const leftM = alt.match(/\bleft(?::(\d+%))?/i);
      const rightM = alt.match(/\bright(?::(\d+%))?/i);
      if (leftM) {
        splitLeft = { url: resolved, width: leftM[1] || '50%' };
      } else if (rightM) {
        splitRight = { url: resolved, width: rightM[1] || '50%' };
      } else {
        fullBg = resolved;
      }
      return '';
    });

    if (fullBg) {
      const bgDiv = document.createElement('div');
      bgDiv.className = 'marp-bg-full';
      bgDiv.style.backgroundImage = `url("${fullBg}")`;
      slide.appendChild(bgDiv);
    }
    if (splitLeft) {
      const d = document.createElement('div');
      d.className = 'marp-bg-split';
      d.style.width = splitLeft.width;
      d.style.backgroundImage = `url("${splitLeft.url}")`;
      slide.appendChild(d);
    }

    const inner = document.createElement('div');
    inner.className = 'marp-inner';
    inner.innerHTML = renderMdToHtml(cleanedMd, filePath);
    slide.appendChild(inner);

    if (splitRight) {
      const d = document.createElement('div');
      d.className = 'marp-bg-split';
      d.style.width = splitRight.width;
      d.style.backgroundImage = `url("${splitRight.url}")`;
      slide.appendChild(d);
    }

    if (slideHeader) {
      slide.classList.add('has-header');
      const h = document.createElement('div');
      h.className = 'marp-header';
      h.textContent = slideHeader;
      slide.appendChild(h);
    }
    if (slideFooter || slidePaginate === 'true') {
      const f = document.createElement('div');
      f.className = 'marp-footer';
      f.innerHTML = `<span>${escapeHtml(slideFooter)}</span><span>${slidePaginate === 'true' ? `${index + 1} / ${total}` : ''}</span>`;
      slide.appendChild(f);
    }

    return slide;
  }

  // Keyboard navigation for slides & normal Markdown scrolling
  window.addEventListener('keydown', (e) => {
    if (!state.activePath) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const active = document.activeElement;
    if (active && (['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName) || active.isContentEditable || active === el.fileList)) return;
    if (document.querySelector('.modal-backdrop.visible')) return;

    if (state.activeMarpSlides && !state.slideGrid && !state.mdShowRaw) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') {
        const nextBtn = document.querySelector('.slide-controls .slide-next-btn');
        if (nextBtn) {
          e.preventDefault();
          if (!nextBtn.disabled) nextBtn.click();
        }
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === 'Backspace') {
        const prevBtn = document.querySelector('.slide-controls .slide-prev-btn');
        if (prevBtn) {
          e.preventDefault();
          if (!prevBtn.disabled) prevBtn.click();
        }
      } else if (e.key === 'Home') {
        const firstBtn = document.querySelector('.slide-controls .slide-first-btn');
        if (firstBtn) {
          e.preventDefault();
          if (!firstBtn.disabled) firstBtn.click();
        }
      } else if (e.key === 'End') {
        const lastBtn = document.querySelector('.slide-controls .slide-last-btn');
        if (lastBtn) {
          e.preventDefault();
          if (!lastBtn.disabled) lastBtn.click();
        }
      }
      return;
    }

    const info = state.files.get(state.activePath);
    if (info && (info.ext === 'md' || info.ext === 'markdown') && !state.activeMarpSlides && !state.mdShowRaw) {
      const pageStep = Math.max(200, Math.round(el.contentArea.clientHeight * 0.85));
      const behavior = e.repeat ? 'auto' : 'smooth';
      if (e.key === ' ') {
        e.preventDefault();
        el.contentArea.scrollBy({ top: e.shiftKey ? -pageStep : pageStep, behavior });
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        el.contentArea.scrollBy({ top: pageStep, behavior });
      } else if (e.key === 'Backspace' || e.key === 'ArrowUp') {
        e.preventDefault();
        el.contentArea.scrollBy({ top: -pageStep, behavior });
      }
    }
  });

  // Wheel navigation for Marp 1-slide view
  (() => {
    let lastWheelNavAt = 0;
    let lastWheelEventAt = 0;
    let wheelDeltaAcc = 0;
    el.contentArea.addEventListener('wheel', (e) => {
      if (!state.activePath || !state.activeMarpSlides || state.slideGrid || state.mdShowRaw) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('.modal-backdrop.visible')) return;
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || e.deltaY === 0) return;

      const inner = e.target.closest('.marp-inner');
      if (inner && inner.scrollHeight > inner.clientHeight + 2) {
        const atTop = inner.scrollTop <= 1;
        const atBottom = inner.scrollTop + inner.clientHeight >= inner.scrollHeight - 2;
        if ((e.deltaY > 0 && !atBottom) || (e.deltaY < 0 && !atTop)) return;
      }

      e.preventDefault();
      const now = performance.now();
      if (now - lastWheelNavAt < 450) return;
      if (now - lastWheelEventAt > 220 || (wheelDeltaAcc !== 0 && Math.sign(wheelDeltaAcc) !== Math.sign(e.deltaY))) {
        wheelDeltaAcc = 0;
      }
      lastWheelEventAt = now;
      wheelDeltaAcc += e.deltaY;
      if (Math.abs(wheelDeltaAcc) < 100) return;

      const dir = wheelDeltaAcc > 0 ? 1 : -1;
      wheelDeltaAcc = 0;
      lastWheelNavAt = now;
      const btn = document.querySelector(dir > 0 ? '.slide-controls .slide-next-btn' : '.slide-controls .slide-prev-btn');
      if (btn && !btn.disabled) btn.click();
    }, { passive: false });
  })();

  // Scroll-to-top floating button for Markdown
  function updateScrollTopBtn() {
    if (!el.scrollTopBtn) return;
    const info = state.activePath ? state.files.get(state.activePath) : null;
    const isMdScrollable = !!(info && (info.ext === 'md' || info.ext === 'markdown') && (!state.activeMarpSlides || state.slideGrid) && !state.mdShowRaw);
    const show = isMdScrollable && el.contentArea.scrollTop > 240;
    el.scrollTopBtn.classList.toggle('visible', show);
  }
  el.contentArea.addEventListener('scroll', updateScrollTopBtn, { passive: true });
  if (el.scrollTopBtn) {
    el.scrollTopBtn.addEventListener('click', () => {
      el.contentArea.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  // --- Mermaid Standalone ---
  async function renderMermaidStandalone(text) {
    const fileSize = state.files.get(state.activePath)?.file?.size || 0;
    resetSubbarAll();
    const cmpBtn = document.createElement('button');
    setCompareMenuBtnState(cmpBtn, state.splitCompare && !state.mmdShowRaw);
    cmpBtn.onclick = () => {
      closeSubbarMoreMenu();
      setSplitCompare(!state.splitCompare);
      renderMermaidStandalone(text);
    };
    addSubbarMenuBtn(cmpBtn);

    const rawBtn = document.createElement('button');
    setMenuCheckBtnState(rawBtn, '📝 Raw表示', state.mmdShowRaw);
    rawBtn.onclick = () => {
      closeSubbarMoreMenu();
      setShowRaw(!state.mmdShowRaw);
      renderMermaidStandalone(text);
    };
    addSubbarMenuBtn(rawBtn);

    if (state.mmdShowRaw) {
      setFindEnabled(true);
      el.currentTypeBadge.textContent = 'MMD (RAW)';
      updateFileMeta(fileSize, text, null);
      renderCodeView(text, 'mmd', false);
      if (state.findEnabled && state.findQuery) runDocumentFind(false);
      return;
    }
    setFindEnabled(state.splitCompare);
    el.currentTypeBadge.textContent = 'MMD';
    el.contentArea.innerHTML = `<div class="panzoom-stage" id="pzMmdStage"><div class="panzoom-target mermaid-panzoom" id="pzMmdTarget"><div class="mermaid">${escapeHtml(text)}</div></div></div>`;
    await finalizeDiagramsAndMath(el.contentArea);
    if (state.splitCompare) wrapCompareWithRaw(text, 'mmd');
    const stageEl = document.getElementById('pzMmdStage');
    const targetEl = document.getElementById('pzMmdTarget');
    const svgEl = targetEl ? targetEl.querySelector('svg') : null;
    if (stageEl && targetEl && svgEl) {
      const vb = svgEl.viewBox && svgEl.viewBox.baseVal;
      const rect = svgEl.getBoundingClientRect();
      const w = (vb && vb.width > 0) ? vb.width : (rect.width || 600);
      const h = (vb && vb.height > 0) ? vb.height : (rect.height || 400);
      svgEl.style.maxWidth = 'none';
      svgEl.setAttribute('width', String(w));
      svgEl.setAttribute('height', String(h));
      updateFileMeta(fileSize, text, { width: w, height: h });
      initPanZoomStage(stageEl, targetEl, w + 32, h + 32);
    }
  }

  // --- CSV / TSV Viewer ---
  let currentCsvData = { allRows: [], headers: [], rows: [] };
  function applyCsvHeaderMode() {
    const all = currentCsvData.allRows;
    if (state.csvHasHeader) {
      currentCsvData.headers = all[0] || [];
      currentCsvData.rows = all.slice(1);
    } else {
      const colCount = all.reduce((m, r) => Math.max(m, r.length), 0);
      currentCsvData.headers = Array.from({ length: colCount }, (_, i) => `列${i + 1}`);
      currentCsvData.rows = all;
    }
  }

  async function renderCsvFile(file, isTsv) {
    const buf = await file.arrayBuffer();
    const decoder = new TextDecoder(state.csvEncoding);
    const text = decoder.decode(buf);
    updateFileMeta(file.size, text);
    const parsed = Papa.parse(text, {
      delimiter: isTsv ? '\t' : '',
      skipEmptyLines: true
    });
    currentCsvData.allRows = parsed.data || [];
    applyCsvHeaderMode();

    const renderView = () => {
      resetSubbarAll();
      const cmpBtn = document.createElement('button');
      setCompareMenuBtnState(cmpBtn, state.splitCompare && !state.csvShowRaw);
      cmpBtn.onclick = () => {
        closeSubbarMoreMenu();
        setSplitCompare(!state.splitCompare);
        renderView();
      };
      addSubbarMenuBtn(cmpBtn);

      const rawBtn = document.createElement('button');
      setMenuCheckBtnState(rawBtn, '📝 Raw表示', state.csvShowRaw);
      rawBtn.onclick = () => {
        closeSubbarMoreMenu();
        setShowRaw(!state.csvShowRaw);
        renderView();
      };
      addSubbarMenuBtn(rawBtn);

      if (!state.csvShowRaw) {
        const hdrBtn = document.createElement('button');
        hdrBtn.textContent = state.csvHasHeader ? '1行目: ヘッダー ON' : '1行目: ヘッダー OFF';
        hdrBtn.className = state.csvHasHeader ? 'active' : '';
        hdrBtn.onclick = (e) => {
          e.stopPropagation();
          state.csvHasHeader = !state.csvHasHeader;
          state.csvSortCol = null;
          state.csvSearchCols = null;
          state.csvColWidths = null;
          applyCsvHeaderMode();
          renderView();
        };
        addSubbarMenuBtn(hdrBtn);
      }

      const encBtn = document.createElement('button');
      encBtn.textContent = `文字コード: ${state.csvEncoding.toUpperCase()}`;
      encBtn.onclick = (e) => {
        e.stopPropagation();
        state.csvEncoding = state.csvEncoding === 'utf-8' ? 'shift_jis' : 'utf-8';
        renderCsvFile(file, isTsv);
      };
      addSubbarMenuBtn(encBtn);

      if (state.csvShowRaw) {
        state.csvFindApi = null;
        el.currentTypeBadge.textContent = (isTsv ? 'TSV' : 'CSV') + ' (RAW)';
        renderCodeView(text, isTsv ? 'tsv' : 'csv', false);
      } else {
        el.currentTypeBadge.textContent = isTsv ? 'TSV' : 'CSV';
        drawCsvTable(null);
        if (state.splitCompare) wrapCompareWithRaw(text, isTsv ? 'tsv' : 'csv', { csvScroll: true });
      }
    };
    renderView();
  }

  function drawCsvTable(dpContext = null) {
    let rows = [];

    function computeFilteredAndSortedRows() {
      let list = currentCsvData.rows;
      const q = state.csvSearch.trim().toLowerCase();
      if (q) {
        const cols = state.csvSearchCols;
        list = list.filter(r => {
          if (cols === null) return r.some(cell => String(cell).toLowerCase().includes(q));
          for (const c of cols) {
            if (String(r[c] ?? '').toLowerCase().includes(q)) return true;
          }
          return false;
        });
      }
      if (state.csvSortCol !== null) {
        const col = state.csvSortCol;
        const asc = state.csvSortAsc ? 1 : -1;
        list = [...list].sort((a, b) => {
          const va = a[col] ?? '';
          const vb = b[col] ?? '';
          const na = Number(va), nb = Number(vb);
          if (va !== '' && vb !== '' && !isNaN(na) && !isNaN(nb)) return (na - nb) * asc;
          return String(va).localeCompare(String(vb), 'ja') * asc;
        });
      }
      rows = list;
    }

    computeFilteredAndSortedRows();

    const dpHeaderHtml = dpContext ? `
      <div class="dp-header">
        <div class="dp-title">📚 ${escapeHtml(dpContext.title)}</div>
        ${dpContext.description ? `<div class="dp-desc">${escapeHtml(dpContext.description)}</div>` : ''}
      </div>` : '';
    const dpTabsHtml = dpContext ? `
      <div class="sheet-tabs-bar">
        ${dpContext.resources.map((r, i) => `
          <button class="sheet-tab ${i === dpContext.activeIndex ? 'active' : ''}" data-sheet-idx="${i}" title="${escapeHtml(r.path || '')}">
            ${escapeHtml(r.title || r.name || r.path)}
          </button>
        `).join('')}
      </div>` : '';

    el.contentArea.innerHTML = `
      <div class="csv-container">
        ${dpHeaderHtml}
        <div class="csv-toolbar">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <input type="text" class="search-input" id="csvSearchBox" style="width:210px;" placeholder="行を絞り込み..." value="${escapeHtml(state.csvSearch)}">
            <div class="dropdown" id="csvColDropdown">
              <button id="csvColBtn" type="button" title="絞り込み対象の列を選択">対象列: 全列 ▾</button>
              <div class="dropdown-menu csv-col-menu" id="csvColMenu">
                <label class="csv-col-item">
                  <input type="checkbox" id="csvColAllChk" ${state.csvSearchCols === null ? 'checked' : ''}>
                  <span><strong>すべての列（全列）</strong></span>
                </label>
                <div class="dropdown-divider"></div>
                <div class="csv-col-list" id="csvColList">
                  ${currentCsvData.headers.map((h, i) => {
                    const isChk = state.csvSearchCols === null || state.csvSearchCols.has(i);
                    return `<label class="csv-col-item" title="${i + 1}. ${escapeHtml(h)}"><input type="checkbox" data-col-idx="${i}" ${isChk ? 'checked' : ''}><span class="csv-col-name"><span style="color:var(--text-muted);margin-right:4px;">${i + 1}.</span>${escapeHtml(h)}</span></label>`;
                  }).join('')}
                </div>
              </div>
            </div>
            <span id="csvCountBadge" style="font-size:13px;color:var(--text-muted);">${rows.length.toLocaleString()} 行 × ${currentCsvData.headers.length} 列</span>
            ${state.csvSortCol !== null ? `<button id="csvClearSort" title="並び替えを元の順に戻す">✕ ソート解除</button>` : ''}
          </div>
          <div style="font-size:12px;color:var(--text-muted);" id="csvVisibleRange"></div>
        </div>
        <div class="csv-table-wrap" id="csvTableWrap">
          <table class="csv-table${state.csvColWidths ? ' has-col-widths' : ''}" id="csvTable"${state.csvColWidths ? ` style="width:${(state.csvColWidths.rn || 48) + currentCsvData.headers.reduce((s, _, i) => s + (state.csvColWidths[i] || 120), 0)}px"` : ''}>
            <colgroup><col${state.csvColWidths?.rn ? ` style="width:${state.csvColWidths.rn}px"` : ''}>${currentCsvData.headers.map((_, i) => `<col data-col-w="${i}"${state.csvColWidths?.[i] ? ` style="width:${state.csvColWidths[i]}px"` : ''}>`).join('')}</colgroup>
            <thead><tr><th class="csv-rn-th">#</th>${currentCsvData.headers.map((h, i) => {
              const isSorted = state.csvSortCol === i;
              const mark = isSorted ? (state.csvSortAsc ? '▲' : '▼') : '⇅';
              return `<th data-col="${i}" class="${isSorted ? 'sorted' : ''}" title="${i + 1}列目: ${escapeHtml(h)}&#10;クリックでソート（昇順 → 降順 → 解除）">${escapeHtml(h)}<span class="csv-sort-icon">${mark}</span><span class="csv-col-resizer" data-resize-col="${i}" title="ドラッグして列幅を調整（ダブルクリックでリセット）"></span></th>`;
            }).join('')}</tr></thead>
            <tbody id="csvTbody"></tbody>
          </table>
        </div>
        ${dpTabsHtml}
      </div>
    `;

    const wrap = document.getElementById('csvTableWrap');
    const tbody = document.getElementById('csvTbody');
    const rangeEl = document.getElementById('csvVisibleRange');
    const countBadge = document.getElementById('csvCountBadge');
    const ROW_H = 31;
    const OVERSCAN = 15;
    const colSpan = currentCsvData.headers.length + 1;
    let lastStart = -1;
    let lastEnd = -1;

    function renderVisibleRows() {
      const viewH = wrap.clientHeight > 80 ? wrap.clientHeight : Math.max(500, window.innerHeight - 230);
      const scrollTop = wrap.scrollTop;
      const firstVis = Math.floor(scrollTop / ROW_H);
      const visCount = Math.ceil(viewH / ROW_H);
      const startIdx = Math.max(0, firstVis - OVERSCAN);
      const endIdx = Math.min(rows.length, firstVis + visCount + OVERSCAN);

      if (rows.length) {
        const shownStart = Math.min(rows.length, firstVis + 1);
        const shownEnd = Math.min(rows.length, firstVis + visCount);
        rangeEl.textContent = `${shownStart.toLocaleString()}–${shownEnd.toLocaleString()} / ${rows.length.toLocaleString()} 行`;
      } else {
        rangeEl.textContent = '0 行';
      }

      if (startIdx === lastStart && endIdx === lastEnd) return;
      lastStart = startIdx;
      lastEnd = endIdx;

      const topPad = startIdx * ROW_H;
      const bottomPad = Math.max(0, (rows.length - endIdx) * ROW_H);
      const slice = rows.slice(startIdx, endIdx);

      const activeFind = (state.findEnabled && state.findQuery && state.findMatches[state.findIndex]) ? state.findMatches[state.findIndex] : null;
      const parts = [];
      if (topPad > 0) parts.push(`<tr class="csv-vspacer"><td colspan="${colSpan}"><div style="height:${topPad}px;"></div></td></tr>`);
      for (let i = 0; i < slice.length; i++) {
        const r = slice[i];
        const rIdx = startIdx + i;
        const rowNum = rIdx + 1;
        parts.push(`<tr><td class="csv-rn" title="ダブルクリックで行の詳細を表示">${rowNum}</td>${currentCsvData.headers.map((_, c) => {
          const val = r[c] ?? '';
          const isCur = !!(activeFind && activeFind.rowIdx === rIdx && activeFind.colIdx === c);
          let cellHtml;
          if (state.findEnabled && state.findQuery) {
            const flags = state.findCase ? 'g' : 'gi';
            const re = new RegExp(state.findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags);
            const str = String(val);
            let out = '', last = 0, m;
            while ((m = re.exec(str)) !== null) {
              if (m.index > last) out += escapeHtml(str.slice(last, m.index));
              out += `<mark class="find-hl${isCur ? ' current' : ''}">${escapeHtml(m[0])}</mark>`;
              last = m.index + m[0].length;
              if (!m[0].length) break;
            }
            if (last < str.length) out += escapeHtml(str.slice(last));
            cellHtml = out;
          } else {
            const colMatch = state.csvSearchCols === null || state.csvSearchCols.has(c);
            cellHtml = colMatch ? highlightMatchHtml(val, state.csvSearch) : escapeHtml(val);
          }
          return `<td class="${isCur ? 'csv-find-current' : ''}" title="${escapeHtml(val)}">${cellHtml}</td>`;
        }).join('')}</tr>`);
      }
      if (bottomPad > 0) parts.push(`<tr class="csv-vspacer"><td colspan="${colSpan}"><div style="height:${bottomPad}px;"></div></td></tr>`);
      tbody.innerHTML = parts.join('');
    }

    state.csvFindApi = {
      findMatches(q, caseSensitive) {
        const matches = [];
        const needle = caseSensitive ? q : q.toLowerCase();
        for (let r = 0; r < rows.length; r++) {
          const row = rows[r];
          for (let c = 0; c < currentCsvData.headers.length; c++) {
            const cell = String(row[c] ?? '');
            const hay = caseSensitive ? cell : cell.toLowerCase();
            if (hay.includes(needle)) matches.push({ rowIdx: r, colIdx: c });
          }
        }
        return matches;
      },
      jumpToMatch(match) {
        if (!match) return;
        const viewH = wrap.clientHeight > 80 ? wrap.clientHeight : 500;
        wrap.scrollTop = Math.max(0, match.rowIdx * ROW_H - viewH / 2 + ROW_H / 2);
        lastStart = -1;
        renderVisibleRows();
        requestAnimationFrame(() => {
          const curTd = tbody.querySelector('td.csv-find-current');
          if (curTd) curTd.scrollIntoView({ block: 'nearest', inline: 'center' });
        });
      },
      redraw() {
        lastStart = -1;
        renderVisibleRows();
      }
    };

    function refreshBodyOnly() {
      computeFilteredAndSortedRows();
      countBadge.textContent = `${rows.length.toLocaleString()} 行 × ${currentCsvData.headers.length} 列`;
      wrap.scrollTop = 0;
      lastStart = -1;
      lastEnd = -1;
      renderVisibleRows();
      if (state.findEnabled && state.findQuery) runDocumentFind(false);
    }

    let rafPending = false;
    wrap.addEventListener('scroll', () => {
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(() => {
        rafPending = false;
        renderVisibleRows();
      });
    });

    renderVisibleRows();
    requestAnimationFrame(() => {
      lastStart = -1;
      renderVisibleRows();
    });
    if (window.ResizeObserver) {
      new ResizeObserver(() => {
        lastStart = -1;
        renderVisibleRows();
      }).observe(wrap);
    }

    tbody.addEventListener('dblclick', (e) => {
      const td = e.target.closest('td');
      if (!td || td.closest('tr.csv-vspacer')) return;
      const tr = td.parentElement;
      const rnCell = tr.querySelector('td.csv-rn');
      const rowNum = rnCell ? Number(rnCell.textContent) : 0;
      if (rowNum < 1) return;
      if (td.classList.contains('csv-rn')) {
        const rowArr = rows[rowNum - 1] || [];
        openRowModal(`📋 行 ${rowNum} の詳細（全${currentCsvData.headers.length}列）`, currentCsvData.headers, rowArr);
        return;
      }
      const colIdx = td.cellIndex - 1;
      if (colIdx < 0) return;
      const rawVal = rows[rowNum - 1]?.[colIdx] ?? '';
      const colName = currentCsvData.headers[colIdx] ?? `列${colIdx + 1}`;
      openCellModal(`📋 行 ${rowNum} / ${colName}`, String(rawVal));
    });

    const csvColBtn = document.getElementById('csvColBtn');
    const csvColMenu = document.getElementById('csvColMenu');
    const csvColAllChk = document.getElementById('csvColAllChk');
    const csvColList = document.getElementById('csvColList');

    function updateCsvColBtnLabel() {
      if (!csvColBtn) return;
      if (state.csvSearchCols === null) {
        csvColBtn.textContent = '対象列: 全列 ▾';
      } else if (state.csvSearchCols.size === 0) {
        csvColBtn.textContent = '対象列: 未選択 ▾';
      } else if (state.csvSearchCols.size === 1) {
        const onlyIdx = Array.from(state.csvSearchCols)[0];
        const colName = String(currentCsvData.headers[onlyIdx] ?? `列${onlyIdx + 1}`);
        const shortName = colName.length > 10 ? colName.slice(0, 10) + '…' : colName;
        csvColBtn.textContent = `対象列: ${shortName} ▾`;
      } else {
        csvColBtn.textContent = `対象列: ${state.csvSearchCols.size}列 ▾`;
      }
    }
    updateCsvColBtnLabel();

    if (csvColBtn && csvColMenu) {
      csvColBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        csvColMenu.classList.toggle('visible');
      });
      csvColMenu.addEventListener('click', (e) => e.stopPropagation());
    }
    if (csvColAllChk && csvColList) {
      csvColAllChk.addEventListener('change', () => {
        const boxes = Array.from(csvColList.querySelectorAll('input[data-col-idx]'));
        if (csvColAllChk.checked) {
          state.csvSearchCols = null;
          boxes.forEach(b => { b.checked = true; });
        } else {
          state.csvSearchCols = new Set();
          boxes.forEach(b => { b.checked = false; });
        }
        updateCsvColBtnLabel();
        refreshBodyOnly();
      });
      csvColList.addEventListener('change', () => {
        const boxes = Array.from(csvColList.querySelectorAll('input[data-col-idx]'));
        const checked = boxes.filter(b => b.checked).map(b => Number(b.dataset.colIdx));
        if (checked.length === boxes.length) {
          state.csvSearchCols = null;
          csvColAllChk.checked = true;
        } else {
          state.csvSearchCols = new Set(checked);
          csvColAllChk.checked = false;
        }
        updateCsvColBtnLabel();
        refreshBodyOnly();
      });
    }

    const searchBox = document.getElementById('csvSearchBox');
    let isComposing = false;
    searchBox.addEventListener('compositionstart', () => { isComposing = true; });
    searchBox.addEventListener('compositionend', (e) => {
      isComposing = false;
      state.csvSearch = e.target.value;
      refreshBodyOnly();
    });
    searchBox.addEventListener('input', (e) => {
      if (isComposing || e.isComposing) return;
      state.csvSearch = e.target.value;
      refreshBodyOnly();
    });

    if (dpContext) {
      el.contentArea.querySelectorAll('.sheet-tab[data-sheet-idx]').forEach(btn => {
        btn.onclick = () => dpContext.onSelectSheet(Number(btn.dataset.sheetIdx));
      });
    }
    const clearSortBtn = document.getElementById('csvClearSort');
    if (clearSortBtn) {
      clearSortBtn.onclick = () => {
        state.csvSortCol = null;
        state.csvSortAsc = true;
        drawCsvTable(dpContext);
      };
    }
    let justResizedCol = false;
    const tableEl = document.getElementById('csvTable');
    function applyTableTotalWidth() {
      if (!tableEl || !state.csvColWidths) return;
      let total = state.csvColWidths.rn || 48;
      for (let i = 0; i < currentCsvData.headers.length; i++) { total += state.csvColWidths[i] || 120; }
      tableEl.style.width = `${total}px`;
    }
    el.contentArea.querySelectorAll('.csv-col-resizer').forEach(resizer => {
      const colIdx = Number(resizer.dataset.resizeCol);
      let dragging = false;
      let startX = 0;
      let startW = 0;
      resizer.addEventListener('click', (e) => e.stopPropagation());
      resizer.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        state.csvColWidths = null;
        drawCsvTable(dpContext);
      });
      resizer.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!tableEl) return;
        if (!state.csvColWidths) {
          const ths = Array.from(tableEl.querySelectorAll('thead th[data-col]'));
          const rnTh = tableEl.querySelector('thead th.csv-rn-th');
          state.csvColWidths = { rn: rnTh ? Math.max(48, Math.ceil(rnTh.getBoundingClientRect().width)) : 48 };
          ths.forEach((t, idx) => {
            state.csvColWidths[idx] = Math.max(48, Math.ceil(t.getBoundingClientRect().width) + 1);
          });
          tableEl.classList.add('has-col-widths');
          const rnCol = tableEl.querySelector('colgroup col:first-child');
          if (rnCol) rnCol.style.width = `${state.csvColWidths.rn}px`;
          ths.forEach((_, idx) => {
            const cEl = tableEl.querySelector(`colgroup col[data-col-w="${idx}"]`);
            if (cEl) cEl.style.width = `${state.csvColWidths[idx]}px`;
          });
          applyTableTotalWidth();
        }
        dragging = true;
        startX = e.clientX;
        startW = state.csvColWidths[colIdx] || 120;
        resizer.classList.add('dragging');
        document.body.style.cursor = 'col-resize';
        resizer.setPointerCapture(e.pointerId);
      });
      resizer.addEventListener('pointermove', (e) => {
        if (!dragging || !tableEl) return;
        const nextW = Math.max(44, Math.min(1600, Math.round(startW + (e.clientX - startX))));
        state.csvColWidths[colIdx] = nextW;
        const cEl = tableEl.querySelector(`colgroup col[data-col-w="${colIdx}"]`);
        if (cEl) cEl.style.width = `${nextW}px`;
        applyTableTotalWidth();
      });
      const endColResize = (e) => {
        if (!dragging) return;
        dragging = false;
        justResizedCol = true;
        setTimeout(() => { justResizedCol = false; }, 100);
        resizer.classList.remove('dragging');
        document.body.style.cursor = '';
        try { resizer.releasePointerCapture(e.pointerId); } catch (_) {}
      };
      resizer.addEventListener('pointerup', endColResize);
      resizer.addEventListener('pointercancel', endColResize);
    });

    el.contentArea.querySelectorAll('th[data-col]').forEach(th => {
      th.onclick = () => {
        if (justResizedCol) return;
        const col = Number(th.dataset.col);
        if (state.csvSortCol !== col) {
          state.csvSortCol = col;
          state.csvSortAsc = true;
        } else if (state.csvSortAsc) {
          state.csvSortAsc = false;
        } else {
          state.csvSortCol = null;
          state.csvSortAsc = true;
        }
        drawCsvTable(dpContext);
      };
    });
  }

  // --- Frictionless Data Package Workbook Viewer ---
  function resolveRelativeFilePath(relPath, baseFilePath) {
    const clean = relPath.replace(/\\/g, '/').replace(/^\.\//, '');
    const baseParts = baseFilePath.split('/').slice(0, -1);
    for (const seg of clean.split('/')) {
      if (!seg || seg === '.') continue;
      if (seg === '..') baseParts.pop();
      else baseParts.push(seg);
    }
    return baseParts.join('/');
  }

  async function renderDataPackageView(rawText, pkgPath) {
    let pkg;
    try {
      pkg = JSON.parse(rawText);
    } catch (err) {
      renderJsonView(rawText, false);
      return;
    }
    const resources = Array.isArray(pkg.resources)
      ? pkg.resources.filter(r => typeof r.path === 'string' && /\.(csv|tsv)$/i.test(r.path))
      : [];
    if (!resources.length) {
      renderJsonView(rawText, false);
      return;
    }

    el.currentTypeBadge.textContent = `DATA PKG (${resources.length}シート)`;
    let activeIndex = 0;
    let showJsonSource = false;

    async function draw() {
      resetSubbarAll();
      const srcBtn = document.createElement('button');
      srcBtn.textContent = showJsonSource ? '📊 シート表示' : '🧩 JSONソース';
      srcBtn.onclick = () => { closeSubbarMoreMenu(); showJsonSource = !showJsonSource; draw(); };

      if (showJsonSource) {
        state.jsonRaw = false;
        renderJsonView(rawText, false);
        addSubbarMenuBtn(srcBtn, true);
        return;
      }

      const encBtn = document.createElement('button');
      encBtn.textContent = `文字コード: ${state.csvEncoding.toUpperCase()}`;
      encBtn.onclick = (e) => {
        e.stopPropagation();
        state.csvEncoding = state.csvEncoding === 'utf-8' ? 'shift_jis' : 'utf-8';
        draw();
      };
      addSubbarMenuBtn(srcBtn);
      addSubbarMenuBtn(encBtn);

      const res = resources[activeIndex];
      const targetPath = resolveRelativeFilePath(res.path, pkgPath);
      const fileInfo = state.files.get(targetPath);
      if (!fileInfo) {
        el.contentArea.innerHTML = `
          <div class="csv-container">
            <div class="dp-header">
              <div class="dp-title">📚 ${escapeHtml(pkg.title || pkg.name || 'Data Package')}</div>
              <div class="dp-desc" style="color:#dc2626;">参照先のファイルが見つかりません: ${escapeHtml(targetPath)}（フォルダを開いてください）</div>
            </div>
          </div>`;
        return;
      }

      const isTsv = fileInfo.ext === 'tsv' || res.format === 'tsv';
      const buf = await fileInfo.file.arrayBuffer();
      const text = new TextDecoder(state.csvEncoding).decode(buf);
      const parsed = Papa.parse(text, { delimiter: isTsv ? '\t' : '', skipEmptyLines: true });
      currentCsvData.allRows = parsed.data || [];
      applyCsvHeaderMode();

      drawCsvTable({
        title: pkg.title || pkg.name || 'Data Package',
        description: pkg.description || '',
        resources,
        activeIndex,
        onSelectSheet: (idx) => {
          activeIndex = idx;
          state.csvPage = 0;
          state.csvSortCol = null;
          state.csvSearch = '';
          state.csvSearchCols = null;
          state.csvColWidths = null;
          draw();
        }
      });
    }

    await draw();
  }

  // --- JSON Tree Viewer ---
  function renderJsonView(text, isJsonl) {
    resetSubbarAll();
    const cmpBtn = document.createElement('button');
    setCompareMenuBtnState(cmpBtn, state.splitCompare && !state.jsonRaw);
    cmpBtn.onclick = () => { closeSubbarMoreMenu(); setSplitCompare(!state.splitCompare); renderJsonView(text, isJsonl); };
    addSubbarMenuBtn(cmpBtn);

    const rawBtn = document.createElement('button');
    setMenuCheckBtnState(rawBtn, '📝 Raw表示', state.jsonRaw);
    rawBtn.onclick = () => { closeSubbarMoreMenu(); setShowRaw(!state.jsonRaw); renderJsonView(text, isJsonl); };
    addSubbarMenuBtn(rawBtn);

    if (state.jsonRaw) {
      if (!el.currentTypeBadge.textContent.startsWith('DATA PKG')) {
        el.currentTypeBadge.textContent = isJsonl ? 'JSONL (RAW)' : 'JSON (RAW)';
      }
      renderCodeView(text, 'json', false);
      return;
    }
    if (!el.currentTypeBadge.textContent.startsWith('DATA PKG')) {
      el.currentTypeBadge.textContent = isJsonl ? 'JSONL' : 'JSON';
    }

    try {
      const data = isJsonl
        ? text.split(/\r?\n/).filter(l => l.trim()).map(l => JSON.parse(l))
        : JSON.parse(text);
      const wrap = document.createElement('div');
      wrap.className = 'json-container';
      wrap.appendChild(buildJsonNode(null, data, 0));
      el.contentArea.innerHTML = '';
      el.contentArea.appendChild(wrap);
      if (state.splitCompare) wrapCompareWithRaw(text, 'json');
    } catch (err) {
      el.contentArea.innerHTML = `<div class="json-container"><p style="color:#dc2626;">JSONパースエラー: ${escapeHtml(err.message)}</p><pre>${escapeHtml(text)}</pre></div>`;
    }
  }

  function buildJsonNode(key, val, depth) {
    const row = document.createElement('div');
    if (depth > 0) row.className = 'json-node';
    const keyHtml = key !== null ? `<span class="json-key">"${escapeHtml(key)}"</span>: ` : '';

    if (val === null) {
      row.innerHTML = `${keyHtml}<span class="json-null">null</span>`;
    } else if (typeof val === 'boolean') {
      row.innerHTML = `${keyHtml}<span class="json-bool">${val}</span>`;
    } else if (typeof val === 'number') {
      row.innerHTML = `${keyHtml}<span class="json-num">${val}</span>`;
    } else if (typeof val === 'string') {
      row.innerHTML = `${keyHtml}<span class="json-str">"${escapeHtml(val)}"</span>`;
    } else if (Array.isArray(val) || typeof val === 'object') {
      const isArr = Array.isArray(val);
      const entries = isArr ? val.map((v, i) => [null, v]) : Object.entries(val);
      const openCh = isArr ? '[' : '{';
      const closeCh = isArr ? ']' : '}';
      if (!entries.length) {
        row.innerHTML = `${keyHtml}${openCh}${closeCh}`;
        return row;
      }
      let collapsed = depth >= 2;
      const toggle = document.createElement('span');
      toggle.className = 'json-toggle';
      toggle.textContent = collapsed ? '▶' : '▼';

      const header = document.createElement('span');
      header.innerHTML = `${keyHtml}${openCh}<span class="json-summary" style="color:var(--text-muted);font-size:12px;">${collapsed ? ` ... (${entries.length}件) ${closeCh}` : ''}</span>`;

      const children = document.createElement('div');
      children.style.display = collapsed ? 'none' : 'block';
      for (const [k, v] of entries) {
        children.appendChild(buildJsonNode(k, v, depth + 1));
      }
      const footer = document.createElement('div');
      footer.textContent = closeCh;
      footer.style.display = collapsed ? 'none' : 'block';

      toggle.onclick = () => {
        collapsed = !collapsed;
        toggle.textContent = collapsed ? '▶' : '▼';
        header.querySelector('.json-summary').textContent = collapsed ? ` ... (${entries.length}件) ${closeCh}` : '';
        children.style.display = collapsed ? 'none' : 'block';
        footer.style.display = collapsed ? 'none' : 'block';
      };

      row.append(toggle, header, children, footer);
    }
    return row;
  }

  // --- Code & Raw Text Viewer ---
  const extToLang = {
    md: 'markdown', markdown: 'markdown', mmd: 'mermaid', mermaid: 'mermaid', csv: 'csv', tsv: 'tsv', json: 'json', jsonl: 'json', txt: 'plaintext', log: 'plaintext', env: 'ini', conf: 'ini', ini: 'ini',
    html: 'xml', htm: 'xml', xml: 'xml', svg: 'xml',
    css: 'css', scss: 'scss', less: 'less',
    js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'javascript',
    ts: 'typescript', tsx: 'typescript',
    py: 'python', rb: 'ruby', go: 'go', rs: 'rust',
    java: 'java', kt: 'kotlin', c: 'c', cpp: 'cpp', h: 'c', hpp: 'cpp', cs: 'csharp', php: 'php',
    sh: 'bash', bash: 'bash', zsh: 'bash', ps1: 'powershell', bat: 'dos', cmd: 'dos',
    sql: 'sql', yaml: 'yaml', yml: 'yaml', toml: 'ini', diff: 'diff', patch: 'diff',
    dockerfile: 'dockerfile', makefile: 'makefile'
  };

  function getMarpSlideStartLines(rawText) {
    const lines = rawText.split(/\r?\n/);
    let i = 0;
    if (lines[0]?.trim() === '---') {
      for (let j = 1; j < lines.length; j++) {
        if (lines[j].trim() === '---') { i = j + 1; break; }
      }
    }
    const starts = [];
    let curStart = i;
    let hasContent = false;
    let inCode = false;
    for (; i < lines.length; i++) {
      const t = lines[i].trim();
      if (/^```/.test(t)) inCode = !inCode;
      if (!inCode && /^---\s*$/.test(t)) {
        if (hasContent) starts.push(curStart);
        curStart = i + 1;
        hasContent = false;
      } else if (t.length > 0) {
        hasContent = true;
      }
    }
    if (hasContent) starts.push(curStart);
    return starts;
  }

  function wrapCompareWithRaw(rawText, ext, options = {}) {
    if (!state.splitCompare) return;
    const split = document.createElement('div');
    split.className = 'compare-split';

    const leftPane = document.createElement('div');
    leftPane.className = 'compare-pane compare-pane-left';
    while (el.contentArea.firstChild) {
      leftPane.appendChild(el.contentArea.firstChild);
    }

    const resizer = document.createElement('div');
    resizer.className = 'compare-resizer';
    resizer.title = 'ドラッグして左右の幅を調整';

    const rightPane = document.createElement('div');
    rightPane.className = 'compare-pane compare-pane-right';

    try {
      const savedRatio = Number(localStorage.getItem('mv_compare_ratio'));
      if (savedRatio >= 20 && savedRatio <= 80) {
        leftPane.style.flex = `0 0 ${savedRatio}%`;
        rightPane.style.flex = '1 1 0';
      }
    } catch (_) {}

    split.append(leftPane, resizer, rightPane);
    el.contentArea.appendChild(split);

    renderCodeView(rawText, ext, false, rightPane);

    let dragging = false;
    resizer.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      dragging = true;
      resizer.classList.add('dragging');
      document.body.style.cursor = 'col-resize';
      resizer.setPointerCapture(e.pointerId);
    });
    if (window.ResizeObserver) {
      new ResizeObserver(() => updatePresentationSlideScale()).observe(leftPane);
    }
    resizer.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const rect = split.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = Math.max(20, Math.min(80, ((e.clientX - rect.left) / rect.width) * 100));
      leftPane.style.flex = `0 0 ${pct.toFixed(2)}%`;
      rightPane.style.flex = '1 1 0';
      updatePresentationSlideScale();
    });
    const endResize = (e) => {
      if (!dragging) return;
      dragging = false;
      resizer.classList.remove('dragging');
      document.body.style.cursor = '';
      try { resizer.releasePointerCapture(e.pointerId); } catch (_) {}
      const rect = split.getBoundingClientRect();
      if (rect.width > 0) {
        const pct = Math.max(20, Math.min(80, (leftPane.getBoundingClientRect().width / rect.width) * 100));
        try { localStorage.setItem('mv_compare_ratio', pct.toFixed(1)); } catch (_) {}
      }
    };
    resizer.addEventListener('pointerup', endResize);
    resizer.addEventListener('pointercancel', endResize);

    if (options.marpSlideIndex !== undefined && options.marpSlideIndex >= 0) {
      const starts = getMarpSlideStartLines(rawText);
      const targetLine = starts[options.marpSlideIndex];
      if (typeof targetLine === 'number') {
        requestAnimationFrame(() => {
          const rows = rightPane.querySelectorAll('.code-table tr');
          const row = rows[targetLine];
          if (row) {
            rightPane.scrollTop = Math.max(0, row.offsetTop - 16);
          }
        });
      }
    } else {
      const leftScrollEl = options.csvScroll ? leftPane.querySelector('#csvTableWrap') : leftPane;
      if (leftScrollEl) {
        let syncLock = null;
        const syncScroll = (from, to, tag) => {
          if (syncLock && syncLock !== tag) return;
          const fromMax = from.scrollHeight - from.clientHeight;
          const toMax = to.scrollHeight - to.clientHeight;
          if (fromMax <= 0 || toMax <= 0) return;
          syncLock = tag;
          to.scrollTop = (from.scrollTop / fromMax) * toMax;
          requestAnimationFrame(() => { if (syncLock === tag) syncLock = null; });
        };
        leftScrollEl.addEventListener('scroll', () => syncScroll(leftScrollEl, rightPane, 'L'), { passive: true });
        rightPane.addEventListener('scroll', () => syncScroll(rightPane, leftScrollEl, 'R'), { passive: true });
      }
    }
  }

  function renderCodeView(text, ext, resetControls = true, targetEl = el.contentArea) {
    let wrapLines = !!state.codeWrapLines;
    let htmlPreview = false;
    const isHtml = (ext === 'html' || ext === 'htm');
    const lang = extToLang[ext] || 'plaintext';

    const draw = () => {
      if (resetControls) resetSubbarAll();

      const copyBtn = document.createElement('button');
      copyBtn.textContent = '📋 コピー';
      copyBtn.onclick = async (e) => {
        e.stopPropagation();
        try {
          await navigator.clipboard.writeText(text);
          copyBtn.textContent = '✅ コピー済み';
          setTimeout(() => { copyBtn.textContent = '📋 コピー'; }, 1500);
        } catch (_) {}
      };

      const wrapBtn = document.createElement('button');
      setMenuCheckBtnState(wrapBtn, '↩️ 折り返し', wrapLines);
      wrapBtn.onclick = (e) => { e.stopPropagation(); setCodeWrap(!wrapLines); wrapLines = state.codeWrapLines; draw(); };

      if (!resetControls && el.subbarMoreMenu) {
        el.subbarMoreMenu.querySelectorAll('.code-sub-btn').forEach(b => b.remove());
      }
      copyBtn.classList.add('code-sub-btn');
      wrapBtn.classList.add('code-sub-btn');
      addSubbarMenuBtn(copyBtn);
      addSubbarMenuBtn(wrapBtn);

      if (isHtml && resetControls) {
        const prevBtn = document.createElement('button');
        prevBtn.textContent = htmlPreview ? '📝 ソース表示' : '🌐 HTMLプレビュー';
        prevBtn.className = htmlPreview ? 'active' : '';
        prevBtn.onclick = () => { closeSubbarMoreMenu(); htmlPreview = !htmlPreview; draw(); };
        addSubbarMenuBtn(prevBtn);
      }

      if (htmlPreview) {
        const iframe = document.createElement('iframe');
        iframe.className = 'html-preview-frame';
        iframe.sandbox = 'allow-scripts';
        iframe.srcdoc = text;
        el.contentArea.innerHTML = '';
        el.contentArea.appendChild(iframe);
        return;
      }

      function splitHighlightedLines(html) {
        const rawLines = html.split(/\r?\n/);
        const openTags = [];
        return rawLines.map(line => {
          const prefix = openTags.join('');
          const tagRe = /<(\/?)span([^>]*)>/g;
          let m;
          while ((m = tagRe.exec(line)) !== null) {
            if (m[1] === '/') {
              if (openTags.length) openTags.pop();
            } else {
              openTags.push(`<span${m[2]}>`);
            }
          }
          const suffix = '</span>'.repeat(openTags.length);
          return prefix + line + suffix;
        });
      }

      function highlightMermaidText(mmd) {
        const tokenRe = /(%%.*$)|("(?:\\.|[^"])*"|'(?:\\.|[^'])*')|(<-->|<->|-->>|->>|-->|-\.->|==>|---|\.\.\.|===|--x|--o)|\b(flowchart|graph|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|journey|gantt|pie|gitGraph|mindmap|timeline|quadrantChart|requirementDiagram|C4Context|subgraph|end|direction|participant|actor|Note|over|loop|alt|else|opt|par|and|critical|break|rect|activate|deactivate|autonumber|classDef|class|style|linkStyle|click|section|title|state|as|LR|RL|TB|TD|BT)\b|(\b\d+(?:\.\d+)?\b)/g;
        return mmd.split(/\r?\n/).map(line => {
          if (/^\s*%%/.test(line)) return `<span class="hljs-comment">${escapeHtml(line)}</span>`;
          let out = '';
          let last = 0;
          tokenRe.lastIndex = 0;
          let m;
          while ((m = tokenRe.exec(line)) !== null) {
            if (m.index > last) out += escapeHtml(line.slice(last, m.index));
            const val = escapeHtml(m[0]);
            if (m[1]) out += `<span class="hljs-comment">${val}</span>`;
            else if (m[2]) out += `<span class="hljs-string">${val}</span>`;
            else if (m[3]) out += `<span class="hljs-operator">${val}</span>`;
            else if (m[4]) out += `<span class="hljs-keyword">${val}</span>`;
            else if (m[5]) out += `<span class="hljs-number">${val}</span>`;
            else out += val;
            last = m.index + m[0].length;
          }
          if (last < line.length) out += escapeHtml(line.slice(last));
          return out;
        });
      }

      function highlightMarkdownText(md) {
        const rawLines = md.split(/\r?\n/);
        const out = [];
        let i = 0;
        // YAML frontmatter
        if (rawLines[0]?.trim() === '---') {
          let endIdx = -1;
          for (let j = 1; j < rawLines.length; j++) {
            if (rawLines[j].trim() === '---') { endIdx = j; break; }
          }
          if (endIdx !== -1) {
            out.push(`<span class="hljs-meta">---</span>`);
            const yamlBody = rawLines.slice(1, endIdx).join('\n');
            const yamlHtml = (window.hljs && hljs.getLanguage('yaml'))
              ? hljs.highlight(yamlBody, { language: 'yaml' }).value
              : escapeHtml(yamlBody);
            out.push(...splitHighlightedLines(yamlHtml));
            out.push(`<span class="hljs-meta">---</span>`);
            i = endIdx + 1;
          }
        }
        let inFence = false;
        let fenceLang = '';
        let fenceBuf = [];
        for (; i < rawLines.length; i++) {
          const line = rawLines[i];
          const fenceMatch = line.match(/^```([a-zA-Z0-9_-]*)/);
          if (fenceMatch) {
            if (!inFence) {
              inFence = true;
              fenceLang = fenceMatch[1].toLowerCase();
              fenceBuf = [];
              out.push(`<span class="hljs-code">${escapeHtml(line)}</span>`);
            } else {
              if (fenceBuf.length) {
                const codeStr = fenceBuf.join('\n');
                if (fenceLang === 'mermaid') {
                  out.push(...highlightMermaidText(codeStr));
                } else if (window.hljs && fenceLang && hljs.getLanguage(fenceLang)) {
                  out.push(...splitHighlightedLines(hljs.highlight(codeStr, { language: fenceLang }).value));
                } else {
                  out.push(...fenceBuf.map(l => `<span class="hljs-code">${escapeHtml(l)}</span>`));
                }
              }
              out.push(`<span class="hljs-code">${escapeHtml(line)}</span>`);
              inFence = false;
              fenceLang = '';
            }
            continue;
          }
          if (inFence) {
            fenceBuf.push(line);
            continue;
          }
          if (/^---\s*$/.test(line.trim())) {
            out.push(`<span class="hljs-meta">${escapeHtml(line)}</span>`);
          } else if (/^<!--.*-->$/.test(line.trim())) {
            out.push(`<span class="hljs-comment">${escapeHtml(line)}</span>`);
          } else if (/^#{1,6}\s/.test(line)) {
            out.push(`<span class="hljs-section">${escapeHtml(line)}</span>`);
          } else if (/^>\s?/.test(line)) {
            out.push(`<span class="hljs-quote">${escapeHtml(line)}</span>`);
          } else {
            let h = escapeHtml(line);
            h = h.replace(/^(\s*(?:[-*+]|\d+\.)\s+)/, '<span class="hljs-bullet">$1</span>');
            h = h.replace(/(`[^`]+`)/g, '<span class="hljs-code">$1</span>');
            h = h.replace(/(\*\*[^*]+\*\*)/g, '<span class="hljs-strong">$1</span>');
            h = h.replace(/(\$\$[^$]+\$\$|\$[^$\n]+\$)/g, '<span class="hljs-formula">$1</span>');
            h = h.replace(/(!?\[[^\]]*\]\([^)]+\))/g, '<span class="hljs-link">$1</span>');
            out.push(h);
          }
        }
        return out;
      }

      function highlightCsvText(csv, isTsv) {
        const delim = isTsv ? '\t' : ',';
        const rawLines = csv.split(/\r?\n/);
        let inQuotes = false;
        return rawLines.map((line, lineIdx) => {
          const parts = [];
          let i = 0;
          const n = line.length;
          while (i < n) {
            if (inQuotes) {
              const start = i;
              while (i < n) {
                if (line[i] === '"') {
                  if (i + 1 < n && line[i + 1] === '"') {
                    i += 2;
                  } else {
                    i++;
                    inQuotes = false;
                    break;
                  }
                } else {
                  i++;
                }
              }
              parts.push(`<span class="hljs-string">${escapeHtml(line.slice(start, i))}</span>`);
            } else if (line[i] === delim) {
              parts.push(`<span class="csv-delim">${escapeHtml(delim)}</span>`);
              i++;
            } else if (line[i] === '"') {
              inQuotes = true;
              const start = i;
              i++;
              while (i < n) {
                if (line[i] === '"') {
                  if (i + 1 < n && line[i + 1] === '"') {
                    i += 2;
                  } else {
                    i++;
                    inQuotes = false;
                    break;
                  }
                } else {
                  i++;
                }
              }
              parts.push(`<span class="hljs-string">${escapeHtml(line.slice(start, i))}</span>`);
            } else {
              const start = i;
              while (i < n && line[i] !== delim && line[i] !== '"') i++;
              const val = line.slice(start, i);
              if (lineIdx === 0 && state.csvHasHeader) {
                parts.push(`<span class="csv-header">${escapeHtml(val)}</span>`);
              } else if (/^-?\d+(?:\.\d+)?$/.test(val.trim())) {
                parts.push(`<span class="hljs-number">${escapeHtml(val)}</span>`);
              } else {
                parts.push(escapeHtml(val));
              }
            }
          }
          return parts.join('');
        });
      }

      let lines;
      if (lang === 'markdown') {
        lines = highlightMarkdownText(text);
      } else if (lang === 'mermaid') {
        lines = highlightMermaidText(text);
      } else if (lang === 'csv' || lang === 'tsv') {
        lines = highlightCsvText(text, lang === 'tsv');
      } else if (window.hljs && lang !== 'plaintext' && hljs.getLanguage(lang)) {
        lines = splitHighlightedLines(hljs.highlight(text, { language: lang }).value);
      } else {
        lines = escapeHtml(text).split(/\r?\n/);
      }
      const rowsHtml = lines.map((lineHtml, idx) =>
        `<tr><td class="ln">${idx + 1}</td><td class="lc">${lineHtml || ' '}</td></tr>`
      ).join('');

      targetEl.innerHTML = `
        <div class="code-viewer ${wrapLines ? 'wrap' : ''}">
          <div class="code-viewer-wrap">
            <table class="code-table"><tbody>${rowsHtml}</tbody></table>
          </div>
        </div>
      `;
    };
    draw();
  }

  renderFavMenu();
  renderRecentMenu();
  updateFavButtonState();

  // --- Browser Back / Forward History Navigation ---
  window.addEventListener('popstate', async (e) => {
    const st = (e.state && e.state.path) ? e.state : null;
    const parsed = st ? { file: st.path, anchor: st.anchor || '' } : parseViewerHash(window.location.hash);
    if (!parsed.file || !state.files.has(parsed.file)) return;
    if (parsed.file !== state.activePath) {
      const parts = parsed.file.split('/');
      for (let i = 0; i < parts.length - 1; i++) {
        state.collapsedDirs.delete(parts.slice(0, i + 1).join('/'));
      }
      await openFile(parsed.file, {
        skipHistory: true,
        anchor: parsed.anchor,
        restoreScrollTop: (st && typeof st.scrollTop === 'number') ? st.scrollTop : undefined,
        restoreCsvScrollTop: (st && typeof st.csvScrollTop === 'number') ? st.csvScrollTop : undefined,
        restoreSlideIndex: (st && typeof st.slideIndex === 'number') ? st.slideIndex : undefined,
        restoreSlideGrid: (st && typeof st.slideGrid === 'boolean') ? st.slideGrid : undefined
      });
    } else if (st && typeof st.scrollTop === 'number') {
      if (state.activeMarpSlides && !state.slideGrid) {
        const nextIdx = typeof st.slideIndex === 'number' ? st.slideIndex : (parsed.anchor ? findMarpSlideIndexForAnchor(state.activeMarpSlides.slidesRaw, parsed.anchor) : 0);
        if (nextIdx >= 0 && nextIdx !== state.slideIndex) {
          state.slideIndex = nextIdx;
          await renderMarkdownFile(state.activeMarpSlides.rawText, state.activeMarpSlides.filePath);
        }
      }
      el.contentArea.scrollTop = st.scrollTop;
      if (state.outlineScrollHandler) state.outlineScrollHandler();
      updateScrollTopBtn();
    } else if (parsed.anchor) {
      if (state.activeMarpSlides && !state.slideGrid) {
        const idx = findMarpSlideIndexForAnchor(state.activeMarpSlides.slidesRaw, parsed.anchor);
        if (idx >= 0 && idx !== state.slideIndex) {
          state.slideIndex = idx;
          await renderMarkdownFile(state.activeMarpSlides.rawText, state.activeMarpSlides.filePath);
        }
      }
      scrollToHeadingAnchor(parsed.anchor);
    } else {
      if (state.activeMarpSlides && !state.slideGrid && state.slideIndex !== 0) {
        state.slideIndex = 0;
        await renderMarkdownFile(state.activeMarpSlides.rawText, state.activeMarpSlides.filePath);
      }
      el.contentArea.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  // --- Restore last folder on load ---
  (async () => {
    try {
      const savedHandle = await loadDirHandle();
      if (!savedHandle) return;
      let lastFile = null;
      try { lastFile = localStorage.getItem('mv_last_file'); } catch (_) {}
      const hashTarget = parseViewerHash(window.location.hash);
      const preferFile = (hashTarget.file && hashTarget.file) || lastFile;
      const perm = await savedHandle.queryPermission({ mode: 'read' });
      if (perm === 'granted') {
        await loadFromDirHandle(savedHandle, preferFile);
        return;
      }
      if (el.restoreBanner) {
        el.restoreBanner.style.display = 'block';
        el.restoreBanner.innerHTML = `
          <div style="margin-bottom:8px;font-weight:600;">前回のフォルダ「${escapeHtml(savedHandle.name)}」が記憶されています</div>
          <button class="primary" id="restoreFolderBtn">🔄 前回のフォルダを再開</button>
        `;
        document.getElementById('restoreFolderBtn').onclick = async () => {
          const res = await savedHandle.requestPermission({ mode: 'read' });
          if (res === 'granted') {
            const curHash = parseViewerHash(window.location.hash);
            await loadFromDirHandle(savedHandle, curHash.file || lastFile);
          }
        };
      }
    } catch (err) {
      console.warn('Restore check failed:', err);
    } finally {
      document.documentElement.classList.remove('mv-restoring', 'mv-restoring-file-view');
    }
  })();

  async function focusRightPaneForFile(path) {
    if (path && path !== state.activePath) {
      await openFile(path);
    }
    if (el.contentArea) el.contentArea.focus({ preventScroll: true });
  }

  // --- Tree Keyboard Navigation ---
  el.fileList.addEventListener('keydown', (e) => {
    const items = state.visibleTreeItems;
    if (!items.length) return;
    if (!['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Enter', ' '].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();

    let idx = items.findIndex(it => it.path === state.selectedTreePath);
    if (idx === -1) idx = 0;
    const curr = items[idx];

    if (e.key === 'ArrowDown') {
      const next = items[Math.min(items.length - 1, idx + 1)];
      state.selectedTreePath = next.path;
      if (next.type === 'file') openFile(next.path);
      else renderFileList();
    } else if (e.key === 'ArrowUp') {
      const prev = items[Math.max(0, idx - 1)];
      state.selectedTreePath = prev.path;
      if (prev.type === 'file') openFile(prev.path);
      else renderFileList();
    } else if (e.key === 'ArrowRight') {
      if (curr.type === 'dir') {
        if (curr.collapsed) {
          state.collapsedDirs.delete(curr.path);
          renderFileList();
        } else if (idx + 1 < items.length && items[idx + 1].parentPath === curr.path) {
          const child = items[idx + 1];
          state.selectedTreePath = child.path;
          if (child.type === 'file') openFile(child.path);
          else renderFileList();
        }
      } else {
        focusRightPaneForFile(curr.path);
      }
    } else if (e.key === 'ArrowLeft') {
      if (curr.type === 'dir' && !curr.collapsed) {
        state.collapsedDirs.add(curr.path);
        renderFileList();
      } else if (curr.parentPath) {
        state.selectedTreePath = curr.parentPath;
        renderFileList();
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (curr.type === 'dir') {
        if (curr.collapsed) state.collapsedDirs.delete(curr.path);
        else state.collapsedDirs.add(curr.path);
        renderFileList();
      } else if (e.key === ' ') {
        focusRightPaneForFile(curr.path);
      } else {
        openFile(curr.path);
      }
    }
  });

  // --- Sidebar Width Resize & Persistence ---
  (() => {
    let currentSidebarW = 280;
    try {
      const savedW = Number(localStorage.getItem('mv_sidebar_width'));
      if (savedW && savedW >= 160 && savedW <= 800) {
        currentSidebarW = savedW;
        el.sidebar.style.setProperty('--sidebar-w', `${savedW}px`);
      }
    } catch (_) {}

    let isResizing = false;
    el.sidebarResizer.addEventListener('mousedown', (e) => {
      e.preventDefault();
      isResizing = true;
      el.sidebar.classList.add('resizing');
      el.sidebarResizer.classList.add('dragging');
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    });

    window.addEventListener('mousemove', (e) => {
      if (!isResizing) return;
      const maxW = Math.max(240, window.innerWidth - 280);
      const newW = Math.round(Math.max(160, Math.min(maxW, e.clientX)));
      currentSidebarW = newW;
      el.sidebar.style.setProperty('--sidebar-w', `${newW}px`);
    });

    window.addEventListener('mouseup', () => {
      if (!isResizing) return;
      isResizing = false;
      el.sidebar.classList.remove('resizing');
      el.sidebarResizer.classList.remove('dragging');
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      try { localStorage.setItem('mv_sidebar_width', String(currentSidebarW)); } catch (_) {}
    });
  })();

  // --- Outline Width Resize & Persistence ---
  (() => {
    let currentOutlineW = 240;
    try {
      const savedW = Number(localStorage.getItem('mv_outline_width'));
      if (savedW && savedW >= 150 && savedW <= 560) {
        currentOutlineW = savedW;
        el.outlineDock.style.setProperty('--outline-w', `${savedW}px`);
      }
    } catch (_) {}

    let isResizingOutline = false;
    if (!el.outlineResizer) return;
    el.outlineResizer.addEventListener('mousedown', (e) => {
      e.preventDefault();
      isResizingOutline = true;
      el.outlineDock.classList.add('resizing');
      el.outlineResizer.classList.add('dragging');
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    });

    window.addEventListener('mousemove', (e) => {
      if (!isResizingOutline) return;
      const dockLeft = el.outlineDock.getBoundingClientRect().left;
      const maxW = Math.max(200, Math.min(560, window.innerWidth - dockLeft - 240));
      const newW = Math.round(Math.max(150, Math.min(maxW, e.clientX - dockLeft)));
      currentOutlineW = newW;
      el.outlineDock.style.setProperty('--outline-w', `${newW}px`);
    });

    window.addEventListener('mouseup', () => {
      if (!isResizingOutline) return;
      isResizingOutline = false;
      el.outlineDock.classList.remove('resizing');
      el.outlineResizer.classList.remove('dragging');
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      try { localStorage.setItem('mv_outline_width', String(currentOutlineW)); } catch (_) {}
    });
  })();

  // --- VCS History & Diff Integration ---
  function resetVcsState() {
    state.vcs = null;
    state.vcsOpen = false;
    state.vcsMode = null;
    state.vcsExpandedCommit = null;
    state.vcsSelectedRef = null;
    state.vcsRefsCache = null;
    state.vcsRefPopoverOpen = false;
    if (el.vcsRefPopover) el.vcsRefPopover.classList.add('hidden');
    if (el.vcsHistoryBtn) el.vcsHistoryBtn.style.display = 'none';
    if (el.vcsDock) el.vcsDock.classList.add('hidden');
    updateVcsBanner();
  }

  function updateVcsButtons() {
    if (!el.vcsHistoryBtn || !el.vcsDock) return;
    if (!state.vcs || (!state.vcs.hasGit && !state.vcs.hasJj)) {
      el.vcsHistoryBtn.style.display = 'none';
      el.vcsDock.classList.add('hidden');
      return;
    }
    el.vcsHistoryBtn.style.display = 'flex';
    el.vcsHistoryBtn.classList.toggle('active', state.vcsOpen);
    el.vcsHistoryBtn.setAttribute('aria-checked', String(!!state.vcsOpen));
    if (el.vcsHistoryCheck) el.vcsHistoryCheck.textContent = state.vcsOpen ? '✓' : '';
    el.vcsDock.classList.toggle('hidden', !state.vcsOpen);
    let label = '';
    if (state.vcs.hasJj && state.vcs.hasGit) {
      const br = state.vcs.headInfo?.branch ? ` · ${state.vcs.headInfo.branch}` : '';
      label = `jj+git${br}`;
    } else if (state.vcs.hasGit) {
      const br = state.vcs.headInfo?.branch ? ` · ${state.vcs.headInfo.branch}` : '';
      label = `git${br}`;
    } else if (state.vcs.hasJj) {
      label = 'jj (非colocate)';
    }
    if (el.vcsDockBadge) {
      if (state.vcsSelectedRef) {
        el.vcsDockBadge.textContent = `${state.vcsSelectedRef.type === 'tag' ? '🏷️' : '🌿'} ${state.vcsSelectedRef.name}`;
      } else {
        el.vcsDockBadge.textContent = label;
      }
    }
    if (el.vcsRefPickerBtn) {
      el.vcsRefPickerBtn.disabled = !state.vcs.hasGit;
    }
  }

  function updateVcsBanner() {
    if (!el.vcsPastBanner || !el.vcsPastBannerText) return;
    if (!state.vcsMode) {
      el.vcsPastBanner.classList.remove('visible');
      el.vcsPastBannerText.textContent = '';
      return;
    }
    el.vcsPastBanner.classList.add('visible');
    if (state.vcsMode.type === 'past') {
      const c = state.vcsMode.commit;
      const parsed = window.MfGitReader.parseCommitMessage(c.message);
      el.vcsPastBannerText.textContent = `🕒 過去バージョン閲覧中: ${c.shortOid} (${formatVcsDate(c.timestamp)}) — ${parsed.title}`;
    } else if (state.vcsMode.type === 'diff') {
      el.vcsPastBannerText.textContent = `⚖️ 差分表示中: ${state.vcsMode.path} (${state.vcsMode.oldLabel} → ${state.vcsMode.newLabel})`;
    }
  }

  function formatVcsDate(ts) {
    if (!ts) return '';
    const d = new Date(ts * 1000);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  async function readVcsRefStat(vcs) {
    if (!vcs || !vcs.hasGit || !vcs.fs) return null;
    const headStat = await vcs.fs.statFile('.git/HEAD');
    const refStat = vcs.headInfo?.refPath ? await vcs.fs.statFile(vcs.headInfo.refPath) : null;
    return {
      head: headStat ? `${headStat.lastModified}:${headStat.size}` : '',
      ref: refStat ? `${refStat.lastModified}:${refStat.size}` : ''
    };
  }

  async function initVcsForDirHandle(dirHandle) {
    if (!window.MfGitReader || !dirHandle) {
      resetVcsState();
      return;
    }
    try {
      const repo = await window.MfGitReader.openRepo(dirHandle);
      if (!repo.hasGit && !repo.hasJj) {
        resetVcsState();
        return;
      }
      const headInfo = repo.hasGit ? await repo.reader.getHeadInfo() : null;
      state.vcs = { ...repo, headInfo, refStat: null };
      state.vcs.refStat = await readVcsRefStat(state.vcs);
      state.vcsMode = null;
      state.vcsExpandedCommit = null;
      state.vcsSelectedRef = null;
      state.vcsRefsCache = null;
      state.vcsRefPopoverOpen = false;
      updateVcsButtons();
      updateVcsBanner();
      if (state.vcsOpen) renderVcsDock();
    } catch (err) {
      console.warn('VCS init warning:', err);
      resetVcsState();
    }
  }

  async function checkVcsAutoReload(activeFileUpdated) {
    if (!state.vcs || !state.vcs.hasGit) return;
    try {
      const nextStat = await readVcsRefStat(state.vcs);
      const prev = state.vcs.refStat;
      const repoChanged = !prev || prev.head !== nextStat?.head || prev.ref !== nextStat?.ref;
      if (repoChanged) {
        state.vcs.reader.invalidateCache();
        state.vcs.headInfo = await state.vcs.reader.getHeadInfo();
        state.vcs.refStat = await readVcsRefStat(state.vcs);
        state.vcsRefsCache = null;
        updateVcsButtons();
      }
      if (state.vcsOpen && (repoChanged || activeFileUpdated)) {
        await renderVcsDock();
      }
    } catch (err) {
      console.warn('VCS auto reload warning:', err);
    }
  }

  function bytesEqual(a, b) {
    if (!a || !b || a.byteLength !== b.byteLength) return false;
    for (let i = 0; i < a.byteLength; i++) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }

  async function openPastVersion(commit, path) {
    if (!state.vcs || !state.vcs.reader) return;
    const fileObj = await state.vcs.reader.readFileAtCommit(commit.oid, path);
    if (!fileObj) {
      alert(`${commit.shortOid} の時点では ${path} は存在しませんでした。`);
      return;
    }
    const name = path.split('/').pop() || path;
    const virtualFile = new File([fileObj.bytes], name, { lastModified: (commit.timestamp || 0) * 1000 });
    await openFile(path, {
      virtualFile,
      preserveVcsMode: true,
      vcsMode: { type: 'past', commit, path }
    });
    if (state.vcsOpen) renderVcsDock();
  }

  async function openVcsDiff({ oldBytes, newBytes, oldLabel, newLabel, path, commit = null, isDirty = false }) {
    state.vcsMode = { type: 'diff', oldBytes, newBytes, oldLabel, newLabel, path, commit, isDirty };
    updateVcsBanner();
    clearOutline();
    resetSubbarAll();
    setFindEnabled(false);
    el.subbar.style.display = 'flex';
    el.currentTypeBadge.textContent = 'DIFF';
    await renderVcsDiffContent();
    if (state.vcsOpen) renderVcsDock();
  }

  async function renderVcsDiffContent() {
    const m = state.vcsMode;
    if (!m || m.type !== 'diff') return;
    const ext = getExt(m.path);
    const isBinaryImage = IMG_EXTS.has(ext) && ext !== 'svg';

    if (isBinaryImage) {
      const oldUrl = m.oldBytes ? URL.createObjectURL(new Blob([m.oldBytes])) : '';
      const newUrl = m.newBytes ? URL.createObjectURL(new Blob([m.newBytes])) : '';
      el.contentArea.innerHTML = `
        <div class="vcs-diff-wrap">
          <div class="vcs-diff-toolbar">
            <div><strong>${escapeHtml(m.path)}</strong> — 画像差分 (${escapeHtml(m.oldLabel)} → ${escapeHtml(m.newLabel)})</div>
            <button type="button" class="vcs-action-btn" id="vcsDiffBackBtn">最新に戻る</button>
          </div>
          <div class="vcs-diff-img-grid">
            <div class="vcs-diff-img-card">
              <div style="font-size:12px;font-weight:700;">Before (${escapeHtml(m.oldLabel)})</div>
              ${oldUrl ? `<img src="${oldUrl}" alt="before">` : '<div class="vcs-notice">ファイルなし</div>'}
            </div>
            <div class="vcs-diff-img-card">
              <div style="font-size:12px;font-weight:700;">After (${escapeHtml(m.newLabel)})</div>
              ${newUrl ? `<img src="${newUrl}" alt="after">` : '<div class="vcs-notice">ファイル削除</div>'}
            </div>
          </div>
        </div>
      `;
      const backBtn = document.getElementById('vcsDiffBackBtn');
      if (backBtn) backBtn.onclick = () => openFile(m.path);
      return;
    }

    const dec = new TextDecoder('utf-8', { fatal: false });
    const oldText = m.oldBytes ? dec.decode(m.oldBytes) : '';
    const newText = m.newBytes ? dec.decode(m.newBytes) : '';
    const ops = window.MfGitReader.computeLineDiff(oldText, newText);
    const addedCount = ops.reduce((n, o) => n + (o.type === 'add' ? 1 : 0), 0);
    const deletedCount = ops.reduce((n, o) => n + (o.type === 'del' ? 1 : 0), 0);

    const ctx = 3;
    const keep = new Uint8Array(ops.length);
    for (let i = 0; i < ops.length; i++) {
      if (ops[i].type !== 'eq') {
        const from = Math.max(0, i - ctx);
        const to = Math.min(ops.length - 1, i + ctx);
        for (let k = from; k <= to; k++) keep[k] = 1;
      }
    }

    const mode = state.vcsDiffMode || 'split';
    let rowsHtml = '';
    let i = 0;
    while (i < ops.length) {
      if (!keep[i]) {
        let j = i;
        while (j < ops.length && !keep[j]) j++;
        const hiddenCount = j - i;
        if (hiddenCount > 2) {
          const colSpan = mode === 'split' ? 4 : 3;
          rowsHtml += `<tr class="vcs-diff-fold-row" data-fold-start="${i}" data-fold-end="${j}"><td colspan="${colSpan}"><button type="button" class="vcs-diff-fold-btn" data-fold-start="${i}" data-fold-end="${j}">⋯ ${hiddenCount} 行を省略（クリックで展開） ⋯</button></td></tr>`;
          i = j;
          continue;
        }
      }
      if (mode === 'unified') {
        const op = ops[i];
        const cls = op.type === 'add' ? 'vcs-diff-add' : (op.type === 'del' ? 'vcs-diff-del' : '');
        const prefix = op.type === 'add' ? '+' : (op.type === 'del' ? '-' : ' ');
        rowsHtml += `<tr class="${cls}"><td class="vcs-diff-ln">${op.oldLine ?? ''}</td><td class="vcs-diff-ln">${op.newLine ?? ''}</td><td>${escapeHtml(prefix + op.text)}</td></tr>`;
        i++;
      } else {
        const op = ops[i];
        if (op.type === 'eq') {
          rowsHtml += `<tr><td class="vcs-diff-ln">${op.oldLine}</td><td>${escapeHtml(op.text)}</td><td class="vcs-diff-ln">${op.newLine}</td><td>${escapeHtml(op.text)}</td></tr>`;
          i++;
        } else {
          const dels = [];
          const adds = [];
          while (i < ops.length && ops[i].type === 'del') { dels.push(ops[i]); i++; }
          while (i < ops.length && ops[i].type === 'add') { adds.push(ops[i]); i++; }
          const maxLen = Math.max(dels.length, adds.length);
          for (let k = 0; k < maxLen; k++) {
            const d = dels[k];
            const a = adds[k];
            rowsHtml += `<tr>`;
            if (d) {
              rowsHtml += `<td class="vcs-diff-ln vcs-diff-del">${d.oldLine}</td><td class="vcs-diff-del">${escapeHtml(d.text)}</td>`;
            } else {
              rowsHtml += `<td class="vcs-diff-ln vcs-diff-empty"></td><td class="vcs-diff-empty"></td>`;
            }
            if (a) {
              rowsHtml += `<td class="vcs-diff-ln vcs-diff-add">${a.newLine}</td><td class="vcs-diff-add">${escapeHtml(a.text)}</td>`;
            } else {
              rowsHtml += `<td class="vcs-diff-ln vcs-diff-empty"></td><td class="vcs-diff-empty"></td>`;
            }
            rowsHtml += `</tr>`;
          }
        }
      }
    }

    if (!rowsHtml) {
      const colSpan = mode === 'split' ? 4 : 3;
      rowsHtml = `<tr><td colspan="${colSpan}" style="padding:16px;text-align:center;color:var(--text-muted);">差分はありません。</td></tr>`;
    }

    el.contentArea.innerHTML = `
      <div class="vcs-diff-wrap">
        <div class="vcs-diff-toolbar">
          <div><strong>${escapeHtml(m.path)}</strong> <span style="color:var(--text-muted);">(${escapeHtml(m.oldLabel)} → ${escapeHtml(m.newLabel)})</span></div>
          <div class="vcs-diff-stats">
            <span class="vcs-stat-add">+${addedCount}</span>
            <span class="vcs-stat-del">-${deletedCount}</span>
          </div>
          <div class="vcs-diff-mode-group">
            <button type="button" class="vcs-action-btn ${mode === 'split' ? 'active' : ''}" id="vcsDiffSplitBtn" style="${mode === 'split' ? 'border-color:var(--accent);color:var(--accent);' : ''}">Split</button>
            <button type="button" class="vcs-action-btn ${mode === 'unified' ? 'active' : ''}" id="vcsDiffUnifiedBtn" style="${mode === 'unified' ? 'border-color:var(--accent);color:var(--accent);' : ''}">Unified</button>
            <button type="button" class="vcs-action-btn" id="vcsDiffBackBtn">最新に戻る</button>
          </div>
        </div>
        <div style="overflow-x:auto;">
          <table class="vcs-diff-table">
            ${mode === 'split' ? '<colgroup><col style="width:44px;"><col><col style="width:44px;"><col></colgroup>' : '<colgroup><col style="width:44px;"><col style="width:44px;"><col></colgroup>'}
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </div>
    `;
    const splitBtn = document.getElementById('vcsDiffSplitBtn');
    const unifiedBtn = document.getElementById('vcsDiffUnifiedBtn');
    const backBtn = document.getElementById('vcsDiffBackBtn');
    if (splitBtn) splitBtn.onclick = () => { state.vcsDiffMode = 'split'; renderVcsDiffContent(); };
    if (unifiedBtn) unifiedBtn.onclick = () => { state.vcsDiffMode = 'unified'; renderVcsDiffContent(); };
    if (backBtn) backBtn.onclick = () => openFile(m.path);
    el.contentArea.querySelectorAll('.vcs-diff-fold-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const s = Number(btn.dataset.foldStart);
        const e = Number(btn.dataset.foldEnd);
        const row = btn.closest('tr');
        if (!row) return;
        const frag = document.createDocumentFragment();
        for (let idx = s; idx < e; idx++) {
          const op = ops[idx];
          const tr = document.createElement('tr');
          if (mode === 'unified') {
            tr.innerHTML = `<td class="vcs-diff-ln">${op.oldLine ?? ''}</td><td class="vcs-diff-ln">${op.newLine ?? ''}</td><td>${escapeHtml(' ' + op.text)}</td>`;
          } else {
            tr.innerHTML = `<td class="vcs-diff-ln">${op.oldLine}</td><td>${escapeHtml(op.text)}</td><td class="vcs-diff-ln">${op.newLine}</td><td>${escapeHtml(op.text)}</td>`;
          }
          frag.appendChild(tr);
        }
        row.replaceWith(frag);
      });
    });
  }

  function renderCommitCardHtml(commit, { path = null, isPastActive = false, showFiles = false, refsMap = null } = {}) {
    const parsed = window.MfGitReader.parseCommitMessage(commit.message);
    const jjSummaryHtml = parsed.logSections.length
      ? `<div class="vcs-jj-summary">${parsed.logSections.map(s => `<div class="vcs-jj-row"><span class="vcs-jj-label">${escapeHtml(s.label)}</span><span>${escapeHtml(s.text)}</span></div>`).join('')}</div>`
      : '';
    const statusPill = commit.fileStatus ? `<span class="vcs-status-pill">${escapeHtml(commit.fileStatus)}</span>` : '';
    const refList = refsMap ? (refsMap.get(commit.oid) || []) : [];
    const refPillsHtml = refList.map(r => `<span class="vcs-ref-pill ${r.type === 'tag' ? 'is-tag' : ''}">${r.type === 'tag' ? '🏷️' : '🌿'} ${escapeHtml(r.name)}</span>`).join('');
    const actionsHtml = path
      ? `<div class="vcs-commit-actions">
          <button type="button" class="vcs-action-btn" data-vcs-action="view" data-oid="${escapeHtml(commit.oid)}">👁️ この時点を表示</button>
          <div class="vcs-diff-menu-wrap">
            <button type="button" class="vcs-action-btn" data-vcs-action="diff-menu" data-oid="${escapeHtml(commit.oid)}">⚖️ 差分表示 ▾</button>
          </div>
        </div>`
      : `<div class="vcs-commit-actions">
          <button type="button" class="vcs-action-btn" data-vcs-action="toggle-files" data-oid="${escapeHtml(commit.oid)}">${showFiles ? '▲ 変更ファイルを閉じる' : '📂 変更ファイルを見る'}</button>
        </div>`;
    return `
      <div class="vcs-commit-card ${isPastActive ? 'active-past' : ''}" data-oid="${escapeHtml(commit.oid)}">
        <div class="vcs-commit-title">${escapeHtml(parsed.title)}</div>
        <div class="vcs-commit-meta">
          <span class="vcs-oid">${escapeHtml(commit.shortOid)}</span>
          ${statusPill}
          ${refPillsHtml}
          <span>${escapeHtml(formatVcsDate(commit.timestamp))}</span>
          <span>${escapeHtml(commit.author)}</span>
        </div>
        ${jjSummaryHtml}
        ${actionsHtml}
        ${showFiles ? `<div class="vcs-repo-files" id="vcsRepoFiles_${escapeHtml(commit.shortOid)}"><div class="vcs-notice">変更ファイルを読み込み中...</div></div>` : ''}
      </div>
    `;
  }

  async function renderVcsDock() {
    if (!el.vcsDockBody || !state.vcs) return;
    el.vcsScopeFileBtn?.classList.toggle('active', state.vcsScope === 'file');
    el.vcsScopeRepoBtn?.classList.toggle('active', state.vcsScope === 'repo');

    if (!state.vcs.hasGit && state.vcs.hasJj) {
      el.vcsDockBody.innerHTML = `
        <div class="vcs-notice">
          <strong>.jj</strong> ディレクトリを検出しましたが、<strong>.git</strong> が見つかりません（非 colocate モード）。<br>
          フェーズ1では <code>jj git init --colocate</code> されたリポジトリの履歴・差分表示に対応しています。
        </div>
      `;
      return;
    }
    if (!state.vcs.hasGit) {
      el.vcsDockBody.innerHTML = `<div class="vcs-notice">Gitリポジトリが見つかりません。</div>`;
      return;
    }

    el.vcsDockBody.innerHTML = `<div class="vcs-notice">履歴を読み込み中...</div>`;
    try {
      if (!state.vcsRefsCache) {
        state.vcsRefsCache = await state.vcs.reader.listRefs();
      }
      const refsMap = state.vcsRefsCache?.oidToRefs || null;
      const selectedRef = state.vcsSelectedRef;
      const startOid = selectedRef ? selectedRef.oid : null;
      const refBannerHtml = selectedRef
        ? `<div class="vcs-ref-banner">
            <span>${selectedRef.type === 'tag' ? '🏷️' : '🌿'} <strong>${escapeHtml(selectedRef.name)}</strong> を参照中</span>
            <button type="button" class="vcs-action-btn" id="vcsBackHeadBtn">HEADに戻る</button>
          </div>`
        : '';

      const bindBackHeadBtn = () => {
        const b = document.getElementById('vcsBackHeadBtn');
        if (b) {
          b.onclick = () => {
            state.vcsSelectedRef = null;
            state.vcsExpandedCommit = null;
            updateVcsButtons();
            renderVcsDock();
          };
        }
      };

      if (state.vcsScope === 'file') {
        const path = state.activePath;
        if (!path) {
          el.vcsDockBody.innerHTML = refBannerHtml + `<div class="vcs-notice">ファイルを選択すると履歴を表示します。</div>`;
          bindBackHeadBtn();
          return;
        }
        const [headInfo, commits] = await Promise.all([
          state.vcs.reader.getHeadInfo(),
          state.vcs.reader.getLog({ limit: 200, maxScan: 1000, path, startOid })
        ]);
        let dirtyHtml = '';
        let headBytes = null;
        let isHeadDirty = false;
        const currentInfo = state.files.get(path);
        if (headInfo?.oid && currentInfo) {
          const [headObj, workBuf] = await Promise.all([
            state.vcs.reader.readFileAtCommit(headInfo.oid, path),
            currentInfo.file.arrayBuffer()
          ]);
          headBytes = headObj ? headObj.bytes : null;
          const workBytes = new Uint8Array(workBuf);
          isHeadDirty = headBytes ? !bytesEqual(headBytes, workBytes) : true;
          if (!selectedRef && isHeadDirty) {
            dirtyHtml = `
              <div class="vcs-dirty-card">
                <div class="vcs-dirty-title">✏️ 未コミットの変更があります</div>
                <div class="vcs-commit-actions">
                  <button type="button" class="vcs-action-btn" id="vcsDiffHeadBtn">⚖️ HEADとの差分を見る</button>
                </div>
              </div>
            `;
          }
        }
        if (!commits.length && !dirtyHtml) {
          el.vcsDockBody.innerHTML = refBannerHtml + `<div class="vcs-notice"><code>${escapeHtml(path)}</code> のコミット履歴はまだありません。</div>`;
          bindBackHeadBtn();
          return;
        }
        const activePastOid = state.vcsMode?.type === 'past' ? state.vcsMode.commit.oid : null;
        el.vcsDockBody.innerHTML = refBannerHtml + dirtyHtml + commits.map(c => renderCommitCardHtml(c, { path, isPastActive: c.oid === activePastOid, refsMap })).join('');
        bindBackHeadBtn();

        const diffHeadBtn = document.getElementById('vcsDiffHeadBtn');
        if (diffHeadBtn && currentInfo) {
          diffHeadBtn.onclick = async () => {
            const workBuf = await currentInfo.file.arrayBuffer();
            await openVcsDiff({
              oldBytes: headBytes,
              newBytes: new Uint8Array(workBuf),
              oldLabel: `HEAD (${headInfo.oid.slice(0, 7)})`,
              newLabel: '作業ツリー (最新)',
              path,
              isDirty: true
            });
          };
        }

        const closeAllDiffMenus = () => {
          el.vcsDockBody.querySelectorAll('.vcs-diff-menu').forEach(m => m.remove());
        };
        if (!window._vcsDiffMenuDocBound) {
          window._vcsDiffMenuDocBound = true;
          document.addEventListener('click', (e) => {
            if (e.target && e.target.closest && e.target.closest('.vcs-diff-menu-wrap')) return;
            el.vcsDockBody?.querySelectorAll('.vcs-diff-menu').forEach(m => m.remove());
          });
          document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') el.vcsDockBody?.querySelectorAll('.vcs-diff-menu').forEach(m => m.remove());
          });
        }

        const runRelativeDiff = async (commit, steps, dir = 'prev') => {
          const n = Math.max(1, Math.floor(Number(steps) || 1));
          let list = commits;
          let idx = list.findIndex(c => c.oid === commit.oid);
          if (dir === 'next') {
            if (idx < 0) return;
            const targetIdx = idx - n;
            if (targetIdx >= 0) {
              const targetCommit = list[targetIdx];
              const [oldObj, newObj] = await Promise.all([
                state.vcs.reader.readFileAtCommit(commit.oid, path),
                state.vcs.reader.readFileAtCommit(targetCommit.oid, path)
              ]);
              await openVcsDiff({
                oldBytes: oldObj ? oldObj.bytes : null,
                newBytes: newObj ? newObj.bytes : null,
                oldLabel: commit.shortOid,
                newLabel: `${n}つ後 (${targetCommit.shortOid})`,
                path,
                commit
              });
            } else if (targetIdx === -1 && currentInfo) {
              const [oldObj, workBuf] = await Promise.all([
                state.vcs.reader.readFileAtCommit(commit.oid, path),
                currentInfo.file.arrayBuffer()
              ]);
              await openVcsDiff({
                oldBytes: oldObj ? oldObj.bytes : null,
                newBytes: new Uint8Array(workBuf),
                oldLabel: commit.shortOid,
                newLabel: '作業ツリー (最新)',
                path,
                commit
              });
            } else {
              alert(`指定された数だけ新しい履歴がありません（最新コミットまであと ${idx} 件です）。`);
            }
            return;
          }

          if (idx >= 0 && idx + n >= list.length) {
            list = await state.vcs.reader.getLog({ limit: idx + n + 5, path, startOid });
            idx = list.findIndex(c => c.oid === commit.oid);
          }
          const targetCommit = (idx >= 0 && idx + n < list.length) ? list[idx + n] : null;
          const [oldObj, newObj] = await Promise.all([
            targetCommit ? state.vcs.reader.readFileAtCommit(targetCommit.oid, path) : Promise.resolve(null),
            state.vcs.reader.readFileAtCommit(commit.oid, path)
          ]);
          const oldLabel = targetCommit
            ? `${n}つ前 (${targetCommit.shortOid})`
            : (n === 1 ? 'なし (新規)' : `${n}つ前 (新規作成前)`);
          await openVcsDiff({
            oldBytes: oldObj ? oldObj.bytes : null,
            newBytes: newObj ? newObj.bytes : null,
            oldLabel,
            newLabel: commit.shortOid,
            path,
            commit
          });
        };

        const commitMap = new Map(commits.map(c => [c.oid, c]));
        el.vcsDockBody.querySelectorAll('[data-vcs-action]').forEach(btn => {
          btn.addEventListener('click', async (e) => {
            const action = btn.dataset.vcsAction;
            const commit = commitMap.get(btn.dataset.oid);
            if (!commit) return;
            if (action === 'view') {
              closeAllDiffMenus();
              await openPastVersion(commit, path);
            } else if (action === 'diff-menu') {
              e.stopPropagation();
              const wrap = btn.closest('.vcs-diff-menu-wrap');
              if (!wrap) return;
              const existing = wrap.querySelector('.vcs-diff-menu');
              closeAllDiffMenus();
              if (existing) return;

              const idx = commits.findIndex(c => c.oid === commit.oid);
              const maxPrev = idx >= 0 ? Math.max(0, commits.length - 1 - idx) : 0;
              const maxNext = idx >= 0 ? Math.max(0, idx) : 0;
              const defaultDir = maxPrev > 0 ? 'prev' : (maxNext > 0 ? 'next' : 'prev');
              const isSameAsLatest = !isHeadDirty && ((!selectedRef && idx === 0) || (headInfo?.oid && commit.oid === headInfo.oid));

              const menu = document.createElement('div');
              menu.className = 'vcs-diff-menu';
              menu.innerHTML = `
                ${currentInfo ? `<button type="button" class="vcs-diff-menu-item" data-diff-choice="work" ${isSameAsLatest ? 'disabled style="opacity:0.45;cursor:not-allowed;"' : ''}>📄 最新との差分</button><div class="vcs-diff-menu-divider"></div>` : ''}
                <button type="button" class="vcs-diff-menu-item" data-diff-choice="rel" data-steps="1">${maxPrev === 0 ? '1つ前との差分 (新規)' : '1つ前との差分'}</button>
                <button type="button" class="vcs-diff-menu-item" data-diff-choice="rel" data-steps="2" ${maxPrev < 2 ? 'disabled style="opacity:0.45;cursor:not-allowed;"' : ''}>2つ前との差分</button>
                <button type="button" class="vcs-diff-menu-item" data-diff-choice="rel" data-steps="3" ${maxPrev < 3 ? 'disabled style="opacity:0.45;cursor:not-allowed;"' : ''}>3つ前との差分</button>
                <div class="vcs-diff-menu-divider"></div>
                <div class="vcs-diff-custom-row">
                  <input type="number" class="vcs-diff-custom-input" min="1" max="${Math.max(1, maxPrev, maxNext)}" value="1" aria-label="相対コミット数">
                  <span>つ</span>
                  <select class="vcs-diff-dir-select" aria-label="方向">
                    <option value="prev" ${defaultDir === 'prev' ? 'selected' : ''} ${maxPrev === 0 ? 'disabled' : ''}>前</option>
                    <option value="next" ${defaultDir === 'next' ? 'selected' : ''} ${maxNext === 0 ? 'disabled' : ''}>後</option>
                  </select>
                  <button type="button" class="vcs-action-btn" data-diff-choice="custom">表示</button>
                </div>
              `;
              wrap.appendChild(menu);

              const customInput = menu.querySelector('.vcs-diff-custom-input');
              const dirSelect = menu.querySelector('.vcs-diff-dir-select');
              const customBtn = menu.querySelector('[data-diff-choice="custom"]');

              const getCurMax = () => (dirSelect?.value === 'next' ? maxNext : maxPrev);
              const syncCustomBounds = () => {
                const maxVal = getCurMax();
                if (!customInput || !customBtn) return;
                if (maxVal <= 0) {
                  customInput.min = '0';
                  customInput.max = '0';
                  customInput.value = '0';
                  customInput.disabled = true;
                  customBtn.disabled = true;
                } else {
                  customInput.disabled = false;
                  customBtn.disabled = false;
                  customInput.min = '1';
                  customInput.max = String(maxVal);
                  const cur = Math.floor(Number(customInput.value) || 1);
                  customInput.value = String(Math.max(1, Math.min(maxVal, cur)));
                }
              };
              syncCustomBounds();

              menu.querySelectorAll('[data-diff-choice]').forEach(item => {
                item.addEventListener('click', async (ev) => {
                  ev.stopPropagation();
                  if (item.disabled) return;
                  const choice = item.dataset.diffChoice;
                  if (choice === 'work' && currentInfo) {
                    closeAllDiffMenus();
                    const [oldObj, workBuf] = await Promise.all([
                      state.vcs.reader.readFileAtCommit(commit.oid, path),
                      currentInfo.file.arrayBuffer()
                    ]);
                    await openVcsDiff({
                      oldBytes: oldObj ? oldObj.bytes : null,
                      newBytes: new Uint8Array(workBuf),
                      oldLabel: commit.shortOid,
                      newLabel: '作業ツリー (最新)',
                      path,
                      commit
                    });
                  } else if (choice === 'rel') {
                    const steps = Number(item.dataset.steps || 1);
                    closeAllDiffMenus();
                    await runRelativeDiff(commit, steps, 'prev');
                  } else if (choice === 'custom') {
                    const maxVal = getCurMax();
                    if (maxVal <= 0) return;
                    const steps = Math.max(1, Math.min(maxVal, Math.floor(Number(customInput?.value || 1))));
                    const dir = dirSelect?.value === 'next' ? 'next' : 'prev';
                    closeAllDiffMenus();
                    await runRelativeDiff(commit, steps, dir);
                  }
                });
              });

              if (dirSelect) {
                dirSelect.addEventListener('click', (ev) => ev.stopPropagation());
                dirSelect.addEventListener('change', () => syncCustomBounds());
              }
              if (customInput) {
                customInput.addEventListener('click', (ev) => ev.stopPropagation());
                customInput.addEventListener('input', () => {
                  const maxVal = getCurMax();
                  if (maxVal <= 0 || customInput.value === '') return;
                  const v = Math.floor(Number(customInput.value));
                  if (!Number.isFinite(v) || v < 1) customInput.value = '1';
                  else if (v > maxVal) customInput.value = String(maxVal);
                });
                customInput.addEventListener('change', () => syncCustomBounds());
                customInput.addEventListener('keydown', async (ev) => {
                  if (ev.key === 'Enter') {
                    ev.preventDefault();
                    const maxVal = getCurMax();
                    if (maxVal <= 0) return;
                    const steps = Math.max(1, Math.min(maxVal, Math.floor(Number(customInput.value || 1))));
                    const dir = dirSelect?.value === 'next' ? 'next' : 'prev';
                    closeAllDiffMenus();
                    await runRelativeDiff(commit, steps, dir);
                  }
                });
              }
            }
          });
        });
      } else {
        const commits = await state.vcs.reader.getLog({ limit: 30, startOid });
        if (!commits.length) {
          el.vcsDockBody.innerHTML = refBannerHtml + `<div class="vcs-notice">コミット履歴がありません。</div>`;
          bindBackHeadBtn();
          return;
        }
        el.vcsDockBody.innerHTML = refBannerHtml + commits.map(c => renderCommitCardHtml(c, { showFiles: state.vcsExpandedCommit === c.oid, refsMap })).join('');
        bindBackHeadBtn();
        const commitMap = new Map(commits.map(c => [c.oid, c]));
        el.vcsDockBody.querySelectorAll('[data-vcs-action="toggle-files"]').forEach(btn => {
          btn.addEventListener('click', () => {
            const oid = btn.dataset.oid;
            state.vcsExpandedCommit = state.vcsExpandedCommit === oid ? null : oid;
            renderVcsDock();
          });
        });
        if (state.vcsExpandedCommit && commitMap.has(state.vcsExpandedCommit)) {
          const c = commitMap.get(state.vcsExpandedCommit);
          const container = document.getElementById(`vcsRepoFiles_${c.shortOid}`);
          if (container) {
            const changed = await state.vcs.reader.getCommitChangedFiles(c.oid, c.parents[0] || null);
            if (!changed.length) {
              container.innerHTML = `<div class="vcs-notice">変更ファイルはありません。</div>`;
            } else {
              container.innerHTML = changed.map(f => `
                <div class="vcs-repo-file-row">
                  <span class="vcs-status-pill">${escapeHtml(f.status)}</span>
                  <span class="vcs-repo-file-path" data-repo-path="${escapeHtml(f.path)}" title="${escapeHtml(f.path)}">${escapeHtml(f.path)}</span>
                  ${f.status !== 'D' ? `<button type="button" class="vcs-action-btn" data-repo-view="${escapeHtml(f.path)}" title="この時点を表示">👁️</button>` : ''}
                  <button type="button" class="vcs-action-btn" data-repo-diff="${escapeHtml(f.path)}" title="親との差分">⚖️</button>
                </div>
              `).join('');
              container.querySelectorAll('[data-repo-path]').forEach(span => {
                span.addEventListener('click', () => {
                  const p = span.dataset.repoPath;
                  if (state.files.has(p)) openFile(p);
                });
              });
              container.querySelectorAll('[data-repo-view]').forEach(b => {
                b.addEventListener('click', () => openPastVersion(c, b.dataset.repoView));
              });
              container.querySelectorAll('[data-repo-diff]').forEach(b => {
                b.addEventListener('click', async () => {
                  const p = b.dataset.repoDiff;
                  const parentOid = c.parents[0] || null;
                  const [oldObj, newObj] = await Promise.all([
                    parentOid ? state.vcs.reader.readFileAtCommit(parentOid, p) : Promise.resolve(null),
                    state.vcs.reader.readFileAtCommit(c.oid, p)
                  ]);
                  await openVcsDiff({
                    oldBytes: oldObj ? oldObj.bytes : null,
                    newBytes: newObj ? newObj.bytes : null,
                    oldLabel: parentOid ? parentOid.slice(0, 7) : 'なし (新規)',
                    newLabel: c.shortOid,
                    path: p,
                    commit: c
                  });
                });
              });
            }
          }
        }
      }
    } catch (err) {
      console.warn('VCS dock render warning:', err);
      el.vcsDockBody.innerHTML = `<div class="vcs-notice">履歴の読み込みに失敗しました: ${escapeHtml(err.message || String(err))}</div>`;
    }
  }

  function closeRefPopover() {
    state.vcsRefPopoverOpen = false;
    if (el.vcsRefPopover) el.vcsRefPopover.classList.add('hidden');
  }

  async function renderRefPopover(filterText = '') {
    if (!el.vcsRefList || !state.vcs || !state.vcs.hasGit) return;
    if (!state.vcsRefsCache) {
      el.vcsRefList.innerHTML = `<div class="vcs-notice">ブランチ・タグを読み込み中...</div>`;
      state.vcsRefsCache = await state.vcs.reader.listRefs();
    }
    const { branches, tags } = state.vcsRefsCache;
    const total = branches.length + tags.length;
    if (el.vcsRefSearchInput) {
      el.vcsRefSearchInput.style.display = total > 8 ? 'block' : 'none';
    }
    const q = filterText.trim().toLowerCase();
    const headName = state.vcs.headInfo?.branch || 'HEAD';
    const isHeadSelected = !state.vcsSelectedRef;

    let html = `
      <button type="button" class="vcs-ref-item ${isHeadSelected ? 'active' : ''}" data-ref-type="head">
        <span>🏠 HEAD (${escapeHtml(headName)})</span>
        <span class="vcs-oid">${escapeHtml((state.vcs.headInfo?.oid || '').slice(0, 7))}</span>
      </button>
    `;

    const filteredBranches = branches.filter(b => !q || b.name.toLowerCase().includes(q));
    if (filteredBranches.length) {
      html += `<div class="vcs-ref-section">ブランチ (${filteredBranches.length})</div>`;
      html += filteredBranches.map(b => {
        const active = state.vcsSelectedRef?.type === 'branch' && state.vcsSelectedRef.name === b.name;
        return `<button type="button" class="vcs-ref-item ${active ? 'active' : ''}" data-ref-type="branch" data-ref-name="${escapeHtml(b.name)}" data-ref-oid="${escapeHtml(b.oid)}"><span>🌿 ${escapeHtml(b.name)}</span><span class="vcs-oid">${escapeHtml(b.oid.slice(0, 7))}</span></button>`;
      }).join('');
    }

    const filteredTags = tags.filter(t => !q || t.name.toLowerCase().includes(q));
    if (filteredTags.length) {
      html += `<div class="vcs-ref-section">タグ (${filteredTags.length})</div>`;
      html += filteredTags.map(t => {
        const active = state.vcsSelectedRef?.type === 'tag' && state.vcsSelectedRef.name === t.name;
        const targetOid = t.targetOid || t.oid;
        return `<button type="button" class="vcs-ref-item ${active ? 'active' : ''}" data-ref-type="tag" data-ref-name="${escapeHtml(t.name)}" data-ref-oid="${escapeHtml(targetOid)}"><span>🏷️ ${escapeHtml(t.name)}</span><span class="vcs-oid">${escapeHtml(targetOid.slice(0, 7))}</span></button>`;
      }).join('');
    }

    if (!filteredBranches.length && !filteredTags.length && q) {
      html += `<div class="vcs-notice">一致するブランチ・タグがありません。</div>`;
    }

    el.vcsRefList.innerHTML = html;
    el.vcsRefList.querySelectorAll('.vcs-ref-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const type = btn.dataset.refType;
        if (type === 'head') {
          state.vcsSelectedRef = null;
        } else {
          state.vcsSelectedRef = { type, name: btn.dataset.refName, oid: btn.dataset.refOid };
        }
        state.vcsExpandedCommit = null;
        closeRefPopover();
        updateVcsButtons();
        renderVcsDock();
      });
    });
  }

  if (el.vcsRefPickerBtn) {
    el.vcsRefPickerBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!state.vcs || !state.vcs.hasGit) return;
      state.vcsRefPopoverOpen = !state.vcsRefPopoverOpen;
      if (el.vcsRefPopover) el.vcsRefPopover.classList.toggle('hidden', !state.vcsRefPopoverOpen);
      if (state.vcsRefPopoverOpen) {
        if (el.vcsRefSearchInput) el.vcsRefSearchInput.value = '';
        await renderRefPopover('');
        if (el.vcsRefSearchInput && el.vcsRefSearchInput.style.display !== 'none') {
          el.vcsRefSearchInput.focus();
        }
      }
    });
  }
  if (el.vcsRefSearchInput) {
    el.vcsRefSearchInput.addEventListener('input', () => {
      renderRefPopover(el.vcsRefSearchInput.value);
    });
  }
  document.addEventListener('click', (e) => {
    if (!state.vcsRefPopoverOpen) return;
    if (el.vcsRefPopover && el.vcsRefPopover.contains(e.target)) return;
    if (el.vcsRefPickerBtn && el.vcsRefPickerBtn.contains(e.target)) return;
    closeRefPopover();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.vcsRefPopoverOpen) closeRefPopover();
  });

  if (el.vcsHistoryBtn) {
    el.vcsHistoryBtn.addEventListener('click', () => {
      closeSubbarMoreMenu();
      state.vcsOpen = !state.vcsOpen;
      try { localStorage.setItem('mv_vcs_open', String(state.vcsOpen)); } catch (_) {}
      if (!state.vcsOpen) closeRefPopover();
      updateVcsButtons();
      if (state.vcsOpen) renderVcsDock();
    });
  }
  if (el.vcsDockCloseBtn) {
    el.vcsDockCloseBtn.addEventListener('click', () => {
      state.vcsOpen = false;
      try { localStorage.setItem('mv_vcs_open', 'false'); } catch (_) {}
      closeRefPopover();
      updateVcsButtons();
    });
  }
  if (el.vcsScopeFileBtn) {
    el.vcsScopeFileBtn.addEventListener('click', () => {
      state.vcsScope = 'file';
      renderVcsDock();
    });
  }
  if (el.vcsScopeRepoBtn) {
    el.vcsScopeRepoBtn.addEventListener('click', () => {
      state.vcsScope = 'repo';
      renderVcsDock();
    });
  }
  if (el.vcsBackLatestBtn) {
    el.vcsBackLatestBtn.addEventListener('click', () => {
      const target = state.vcsMode?.path || state.activePath;
      if (target && state.files.has(target)) {
        openFile(target);
      } else {
        state.vcsMode = null;
        updateVcsBanner();
      }
    });
  }

  // --- VCS Dock Width Resize & Persistence ---
  (() => {
    let currentVcsW = 340;
    try {
      const savedW = Number(localStorage.getItem('mv_vcs_width'));
      if (savedW && savedW >= 240 && savedW <= 720 && el.vcsDock) {
        currentVcsW = savedW;
        el.vcsDock.style.setProperty('--vcs-w', `${savedW}px`);
      }
    } catch (_) {}

    let isResizingVcs = false;
    if (!el.vcsResizer || !el.vcsDock) return;
    el.vcsResizer.addEventListener('mousedown', (e) => {
      e.preventDefault();
      isResizingVcs = true;
      el.vcsResizer.classList.add('dragging');
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    });

    window.addEventListener('mousemove', (e) => {
      if (!isResizingVcs) return;
      const dockRight = el.vcsDock.getBoundingClientRect().right;
      const maxW = Math.max(260, Math.min(720, window.innerWidth - 260));
      const newW = Math.round(Math.max(240, Math.min(maxW, dockRight - e.clientX)));
      currentVcsW = newW;
      el.vcsDock.style.setProperty('--vcs-w', `${newW}px`);
    });

    window.addEventListener('mouseup', () => {
      if (!isResizingVcs) return;
      isResizingVcs = false;
      el.vcsResizer.classList.remove('dragging');
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      try { localStorage.setItem('mv_vcs_width', String(currentVcsW)); } catch (_) {}
    });
  })();

  window.addEventListener('mf:mount-dir-handle', (e) => {
    const dh = e && e.detail && e.detail.dirHandle;
    if (dh) loadFromDirHandle(dh, e.detail.preferPath || null, !!e.detail.preserveViewState);
  });

  window.addEventListener('mf:mount-files', (e) => {
    const entries = e && e.detail && e.detail.entries;
    if (entries && entries.length) {
      el.sidebar.classList.add('collapsed');
      loadFileEntries(entries, false);
    }
  });
})();
</script>
</body>
</html>
"""

out_path.write_text(html_template, encoding="utf-8")
print(f"Wrote {out_path} ({out_path.stat().st_size:,} bytes)")
