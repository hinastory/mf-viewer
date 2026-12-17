# MF Viewer セッション引き継ぎログ (`HANDOFF.md`)

> ※ 本ファイルはリポジトリメンテナ（作者）の継続開発用メモです。フォークしてご自身の用途に合わせてカスタマイズ・改造する場合は参照不要です（開発ガイドは [dev/DEVELOPMENT.md](./DEVELOPMENT.md)、AI 向け入口は [AGENTS.md](../AGENTS.md) を参照してください）。

---

## 0. 作者用セッション運用ルール

* **再開時の参照**: あわせて [AGENTS.md](../AGENTS.md)（コードマップ・絶対ルール）と直近の `jj log` も確認して状況把握すること。
* **バージョニング**: `dev/build_viewer.py` の `APP_VERSION` は、**ユーザーからバージョン更新の指示があった場合にのみ**パッチバージョンを `1` ずつ（例: `0.9.28` → `0.9.29`）更新する（通常の改修ごとに自動で上げない）。
* **バージョン管理（`jj` 優先）**: コミット・履歴操作は `jj`（`/opt/homebrew/bin/jj`）を優先し、`jj commit -m "..."` 後に `jj bookmark set main -r @-` で `main` ブックマークを更新する。
* **リリース運用**: ユーザーから「リリースしたい」と指示があった場合、AI 側でドキュメント更新・パッチバージョン更新・`viewer.html` 再ビルド・`dev/RELEASE_NOTES.md` 更新・`jj` コミット（＋`main` ブックマーク更新）・`python3 dev/build_dist.py --skip-build` まで完了させ、ユーザーには `./dev/release.sh`（`main` push・タグ作成・GitHub Release 作成）の1コマンド実行を案内する。

---

## 最新状態（2026-12-18・`v0.9.33` 時点）

### 1. 直近セッションで完了した作業

#### `v0.9.33` Markdown 描画改善（見出しアンカー・チェックボックス・表揃え・引用・MathJax）＆ドキュメント図解拡充（2026-12-18）
1. **Markdown 見出しアンカーリンク追加（`02-markdown-and-marp.css`, `06-outline-and-marp.js`, `06-print.css`）**:
   * `.md-body` の `h1`〜`h4` ホバー時に `#` アンカーリンクを表示し、クリックで URL ハッシュ更新＋クリップボードコピー（`✓` フィードバック）に対応。リンク一覧への混入防止および印刷時非表示を実装。
2. **GFM チェックボックス・表の配置指定・MathJax 数式退避の修正（`05-markdown-and-preview.js`, `02-markdown-and-marp.css`, `dev/spec/spec_security.md`）**:
   * `sanitizeRenderedHtml()` の `blockedTags` から `input` を外し、GFM タスクリストの読み取り専用チェックボックス（`type="checkbox"` かつ `disabled`）のみ属性を限定して例外許可（`dev/spec/spec_security.md` も同期）。黒丸非表示と余白調整の CSS を追加。
   * `.md-body th, .md-body td` の無条件 `text-align: left;` を配置未指定セルのみに限定し、`align="left" | "center" | "right"` の指定が反映されるよう修正。
   * `protectMathAndMermaid()` に `\[...\]` と `\(...\)` 形式の数式退避を追加し、`marked.parse()` による崩れを解消。
3. **引用ブロックの GitHub 風スタイル化（`02-markdown-and-marp.css`）**:
   * 通常の `<blockquote>` を背景透過・グレー左線（ライト `#d0d7de` / ダーク `#475569`）・ミュート文字色へ変更し、GitHub Alerts の `Note` と明確に区別できるように改善。
4. **コンセプト・セキュリティ図解 SVG 追加＆ドキュメント整備（`samples/01_guide.md`, `README.md`, `dev/spec/spec_security.md`, `samples/assets/*.svg`）**:
   * `samples/assets/concept_problem_solution.svg` を作成し、`samples/01_guide.md` 第 1 章および `README.md` クイックスタート前に掲載。
   * `dev/spec/spec_security.md` の多層防御 Mermaid 図を、第 1 層 CSP を外枠とし形式別ルートで分岐する実構造に更新。一般ユーザー向け `samples/assets/security_defense_overview.svg` を作成し、`samples/01_guide.md` 付録 A に掲載。
   * `samples/01_guide.md` 7.1 シーケンス図の「共有フォルダ」を「ローカルフォルダ」へ修正。
   * `samples/01_guide.md` 末尾に「付録F. 拡張表記のサンプル（GitHub Alerts・Fenced Divs・属性拡張）」を追加し、目次も更新。
