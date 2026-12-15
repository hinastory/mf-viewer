# MF Viewer 技術仕様書 (`spec.md`)

本書は、`viewer.html` の内部構造、組み込みライブラリ、状態管理、および各フォーマットのレンダリング仕様をまとめた開発者向けドキュメントです。

## 1. アーキテクチャ概要

`viewer.html` は外部CDNやバックエンドサーバーに依存しない **単一HTMLファイル（Self-Contained Single File）** として構成されています。

```mermaid
flowchart TB
    Input[Local File / Directory<br/>File System Access API / Drag & Drop] --> Loader[loadFileEntries]
    Loader --> Tree[Sidebar Explorer Tree]
    Loader --> Router[openFile Dispatcher]
    Router --> MD[Markdown / Marp<br/>Marked + Mermaid + MathJax + hljs]
    Router --> CSV[CSV / TSV / Data Package<br/>PapaParse + Virtual Scroll]
    Router --> JSON[JSON / JSONL<br/>Lazy Tree & Virtual Table]
    Router --> CONFIG[Config<br/>INI / TOML / YAML]
    Router --> DOM[HTML / XML<br/>DOMParser + Tree & Inspector]
    Router --> STYLE[Stylesheet<br/>CSS / SCSS / LESS]
    Router --> DIFF[Diff / Patch / Log<br/>Split & Unified / Level Filter]
    Router --> CODE[Code / Text<br/>highlight.js + Dockerfile Custom]
    Router --> MEDIA[Images / PDF<br/>Blob URL + Native Renderer]
    State[(Browser Storage<br/>localStorage + IndexedDB)] -.-> Input
    State -.-> Tree
```

### 設計原則

* **完全オフライン動作**: すべてのJavaScriptライブラリおよびCSSは `<script>` / `<style>` としてHTML内にインライン埋め込みされています。
* **CSPによる外部通信の強制遮断**: `dev/src/template.html` に `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob: https: http:; font-src data:; frame-src blob: data:; object-src blob: data:; connect-src 'none'; base-uri 'none'; form-action 'none';">` を設定し、スクリプトからの外部通信（`fetch` / `XHR` / `WebSocket` 等）および外部スクリプト・外部CSS・外部フォントの読み込みをブラウザレベルで強制禁止しています（利便性のため `img-src` のみ `https: http:` を許可）。`server/mf-server.py` 経由の配信時のみ、サーバー側で `script-src 'self' 'unsafe-inline'`・`connect-src 'self'` へ書き換えてローカルブリッジ通信を許可します。
* **外部通信ゼロ（ファイル処理）**: ローカルファイルは `File` API / `ArrayBuffer` / `URL.createObjectURL()` を用いてブラウザメモリ上のみで処理されます。
* **セキュリティ分離**: HTML / XML ファイルは `DOMParser` および `<template>` を用いてスクリプトを実行せずに静的DOMツリーとして解析・表示し、Markdown / Marp の出力も `sanitizeRenderedHtml()`（`DOMParser` 解析・`<script>`/`<iframe>`/`<foreignObject>`/`animate`/`on*`/`ping` 属性/`javascript:` URL・`position: fixed` 除去）を通して XSS や UI 偽装を遮断しています。さらに、`meta.css` / `meta.style` / Marp テーマ CSS もすべて `sanitizeCssText()` + `scopeDocumentCss()` により `@import` 除去と `@scope (.md-body)` / `@scope (.marp-slide)` への閉じ込めを行い、ビューア UI へのスタイル干渉を防止しています。

## 2. 組み込みライブラリ一覧

ビルドスクリプト（`dev/build_viewer.py`）により、以下のライブラリが `</script>` エスケープ処理を経てインライン展開されています。

| ライブラリ | 用途 | 備考 |
| :--- | :--- | :--- |
| **Marked** | Markdown → HTML 変換 | GFM有効。カスタムレンダラでMermaidと相対パス画像を処理 |
| **Mermaid (v11)** | ダイアグラムSVG描画 | `startOnLoad: false`、`securityLevel: 'strict'` で動的実行 |
| **MathJax (v3 `tex-svg.js`)** | LaTeX数式レンダリング | 外部フォントファイル不要のSVG出力（`fontCache: 'none'`） |
| **PapaParse (v5)** | CSV / TSV パース・CSV出力 | 自動区切り判定、RFC 4180準拠の `Papa.unparse` を行コピーに使用 |
| **highlight.js (v11)** | コードハイライト | `github-dark` スタイル同梱。ライトモード時の `.code-viewer` は `var(--surface)` 背景＋GitHub Light 相当の配色（`:root:not([data-theme="dark"]) .code-viewer`）へ自動切替し、ダークモードおよび MD 内コードブロックは `#0d1117` を維持（Markdown/Mermaid/CSV Rawおよびバンドル非収録の `Dockerfile` は専用軽量ハイライターで補完） |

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
| **`localStorage`** | `mv_sidebar_width` | 左ペインの幅（px文字列） |
| **`localStorage`** | `mv_last_file` | 最後に開いたファイルの相対パス |
| **`localStorage`** | `mv_last_dir_name` | 最後に開いたフォルダ名 |
| **`localStorage`** | `mv_recent_items` | 最近開いた項目（最大10件）のメタデータ配列（JSON） |
| **`localStorage`** | `mv_favorite_items` | お気に入りフォルダのメタデータ配列（JSON） |
| **`localStorage`** | `mv_auto_reload` | 自動更新機能の ON/OFF（`'true'` / `'false'`） |
| **`localStorage`** | `mv_show_outline` | アウトラインパネルの開閉状態（`'true'` / `'false'`） |
| **`localStorage`** | `mv_outline_width` | アウトラインパネルの幅（px文字列） |
| **`localStorage`** | `mv_sec_<key>` | ナビゲーション各セクション（`outline`, `anchor`, `rel`, `ext`）の開閉状態 |
| **`localStorage`** | `mv_file_view_mode` | 「📄 ファイル表示」モードの ON/OFF（`'true'` / `'false'`） |
| **`localStorage`** | `mv_presentation_mode` | 「📽️ プレゼン表示」モードの ON/OFF（`'true'` / `'false'`） |
| **`localStorage`** | `mv_split_compare` | 「⚖️ 比較表示」モードの ON/OFF（`'true'` / `'false'`） |
| **`localStorage`** | `mv_show_raw` | 「📝 Raw表示」モードの ON/OFF（`'true'` / `'false'`） |
| **`localStorage`** | `mv_slide_grid` | Marp「🗂️ 一覧表示」モードの ON/OFF（`'true'` / `'false'`） |
| **`localStorage`** | `mv_mini_preview` | Marpアウトライン「🖼️ ミニプレビュー」表示の ON/OFF（`'true'` / `'false'`、初期値 ON） |
| **`localStorage`** | `mv_code_wrap` | 「↩️ 折り返し」の ON/OFF（`'true'` / `'false'`） |
| **`localStorage`** | `mv_compare_ratio` | 「⚖️ 比較表示」時の左ペイン幅比率（`20`〜`80`%） |
| **`localStorage`** | `mv_pane_weights` | アウトライン・左メインペイン・比較右ペインの横幅比率 `{ outline, mainLeft, compareRight }`（JSON） |
| **`localStorage`** | `mv_last_compare` | 2画面ファイル比較の右ペイン表示対象ファイルパス |
| **`localStorage`** | `mv_fs_gitignore` | 全文検索の「.gitignore に従う」ON/OFF（初期値 ON） |
| **`localStorage`** | `mv_fs_case` | 全文検索の「Aa 大文字/小文字を区別」ON/OFF |
| **`localStorage`** | `mv_fs_cat_doc` | 全文検索「ドキュメント / 設定」カテゴリ ON/OFF（初期値 ON） |
| **`localStorage`** | `mv_fs_cat_render` | 全文検索「レンダリング用」カテゴリ ON/OFF（初期値 ON） |
| **`localStorage`** | `mv_fs_cat_data` | 全文検索「データ」カテゴリ ON/OFF（初期値 ON） |
| **`localStorage`** | `mv_fs_cat_lang` | 全文検索「言語」カテゴリ ON/OFF（初期値 ON） |
| **`localStorage`** | `mv_fs_left_w` | 全文検索モーダル左ペイン幅比率（`%`文字列） |
| **`localStorage`** | `mv_show_all_files` | 「👁️ 全ファイル表示」の ON/OFF（`'true'` / `'false'`） |
| **`localStorage`** | `mv_dom_inspector_width` | HTML / XML DOMビューア右インスペクタパネルの幅（px文字列） |
| **`localStorage`** | `mv_vcs_width` | 履歴パネル（`#vcsDock`）の幅（px文字列） |
| **`localStorage`** | `mv_vcs_open` | 履歴パネル（`#vcsDock`）の開閉状態（`'true'` / `'false'`） |
| **`localStorage`** | `mv_pinned_files_by_folder` | 開いたフォルダ（`dir:<folderName>`）ごとのピン留めファイル相対パス配列（JSON） |
| **`IndexedDB`** | DB: `multi_viewer_db` / Store: `handles` | `lastDir`、`guideDir`（ガイドフォルダキャッシュ）、および `dir:<name>` / `file:<name>` をキーとした `FileSystemHandle` / `File` オブジェクト |

