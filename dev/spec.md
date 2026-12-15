# MF Viewer 技術仕様書 (`spec.md`)

本書は、`viewer.html` の内部構造、組み込みライブラリ、状態管理、および各フォーマットのレンダリング仕様をまとめた開発者向けドキュメントです。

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

### 設計原則

* **完全オフライン動作**: すべての JavaScript ライブラリおよび CSS は `<script>` / `<style>` として HTML 内にインライン埋め込みされています。
* **CSP による外部通信の強制遮断**: `dev/src/template.html` の `<meta http-equiv="Content-Security-Policy">` により、`connect-src 'none'` および外部スクリプト・CSS・フォントの読み込みを禁止しています（`img-src` のみ表示互換のため `https: http:` を許可）。`server/mf-server.py` 配信時のみサーバー側で `script-src 'self' 'unsafe-inline'`・`connect-src 'self'` へ書き換えてローカルブリッジ通信を許可します。
* **外部通信ゼロ（ファイル処理）**: ローカルファイルは `File` API / `ArrayBuffer` / `URL.createObjectURL()` を用いてブラウザメモリ上のみで処理されます。
* **セキュリティ分離**:
  * HTML / XML は `DOMParser` および `<template>` を用いてスクリプトを実行せずに静的 DOM ツリーとして解析・表示します。
  * Markdown / Marp の出力は `sanitizeRenderedHtml()`（`DOMParser` 解析・`<script>` / `<iframe>` / `<foreignObject>` / `animate` / `on*` / `ping` 属性 / `javascript:` URL / `position: fixed` 除去）を通して XSS や UI 偽装を遮断します。
  * `meta.css` / `meta.style` / Marp テーマ CSS は `sanitizeCssText()` + `scopeDocumentCss()` により `@import` 除去と `@scope (.md-body)` / `@scope (.marp-slide)` への閉じ込めを行い、ビューア UI へのスタイル干渉を防止します。

## 2. 組み込みライブラリ一覧

ビルドスクリプト（`dev/build_viewer.py`）により、以下のライブラリが `</script>` エスケープ処理を経てインライン展開されています。

| ライブラリ | 用途 | 備考 |
| :--- | :--- | :--- |
| **Marked** | Markdown → HTML 変換 | GFM 有効。カスタムレンダラで Mermaid と相対パス画像を処理 |
| **Mermaid (v11)** | ダイアグラム SVG 描画 | `startOnLoad: false`、`securityLevel: 'strict'` で動的実行 |
| **MathJax (v3 `tex-svg.js`)** | LaTeX 数式レンダリング | 外部フォントファイル不要の SVG 出力（`fontCache: 'none'`） |
| **PapaParse (v5)** | CSV / TSV パース・CSV 出力 | 自動区切り判定、RFC 4180 準拠の `Papa.unparse` を行コピーに使用 |
| **highlight.js (v11)** | コードハイライト | `github-dark` スタイル同梱。ライト時は `.code-viewer` を明るい配色へ切替、ダーク時・MD 内コードは `#0d1117` を維持（Markdown / Mermaid / CSV Raw / `Dockerfile` は専用軽量ハイライターで補完） |

## 3. ファイル読み込みと永続化仕様

### 3.1 入力経路

1. **File System Access API**: `window.showDirectoryPicker` / `window.showOpenFilePicker` を優先使用し、ハンドルを永続化します。
2. **フォールバック入力**: `<input type="file" webkitdirectory>` および `<input type="file">` に対応。
3. **ドラッグ＆ドロップ**:
   * フォルダドロップ（`webkitGetAsEntry` による再帰走査）時は左ペインを表示。
   * ファイル単体ドロップおよび「📄 ファイルを開く」モーダル経由時は左ペインを自動で折りたたみ、単体表示モードとして開きます。

### 3.2 ブラウザストレージ設計

