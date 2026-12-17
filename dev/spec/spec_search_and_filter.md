# 検索・絞り込み仕様 (`spec_search_and_filter.md`)

本仕様書は、MF Viewer における **ドキュメント内検索**、**フォルダ内全文検索**、および **各ビューア固有の絞り込み（フィルタ）** の設計目的、走査アルゴリズム、大容量ファイル対応、ならびにセキュリティ・パフォーマンス境界を定義します。

---

## 1. 検索・絞り込みの全体像と使い分け

| 機能 | 主なトリガー | 対象範囲 | 実行方式・特徴 |
| :--- | :--- | :--- | :--- |
| **ドキュメント内検索** | `Ctrl+F` / `Cmd+F`（`#findBar`） | 開いている単一ファイル全体 | 形式に応じて「DOM 走査＋SVG/数式」「CSV セル検索」「大容量 4 MB 非同期チャンク走査」を自動切替 |
| **フォルダ内全文検索** | `Ctrl+Shift+F` / `Cmd+Shift+F`（`#folderSearchModal`） | 開いているフォルダ内の全テキストファイル | 6 並列ワーカーで AND/OR/フレーズ/除外検索。通常 4 MB・MD 16 MB 上限、簡易プレビュー＆本体引き継ぎ対応 |
| **ビューア固有の絞り込み** | 各ビューアのツールバー入力欄・ピル | 表示中の表・ツリー・ログ・設定項目 | CSV 列指定フィルタ、JSON ツリー生データ走査、DOM の CSS/XPath 検索、ログレベル別絞り込み等 |
| **ファイルツリーフィルタ** | サイドバー上部のフィルタ入力欄 | ツリー内の相対パス | パス文字列の部分一致で即時絞り込み（折りたたみ状態を一時無視して全一致を表示） |

---

## 2. ドキュメント内検索 (`#findBar`, `runDocumentFind`, `focusCurrentFindMatch`)

### 目的と基本操作
* テキスト本文だけでなく、**SVG 図表内のテキスト・Mermaid ダイアグラム・LaTeX 数式・折りたたみ済みツリー** に含まれる語句も見落とさずに検索・ジャンプできるようにしています。
* `Ctrl+F` / `Cmd+F` でドキュメント内検索バー（`#findBar`）の検索入力欄（`#findInput`）にフォーカスし、単一行（80 文字以下）の選択テキストがあれば自動で取り込んで即座に検索します。
* **検索バー構成要素**: 検索入力欄（`#findInput`）、一致件数表示（`#findCount`：`現在 / 合計`）、大文字/小文字区別トグル（`Aa` / `#findCaseBtn`）、前の一致へ（`▲` / `#findPrevBtn` / `Shift+Enter`）、次の一致へ（`▼` / `#findNextBtn` / `Enter`）、検索クリア（`✕` / `#findClearBtn` / `Esc`）。

### 形式別の 3 系統エンジン振り分け

```mermaid
flowchart TB
    Start["runDocumentFind() 実行"] --> CheckVirtual{"state.virtualFindApi<br/>(2MB/5MB超の仮想ファイル)?"}
    CheckVirtual -->|Yes| Virtual["Enter 確定で 4 MB チャンク非同期走査<br/>(上限 5,000 件 / 進捗 % 表示 / Esc 中止可)"]
    CheckVirtual -->|No| CheckCsv{"state.csvFindApi<br/>(通常 CSV / テーブルJSON)?"}
    CheckCsv -->|Yes| Csv["全セルデータ走査 → 一致セルへスクロール＆強調"]
    CheckCsv -->|No| Dom["通常 DOM 走査 (TreeWalker)"]
    Dom --> Svg["純粋 SVG &lt;text&gt; 強調 + 図表/数式 (.find-diagram-hit)"]
    Svg --> Sort["compareDocumentPosition で DOM 出現順に整列"]
    Sort --> Focus["focusCurrentFindMatch(): 折りたたみ自動展開してジャンプ"]
```

1. **通常 DOM 検索＋図表・数式検索**:
   * `TreeWalker` でテキストノードを走査します（`script`, `style`, `button`, `input`, `textarea`, `.marp-notes`, `mjx-container`, `<foreignObject>` 以外の `<svg>` 内部は除外し、`.code-table` 表示時はコードセル `td.lc` のみに限定）。
   * 純粋な SVG `<text>` 要素は `highlightSvgTextElements()` で検出し、背景に `<rect class="svg-find-bg">` を挿入して強調します。
   * `.mermaid-wrap`（生ソース `dataset.raw`＋描画テキスト照合）、独立 `<svg>`、`mjx-container` には `.find-diagram-hit` を付与し、`compareDocumentPosition()` で本文と図表を DOM 出現順に混ぜて順次ジャンプします。
