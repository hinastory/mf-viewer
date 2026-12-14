# MF Viewer 開発・引き継ぎガイド (`DEVELOPMENT.md`)

本書は、次期開発セッションや他の開発者が迷わず改修・ビルド・リリースを進められるよう、リポジトリ構成、開発ルール、検証手順、および実装上の注意点をまとめたドキュメントです。

---

## 1. リポジトリ構成

| パス | 役割 |
| :--- | :--- |
| `viewer.html` | ビルド成果物（単一ファイル・配布対象）。**直接編集しないこと** |
| `README.md` | ユーザー向けの機能一覧・操作マニュアル（配布対象） |
| `LICENSE` | MIT ライセンス（配布対象） |
| `THIRD_PARTY_LICENSES.md` | 使用サードパーティ OSS のライセンス一覧・著作権表示（配布対象・ビルド時に `viewer.html` へ埋め込み） |
| `samples/` | 動作確認・体験用サンプル（配布対象：`01_guide.md`, `02_slide.md`, `03_architecture.mmd`, `04_version_control.md`, `assets/`, `catalog/`（高品質カタログ見本）, `data/`（`metrics.csv`, `large_sample.csv`, `sample.tsv`, `schema.json`, `telemetry.jsonl`, `workbook/datapackage.json`）, `dom/`（`sample.html`, `sample-fragment.html`, `sample.xml`）, `others/`（`bin_test/`, `no_ext_txt/`, `sample.*`, `sample.patch`, `sample.log`）, `settings/`（`sample.ini`, `sample.toml`, `sample.yaml`）, `style/`（`sample_design_system.css`, `sample_dashboard.scss`, `sample_theme.less`）, `slides/`） |
| `dev/eval/` | 機能検証用の評価サンプル（`overflow_test.md`, `md_style_test.md`, `md_style_test.css`） |
| `dev/src/` | **ソース本体（正本）**。`template.html`（HTML骨格）、`css/`（`01-*.css`〜`06-*.css` の機能別スタイルシート）、`js/`（`01-*.js`〜`09-*.js` の機能別アプリケーションロジック） |
| `dev/build_viewer.py` | `dev/src/` と `dev/libs/` を結合してルートの `viewer.html` を生成するビルドスクリプト（バージョン定義 `APP_VERSION` を含む） |
| `dev/libs/` | `viewer.html` にインライン埋め込みするオフライン用サードパーティ OSS ライブラリ群（`marked.min.js`, `papaparse.min.js`, `mermaid.min.js`, `tex-svg.js`, `highlight.min.js`, `hljs-dark.min.css`）および、MF Viewer 本体の独自コード（サードパーティ OSS ではない）である `git-reader.js`・サーバー配信時注入用の `server-bridge.js` |
| `server/mf-server.py` | リモートコンテナ等向けの読み取り専用 HTTP ブリッジサーバー（Python 3 標準ライブラリのみ、配信時のみ `server-bridge.js` を注入） |
| `dev/spec.md` | 技術仕様書（アーキテクチャ、ストレージ設計、フォーマット別レンダリング仕様） |
| `dev/DEVELOPMENT.md` | 本ドキュメント（開発ルール・ビルド手順・引き継ぎ事項） |

※ 配布時は `dev/` フォルダを削除するだけで配布可能な構成になります。

---

## 2. 開発ルール

1. **`viewer.html` を直接編集しない**
   * HTML / CSS / JavaScript の変更は必ず `dev/src/`（`template.html` / `css/*.css` / `js/*.js`）または `dev/build_viewer.py` に対して行い、`python3 dev/build_viewer.py` で `viewer.html` を再生成する。
2. **完全オフライン・単一HTML・CSP制約を守る**
   * 外部CDNや外部フォントへの参照を追加しない（`template.html` の CSP でも `connect-src 'none'`・外部スクリプト/CSS/フォント禁止を強制している。外部画像 `img-src` のみ表示互換のため許可）。新規ライブラリが必要な場合は `dev/libs/` に配置し、`dev/build_viewer.py` の `load_lib()` 経由で埋め込む（`</script>` エスケープ処理を維持すること）。`server/mf-server.py` 配信時のみサーバー側で CSP を `'self'` 許可に書き換える。
3. **既存ショートカット・操作系の互換性を維持する**
   * 新しいキーバインドやボタンを追加する際は、既存のフォーカス管理（`#fileList` / `#contentArea` / 入力欄 / モーダル）および既存のショートカットと競合しないことを確認する。
4. **ドキュメント・バージョニング**
   * `dev/build_viewer.py` 先頭の `APP_VERSION`（現在 `"0.9.25"`）は、**ユーザーからバージョン更新の指示があった場合にのみ**パッチバージョンを `1` ずつ（例: `0.9.25` → `0.9.26`）更新する（通常の改修や UI 変更ごとに自動で上げない）。仕様や操作方法が変わった場合は `README.md` と `dev/spec.md` を実態に合わせて更新する。
   * ビルド時に生成される `version_str = f"{APP_VERSION}.{datetime.now().strftime('%Y%m%d%H%M%S')}"` は、右上 `⋯` メニューの「ℹ️ MF Viewerについて」モーダル（`#aboutModal`）に表示される（メニューバーには表示しない）。