| ストレージ | キー / ストア名 | 保存内容 |
| :--- | :--- | :--- |
| **`localStorage`** | `mv_theme` | `'light'` または `'dark'` |
| **`localStorage`** | `mv_sidebar_width` | 左ペインの幅（px 文字列） |
| **`localStorage`** | `mv_last_file` | 最後に開いたファイルの相対パス |
| **`localStorage`** | `mv_last_dir_name` | 最後に開いたフォルダ名 |
| **`localStorage`** | `mv_last_session_mode` | 直前のセッション種別（単体・D&D 復元用） |
| **`localStorage`** | `mv_last_sidebar_collapsed` | 直前の左ペイン折りたたみ状態 |
| **`localStorage`** | `mv_recent_items` | 最近開いた項目（最大 10 件）のメタデータ配列（JSON） |
| **`localStorage`** | `mv_favorite_items` | お気に入りフォルダのメタデータ配列（JSON） |
| **`localStorage`** | `mv_auto_reload` | 自動更新機能の ON/OFF（`'true'` / `'false'`） |
| **`localStorage`** | `mv_show_outline` | アウトラインパネルの開閉状態（`'true'` / `'false'`） |
| **`localStorage`** | `mv_outline_width` | アウトラインパネルの幅（px 文字列） |
| **`localStorage`** | `mv_sec_<key>` | ナビゲーション各セクション（`outline`, `anchor`, `rel`, `ext`）の開閉状態 |
| **`localStorage`** | `mv_file_view_mode` | 「📄 ファイル表示」モードの ON/OFF（`'true'` / `'false'`） |
| **`localStorage`** | `mv_presentation_mode` | 「📽️ プレゼン表示」モードの ON/OFF（`'true'` / `'false'`） |
| **`localStorage`** | `mv_split_compare` | 「⚖️ 比較表示」モードの ON/OFF（`'true'` / `'false'`） |
| **`localStorage`** | `mv_show_raw` | 「📝 Raw表示」モードの ON/OFF（`'true'` / `'false'`） |
| **`localStorage`** | `mv_slide_grid` | Marp「🗂️ 一覧表示」モードの ON/OFF（`'true'` / `'false'`） |
| **`localStorage`** | `mv_mini_preview` | Marp アウトライン「🖼️ ミニプレビュー」表示の ON/OFF（初期値 ON） |
| **`localStorage`** | `mv_code_wrap` | 「↩️ 折り返し」の ON/OFF（`'true'` / `'false'`） |
| **`localStorage`** | `mv_compare_ratio` | 「⚖️ 比較表示」時の左ペイン幅比率（`20`〜`80`%） |
| **`localStorage`** | `mv_pane_weights` | アウトライン・左メインペイン・比較右ペインの横幅比率 `{ outline, mainLeft, compareRight }`（JSON） |
| **`localStorage`** | `mv_last_compare` | 2 画面ファイル比較の右ペイン表示対象ファイルパス |
| **`localStorage`** | `mv_fs_gitignore` | 全文検索の「.gitignore に従う」ON/OFF（初期値 ON） |
| **`localStorage`** | `mv_fs_case` | 全文検索の「Aa 大文字/小文字を区別」ON/OFF |
| **`localStorage`** | `mv_fs_cat_doc` | 全文検索「ドキュメント」カテゴリ ON/OFF（初期値 ON） |
| **`localStorage`** | `mv_fs_cat_render` | 全文検索「設定・レンダリング用」カテゴリ ON/OFF（初期値 ON） |
| **`localStorage`** | `mv_fs_cat_data` | 全文検索「データ」カテゴリ ON/OFF（初期値 ON） |
| **`localStorage`** | `mv_fs_cat_lang` | 全文検索「言語」カテゴリ ON/OFF（初期値 ON） |
| **`localStorage`** | `mv_fs_left_w` | 全文検索モーダル左ペイン幅比率（`%` 文字列） |
| **`localStorage`** | `mv_show_all_files` | 「👁️ 全ファイル表示」の ON/OFF（`'true'` / `'false'`） |
| **`localStorage`** | `mv_dom_inspector_width` | HTML / XML DOM ビューア右インスペクタパネルの幅（px 文字列） |
| **`localStorage`** | `mv_vcs_width` | 履歴パネル（`#vcsDock`）の幅（px 文字列） |
| **`localStorage`** | `mv_vcs_open` | 履歴パネル（`#vcsDock`）の開閉状態（`'true'` / `'false'`） |
| **`localStorage`** | `mv_pinned_files_by_folder` | 開いたフォルダ（`dir:<folderName>`）ごとのピン留めファイル相対パス配列（JSON） |
| **`IndexedDB`** | DB: `multi_viewer_db` / Store: `handles` | `lastDir`、`guideDir`、`lastFiles`（単体・D&D 復元用）、および `dir:<name>` / `file:<name>` のハンドル・`File` オブジェクト |

## 4. フォーマット別レンダリング仕様

### 4.1 Markdown / Marp (`renderMarkdownFile`)

#### 基本描画・数式保護・日本語強調救済
* **Marp 自動判定**: `parseFrontmatter` で先頭 YAML を解析し、`marp: true` の場合のみスライドモードで描画します。
* **プレビュー / Raw 切替**: `state.mdShowRaw` で切り替え、Raw 時は `highlightMarkdownText()` と `splitHighlightedLines()` によりフロントマター・見出し・数式・`mermaid` コードフェンス等を行単位で色分けします。
* **数式保護・日本語強調救済 (`protectMathAndMermaid`, `rescueCjkBold`)**: コードブロック／インラインコードを退避した直後に `rescueCjkBold()` を実行し、日本語句読点・括弧隣接の `**...**` を `<strong>` へ事前変換します。その後 `$...$` / `$$...$$` を `@@MATH_n@@` へ退避し、HTML 変換後に復元して `MathJax.typesetPromise()` を実行します。
* **スクロール・先頭復帰 UI**: 通常 Markdown では `Space` / `↓` / `Backspace` / `↑`（`Shift+Space`）で `#contentArea` を `clientHeight * 0.85` 単位でスクロールし、`scrollTop > 240` で右下に `#scrollTopBtn` を表示します。

#### ナビゲーション・アウトライン・リンク表示
* **アウトラインパネル (`outlineDock`)**: メイン領域左側に配置（初期幅 `280px`、`mv_outline_width` 保存値優先、`outlineResizer` でリサイズ可）。Markdown では `h1`〜`h4` を折りたたみ階層ツリーとして表示し、スクロール連動ハイライト（最下部 4px 以内で末尾見出しをアクティブ化）を行います。
* **リンク一覧 (`appendLinkSections`)**: 内部ジャンプ（`#anchor`）・相対リンク・外部リンクをセクション別に表示し、開閉状態を `mv_sec_*` に保存します。
* **外部リンク表示と配色**: `finalizeDiagramsAndMath()` で `http://` / `https://` に `ext-link` クラスを付与して外部リンクアイコンを表示し、`.md-body a` およびダーク系 Marp スライド内のリンク色をテーマ変数に統一しています。

#### スタイル拡張 (`preprocessFencedDivs`, `enhanceRenderedMarkdownHtml`)
* **カスタム CSS 読み込み (`loadDocumentCssFiles`, `scopeDocumentCss`)**: フロントマターの `css:`（単一文字列または配列）から CSS を読み込み、`@scope (.md-body)` に包んで `state.docStyleEl` へ適用します。
* **GitHub Alerts / Fenced Divs**: `> [!NOTE|TIP|IMPORTANT|WARNING|CAUTION]` を `.md-alert` へ変換し、`:::` ブロック（`::: note [タイトル]` や `::: {.class #id}`、ネスト対応）を `<div class="...">` へ変換します。
* **Pandoc 風属性・ユーティリティ**: 画像・見出し・段落末尾・インラインの `{.class #id width=...}` を解析して属性付与します。組み込みクラスとして `.center`, `.highlight`, `.lead`, `.card`, `.page-break` を提供します。

