# MF Viewer 機能仕様書 (`spec.md`)

本書は、`viewer.html` が **なぜ作られたのか（理念・背景）**、どのような原則で設計されているか、そして各機能の振る舞いをまとめた開発者・設計者向けの機能仕様書（入口ドキュメント）です。

## 仕様書構成（コンテキスト最適化インデックス）

変更・調査対象の領域に応じて、本書と該当する個別仕様書（`spec_*.md`）を参照してください。

| ファイル | 対象範囲 | 主な対応ソース (`dev/src/` 等) |
| :--- | :--- | :--- |
| **[spec.md](./spec.md)**（本書） | 背景・理念・設計ポリシー・アーキテクチャ概要・組み込みライブラリ・全体索引 | `template.html`, `dev/build_viewer.py`, `dev/libs/` |
| **[spec_storage_and_io.md](./spec_storage_and_io.md)** | 入力経路・`localStorage`/`IndexedDB` 設計・非同期競合制御・自動更新ポーリング | `01-core-state.js`, `03-modals-and-dnd.js`, `04-files-find-history.js` |
| **[spec_ui_navigation.md](./spec_ui_navigation.md)** | ヘッダー/メニュー・ピン留め・ツリー・文書内/全文検索・2画面比較・Git/`jj` 履歴 | `01`, `04`, `07`, `08-vcs-history.js`, `09-folder-search.js`, `dev/libs/git-reader.js` |
| **[spec_markdown_marp.md](./spec_markdown_marp.md)** | Markdown/Marp 描画・日本語強調救済・簡易プレビュー・プレゼン表示・印刷レイアウト | `02-presentation-and-print.js`, `05-markdown-and-preview.js`, `06-outline-and-marp.js`, `06-print.css` |
| **[spec_data_viewers.md](./spec_data_viewers.md)** | 大容量仮想スクロール基盤・CSV/TSV・Data Package・JSON/JSONL | `07-viewers-and-compare.js`（前半〜L1758）, `03-viewers-and-compare.css` |
| **[spec_code_and_text_viewers.md](./spec_code_and_text_viewers.md)** | 設定ファイル・HTML/XML DOM・スタイルシート・Diff/Patch・ログ・Mermaid単体/画像/コード | `07-viewers-and-compare.js`（L1759〜）, `03-viewers-and-compare.css` |
| **[spec_server_bridge.md](./spec_server_bridge.md)** | リモートコンテナ／ローカル HTTP ブリッジ連携（配信時注入・セキュリティ） | `server/mf-server.py`, `dev/libs/server-bridge.js` |

---

## 1. 背景・理念・なぜこのビューアが必要か

### AI 時代のテキスト中心ワークフローを支える
企画書・議事録・分析レポート・集計表などを AI アシスタントと協働して作る場面では、Word・PowerPoint・Excel のような専用バイナリ形式には構造的な課題があります。
* **コンテキスト圧迫とトークン浪費**: Office 形式は文章や数値の何十倍ものレイアウト情報を含むため、AI の記憶容量（コンテキストウィンドウ）を奪って思考精度を下げ、トークン消費と待ち時間を増大させます。
* **差分比較と直接編集の難しさ**: バイナリ／複雑構造ゆえに、人が 1 行単位の変更点を追ったり、AI がピンポイントで書き換えたりする作業に手間がかかります。

そこで **「資料の正本は AI と相性の良いテキスト形式（Markdown / Marp / CSV / Data Package / JSON の 5 本柱）で持ち、閲覧・確認・発表はビューアで綺麗に行う」** というワークスタイルを実現するために MF Viewer は開発されました。

### 既存ツールとのギャップを埋める
* **従来の軽量ビューア**: 素の文字は見られても、Markdown の整形、Marp スライド、Mermaid 図表、複数 CSV を束ねる Data Package までは扱えません。
* **高機能エディタ**: 閲覧だけが目的なのに起動が重く不要な編集機能が多すぎ、さらに図解やスライド表示のために拡張機能の探索・設定が必要で非エンジニアには導入障壁が高いという問題がありました。
* **オンライン変換サービス**: 社外秘の企画書や個人情報を含む表データを外部サーバーへ送信するリスクが伴います。