5. **ドキュメント更新＆リリース準備（`dev/HANDOFF.md`, `dev/RELEASE_NOTES.md`, `dev/build_viewer.py`）**:
   * `APP_VERSION` を `"0.9.33"` へ更新し、`viewer.html` 再ビルド・`node --check` 検証・`dist/mf-viewer-v0.9.33.zip` 作成まで完了。

#### `v0.9.32` マルチタブ対応・大規模フォルダ/長文Markdown/画像最適化＆トップバー操作改善（2026-12-17）
1. **マルチタブ対応（`01-core-state.js`, `03-modals-and-dnd.js`, `04-files-find-history.js`, `07-viewers-and-compare.js`, `04-modals-and-menus.css`, `template.html`）**:
   * タブごとのセッション管理（`mv_tab_id` 等）により、リロード・新規タブ復元時の未オープンフォルダ選択復元モーダル（`#restorePickModal`）および別タブで同一フォルダを開いている場合の重複オープン警告モーダル（`#dupFolderWarnModal`）を実装。
2. **大規模フォルダ走査・自動リロード最適化（`01-core-state.js`, `03-modals-and-dnd.js`, `04-files-find-history.js`）**:
   * `.gitignore` 事前スキップによる不要ディレクトリの走査削減、`mapWithConcurrency(..., 12)` による並列ファイル種別判定を導入。
   * 自動リロード（`checkAutoReload`）を 2 段階化し、通常間隔では表示中・比較中ファイルのみ高速チェック、全件スキャンはファイル数に応じた間隔（500 件以上 10 秒 / 2,000 件以上 15 秒）で実行するよう最適化。
3. **長文 Markdown の Mermaid / MathJax 遅延レンダリングと画像フォルダ最適化（`02-presentation-and-print.js`, `03-modals-and-dnd.js`, `04-files-find-history.js`, `05-markdown-and-preview.js`, `07-viewers-and-compare.js`）**:
   * `IntersectionObserver`（`rootMargin: '450px 0px'`）を用い、画面外の Mermaid 図（4 件以上）および MathJax 数式ブロック（12 ブロック以上）を遅延レンダリング化（印刷時は `flushLazyDiagramsAndMath()` で即時一括確定）。
   * フォルダ読込時の全画像への即時 `URL.createObjectURL` を廃止し、`getOrCreateBlobUrl()` によるオンデマンド生成＋キャッシュへ変更（自動リロード時は古い URL の無効化のみ）。Markdown の `<img>` に `loading="lazy" decoding="async"` を付与。
4. **スクロール非表示トップバーのホバー一時表示＆アニメーション調整（`01-base-layout.css`, `01-core-state.js`, `06-outline-and-marp.js`）**:
   * 下スクロールで隠れたトップバーに対し、サブバー上へのマウスオーバーでトップバーがアニメーション付きで一時表示され、外すと隠れるよう改善（ポインターがブラウザ画面外に出た場合は外れる前の表示状態を維持し、遷移アニメーションもゆったりとした速度に調整）。
5. **ドキュメント更新＆リリース準備（`README.md`, `samples/01_guide.md`, `dev/spec/*.md`, `dev/HANDOFF.md`, `dev/RELEASE_NOTES.md`, `dev/build_viewer.py`）**:
   * 関連ドキュメントを更新し、`APP_VERSION` を `"0.9.32"` へ更新して `viewer.html` 再ビルド・`node --check` 検証・`dist/mf-viewer-v0.9.32.zip` 作成まで完了。

#### `v0.9.31` 閲覧性・ナビゲーション改善・Mermaid 品質向上＆リリース準備（2026-12-16）
1. **閲覧性・UI 挙動の改善（`01-base-layout.css`, `01-core-state.js`, `04-modals-and-menus.css`, `06-outline-and-marp.js`, `07-viewers-and-compare.js`）**:
   * **トップメニューのスクロール自動非表示**: 通常 Markdown プレビューおよび Raw / コードの 1 画面表示で一定量下スクロール（`scrollTop > 56`）するとトップバーを自動で隠し、先頭付近（`scrollTop <= 12`）で再表示（2 画面比較・Marp・CSV 等の他形式プレビューは対象外）。
   * **ドロップダウンメニュー 6 秒自動クローズ**: カーソルがメニュー・トリガー領域から離脱して 6 秒後にフェードアウトして自動クローズ（6 秒以内に領域へ戻れば解除）。
   * **ダークモード時のスクロールバー最適化**: `color-scheme` とダークモード用スクロールバー配色を調整。
   * **Raw / コードビューの上部へ戻るボタン対応**: `getScrollTopTarget()` と `capture: true` スクロールリスナーにより、通常 Markdown に加えて Raw 表示・汎用コードビューでも `#scrollTopBtn` が表示・動作するよう拡張。