#### 相対リンク簡易プレビュー・履歴復元・外部リンク
* **簡易プレビューモーダル (`#presPreviewModal`, `openPresPreviewModal`)**: `#anchor`、`file.md`、`file.md#anchor` の相対リンクを `resolveLinkTarget()` で解決してモーダル表示します（クリック元座標から起点展開）。見出しアンカーへの自動スクロールと日本語アンカーのデコード表示に対応します。
  * Marp 資料はテーマ CSS・`meta.style` を専用 `<style>`（`presPreviewStyleEl`）へ読み込み（表示中は背景の `state.customStyleEl` を一時無効化）、16:9 スライドカードで描画します。
  * 通常 Markdown・Mermaid・画像/SVG・PDF・CSV/TSV（先頭 50 行）・JSON/コード（先頭 300 行 / 60 KB）に対応し、モーダル内の相対リンク連続遷移も可能です。
* **「📄 ファイルを表示」遷移と履歴復元 (`popstate`)**: `#presPreviewOpenBtn` 押下時はプレゼン状態を `saveScrollStateToHistory()` で保存してから `exitPresentationMode()` を呼び、`openFile(path, { anchor, skipPreSaveScroll: wasPres })` で遷移します。`history.state` に `scrollTop` / `csvScrollTop` / `slideIndex` / `slideGrid` / `presentationMode` / `fileViewMode` を保持し、`popstate` で元の表示状態へ復元します（ブラウザ仕様により OS フルスクリーンはウィンドウ内プレゼンで復元）。
* **外部リンク (`openExternalHref`)**: `state.presentationMode` 中の `http:` / `https:` は中央配置の独立ウィンドウ（`popup=yes`）で開き（macOS OS フルスクリーン時は別 Space へ切り替わる OS 仕様）、通常時は新タブで開きます。

#### Marp スライド・テーマ・はみ出し検知・ノート・ライトボックス
* **スライド分割・テーマ**: `\n---\n`（コードブロック外）で分割（`splitMarpSlides`）。`loadMarpThemeCss()` がフォルダ内の `/* @theme <name> */` または `<name>.css` を自動検出・適用します。
* **1 枚表示・一覧グリッド表示**:
  * 1 枚表示は上部 `.slide-deck-title`・下部 `.slide-controls`（`⏮ 先頭` / `◀ 前へ` / `次へ ▶` / `最後 ⏭`）を配置し、`updatePresentationSlideScale()` で `960×540` 比率のまま表示領域の 90% 幅・利用可能高さに収めます。キーボード・マウスホイール上下送りに対応。
  * 一覧グリッド表示（`.slide-deck-grid`）は中央寄せで各カードを `ResizeObserver` 連動で比例縮小します。発表者ノートがあるカードには右下に `.slide-grid-notes-btn` を表示し、クリックで `#marpNotesPopup` をトグルします。
* **はみ出し検知 (`measureMarpSlideOverflow`, `updateMarpOverflowIndicators`)**: `marpOverflowTimer` で描画・フォント適用後に `.marp-inner` の `scrollHeight - clientHeight > 2` と `scrollWidth - clientWidth > 2` を計測します（内部 `<pre>`/`.hljs` 横スクロールは除外）。超過時はスライド右上 `⚠ はみ出し`・アウトラインバッジ・サブバー `#marpOverflowBadge`（クリックで順次ジャンプ）を同期更新します。
* **ディレクティブ・画像構文・ノート**: `theme` / `paginate` / `header` / `footer` / `style`、スポットディレクティブ（`_class`, `_backgroundColor`, `_color`, `_header`, `_footer`, `_paginate`）、発表者ノート（1 枚表示時は `#marpNotesBtn` からモードレス `#marpNotesPopup` 開閉）、および画像拡張構文（`w:`, `h:`, `bg`, `bg left:N%`, `bg right:N%`）に対応します。
* **埋め込み図・画像ライトボックス (`#mediaLightboxModal`)**: Markdown / Marp 内の Mermaid 図・画像クリックでクリック位置を起点に横長モーダルを展開し、`initPanZoomStage(..., { allowUpscaleFit: true })` で拡大・パンズームできます（プレゼン中の描画ツール選択時は無効）。Mermaid の SVG 描画は `runMermaidSerialized()` で直列化します。

#### プレゼン表示モード (`body.presentation-mode`)
* 「表示モード ▾」→「📽️ プレゼン表示」で開始（Raw・一覧・比較は自動解除）。Fullscreen API で全画面化し、`updatePresentationSlideScale()` で `960×540` 基準のまま画面サイズへ比例拡大します。
* 左下 `#presToolBtn`（`#presToolMenu`）から `laser` / `pen`（7 色）/ `highlighter`（`#ffff00`・下層 `.pres-hl-canvas` 乗算合成）/ `eraser` / 描画消去（`state.presAnnotations`）を切り替え、ポインタ形状 `#presLaserDot` も連動します。
* 左下 `#presExitBtn` から確認メニュー `#presExitMenu`（「🚪 プレゼンを終了」）または `Esc` キーで解除し、`file-view-mode` へ移行します。