MF Viewer は **「難しい設定やインストール不要で、社内・機密データも安心してそのまま開ける単一 HTML の軽量ビューア」** としてこれらを解決します。

---

## 2. 設計ポリシー（絶対に守る原則）

* **閲覧専用・非変換への徹底**:
  * テキスト編集機能や PDF / Office 形式への変換・エクスポート機能は持ちません。編集やフォーマット変換は AI（または専用スキル）に任せる方が合理的であり、ビューアを「見る・探す・発表する」に専念させることで軽量さと単純さを維持します（印刷・PDF 出力はブラウザ標準の印刷レイアウト最適化で対応します）。
* **完全オフライン・単一 HTML 動作**:
  * すべての JavaScript ライブラリおよび CSS は `<script>` / `<style>` として `viewer.html` 内にインライン埋め込みされ、外部 CDN やバックエンドに依存しません（サーバー連携コードも本体には混入させず配信時注入に分離します）。
* **多層防御による安全性と利便性の境界**:
  * 第三者や AI が生成したファイル（Untrusted Input）を安全に開けるよう、以下の 4 層で防御します。「閲覧体験の利便性を殺さず、危険な能力だけを構造的に奪う」方針のもと、外部画像 `<img>` のみ表示互換のため許可し、スクリプト実行と能動的外部通信は遮断します。
  1. **CSP 強制境界**: `dev/src/template.html` の `<meta http-equiv="Content-Security-Policy">` により `default-src 'none'` / `connect-src 'none'` / `font-src data:` を適用し、外部送信・外部スクリプト・外部 CSS・外部フォント読込を禁止（`server/mf-server.py` 配信時のみ `'self'` を許可）。
  2. **DOM サニタイズ**: Markdown / Marp の出力は `sanitizeRenderedHtml()`（`DOMParser` 解析・`<script>` / `<iframe>` / `<foreignObject>` / `animate` / `on*` / `ping` / `javascript:` URL / `position: fixed` 除去）を通し、Mermaid は `securityLevel: 'strict'` で描画。
  3. **CSS `@scope` 隔離**: `meta.css` / `meta.style` / Marp テーマは `sanitizeCssText()` + `scopeDocumentCss()` で `@import` 除去と `@scope (.md-body)` / `@scope (.marp-slide)` への閉じ込めを行い、UI 偽装（CSS Injection）を防止。
  4. **非実行パース**: HTML / XML は `DOMParser` / `<template>` でスクリプトを実行せずに静的ツリー表示し、JSON / CSV / 設定 / コード / CSS はエスケープ描画、SVG は `<img src="blob:...">` で隔離。
* **単一 IIFE 連結・ビルド構成**:
  * `dev/src/js/01-*.js`〜`09-*.js` は ES Modules を使わず、ビルド時に 1 つの即時関数（IIFE）へ連結されます。

---

## 3. アーキテクチャ概要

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

## 4. 組み込みライブラリ一覧

ビルドスクリプト（`dev/build_viewer.py`）により、以下のライブラリが `</script>` エスケープ処理を経てインライン展開されています。

| ライブラリ | 用途 | 備考 |
| :--- | :--- | :--- |
| **Marked** | Markdown → HTML 変換 | GFM 有効。カスタムレンダラで Mermaid と相対パス画像を処理 |
| **Mermaid (v11)** | ダイアグラム SVG 描画 | `startOnLoad: false`、`securityLevel: 'strict'` で動的実行 |
| **MathJax (v3 `tex-svg.js`)** | LaTeX 数式レンダリング | 外部フォントファイル不要の SVG 出力（`fontCache: 'none'`） |
| **PapaParse (v5)** | CSV / TSV パース・CSV 出力 | 自動区切り判定、RFC 4180 準拠の `Papa.unparse` を行コピーに使用 |
| **highlight.js (v11)** | コードハイライト | `github-dark` スタイル同梱。ライト時は `.code-viewer` を明るい配色へ切替、ダーク時・MD 内コードは `#0d1117` を維持（Markdown / Mermaid / CSV Raw / `Dockerfile` は専用軽量ハイライターで補完） |