5. **バージョン管理（`jj` 推奨・なければ `git`）**
   * このリポジトリは Git と `jj`（Jujutsu）を colocate 運用しているため、コミット・履歴操作は **`jj` の利用を推奨** する（環境によっては `/opt/homebrew/bin/jj` を参照）。コミット時は `jj commit -m "..."` 後に `jj bookmark set main -r @-` で `main` ブックマークも合わせて更新する。
   * `jj` がインストールされていない環境や利用できない場合は、従来通り `git` を使用して問題ない。

---

## 3. ビルド・検証手順

### 3.1 ビルド

リポジトリルートで以下を実行します（Python 3 標準ライブラリのみで動作します）。

```bash
python3 dev/build_viewer.py
```

### 3.2 JavaScript 構文チェック（必須）

編集中の `dev/src/js/*.js` を結合したスクリプトおよび、ビルド後の `viewer.html` 内の最後の `<script>` ブロック（アプリケーション本体）を抽出して `node --check` で構文エラーがないことを必ず確認します。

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

`viewer.html` をブラウザで開き、`samples/` フォルダを読み込んで以下を確認します。

* **リロード復元・左ペイン・メニュー・タブタイトル**:
  * ブラウザのタブタイトルが `ファイル名 - MF Viewer`（フォルダ名なし、サーバーモード時は `ファイル名 - MF Viewer (<serverName>)`）で表示されること。
  * 前回フォルダの自動復元時に、一瞬だけドラッグ＆ドロップ案内画面がチラつかないこと（`<head>` 内同期スクリプトによる `mv-restoring` / `mv-restoring-file-view` 制御）。
  * トップバーの「ファイル」ボタンが `MF Viewer` 横に左寄せ配置され、トップバーの光沢グラデーション・各ボタン（`☰`・`ファイル`・`⋯`・`表示モード ▾`）のホバーおよびプルダウン開状態ハイライトが適切に表示されること。また、ドロップダウンメニューとモーダル外枠にすりガラス効果（ぼかし・透け感）が効き、モーダル内テキストの可読性が保たれていること。
  * サブバーのファイル情報バッジ（`.file-meta-info`）とドキュメント内検索バー（`#findBar`）が重ならないこと。
  * 左ペイン各フォルダ内で「ファイルが上・サブフォルダが下」に並ぶこと。
  * 右上 `⋯` メニューのテーマ切替（ダークモード時も Markdown リンクが視認しやすいこと）、「📖 ご利用ガイド」のフォルダ選択・誤フォルダ時エラー・キャッシュ再オープン（サーバーモードでルート配下にない場合は親ディレクトリの `samples/01_guide.md` を開けること）、「🗑️ 設定の初期化」（`#resetSettingsModal` 確認後に `mv_*` と `multi_viewer_db` が削除され初期状態へ戻ること）、および「ℹ️ MF Viewerについて」モーダル（バージョン表記・`OK` / `Copy` / `Esc` で閉じる動作、「📜 オープンソースライセンス」ボタンから `#licensesModal` が開き OSS 一覧表示・コピー・閉じる／背景クリック／`Esc` が動作すること）が機能すること。
  * 参照切れの「最近開いた項目」をクリック時に履歴から自動削除されること。
* **通常 Markdown（`01_guide.md`・`samples/catalog/catalog.md`・`dev/eval/md_style_test.md`）**:
  * ファイル情報バッジ（変更日時・行数・容量）の表示と、50 KB 以上のファイル読み込み時のスピナー表示。
  * 初期化後のナビゲーション（`.outline-dock`）デフォルト幅がファイルパネル（`280px`）と同一であり、アウトラインの階層ツリー折りたたみ、最下部スクロール時の末尾見出しハイライト、外部リンクアイコン表示、および別ファイル遷移後のブラウザバック時に元のスクロール位置へ戻ること。
  * `Space` / `↓` / `Backspace` / `↑` / `Shift+Space` での滑らかなスクロール。
  * 下スクロール時の右下「↑ 先頭へ戻る」ボタンの表示・クリック復帰。
  * `css:` フロントマター読み込み（`@scope (.md-body)` により他UIへ漏れないこと）、GitHub Alerts・Fenced Divs（`:::`）・Pandoc風属性（`{.class #id width=...}`）・`.page-break` の表示が正しく反映されること。
  * 日本語句読点・括弧隣接の `**「...」**` や `**（...）**` が正しく太字レンダリングされること（`rescueCjkBold`）。
  * Markdown / Marp 内の `<script>`・`<iframe>`・`on*` 属性・`javascript:` URL 等がサニタイズされ、外部通信が発生しないこと（`img-src` 除く）。
