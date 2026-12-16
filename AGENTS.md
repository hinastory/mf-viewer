# AGENTS.md — AI エージェント向け開発・改造ガイド

このリポジトリ（**MF Viewer**）を AI エージェントで改造・カスタマイズする際は、作業前に必ず本ファイルを確認してください。

## 1. 絶対ルール（必ず守ること）

1. **`viewer.html` を直接編集しない**
   * ルートの `viewer.html` はビルド成果物です。HTML / CSS / JavaScript の変更は必ず `dev/src/`（`template.html` / `css/*.css` / `js/*.js`）または `dev/build_viewer.py` に対して行い、ビルドで `viewer.html` を再生成してください。
2. **完全オフライン・単一HTML・CSP 制約を守る**
   * 外部 CDN・外部スクリプト・外部 CSS・外部フォントへの参照を追加しないでください（`dev/src/template.html` の CSP で `connect-src 'none'` 等により遮断されます。外部画像 `img-src` のみ表示互換のため許可）。
   * ライブラリを追加する場合は `dev/libs/` に配置し、`dev/build_viewer.py` の `load_lib()` 経由でインライン埋め込みしてください。
   * `viewer.html` 本体にサーバー通信用コードを埋め込まないでください（リモート配信機能は `server/mf-server.py` と `dev/libs/server-bridge.js` に分離されています）。
3. **JS は ES Modules ではなく「単一 IIFE への連結」**
   * `dev/src/js/01-*.js` 〜 `09-*.js` はビルド時にファイル名順で連結され、`01-core-state.js` で始まる **1つの即時関数（IIFE）スコープ** 内で動作します（`import` / `export` は使いません）。
   * グローバル状態 `state`・DOM参照 `el`・`storage` ヘルパーはすべて `01-core-state.js` に定義されており、後続ファイルから直接参照されます。
4. **編集後は必ずビルドと `node --check` を実行する**
   * 変更のたびに以下を実行して構文エラーがないことを確認してください（Python 3 標準ライブラリと Node.js のみで動作します）。

```bash
python3 dev/build_viewer.py
python3 -c '
import pathlib, re, subprocess, tempfile
joined_js = "\n".join(p.read_text(encoding="utf-8") for p in sorted(pathlib.Path("dev/src/js").glob("*.js")))
with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as f:
    f.write(joined_js); p_src = f.name
subprocess.run(["node", "--check", p_src], check=True)
html = open("viewer.html", encoding="utf-8").read()
scripts = re.findall(r"<script>([\s\S]*?)</script>", html)
with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as f:
    f.write(scripts[-1]); p_out = f.name
subprocess.run(["node", "--check", p_out], check=True)
print("node --check passed")
'
```

---

## 2. コードマップ（どこに何があるか）

### JavaScript（`dev/src/js/`）

