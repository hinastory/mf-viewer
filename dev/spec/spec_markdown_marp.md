# Markdown / Marp・プレゼン・印刷仕様 (`spec_markdown_marp.md`)

本仕様書は、Markdown・Marp スライドのレンダリング、日本語強調救済、スタイル拡張、簡易プレビューモーダル、全画面プレゼン表示、および印刷レイアウト（`@media print`）を定義します。

---

## 1. Markdown / Marp 基本描画 (`renderMarkdownFile`)

### 基本描画・数式保護・日本語強調救済
* **Marp 自動判定**: `parseFrontmatter` で先頭 YAML を解析し、`marp: true` の場合のみスライドモードで描画します。
* **プレビュー / Raw 切替**: `state.mdShowRaw` で切り替え、Raw 時は `highlightMarkdownText()` と `splitHighlightedLines()` によりフロントマター・見出し・数式・`mermaid` コードフェンス等を行単位で色分けします。
* **数式保護・日本語強調救済 (`protectMathAndMermaid`, `rescueCjkBold`)**:
  * **救済する理由**: CommonMark の Flanking 規則では `**` の内側が記号（`「` `」` 等）で外側が助詞等に直結する場合（例: `**「重要な原則」**ことに`）に太字と認識されず生のアスタリスクが残ります。AI が生成する日本語 Markdown ではこの記法が頻出するため、「AI 生成資料を人間が手直しせずそのまま綺麗に閲覧する」コンセプトのもとビューア側で安全に救済します。
  * コードブロック／インラインコードを退避した直後に `rescueCjkBold()` を実行して該当箇所のみ `<strong>` へ事前変換し、その後 `$...$` / `$$...$$` を `@@MATH_n@@` へ退避して HTML 変換・`MathJax.typesetPromise()` を実行します。
* **スクロール・先頭復帰 UI**: 通常 Markdown では `Space` / `↓` / `Backspace` / `↑`（`Shift+Space`）で `#contentArea` を `clientHeight * 0.85` 単位でスクロールし、`scrollTop > 240` で右下に `#scrollTopBtn` を表示します。

```mermaid
flowchart TB
    Raw["生 Markdown テキスト"] --> FM["parseFrontmatter (marp: true 判定)"]
    FM --> Fenced["preprocessFencedDivs (::: ブロック変換)"]
    Fenced --> P1["1. コードブロック / インラインコードを退避"]
    P1 --> CJK["2. rescueCjkBold (日本語 **強調** を &lt;strong&gt; へ救済)"]
    CJK --> P2["3. $...$ / $$...$$ を @@MATH_n@@ へ退避"]
    P2 --> Marked["marked.parse() で HTML 変換"]
    Marked --> San["sanitizeRenderedHtml (DOMParser で危険要素・URL除去)"]
    San --> Enh["enhanceRenderedMarkdownHtml (Alerts / Pandoc風属性付与)"]
    Enh --> Fin["MathJax.typesetPromise() &amp; runMermaidSerialized()"]
```

### ナビゲーション・アウトライン・リンク表示
* **アウトラインパネル (`outlineDock`)**: メイン領域左側に配置（初期幅 `280px`、`mv_outline_width` 保存値優先、`outlineResizer` でリサイズ可）。Markdown では `h1`〜`h4` を折りたたみ階層ツリーとして表示し、スクロール連動ハイライト（最下部 4px 以内で末尾見出しをアクティブ化）を行います。
* **リンク一覧 (`appendLinkSections`)**: 内部ジャンプ（`#anchor`）・相対リンク・外部リンクをセクション別に表示し、開閉状態を `mv_sec_*` に保存します。
* **外部リンク表示と配色**: `finalizeDiagramsAndMath()` で `http://` / `https://` に `ext-link` クラスを付与して外部リンクアイコンを表示し、`.md-body a` およびダーク系 Marp スライド内のリンク色をテーマ変数に統一しています。

### スタイル拡張 (`preprocessFencedDivs`, `enhanceRenderedMarkdownHtml`)
* **カスタム CSS 読み込み (`loadDocumentCssFiles`, `scopeDocumentCss`)**: フロントマターの `css:`（単一文字列または配列）から CSS を読み込み、`@scope (.md-body)` に包んで `state.docStyleEl` へ適用します。
* **GitHub Alerts / Fenced Divs**: `> [!NOTE|TIP|IMPORTANT|WARNING|CAUTION]` を `.md-alert` へ変換し、`:::` ブロック（`::: note [タイトル]` や `::: {.class #id}`、ネスト対応）を `<div class="...">` へ変換します。
* **Pandoc 風属性・ユーティリティ**: 画像・見出し・段落末尾・インラインの `{.class #id width=...}` を解析して属性付与します。組み込みクラスとして `.center`, `.highlight`, `.lead`, `.card`, `.page-break` を提供します。