## 4. フォーマット別レンダリング仕様

### 4.1 Markdown / Marp (`renderMarkdownFile`)

* **Marp自動判定**: `parseFrontmatter` で先頭YAMLを解析し、`marp: true` が設定されている場合のみスライドモードで描画します。
* **プレビュー / Raw表示切替**: `state.mdShowRaw` により `✨ プレビュー` と `📝 Raw表示` を切り替えられます。Raw表示時は `highlightMarkdownText` によりYAMLフロントマター・コメント・見出し・リスト・数式・リンク・コードフェンス（`mermaid` ブロックを含む）を行単位のHTMLスパン整合を保って（`splitHighlightedLines`）色分けします。
* **ナビゲーション／アウトラインパネル (`outlineDock`)**: メイン領域左側に配置し、初期幅はファイルパネルと同じ `280px`（`mv_outline_width` 保存値優先、狭幅画面でのみ比例縮小）で、CSS変数 `--outline-w` と幅トランジションにより右側上部の `‹` / `›` ボタンでアニメーション開閉します（`outlineResizer` で幅変更可能）。Markdown では `h1`〜`h4` を折りたたみ可能な階層ツリーとして抽出しスクロール連動ハイライト（最下部から 4px 以内に達した際は末尾見出しをアクティブ化）を行い、Marp では各スライドのページ番号（`.outline-slide-num.is-page`）を付したタイトル一覧（`mv_mini_preview` 有効時は `960×540` の縮小サムネイル付き）からスライド遷移・グリッドスクロールを実行します。さらに `appendLinkSections` により内部ジャンプ（`#anchor`）・相対リンク・外部リンクをセクション別（開閉状態を `mv_sec_*` に保存）に一覧表示します。
* **外部リンク表示と配色**: `finalizeDiagramsAndMath` で `http://` / `https://` のテキストリンクに `ext-link` クラスを付与し、CSS `::after`（`currentColor` に追従する SVG マスク）で外部リンクアイコンを表示します。また `.md-body a` およびダーク系 Marp スライド内のリンク色をテーマ変数（`var(--accent)` / `#60a5fa`）に統一し、ダークモードでの視認性を確保しています。
* **リンク遷移・簡易プレビューモーダル・履歴復元 (`navigateToHref`, `openPresPreviewModal`, `openExternalHref`, `saveScrollStateToHistory`, `popstate`)**:
  * **相対リンク（通常表示・プレゼン表示共通）**: `#anchor`、`file.md`、`file.md#anchor` の相対リンクを `resolveLinkTarget(rawHref, basePath)` で解決し、`openPresPreviewModal()` により `#presPreviewModal` で簡易プレビューを表示します。見出しアンカー（`#anchor`）付きの場合はプレビュー描画後にモーダル内の該当見出しへ自動スクロールし、パス表示は `decodeURIComponent` で日本語アンカーも読みやすくデコード表示します。Marp 資料（`meta.marp === 'true'`）では `loadMarpThemeCss()`・`meta.style` を専用 `<style>`（`presPreviewStyleEl`）へ読み込み（表示中は背景側の `state.customStyleEl` を一時無効化し、閉じる際に復元）、`splitMarpSlides()` と `buildSlideElement()` による 16:9 スライドカード（`.pres-preview-slide-grid`）で描画します。通常 Markdown・Mermaid・画像/SVG・PDF・CSV/TSV（先頭 50 行）・JSON/コード（先頭 300 行 / 60 KB）にも対応し、モーダル内の相対リンククリックでもモーダル内で続けてプレビューを切り替えます。
  * **「📄 ファイルを表示」遷移と履歴復元**: モーダル内の `#presPreviewOpenBtn` 押下時は、プレゼン表示中であれば `saveScrollStateToHistory()` で現在状態を保存してから `exitPresentationMode()` を実行し、`openFile(path, { anchor, skipPreSaveScroll: wasPres })` でファイルモード（`fileViewMode`）へ遷移します。`history.state`（`saveScrollStateToHistory` / `updateViewerHistory` / `syncMarpSlideHistory`）には `scrollTop` / `csvScrollTop` / `slideIndex` / `slideGrid` に加えて `presentationMode` と `fileViewMode` を保持し、`popstate` 時に元のプレゼン表示（比較表示の解除・スライド番号・UI・スケーリング）またはファイル表示へ復元します（ブラウザ仕様により `popstate` 時は OS フルスクリーン `requestFullscreen` が自動復帰しない場合があるため、ウィンドウ内プレゼン表示で復元します）。
  * **外部リンク (`openExternalHref`)**: `state.presentationMode` が有効かつ `http:` / `https:` の場合は画面サイズに応じた中央配置の独立ウィンドウ（`popup=yes`）で開き、通常表示時および `mailto:` / `tel:` は従来どおり `window.open(..., '_blank', 'noopener,noreferrer')` で開きます。
* **Markdown スクロール・先頭復帰UI**: 通常 Markdown プレビュー時は `Space` / `↓` / `Backspace` / `↑`（`Shift+Space`）で `#contentArea` を `clientHeight * 0.85` 単位で滑らかにスクロールし、`scrollTop > 240` で右下にフローティングボタン `#scrollTopBtn`（`scrollTo({ top: 0, behavior: 'smooth' })`）を表示します。
* **通常 Markdown スタイル拡張 (`preprocessFencedDivs`, `enhanceRenderedMarkdownHtml`, `loadDocumentCssFiles`, `scopeDocumentCss`)**:
  * **カスタム CSS 読み込み**: フロントマターの `css:`（単一文字列または YAML 配列、相対／絶対パス対応）から CSS を読み込み、`scopeDocumentCss()` で `@scope (.md-body)` にラップして `state.docStyleEl` へ適用します。
  * **GitHub Alerts / Fenced Divs**: `> [!NOTE|TIP|IMPORTANT|WARNING|CAUTION]` を `.md-alert`（アイコン・タイトル付きコールアウト）へ変換し、`:::` ブロック（`::: note [タイトル]` や `::: {.class #id}`、ネスト対応）を `<div class="...">` へ前処理変換します。
  * **Pandoc 風属性・ユーティリティクラス**: 画像 `![alt](url){width=... height=... .class #id}`、見出し・段落末尾 `{.class #id}`、インライン `[text]{.class #id}` を解析して属性付与します。組み込みユーティリティとして `.center`, `.highlight`, `.lead`, `.card`, `.page-break` を提供します。
