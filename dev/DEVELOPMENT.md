# MF Viewer 開発ガイド (`DEVELOPMENT.md`)

本書は、リポジトリ構成、開発ルール、ビルド・検証手順、および実装上の注意点をまとめた開発者向けドキュメントです。

---

## 1. リポジトリ構成

| パス | 役割 |
| :--- | :--- |
| `AGENTS.md` | AI エージェント向けの入口ガイド・コードマップ・改造レシピ |
| `viewer.html` | ビルド成果物（単一ファイル・配布対象）。**直接編集しないこと** |
| `README.md` | ユーザー向けの機能一覧・操作マニュアル（配布対象） |
| `LICENSE` | MIT ライセンス（配布対象） |
| `THIRD_PARTY_LICENSES.md` | 使用サードパーティ OSS のライセンス一覧（配布対象・ビルド時に埋め込み） |
| `samples/` | 配布同梱の動作確認・体験用サンプル群（ガイド `01_guide.md`・Marp見本 `02_slide.md`・カタログ・データ・DOM・設定・スタイル・Marp作成スキル `skills/marp-slide/` 等） |
| `dev/eval/` | 機能検証用の評価サンプル（`overflow_test.md`, `md_style_test.md`, `md_style_test.css`） |
| `dev/src/` | **ソース本体（正本）**。`template.html`（HTML骨格）、`css/`（`01`〜`06`）、`js/`（`01`〜`09`） |
| `dev/build_viewer.py` | `dev/src/` と `dev/libs/` を結合して `viewer.html` を生成するビルドスクリプト（`APP_VERSION` 定義を含む） |
| `dev/libs/` | インライン埋め込み用 OSS ライブラリ群、および独自モジュール（`git-reader.js`, `server-bridge.js`） |
| `server/mf-server.py` | リモート環境向けの読み取り専用 HTTP ブリッジサーバー（Python 3 標準ライブラリのみ） |
| `dev/spec/` | 機能仕様書（`spec.md` を入口に機能領域別の `spec_*.md` へ分割） |
| `dev/DEVELOPMENT.md` | 本ドキュメント（開発ルール・ビルド手順・検証チェックリスト・実装上の注意点） |
| `dev/HANDOFF.md` | メンテナ用のセッション引き継ぎログ（直近の作業メモ・次セッション確認事項） |

※ 配布時は `dev/` フォルダを削除するだけで配布可能な構成になります。

---

## 2. 開発ルール

1. **`viewer.html` を直接編集しない**
   * HTML / CSS / JavaScript の変更は必ず `dev/src/` または `dev/build_viewer.py` に対して行い、`python3 dev/build_viewer.py` で再生成する。
2. **完全オフライン・単一HTML・CSP制約を守る**
   * 外部 CDN・外部スクリプト・外部 CSS・外部フォントへの参照を追加しない（`template.html` の CSP で遮断される。外部画像 `img-src` のみ許可）。
   * 新規ライブラリは `dev/libs/` に配置し、`dev/build_viewer.py` の `load_lib()` 経由で埋め込む。`server/mf-server.py` 配信時のみサーバー側で CSP を `'self'` 許可に書き換える。
3. **既存ショートカット・操作系の互換性を維持する**
   * 新しいキーバインドやボタンを追加する際は、フォーカス管理（`#fileList` / `#contentArea` / 入力欄 / モーダル）および既存ショートカットとの非競合を確認する。
4. **JS 連結スコープの前提（ES Modules 非使用）**
   * `dev/src/js/01-*.js` 〜 `09-*.js` はビルド時に結合され、単一の即時関数（IIFE）内で共有スコープとして実行される（各ファイルの担当領域は `AGENTS.md` を参照）。
5. **バージョン表記とドキュメント同期**
   * `APP_VERSION` は `dev/build_viewer.py` 先頭で定義され、ビルド時に `APP_VERSION.YYYYMMDDhhmmss` 形式で「ℹ️ MF Viewerについて」モーダルに反映される。
   * 仕様や操作方法が変わった場合は `README.md`・`dev/spec/` 配下の該当仕様書・`samples/01_guide.md` を実態に合わせて更新する。
