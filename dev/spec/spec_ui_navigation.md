# UI シェル・検索・2画面比較・VCS 履歴仕様 (`spec_ui_navigation.md`)

本仕様書は、ヘッダー／サイドバー／サブバーの共通 UI、ドキュメント内検索・フォルダ内全文検索、2 画面比較表示、および Git / `jj` 履歴・差分ビューアの仕様を定義します。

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

## 4. サブバー・「表示モード ▾」メニュー・ドキュメント内検索

* サブバーは左（パス／パンくず・バッジ・ピン・`updateFileMeta()` のファイル情報）・中央（`#findBar`）・右（「表示モード ▾」`#subbarMoreBtn`）の 3 カラム構成です。
* **「表示モード ▾」メニューの位置固定と連続操作**: `📄 ファイル表示` → `🗂️ 一覧表示`（Marp）→ `🖼️ ミニプレビュー`（Marp）→ `🕒 履歴表示`（VCS 時）→ `⚖️ 比較表示` → `📝 Raw表示` → `📽️ プレゼン表示` → 形式固有項目の順で並べます。Raw 切替時も非該当項目を削除せず `disabled` 化して位置を固定し、トグル操作時は `e.stopPropagation()` でメニューを閉じずに即時反映することで、複数の表示オプションを連続で切り替えやすくしています。
* **ドキュメント内検索 (`runDocumentFind`)**: テキストノード（`<foreignObject>` 含む）に加え、純粋な SVG `<text>` を `highlightSvgTextElements()` で強調し、`mjx-container` や生ソース一致の `.mermaid-wrap` / `<svg>` には `.find-diagram-hit` を付与して DOM 出現順にジャンプします（本文だけでなく図表・数式内の語句も見落とさないため）。
* **読み込みスピナー・チラつき防止**: 50 KB 以上の非 PDF ファイル切替時は `.viewer-loading` を表示し、リロード時は `<head>` 同期スクリプトで `html.mv-restoring` / `html.mv-restoring-file-view` を付与して復元完了まで初期画面のチラつきを抑止します。

---

## 5. フォルダ内全文検索 (`#folderSearchModal`, `runFolderSearch`)

* **背景・目的**: フォルダ内の複数資料を横断して「あの言葉がどの資料・どのスライドに書かれていたか」を素早く見つけ、右ペインで確認したうえで即座に本体画面へ移動するための機能です（「ファイル」→「🔍 全文検索」または `Ctrl+Shift+F` / `Cmd+Shift+F`）。
* **対象・クエリ・大容量スキャン上限**: テキストファイルのみ対象（`FS_BINARY_EXTS`、先頭 4 KB の NUL バイトを除外）。巨大なログ等が 1 つ含まれるだけで検索全体が停止するのを防ぐため、通常ファイルは `FS_CHUNK_SCAN_BYTES = 4 MB`、長文ドキュメント・スライド集の網羅性を優先する `.md` / `.markdown` は `FS_MD_MAX_SCAN_BYTES = 16 MB` まで（UTF-8 改行境界で安全に切断）をスキャンします。`parseFolderSearchQuery` によりファイル単位の **AND / OR（`OR` / `|`）/ フレーズ（`"..."`）/ 除外（`-語句`）** に対応します。
* **一部のみ検索モーダル (`openPartialFilesModal`)**: スキャン上限を超えたファイルがある場合、見落としを防ぐため `#folderSearchStatus` にクリック可能な `⚠️ 一部のみ N` ボタン（`.fs-status-partial-link`）を表示し、クリックで `.fs-partial-modal-backdrop`（`z-index: 10030`）モーダルに一覧提示します。一覧からクリックすると本体で開き、`state.virtualFindApi` / `runDocumentFind` へ検索語を引き継いでファイル後半までシームレスに検索できます。
* **フィルタ・走査**: `FS_EXT_CATEGORIES` の 4 分類（ホバーで拡張子一覧表示）、階層別 `.gitignore` 評価（`compileGitignoreRules` / `isIgnoredByGitignore`、デフォルト ON）、大文字/小文字区別を `localStorage` に永続化し、6 並列ワーカープール（1 ファイル上限 200 件・合計 5,000 件・キャンセル対応）で走査します。
* **右ペイン簡易プレビュー**: コード行番号・一致強調に加え、`.md` / `.markdown` の `✨ プレビュー` / `📝 Raw表示` 切替に対応。図表ハイライト（`highlightDomMatches` / `highlightSvgTextElements` / `.fs-diagram-hit`）、Marp 発表者ノート（`.fs-marp-notes`、ヒット時自動展開）、見出し・Mermaid `dataset.fsRaw` 照合による高精度ジャンプに対応します。`FS_PREVIEW_EXCERPT_THRESHOLD = 2 MB` 超のファイルは該当行前後 `FS_PREVIEW_EXCERPT_RADIUS = 100` 行のみを抜粋プレビュー表示し、`↗ 本体で開く` 時は `_virtualNav.jumpLine()` 連携および `runDocumentFind` / `state.virtualFindApi` への検索語引き継ぎを実行します。

