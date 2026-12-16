# MF Viewer 技術仕様書 (`spec.md`)

本書は、`viewer.html` の全体構成、設計ポリシー、組み込みライブラリ、および分割された詳細仕様書への索引をまとめた技術仕様の入口ドキュメントです。

## 仕様書構成（コンテキスト最適化インデックス）

変更・調査対象の領域に応じて、本書と該当する個別仕様書（`spec_*.md`）を参照してください。

| ファイル | 対象範囲 | 主な対応ソース (`dev/src/` 等) |
| :--- | :--- | :--- |
| **[spec.md](./spec.md)**（本書） | アーキテクチャ概要・設計ポリシー・組み込みライブラリ・全体索引 | `template.html`, `dev/build_viewer.py`, `dev/libs/` |
| **[spec_storage_and_io.md](./spec_storage_and_io.md)** | 入力経路・`localStorage`/`IndexedDB` 設計・非同期競合制御・自動更新ポーリング | `01-core-state.js`, `03-modals-and-dnd.js`, `04-files-find-history.js` |
| **[spec_ui_navigation.md](./spec_ui_navigation.md)** | ヘッダー/メニュー・ピン留め・ツリー・文書内/全文検索・2画面比較・Git/`jj` 履歴 | `01`, `04`, `07`, `08-vcs-history.js`, `09-folder-search.js`, `dev/libs/git-reader.js` |
| **[spec_markdown_marp.md](./spec_markdown_marp.md)** | Markdown/Marp 描画・スタイル拡張・簡易プレビュー・プレゼン表示・印刷レイアウト | `02-presentation-and-print.js`, `05-markdown-and-preview.js`, `06-outline-and-marp.js`, `06-print.css` |
| **[spec_data_viewers.md](./spec_data_viewers.md)** | 大容量仮想スクロール基盤・CSV/TSV・Data Package・JSON/JSONL | `07-viewers-and-compare.js`（前半〜L1758）, `03-viewers-and-compare.css` |
| **[spec_code_and_text_viewers.md](./spec_code_and_text_viewers.md)** | 設定ファイル・HTML/XML DOM・スタイルシート・Diff/Patch・ログ・Mermaid単体/画像/コード | `07-viewers-and-compare.js`（L1759〜）, `03-viewers-and-compare.css` |
| **[spec_server_bridge.md](./spec_server_bridge.md)** | リモートコンテナ／ローカル HTTP ブリッジ連携（配信時注入・セキュリティ） | `server/mf-server.py`, `dev/libs/server-bridge.js` |

---

## 1. アーキテクチャ概要

`viewer.html` は外部 CDN やバックエンドサーバーに依存しない **単一 HTML ファイル（Self-Contained Single File）** として構成されています。

```mermaid
flowchart TB
    Input[Local File / Directory<br/>File System Access API / Drag & Drop] --> Loader[loadFileEntries]
    Loader --> Tree[Sidebar Explorer Tree]
    Loader --> Router[openFile Dispatcher]
    Router --> MD[Markdown / Marp<br/>Marked + Mermaid + MathJax + hljs]
    Router --> CSV[CSV / TSV / Data Package<br/>PapaParse + Virtual Scroll]
    Router --> JSON[JSON / JSONL<br/>Lazy Tree & Virtual Table]
    Router --> CONFIG[Config<br/>INI / TOML / YAML / .env / .properties]
    Router --> DOM[HTML / XML<br/>DOMParser + Tree & Inspector]
    Router --> STYLE[Stylesheet<br/>CSS / SCSS / LESS]
    Router --> DIFF[Diff / Patch / Log<br/>Split & Unified / Level Filter]
    Router --> CODE[Code / Text<br/>highlight.js + Dockerfile Custom]
    Router --> MEDIA[Images / PDF<br/>Blob URL + Native Renderer]
    State[(Browser Storage<br/>localStorage + IndexedDB)] -.-> Input
    State -.-> Tree
```

---

## 2. 設計ポリシー

* **完全オフライン動作**: すべての JavaScript ライブラリおよび CSS は `<script>` / `<style>` として HTML 内にインライン埋め込みされています。
* **CSP による外部通信の強制遮断**: `dev/src/template.html` の `<meta http-equiv="Content-Security-Policy">` により、`connect-src 'none'` および外部スクリプト・CSS・フォントの読み込みを禁止しています（`img-src` のみ表示互換のため `https: http:` を許可）。`server/mf-server.py` 配信時のみサーバー側で `script-src 'self' 'unsafe-inline'`・`connect-src 'self'` へ書き換えてローカルブリッジ通信を許可します。
* **外部通信ゼロ（ファイル処理）**: ローカルファイルは `File` API / `ArrayBuffer` / `URL.createObjectURL()` を用いてブラウザメモリ上のみで処理されます。
* **セキュリティ分離**:
  * HTML / XML は `DOMParser` および `<template>` を用いてスクリプトを実行せずに静的 DOM ツリーとして解析・表示します。
  * Markdown / Marp の出力は `sanitizeRenderedHtml()`（`DOMParser` 解析・`<script>` / `<iframe>` / `<foreignObject>` / `animate` / `on*` / `ping` 属性 / `javascript:` URL / `position: fixed` 除去）を通して XSS や UI 偽装を遮断します。
  * `meta.css` / `meta.style` / Marp テーマ CSS は `sanitizeCssText()` + `scopeDocumentCss()` により `@import` 除去と `@scope (.md-body)` / `@scope (.marp-slide)` への閉じ込めを行い、ビューア UI へのスタイル干渉を防止します。
* **単一 IIFE 連結・ビルド構成**: `dev/src/js/01-*.js`〜`09-*.js` は ES Modules を使わず、ビルド時に1つの即時関数（IIFE）へ連結されます。`viewer.html` 本体にはサーバー通信コードを埋め込まず、リモート配信機能は配信時注入（`spec_server_bridge.md`）として分離しています。

---

## 3. 組み込みライブラリ一覧

ビルドスクリプト（`dev/build_viewer.py`）により、以下のライブラリが `</script>` エスケープ処理を経てインライン展開されています。

| ライブラリ | 用途 | 備考 |
| :--- | :--- | :--- |
| **Marked** | Markdown → HTML 変換 | GFM 有効。カスタムレンダラで Mermaid と相対パス画像を処理 |
| **Mermaid (v11)** | ダイアグラム SVG 描画 | `startOnLoad: false`、`securityLevel: 'strict'` で動的実行 |
| **MathJax (v3 `tex-svg.js`)** | LaTeX 数式レンダリング | 外部フォントファイル不要の SVG 出力（`fontCache: 'none'`） |
| **PapaParse (v5)** | CSV / TSV パース・CSV 出力 | 自動区切り判定、RFC 4180 準拠の `Papa.unparse` を行コピーに使用 |
| **highlight.js (v11)** | コードハイライト | `github-dark` スタイル同梱。ライト時は `.code-viewer` を明るい配色へ切替、ダーク時・MD 内コードは `#0d1117` を維持（Markdown / Mermaid / CSV Raw / `Dockerfile` は専用軽量ハイライターで補完） |