#### 比較表示モード (`wrapCompareWithRaw`, `restoreOrMountCompareRightPane`, `state.splitCompare`)
* **2 通りの比較**: Raw 表示を持つ形式で「⚖️ 比較表示」から左プレビュー＋右 Raw を並べられるほか、左ペインの `◫` ボタンや右ペインヘッダーの「📄 別のファイルを選ぶ...」（`#comparePickModal`）から別ファイルを右ペインへ並べて比較できます（左＝主役・右＝並べて見る場所の方針）。
* **右ペイン操作**: `📝 Raw` / `✨ プレビュー` 切替、`📄 別のファイルを選ぶ...`、`⇄ 入替`、`✕` を提供し、Markdown / Marp / Mermaid / CSV・TSV（最大 500 行プレビュー）/ JSON・JSONL / INI・TOML・YAML / 画像 / PDF / コード・テキストに対応します。
* **ペイン幅比率・スクロール維持・URL 復元**: `.sidebar` と `.vcs-dock` を固定幅とし、アウトライン・左メイン・比較右の 3 領域を `applyProportionalPaneWidths()` で比例配分します。切替時は `captureContentScrollState()` / `restoreContentScrollState()` でスクロール位置を保持し、URL ハッシュ `#file=...&compare=...` と `mv_last_compare` / `mv_compare_ratio` / `mv_pane_weights` でリロード復元します。Raw 比較時は Marp 該当スライド行へのジャンプや左右スクロール比率連動、左ペイン狭幅時は最小幅 `480px` での比例縮小＋横スクロールを行います。

### 4.2 CSV / TSV 仮想スクロール (`drawCsvTable`, `createVirtualFileSession`)

* **DOM 仮想化と大容量ファイルセッション**: 行高 `ROW_H = 31px` 固定で表示領域＋上下 `OVERSCAN = 15` 行のみを `#csvTbody` に描画し、上下余白は `.csv-vspacer` で確保します。`requestAnimationFrame` と `ResizeObserver` で初期高さを再計測します。`CSV_FULL_LOAD_LIMIT = 5 * 1024 * 1024`（5 MB）を超える場合は `createVirtualFileSession()` によるチャンク読み込みへ切り替わり、`MAX_VIRTUAL_H = 400000`（40 万 px 上限）の比例スケーリングで末尾までのスクロール破綻を防ぎます。
* **ナビゲーションバー (`createVirtualNavBanner`)**: 仮想モード時は現在表示範囲と推定総行数（`約 ...`）を表示し、`⏮ 先頭へ`・行番号指定ジャンプ・`⏭ 末尾へ`（EOF まで改行数を走査して正確な総行数を確定）を提供します。
* **列フィルタ・全行絞り込み・IME 対応**: `state.csvSearchCols`（`null`=全列、または `Set` で複数列指定）に基づき絞り込み、`refreshBodyOnly()` で高速更新します（`compositionstart` / `compositionend` / `e.isComposing` 対応）。大容量時は `Enter` / `🔍 絞込` 確定でファイル全体を非同期チャンク走査して一致行を抽出します（上限 5,000 件、`✕ 中止` / `✕ 解除` 対応）。
* **列幅リサイズ**: `state.csvColWidths` に幅を保持し、`Math.ceil(rect.width) + 1` で `<colgroup>` へ固定します（リサイズ直後の誤ソートは `justResizedCol` で抑止）。
* **検索連携・モーダル・印刷・Raw**: 通常時は `state.csvFindApi`、大容量時は `state.virtualFindApi`（`Enter` 確定の非同期チャンク走査・上限 5,000 件・`jumpToMatch` によるウィンドウ遷移＆ハイライト）で全セルを検索します。セルダブルクリックで `openCellModal`、行番号セルダブルクリックで `openRowModal`（`Papa.unparse` コピー付き）を開き、印刷時は `state.csvPrintApi` で先頭最大 2,000 行を一時展開します。`highlightCsvText()` による Raw 表示（1 行目ヘッダー・区切り文字・複数行クォート色分け）に対応。

### 4.3 Mermaid / JSON・JSONL / 画像ビューアと汎用コードビュー

* **Mermaid (`.mmd` / `.mermaid`)**: `<svg>` の `viewBox` / 実寸法を取得し `initPanZoomStage` でズーム・パン表示。Raw 時は `highlightMermaidText()` でワンパストークナイズ色分けします。
* **画像ビューア (`renderImagePanZoom`)**: `naturalWidth` / `naturalHeight` を取得し、`initPanZoomStage` で 10%〜800% のカーソル中心ズーム・`PointerEvent` パン・ダブルクリック切替を提供します（`-` / `+` アイコンは `currentColor` SVG）。
* **JSON / JSONL (`renderJsonView`, `buildJsonContainer`, `buildJsonNode`, `renderJsonlFile`)**:
  * **ツリー表示**: `depth >= 2` は展開時まで子要素の DOM 生成を遅延し、各階層を `CHUNK_SIZE = 200` 件単位でチャンク描画します。行クリック開閉、ホバー時パス/値コピー、階層展開（1〜3）、`JSONPath:` コピーバー、および未生成サブツリーも生データ走査（`jsonValMatchesNeedle`）する絞り込み（`savedCollapseMap` で展開状態復元）を備えます。
  * **テーブル表示 (`initJsonTable`)**: オブジェクト配列（`canTable`）で切り替え可能（JSONL はデフォルトでテーブル）。CSV 準拠の仮想スクロール、ソート＋`✕ ソート解除`、列幅リサイズ、行／セル詳細モーダル、印刷時最大 2,000 行展開（比較右ペイン時は非登録）に対応します。
  * **大容量 JSONL (`LOG_FULL_LOAD_LIMIT = 2 * 1024 * 1024` / 2 MB 超)**: `createVirtualFileSession()` で仮想ウィンドウ表示し、テーブル・ツリー双方で **1 始まりの通し行番号**、表示モード切替時の画面上部行位置の相互同期、ツリー表示時のツールバー＆ナビゲーションバー上部固定、`Enter` 確定の全行絞り込み（上限 5,000 件）および `state.virtualFindApi` によるドキュメント内検索に対応します。
  * **Raw 表示**: `state.jsonRaw` で `renderCodeView(text, 'json', false)`（2 MB 超 JSONL は `renderVirtualCodeView`）を呼び出し、`onRedraw` / `afterMenu` オプションで `datapackage.json` の `📊 シート表示` 復帰ボタンを維持します。