* **UI モーション・起点展開アニメーション**: `#presPreviewModal` と `#mediaLightboxModal` は `getLinkOriginPoint()` で取得したクリック要素の座標を起点として `transform` で展開・収納し、`.pres-exit-menu`・`.pres-tool-menu`・`.dropdown-menu`・`.vcs-ref-popover`・`.modal-card`・`.drop-overlay` にもフェード／スライドを適用しています（`prefers-reduced-motion: reduce` 時は抑止）。
* **プレゼン表示モード (`body.presentation-mode`)**: Markdown / Marp の「表示モード ▾」メニューの「📽️ プレゼン表示」から移行します（Raw表示・一覧表示・比較表示中だった場合は自動で解除）。ブラウザの Fullscreen API（`requestFullscreen` / `webkitRequestFullscreen`）で全画面化し、`fullscreenchange` で `Esc` 解除と連動します。`header.topbar`・`aside.sidebar`・`.subbar`・`.scroll-top-btn`・`.slide-deck-title`・`.slide-controls` を非表示にし、スライドは `960×540` 基準のまま `updatePresentationSlideScale()` による `transform: scale(...)` で画面サイズに合わせて比例スケーリングします。左下のツールボタン `#presToolBtn`（`#presToolMenu`）から `laser` / `pen`（7色パレット対応）/ `highlighter`（`#ffff00` 固定・`globalAlpha = 0.88`・`mix-blend-mode: multiply` による専用下層キャンバス `.pres-hl-canvas` / `#presFixedHlCanvas` 描画）/ `eraser` / スライド・画面単位の描画消去（`state.presAnnotations`）を切り替えられ、`#presLaserDot` もツールに応じたポインタ形状（赤レーザー／選択色丸／細長黄色長方形）へ変化します。左下の戻るボタン `#presExitBtn` 押下時は誤操作防止の確認メニュー `#presExitMenu`（「🚪 プレゼンを終了」`#presExitConfirmBtn`）を表示し、選択または `Esc` キーで解除して `file-view-mode` へ移行します。
* **比較表示モード (`wrapCompareWithRaw`, `restoreOrMountCompareRightPane`, `state.splitCompare`, `state.compareTargetPath`)**: Raw表示を持つ形式（Markdown / Marp / Mermaid / CSV・TSV / JSON・JSONL / INI・TOML・YAML / SVG）で「表示モード ▾」メニューの「⚖️ 比較表示」から左にプレビュー・右に Raw ソース（`renderCodeView(..., false, rightPane)`）を並べて表示できるほか、左ペインファイル行のホバーボタン `.tree-compare-btn`（`◫`）または比較パネル内の「📄 別のファイルを選ぶ...」（`#comparePickModal`）から別ファイルを右ペインへ並べて比較（2画面ファイル比較）できます。右ペインは「左＝主役・右＝並べて見る場所」の方針で動作し、左ペインのクリック・アウトライン・ドキュメント内検索（`#findBar`）・VCS履歴は常に左ペインに紐づきます。右ペインヘッダー（`.compare-right-header`）ではファイル名・種別アイコン、`📝 Raw` / `✨ プレビュー` 切替、`📄 別のファイルを選ぶ...`、`⇄ 入替`（左右ファイル入替）、`✕`（閉じる）を提供し、Markdown / Marp（独立スライド送り・カスタムテーマ対応）/ Mermaid / CSV・TSV（最大500行の軽量テーブルプレビュー）/ JSON・JSONL / INI・TOML・YAML / 画像 / PDF / コード・テキストに対応しています。`.compare-pane-right` と `.compare-resizer` は CSS 変数 `--cmp-right-w` により右端から `0.22s` でスライド開閉し、`.compare-right-body:has(> .code-viewer)` で `.code-viewer-wrap` の高さをペイン内に制約（`overflow: auto`）することで横スクロールバーを常にビューポート下端に表示します。本体の比較表示・Raw表示切り替え時は `captureContentScrollState()` / `restoreContentScrollState()` により閲覧中のスクロール位置・比率を維持し、右ペインも `restoreOrMountCompareRightPane()` により DOM とスクロール位置を維持します（`📽️ プレゼン表示` 突入時は比較解除）。URLハッシュ `#file=...&compare=...` と `localStorage`（`mv_last_compare`, `mv_compare_ratio`, `mv_pane_weights`）によりリロード・ブックマーク・戻る／進むでも状態を維持します（自動更新で右ペインファイルが更新・削除された場合は追従更新・解除）。また、`.sidebar`（左ペイン）と `.vcs-dock`（履歴パネル）は固定幅とし、アウトライン・左メインペイン・比較右ペインの 3 領域は `applyProportionalPaneWidths()` によりペイン開閉時やリサイズ時も横幅比率を保ちます（`.compare-resizer` / `.outline-resizer` ドラッグで `mv_pane_weights` と `mv_compare_ratio` を更新）。Raw比較時はMarp 1枚表示なら `getMarpSlideStartLines()` で該当スライド開始行へスクロール、その他形式では左右スクロール比率を連動させます。左ペイン狭幅時は `.marp-slide-frame` と `updatePresentationSlideScale()` により `480px` を下限として比例縮小し、それ以下では横スクロールでレイアウト崩れを防止します。
* **数式保護・日本語強調救済 (`protectMathAndMermaid`, `rescueCjkBold`)**: Markedによる `_` や `*` の誤解釈を防ぐため、コードブロック・インラインコードを退避した上で、`rescueCjkBold()` により CommonMark の flanking delimiter 制約で解釈されない日本語句読点・括弧（`「...」`、`（...）` 等）隣接の `**...**` を `<strong>` へ事前変換（救済）し、さらに `$...$` / `$$...$$` を `@@MATH_n@@` プレースホルダーに置換した上で HTML 変換後に復元して `MathJax.typesetPromise()` を実行します。
* **Marp機能サポート**:
  * `\n---\n`（コードブロック外）によるスライド分割（`splitMarpSlides`）。
  * カスタムテーマ自動読み込み（`loadMarpThemeCss`）：`theme` 指定時、ロード済みフォルダ内の `/* @theme <name> */` または `<name>.css` を自動検出・変換適用（単一スライド遷移時は `<style>`・サブバー・アウトラインを再利用しチラつきを防止）。
  * 1枚表示レイアウト：上部にプレゼンタイトル（`.slide-deck-title`）、下部にページネーション（`⏮ 先頭` / `◀ 前へ` / `次へ ▶` / `最後 ⏭`）を配置し、`updatePresentationSlideScale()` により `.marp-slide-frame` の `maxWidth = 'none'` を指定した上で、表示領域の90%幅（`paneW * 0.9`）と利用可能な高さ（`availH`）の両方に収まるよう `960×540` 比率でスケーリング（スクロールバー抑止）します。キーボード・マウスホイール上下によるページ送りに対応。
  * **はみ出し検知と警告表示 (`measureMarpSlideOverflow`, `updateMarpOverflowIndicators`)**: `marpOverflowTimer` により描画・フォント適用後に `.marp-inner` 自身の `scrollHeight - clientHeight > 2` および `scrollWidth - clientWidth > 2` を計測します（`<pre>` / `.hljs` 等の内部スクロールは対象外）。超過時はスライド右上に `⚠ はみ出し` バッジ・アンバー枠・下部グラデーションを表示し（プレゼン表示・印刷・サムネイルでは非表示）、左アウトラインの該当スライド（ミニプレビュー・テキスト両対応）およびサブバー `#marpOverflowBadge`（クリックで次のはみ出しスライドへジャンプ）を同期更新します。
  * 埋め込みMermaid図・画像のクリック拡大表示：`openMediaLightboxForMermaid()` / `openMediaLightboxForImg()` により横長モーダル（`#mediaLightboxModal`）を開き、`initPanZoomStage(..., { allowUpscaleFit: true })` で小さい図・画像も画面に合わせて拡大表示・パンズームできます（プレゼンモードの描画ツール使用時は無効化）。また Mermaid の SVG 描画は `runMermaidSerialized()`（`mermaidRenderQueue`）で直列実行して競合を防止しています。
  * 一覧グリッド表示（`.slide-deck-grid`）は中央寄せ（`margin: 0 auto`）のグリッド内で `.slide-grid-card` / `.slide-grid-stage` により `960×540` スライドをカード幅に合わせて比例縮小（`ResizeObserver` 連動）し、縦スクロールバーや配置崩れを防止（カードクリックによる一覧解除は行わず、アウトラインクリックで該当カードへスクロール）。発表者ノートがあるスライドにはカード右下に `.slide-grid-notes-btn` を表示し、クリックで `#marpNotesPopup` をトグル開閉（再クリックで非表示、一覧表示時は右下フローティングボタン `#marpNotesBtn` を非表示）。
  * `theme` / `paginate` / `header` / `footer` / `style` フロントマターディレクティブ。
  * スポットディレクティブ（`<!-- _class: lead / invert -->`, `_class`, `_backgroundColor`, `_color`, `_header`, `_footer`, `_paginate`）および発表者ノート抽出。1枚表示時は右下の吹き出しボタン `#marpNotesBtn`（複数ノート時は件数バッジ `#marpNotesBadge` 表示）からモードレスウィンドウ `#marpNotesPopup` で表示し、スライド遷移に追従して内容を更新、`#marpNotesCloseBtn`（`✕`）で閉じられます。
  * 画像拡張構文（`![w:...]`, `![h:...]`, `![bg]`, `![bg left:N%]`, `![bg right:N%]`）と `state.blobUrls` による相対パス解決。

