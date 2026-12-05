# Multi-Format Viewer 技術仕様書 (`spec.md`)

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
    Router --> JSON[JSON / JSONL<br/>Interactive Tree]
    Router --> CODE[Code / Text / HTML<br/>highlight.js + Sandbox iframe]
    Router --> MEDIA[Images / PDF<br/>Blob URL + Native Renderer]
    State[(Browser Storage<br/>localStorage + IndexedDB)] -.-> Input
    State -.-> Tree
```

### 設計原則

* **完全オフライン動作**: すべてのJavaScriptライブラリおよびCSSは `<script>` / `<style>` としてHTML内にインライン埋め込みされています。
* **外部通信ゼロ**: ローカルファイルは `File` API / `ArrayBuffer` / `URL.createObjectURL()` を用いてブラウザメモリ上のみで処理されます。
* **セキュリティ分離**: HTMLファイルのプレビュー表示には `<iframe sandbox="allow-scripts" srcdoc="...">` を使用し、親ページのDOMやストレージへのアクセスを遮断しています。

## 2. 組み込みライブラリ一覧

ビルドスクリプト（`build_viewer.py`）により、以下のライブラリが `</script>` エスケープ処理を経てインライン展開されています。

| ライブラリ | 用途 | 備考 |
| :--- | :--- | :--- |
| **Marked** | Markdown → HTML 変換 | GFM有効。カスタムレンダラでMermaidと相対パス画像を処理 |
| **Mermaid (v11)** | ダイアグラムSVG描画 | `startOnLoad: false`、`securityLevel: 'loose'` で動的実行 |
| **MathJax (v3 `tex-svg.js`)** | LaTeX数式レンダリング | 外部フォントファイル不要のSVG出力（`fontCache: 'none'`） |
| **PapaParse (v5)** | CSV / TSV パース・CSV出力 | 自動区切り判定、RFC 4180準拠の `Papa.unparse` を行コピーに使用 |
| **highlight.js (v11)** | コードハイライト | `github-dark` スタイル同梱。単体コード・JSON Raw表示・MD内コードブロックに適用（Markdown/Mermaid/CSV Rawは専用軽量ハイライターで補完） |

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
| **`localStorage`** | `mv_recent_items` | 最近開いた項目（最大5件）のメタデータ配列（JSON） |
| **`IndexedDB`** | DB: `multi_viewer_db` / Store: `handles` | `lastDir` および `dir:<name>` / `file:<name>` をキーとした `FileSystemHandle` / `File` オブジェクト |

## 4. フォーマット別レンダリング仕様

### 4.1 Markdown / Marp (`renderMarkdownFile`)

* **Marp自動判定**: `parseFrontmatter` で先頭YAMLを解析し、`marp: true` が設定されている場合のみスライドモードで描画します。
* **プレビュー / Raw表示切替**: `state.mdShowRaw` により `✨ プレビュー` と `📝 Raw表示` を切り替えられます。Raw表示時は `highlightMarkdownText` によりYAMLフロントマター・コメント・見出し・リスト・数式・リンク・コードフェンス（`mermaid` ブロックを含む）を行単位のHTMLスパン整合を保って（`splitHighlightedLines`）色分けします。
* **数式保護 (`protectMathAndMermaid`)**: Markedによる `_` や `*` の誤解釈を防ぐため、コードブロックを退避した上で `$...$` / `$$...$$` を `@@MATH_n@@` プレースホルダーに置換し、HTML変換後に復元して `MathJax.typesetPromise()` を実行します。
* **Marp機能サポート**:
  * `\n---\n`（コードブロック外）によるスライド分割（`splitMarpSlides`）。
  * `theme` / `paginate` / `header` / `footer` / `style` フロントマターディレクティブ。
  * スポットディレクティブ（`<!-- _class: lead / invert -->`, `_backgroundColor`, `_color`）および発表者ノート抽出。
  * 画像拡張構文（`![w:...]`, `![h:...]`, `![bg]`, `![bg left:N%]`, `![bg right:N%]`）と `state.blobUrls` による相対パス解決。

### 4.2 CSV / TSV 仮想スクロール (`drawCsvTable`)

* **DOM仮想化**: 行高を `ROW_H = 31px` に固定し、表示領域＋上下 `OVERSCAN = 15` 行のみを `#csvTbody` に描画します。上下の余白は `<tr class="csv-vspacer"><td colspan="..."><div style="height:...px"></div></td></tr>` で確保します。
* **初期高さ計測**: 初回描画直後に `requestAnimationFrame` と `ResizeObserver` で `wrap.clientHeight` を再計測し、表示可能行数を正確に反映します。
* **IME対応検索**: 検索欄のDOM再生成を避けるため、入力時は `refreshBodyOnly()` で `#csvTbody` と件数バッジのみを更新し、`compositionstart` / `compositionend` / `e.isComposing` により変換確定前の中断を防止しています。
* **一致ハイライト (`highlightMatchHtml`)**: 検索語を正規表現エスケープした上で生テキストを分割し、HTMLエスケープ後に `<mark class="csv-hl">` で囲みます。
* **詳細モーダル**: データセルのダブルクリックで `openCellModal`、行番号セル（`td.csv-rn`）のダブルクリックで `openRowModal`（テーブル表示＋`Papa.unparse` によるCSVコピー）を起動します。
* **Raw表示 (`highlightCsvText`)**: `state.csvShowRaw` で `📝 Raw表示` へ切り替え可能。1行目ヘッダー（`state.csvHasHeader` 連動で `.csv-header` ゴールド太字）、区切り文字（`.csv-delim` オレンジ太字）、複数行対応のクォート文字列、数値を色分け表示します。