2. **折りたたみ要素の自動展開 (`focusCurrentFindMatch`)**:
   * 一致箇所が閉じられた要素内にある場合、ジャンプ前に自動で展開します（JSON ツリーの親ノード・長文クランプ、Config セクション・クランプ、DOM ツリー、Stylesheet のタブ切替・アットルール／ルール折りたたみ、Diff ファイルカード、Log の折りたたみスタックトレース）。
3. **大容量仮想ファイル検索 (`state.virtualFindApi`)**:
   * 2 MB 超（CSV は 5 MB 超）のファイルで入力中にリアルタイム走査するとブラウザが固まるため、**入力中は既存ハイライトのクリアと再描画のみ行い、`Enter` 確定（または次へ/前へ）で 4 MB チャンク単位の非同期走査を開始**します（上限 5,000 件・超過時は件数末尾に `+` 表示、`state.virtualFindSeq` による競合破棄対応）。

```mermaid
sequenceDiagram
    participant U as ユーザー
    participant UI as 検索・絞込バー
    participant S as createVirtualFileSession
    participant F as File (元ファイル)

    U->>UI: 検索語を入力 (入力中は走査しない)
    U->>UI: Enter 確定 / 検索ボタン押下
    loop 4 MB チャンク単位で非同期走査 (上限 5,000件 / 中止可)
        S->>F: slice(offset, offset + 4MB)
        F-->>S: チャンクテキスト
        S-->>UI: 一致件数・進捗を更新
    end
    U->>UI: 一致項目をクリック (jumpToMatch)
    S->>F: 該当位置周辺 512 KB を再読込
    S-->>UI: ウィンドウ切替 & 該当行ハイライト
```

---

## 3. フォルダ内全文検索 (`#folderSearchModal`, `runFolderSearch`)

* **背景・目的**: フォルダ内の複数資料を横断して「あの言葉がどの資料・どのスライドに書かれていたか」を素早く見つけ、右ペインで確認したうえで即座に本体画面へ移動するための機能です（「ファイル」→「🔍 フォルダ内全文検索」`#folderSearchBtn` または `Ctrl+Shift+F` / `Cmd+Shift+F`）。
* **モーダル構成 UI 呼称**: ヘッダータイトル（`#folderSearchModalTitle`）、検索キーワード入力欄（`#folderSearchInput`）＋消去ボタン（`#folderSearchClearBtn`）、実行／中止ボタン（`🔍 検索` `#folderSearchRunBtn` / `⏹ 中止` `#folderSearchStopBtn`）、フィルタ行（`ドキュメント / 設定`・`レンダリング用`・`データ`・`言語` 各ツールチップ付き、`.gitignore に従う`、`Aa 大文字/小文字を区別`、`選択フォルダ配下` `#folderSearchSubdirChk`）、ステータス欄（`#folderSearchStatus`・超過時の `⚠️ 一部のみ N` リンク → 一部のみ検索モーダル `.fs-partial-modal-backdrop`）、右プレビューペインヘッダー（`✨ プレビュー`/`📝 Raw表示` `#folderSearchPreviewModeBtn`、`↗ 本体で開く` `#folderSearchOpenMainBtn`）。
* **対象・クエリ・大容量スキャン上限**:
  * テキストファイルのみ対象（`FS_BINARY_EXTS`、先頭 4 KB の NUL バイトを除外）。巨大なログ等が 1 つ含まれるだけで検索全体が停止するのを防ぐため、通常ファイルは `FS_CHUNK_SCAN_BYTES = 4 MB`、長文ドキュメント・スライド集の網羅性を優先する `.md` / `.markdown` は `FS_MD_MAX_SCAN_BYTES = 16 MB` まで（UTF-8 改行境界で安全に切断）をスキャンします。
  * `parseFolderSearchQuery()` によりファイル単位の **AND / OR（`OR` / `|`）/ フレーズ（`"..."`）/ 除外（`-語句`）** に対応します。
