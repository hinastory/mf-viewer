# UI シェル・ナビゲーション・2画面比較仕様 (`spec_ui_navigation.md`)

本仕様書は、ウェルカム画面・ヘッダー／各種メニュー／モーダル・左ペインツリー・サブバー・URL ハッシュ＆履歴復元・ペイン幅比例配分・キーボード操作・2 画面比較表示の仕様を定義します（検索・絞り込みは [spec_search_and_filter.md](./spec_search_and_filter.md)、Git / `jj` 履歴・差分ビューアは [spec_vcs_history.md](./spec_vcs_history.md) を参照）。

---

## 1. ウェルカム画面・セッション復元・権限再取得

* **初期空状態（ウェルカム画面）**:
  * 「フォルダを開く」（`#emptyOpenFolderBtn`）、「ファイルを開く」（`#emptyOpenFilesBtn`）、「ご利用ガイドを開く」（`#emptyOpenGuideBtn`）を配置します。
  * `!window.showDirectoryPicker` 環境（Safari / Firefox 等）では `#emptyBrowserNote` を表示し、利用可能な入力経路を案内します。
  * ウェルカム画面表示中（`isWelcomeScreenVisible()`）に非対応ファイルが開かれた場合は、`showWelcomeFileError()` で `buildUnsupportedFileErrorHtml()` によるインラインエラーを表示し、次の正常ファイル選択時に `clearWelcomeFileError()` で消去します。
* **ファイル選択モーダル (`#openFileModal`)**:
  * モーダル内のドロップゾーン（`#modalDropzone`）への D&D およびファイル選択に対応し、`handleModalChosenEntries()` で処理します。選択・ドロップされたファイルがすべて非対応形式だった場合は `#modalFileError` にエラーを表示します。
* **FSA 権限再取得 (`#permRegrantBtn`)**:
  * 自動更新ポーリング等で File System Access API の `queryPermission({ mode: 'read' }) !== 'granted'` を検知すると `setPermRegrantVisible(true)` でトップバーに再許可ボタンを表示し、クリック時に再許可を要求します。
* **リロード時のチラつき防止**:
  * 復元対象セッションがあるリロード時は、`<head>` 内の同期スクリプトで `html.mv-restoring` / `html.mv-restoring-file-view` を付与し、セッション復元完了まで初期画面のチラつきを抑止します。

---

## 2. ヘッダー・「ファイル」メニュー・`⋯` メニュー・各種モーダル

* **トップバー構成と自動非表示**:
  * 左上にアイコンと `MF Viewer` タイトル、続けて「ファイル」ボタン（`#fileMenuBtn`）とフォルダ別ピン留め領域（`#topbarPinsContainer`）を配置します。
  * 右側には必要時の権限再取得ボタン（`#permRegrantBtn`）と `⋯` メニュー（`#topbarMoreMenu`）を配置します。
  * `updateDocumentTitle()` でタブタイトルを `ファイル名 - MF Viewer`（サーバー時は `dataset.mfBaseTitle` 反映）に更新し、複数タブやリモート環境を並行して開いても見分けられるようにしています。
  * **スクロール時トップメニュー自動非表示とホバー一時表示**: 通常 Markdown プレビューおよび Raw / コードの 1 画面表示に限り、一定量下スクロール（`scrollTop > 56` かつ十分なスクロール余白あり）でトップバーを自動で隠し、先頭付近（`scrollTop <= 12`）へ戻すと再表示します（アニメーション中のちらつき防止ロック付き。ドロップダウン展開中・ファイル切替時は解除、2 画面比較・Marp スライド・CSV 等の他フォーマットプレビューは対象外）。トップバーが隠れている状態でも、サブバー上へのマウスオーバーでアニメーション付きで一時表示され、ポインターが外れると再非表示します（ブラウザ画面外へ移動した場合は外れる前の状態を維持）。
* **ドロップダウンメニューの自動クローズ**:
  * トップバーおよびサブバーのドロップダウンメニュー展開中、カーソルがトリガーボタンおよびメニュー領域から離脱して **6 秒**（`DROPDOWN_AUTO_CLOSE_DELAY_MS = 6000`）経過するとフェードアウトして自動で閉じます（6 秒以内に領域へ戻った場合はタイマーを解除）。