6. **バージョン管理**
   * 本リポジトリは Git と `jj`（Jujutsu）を colocate 運用しているが、フォーク環境では通常の `git` のみで問題なく運用できる。

---

## 3. ビルド・検証手順

### 3.1 ビルド

リポジトリルートで実行します（Python 3 標準ライブラリのみで動作）。

```bash
python3 dev/build_viewer.py
```

### 3.2 JavaScript 構文チェック（必須）

変更後は、連結前のソースおよびビルド後の `viewer.html` 内のスクリプトに対して `node --check` を実行します。

```bash
python3 -c '
import pathlib, re, subprocess, tempfile
joined_js = "\n".join(p.read_text(encoding="utf-8") for p in sorted(pathlib.Path("dev/src/js").glob("*.js")))
with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as f:
    f.write(joined_js)
    p_src = f.name
subprocess.run(["node", "--check", p_src], check=True)
html = open("viewer.html", encoding="utf-8").read()
scripts = re.findall(r"<script>([\s\S]*?)</script>", html)
with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as f:
    f.write(scripts[-1])
    p_out = f.name
subprocess.run(["node", "--check", p_out], check=True)
print("node --check passed")
'
```

### 3.3 ブラウザ動作確認チェックリスト

`viewer.html` をブラウザで開き、`samples/` フォルダを読み込んで確認します。

#### 基本 UI・リロード復元・メニュー
- [ ] タブタイトルが `ファイル名 - MF Viewer`（サーバー時は末尾に `(<serverName>)`）になること
- [ ] フォルダ・単体ファイル（D&D 含む）のリロード復元時に、案内画面やサイドバー開閉のチラつきが出ないこと
- [ ] 単体ファイルをドロップ／選択して開いた際、サイドバーがアニメーションなしで即座に折りたたまれること
- [ ] フォルダ表示時はサブバーパンくず先頭に `/` が表示され、単体ファイル／「📄 ファイル表示」時は非表示になること
- [ ] 非対応ファイルのドロップ／選択時に、モーダルや画面を閉じずインラインエラーと対応形式案内が出ること
- [ ] サイドバー各フォルダ内で「ファイルが上・サブフォルダが下」に並び、参照切れの「最近開いた項目」はクリック時に自動削除されること
- [ ] トップバー（「ファイル」左寄せ・ボタンのホバー／開状態ハイライト）およびメニュー・モーダルのすりガラス効果が正しく表示されること
- [ ] サブバーのファイル情報バッジとドキュメント内検索バー（`#findBar`）が重ならないこと
- [ ] `⋯` メニューからテーマ切替、「📖 ご利用ガイド」（誤フォルダ時エラー・キャッシュ再開・サーバーモード時フォールバック含む）、「🗑️ 設定の初期化」、「ℹ️ MF Viewerについて」（OSSライセンスモーダル含む）が動作すること

#### 通常 Markdown（`01_guide.md` / `catalog.md` / `dev/eval/md_style_test.md`）
- [ ] 50 KB 以上の読み込みでスピナーが表示され、ファイル情報バッジ（日時・行数・容量）が出ること
- [ ] Markdown 本文カードが最大幅 `1040px` で表示され、Mermaid 図がダークモード連動・GitHub 風ドロップシャドウで描画されること
- [ ] 通常 Markdown / Raw（1 画面）で下スクロール時にトップメニューが自動で隠れ、先頭に戻ると再表示すること
- [ ] ドロップダウンメニューからカーソルを外して 6 秒後に自動で閉じ、6 秒以内に戻ると維持されること
- [ ] 別ファイルへ切り替えて元のファイルへ戻った際、スクロール位置（Markdown / Raw 等）や Marp 通常表示のページ位置が復元されること
- [ ] アウトラインペイン初期幅がサイドバーと同幅（`280px`）で、階層折りたたみ・最下部末尾見出しハイライト・ブラウザバック時スクロール復元が動作すること
- [ ] `Space` / `↓` / `Backspace` / `↑` / `Shift+Space` で滑らかにスクロールし、通常 Markdown および Raw / コード表示で下スクロール時に「↑ 先頭へ戻る」ボタンが出て動作すること
- [ ] `css:` フロントマターが他 UI へ漏れず、GitHub Alerts・Fenced Divs（`:::`）・Pandoc 風属性・`.page-break`・日本語括弧隣接の `**...**` が正しく描画されること
- [ ] `<script>`・`<iframe>`・`on*` 属性・`javascript:` URL 等がサニタイズされ、外部通信が発生しないこと