```mermaid
sequenceDiagram
    participant U as ユーザー
    participant FS as 全文検索モーダル (runFolderSearch)
    participant PM as 一部のみモーダル (openPartialFilesModal)
    participant Main as 本体ビューア (openFile)

    U->>FS: 検索語を入力して実行
    FS->>FS: 6並列ワーカー走査 (通常 4MB / MD 16MB 上限)
    alt スキャン上限を超えたファイルが存在
        FS-->>U: ステータスに「⚠️ 一部のみ N」リンク表示
        U->>PM: 「⚠️ 一部のみ N」をクリック
        PM-->>U: 上限超過ファイル一覧を表示
        U->>PM: 対象ファイルをクリック
        PM->>Main: openFile() で本体へ展開
    else プレビューから「↗ 本体で開く」
        U->>Main: 該当行・検索語を引き継いで遷移
    end
    Main->>Main: virtualFindApi / runDocumentFind へ検索語を自動引き継ぎ
```

---

## 6. ドラッグ判定・キーボード操作・フォーカス移動

* `hasDragFiles(e)` で `dataTransfer.types` に `'Files'` が含まれる外部ドロップのみを受け付けます。
* `#fileList` フォーカス中は `←` / `→` でフォルダ開閉・階層移動を行い、Marp スライド送りをスキップします。
* 左ペインでファイル選択中に `→` / `Space` で右ペイン（`#contentArea`）へ移動し、右ペイン操作中に `Esc` で左ペインへ戻ることで、マウスを使わずツリーと本文を行き来できます（入力欄フォーカス中・モーダル表示中・`body.file-view-mode` 中は無効）。

---

## 7. 2 画面比較表示モード (`wrapCompareWithRaw`, `restoreOrMountCompareRightPane`, `state.splitCompare`)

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

---

## 8. Git / `jj` 履歴・差分ビューア (`dev/libs/git-reader.js`, `renderVcsDock`, `renderVcsDiffContent`)

* **背景・目的**: AI と協働するとファイル変更が高速に積み重なるため、エディタやターミナルへ戻らずブラウザ上で「いつ・どこがどう変わったか」「なぜ変えたか」と過去時点のレンダリング結果を即座に確認できるようにしています。完全オフラインかつ読み取り専用のまま動作させるため、外部コマンドを呼ばずブラウザ標準の `DecompressionStream` で `.git` を直接読み取る設計です（※ 非 colocate の `jj` 単体リポジトリは対象外）。

### バックエンド (`dev/libs/git-reader.js`)
* `window.MfGitReader`（`openRepo`, `computeLineDiff`, `parseCommitMessage`）として本体から分離しています。
* `DecompressionStream('deflate')` を用いて `.git/objects`（loose / packfile v2・`OFS_DELTA` / `REF_DELTA`）と `.git/HEAD` / `refs` / `packed-refs`（ブランチ・タグ・注釈付きタグ peel 含む）を完全オフラインで読み取ります。

### UI・履歴・差分表示・ブランチ切替
* フォルダ選択時に `.git` / `.jj` を検出すると「表示モード ▾」に `🕒 履歴表示` を表示し、右ドック `#vcsDock`（リサイズ可、`--vcs-right-offset` で右下フローティングボタンを避ける制御付き）を開閉します。
* **機能一覧**: 「📄 このファイル」「📁 全体」切替、未コミット変更（`HEAD` との差分、テキストの CRLF/LF 差のみの場合は変更なし扱い）、コミット一覧（`## 会話ログ要約` 構造化バッジ・ブランチ/タグピル表示）、`👁️ この時点を表示`（仮想 `File` 経由）、`⚖️ 差分表示 ▾`（最新との差分・相対コミット指定・Split / Unified・画像並置比較）、およびヘッダーバッジからの他ブランチ／タグ参照切替（`HEAD` 維持）を提供します。
* **差分ハイライト・URL 復元・自動更新**: 比較元（`.active-diff-old`）と比較先（`.active-diff-new`）を色分け表示し、URL ハッシュ `#file=...&vcs=diff&old=...&new=...&diffMode=...` でリロード・`popstate` 復元に対応します。`checkAutoReload()` で `.git/HEAD` や参照先 ref の更新を検知すると `invalidateCache()` のうえ自動再描画します。