* **「ファイル」ドロップダウン (`#fileDropdownMenu`)**:
  * フォルダ／ファイルを開く操作とフォルダ内全文検索（`#folderSearchBtn`）に加え、トグル設定（自動更新 `#autoReloadBtn` / `mv_auto_reload`、全ファイル表示 `#showAllFilesBtn` / `mv_show_all_files`）を提供します。
  * **お気に入りフォルダ (`mv_favorite_items`)**: 左ペインの `#favFolderBtn`（`⭐`）から現在開いているフォルダを登録／解除できます（`state.dirHandle` がある場合のみ有効）。
  * **最近開いた項目 (`mv_recent_items`)**: 最大 10 件まで保存し、個別の `✕` ボタン（`removeRecentItem()`）で削除できます。`pruneMissingRecentItems()`（`recentPruneSeq` による競合制御付き）で存在チェックを行い、クリック時に参照切れだった場合も履歴から自動削除します。
* **`⋯` メニュー (`#topbarMoreMenu`)・設定／メタモーダル**:
  * **テーマ切替 (`#themeToggleBtn`)**: `data-theme="light"|"dark"` を切り替え、`mv_theme` に保存します（ダークモード時は `color-scheme` 連動でスクロールバー配色も最適化）。
  * **ショートカット一覧 (`#openShortcutsBtn` / `?` キー → `#shortcutsModal`)**: キーボードショートカット一覧を表示します。`?` キーは `INPUT` / `TEXTAREA` / `SELECT` / `contentEditable` フォーカス中および他モーダル表示中は発火しません。
  * **ご利用ガイド (`openGuide()`)**: 開いているフォルダ内の `01_guide.md` を開くか、`#guidePromptModal` でフォルダ検証のうえ `guideDir` にキャッシュします（誤フォルダ時は `#guideErrorModal`、サーバーモード時は `mf:open-virtual-file` 経由で `samples/01_guide.md` へフォールバック）。
  * **MF Viewer について (`#openAboutBtn` → `#aboutModal`)**: `Version __APP_VERSION__` の表示・コピー機能と、「サードパーティライセンス」ボタン（`#aboutLicensesBtn` → `#licensesModal`：`THIRD_PARTY_LICENSES_MD` を `marked.parse` で描画＋コピーボタン）を提供します。
  * **設定の初期化 (`#resetSettingsBtn` → `#resetSettingsModal`)**: `resetAllViewerSettings()` を実行し、`localStorage` の `mv_*` キーを全削除、IndexedDB `multi_viewer_db` を削除（500ms タイムアウト保護付き）、URL `#hash` を除去して `window.location.reload()` します。

---

## 3. フォルダ別ファイルピン留め (`#pinFileBtn`, `#topbarPinsContainer`, `#pinMissingModal`)

* **背景・目的**: フォルダ内の階層が深くなっても、プロジェクトごとに頻繁に参照する資料（ガイド・設計書・進捗表など）へ 1 クリックで戻れるようにするための機能です。
* フォルダを開いている通常ファイル表示時のみ、サブバーのファイル名横に `#pinFileBtn` を表示します。
* クリックでトップバー「ファイル」横にショートカットを追加／解除でき、状態は `mv_pinned_files_by_folder`（`dir:<folderName>` キー）にフォルダ単位で保存します。
* ショートカットクリック時にファイルが存在しない場合は自動削除し、`#pinMissingModal` を表示します。

---

## 4. 左ペインツリー・全ファイル表示・未登録テキスト判定 (`renderFileList`)

* **ファイル上位・サブフォルダ下位の整列**: フォルダ直下の主要なドキュメントを見失わないよう、各フォルダ内はファイル上位・サブフォルダ下位で整列します。
* **動的省略＋横スクロール同期**: `.measuring` クラスで自然幅を計測して `.tree-scroll-spacer` を配置し、`syncFileListMetrics()` で `--fl-cw` と `--fl-sl` を更新して種別バッジが右端へ揃うようにしています。
* **全ファイル表示 (`mv_show_all_files`)**: 普段は対応ファイルのみに絞って見通しを保ちつつ、フォルダ内のバイナリや `.gitignore` 対象の存在も把握したい場合は ON にして薄グレー表示できます。
* **2 段階テキスト判定 (`isLikelyTextBytes`, `detectTextFormatFromContent`, `classifyFileEntry`)**: AI 時代には拡張子のないテキストファイル（`Dockerfile`, `Makefile`, `README`, `.editorconfig` 等）や未登録拡張子の設定ファイルも多いため、先頭バイト列からテキスト性を判定し、内容（シェバン・JSON・XML・HTML・INI 等）から形式を自動推定（該当なしは `txt` フォールバック）します。未対応・バイナリ選択時は `.unsupported-state` カードを表示し、検索・アウトライン・表示モードを無効化します。

---

## 5. サブバー・ファイル情報・集中モード・「表示モード ▾」メニュー