### 4.3 Mermaid / JSON Raw表示と汎用コードビュー (`renderCodeView`)

* **Mermaid (`.mmd` / `.mermaid`)**: `state.mmdShowRaw` による Raw表示切替に対応し、`highlightMermaidText` がキーワード・矢印演算子・文字列・数値・`%%` コメントをワンパストークナイズで色分けします。
* **JSON / JSONL (`renderJsonView`)**: `state.jsonRaw` による `📝 Raw表示` 切替時に `renderCodeView(text, 'json', false)` を呼び出し、`highlight.js` による色分けと行番号・コピー・折り返し機能を提供します。

### 4.4 Frictionless Data Package (`renderDataPackageView`)

* ファイル名が `datapackage.json` で終わる場合、`resources` 配列から `.csv` / `.tsv` エントリを抽出し、下部にシートタブ（`.sheet-tabs-bar`）を備えたCSVビューとして表示します。

### 4.5 左ペインツリー・ヘッダーUI (`renderFileList`)

* **ヘッダーと親フォルダ表示**: 画面左上にタブファビコンと同一の虫眼鏡SVGアイコン、タイトル横にベースライン揃えのビルドバージョン（`0.2.YYYYMMDDhhmmss` 形式の自動生成文字列）を表示します。左ペイン上部には現在開いている親フォルダ名（`state.rootFolderName`）を表示し、右寄せアイコンボタン（`⊞` / `⊟`）にツールチップを付与しています。

* **動的省略＋横スクロール同期**:
  1. `.measuring` クラスを一時付与して自然幅 `maxW = el.fileList.scrollWidth` を計測し、`.tree-scroll-spacer` を配置。
  2. `syncFileListMetrics()`（`scroll` および `ResizeObserver` で発火）により CSS変数 `--fl-cw`（表示幅）と `--fl-sl`（横スクロール量）を更新。
  3. `.tree-row` の幅を `calc(var(--fl-cw, 100%) + var(--fl-sl, 0px))`（上限 `--fl-max`）とすることで、未スクロール時は `...` 省略と種別バッジを右端に維持し、横スクロールやペイン拡大に応じて省略を解除します。
* **キーボード操作隔離**: `#fileList`（`tabindex="0"`）がフォーカスされている間は `←` / `→` キーでフォルダ開閉・階層移動を行い、Marpスライドのページ送りハンドラをスキップします。

### 4.6 非同期競合制御

* `openFile(path)` 呼び出しごとに `state.openSeq` をインクリメントし、`await` 完了時にシーケンス番号を照合することで、素早い連続切り替え時に古いファイルの描画結果が上書きされる競合を防いでいます。