### 4.2 CSV / TSV 仮想スクロール (`drawCsvTable`)

* **DOM仮想化**: 行高を `ROW_H = 31px` に固定し、表示領域＋上下 `OVERSCAN = 15` 行のみを `#csvTbody` に描画します。上下の余白は `<tr class="csv-vspacer"><td colspan="..."><div style="height:...px"></div></td></tr>` で確保します。
* **初期高さ計測**: 初回描画直後に `requestAnimationFrame` と `ResizeObserver` で `wrap.clientHeight` を再計測し、表示可能行数を正確に反映します。
* **列指定フィルタとIME対応検索**: `state.csvSearchCols`（`null`=全列、または `Set` による複数列指定）に基づき行を絞り込み、対象列のセルのみを `<mark class="csv-hl">` でハイライトします。入力時は `refreshBodyOnly()` で `#csvTbody` と件数バッジのみを更新し、`compositionstart` / `compositionend` / `e.isComposing` で変換確定前の中断を防止しています。
* **列幅ドラッグ調整**: `state.csvColWidths` に各列の幅を保持し、`pointerdown` 時に `Math.ceil(rect.width) + 1` でサブピクセル誤差を防いで `<colgroup>` へ固定します。テーブル全体の幅は全列の合計ピクセル幅で管理し、`table-layout: fixed` による他列の引き伸ばしを防止しています（リサイズ後の誤ソートは `justResizedCol` で抑止）。
* **ドキュメント内検索連携 (`state.csvFindApi`)**: 仮想スクロール外の行も含めてメモリ上の `rows` 全セルを検索し、該当行・列へスクロールジャンプして `<mark class="find-hl">` および `.csv-find-current` で強調します。
* **詳細モーダル・印刷展開**: データセルのダブルクリックで `openCellModal`、行番号セル（`td.csv-rn`）のダブルクリックで `openRowModal`（テーブル表示＋`Papa.unparse` によるCSVコピー）を起動します。印刷時は `state.csvPrintApi`（`expandForPrint()` / `restoreAfterPrint()`）により先頭最大2,000行を一時展開します。
* **Raw表示 (`highlightCsvText`)**: `state.csvShowRaw` で `📝 Raw表示` へ切り替え可能。1行目ヘッダー（「1行目がヘッダー」チェック項目 `state.csvHasHeader` 連動で `.csv-header` ゴールド太字）、区切り文字（`.csv-delim` オレンジ太字）、複数行対応のクォート文字列、数値を色分け表示します。

### 4.3 Mermaid / JSON・JSONL / 画像ビューアと汎用コードビュー (`renderCodeView`, `initPanZoomStage`, `buildJsonContainer`)

* **Mermaid (`.mmd` / `.mermaid`)**: プレビュー時は `<svg>` の `viewBox` / 実寸法を取得して `initPanZoomStage` によるズーム・パン表示を行い、`state.mmdShowRaw` による Raw表示切替時は `highlightMermaidText` がキーワード・矢印演算子・文字列・数値・`%%` コメントをワンパストークナイズで色分けします。
* **画像ビューア (`renderImagePanZoom`)**: `<img>` の `naturalWidth` / `naturalHeight` を取得してサイズ表示し、`initPanZoomStage` により 10%〜800% のカーソル中心ホイールズーム・`PointerEvent` によるドラッグ移動・ダブルクリック切替を提供します。ズームバーの `-` / `+` ボタンはライト／ダーク両テーマで視認性を保つため `currentColor` 追従の SVG アイコンを使用しています。
* **JSON / JSONL (`renderJsonView`, `buildJsonContainer`, `buildJsonNode`)**:
  * **ツリー表示と大容量向け遅延 DOM 生成**: `depth >= 2` の折りたたみノードは展開時まで子要素の DOM 生成を遅延し（`_ensureChildren()`）、各階層は `CHUNK_SIZE = 200` 件単位のチャンク描画（`.json-more-row` の `+200 件を表示` / `すべて表示`）を行います。行全体のクリック（`e.detail > 1` 抑止＋ドラッグ判定）で開閉でき、値横のホバーボタンで JSONPath・値をコピーできるほか、ツールバーの「すべて展開」「すべて折りたたむ」「階層 1・2・3」「📋 整形コピー」および上部のクリックコピー対応 `JSONPath:` バーを備えています。
  * **ツリー絞り込み (`applyTreeFilter`, `jsonValMatchesNeedle`)**: キー・値・JSONPath（`$.〜`）のリアルタイム絞り込みに対応し、IME 変換確定前の中断を防止します。未生成のサブツリーは生データ走査（`jsonValMatchesNeedle`）で非該当枝をスキップし、一致枝のみを展開・ハイライトして、クリア時は絞り込み前の開閉状態（`savedCollapseMap`）へ復元します。
  * **テーブル表示 (`initJsonTable`, `renderVisibleTableRows`)**: 要素にオブジェクトを含む配列（`canTable`）では `🌳 ツリー` / `📊 テーブル` を切り替え可能で、JSONL（`isJsonl`）はデフォルトで `📊 テーブル` で開きます。CSV ビューアに準拠した仮想スクロール（`TABLE_ROW_H = 31`、`TABLE_OVERSCAN = 15`、`.csv-vspacer`、`ResizeObserver`、`rAF` スクロール間引き）、列クリックソート＋`✕ ソート解除`、列幅ドラッグリサイズ（ダブルクリックでリセット）、表示行範囲表示（`.json-visible-range`）、`#` 列ダブルクリックによる `openRowModal`、セルダブルクリックによる `openCellModal`、および印刷時展開（`state.csvPrintApi`、最大 2,000 行、`isRightPane: true` 時は非登録）を提供します。
  * **Raw表示**: `state.jsonRaw` による `📝 Raw表示` 切替時は `renderCodeView(text, 'json', false)` を呼び出し、`highlight.js` による色分けと行番号・コピー・折り返し・`✨ 整形表示` トグルを提供します。`onRedraw` / `afterMenu` オプションにより `datapackage.json` の `🧩 JSONソース` → `📝 Raw表示` からも `📊 シート表示` へ復帰できます。
* **汎用コードビュー (`renderCodeView`, `registerExtraHljsLanguages`, `highlightDockerfileText`)**: `highlight.js`（`extToLang` による明示マッピング＋`registerExtraHljsLanguages()` による 7 言語追加＋`HLJS_AUTO_LANGUAGES` 制限）によるシンタックスハイライト、行番号表示、コピー、折り返しトグルを提供します。`highlight.min.js` の標準バンドルに含まれない `Dockerfile` は専用の `highlightDockerfileText()` により命令・コメント・変数・文字列を色分けします。メイン画面の `.code-viewer`（ソースコード・TXT・各種 Raw 表示共通）は `max-width: 1280px; margin: 0 auto;` で中央寄せし、比較表示ペイン（`.compare-pane`）およびフォルダ全文検索プレビュー（`#folderSearchModal`）内では `max-width: none; margin: 0;` でペイン幅いっぱいに展開します。また、ライトモード時は `var(--surface)` 背景と GitHub Light 相当のトークン色へ自動的に切り替わります。

### 4.4 Frictionless Data Package (`renderDataPackageView`)

* ファイル名が `datapackage.json` で終わる場合、`resources` 配列から `.csv` / `.tsv` エントリを抽出し、下部にシートタブ（`.sheet-tabs-bar`）を備えたCSVビューとして表示します。`🧩 JSONソース` 切り替え時は `renderJsonView` へ `onRedraw` / `afterMenu` を渡して `📊 シート表示` 復帰ボタンを維持します。

