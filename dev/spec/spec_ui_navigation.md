# UI シェル・ナビゲーション・2画面比較仕様 (`spec_ui_navigation.md`)

本仕様書は、ウェルカム画面・トップバー／各種メニュー／モーダル・サイドバーツリー・サブバー・URL ハッシュ＆履歴復元・ペイン幅比例配分・キーボード操作・2 画面比較表示の仕様を定義します（検索・絞り込みは [spec_search_and_filter.md](./spec_search_and_filter.md)、Git / `jj` 履歴・差分ビューアは [spec_vcs_history.md](./spec_vcs_history.md) を参照）。

---

## 0. 画面構造と各ペインの正式呼称

MF Viewer の画面レイアウトは、上部の **トップバー** と、その下の **ワークスペース**（サイドバー＋メインビューア領域）の 2 段構造です。各領域を会話や仕様書で指すときは、以下の正式呼称を使うと認識のズレを防げます。

### 画面レイアウト図

![MF Viewer 画面レイアウト図](./ui_layout.svg)

> **※ フローティング UI（レイアウト枠外に重畳表示）**: 先頭へ戻るボタン（`#scrollTopBtn`）、プレゼン表示時の終了ボタン（`#presExitBtn`）・描画ツール（`#presToolBtn`）・発表者ノート（`#marpNotesBtn` / `#marpNotesPopup`）。

### 各ペイン・領域の呼称一覧

| # | 正式呼称 | 主な表示内容・役割 | DOM ID / クラス | 幅・表示条件 |
| :--- | :--- | :--- | :--- | :--- |
| ① | **トップバー** | サイドバー開閉、`ファイル` メニュー、フォルダ別ピン留め、`⋯` 設定メニュー | `header.topbar` | 画面最上部固定。通常 MD・Raw/コードの 1 画面表示では下スクロール時に自動非表示（サブバーホバーで一時表示） |
| ② | **サイドバー** | フォルダ名、ファイル名絞り込み、お気に入り `★`、全展開/全折畳、ファイルツリー | `#sidebar` / `.sidebar` | 固定幅 `--sidebar-w`（既定 `280px`、`160px〜800px` 可変）。単一ファイル表示・集中モード時は折りたたみ |
| ③ | **サブバー** | 種別バッジ、ファイル名・メタ情報、ピン留めボタン、パンくず、ドキュメント内検索バー（`#findBar`）、`表示モード ▾` | `#subbar` / `.subbar` | ファイル表示時のみ表示（ウェルカム画面では非表示）。3 カラム構成 |
| ④ | **通知バナー帯** | 過去コミット閲覧中の「最新に戻る」、Marp 一時テーマ適用中の「元のテーマに戻す」 | `#vcsPastBanner` / `#marpTempThemeBanner` | 該当状態時のみ表示 |
| ⑤ | **アウトラインペイン** | Markdown 見出し・Marp スライド一覧・リンク一覧（画面見出し: `📑 ナビゲーション`） | `#outlineDock` / `.outline-pane` | 比例配分幅 `--outline-w`（既定 `280px`、`150px〜560px` 可変）。対応形式のみ表示、折りたたみ時は端に開閉タブ（`#outlineEdgeToggle`） |
| ⑥ | **コンテンツ領域** | ファイル本体のスクロール表示領域（ウェルカム画面もここに表示） | `#contentArea` / `.content-scroll` | 残余幅を占有。通常は単一表示、2 画面比較時は ⑥-a と ⑥-b に分割 |
| ⑥-a | **メインペイン** | 現在開いている主ファイルのプレビュー / Raw 表示。アウトラインペイン・検索の対象は常にこちら | `mainLeft`（`#contentArea` 内） | 最小 `220px`（2 画面比較時は `400px`）。⑤・⑥-b と比例配分 |
| ⑥-b | **比較右ペイン** | Raw 比較、または別ファイル比較の右側表示（ヘッダーに `📝 Raw表示`/`✨ プレビュー` 切替・`📄 別のファイルを選ぶ...`・`⇄ 入替`・`✕`） | `compareRight`（`#contentArea` 内） | 2 画面比較時のみ表示。比率 `20%〜80%` 可変 |
| ⑦ | **履歴パネル** | Git / `jj` のブランチ/タグ切替、このファイル/全体タブ、コミット履歴・差分表示操作 | `#vcsDock` / `.vcs-dock` | 固定幅 `--vcs-w`（既定 `340px`、最大 `60vw`）。`表示モード ▾` →「🕒 履歴表示」で開閉 |