* **Marp スライド（`02_slide.md`・`slides/*/*.md`・`dev/eval/overflow_test.md`）**:
  * 上部にプレゼンタイトル、下部に1枚表示ページネーション（`⏮ 先頭` / `◀ 前へ` / `次へ ▶` / `最後 ⏭`）が配置され、ページ送り時にチラつきがないこと。
  * 1枚表示の通常プレビューで表示領域の横幅90%・縦幅の両方に合わせて `960×540` 比率でスケーリングされ、横・縦スクロールバーが出ないこと。
  * カスタム `@theme`（`samples/slides/themes/organization-green.css` 等）が自動読み込み・適用されること。
  * `dev/eval/overflow_test.md` 等で縦・横のはみ出し時にスライド右上 `⚠ はみ出し`・アウトラインバッジ・サブバー `#marpOverflowBadge`（クリックで順次ジャンプ）が表示され、内部 `<pre>`/`.hljs` の横スクロールは誤検知しないこと（プレゼン・印刷時は非表示）。
  * キーボード（`Space` / `→` / `↓` / `←` / `↑` / `Backspace` / `Home` / `End`）とマウスホイール上下（しきい値 `100px`・クールダウン `450ms`）のページ送り。
  * アウトラインの各項目にページ番号が表示され、「🖼️ ミニプレビュー」（初期値 ON）の切り替えで縮小サムネイル表示・幅リサイズ追従・クリック遷移ができること。
  * 右下の吹き出しボタンからモードレスの発表者ノートポップアップが開閉し、スライド移動に追従すること（履歴表示パネルを開いているときは自動で左へ避けて重ならないこと）。
  * 一覧グリッド表示（`🗂️ 一覧表示`）が中央寄せで表示され、`960×540` の比例縮小により縦スクロールバーや配置崩れがないこと（カードクリックでは一覧が解除されず、発表者ノートがあるスライドは右下にノートアイコンが表示されてクリックでトグル開閉でき、右下の常設 FAB は非表示になること）。
* **比較表示（`⚖️ 比較表示`・2画面ファイル比較）**:
  * Markdown / Marp / Mermaid / CSV / JSON / 設定ファイル（INI / TOML / YAML）/ SVG で左にプレビュー・右にRaw表示が並び、境界線ドラッグで比率調整できること。
  * 比較表示やRaw表示へ切り替えた際（および戻した際）に閲覧していたスクロール位置が維持されること。
  * 左ペイン（ファイル一覧）・履歴パネルは固定幅のまま、アウトラインパネルや比較パネルを開閉した際に残りのペイン（アウトライン／左メイン／比較右）の横幅比率が保たれ、サイドバー開閉時に2段階アニメーションにならないこと。
  * 左ペインファイル行のホバー `◫` ボタンや右ペインヘッダーの `📄 別のファイルを選ぶ...`（`#comparePickModal`）から別ファイルを並べて比較でき、`📝 Raw` / `✨ プレビュー` 切替・`⇄ 入替`・`✕` が動作すること。
  * 本体の表示モード切替（Raw表示・一覧表示・折り返し等）やリロード時（URLハッシュ `#file=...&compare=...` / `mv_last_compare`）にも比較用右ペインが維持されること。
  * 比較表示パネルが右から滑らかにスライド開閉し、右ペインのコードビューで横スクロールバーが常に画面下端に表示されること。
  * スライド比較時に左ペインを狭めても最小幅 `480px` で比例縮小＋横スクロールになり崩れないこと。
* **プレゼン表示（Markdown / Marp）・リンク簡易プレビュー**:
  * サブバー「表示モード ▾」→「📽️ プレゼン表示」でブラウザ全画面表示になり、スライドが `960×540` 比率のまま画面サイズに比例拡大されること。アウトラインは折りたたみ状態で `›` ボタンから引き出せること。
  * 左下のツールボタン（`#presToolBtn`）からレーザー／ペン（7色）／蛍光ペン（黄色・乗算合成）／消しゴム／描画消去を切り替えられ、ポインタ形状も切り替わること。
  * 左下の戻るアイコン（`#presExitBtn`）押下で終了確認プルダウン（「🚪 プレゼンを終了」）が開き、選択または `Esc` キーで「📄 ファイル表示」モードへ移行すること。
  * 通常表示・プレゼン表示ともに、相対リンクをクリックすると `#presPreviewModal` が開き、見出しアンカー（`#anchor`）付きリンクで該当見出しへ自動スクロールすること、また日本語アンカー付きパスがデコード表示されること。Marp スライドはテーマ CSS 付きのスライドカードで表示され、モーダル内の相対リンクも続けて切り替えられること。「📄 ファイルを表示」押下で実ファイル（プレゼン中からはファイル表示モード）へ遷移し、ブラウザバックで元のページ・スライド位置（プレゼン状態含む）へ戻ること。
  * プレゼン表示中に `http:` / `https:` の外部リンクをクリックすると、新しいタブではなく独立したポップアップウィンドウで開くこと（Windows では全画面の上に重なり、macOS の OS フルスクリーンでは通常 Space へ切り替わる）。