2. **ファイル切替時の閲覧位置記憶・復元（`01-core-state.js`, `04-files-find-history.js`, `06-outline-and-marp.js`）**:
   * ファイル切替時にファイルごとのスクロール位置および Marp 通常表示のスライドページ位置を記憶し、元のファイルへ戻った際に復元するよう対応。
3. **Markdown / Mermaid 視認性・印刷修正（`02-markdown-and-marp.css`, `05-markdown-and-preview.js`, `06-print.css`）**:
   * Markdown 本文カードの最大幅を `1040px`（GitHub 同等）へ拡大。
   * 通常 Markdown・単体 `.mmd` の Mermaid 図をダークモード連動に対応させ、GitHub 風ドロップシャドウ・余白調整・エッジラベル重なり自動解消・状態遷移図ノート 1 文字折り返し防止・印刷時ノード文字途切れ修正を適用。
4. **全文検索「選択フォルダ配下」オプション＆大容量末尾ジャンプ修正（`09-folder-search.js`, `07-viewers-and-compare.js`）**:
   * サイドバーでフォルダ選択中に「選択フォルダ配下」チェックを表示（毎回初期値 OFF、ON 時はモーダルタイトルに対象パスを表示）。
   * 大容量仮想スクロールの「⏭ 末尾へ」押下時に最終行まで最初から表示されるよう修正。
5. **ドキュメント更新＆リリース準備（`README.md`, `samples/01_guide.md`, `dev/spec/*.md`, `dev/DEVELOPMENT.md`, `dev/HANDOFF.md`, `dev/RELEASE_NOTES.md`, `dev/build_viewer.py`）**:
   * 関連ドキュメントを更新し、`APP_VERSION` を `"0.9.31"` へ更新して `viewer.html` 再ビルド・`node --check` 検証・`dist/mf-viewer-v0.9.31.zip` 作成まで完了。

#### `v0.9.30` 大容量ファイル対応・ドキュメント整備＆パッチバージョンアップ（2026-12-16）
1. **大容量ファイル仮想スクロール・行ナビゲーション（`07-viewers-and-compare.js`）**:
   * `createVirtualFileSession()` によるオンデマンドチャンク読み込み（`512 KB` 単位・保持ウィンドウ上限約 `1.5 MB`）を導入し、CSV/TSV（`5 MB` 超）および JSONL・Log・コード/RAW（`2 MB` 超）で数 MB〜数 GB 規模でもメモリを圧迫せず閲覧可能に。
   * 比例仮想スクロール（`MAX_VIRTUAL_H = 400000`）・推定総行数表示・先頭／行番号／末尾ジャンプ（EOF 走査による正確な総行数確定）を実装。
   * 大容量 JSONL でテーブル／ツリー双方の仮想ウィンドウ同期・1 始まり通し行番号・表示切替時の先頭行位置同期・ツールバー上部固定に対応（`dev/eval/` の大容量テスト用ファイルは `.gitignore` で除外）。
2. **大容量全行絞り込み・ドキュメント内検索（`07-viewers-and-compare.js`, `04-files-find-history.js`）**:
   * 大容量 CSV/TSV・JSONL・Log で `Enter` 確定の非同期チャンク走査による全行絞り込み（上限 5,000 件・中止/解除）を実装。
   * `state.virtualFindApi` により大容量 CSV/TSV・JSONL・Log・コード/RAW の `Ctrl/Cmd+F` 検索を `Enter` 確定の非同期チャンク走査（上限 5,000 件）＋ウィンドウジャンプに対応（`jumpToMatch` 内の `getTotalRowCount` 未定義エラー修正・ユーザー実機確認済み）。
3. **フォルダ内全文検索の大容量対応（`09-folder-search.js`, `04-modals-and-search.css`）**:
   * スキャン上限を通常ファイル `4 MB`・Markdown/Marp `16 MB` に設定し、2 MB 超の右ペインプレビューを該当行前後 ±100 行の抜粋表示に対応。
   * 検索中の進捗バー（`folderSearchProgressBar`）・件数表示・検索中止ボタン（`folderSearchStopBtn`）を搭載。
   * 上限超過ファイルがある場合、ステータス欄の `⚠️ 一部のみ N` リンクからモーダル（`.fs-partial-modal-backdrop`, `z-index: 10030`）で一覧表示し、クリックで本体オープン＋ドキュメント内検索へ引き継ぐよう改善（ユーザー実機確認済み）。
4. **ガイド・README・仕様ドキュメント更新＆再ビルド（`samples/01_guide.md`, `README.md`, `dev/spec.md`, `dev/DEVELOPMENT.md`, `dev/HANDOFF.md`, `dev/build_viewer.py`）**:
   * `samples/01_guide.md` に「5. 大容量ファイルへの対応」（5.1〜5.5、制約・注意点含む）を新設し、既存 5〜6 章を 6〜7 章へ繰り上げ・内部リンクを更新。
   * `README.md` の大容量対応記述を `### Git / jj 履歴・差分ビューア` 直下の `### 大容量ファイル対応（仮想スクロール・全行検索）` へ集約し、対応規模表記を「数MB〜数GB規模（対象形式）」へ更新。
   * `dev/spec.md`・`dev/DEVELOPMENT.md`・`dev/HANDOFF.md` を最新化し、`APP_VERSION` を `"0.9.30"` へ更新して `viewer.html` を再ビルド。