### 共通 UI コンポーネント呼称一覧（他仕様書に属さない共通 UI）

| 分類 | 正式呼称 | 主なボタン・項目・DOM ID | 備考 |
| :--- | :--- | :--- | :--- |
| **トップバー** | サイドバー切替ボタン / ファイルメニュー / ピン留めバー / 設定メニュー | `#toggleSidebarBtn` (`☰`), `#fileMenuBtn` (`ファイル`), `#topbarPinsContainer`, `#topbarMoreBtn` (`⋯`) | `#fileDropdownMenu` 内: `📁 フォルダを開く` / `📄 ファイルを開く` / `🔍 フォルダ内全文検索` / `⚡ 自動更新` / `👁️ 全ファイル表示` / `★ お気に入りフォルダ` / `最近開いたフォルダ（最大10件）` |
| **設定メニュー** | `⋯` メニュー | `#topbarMoreMenu` (`🌙 ダークモード` / `☀️ ライトモード`, `📖 ご利用ガイド`, `⌨️ ショートカット一覧`, `ℹ️ MF Viewerについて`, `🗑️ 設定を初期化`) | 右端配置 |
| **サイドバー** | 絞り込み入力 / フォルダ名 / お気に入り / 全展開・全折畳 | `#fileFilterInput`, `#sidebarFolderName`, `#favFolderBtn` (`★`), `#expandAllBtn` (`⊞`), `#collapseAllBtn` (`⊟`), `#fileList` | ツリー各行の `◫` は比較右ペインに表示 |
| **サブバー（共通）** | 種別バッジ / ファイル名 / ピン留め / メタ情報 / パンくず / 権限再許可 / 表示モード | `#currentTypeBadge`, `#currentPath`, `#pinFileBtn`, `#currentFileMeta`, `#currentBreadcrumb`, `#permRegrantBtn` (`🔒 自動更新を再開`), `#subbarMoreBtn` (`表示モード ▾`) | `#subbarMoreMenu` 共通項目: `📄 ファイル表示`, `⚖️ 比較表示`, `📝 Raw表示` / `✨ プレビュー`。検索欄 `#findBar` は `spec_search_and_filter.md` 参照 |
| **共通モーダル** | ファイルを開く / 比較ファイル選択 / ピン留め欠損 / フォルダ復元選択 / 別タブ重複警告 / ガイド案内・エラー / ショートカット / About / ライセンス / 設定初期化 | `#openFileModal`, `#comparePickModal`, `#pinMissingModal`, `#restorePickModal`, `#dupFolderWarnModal`, `#guidePromptModal`, `#guideErrorModal`, `#shortcutsModal`, `#aboutModal`, `#licensesModal`, `#resetSettingsModal` | 共通コピーボタン表記は `📋 コピー` / `✅ コピー済み` |
| **共通オーバーレイ** | ドロップオーバーレイ / 先頭へ戻るボタン | `#dropOverlay`, `#scrollTopBtn` (`↑`) | 画面全体 D&D 案内、長文・コード下部復帰 |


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
  * フォルダ／ファイルを開く操作と「🔍 フォルダ内全文検索」（`#folderSearchBtn`、詳細は [spec_search_and_filter.md](./spec_search_and_filter.md)）に加え、トグル設定（自動更新 `#autoReloadBtn` / `mv_auto_reload`、全ファイル表示 `#showAllFilesBtn` / `mv_show_all_files`）を提供します。
  * **お気に入りフォルダ (`mv_favorite_items`)**: サイドバーの `#favFolderBtn`（`⭐`）から現在開いているフォルダを登録／解除できます（`state.dirHandle` がある場合のみ有効）。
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

## 4. サイドバーツリー・全ファイル表示・未登録テキスト判定 (`renderFileList`)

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
* **共通モーダル原点アニメーション (`animateModalOpenFromOrigin()`, `animateModalCloseToOrigin()`)**:
  * クリック起点座標（`getLinkOriginPoint()`）からモーダルをズーム展開・収縮する共通アニメーションヘルパーです（`prefers-reduced-motion: reduce` 設定時は無効化）。適用先の `#mediaLightboxModal`（図・画像拡大）と `#presPreviewModal`（相対リンク簡易プレビュー）の機能 UI 仕様は [spec_markdown_marp.md](./spec_markdown_marp.md) を参照してください。