---

## 2. 相対リンク簡易プレビュー・履歴復元・外部リンク

* **目的**: 発表中や閲覧中に別資料へのリンクを確認したくなった際、いきなり画面遷移して元の文脈やスライド位置を見失うのを防ぐため、まずモーダルで内容を確認し、必要なときだけ実ファイルへ遷移してブラウザの「戻る」で元の状態へ復帰できるようにしています。
* **簡易プレビューモーダル (`#presPreviewModal`, `openPresPreviewModal`)**: `#anchor`、`file.md`、`file.md#anchor` の相対リンクを `resolveLinkTarget()` で解決してモーダル表示します（クリック元座標から起点展開）。見出しアンカーへの自動スクロールと日本語アンカーのデコード表示に対応します。
  * Marp 資料はテーマ CSS・`meta.style` を専用 `<style>`（`presPreviewStyleEl`）へ読み込み（表示中は背景の `state.customStyleEl` を一時無効化）、16:9 スライドカードで描画します。
  * 通常 Markdown・Mermaid・画像/SVG・PDF・CSV/TSV（先頭 50 行）・JSON/コード（先頭 300 行 / 60 KB）に対応し、モーダル内の相対リンク連続遷移も可能です。
* **「📄 ファイルを表示」遷移と履歴復元 (`popstate`)**: `#presPreviewOpenBtn` 押下時はプレゼン状態を `saveScrollStateToHistory()` で保存してから `exitPresentationMode()` を呼び、`openFile(path, { anchor, skipPreSaveScroll: wasPres })` で遷移します。`history.state` に `scrollTop` / `csvScrollTop` / `slideIndex` / `slideGrid` / `presentationMode` / `fileViewMode` を保持し、`popstate` で元の表示状態へ復元します（ブラウザ仕様により OS フルスクリーンはウィンドウ内プレゼンで復元）。
* **外部リンク (`openExternalHref`)**: `state.presentationMode` 中の `http:` / `https:` は中央配置の独立ウィンドウ（`popup=yes`）で開き（macOS OS フルスクリーン時は別 Space へ切り替わる OS 仕様）、通常時は新タブで開きます。

```mermaid
stateDiagram-v2
    [*] --> Normal: 初期表示
    Normal: 通常表示
    Grid: 一覧表示 (Marp)
    FileView: ファイル表示 (UI最小化)
    Pres: プレゼン表示 (Fullscreen)

    Normal --> Grid: 一覧表示 ON
    Grid --> Normal: スライド選択 / 解除
    Normal --> FileView: ファイル表示
    FileView --> Normal: 解除
    Normal --> Pres: プレゼン表示開始
    Grid --> Pres: 一覧自動解除して開始
    FileView --> Pres: 開始
    Pres --> FileView: Esc / プレゼン終了

    state Pres {
        [*] --> Presenting: 発表中
        Presenting --> PreviewModal: 相対リンク (#presPreviewModal)
        PreviewModal --> Presenting: モーダルを閉じる
    }
    PreviewModal --> Normal: 📄 ファイルを表示 (history保存 → openFile)
    Normal --> Pres: ブラウザ戻る (popstate復元)
```

---

## 3. Marp スライド・テーマ・はみ出し検知・ノート・ライトボックス

* **スライド分割・テーマ自動検出**: `\n---\n`（コードブロック外）で分割（`splitMarpSlides`）。`loadMarpThemeCss()` がフォルダ内の `/* @theme <name> */` または `<name>.css` を自動検出・適用するため、原稿内にテーマ CSS の相対パスを書く手間なく柔軟にテーマを適用できます（`🎨 テーマを一時変更` による原稿非破壊の試用にも対応）。
* **1 枚表示・一覧グリッド表示**:
  * 1 枚表示は上部 `.slide-deck-title`・下部 `.slide-controls`（`⏮ 先頭` / `◀ 前へ` / `次へ ▶` / `最後 ⏭`）を配置し、`updatePresentationSlideScale()` で `960×540` 比率のまま表示領域の 90% 幅・利用可能高さに収めます。キーボード・マウスホイール上下送りに対応。
  * 一覧グリッド表示（`.slide-deck-grid`）は中央寄せで各カードを `ResizeObserver` 連動で比例縮小します。発表者ノートがあるカードには右下に `.slide-grid-notes-btn` を表示し、クリックで `#marpNotesPopup` をトグルします。