* **ペイン間フォーカス・表示モードメニュー**:
  * 左ペインでファイル選択中に `→` / `Space` で右ペインへ移動し、`Esc` で左ペインへ戻ること。
  * サブバー右端「表示モード ▾」→「📄 ファイル表示」で上部バー・左ペインが隠れ、その状態では `Esc` に反応しないこと。
  * 「表示モード ▾」内の各トグル項目（`📄 ファイル表示`・`🗂️ 一覧表示`・`🖼️ ミニプレビュー`・`🕒 履歴表示`・`⚖️ 比較表示`・`📝 Raw表示`・`↩️ 折り返し`・`1行目がヘッダー` 等）をクリックした際、メニューを閉じずにチェックマーク（`✓`）と背景が即時更新され（項目間も `2px` 分離表示）、Raw 表示切替時などで非該当項目が無効化されてメニュー位置がずれないこと。またリロードおよび左ペインのファイル切替時（「📄 ファイル表示」「📽️ プレゼン表示」以外）も維持されること。
* **Git / jj 履歴・差分表示（`🕒 履歴表示`）**:
  * 履歴パネルの手動開閉アニメーション、リロード復元時のアニメーションなし即時表示、幅リサイズ、および発表者ノート／先頭へ戻るボタンが履歴パネルを避けて配置されること。
  * 差分表示時に履歴パネル上で比較元（旧）と比較先（新）が色分けハイライト表示され、URL ハッシュによりリロード・ブックマーク・ブラウザの戻る／進むで差分表示が復元されること。
* **埋め込み図・画像のライトボックス拡大表示と UI アニメーション**: Markdown / Marp 内の埋め込み Mermaid 図や画像をクリックして、クリック位置を起点に展開する横長ライトボックス（`#mediaLightboxModal`）が開き、小さい図もフィット時に拡大表示・ズーム・パン移動できること（プレゼンモードで描画ツール選択時は発火しないこと）。また `#presPreviewModal` の起点展開、`.pres-exit-menu` / `.pres-tool-menu` / `.dropdown-menu` / `.vcs-ref-popover` / `.modal-card` / `.drop-overlay` の開閉アニメーション、および `prefers-reduced-motion` 設定時のモーション抑制が機能すること。
* **印刷レイアウト（`Ctrl+P` / `Cmd+P`）**: 右上 `⋯` メニューに印刷項目がないこと。`samples/catalog/catalog.md` で `.page-break` による改ページ、`.md-alert` / `.card` / `tr` の途中分割回避、および `print_header: false` による印刷ヘッダー・フッター・ページ番号の非表示化が機能すること。Marp 1枚表示から印刷プレビューを開いた際、Mermaid 図が SVG 描画されていること、横向きで1ページ1枚・縦向きで1ページ2枚表示になり、どちらも上下センタリングされていること。また CSV 仮想スクロール時も印刷プレビューで先頭行以降が展開表示されること。
* **フォルダ内全文検索・ドキュメント内検索拡張**:
  * 「ファイル」→「🔍 全文検索」（または `Ctrl+Shift+F` / `Cmd+Shift+F`）で `#folderSearchModal` が開き、検索窓右端の `✕` クリアボタン、AND（スペース）／`OR`／`|`／`"..."` フレーズ／`-語句` 除外検索、4分類（ドキュメント / 設定・レンダリング用・データ・言語）のホバー拡張子ポップアップ、`.gitignore に従う`（デフォルトON）、`Aa 大文字/小文字を区別` が機能すること。
  * 右ペインの簡易プレビューでコード行番号・ハイライト・該当行スクロール、`.md` / `.markdown` での `✨ プレビュー` / `📝 Raw表示` 切替（Marp スライドの見切れなし正確なジャンプ、ヒットした発表者ノート `.fs-marp-notes` の自動展開、通常 Markdown での見出し・Mermaid 図内ノードへの正確なジャンプ、Mermaid `<foreignObject>`・SVG `<text>` ハイライト、数式ブロック強調含む）、および `↗ 本体で開く` による検索語引き継ぎが動作すること。
  * 本体のドキュメント内検索（`Ctrl+F` / `Cmd+F`）でも Mermaid `<foreignObject>` の `<mark>` ハイライト、SVG `<text>` の背面矩形＋文字色強調（`.current` でオレンジ切替）、および数式ブロック強調が順送り対象になること。