#### Marp スライド（`02_slide.md` / `slides/*/*.md` / `dev/eval/overflow_test.md`）
- [ ] 1枚表示で表示領域に合わせて `960×540` 比率でスケーリングされ、縦横スクロールバーやページ送り時のチラつきが出ないこと
- [ ] カスタム `@theme` が自動適用され、キーボード（矢印・`Space`・`Home` / `End`）とマウスホイールでページ送りできること
- [ ] はみ出し時（`overflow_test.md` 等）にスライド右上 `⚠ はみ出し`・アウトライン・サブバーバッジが連動し、内部 `<pre>` 横スクロールを誤検知しないこと
- [ ] アウトラインにページ番号と「🖼️ ミニプレビュー」（初期 ON・リサイズ追従）が表示され、クリックで遷移できること
- [ ] 発表者ノートが右下ボタンから開閉でき、スライド移動に追従すること（履歴パネル開時は重ならないよう避けること）
- [ ] 「🗂️ 一覧表示」が中央寄せで崩れず、カードクリックで一覧解除されないこと（ノートありカードのみ右下アイコンから開閉可）

#### プレゼン表示・リンク簡易プレビュー・ライトボックス
- [ ] 「📽️ プレゼン表示」で全画面＋`960×540` 比例拡大になり、アウトラインは折りたたみ状態から `›` で引き出せること
- [ ] 左下ツールからレーザー／ペン（7色）／蛍光ペン／消しゴム／消去を切り替えられ、戻るボタンの確認メニューまたは `Esc` で「📄 ファイル表示」へ戻ること
- [ ] 相対リンククリックで簡易プレビューモーダルが開き、`#anchor` 自動スクロール・日本語アンカーデコード・Marp テーマ付きカード表示・モーダル内遷移が動作すること
- [ ] 「↗ 本体で開く」押下後のブラウザバックで、元のページ・スライド位置（プレゼン状態含む）へ戻ること
- [ ] プレゼン中の外部リンク（`http:` / `https:`）が独立ポップアップウィンドウで開くこと
- [ ] 埋め込み Mermaid 図・画像のクリックで起点展開ライトボックスが開き、ズーム・パンできること（描画ツール選択時は発火しないこと）

#### 2画面比較・表示モード・ペイン間フォーカス
- [ ] 「⚖️ 比較表示」で左プレビュー・右 Raw 表示になり、境界ドラッグで比率調整でき、切替・リロード時もスクロール位置が維持されること
- [ ] サイドバーの `◫` ボタンや比較右ペイン「📄 別のファイルを選ぶ...」から別ファイルを比較でき、`Raw / プレビュー` 切替・`⇄ 入替`・`✕` が動作すること
- [ ] アウトラインペイン・比較右ペインの開閉時、サイドバー・履歴パネルは固定幅のまま残りのペイン比率が保たれること
- [ ] スライド比較でメインペインを狭めても最小幅 `480px` で比例縮小＋横スクロールになり崩れないこと
- [ ] 「表示モード ▾」メニュー内のトグル操作でメニューが閉じず即時反映され、Raw 切替時も非該当項目が `disabled` 化され位置がずれないこと
- [ ] サイドバー選択中に `→` / `Space` でコンテンツ領域へフォーカス移動し、`Esc` でサイドバーへ戻ること（「📄 ファイル表示」時は `Esc` 無効）

#### Git / `jj` 履歴・差分表示（`🕒 履歴表示`）
- [ ] 手動開閉アニメーション・リロード時即座復元・幅リサイズ・ブランチ／タグ切り替えが動作すること
- [ ] 履歴パネルおよび「👁️ この時点を表示」の日時が正しい西暦で表示されること
- [ ] 差分表示時に比較元（旧）／比較先（新）が色分けハイライトされ、URL ハッシュ経由でリロード・ブラウザバック復元ができること