| ファイル | 担当領域・主要関数 |
| :--- | :--- |
| `01-core-state.js` | `state` / `el` / `storage` 定義、テーマ切替 (`applyTheme`)、ペイン比率 (`applyProportionalPaneWidths`)、IndexedDB (`openHandleDb` / `saveDirHandle`)、最近開いた項目・お気に入り・ピン留め (`toggleCurrentFilePin`)、サブバーメニュー制御 (`addCompareAndRawMenuItems`)、表示モード切替 (`setSplitCompare`, `setShowRaw`, `applyFileViewMode`) |
| `02-presentation-and-print.js` | プレゼン表示 (`enterPresentationMode`, `exitPresentationMode`, `updatePresentationSlideScale`)、レーザー/ペン/蛍光ペン描画 (`syncPresCanvas`, `bindPresCanvasEvents`)、発表者ノートUI (`updateMarpNotesUI`)、印刷前処理 (`prepareForPrintSync`, `mountPrintMarpDeck`, `preparePrintHeader`) |
| `03-modals-and-dnd.js` | 各種モーダル開閉（About / Licenses / Shortcuts / 比較先選択 / 設定初期化 `resetAllViewerSettings`）、ライトボックス拡大 (`openMediaLightboxForMermaid`, `openMediaLightboxForImg`)、自動更新 (`checkAutoReload`)、ドラッグ＆ドロップ・ファイル選択 (`handleModalChosenEntries`, `traverseEntry`)、グローバル `Esc` ハンドラ |
| `04-files-find-history.js` | 対応拡張子・テキスト自動判定 (`SUPPORTED_EXTS`, `classifyFileEntry`, `detectTextFormatFromContent`)、サイドバーツリー描画 (`renderFileList`)、画像パン/ズーム (`initPanZoomStage`, `renderImagePanZoom`)、ドキュメント内検索 (`runDocumentFind`, `highlightSvgTextElements`)、URLハッシュ/履歴 (`buildViewerHash`, `updateViewerHistory`)、**ファイルを開く入口 (`openFile`)** |
| `05-markdown-and-preview.js` | フロントマター (`parseFrontmatter`)、CJM太字救済 (`rescueCjkBold`)、数式/Mermaid保護 (`protectMathAndMermaid`)、GitHub Alerts / Fenced Divs (`preprocessFencedDivs`, `enhanceRenderedMarkdownHtml`)、CSS隔離 (`sanitizeCssText`, `scopeDocumentCss`)、HTMLサニタイズ (`sanitizeRenderedHtml`)、Mermaid直列描画 (`runMermaidSerialized`)、相対リンク簡易プレビュー (`openPresPreviewModal`, `navigateToHref`) |
| `06-outline-and-marp.js` | アウトライン (`buildMarkdownOutline`, `buildMarpOutline`, `appendLinkSections`)、Marpスライド分割・構築 (`splitMarpSlides`, `buildSlideElement`, `loadMarpThemeCss`)、はみ出し検知 (`measureMarpSlideOverflow`, `updateMarpOverflowIndicators`)、Markdown/Marp描画本体 (`renderMarkdownFile`)、スライド送りキーボード/ホイール制御 |
| `07-viewers-and-compare.js` | 各種専用ビューア・2画面比較・コード表示（約11,000行。下記セクション一覧を参照） |
| `08-vcs-history.js` | Git / `jj` colocate 履歴パネル (`#vcsDock`)、ブランチ/タグ切替、過去時点プレビュー・差分表示 (`renderVcsDock`, `renderVcsDiffContent`) |
| `09-folder-search.js` | フォルダ内全文検索モーダル (`#folderSearchModal`)、検索カテゴリ (`FS_EXT_CATEGORIES`)、`.gitignore` 判定 (`compileGitignoreRules`)、簡易プレビュー (`runFolderSearch`) |

#### `07-viewers-and-compare.js` 内部セクション構成
| 行範囲目安 | セクション | 主要関数 |
| :--- | :--- | :--- |
| L5〜 | Mermaid 単体 | `renderMermaidStandalone` |
| L45〜 | CSV / TSV | `drawCsvTable`（仮想スクロール・列検索・リサイズ・印刷展開） |
| L548〜 | Data Package | `renderDataPackageView`（`datapackage.json` シート切替） |
| L653〜 | JSON / JSONL | `renderJsonView`, `buildJsonContainer`（遅延ツリー・仮想テーブル） |
| L1759〜 | 設定ファイル | `parseIniWithComments`, `parseTomlWithComments`, `parseYamlWithComments`, `parseEnvWithComments`, `parsePropertiesWithComments`, `buildConfigContainer`, `renderConfigView` |
| L4430〜 | HTML / XML DOM | `parseDomDocument`, `buildDomContainer`, `renderDomView` |
| L5972〜 | スタイルシート | `parseStylesheet`, `buildStyleContainer`, `renderStyleView` |
| L8258〜 | Diff / Patch | `parseUnifiedDiff`, `buildDiffContainer`, `renderDiffView` |
| L8757〜 | ログ | `parseLogLines`, `buildLogContainer`, `renderLogView` |
| L9080〜 | コード・比較・初期化 | `extToLang`, `renderCodeView`, `wrapCompareWithRaw`, `mountCompareRightFilePane`, `openCompareRightFile`, `initPaneResizer`, ツリーキーボード操作、リロード時セッション復元 |

### CSS（`dev/src/css/`）と HTML（`dev/src/template.html`）

