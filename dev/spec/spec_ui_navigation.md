# UI シェル・ナビゲーション・2画面比較仕様 (`spec_ui_navigation.md`)

本仕様書は、ヘッダー／サイドバー／サブバーの共通 UI、ナビゲーション操作、および 2 画面比較表示の仕様を定義します（検索・絞り込みは [spec_search_and_filter.md](./spec_search_and_filter.md)、Git / `jj` 履歴・差分ビューアは [spec_vcs_history.md](./spec_vcs_history.md) を参照）。

---

## 1. ヘッダー・タブタイトル・`⋯` メニュー・ご利用ガイド

* 左上にアイコンと `MF Viewer` タイトル、続けて左寄せの「ファイル」ボタン（`#fileMenuBtn`）とピン留め領域（`#topbarPinsContainer`）を配置しています。
* `updateDocumentTitle()` でタブタイトルを `ファイル名 - MF Viewer`（サーバー時は `dataset.mfBaseTitle` 反映）に更新し、複数タブやリモート環境を並行して開いても見分けられるようにしています。
* 右上 `⋯` メニュー（`#topbarMoreMenu`）には、ファイル操作と性質が異なる設定・メタ機能（テーマ切替、**📖 ご利用ガイド (`openGuide`)**、**🗑️ 設定の初期化 (`#resetSettingsModal`)**、**ℹ️ MF Viewerについて (`#aboutModal`)**）を集約しています。
  * ご利用ガイドは開いているフォルダ内の `01_guide.md` を開くか、`#guidePromptModal` でフォルダ検証のうえ `guideDir` にキャッシュします（誤フォルダ時は `#guideErrorModal`、サーバーモード時は `mf:open-virtual-file` 経由で `samples/01_guide.md` へフォールバック）。
* 参照切れの「最近開いた項目」はクリック時に `removeRecentItem()` で履歴から自動削除し、壊れたショートカットが溜まらないようにしています。

---

## 2. フォルダ別ファイルピン留め (`#pinFileBtn`, `#topbarPinsContainer`, `#pinMissingModal`)

* **背景・目的**: フォルダ内の階層が深くなっても、プロジェクトごとに頻繁に参照する資料（ガイド・設計書・進捗表など）へ 1 クリックで戻れるようにするための機能です。
* フォルダを開いている通常ファイル表示時のみ、サブバーのファイル名横に `#pinFileBtn` を表示します。
* クリックでトップバー「ファイル」横にショートカットを追加／解除でき、状態は `mv_pinned_files_by_folder`（`dir:<folderName>` キー）にフォルダ単位で保存します。
* ショートカットクリック時にファイルが存在しない場合は自動削除し、`#pinMissingModal` を表示します。

---

## 3. 左ペインツリー・全ファイル表示・未登録テキスト判定 (`renderFileList`)

* **ファイル上位・サブフォルダ下位の整列**: フォルダ直下の主要なドキュメントを見失わないよう、各フォルダ内はファイル上位・サブフォルダ下位で整列します。
* **動的省略＋横スクロール同期**: `.measuring` クラスで自然幅を計測して `.tree-scroll-spacer` を配置し、`syncFileListMetrics()` で `--fl-cw` と `--fl-sl` を更新して種別バッジが右端へ揃うようにしています。
* **全ファイル表示 (`mv_show_all_files`)**: 普段は対応ファイルのみに絞って見通しを保ちつつ、フォルダ内のバイナリや `.gitignore` 対象の存在も把握したい場合は ON にして薄グレー表示できます。
* **2 段階テキスト判定 (`isLikelyTextBytes`, `detectTextFormatFromContent`, `classifyFileEntry`)**: AI 時代には拡張子のないテキストファイル（`Dockerfile`, `Makefile`, `README`, `.editorconfig` 等）や未登録拡張子の設定ファイルも多いため、先頭バイト列からテキスト性を判定し、内容（シェバン・JSON・XML・HTML・INI 等）から形式を自動推定（該当なしは `txt` フォールバック）します。未対応・バイナリ選択時は `.unsupported-state` カードを表示し、検索・アウトライン・表示モードを無効化します。

---

## 4. サブバー・「表示モード ▾」メニュー