#### 検索・ファイルピン留め
- [ ] 「🔍 フォルダ内全文検索」（`Ctrl+Shift+F` / `Cmd+Shift+F`）でクリアボタン、AND / OR / フレーズ / 除外、4分類ポップアップ、`.gitignore` 連携、大小文字区別が機能すること
- [ ] 全文検索の右ペインプレビューでコード行番号・MD プレビュー切替・Marp ノート自動展開・図表ハイライト・`↗ 本体で開く` の検索語引き継ぎが動作すること
- [ ] 本体のドキュメント内検索（`Ctrl+F` / `Cmd+F`）で Mermaid `<foreignObject>` / SVG `<text>` / 数式ブロックが順送りハイライトされること
- [ ] フォルダ開き時にファイル名横のピン留めボタンでトップバーへショートカット追加・解除ができ、フォルダごとに記憶されること（欠損時は自動削除＋モーダル表示）

#### 印刷レイアウト（`Ctrl+P` / `Cmd+P` / 「🖨️ PDF / 印刷」）
- [ ] MD / Marp 表示時のみ「表示モード ▾」に「🖨️ PDF / 印刷」が表示され（Raw 時は無効、右上 `⋯` には非表示）、クリックで印刷プレビューが開くこと
- [ ] Marp 1枚表示の印刷で 16:9 全面フィットし、Mermaid が SVG 描画され、最終スライドの後ろに白紙ページが出ないこと
- [ ] 通常 Markdown の印刷でデフォルトのヘッダーが出ず、2ページ目以降も上下余白があり、コードブロックの色分け・`.page-break`・分割回避が維持されること
- [ ] CSV 仮想スクロール時も印刷プレビューで先頭行以降が展開表示されること

#### 各種専用ビューア
- [ ] **コード / テキスト / Raw**: ライトモード時は明るい背景、メイン表示時は最大幅 `1280px` 中央寄せになること
- [ ] **CSV / TSV / Data Package**: 仮想スクロール・列絞り込み・列幅リサイズ・セル／行ダブルクリック詳細モーダル・`datapackage.json` シート切替（Raw からの復帰含む）が動作すること
- [ ] **JSON / JSONL**: ツリーの遅延チャンク展開・パスコピー・絞り込み、`telemetry.jsonl` のデフォルトテーブル表示とソートが動作すること
- [ ] **設定ファイル（INI / TOML / YAML / .env / .properties）**: 折りたたみ・配列テーブル・コメント/型バッジ・絞り込み・JSON コピー・機密マスク・複数ドキュメント/マージキーが動作すること
- [ ] **HTML / XML DOM**: 行クリック開閉時のスクロール位置固定、テキスト/CSS/XPath 検索、パスバー、右インスペクタ、断片 HTML パースが動作すること
- [ ] **スタイルシート（CSS / SCSS / LESS）**: パレット変換・WCAG コントラスト試算（任意背景含む）・未使用変数／重複宣言検出・`@import` 連携・詳細度バッジ・クイックフィルタが動作すること
- [ ] **Diff / Patch・ログ**: Unified / Split（50%固定・独立横スクロール）切替、ログのレベル別ピル絞り込み・スタックトレース折りたたみが動作すること
- [ ] **全ファイル表示・拡張子なし判定**: 「👁️ 全ファイル表示」でバイナリ／未対応ファイルの表示切替ができ、`Dockerfile` や `no_ext_txt/` の自動判定・ハイライトが効くこと