```mermaid
flowchart LR
    SB["固定幅: サイドバー (.sidebar / 160-800px)"] --- Flex
    subgraph Flex["比例配分領域 (applyProportionalPaneWidths)"]
        direction LR
        OL["アウトラインペイン (outline / 150-560px)"] --- ML["メインペイン (mainLeft / 最小 220px・比較時 400px)"] --- CR["比較右ペイン (compareRight / 20-80%)"]
    end
    Flex --- VCS["固定幅: 履歴パネル (#vcsDock)"]
```

---

## 8. ドラッグ判定・キーボード操作・フォーカス移動

* `hasDragFiles(e)` で `dataTransfer.types` に `'Files'` が含まれる外部ドロップのみを受け付けます。
* `#fileList` フォーカス中は `←` / `→` でフォルダ開閉・階層移動を行い、Marp スライド送りをスキップします。
* サイドバーでファイル選択中に `→` / `Space` でコンテンツ領域（`#contentArea`）へ移動し、コンテンツ領域操作中に `Esc` でサイドバーへ戻ることで、マウスを使わずツリーと本文を行き来できます（入力欄フォーカス中・モーダル表示中・`body.file-view-mode` 中は無効）。

---

## 9. 2 画面比較表示モード (`wrapCompareWithRaw`, `openCompareRightFile`, `state.splitCompare`)

* **背景・目的**: プレビューで違和感を見つけたときに元テキスト（Raw）と見比べて原因を確認したり、関連する 2 つの別ファイル（例: 企画書と数値 CSV、テーマ CSS とスライド等）を並べて参照したりするための機能です。サイドバー・アウトラインペイン・検索は常に「メインペイン＝主役、比較右ペイン＝並べて見る場所」に固定し、操作の迷子を防いでいます。
* **2 通りの起動経路**:
  1. **Raw 比較 (`wrapCompareWithRaw`)**: Raw 表示を持つ形式で「⚖️ 比較表示」を選ぶと、メインペイン（プレビュー）＋比較右ペイン（Raw）を並べます。
  2. **別ファイル比較 (`openCompareRightFile`)**: サイドバーの `◫` ボタンや比較右ペインヘッダーの「📄 別のファイルを選ぶ...」（`#comparePickModal`）から別ファイルを比較右ペインへ並べて比較します（同じファイルを再選択すると比較右ペインを閉じます）。
* **比較右ペイン操作・対応形式・安全策**:
  * 比較右ペインヘッダーで `📝 Raw表示` / `✨ プレビュー` 切替、`📄 別のファイルを選ぶ...`、`⇄ 入替`（`swapComparePanes()`）、`✕`（`closeCompareRightPane()`）を提供します。
  * Markdown / Marp（独立ページネーション＋`ResizeObserver` 自動フィット）/ Mermaid / CSV・TSV（先頭 500 行プレビュー）/ JSON・JSONL / INI・TOML・YAML・.env・.properties / HTML・XML / CSS・SCSS・LESS / Diff・Patch / Log / 画像 / PDF / コード・テキストに対応します。
  * 非同期描画には `state.compareRightSeq` による競合ガードを適用し、切替途中の古い描画反映を防ぎます。
* **ペイン幅比率・スクロール保持＆連動・URL 復元**:
  * `attachCompareSplitResizer()` により左右比率を `20%`〜`80%` の範囲でドラッグ調整でき、`state.paneWeights`（`mv_pane_weights`、フォールバック `mv_compare_ratio`）へ永続化します。
  * 切替時は `captureContentScrollState()` / `restoreContentScrollState()` でスクロール位置を保持し、URL ハッシュ `#file=...&compare=...` と `mv_last_compare` でリロード復元します。
  * Raw 比較時は Marp 該当スライド行への自動ジャンプや左右スクロール比率連動（`syncLock` によるループ防止付き）を行い、メインペイン狭幅時は最小幅 `480px` での比例縮小＋横スクロールを行います。