| ファイル | 役割 |
| :--- | :--- |
| `dev/src/template.html` | HTML骨格、CSPメタタグ、`<head>` 内リロードチラつき防止スクリプト（`mv_*` キー参照） |
| `01-base-layout.css` | CSS変数（`:root` / `[data-theme="dark"]`）・テーマ色、ヘッダー/サブバー、サイドバー、アウトライン、ピン留めUI |
| `02-markdown-and-marp.css` | Markdown 本文（`.md-body`）、GitHub Alerts、Marp スライド（`.marp-slide`）・グリッド・発表者ノート |
| `03-viewers-and-compare.css` | 2画面比較、CSV、JSON、設定ファイル、DOM、スタイルシート、Diff/Patch、Log、コードビューア |
| `04-modals-and-menus.css` | ドロップダウンメニュー、各種モーダル、プレゼン用ツール/終了メニュー、ライトボックス |
| `05-vcs-and-search.css` | VCS 履歴パネル（`#vcsDock`）、差分ビューア、フォルダ全文検索モーダル |
| `06-print.css` | `@media print` 印刷レイアウト（Markdown 改ページ、Marp 横1枚/縦2枚センタリング） |

---

## 3. よくある改造レシピ（逆引き）

* **色・テーマ・フォント・余白を変えたい**
  * `dev/src/css/01-base-layout.css` 先頭の `:root` および `[data-theme="dark"]` の CSS 変数を変更します。個別フォーマットの見た目は `02`〜`06` の該当 CSS を編集してください。
* **新しいファイル形式・拡張子に対応したい**
  1. `04-files-find-history.js` の `SUPPORTED_EXTS` と `classifyFileEntry()` / `getFileIcon()` に拡張子を追加。
  2. コードハイライトのみなら `07-viewers-and-compare.js` の `extToLang` へ追加。独自レンダラを作る場合は `04-files-find-history.js` の `openFile()` 内ディスパッチャと `07-viewers-and-compare.js` の `renderFileIntoRightPane()`（比較右ペイン用）へ分岐を追加。
  3. フォルダ全文検索の対象にする場合は `09-folder-search.js` の `FS_EXT_CATEGORIES` にも追加。
* **ショートカットキーを変更・追加したい**
  * `keydown` リスナは用途別に配置されています（`03`: モーダル `Esc`、`04`: `Ctrl+F`・履歴戻る、`06`: Marp スライド送り、`07`: ツリー移動・ペイン間移動、`09`: `Ctrl+Shift+F`）。入力欄フォーカス中（`INPUT` / `TEXTAREA` / `SELECT`）やモーダル表示中の誤発火を防ぐガードを必ず維持してください。
* **新しい設定項目（永続化付き）やメニュー項目を追加したい**
  * UI は `dev/src/template.html`（または各フォーマットの `addSubbarMenuBtn()`）、状態は `01-core-state.js` の `state` と `localStorage`（キー名は `mv_` 接頭辞を推奨）に追加します。
  * 「🗑️ 設定の初期化」で消えるよう `mv_` 接頭辞を使い、リロード時の初期描画に関わる設定は `template.html` の `<head>` 内同期スクリプトも合わせて更新してください。

---

## 4. 詳細ドキュメント・サンプル構成

* **機能概要・公開方針**: `README.md`（対応形式や主要機能を追加・変更した際は実態に合わせて同期すること）
* **ご利用ガイド（正本・アプリ連携先）**: `samples/01_guide.md`（操作手順・ショートカット・セキュリティポリシー付録Aを記載。アプリ内 `⋯` →「📖 ご利用ガイド」から直接参照されるためパスやファイル名を変更しないこと）
* **動作確認用サンプル**: `samples/`（配布同梱の体験用データ群・Marp 作成スキル `samples/skills/marp-slide/` を含む）および `dev/eval/`（Marp はみ出し検証 `overflow_test.md` や日本語スタイル検証用データ）。詳細一覧は `dev/DEVELOPMENT.md` 第1章を参照
* **仕様の詳細・ストレージ設計・各フォーマットの挙動**: `dev/spec/spec.md`（入口・設計ポリシー）および配下の `dev/spec/spec_*.md`
* **ビルド手順・手動検証チェックリスト・実装上の注意点**: `dev/DEVELOPMENT.md`
* **リモート配信サーバー（別構成）**: `server/mf-server.py`, `dev/libs/server-bridge.js`