### 4.5 左ペインツリー・サブバー・検索UI (`renderFileList`)

* **ヘッダー・タブタイトル・`⋯` 設定メニュー・ご利用ガイド・設定初期化・バージョン情報**: 画面左上にタブファビコンと同一の虫眼鏡SVGアイコンと `MF Viewer` タイトルを表示し（メニューバーにはバージョンを表示しません）、`updateDocumentTitle()` によりブラウザのタブタイトルへ開いているファイル名のみ（`ファイル名 - MF Viewer`、サーバーモード時は `dataset.mfBaseTitle` を反映）を表示します（過去時点・差分表示時も更新）。`header.topbar` には上からの光沢グラデーションと内側ハイライト（ライト／ダーク両テーマ対応）を適用し、`.brand` のすぐ右（`.topbar-center` 左寄せ）に「ファイル」ボタン（`#fileMenuBtn`、アイコン・`▾` なし、ドロップダウン `#fileDropdownMenu` も左端揃え）とピン留めショートカット領域（`#topbarPinsContainer`）を配置しています。トップバーの各ボタン（`#toggleSidebarBtn`・`#fileMenuBtn`・`#topbarMoreBtn`）およびサブバーの `#subbarMoreBtn` は通常時透明で、ホバー時とプルダウン開状態（`.open`）に控えめなハイライトを維持します。また `.dropdown-menu` と `.modal-card` 外枠には macOS 風のすりガラス効果（`backdrop-filter: blur(12px) saturate(185%)`）を適用し、モーダル内ペインは不透明を維持しています。左ペインは CSS変数 `--sidebar-w` と `.sidebar-inner` により `☰` トグル時に滑らかにスライド開閉し、各フォルダ内はファイル上位・サブフォルダ下位の順で整列します。右上の `⋯` 設定メニュー（`#topbarMoreMenu`）にはライト／ダークモード切替、「📖 ご利用ガイド」（`openGuide`: 開いているフォルダ内の `01_guide.md` を開くか、未開時は `#guidePromptModal` からフォルダ検証のうえ `guideDir` にキャッシュし、誤フォルダ時は `#guideErrorModal` を表示。サーバーモード時は `mf:open-virtual-file` 経由の `samples/01_guide.md` フォールバックに対応）、「🗑️ 設定の初期化」（`#resetSettingsModal` 確認後に `mv_*` の `localStorage` キーと `multi_viewer_db` IndexedDB を削除してリロード）、および「ℹ️ MF Viewerについて」（`#aboutModal`: 58×58 アイコン、`MF Viewer`、`Version <APP_VERSION>.YYYYMMDDhhmmss`、`Copyright © hinastory`、`OK` / `Copy` ボタンを表示）を配置しています。また、最近開いた項目で IndexedDB にハンドルが存在しない場合は `removeRecentItem` で履歴から自動削除します。
* **フォルダ別ファイルピン留め (`#pinFileBtn`, `#topbarPinsContainer`, `#pinMissingModal`)**: フォルダを開いている通常ファイル表示時（単体ファイル表示・仮想 VCS 時点表示時は非表示）に、サブバーのファイル名（`#currentPath`）横にピンボタン（`#pinFileBtn`）を表示します。未ピン時は横向き（`90deg`）、クリックで縦向き（`0deg`＋アクセント塗り）に切り替わり、トップバー「ファイル」の右横（`#topbarPinsContainer`）にファイル種別アイコン＋ファイル名のショートカットを追加します（横スクロール対応、最大幅 `180px`）。ショートカットの再クリックまたは `#pinFileBtn` 再クリックで解除でき、状態は `mv_pinned_files_by_folder`（`dir:<folderName>` キー）にフォルダ単位で保存されます。ショートカットのクリック時に該当ファイルが `state.files` に存在しない場合はピン留めから自動削除し、`#pinMissingModal`（「📌 ファイルが見つかりません」）を表示します。
* **全ファイル表示と未登録テキスト・拡張子なしファイルの2段階判定 (`isLikelyTextBytes`, `detectTextFormatFromContent`, `classifyFileEntry`)**: 「ファイル」→「👁️ 全ファイル表示」（`mv_show_all_files`）により、未対応・バイナリファイルおよび `.gitignore` 対象ファイル・フォルダを左ペインツリーへ薄グレー表示できます（OFF 時は非表示）。未登録拡張子や拡張子がないファイル・ドットファイル（`Dockerfile`, `Makefile`, `README`, `.editorconfig` 等）は、まず先頭バイト列からテキスト性（NUL文字や制御文字率）を判定し、続いて内容（シェバン、JSON、XML、HTML、INI 等）から形式を自動推定（該当しない場合は `txt` としてプレーンテキスト Raw 表示へフォールバック）し、`DOCKER` / `MAKE` 等の短縮バッジで表示します。未対応またはバイナリファイルを選択した場合は中央ペイン（および2画面比較の右ペイン）に案内カード（`.unsupported-state`、`max-width: 560px`、見出し「このファイル形式には対応していません」）を表示し、ドキュメント内検索・アウトライン・表示モードメニューを無効化または非表示にします。
* **サブバー3カラム構成と「表示モード ▾」メニュー・ドキュメント内検索・集中表示モード**: サブバー左側にはファイルパス（`fileViewMode` 時はファイル名のみ表示し `title` にフルパス保持）・種別バッジ・ピンボタン・`updateFileMeta()`（`formatModifiedTime` による変更日時・行数・`px` 解像度・`formatBytesHuman` による自動単位サイズを `.file-meta-badge` として個別表示、`.file-meta-info` と `#findBar` が重ならないレイアウト調整済み）を配置し、中央にはインライン検索バー（`#findBar`、`Ctrl+F` / `Cmd+F` フォーカス対応）、右側にはズーム操作と表示切替を集約した「表示モード ▾」メニュー（`#subbarMoreBtn` / `#subbarMoreMenu`、`.subbar-mode-btn`）を配置しています。`runDocumentFind` はテキストノード（`mark.find-hl`、SVG 内 `<foreignObject>` を含む）に加え、純粋な SVG `<text>` 要素を `highlightSvgTextElements()` で強調（`getBBox()` 座標による背面 `.svg-find-bg` 矩形＋文字色 `.svg-find-hit`、選択中は `.current` でオレンジ強調）し、さらに `mjx-container` や生ソースのみ一致した `.mermaid-wrap` / `<svg>` には `.find-diagram-hit` をフォールバック付与して DOM 出現順に順送りジャンプします。メニュー内の並び順は `📄 ファイル表示` → `🗂️ 一覧表示`（Marp） → `🖼️ ミニプレビュー`（Marp、初期値 ON） → `🕒 履歴表示`（VCS検出時） → `⚖️ 比較表示` → `📝 Raw表示` → `📽️ プレゼン表示` → 形式固有項目（`📋 コピー` / `↩️ 折り返し` / `1行目がヘッダー` / `文字コード` 等）で統一され、各グループ（`#subbarMoreTopItems`・`#subbarMoreFormatItems`）の項目間隔も `2px` の分離表示に統一されています。同一ファイル内で Raw 表示に切り替えた際も `🗂️ 一覧表示`・`🖼️ ミニプレビュー`・`1行目がヘッダー` を削除せず `disabled` 状態にしてメニュー項目の位置を固定しています。全トグル項目は `setMenuCheckBtnState()` により `✓` チェックマーク＋`.active` ハイライト（非チェック項目は左パディング `34px` で整列）を表示し、クリック時は `e.stopPropagation()` によりメニューを閉じず即時反映します（📽️ プレゼン表示を除く）。また `mv_split_compare`・`mv_show_raw`・`mv_slide_grid`・`mv_mini_preview`・`mv_code_wrap` はリロードおよび左ペインのファイル切替時も維持されます。50 KB 以上の非PDFファイル切り替え時は `.viewer-loading` スピナーを表示し、リロード時は `<head>` 内の同期スクリプトで `html.mv-restoring` / `html.mv-restoring-file-view`（`mv_file_view_mode` または `mv_presentation_mode` が `'true'` の場合）を付与して復元完了まで初期案内画面のチラつきを抑止します。
* **フォルダ内全文検索 (`#folderSearchModal`, `runFolderSearch`)**: 「ファイル」→「🔍 全文検索」（または `Ctrl+Shift+F` / `Cmd+Shift+F`）で起動する2ペインモーダルです。テキストファイルのみを対象とし（`FS_BINARY_EXTS`、先頭 4 KB の NUL バイト、`5 MB` 超を除外）、検索窓右端の入力クリアボタン（`#folderSearchClearBtn`）および `parseFolderSearchQuery` / `evaluateFolderSearchFileQuery` によるファイル単位の **AND（スペース）・OR（`OR` / `|`）・フレーズ（`"..."`）・除外（`-語句`）** 検索に対応しています。`FS_EXT_CATEGORIES` に基づく4分類（ドキュメント / 設定・レンダリング用・データ・言語、ホバーで主要拡張子ポップアップ表示）、ディレクトリ階層別の `.gitignore` 評価（`compileGitignoreRules` / `isIgnoredByGitignore`、否定 `!`・末尾 `/`・`**` 対応、デフォルトON）、および大文字/小文字区別を `localStorage` に永続化します。`6` 並列ワーカープール（1ファイル上限 200 件・合計上限 5,000 件、キャンセル番号 `seq` 対応）で走査し、右ペインではコード行番号・一致強調に加え `.md` / `.markdown` の `✨ プレビュー` / `📝 Raw表示` 切替に対応します。簡易プレビューでは `highlightDomMatches`（`<foreignObject>` 内を含む）・`highlightSvgTextElements`・`.fs-diagram-hit` による図表強調、Marp スライド下の折りたたみ式発表者ノート（`.fs-marp-notes`、ヒット時は自動展開＋黄色枠強調）を表示し、Marp 時は `getMarpSlideStartLines` による該当スライド（ノート側のみヒット時はノート内ハイライト）への直接スクロール、通常 Markdown 時は見出し／リスト種別ボーナス・相対位置スコア・`.mermaid-wrap` の `dataset.fsRaw` 照合による高精度ジャンプ、`#folderSearchPreviewBody.scrollTop` 直接計算による見切れ防止、および `↗ 本体で開く` による `openFile` + `runDocumentFind` 引き継ぎを実行します。
* **動的省略＋横スクロール同期**:
  1. `.measuring` クラスを一時付与して自然幅 `maxW = el.fileList.scrollWidth` を計測し、`.tree-scroll-spacer` を配置。
  2. `syncFileListMetrics()`（`scroll` および `ResizeObserver` で発火）により左右パディングを差し引いた内側幅 `--fl-cw` と `--fl-sl` を更新。
  3. `.tree-row` の幅を `calc(var(--fl-cw, 100%) + var(--fl-sl, 0px))`（上限 `max(var(--fl-cw, 100%), var(--fl-max, 100%))`）とし、ペインを広げた際も種別バッジが常に右端へ揃うようにしています。