#### 大容量ファイル対応（5MB 超 CSV / 2MB 超 JSONL・Log・RAW / フォルダ全文検索）
- [ ] **仮想スクロールと比例スクロールバー**: 5 MB 超の CSV/TSV や 2 MB 超の JSONL/Log/RAW で仮想スクロールが有効になり、末尾ジャンプ時に空白化せず正確な総行数が確定すること
- [ ] **JSONL テーブル／ツリー連携**: 大容量 JSONL でツリー・テーブル双方が 1 始まり通し行番号で表示され、切替時に先頭行位置が同期しツールバーが上部固定されること
- [ ] **Enter 確定の全行絞り込み・ドキュメント内検索**: 大容量 CSV/TSV・JSONL・Log の全行絞り込みおよび `Ctrl/Cmd+F` 検索が `Enter` 確定で非同期チャンク走査（上限 5,000 件）し、該当行へジャンプ＆ハイライトすること
- [ ] **フォルダ全文検索の大容量対応**: 通常 4 MB・MD/Marp 16 MB 上限でスキャンされ、超過時はステータス欄の `⚠️ 一部のみ N` ボタンからモーダルが開き（検索モーダル前面に表示）、クリックで本体＋ドキュメント内検索へ引き継げること（2 MB 超は右ペイン ±100 行抜粋プレビュー）

### 3.4 ブラウザ上の保存データ初期化（初期挙動の確認）

`file://` オリジン上の他ページデータを消さずに MF Viewer の設定・履歴・保存ハンドルのみを初期化する場合は、DevTools の **Console** から以下を実行します。

```js
Object.keys(localStorage)
  .filter(k => k.startsWith('mv_'))
  .forEach(k => localStorage.removeItem(k));
indexedDB.deleteDatabase('multi_viewer_db');
location.replace(location.href.split('#')[0]);
```

---

## 4. 実装上の注意点（変更時のハマりポイント）

機能仕様の詳細は `dev/spec/spec.md`（および該当の `dev/spec/spec_*.md`）を参照してください。以下はコード改修時に踏みやすい制約と設計上の注意点です。

* **ソース分割とプレースホルダー（`dev/build_viewer.py`）**
  * `build_viewer.py` は `template.html` 内の `<!-- __INLINE_STYLES__ -->`、`/* __HLJS_CSS__ */`、`<!-- __INLINE_LIBS__ -->`、`<!-- __APP_SCRIPT__ -->`、`__APP_VERSION__` を置換して単一 HTML を生成します。ライブラリ埋め込み時の `</script>` エスケープ処理を維持してください。
* **`localStorage` キーと `<head>` 同期スクリプト（`dev/src/template.html`）**
  * 永続化キー一覧は `dev/spec/spec_storage_and_io.md` を参照してください。新規キーは「🗑️ 設定の初期化」で一括削除できるよう必ず `mv_` 接頭辞を付け、リロード時の初期チラつき防止に関わるキー（テーマ・サイドバー・表示モード等）を変更・追加する場合は `template.html` 内 `<head>` の同期スクリプトも同時に更新してください。
* **ペイン幅比率とリサイズ時のトランジション（`01-core-state.js`）**
  * `.sidebar`（ファイル一覧）と `.vcs-dock`（履歴パネル）は固定幅（`px`）とし、残りの幅を `outline`・`mainLeft`・`compareRight` の 3 領域で `state.paneWeights` の比率に応じて比例配分します。
  * サイドバー開閉時は CSS トランジション完了後の `setTimeout` で再計算すると 2 段階アニメーションになるため、トグル直後に一度だけ `applyProportionalPaneWidths()` を呼んでください。
* **比較・Raw 切替時のスクロール位置維持（`01-core-state.js`, `04-files-find-history.js`）**
  * `openFile({ preserveViewState: true })` や比較・Raw トグル時は、`captureContentScrollState()` / `restoreContentScrollState()` でメイン領域および内部スクロールコンテナの比率を退避・復元しています。新しい独自スクロールコンテナを追加する場合は対象に加えてください。
* **`file-view-mode` の高さ計算（`01-base-layout.css`, `03-viewers-and-compare.css`）**
  * `body.file-view-mode` 時は `header.topbar`（`52px`）が非表示になるため、CSV・画像・PanZoom・コード・PDF・DOM ビューア（`.dom-workspace`）の `calc(100vh - ...)` を個別に上書きしています。新しいフルハイト要素を追加する場合は `body.file-view-mode` 側の高さも合わせて調整してください。
* **Marp ページネーションのセレクタ（`06-outline-and-marp.js`）**
  * キーボード・ホイールハンドラは `.slide-controls .slide-first-btn` / `.slide-prev-btn` / `.slide-next-btn` / `.slide-last-btn` をクラス名で参照しています。`:first-child` / `:last-child` 等の構造依存セレクタに戻さないでください。