* **ファイルピン留め（フォルダ開き時）**: ファイル名横の `#pinFileBtn` をクリックすると横向きから縦向きに切り替わり、トップバー「ファイル」横にショートカットが追加されること。ショートカットクリックで該当ファイルへ遷移し、再度ピンをクリックすると解除されてメニューバーからも消えること。ピン留め状態が開いたフォルダごとに記憶され、存在しないファイルのショートカットをクリックした際に `#pinMissingModal` が表示されてピンから自動削除されること。
* **コード / テキスト / Raw表示（`LICENSE`, `others/sample.txt`, `dev/build_viewer.py` 等）**: ライトモード時は `.code-viewer` が明るい背景（`var(--surface)` ＋ GitHub Light 配色）で表示され、ダークモード時は `#0d1117` 背景になること。またソースコード・TXT・各種 Raw 表示のすべてがメイン表示で最大幅 `1280px`・中央寄せになり（2画面比較ペインおよび全文検索プレビュー内では全幅）、大画面でも余白が揃って見やすいこと。
* **Diff / Patch・ログ（`others/sample.patch`, `others/sample.log`）**: `.patch` / `.diff` でファイル別カード・変更箇所ジャンプ・Unified／Split（50%/50% 固定・折り返し OFF 時の左右独立横スクロール）切替・Raw/比較が動作し、`.log` でレベル別件数ピル絞り込み・キーワード検索・タイムスタンプ色分け・スタックトレース折りたたみ・500 行チャンク表示・Raw/比較が動作すること。
* **CSV / Mermaid / 画像 / JSON・JSONL / Data Package**: CSV 仮想スクロール、列絞り込み、列幅リサイズ、ズーム・パン（ダークモードでも `-` / `+` アイコンが明瞭に見えること）、Raw表示が正常に動作すること。`data/schema.json` でツリー行全体クリック開閉・階層指定（1〜3）・ホバー時パス/値コピー・JSONPathバー・キー/値絞り込みが動作し、`data/telemetry.jsonl`（2,000行）でデフォルト `📊 テーブル` 表示（仮想スクロール・ソート・`✕ ソート解除`・列幅リサイズ・`#` 行詳細／セル詳細モーダル・印刷展開）および `🌳 ツリー` 切替時の 200 件チャンク展開・遅延 DOM 生成が動作すること。また `data/workbook/datapackage.json` で `🧩 JSONソース` → `📝 Raw表示` に切り替えても `📊 シート表示` ボタンが維持されてシート表示へ戻れること。
* **設定ファイル（`settings/sample.{ini,toml,yaml}`）**: セクション折りたたみ、`[[...]]` 配列テーブルの表形式表示、型/YAMLタグバッジ（`.config-type-badge` / `.config-tag-badge`）、コメント・型列トグル、絞り込み入力欄（`width: 240px` でプレースホルダが途切れないこと）、`📋 JSONコピー`、セル/行ダブルクリック詳細モーダル、YAML 複数行スカラー・タグ・マージキー（`<<:`）・複数ドキュメント（`---` / `...`）、Raw表示切替、2画面比較が動作すること。
* **HTML / XML DOM ビューア（`dom/sample.html`, `dom/sample-fragment.html`, `dom/sample.xml`, `.xhtml`）**: 行全体クリックでの選択＋開閉（開閉時にクリック行の画面上位置がずれないこと）、テキスト・CSS・XPath 3モード検索、上部 `CSS:` / `XPath:` パスバー、右側の詳細パネル開閉・幅リサイズ（比較表示時は初期折りたたみ、比較右ペインでは非表示＋ダブルクリックモーダル）、属性省略・コメントトグル、整形コピー、Raw表示・2画面比較（`.dom-tree-pane` スクロール同期）、断片HTMLの `<template>` 経由パースが動作すること。
* **スタイルシートプレビュー（`style/sample_design_system.css`, `style/sample_dashboard.scss`, `style/sample_theme.less`）**: `🎨 パレット & 変数` で元の表記/HEX/RGB/HSL切替・コピー、使用回数/出現行/色相順ソート、白/暗背景および任意背景色指定によるWCAGコントラスト比試算、`🔍` によるルール一覧ジャンプ、変数連鎖解決（`--*`/`$`/`@`）と未使用変数の強調表示・`未使用のみ` 絞り込み、`🌳 ルール一覧` で `@import` / `@use` / `@forward` 参照先の `👁️ プレビュー` / `↗ 開く` 連携、ネスト展開に基づく詳細度 `(a,b,c)` バッジ、`gradient`/`box-shadow`/`border-radius` プレビュー、同一ルール内重複宣言のハイライト、7行以上の長文コメント折りたたみ、クイックフィルタ（`色あり` / `変数あり` / `!important` / `重複宣言` / `@ルール`）、Raw表示・2画面比較が動作すること。
* **全ファイル表示・拡張子なしテキスト判定・Dockerfile/Makefile（`others/no_ext_txt/`, `others/bin_test/`）**: 「ファイル」→「👁️ 全ファイル表示」のチェック切替で未対応・バイナリファイル（`.DS_Store`・`bin_test/*` 等）の表示／非表示が切り替わり、未対応ファイル選択時に中央メッセージ（説明文1行収まり）と検索・表示モード等の無効化が正しく行われること。また `no_ext_txt/` 配下の拡張子なしファイルが中身に応じて `MD` / `TXT` / `INI` / `DOCKER` / `MAKE` / `PY` / `JSON` / `XML` / `HTML` 等として自動判定され、`Dockerfile` にシンタックスハイライトが効くこと。