* **ドラッグ判定の分離**: `hasDragFiles(e)` で `dataTransfer.types` に `'Files'` が含まれる外部ドロップのみ受け付け、ページ内画像等の誤ドラッグによるオーバーレイ表示を防いでいます。
* **キーボード操作隔離とペイン間フォーカス移動**: `#fileList`（`tabindex="0"`）がフォーカスされている間は `←` / `→` キーでフォルダ開閉・階層移動を行い、Marpスライドのページ送りハンドラをスキップします。また、左ペインでファイル選択中に `→` または `Space` を押すと `focusRightPaneForFile()` により右ペイン（`#contentArea`）へフォーカスを移し、右ペイン操作中に `Esc` を押すと左ペインへ戻ります（入力欄フォーカス中・モーダル表示中・`body.file-view-mode` 中は無効）。

### 4.6 非同期競合制御

* `openFile(path)` 呼び出しごとに `state.openSeq` をインクリメントし、`await` 完了時にシーケンス番号を照合することで、素早い連続切り替え時に古いファイルの描画結果が上書きされる競合を防いでいます。

### 4.7 自動更新ポーリング (`checkAutoReload`)

* **対象と周期**: `File System Access API` 経由のディレクトリハンドル（`state.dirHandle`）および単体ファイルハンドル（`state.fileHandles`）に対し、`document.hidden === false` の間 2.5 秒間隔および `visibilitychange` 復帰時に `lastModified` / `size` の差分を検査します。
* **状態維持再描画**: 追加・削除時は左ペインの折りたたみ状態・スクロール位置を保ってツリーを再構築し、開いているファイル（または Markdown 参照画像）が更新された場合は `openFile(path, { preserveViewState: true })` で表示モード・スクロール位置を維持したまま再描画します。

### 4.8 Git / jj 履歴・差分ビューア (`dev/libs/git-reader.js`, `renderVcsDock`, `renderVcsDiffContent`)

* **分離ライブラリ (`dev/libs/git-reader.js`)**: `window.MfGitReader`（`openRepo`, `computeLineDiff`, `parseCommitMessage`）として本体から独立させ、外部ライブラリへの差し替えが容易な構成としています。`DecompressionStream('deflate')` を用いて `.git/objects`（loose / packfile v2・`OFS_DELTA` / `REF_DELTA`）と `.git/HEAD` / `refs` / `packed-refs`（ブランチ・タグ一覧と注釈付きタグの peel を含む）を完全オフラインで読み取ります。
* **UI・jj colocate・ブランチ／タグ切り替え・差分ハイライト／URL保持**: フォルダ選択時に `.git` / `.jj` を検出すると「表示モード ▾」メニュー内に `🕒 履歴表示`（チェックマーク式トグル）を表示し、右ドック `#vcsDock`（手動開閉時はスライドアニメーション、リロード復元時は `html.mv-restoring` / `.resizing` 強制リフローで即座に表示。`--vcs-right-offset` による `#marpNotesBtn`・`#marpNotesPopup`・`#scrollTopBtn` の位置オフセット調整付き。ヘッダーに `jj+git · main` 等のブランチバッジ、左境界 `.vcs-resizer` で幅調整可、`mv_vcs_width`・`mv_vcs_open` を `localStorage` 永続化）で「📄 このファイル」「📁 全体」の切り替え、未コミット変更（`HEAD` との差分）、コミット一覧（`## 会話ログ要約` の構造化バッジや対象ブランチ／タグのピル表示）、`👁️ この時点を表示`（仮想 `File` オブジェクト経由で既存レンダラへ渡す）、および `⚖️ 差分表示 ▾`（最新との差分・1〜3つ前・任意の前後相対コミット指定、存在する履歴範囲への数値クランプ、最新と同一時は「最新との差分」無効化、Split / Unified 切替・コンテキスト折りたたみ・画像並置比較）を提供します。差分表示中は履歴パネル上で比較元（`.active-diff-old` / `比較元 (旧)`：オレンジ）と比較先（`.active-diff-new` / `比較先 (新)`：緑、未コミット変更がない場合の「最新との差分」では `commits[0]` を比較先としてハイライト）を色分け表示し、`buildViewerDiffHash` / `updateVcsDiffHistory` / `restoreVcsDiffFromHash` により差分状態（`#file=...&vcs=diff&old=...&new=...&diffMode=...`）を URL ハッシュへ保存してリロード・ブックマーク・`popstate` で復元します。パネルヘッダーのバッジ（`▾`）から `HEAD` を維持したまま他ブランチ・タグをポップオーバーで参照切り替えできます。
* **自動更新連携**: `checkAutoReload()` で `.git/HEAD` および参照先 ref の更新を検知すると `invalidateCache()` のうえ履歴パネルを自動再描画します。

### 4.9 印刷レイアウト (`@media print`, `prepareForPrintSync`, `preparePrintHeader`, `syncPrintPageStyle`, `mountPrintMarpDeck`)