* **汎用コードビュー (`renderCodeView`, `renderCodeFile`, `renderVirtualCodeView`, `registerExtraHljsLanguages`, `highlightDockerfileText`)**: `extToLang` と `registerExtraHljsLanguages()`（7 言語追加）でハイライトし、標準バンドル外の `Dockerfile` は `highlightDockerfileText()` で色分けします。`LOG_FULL_LOAD_LIMIT`（2 MB）超のテキスト・コード・各種 Raw 表示は `renderVirtualCodeView()` により仮想スクロール（`MAX_VIRTUAL_H = 400000`, `MAX_LINE_DISPLAY = 4000`）、ナビゲーションバー、`state.virtualFindApi` 検索に対応します。メイン表示の `.code-viewer`（ソース・TXT・各種 Raw 共通）は最大幅 `1280px` 中央寄せ（比較ペイン・全文検索プレビュー内では全幅）、ライトモード時は明るい配色へ切り替わります。

### 4.4 Frictionless Data Package (`renderDataPackageView`)

* ファイル名が `datapackage.json` で終わる場合、`resources` 配列から `.csv` / `.tsv` エントリを抽出し、下部にシートタブ（`.sheet-tabs-bar`）を備えた CSV ビューとして表示します。`🧩 JSONソース` 切り替え時は `renderJsonView` へ `onRedraw` / `afterMenu` を渡して `📊 シート表示` 復帰ボタンを維持します。

### 4.5 左ペインツリー・サブバー・検索 UI (`renderFileList`)

#### ヘッダー・タブタイトル・`⋯` メニュー・ご利用ガイド
* 左上にアイコンと `MF Viewer` タイトル、続けて左寄せの「ファイル」ボタン（`#fileMenuBtn`）とピン留め領域（`#topbarPinsContainer`）を配置しています。
* `updateDocumentTitle()` でタブタイトルを `ファイル名 - MF Viewer`（サーバー時は `dataset.mfBaseTitle` 反映）に更新します。
* 右上 `⋯` メニュー（`#topbarMoreMenu`）には以下を配置しています。
  * テーマ切替（ライト／ダーク）
  * **📖 ご利用ガイド (`openGuide`)**: 開いているフォルダ内の `01_guide.md` を開くか、`#guidePromptModal` でフォルダ検証のうえ `guideDir` にキャッシュ（誤フォルダ時は `#guideErrorModal`、サーバーモード時は `mf:open-virtual-file` 経由で `samples/01_guide.md` へフォールバック）。
  * **🗑️ 設定の初期化 (`#resetSettingsModal`)**: 確認後に `mv_*` の `localStorage` キーと `multi_viewer_db` IndexedDB を削除してリロード。
  * **ℹ️ MF Viewerについて (`#aboutModal`)**: `Version <APP_VERSION>.YYYYMMDDhhmmss`、`Copyright © hinastory`、`OK` / `Copy`、および `#licensesModal` への導線を表示。
* 参照切れの「最近開いた項目」はクリック時に `removeRecentItem()` で履歴から自動削除します。

#### フォルダ別ファイルピン留め (`#pinFileBtn`, `#topbarPinsContainer`, `#pinMissingModal`)
* フォルダを開いている通常ファイル表示時のみ、サブバーのファイル名横に `#pinFileBtn` を表示します。
* クリックでトップバー「ファイル」横にショートカットを追加／解除でき、状態は `mv_pinned_files_by_folder`（`dir:<folderName>` キー）にフォルダ単位で保存します。
* ショートカットクリック時にファイルが存在しない場合は自動削除し、`#pinMissingModal` を表示します。

#### 左ペインツリー・全ファイル表示・未登録テキスト判定
* 各フォルダ内はファイル上位・サブフォルダ下位で整列します。
* **動的省略＋横スクロール同期**: `.measuring` クラスで自然幅を計測して `.tree-scroll-spacer` を配置し、`syncFileListMetrics()` で `--fl-cw` と `--fl-sl` を更新して種別バッジが右端へ揃うようにしています。
* **全ファイル表示 (`mv_show_all_files`)**: ON 時は未対応・バイナリ・`.gitignore` 対象も薄グレー表示します。
* **2 段階テキスト判定 (`isLikelyTextBytes`, `detectTextFormatFromContent`, `classifyFileEntry`)**: 未登録拡張子や拡張子なしファイル（`Dockerfile`, `Makefile`, `README`, `.editorconfig` 等）は先頭バイト列からテキスト性を判定し、内容（シェバン・JSON・XML・HTML・INI 等）から形式を自動推定（該当なしは `txt` フォールバック）します。未対応・バイナリ選択時は `.unsupported-state` カードを表示し、検索・アウトライン・表示モードを無効化します。