* **3 カラム構成**: 左（パス／パンくず・バッジ・ピン・ファイルメタ情報）、中央（検索バー `#findBar`：動作仕様は [spec_search_and_filter.md](./spec_search_and_filter.md) を参照）、右（「表示モード ▾」`#subbarMoreBtn`）の 3 カラム構成です。
* **パス・パンくず・タイトル (`updateCurrentPathDisplay()`)**:
  * `document.title`（`dataset.mfBaseTitle` 反映）と `#currentPath` を更新します（ツールチップには `state.activeSlideTitle` も反映）。
  * フォルダを開いており、かつファイル集中モードでない場合は `#currentBreadcrumb` に `/ > dir > file` 形式のパンくずを表示します。
* **ファイルメタ情報 (`updateFileMeta(fileSize, text, dimensions, lineInfo)`)**:
  * 更新日時（`YYYY/MM/DD HH:MM`、ツールチップに秒＋厳密バイト数）、行数（`N 行` または大容量部分読込時の `約 N 行`）、画像寸法（`W × H px`）、人間可読サイズ（`formatBytesHuman`）を表示します。
* **ファイル集中モード (`applyFileViewMode()`)**:
  * `#fileViewModeBtn`（`mv_file_view_mode`）で `body.file-view-mode` を切り替え、パンくず等を隠して本文閲覧に集中できるレイアウトにします（有効時は `Esc` による `#fileList` へのフォーカス移動を抑止）。
* **「表示モード ▾」メニューの位置固定と連続操作**:
  * `📄 ファイル表示` → `🗂️ 一覧表示`（Marp）→ `🖼️ ミニプレビュー`（Marp）→ `🕒 履歴表示`（VCS 時）→ `⚖️ 比較表示` → `📝 Raw表示` → `📽️ プレゼン表示` → 形式固有項目の順で並べます。
  * Raw 切替時も非該当項目を削除せず `disabled` 化して位置を固定し、トグル操作時は `e.stopPropagation()` でメニューを閉じずに即時反映することで、複数の表示オプションを連続で切り替えやすくしています。
* **読み込みスピナー**: 50 KB 以上の非 PDF ファイル切替時は `.viewer-loading` を表示します。

---

## 6. URL ハッシュルーティング・履歴スクロール復元

* **可読ハッシュ生成 (`buildViewerHash()`, `encodeReadableHashVal()`)**:
  * 共有やリロード復元がしやすいよう、`encodeReadableHashVal()` で `/` や UTF-8 文字を可読なまま保ちつつ、`#file=...&anchor=...&compare=...` 等の URL ハッシュを構築します。
* **ハッシュ解析 (`parseViewerHash()`)**:
  * `file`, `anchor`, `compare`, `vcs`, `old`, `new`, `diffMode` の各パラメータを解析し、初期表示やブラウザ履歴移動時の状態復元に使用します。
* **スクロール・表示状態の履歴保存と復元 (`scheduleSaveScrollToHistory()`, `applyHistoryScroll()`)**:
  * `#contentArea` のスクロールから 120ms デバウンスで `history.replaceState` を呼び出し、`{ path, anchor, compare, scrollTop, csvScrollTop, slideIndex, slideGrid, presentationMode, fileViewMode }` を記録します。
  * `popstate` イベントや `loadFileEntries()` 完了時に `applyHistoryScroll()` で位置と表示モードを復元します。
* **ファイル切替時のスクロール／Marp ページ位置の記憶・復元**:
  * 同一セッション内で別ファイルへ切り替え、元のファイルへ戻った際にも以前の閲覧位置を維持できるよう、ファイル単位でスクロール位置（通常 Markdown・Raw / コード等）および Marp 通常表示のスライドページ位置を記憶・復元します。

---

## 7. ペイン幅制御・比例配分レイアウト・モーダルアニメーション

* **サイドバー開閉**:
  * 単一ファイル起動や外部ファイルドロップ時は `collapseSidebarImmediate()` でトランジションなしの即座の折りたたみを行います。
  * `#toggleSidebarBtn` による手動開閉時は `.sidebar.collapsed` を切り替え、`applyProportionalPaneWidths()` を呼び出して他ペイン幅を再計算します。
* **ペインリサイザー (`initPaneResizer()`)**:
  * **左サイドバー（`--sidebar-w`）**: `160px`〜`800px`（デフォルト `280px`）の範囲でリサイズし、`mv_sidebar_width` に保存します。
  * **アウトライン（`--outline-w`）**: `150px`〜`560px`（デフォルト `280px`）の範囲でリサイズし、`mv_outline_width` と `mv_pane_weights` に保存します。