* **印刷トリガーとUI整理**: ブラウザの `Ctrl+P` / `Cmd+P`（`beforeprint` / `afterprint` イベント）に連動するほか、MD / Marp 表示時のみ「表示モード ▾」メニュー内に `🖨️ PDF / 印刷` を配置し（Raw表示時は `disabled`、右上 `⋯` メニューには配置しない）、`@media print` でヘッダー・サイドバー・サブバー・アウトライン・VCSパネル・モーダル・ページネーション等を非表示化します。
* **通常 Markdown の印刷・改ページ・ヘッダー制御**: `syncPrintPageStyle('md-doc')` により `@page { size: A4 portrait; margin: 6mm; }` を適用し、通常 Markdown 印刷時はデフォルトで `.print-doc-header` を非表示化します。`.md-body` には `padding: 10mm 12mm` と `box-decoration-break: clone` を適用してページ跨ぎや「余白: なし」設定時の余白を確保し、`.md-body pre code` の背景色を `transparent` に保ってコードブロックの色分けを Web 表示と同等に維持します。`.md-alert`・`.card`・表行 `tr` には `break-inside: avoid` を適用し、`.page-break`（`::: {.page-break}` 〜 `:::`）は印刷時に `break-before: page` として機能します。
* **Marp 全スライド印刷と Mermaid 事前描画**: Marp 1枚表示時は `preloadPrintMarpDeck()` / `mountPrintMarpDeck()` で全スライドを含む `.print-marp-deck` を裏で生成し、`runMermaidSerialized()` で Mermaid 図を直列SVG描画（サムネイル側のSVGがある場合は `syncRenderedMermaidFromThumbnails()` で即時引き継ぎ）して生テキスト化を防ぎます。
* **Marp 16:9 全面フィットと白紙ページ抑止**: Marp 1枚表示の印刷時は `syncPrintPageStyle('marp-single')` で `@page { size: 254mm 142.875mm; margin: 0; }` を指定し、`960×540` のスライドを `100vw` × `calc(100vh - 0.5px)` の `.print-marp-slide-item` に収めて 1ページ 1枚で全面フィットさせます（`:not(:last-child)` のみ `break-after: page` を指定し、最終スライド後の白紙ページを防止）。一覧表示（`.slide-deck-grid`）の印刷時は 2列のハンドアウトレイアウトになります。

### 4.10 設定ファイルビューア (`parseIniWithComments`, `parseTomlWithComments`, `parseYamlWithComments`, `parseEnvWithComments`, `parsePropertiesWithComments`, `buildConfigContainer`, `renderConfigView`)

* **対応形式と独自コメント保持パーサ**: `.ini` / `.toml` / `.yaml` / `.yml` / `.env` / `.env.*` / `.properties` を専用テーブルビューとして描画し（`FS_EXT_CATEGORIES.doc` に `properties` を含む）、各行の直前コメント・インラインコメントを抽出してセクションや項目へ紐づけます（構文エラー行は `.config-error-banner` に最大 10 件表示しつつ残りをスキップ描画）。
  * **INI**: `[section]`、`=` / `:` 区切り、`;` / `#` コメント、クォート文字列、数値・真偽値型推論に対応。
  * **TOML**: `[table]` / `[[array.of.tables]]`、ドット区切り・クォートキー、`"""` / `'''` 複数行文字列・Unicode エスケープ、配列・インラインテーブル、基数（`0x`/`0o`/`0b`）・アンダースコア数値、`inf`/`nan`、日付・時刻（`date` 型）に対応。
  * **YAML**: 複数ドキュメント（`---` / `...`、`Doc#N` プレフィックス）、ブロックスカラー（`|` / `>`・チョンプ・明示インデント）、複数行のダブルクォート／シングルクォート／プレーンスカラー（行折り返しと末尾 `\` 継続）、フロー配列・フローマップ（フロープロパティ `&anchor` / `!tag` 含む）、アンカー・エイリアス（`&` / `*`）、マージキー（`<<:`、後続キー上書き時の重複排除）、YAML 1.2 標準タグ（`!!str`/`!!int`/`!!float`/`!!bool`/`!!null`/`!`/`!<...>`）による型強制およびカスタムタグ（`!Ref`, `!Sub`, `!secret` 等）の保持に対応。
  * **.env / .properties**: `.env` / `.env.*` は `export ` 接頭辞・クォート内の `#` や複数行クォート値・エスケープ・インラインコメント展開に対応し、`.properties` は `#` / `!` コメント・`=` / `:` / 空白区切り・末尾 `\` 行継続・`\uXXXX` エスケープに対応します。
* **UI・操作・機密値マスク仕様**:
  * **セクション折りたたみと配列テーブル**: 各セクションは開閉可能で、`[[...]]` 配列テーブル（および YAML の同一構造オブジェクト配列）は `#` 行番号付きの表形式として集約表示します。
  * **バッジ・ツールバー**: 型バッジ（`.config-type-badge`）と YAML タグバッジ（`.config-tag-badge`）を表示し、ツールバーの「すべて展開」「すべて折りたたむ」「💬 コメント」「🏷️ 型」「🔒 機密マスク / 🔓 マスク解除」「📋 JSONコピー」およびキー・値・タグ・コメント横断のリアルタイム絞り込み入力欄（`.config-toolbar .json-filter-input` 幅 `240px`、IME 対応）を備えます。
  * **機密値マスク (`isSensitiveConfigEntry`)**: `PASSWORD` / `SECRET` / `TOKEN` / `API_KEY` / `PRIVATE_KEY` / `CREDENTIAL` 等に該当する機密項目（空文字・`<placeholder>` 等を除く）を自動検出し、デフォルトで値をマスク表示（`••••••••`）します。行ごとの `👁️`/`🙈` トグルおよびツールバー全体トグルで表示を切り替えられ、マスク中は絞り込み検索の値一致対象から除外し、`📋 JSONコピー` では `"[MASKED]"` として出力、セル／行ダブルクリック時の詳細モーダル（`openCellModal` / `openRowModal`）でもマスク状態を維持します。
  * **詳細モーダル・Raw表示・比較**: 値セルのダブルクリックで `openCellModal`、行のダブルクリックで `openRowModal` を開きます。「表示モード ▾」から `state.configRaw` による `📝 Raw表示` 切替および `⚖️ 比較表示`（左プレビュー＋右Raw、または2画面比較の右ペイン表示）に対応しています。

### 4.11 HTML / XML DOM ビューア (`parseDomDocument`, `buildDomContainer`, `renderDomView`)

* **安全な静的パース**: `.html` / `.htm` / `.xhtml` / `.xml` / `.xsl` / `.xslt` を対象に、`<script>` を一切実行しない静的なDOMツリーとして描画します（従来の `<iframe sandbox>` プレビューから移行）。`.xml` / `.xhtml` / `.xsl` / `.xslt` は `DOMParser(..., 'application/xml')` で厳密パースし、HTML は `<html>` / `<!DOCTYPE>` の有無に応じて完全文書（`DOMParser('text/html')`）または断片HTML（`createHTMLDocument` + `<template>.innerHTML`）として処理します。パースエラー時はバナー表示の上でソース確認へ誘導します。
* **ツリー描画とスクロール位置安定**: JSONビューアに準拠した `CHUNK_SIZE = 200` 件単位の遅延・チャンク描画を行い、行全体のクリック（`>4px` ドラッグおよびボタン・リンククリックを除外）で開閉できます。`.dom-tree-pane` へ `overflow-anchor: none` を指定するとともに、開閉前後で対象行の画面上Y座標差分を `treePane.scrollTop += afterTop - beforeTop` で補正し、開閉時のスクロール位置ずれを防止しています。
* **検索・パスバー・インスペクタ**: ツールバーから **テキスト / CSSセレクタ / XPath** の3モード検索と、「すべて展開」「すべて折りたたむ」「階層 1・2・3」「属性省略」「コメント表示」「📋 整形コピー」を提供し、選択中ノードの `CSS:` / `XPath:` をワンクリックコピーできるパスバーを備えています。右側の詳細インスペクタ（`.dom-inspector`、トグル開閉および `mv_dom_inspector_width` によるリサイズ対応）ではタグ情報・属性一覧・テキスト内容を確認できます（比較表示時は左ペインのインスペクタを自動折りたたみ、右ペインでは非表示＋ダブルクリックモーダルで閲覧）。
* **Raw表示・比較連携**: 「表示モード ▾」から `📝 Raw表示`（HTML / XHTML / XML コードハイライト）および `⚖️ 比較表示`（`.dom-tree-pane` スクロール連動および2画面ファイル比較）に対応しています。