#### サブバー・「表示モード ▾」メニュー・ドキュメント内検索
* サブバーは左（パス／パンくず・バッジ・ピン・`updateFileMeta()` のファイル情報）・中央（`#findBar`）・右（「表示モード ▾」`#subbarMoreBtn`）の 3 カラム構成です。
* **「表示モード ▾」メニュー順序**: `📄 ファイル表示` → `🗂️ 一覧表示`（Marp）→ `🖼️ ミニプレビュー`（Marp）→ `🕒 履歴表示`（VCS 時）→ `⚖️ 比較表示` → `📝 Raw表示` → `📽️ プレゼン表示` → 形式固有項目。Raw 切替時も非該当項目を削除せず `disabled` 化して位置を固定し、トグル操作時は `e.stopPropagation()` でメニューを閉じずに即時反映します。
* **ドキュメント内検索 (`runDocumentFind`)**: テキストノード（`<foreignObject>` 含む）に加え、純粋な SVG `<text>` を `highlightSvgTextElements()` で強調し、`mjx-container` や生ソース一致の `.mermaid-wrap` / `<svg>` には `.find-diagram-hit` を付与して DOM 出現順にジャンプします。
* **読み込みスピナー・チラつき防止**: 50 KB 以上の非 PDF ファイル切替時は `.viewer-loading` を表示し、リロード時は `<head>` 同期スクリプトで `html.mv-restoring` / `html.mv-restoring-file-view` を付与して復元完了まで初期画面のチラつきを抑止します。

#### フォルダ内全文検索 (`#folderSearchModal`, `runFolderSearch`)
* 「ファイル」→「🔍 全文検索」（`Ctrl+Shift+F` / `Cmd+Shift+F`）で起動する 2 ペインモーダルです。
* **対象・クエリ・大容量スキャン上限**: テキストファイルのみ対象（`FS_BINARY_EXTS`、先頭 4 KB の NUL バイトを除外）。通常ファイルは `FS_CHUNK_SCAN_BYTES = 4 MB`、`.md` / `.markdown` は `FS_MD_MAX_SCAN_BYTES = 16 MB` まで（UTF-8 改行境界で安全に切断）をスキャンします。`parseFolderSearchQuery` によりファイル単位の **AND / OR（`OR` / `|`）/ フレーズ（`"..."`）/ 除外（`-語句`）** に対応します。
* **一部のみ検索モーダル (`openPartialFilesModal`)**: スキャン上限を超えたファイルがある場合、`#folderSearchStatus` にクリック可能な `⚠️ 一部のみ N` ボタン（`.fs-status-partial-link`）を表示し、クリックで `.fs-partial-modal-backdrop`（`z-index: 10030`）モーダルに未走査ありファイル一覧を提示します。一覧からクリックすると本体で開き、`state.virtualFindApi` / `runDocumentFind` へ検索語を引き継ぎます。
* **フィルタ・走査**: `FS_EXT_CATEGORIES` の 4 分類（ホバーで拡張子一覧表示）、階層別 `.gitignore` 評価（`compileGitignoreRules` / `isIgnoredByGitignore`、デフォルト ON）、大文字/小文字区別を `localStorage` に永続化し、6 並列ワーカープール（1 ファイル上限 200 件・合計 5,000 件・キャンセル対応）で走査します。
* **右ペイン簡易プレビュー**: コード行番号・一致強調に加え、`.md` / `.markdown` の `✨ プレビュー` / `📝 Raw表示` 切替に対応。図表ハイライト（`highlightDomMatches` / `highlightSvgTextElements` / `.fs-diagram-hit`）、Marp 発表者ノート（`.fs-marp-notes`、ヒット時自動展開）、見出し・Mermaid `dataset.fsRaw` 照合による高精度ジャンプに対応します。`FS_PREVIEW_EXCERPT_THRESHOLD = 2 MB` 超のファイルは該当行前後 `FS_PREVIEW_EXCERPT_RADIUS = 100` 行のみを抜粋プレビュー表示し、`↗ 本体で開く` 時は `_virtualNav.jumpLine()` 連携および `runDocumentFind` / `state.virtualFindApi` への検索語引き継ぎを実行します。

#### ドラッグ判定・キーボード操作・フォーカス移動
* `hasDragFiles(e)` で `dataTransfer.types` に `'Files'` が含まれる外部ドロップのみを受け付けます。
* `#fileList` フォーカス中は `←` / `→` でフォルダ開閉・階層移動を行い、Marp スライド送りをスキップします。
* 左ペインでファイル選択中に `→` / `Space` で右ペイン（`#contentArea`）へ移動し、右ペイン操作中に `Esc` で左ペインへ戻ります（入力欄フォーカス中・モーダル表示中・`body.file-view-mode` 中は無効）。

### 4.6 非同期競合制御

* `openFile(path)` 呼び出しごとに `state.openSeq` をインクリメントし、`await` 完了時にシーケンス番号を照合することで、連続切り替え時の古い描画結果による上書きを防いでいます。

### 4.7 自動更新ポーリング (`checkAutoReload`)

* `File System Access API` 経由の `state.dirHandle` および単体 `state.fileHandles` に対し、`document.hidden === false` の間 2.5 秒間隔および `visibilitychange` 復帰時に `lastModified` / `size` 差分を検査します。
* 追加・削除時は折りたたみ・スクロール位置を保ってツリーを再構築し、開いているファイルや参照画像の更新時は `openFile(path, { preserveViewState: true })` で状態を維持したまま再描画します。

### 4.8 Git / jj 履歴・差分ビューア (`dev/libs/git-reader.js`, `renderVcsDock`, `renderVcsDiffContent`)

#### バックエンド (`dev/libs/git-reader.js`)
* `window.MfGitReader`（`openRepo`, `computeLineDiff`, `parseCommitMessage`）として本体から分離しています。
* `DecompressionStream('deflate')` を用いて `.git/objects`（loose / packfile v2・`OFS_DELTA` / `REF_DELTA`）と `.git/HEAD` / `refs` / `packed-refs`（ブランチ・タグ・注釈付きタグ peel 含む）を完全オフラインで読み取ります。