### 3.4 ブラウザ上の保存データ初期化（初期挙動の確認）

`file://` オリジン上の別ページのデータまで消さずに MF Viewer の設定・履歴・保存フォルダハンドルだけを初期状態へ戻す場合は、`viewer.html` を開いた状態で DevTools の **Console** タブから以下を実行します。

```js
Object.keys(localStorage)
  .filter(k => k.startsWith('mv_'))
  .forEach(k => localStorage.removeItem(k));
indexedDB.deleteDatabase('multi_viewer_db');
location.replace(location.href.split('#')[0]);
```

---

## 4. 引き継ぎ・実装上の注意点

* **Marp ページネーションのセレクタ**: キーボード・ホイールハンドラは `.slide-controls .slide-first-btn` / `.slide-prev-btn` / `.slide-next-btn` / `.slide-last-btn` をクラス名で参照しています。`:first-child` / `:last-child` に戻さないこと。
* **ソース分割とプレースホルダー（`dev/src/`）**: HTML（`template.html`）・CSS（`css/01-*.css`〜`06-*.css`）・JS（`js/01-*.js`〜`09-*.js`）は分離されており、`build_viewer.py` が `<!-- __INLINE_STYLES__ -->`、`/* __HLJS_CSS__ */`、`<!-- __INLINE_LIBS__ -->`、`<!-- __APP_SCRIPT__ -->`、`__APP_VERSION__` を置換して単一ファイルを生成します。ライブラリ埋め込み時の `</script>` エスケープ処理は `build_viewer.py` 側で維持されています。
* **Mermaid 描画の直列化と `.marp-slide-frame` 幅上限**: `mermaid.run()` を複数箇所（サムネイルと印刷用デッキ等）から並列呼び出しすると描画競合で生テキストになるため、必ず `runMermaidSerialized()`（`mermaidRenderQueue`）を経由すること。また `.marp-slide-frame` は CSS で `max-width: 960px` を持つため、通常プレビュー拡大時は `updatePresentationSlideScale()` 内で `frameEl.style.maxWidth = 'none'` を指定して上書きしている。
* **`file-view-mode` の高さ計算**: `body.file-view-mode` 時は `header.topbar`（`52px`）が非表示になるため、CSV・画像・PanZoom・コード・PDF・DOMビューア（`.dom-workspace`）の `calc(100vh - ...)` を個別に上書きしています。新しいフルハイト要素を追加する場合は `body.file-view-mode` 側の高さ調整も合わせて定義してください。
* **`localStorage` キー一覧**: `mv_theme`, `mv_sidebar_width`, `mv_last_file`, `mv_last_dir_name`, `mv_recent_items`, `mv_favorite_items`, `mv_auto_reload`, `mv_show_all_files`, `mv_show_outline`, `mv_outline_width`, `mv_sec_<key>`, `mv_file_view_mode`, `mv_presentation_mode`, `mv_split_compare`, `mv_show_raw`, `mv_slide_grid`, `mv_mini_preview`, `mv_code_wrap`, `mv_compare_ratio`, `mv_pane_weights`, `mv_last_compare`, `mv_dom_inspector_width`, `mv_vcs_width`, `mv_vcs_open`, `mv_fs_gitignore`, `mv_fs_case`, `mv_fs_cat_doc`, `mv_fs_cat_render`, `mv_fs_cat_data`, `mv_fs_cat_lang`, `mv_fs_left_w`, `mv_pinned_files_by_folder`。キー名を変更する場合は `<head>` 内の初期チラつき防止スクリプトも同時に更新してください。
* **ペイン横幅比率維持と固定幅ペインの分離 (`state.paneWeights`, `applyProportionalPaneWidths`)**: `.sidebar`（ファイル一覧）と `.vcs-dock`（履歴パネル）は固定幅（`px`）とし、残りの利用可能幅を `outline`・`mainLeft`・`compareRight` の 3 領域で `state.paneWeights`（`mv_pane_weights`）の比率に応じて比例配分する。サイドバー開閉時は CSS トランジション完了後の `setTimeout` で再計算すると2段階アニメーションになるため、トグル直後に一度だけ `applyProportionalPaneWidths()` を呼ぶこと。
* **比較・Raw切替時のスクロール位置維持 (`captureContentScrollState`, `restoreContentScrollState`)**: `openFile({ preserveViewState: true })` や比較表示・Raw表示トグル時は、メイン領域および内部スクロールコンテナ（`#csvTableWrap`, `.code-viewer-wrap` 等）のスクロール比率を退避し、再描画後の `requestAnimationFrame` で復元する。
* **日本語 Markdown 強調救済 (`rescueCjkBold`)**: `protectMathAndMermaid()` 内でコードブロック／インラインコードを退避した直後・数式保護の前に実行し、日本語句読点・括弧等に隣接する `**...**` を `<strong>` へ事前変換する。
* **相対リンク簡易プレビューモーダル（`#presPreviewModal`）とプレゼン履歴復元**:
  * プレビュー中に Marp のカスタムテーマ CSS を読み込む際、背景の `state.customStyleEl` を上書きせず `state.customStyleEl.disabled = true` としたうえで専用の `presPreviewStyleEl` を挿入し、`closePresPreviewModal()` 時に破棄・再有効化する。テーマ CSS の排他制御を変更する場合は背景スライドとの干渉に注意すること。
  * プレゼンモードから「📄 ファイルを表示」で遷移する際は、`exitPresentationMode()` の前に `saveScrollStateToHistory()` を呼び、かつ `openFile(..., { skipPreSaveScroll: true })` と `updateViewerHistory(..., skipPreSaveScroll)` によって元の `history.state.presentationMode = true` が上書きされないよう保護している。同一ファイル内の別アンカーへの遷移でも履歴上書きを防ぐため、この制御を維持すること。
  * プレゼンモード中の外部リンク（`http:` / `https:`）は `openExternalHref()` で `popup=yes` 指定の中央配置ウィンドウを開く。macOS の OS フルスクリーンは別 Space に分離される OS 仕様のため、フルスクリーン中に別ウィンドウを開くと通常 Space へ切り替わる点（Windows は前面に重なる）は仕様どおりの挙動である。