### 4.12 スタイルシートプレビュー (`parseStylesheet`, `buildStyleContainer`, `renderStyleView`)

* **対応形式と独自パーサ**: `.css` / `.scss` / `.less` を対象に、`parseStylesheet()` でコメント・文字列・アットルール・セレクタブロック・変数定義（`:root` の `--*`、SCSS の `$*`、LESS の `@*`）を解析します。`resolveStyleValue()` により循環参照を防ぎつつ最大 12 段階の連鎖変数を解決し、コメントは `formatStyleCommentLines()` で整形のうえ 7 行以上のブロックコメントを折りたたみ可能なカード（`.style-comment-note.is-multiline`）として表示します。
* **カラーパレット・変換・WCAG対比 (`parseCssColorToRgba`, `formatCssColor`, `calcWcagContrast`)**: 抽出した色リテラル（Hex / `rgb()` / `rgba()` / `hsl()` / `hsla()` / CSS名前付きカラー）をパレットへ集約し、ヘッダーのセレクトで「元の表記 / HEX / RGB / HSL」の変換表示・コピーおよび「使用回数順 / 出現行順 / 色相順」のソートに対応します。各カードに白背景（`#ffffff`）と暗背景（`#0f172a`）に対する WCAG 2.1 コントラスト比と判定（`AAA` / `AA` / `AA+` / `Low`）を表示するほか、ヘッダーの「背景試算:」カラーピッカー／テキスト入力（Hex / `rgb()` / `hsl()` / 色名）から任意の背景色を指定して全カードのコントラスト比をリアルタイム試算でき、`🔍` ボタンで `🌳 ルール一覧` の該当色絞り込みへジャンプできます。
* **未使用変数・重複プロパティ宣言の検出 (`collectStyleVarRefs`, `markDuplicateDeclarations`)**: ファイル内の宣言・他変数・アットルール引数・セレクタ補間（`#{$x}` / `@{x}`）での変数参照を解析し、参照のない変数定義を `.is-unused-var` + `未使用` バッジで強調表示（ヘッダの `⚠ 未使用のみ` トグルで絞り込み可）します。また同一ルール／アットルール内で同じプロパティが複数回宣言されている場合は `⚠ Lxxで上書き` / `重複` バッジでハイライトします。
* **ルールツリー・詳細度・参照連携 (`enrichNodes`, `calcSelectorSpecificity`, `resolveNestedSelectorList`, `resolveStyleImportTarget`)**: ネストしたルール（`&` 置換・子孫結合）を親から展開したうえで `(a,b,c)` 詳細度バッジ（`:where()`=0、`:is()`/`:not()`/`:has()` は最大引数）を表示します（`a>=1` は赤、`b>=3` は橙強調）。宣言行では変数解決後の値を用いた `gradient(` スウォッチ・`box-shadow`・`border-radius` のライブプレビューを表示し、`@import` / `@use` / `@forward` の相対パス（SCSS パーシャル `_*.scss`・拡張子省略含む）を `state.files` と照合して `👁️ プレビュー`（`openPresPreviewModal`）・`↗ 開く`（`openFile`）・外部URLリンクとして参照バーおよび該当アットルールヘッダに表示します。
* **クイックフィルタ・比較対応**: `🌳 ルール一覧` 上部に「すべて / 🎨 色あり / 🧩 変数あり / ⚡ !important / ⚠ 重複宣言 / @ ルール」のクイックフィルタを備え、テキスト検索と組み合わせて絞り込めます。UIは `outlineList` に依存せず `buildStyleContainer` 内に完結しているため、2画面比較の右ペイン（`filePath` 連携含む）および `state.styleRaw`（`mv_show_raw`）による Raw 比較でもそのまま動作します。

### 4.13 Diff / Patch ビューア (`parseUnifiedDiff`, `buildDiffContainer`, `renderDiffView`)

* **対応形式と解析**: `.diff` / `.patch` を対象に、Unified Diff テキストをファイル単位・ハンク単位でパースし、追加行（`+`）・削除行（`-`）・ハンクヘッダ（`@@ ... @@`）・変更前後の行番号ペアを構造化します（ヘッダ行やメタ情報を含む）。
* **表示モードと操作**: `Split`（左右並列）と `Unified`（単一列）の切り替え、ファイル別カードの折りたたみ／一括開閉、ファイルジャンプセレクト、および「📝 Raw表示」「⚖️ 比較表示」に対応しています。`Split` 表示時は `max-width: none` で画面幅いっぱいに展開し、4列（`旧行番号 / 旧内容 / 新行番号 / 新内容`）を `50% / 50%` 均等幅に固定したうえで、折り返し OFF 時は左右各セルに独立した横スクロールバー（`overflow-x: auto`）を持たせます。

### 4.14 ログビューア (`parseLogLines`, `buildLogContainer`, `renderLogView`)

* **レベル解析とチャンク描画**: `.log` を対象に、行ごとのタイムスタンプ（ISO 8601 / syslog / Apache 形式等）とログレベル（`ERROR` / `WARN` / `INFO` / `DEBUG`）、およびインデントや `at ...` / `Traceback` 等の連続スタックトレース行を解析します。大容量ログでも軽快に表示するため、500 行単位のチャンク描画（「さらに 500 行表示」/「すべて表示」）を行います。
* **絞り込みと操作**: ヘッダーのレベル別件数ピルによるワンクリック絞り込み、キーワードフィルタ（IME 入力対応）、スタックトレースの個別／一括折りたたみ、行の折り返し切替、および「📝 Raw表示」「⚖️ 比較表示」に対応しています。

## 5. リモートコンテナ／ローカルHTTPブリッジ連携 (`server/mf-server.py`, `dev/libs/server-bridge.js`)

多段 SSH＋リモートコンテナ環境など `File System Access API` で直接開けない環境向けに、`viewer.html` 本体にサーバー通信コードを一切含めない配信時注入アーキテクチャを採用しています。

* **疎結合な配信時注入構成**:
  * `viewer.html`（`dev/src/`）側には汎用的な `mf:mount-dir-handle` / `mf:mount-files` / `mf:set-base-title` / `mf:open-virtual-file` カスタムイベント受け口のみを配置し、単体利用（`file://`）時は従来通り完全オフラインで動作します。
  * `server/mf-server.py`（Python 3.7+ 標準ライブラリ `ThreadingHTTPServer` のみ、`--name` 必須）が `viewer.html` を配信する際だけ末尾の `</body>` 直前に `<script src="/mf-server-bridge.js?token=..."></script>` を注入します。また `/api/health` で `hasGuide` を返し、ワークスペース内に `01_guide.md` がない場合でも `mf-server.py` 親ディレクトリ配下の `samples/01_guide.md` が辿れる場合は `/api/guide` から配信します。
  * `dev/libs/server-bridge.js` は `--name` をメニューバーの `MF Viewer` 横および `mf:set-base-title`（`MF Viewer (${serverName})`）経由でタブタイトルに表示し、「📁 フォルダを開く」「📄 ファイルを開く」をインターセプトして `/api/browse` によるルートディレクトリ配下限定ピッカーを表示します。また「📖 ご利用ガイド」でワークスペース内にガイドがない場合は `/api/guide` を取得して `mf:open-virtual-file` で開きます。さらに `/api/tree`・`/api/file`（`?head=` による先頭 4 KB 遅延読み込み対応）・`/api/vcs/*` をラップした仮想 `DirHandle` を生成するため、既存のレンダラ・自動更新・`git-reader.js` がそのまま動作します。
* **セキュリティ設計**:
  * `127.0.0.1` 限定バインド、起動ごとのランダムトークン検証（`X-MF-Token` / `?token=`）、`Host` / `Origin` ヘッダ検証、`os.path.realpath` によるパストラバーサル防止、完全読み取り専用（`GET` のみ）、および `.git/` 公開対象のホワイトリスト制限（`HEAD`, `refs/`, `packed-refs`, `objects/` のみ）を実施しています。
* **今後の拡張候補**:
  * Windows 標準の PowerShell（`System.Net.HttpListener`）を用いた同等サーバー（`mf-serve.ps1`）の追加。
  * サーバー側で `jj` / `git` CLI を直接実行することによる非 colocate `.jj` リポジトリの履歴表示対応。