* **はみ出し検知 (`measureMarpSlideOverflow`, `updateMarpOverflowIndicators`)**: AI が生成したスライドで文字が 16:9 枠から溢れていないかを即座に気付けるよう、`marpOverflowTimer` で描画・フォント適用後に `.marp-inner` の `scrollHeight - clientHeight > 2` と `scrollWidth - clientWidth > 2` を計測します（内部 `<pre>`/`.hljs` 横スクロールは誤検知を防ぐため除外）。超過時はスライド右上 `⚠ はみ出し`・アウトラインバッジ・サブバー `#marpOverflowBadge`（クリックで順次ジャンプ）を同期更新します。
* **ディレクティブ・画像構文・ノート**: `theme` / `paginate` / `header` / `footer` / `style`、スポットディレクティブ（`_class`, `_backgroundColor`, `_color`, `_header`, `_footer`, `_paginate`）、発表者ノート（1 枚表示時は `#marpNotesBtn` からモードレス `#marpNotesPopup` 開閉）、および画像拡張構文（`w:`, `h:`, `bg`, `bg left:N%`, `bg right:N%`）に対応します（公式 Marp との差異・非対応範囲は `samples/01_guide.md` 付録E参照）。
* **埋め込み図・画像ライトボックス (`#mediaLightboxModal`)**: Markdown / Marp 内の Mermaid 図・画像クリックでクリック位置を起点に横長モーダルを展開し、`initPanZoomStage(..., { allowUpscaleFit: true })` で拡大・パンズームできます（プレゼン中の描画ツール選択時は無効）。Mermaid の SVG 描画は `runMermaidSerialized()` で直列化します。

---

## 4. プレゼン表示モード (`body.presentation-mode`)

* **目的**: テキストで書いた資料を PowerPoint 等へ変換せず、そのままの状態で全画面発表・ポインティングできるようにするため。
* 「表示モード ▾」→「📽️ プレゼン表示」で開始（Raw・一覧・比較は自動解除）。Fullscreen API で全画面化し、`updatePresentationSlideScale()` で `960×540` 基準のまま画面サイズへ比例拡大します。
* 左下 `#presToolBtn`（`#presToolMenu`）から `laser` / `pen`（7 色）/ `highlighter`（`#ffff00`・下層 `.pres-hl-canvas` 乗算合成）/ `eraser` / 描画消去（`state.presAnnotations`）を切り替え、ポインタ形状 `#presLaserDot` も連動します。
* 左下 `#presExitBtn` から確認メニュー `#presExitMenu`（「🚪 プレゼンを終了」）または `Esc` キーで解除し、`file-view-mode` へ移行します。

---

## 5. 印刷レイアウト (`@media print`, `prepareForPrintSync`, `preparePrintHeader`, `syncPrintPageStyle`, `mountPrintMarpDeck`)

* **目的**: 「ビューア自体はファイル変換機能を持たない」方針のもと、社内共有や配布用に PDF 化・印刷したい実務ニーズに対して、ブラウザ標準の印刷機能で見やすい出力を得られるよう最適化しています。
* **トリガーと UI 整理**: `Ctrl+P` / `Cmd+P`（`beforeprint` / `afterprint`）に加え、MD / Marp 表示時のみ「表示モード ▾」内に `🖨️ PDF / 印刷` を配置します（Raw 時は `disabled`、右上 `⋯` には非配置）。印刷時は UI クロームを非表示化します。
* **通常 Markdown 印刷**: `syncPrintPageStyle('md-doc')` で `@page { size: A4 portrait; margin: 6mm; }` を適用し、デフォルトで `.print-doc-header` を非表示化（フロントマター `print_header: false` 時は `preparePrintHeader()` でブラウザ標準ヘッダー・フッターも消去）。`.md-body` に `box-decoration-break: clone` と余白を適用し、`.md-body pre code` の背景を `transparent` に保って Web 表示同等のコードブロック色分けを維持します。`.md-alert`・`.card`・`tr` は `break-inside: avoid`、`.page-break` は `break-before: page` として機能します。
* **Marp スライド印刷**:
  * 1 枚表示時は `mountPrintMarpDeck()` で全スライドを含む `.print-marp-deck` を生成し、`runMermaidSerialized()`（またはサムネイルからの `syncRenderedMermaidFromThumbnails()`）で Mermaid を SVG 描画します。
  * `syncPrintPageStyle('marp-single')` により `@page { size: 254mm 142.875mm; margin: 0; }` を適用し、`100vw × calc(100vh - 0.5px)` で 1 ページ 1 枚全面フィットさせます（`:not(:last-child)` のみ `break-after: page` を指定し末尾白紙ページを防止）。
  * 一覧表示（`.slide-deck-grid`）の印刷時は 2 列のハンドアウトレイアウトになります。