* **起点展開アニメーションとモーション抑制**: `#presPreviewModal`・`#mediaLightboxModal` は `getLinkOriginPoint()` でクリック元の座標を取得し、`animatePresPreviewOpen()` / `animateMediaLightboxOpen()` で起点から `transform` 展開・収納する（`prefersReducedMotion` が有効な場合はアニメーションをスキップ）。
* **Marp はみ出し検知 (`measureMarpSlideOverflow`, `marpOverflowTimer`)**: スライド内部の `<pre>` / `.hljs` 横スクロールを誤って溢れ扱いしないよう、`.marp-inner` 自身の `scrollHeight - clientHeight > 2` と `scrollWidth - clientWidth > 2` のみを計測している。フォント読み込みや Mermaid 描画後の再計測タイマー（`marpOverflowTimer`）で判定し、`updateMarpOverflowIndicators()` がスライド右上・アウトライン・サブバー `#marpOverflowBadge` を同期する。
* **Markdown スタイル拡張と CSS スコープ (`@scope (.md-body)`)**: フロントマターの `css:` は `loadDocumentCssFiles()` で解決し、`scopeDocumentCss()` で `@scope (.md-body)` に包んで `state.docStyleEl` へ挿入しているため、外部 CSS がサイドバーやヘッダー等のビューア UI に影響しない。
* **印刷ヘッダー・フッター制御 (`state.activeDocPrintHeader`)**: フロントマターの `print_header: false`（`print-header: false`）を保持し、`preparePrintHeader()` が `@page { margin: 12mm; }` 等の一時 `<style>` を挿入してブラウザ標準のヘッダー・フッター・ページ番号を消去する。
* **スタイルシートプレビューの独立性と色解析 (`buildStyleContainer`, `CSS_NAMED_COLOR_RGBA`)**: `outlineList`（`06-outline-and-marp.js`）は Markdown/Marp 専用のため、スタイルシートUI（タブ・検索・クイックフィルタ・パレット変換）は `buildStyleContainer` 内に完結させており、2画面比較の右ペインでも同一動作する。色パーサ `parseCssColorToRgba()` は主要色辞書 `CSS_NAMED_COLOR_RGBA`（既存の抽出用 Set `CSS_NAMED_COLORS` と別名）＋ `canvas` 2D フォールバック構成としており、Node.js 単体テストでも `document === undefined` のまま動作する。

---

## 5. セッション引き継ぎログ（2026-12-14・`v0.9.26` 時点）