* サブバーは左（パス／パンくず・バッジ・ピン・`updateFileMeta()` のファイル情報）・中央（検索バー `#findBar`：動作仕様は [spec_search_and_filter.md](./spec_search_and_filter.md) を参照）・右（「表示モード ▾」`#subbarMoreBtn`）の 3 カラム構成です。
* **「表示モード ▾」メニューの位置固定と連続操作**: `📄 ファイル表示` → `🗂️ 一覧表示`（Marp）→ `🖼️ ミニプレビュー`（Marp）→ `🕒 履歴表示`（VCS 時）→ `⚖️ 比較表示` → `📝 Raw表示` → `📽️ プレゼン表示` → 形式固有項目の順で並べます。Raw 切替時も非該当項目を削除せず `disabled` 化して位置を固定し、トグル操作時は `e.stopPropagation()` でメニューを閉じずに即時反映することで、複数の表示オプションを連続で切り替えやすくしています。
* **読み込みスピナー・チラつき防止**: 50 KB 以上の非 PDF ファイル切替時は `.viewer-loading` を表示し、リロード時は `<head>` 同期スクリプトで `html.mv-restoring` / `html.mv-restoring-file-view` を付与して復元完了まで初期画面のチラつきを抑止します。

---

## 5. ドラッグ判定・キーボード操作・フォーカス移動

* `hasDragFiles(e)` で `dataTransfer.types` に `'Files'` が含まれる外部ドロップのみを受け付けます。
* `#fileList` フォーカス中は `←` / `→` でフォルダ開閉・階層移動を行い、Marp スライド送りをスキップします。
* 左ペインでファイル選択中に `→` / `Space` で右ペイン（`#contentArea`）へ移動し、右ペイン操作中に `Esc` で左ペインへ戻ることで、マウスを使わずツリーと本文を行き来できます（入力欄フォーカス中・モーダル表示中・`body.file-view-mode` 中は無効）。

---

## 6. 2 画面比較表示モード (`wrapCompareWithRaw`, `restoreOrMountCompareRightPane`, `state.splitCompare`)

* **背景・目的**: プレビューで違和感を見つけたときに元テキスト（Raw）と見比べて原因を確認したり、関連する 2 つの別ファイル（例: 企画書と数値 CSV、テーマ CSS とスライド等）を並べて参照したりするための機能です。左ペイン・アウトライン・検索は常に「左側＝主役、右側＝並べて見る場所」に固定し、操作の迷子を防いでいます。
* **2 通りの比較**: Raw 表示を持つ形式で「⚖️ 比較表示」から左プレビュー＋右 Raw を並べられるほか、左ペインの `◫` ボタンや右ペインヘッダーの「📄 別のファイルを選ぶ...」（`#comparePickModal`）から別ファイルを右ペインへ並べて比較できます。
* **右ペイン操作**: `📝 Raw` / `✨ プレビュー` 切替、`📄 別のファイルを選ぶ...`、`⇄ 入替`、`✕` を提供し、Markdown / Marp / Mermaid / CSV・TSV（最大 500 行プレビュー）/ JSON・JSONL / INI・TOML・YAML / 画像 / PDF / コード・テキストに対応します。
* **ペイン幅比率・スクロール維持・URL 復元**: `.sidebar` と `.vcs-dock` を固定幅とし、アウトライン・左メイン・比較右の 3 領域を `applyProportionalPaneWidths()` で比例配分します。切替時は `captureContentScrollState()` / `restoreContentScrollState()` でスクロール位置を保持し、URL ハッシュ `#file=...&compare=...` と `mv_last_compare` / `mv_compare_ratio` / `mv_pane_weights` でリロード復元します。Raw 比較時は Marp 該当スライド行へのジャンプや左右スクロール比率連動、左ペイン狭幅時は最小幅 `480px` での比例縮小＋横スクロールを行います。

```mermaid
flowchart LR
    SB["固定幅: 左ペイン (.sidebar)"] --- Flex
    subgraph Flex["比例配分領域 (applyProportionalPaneWidths)"]
        direction LR
        OL["アウトライン (outline)"] --- ML["左メイン (mainLeft / 最小 480px保証)"] --- CR["比較右ペイン (compareRight)"]
    end
    Flex --- VCS["固定幅: 右ドック (#vcsDock)"]
```