#### UI・履歴・差分表示・ブランチ切替
* フォルダ選択時に `.git` / `.jj` を検出すると「表示モード ▾」に `🕒 履歴表示` を表示し、右ドック `#vcsDock`（リサイズ可、`--vcs-right-offset` で右下フローティングボタンを避ける制御付き）を開閉します。
* **機能一覧**: 「📄 このファイル」「📁 全体」切替、未コミット変更（`HEAD` との差分、テキストの CRLF/LF 差のみの場合は変更なし扱い）、コミット一覧（`## 会話ログ要約` 構造化バッジ・ブランチ/タグピル表示）、`👁️ この時点を表示`（仮想 `File` 経由）、`⚖️ 差分表示 ▾`（最新との差分・相対コミット指定・Split / Unified・画像並置比較）、およびヘッダーバッジからの他ブランチ／タグ参照切替（`HEAD` 維持）を提供します。
* **差分ハイライト・URL 復元・自動更新**: 比較元（`.active-diff-old`）と比較先（`.active-diff-new`）を色分け表示し、URL ハッシュ `#file=...&vcs=diff&old=...&new=...&diffMode=...` でリロード・`popstate` 復元に対応します。`checkAutoReload()` で `.git/HEAD` や参照先 ref の更新を検知すると `invalidateCache()` のうえ自動再描画します。

### 4.9 印刷レイアウト (`@media print`, `prepareForPrintSync`, `preparePrintHeader`, `syncPrintPageStyle`, `mountPrintMarpDeck`)

* **トリガーと UI 整理**: `Ctrl+P` / `Cmd+P`（`beforeprint` / `afterprint`）に加え、MD / Marp 表示時のみ「表示モード ▾」内に `🖨️ PDF / 印刷` を配置します（Raw 時は `disabled`、右上 `⋯` には非配置）。印刷時は UI クロームを非表示化します。
* **通常 Markdown 印刷**: `syncPrintPageStyle('md-doc')` で `@page { size: A4 portrait; margin: 6mm; }` を適用し、デフォルトで `.print-doc-header` を非表示化（フロントマター `print_header: false` 時は `preparePrintHeader()` でブラウザ標準ヘッダー・フッターも消去）。`.md-body` に `box-decoration-break: clone` と余白を適用し、`.md-body pre code` の背景を `transparent` に保ってコードブロック色分けを維持します。`.md-alert`・`.card`・`tr` は `break-inside: avoid`、`.page-break` は `break-before: page` として機能します。
* **Marp スライド印刷**:
  * 1 枚表示時は `mountPrintMarpDeck()` で全スライドを含む `.print-marp-deck` を生成し、`runMermaidSerialized()`（またはサムネイルからの `syncRenderedMermaidFromThumbnails()`）で Mermaid を SVG 描画します。
  * `syncPrintPageStyle('marp-single')` により `@page { size: 254mm 142.875mm; margin: 0; }` を適用し、`100vw × calc(100vh - 0.5px)` で 1 ページ 1 枚全面フィットさせます（`:not(:last-child)` のみ `break-after: page` を指定し末尾白紙ページを防止）。
  * 一覧表示（`.slide-deck-grid`）の印刷時は 2 列のハンドアウトレイアウトになります。

### 4.10 設定ファイルビューア (`parse*WithComments`, `buildConfigContainer`, `renderConfigView`)