### 5.1 本セッションで完了した作業
1. **設定ファイルビューアの `.env` / `.env.*` / `.properties` 対応と機密値マスク機能を追加（`04-files-find-history.js`, `07-viewers-and-compare.js`, `09-folder-search.js`, `03-viewers-and-compare.css`, `samples/settings/sample.{env,properties}`）**:
   * `getExt()` で `.env` および `.env.*`（`.json`/`.yaml`/`.yml`/`.toml`/`.ini`/`.js`/`.ts`/`.md`/`.txt`/`.sh` を除く）を認識し、アイコンを `⚙️` に統一して `renderConfigView` および2画面比較右ペインへルーティング（`FS_EXT_CATEGORIES.doc` へ `properties` を追加）。
   * `parseEnvWithComments()`（`export ` 接頭辞・クォート内 `#`・複数行クォート・インラインコメント対応）と `parsePropertiesWithComments()`（`#`/`!` コメント・`=`/`:`/空白区切り・`\` 行継続・`\uXXXX` 対応）を実装。
   * `isSensitiveConfigEntry()` による機密値マスクを実装（デフォルトマスク表示、ツールバー全体トグル `🔒 機密マスク` / `🔓 マスク解除`、行ごとの `👁️`/`🙈` 切替、マスク中の絞り込み除外、`📋 JSONコピー` の `"[MASKED]"` 化、`openCellModal`/`openRowModal` のマスク保護）。検証用ダミーサンプル `samples/settings/sample.env`・`sample.properties` を追加。
2. **ご利用ガイド 付録D の形式分類と方針整備（`samples/01_guide.md`）**:
   * `D.5 プレビュー対象外とするドキュメント形式の方針` を新設し、`.adoc`/`.asciidoc`/`.rst`/`.tex` 等を今後もシンタックスハイライト付き Raw 専用とする設計方針を明記（目次リンクも追加）。`.env`/`.env.*`/`.properties` を `D.2` から `D.1` へ移動（`D.1`: 36拡張子＋特殊ファイル、`D.2`: 107拡張子）。
3. **ナビゲーション・Marp ミニプレビュー・切り替えチラつき・バッジ表記の修正（`06-outline-and-marp.js`, `05-markdown-and-preview.js`, `04-files-find-history.js`, `07-viewers-and-compare.js`）**:
   * `appendLinkSections()` で内部ジャンプ（`#anchor`）の重複判定を `${href}\0${label}` から `href` 単位へ統一し、`D.5` 末尾等に重複していた `付録A` の再出現を解消。
   * ミニプレビューモーダル（`#presPreviewBadge`）の Marp バッジ表記を `MARP (${slidesRaw.length}枚)` から `'MARP'` へ簡素化。
   * Marp ファイル切り替え時に `openFile()` 側で `state.customStyleEl` を先行削除しないよう改め、`renderMarkdownFile()` 内の `el.contentArea` 差し替え直前に `applyCustomStyle()` で同期置換することで、前スライドの文字が一瞬崩れてチラつく不具合を修正。
   * `openFile()` で `badgeExtLabel` 算出時に `info.isMarp` を先に参照して初期表示から `'MARP'` が出るようにし（`MD` → `MARP` の瞬間変化を解消）、全ビューア（MD/MARP・MMD・CSV/TSV・JSON/JSONL・Config・DOM・Style）の `currentTypeBadge` から `(RAW)` 接尾辞を除去。
4. **Raw・コードビューアの上下余白均等化と縦表示領域の拡大（`03-viewers-and-compare.css`）**:
   * `.content-scroll:has(> .code-viewer)` を縦方向フレックスコンテナ（`padding: 14px 24px; overflow: hidden;`）、`.content-scroll > .code-viewer` を `flex: 0 1 auto; max-height: 100%;`、`.content-scroll > .code-viewer > .code-viewer-wrap` を `flex: 1 1 auto; max-height: none;` とし、通常表示・`file-view-mode` いずれでも上下の隙間を `14px` 均等にしつつ縦方向の表示領域を最大化。
5. **ドキュメント更新・パッチバージョンアップ（`v0.9.25` → `v0.9.26`）**:
   * `dev/build_viewer.py` の `APP_VERSION` を `"0.9.26"` に更新し、`README.md`・`samples/01_guide.md`・`dev/spec.md`・`dev/DEVELOPMENT.md` を最新化して `viewer.html` を再ビルド（`node --check` 通過）。

### 5.2 次セッションへの引き継ぎ・確認事項
* **今回修正分（`v0.9.26`）の実ブラウザ目視確認**:
  1. **設定ファイル（`samples/settings/sample.env`, `samples/settings/sample.properties`）**: テーブル表示・コメント表示・機密値マスク（行別 `👁️`/`🙈`、一括解除、検索除外、`JSONコピー` 時の `[MASKED]` 出力、詳細モーダルでのマスク維持）および2画面比較・全文検索が正常に動作すること。
  2. **ナビゲーション・Marp 切り替え・バッジ表示**: `01_guide.md` の `📌 内部ジャンプ` 末尾に `付録A` が重複しないこと、ミニプレビューの Marp バッジが `MARP`（枚数なし）になっていること、Marp ファイル同士を切り替えた際に前スライド文字チラつきとバッジ `MD` → `MARP` 変化が起きないこと、および全ビューアの Raw 表示で `(RAW)` 接尾辞が出ないこと。
  3. **Raw・コードビューアの余白と高さ**: `README.md` の Raw 表示や各種ソースコード表示で上下の隙間が `14px` 均等かつ縦方向に広く表示されること（`📄 ファイル表示` 切り替え時も同様）。
* **継続の目視確認・任意作業**:
  * 配布用 ZIP が必要な場合は `python3 dev/build_dist.py` を実行して `dist/mf-viewer-v0.9.26.zip` を作成する（今回は未生成）。
  * `v0.9.24`〜`v0.9.25` で追加された `.diff`/`.patch`・`.log`・`.xsl`/`.xslt`・`.gitignore` 対応の「👁️ 全ファイル表示」・CSP/サニタイズのブラウザ動作確認も必要に応じて合わせて実施する。