#### `v0.9.29` 機能改善・不具合修正（2026-12-15）
1. **Marp スライド 1枚印刷の 16:9 全面フィットと末尾白紙ページ解消（`06-print.css`, `02-presentation-and-print.js`）**:
   * `syncPrintPageStyle('marp-single')` により `@page { size: 254mm 142.875mm; margin: 0; }` を適用し、`960×540` の 16:9 スライドが 1ページ 1枚で隙間なく全面フィットするよう改善（`0.7` 倍縮小の portrait 用スタイルを削除）。
   * `.print-marp-slide-item` の高さを `calc(100vh - 0.5px)` に抑え、強制改ページ指定を `:not(:last-child)` に限定することで、最終スライド直後に白紙ページが出力される不具合を解消。
2. **通常 Markdown 印刷の Web 表示準拠・余白・コードブロック色分け修正（`06-print.css`, `02-presentation-and-print.js`）**:
   * `syncPrintPageStyle('md-doc')` で `@page { size: A4 portrait; margin: 6mm; }` を適用し、通常 Markdown 印刷時はデフォルトで `.print-doc-header`（ファイル名・日時）を非表示化。
   * `.md-body` に `padding: 10mm 12mm !important;` と `box-decoration-break: clone` を適用し、Chrome 印刷ダイアログが「余白: なし」設定でも端切れや 2ページ目以降の上下余白ゼロが起きないよう改善。
   * `.md-body pre code, .md-body pre code.hljs` に `background: transparent !important; color: inherit !important;` を指定し、印刷時のコードブロック内が白背景で上書きされる問題を修正。
3. **MD / Marp 限定「🖨️ PDF / 印刷」メニュー追加（`06-outline-and-marp.js`）**:
   * `renderMarkdownFile()` の「表示モード ▾」メニュー内に「🖨️ PDF / 印刷」を追加（Raw 表示中は他のプレビュー専用項目と同様に `disabled`）。
4. **Git / `jj` 履歴パネルと過去バージョン表示の日時修正（`08-vcs-history.js`）**:
   * ミリ秒単位の `commit.timestamp` に対して `* 1000` を二重乗算して西暦5万年代になっていたバグを、`formatVcsDate()` および `openPastVersion()` の双方で修正。
5. **パッチバージョンアップ・ドキュメント反映・リリース ZIP 作成（`v0.9.28` → `v0.9.29`）**:
   * `dev/build_viewer.py` の `APP_VERSION` を `"0.9.29"` に更新し、`dev/spec.md`・`samples/01_guide.md`・`dev/HANDOFF.md` を最新化。
   * `python3 dev/build_dist.py` で `viewer.html` 再ビルドおよび `dist/mf-viewer-v0.9.29.zip` を作成。

#### 過去セッション完了分（`v0.9.28`・2026-12-15）
* `AGENTS.md` 新設、`README.md` 公開方針追記、`dev/HANDOFF.md` 分離。
* 単体ファイル・D&D セッションのリロード復元と `collapseSidebarImmediate()` 導入、`#openFileModal` 拡大・インラインエラー統一、サブバーパンくず改善。

---

## 2. 次セッションへの引き継ぎ・確認事項

* **リリース・GitHub 反映（未実施の場合はユーザー側で実行）**:
  * 一括リリース実行: `./dev/release.sh`（`dist/mf-viewer-v0.9.33.zip` 作成確認・`main` push・`v0.9.33` タグ作成＆push・`dev/RELEASE_NOTES.md` を使った GitHub Release 作成を一括実行）
* **実ブラウザ確認状況（`v0.9.33`）**:
  * **機能・UI 動作確認**: 完了済み（見出しアンカー・GFM チェックボックス・表揃え・引用スタイル・`v0.9.32` 機能）。
  * **性能評価（定量実測）**: **未実施**。大規模フォルダ（数千ファイル・多数画像）および長文 Markdown（多数の Mermaid / MathJax）での実測・ベンチマークは、次回 Antigravity（Chrome DevTools MCP 等）を用いて検証予定。
* **前セッションからの継続確認項目**:
  * `samples/skills/marp-slide/` スキルの実運用テスト（`slides` フォルダ選択式確認・構成案承認・グラウンディング結果報告・`bg right:38%` SVG・`my-*` 派生テーマ作成）。