* **対応形式とコメント保持パーサ**: `.ini` / `.toml` / `.yaml` / `.yml` / `.env` / `.env.*` / `.properties` をテーブルビューとして描画し、直前・インラインコメントを紐づけます（構文エラーは `.config-error-banner` に最大 10 件表示してスキップ描画）。
  * **INI**: `[section]`、`=` / `:`、`;` / `#` コメント、型推論。
  * **TOML**: `[table]` / `[[array.of.tables]]`、ドット／クォートキー、複数行文字列、基数・`inf`/`nan`・日付時刻。
  * **YAML**: 複数ドキュメント（`---` / `...`、`Doc#N`）、ブロックスカラー（`|` / `>`）、複数行スカラー、フロー構文、アンカー／エイリアス（`&` / `*`）、マージキー（`<<:`）、YAML 1.2 標準タグおよびカスタムタグ。
  * **.env / .properties**: `export `・複数行クォート（`.env`）、`!` コメント・空白区切り・末尾 `\` 行継続・`\uXXXX`（`.properties`）。
* **UI・機密値マスク (`isSensitiveConfigEntry`)**: セクション折りたたみ、配列テーブルの表形式集約、型／タグバッジ、ツールバー（展開・折りたたみ・コメント・型・機密マスク・JSON コピー・幅 `240px` 絞り込み）、およびセル／行ダブルクリック詳細モーダルを提供します。`PASSWORD` / `SECRET` / `TOKEN` / `API_KEY` 等の機密項目はデフォルトでマスク（`••••••••`）し、マスク中は検索値一致から除外、`📋 JSONコピー` では `"[MASKED]"` を出力します。Raw 表示・2 画面比較対応。

### 4.11 HTML / XML DOM ビューア (`parseDomDocument`, `buildDomContainer`, `renderDomView`)

* **安全な静的パース**: `.html` / `.htm` / `.xhtml` / `.xml` / `.xsl` / `.xslt` を対象に、`<script>` を実行しない静的 DOM ツリーとして描画します。`.xml` / `.xhtml` / `.xsl` / `.xslt` は `DOMParser('application/xml')`、HTML は `<html>` / `<!DOCTYPE>` の有無に応じて `DOMParser('text/html')` または `createHTMLDocument` + `<template>.innerHTML` で処理します。
* **ツリー・検索・インスペクタ**: `CHUNK_SIZE = 200` 件単位で遅延・チャンク描画し、行クリック開閉時は `overflow-anchor: none` と Y 座標差分補正でスクロールずれを防止します。**テキスト / CSS セレクタ / XPath** の 3 モード検索、展開・折りたたみ・属性省略・コメント表示・整形コピー、`CSS:` / `XPath:` パスバー、および右側の詳細インスペクタ（`.dom-inspector`、比較表示時は自動折りたたみ／右ペイン非表示）を備え、Raw 表示・2 画面比較（スクロール同期）に対応します。

### 4.12 スタイルシートプレビュー (`parseStylesheet`, `buildStyleContainer`, `renderStyleView`)

* **解析・変数解決・コメント**: `.css` / `.scss` / `.less` を対象に、コメント・アットルール・セレクタ・変数定義（`--*` / `$*` / `@*`）を解析します。`resolveStyleValue()` で最大 12 段階の連鎖変数を解決し、7 行以上のコメントは折りたたみカード化します。
* **カラーパレット・WCAG 対比 (`parseCssColorToRgba`, `calcWcagContrast`)**: 色リテラルを集約し、「元の表記 / HEX / RGB / HSL」変換コピー、使用回数／出現行／色相順ソート、白・暗背景および任意背景色指定による WCAG 2.1 対比試算、ルール一覧ジャンプ（`🔍`）を提供します。
* **未使用変数・重複宣言・詳細度・参照連携**: `collectStyleVarRefs()` で未使用変数を `.is-unused-var` 強調し、`markDuplicateDeclarations()` で同一ルール内重複をハイライトします。ネスト展開に基づく `(a,b,c)` 詳細度バッジ、`gradient`/`box-shadow`/`border-radius` プレビュー、`@import` / `@use` / `@forward` の `state.files` 照合連携（`👁️ プレビュー` / `↗ 開く`）、およびクイックフィルタを備え、2 画面比較・Raw 表示でもそのまま動作します。

### 4.13 Diff / Patch ビューア (`parseUnifiedDiff`, `buildDiffContainer`, `renderDiffView`)

* `.diff` / `.patch` の Unified Diff をファイル単位・ハンク単位で解析し、`Split`（左右 50% / 50% 均等幅固定・折り返し OFF 時は各セル独立横スクロール）と `Unified` を切り替えられます。ファイル別折りたたみ・ジャンプ・Raw 表示・比較表示に対応します。

### 4.14 ログビューア (`parseLogLines`, `buildLogContainer`, `buildVirtualLogContainer`, `renderLogFile`)

* `.log` のタイムスタンプ（ISO 8601 / syslog / Apache 等）、レベル（`ERROR` / `WARN` / `INFO` / `DEBUG`）、連続スタックトレースを解析します。`LOG_FULL_LOAD_LIMIT = 2 MB` 以下は 500 行単位のチャンク描画、2 MB 超は `createVirtualFileSession()` ＋ `buildVirtualLogContainer()`（`ROW_H = 24px`, `MAX_VIRTUAL_H = 400000`）による仮想スクロールへ自動切り替えします。レベル別件数ピル絞り込み、キーワードフィルタ（2 MB 超は `Enter` 確定の全行チャンク走査・上限 5,000 件）、`state.virtualFindApi` によるドキュメント内検索、スタックトレース折りたたみ、折り返し、Raw 表示・比較表示に対応します。

## 5. リモートコンテナ／ローカル HTTP ブリッジ連携 (`server/mf-server.py`, `dev/libs/server-bridge.js`)

多段 SSH＋リモートコンテナ環境など `File System Access API` が使えない環境向けに、`viewer.html` 本体にサーバー通信コードを含めない配信時注入アーキテクチャを採用しています。

### 5.1 配信時注入アーキテクチャ
* **`viewer.html` 側**: `mf:mount-dir-handle` / `mf:mount-files` / `mf:set-base-title` / `mf:open-virtual-file` の汎用カスタムイベント受け口のみを配置し、単体利用（`file://`）時は完全オフラインで動作します。
* **`server/mf-server.py`**（Python 3.7+ 標準ライブラリ `ThreadingHTTPServer` のみ、`--name` 必須）: `viewer.html` 配信時のみ `</body>` 直前に `<script src="/mf-server-bridge.js?token=..."></script>` を注入します。`/api/health` で `hasGuide` を返し、ワークスペース内にない場合も親ディレクトリ配下の `samples/01_guide.md` が辿れる場合は `/api/guide` から配信します。
* **`dev/libs/server-bridge.js`**: `--name` をヘッダーおよびタブタイトルへ反映し、「📁 フォルダを開く」「📄 ファイルを開く」を `/api/browse` ピッカーへ差し替え、`/api/tree`・`/api/file`（`?head=` 遅延読み込み対応）・`/api/vcs/*` をラップした仮想 `DirHandle` を生成します。

### 5.2 セキュリティ設計
* `127.0.0.1` 限定バインド、起動ごとのランダムトークン検証（`X-MF-Token` / `?token=`）、`Host` / `Origin` ヘッダ検証、`os.path.realpath` によるパストラバーサル防止、完全読み取り専用（`GET` のみ）、および `.git/` 公開対象のホワイトリスト制限（`HEAD`, `refs/`, `packed-refs`, `objects/` のみ）を実施しています。

### 5.3 今後の拡張候補
* Windows 標準の PowerShell（`System.Net.HttpListener`）を用いた同等サーバー（`mf-serve.ps1`）の追加。
* サーバー側で `jj` / `git` CLI を直接実行することによる非 colocate `.jj` リポジトリの履歴表示対応。