* **比例配分アルゴリズム (`applyProportionalPaneWidths()`, `updatePaneWeightFromDrag()`)**:
  * `.sidebar` と `#vcsDock` を固定幅とし、残りの利用可能幅（`availW`）に対して、最小メイン幅（通常時 `220px`、比較時 `400px`）を保証したうえで、`outline`・`mainLeft`・`compareRight` の 3 領域を `state.paneWeights`（`mv_pane_weights`）の比率で配分します。
* **モーダル原点アニメーション (`animateModalOpenFromOrigin()`, `animateModalCloseToOrigin()`)**:
  * `#mediaLightboxModal` や `#presPreviewModal` の開閉時に `getLinkOriginPoint()` を起点としたズーム遷移を行います（`prefers-reduced-motion: reduce` 設定時は無効化）。

```mermaid
flowchart LR
    SB["固定幅: 左ペイン (.sidebar / 160-800px)"] --- Flex
    subgraph Flex["比例配分領域 (applyProportionalPaneWidths)"]
        direction LR
        OL["アウトライン (outline / 150-560px)"] --- ML["左メイン (mainLeft / 最小 220px・比較時 400px)"] --- CR["比較右ペイン (compareRight / 20-80%)"]
    end
    Flex --- VCS["固定幅: 右ドック (#vcsDock)"]
```

---

## 8. ドラッグ判定・キーボード操作・フォーカス移動

* `hasDragFiles(e)` で `dataTransfer.types` に `'Files'` が含まれる外部ドロップのみを受け付けます。
* `#fileList` フォーカス中は `←` / `→` でフォルダ開閉・階層移動を行い、Marp スライド送りをスキップします。
* 左ペインでファイル選択中に `→` / `Space` で右ペイン（`#contentArea`）へ移動し、右ペイン操作中に `Esc` で左ペインへ戻ることで、マウスを使わずツリーと本文を行き来できます（入力欄フォーカス中・モーダル表示中・`body.file-view-mode` 中は無効）。

---

## 9. 2 画面比較表示モード (`wrapCompareWithRaw`, `openCompareRightFile`, `state.splitCompare`)

* **背景・目的**: プレビューで違和感を見つけたときに元テキスト（Raw）と見比べて原因を確認したり、関連する 2 つの別ファイル（例: 企画書と数値 CSV、テーマ CSS とスライド等）を並べて参照したりするための機能です。左ペイン・アウトライン・検索は常に「左側＝主役、右側＝並べて見る場所」に固定し、操作の迷子を防いでいます。
* **2 通りの起動経路**:
  1. **Raw 比較 (`wrapCompareWithRaw`)**: Raw 表示を持つ形式で「⚖️ 比較表示」を選ぶと、左プレビュー＋右 Raw を並べます。
  2. **別ファイル比較 (`openCompareRightFile`)**: 左ペインの `◫` ボタンや右ペインヘッダーの「📄 別のファイルを選ぶ...」（`#comparePickModal`）から別ファイルを右ペインへ並べて比較します（同じファイルを再選択すると右ペインを閉じます）。
* **右ペイン操作・対応形式・安全策**:
  * 右ペインヘッダーで `📝 Raw` / `✨ プレビュー` 切替、`📄 別のファイルを選ぶ...`、`⇄ 入替`（`swapComparePanes()`）、`✕`（`closeCompareRightPane()`）を提供します。
  * Markdown / Marp（独立ページネーション＋`ResizeObserver` 自動フィット）/ Mermaid / CSV・TSV（先頭 500 行プレビュー）/ JSON・JSONL / INI・TOML・YAML・.env・.properties / HTML・XML / CSS・SCSS・LESS / Diff・Patch / Log / 画像 / PDF / コード・テキストに対応します。
  * 非同期描画には `state.compareRightSeq` による競合ガードを適用し、切替途中の古い描画反映を防ぎます。
* **ペイン幅比率・スクロール保持＆連動・URL 復元**:
  * `attachCompareSplitResizer()` により左右比率を `20%`〜`80%` の範囲でドラッグ調整でき、`state.paneWeights`（`mv_pane_weights`、フォールバック `mv_compare_ratio`）へ永続化します。
  * 切替時は `captureContentScrollState()` / `restoreContentScrollState()` でスクロール位置を保持し、URL ハッシュ `#file=...&compare=...` と `mv_last_compare` でリロード復元します。
  * Raw 比較時は Marp 該当スライド行への自動ジャンプや左右スクロール比率連動（`syncLock` によるループ防止付き）を行い、左ペイン狭幅時は最小幅 `480px` での比例縮小＋横スクロールを行います。