* **フィルタ・並列走査**:
  * `FS_EXT_CATEGORIES` の 4 分類（ホバーで拡張子一覧表示）、階層別 `.gitignore` 評価（`compileGitignoreRules` / `isIgnoredByGitignore`、デフォルト ON）、大文字/小文字区別を `localStorage` に永続化し、6 並列ワーカープール（1 ファイル上限 200 件・合計 5,000 件・キャンセル対応）で走査します。
  * サイドバー（`#fileList`）でフォルダが選択されている場合（`getSelectedFolderPath()`）に限り、「選択フォルダ配下」（`#folderSearchSubdirChk`）オプションを表示します（誤絞り込みを防ぐため状態は永続化せず、モーダルを開くたびに初期値 OFF）。ON 時はモーダルタイトルを `🔍 フォルダ内全文検索 (<選択フォルダパス>)` へ更新して選択中のフォルダ配下（子孫フォルダ含む）のみを検索対象にします。
* **一部のみ検索モーダル (`openPartialFilesModal`) と検索語引き継ぎ**:
  * スキャン上限を超えたファイルがある場合、見落としを防ぐため `#folderSearchStatus` にクリック可能な `⚠️ 一部のみ N` ボタン（`.fs-status-partial-link`）を表示し、クリックで `.fs-partial-modal-backdrop`（`z-index: 10030`）モーダルに一覧提示します。一覧からクリックすると本体で開き、`state.virtualFindApi` / `runDocumentFind` へ検索語を引き継いでファイル後半までシームレスに検索できます。
* **右ペイン簡易プレビュー**:
  * コード行番号・一致強調に加え、`.md` / `.markdown` の `✨ プレビュー` / `📝 Raw表示` 切替に対応。図表ハイライト（`highlightDomMatches` / `highlightSvgTextElements` / `.fs-diagram-hit`）、Marp 発表者ノート（`.fs-marp-notes`、ヒット時自動展開）、見出し・Mermaid `dataset.fsRaw` 照合による高精度ジャンプに対応します。
  * `FS_PREVIEW_EXCERPT_THRESHOLD = 2 MB` 超のファイルは該当行前後 `FS_PREVIEW_EXCERPT_RADIUS = 100` 行のみを抜粋プレビュー表示し、`↗ 本体で開く` 時は `_virtualNav.jumpLine()` 連携および `runDocumentFind` / `state.virtualFindApi` への検索語引き継ぎを実行します。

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

## 4. 各ビューア固有の絞り込み（フィルタ）

ドキュメント内検索（ハイライト＆ジャンプ）とは別に、構造化データやログを「条件に合う行・項目だけに絞って俯瞰する」ための専用フィルタを備えています。

| ビューア | 絞り込み機能と仕様 |
| :--- | :--- |
| **CSV / TSV / テーブル JSON** | `state.csvSearchCols`（`null`=全列、または `Set` で複数列指定）に基づく行絞り込み。IME 確定制御付きで `refreshBodyOnly()` を高速更新。5 MB 超（テーブル JSONL は 2 MB 超）は `Enter` / `🔍 絞込` 確定で 4 MB チャンク非同期走査（上限 5,000 件、`✕ 中止` / `✕ 解除`）を実行。 |
| **JSON ツリー** | 展開済み DOM だけでなく、未生成の深いサブツリー（`depth >= 2`）も生データ走査（`jsonValMatchesNeedle`）して一致箇所を含む枝のみ表示。絞り込み解除時は `savedCollapseMap` で元の折りたたみ状態を復元。2 MB 超 JSONL は `Enter` 確定の全行絞り込みに対応。 |
| **設定ファイル** | ツールバー（幅 `240px`）のキーワード絞り込みに対応。**機密値マスク（`isSensitiveConfigEntry`）が ON の項目は、検索一致からの値推測を防ぐため値による検索対象から意図的に除外**。 |
| **HTML / XML DOM** | **テキスト / CSS セレクタ / XPath** の 3 モード検索に対応し、一致ノードをツリー上で強調・展開。 |
| **スタイルシート** | ルール・変数・カラーパレットをキーワードで絞り込むクイックフィルタを提供。 |
| **ログ (`.log`)** | レベル別件数ピル（`ERROR` / `WARN` / `INFO` / `DEBUG`）によるトグル絞り込み ＋ キーワードフィルタ（2 MB 超は `Enter` 確定の全行チャンク走査・上限 5,000 件）。 |
| **サイドバーツリー** | ファイル名絞り込み入力欄（`#fileFilterInput`）により、開いているフォルダ内の相対パス部分一致でリアルタイムにファイルを絞り込み。 |