* **Marp はみ出し検知（`06-outline-and-marp.js`）**
  * スライド内の `<pre>` / `.hljs` 横スクロールを誤って溢れ扱いしないよう、`measureMarpSlideOverflow()` では `.marp-inner` 自身の `scrollHeight - clientHeight > 2` および `scrollWidth - clientWidth > 2` のみを計測しています。
* **Mermaid 描画の直列化と `.marp-slide-frame` 幅上限（`05-markdown-and-preview.js`, `02-presentation-and-print.js`）**
  * `mermaid.run()` を複数箇所（サムネイルと印刷用デッキ等）から並列呼び出しすると描画競合で生テキストになるため、必ず `runMermaidSerialized()`（`mermaidRenderQueue`）を経由してください。
  * `.marp-slide-frame` は CSS で `max-width: 960px` を持つため、通常プレビューやプレゼン拡大時は `updatePresentationSlideScale()` 内で `frameEl.style.maxWidth = 'none'` を指定して上書きしています。
* **日本語強調救済の実行順序と CSS スコープ（`05-markdown-and-preview.js`）**
  * `rescueCjkBold()` は `protectMathAndMermaid()` 内でコードブロック／インラインコードを退避した直後、数式保護の前に実行する必要があります（コードや数式内の `*` を誤変換しないため）。
  * フロントマターの `css:` は `scopeDocumentCss()` で `@scope (.md-body)` に包んで適用しているため、外部 CSS がビューア UI に影響しない設計を維持してください。
* **簡易プレビューのテーマ CSS 排他とプレゼン履歴保護（`05-markdown-and-preview.js`, `02-presentation-and-print.js`）**
  * `#presPreviewModal` で Marp テーマ CSS を読み込む際は、背景の `state.customStyleEl` を上書きせず一時 `disabled = true` にして専用の `presPreviewStyleEl` を使い、`closePresPreviewModal()` で復元しています。
  * プレゼンモードから「↗ 本体で開く」へ遷移する際は、`saveScrollStateToHistory()` 後に `skipPreSaveScroll: true` を渡して元の `history.state.presentationMode = true` が上書きされないよう保護しています。
* **印刷ヘッダー・フッター制御（`02-presentation-and-print.js`）**
  * `state.activeDocPrintHeader` でフロントマターの `print_header: false` を保持し、`preparePrintHeader()` が一時 `<style>` で `@page` 余白を調整してブラウザ標準のヘッダー・フッターを消去しています。
* **スタイルシートプレビューの独立性と Node テスト対応（`07-viewers-and-compare.js`）**
  * `buildStyleContainer()` は `outlineList` に依存せず自己完結しているため、2画面比較の比較右ペインでもそのまま動作します。
  * 色パーサ `parseCssColorToRgba()` は主要色辞書 `CSS_NAMED_COLOR_RGBA`（抽出用 Set `CSS_NAMED_COLORS` と別名）＋ `canvas` 2D フォールバック構成としており、`document === undefined` の Node.js 単体テストでも動作するよう維持してください。
* **大容量ファイル・仮想スクロール・モーダル重なり順（`07-viewers-and-compare.js`, `04-files-find-history.js`, `09-folder-search.js`）**
  * 仮想スクロールのスペーサー高さはブラウザのレイアウト上限による空白化を防ぐため `MAX_VIRTUAL_H = 400000` に制限し、比例スケーリング（`computeVirtualScrollTopForIndex` 等）を行っています。
  * 大容量ビューアの `Ctrl/Cmd+F` 検索は `state.virtualFindApi` を介して動作し、`openFile()` 時に必ずリセットされます。新規の仮想ビューアを追加する場合は `findMatches` / `jumpToMatch` / `redraw` を実装してください。
  * フォルダ全文検索モーダル（`.modal-backdrop`, `z-index: 10000`）の上から開く「一部のみ検索」モーダル（`.fs-partial-modal-backdrop`）は `z-index: 10030` を維持し、背面に隠れないようにしてください。
