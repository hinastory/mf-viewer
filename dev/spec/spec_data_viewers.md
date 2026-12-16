# 表形式・構造化データビューア仕様 (`spec_data_viewers.md`)

本仕様書は、大容量ファイルの仮想スクロール基盤、CSV / TSV、Frictionless Data Package、および JSON / JSONL ビューアの仕様を定義します。

---

## 1. 大容量ファイル仮想スクロール基盤 (`createVirtualFileSession`)

* **背景・目的**: AI の分析出力・ログ・テレメトリデータは数万行〜数 GB 規模に達することがありますが、ファイル全体を一括でメモリ・DOM 展開するとブラウザが固まります。必要な周辺チャンク（`512 KB` 単位・保持上限約 `1.5 MB`）だけをオンデマンドで読み込み、数 MB〜数 GB でも軽快な閲覧と検索を両立させるために導入しました。
* **切り替え閾値**: CSV / TSV は `CSV_FULL_LOAD_LIMIT = 5 * 1024 * 1024`（5 MB）超、JSONL・ログ・コード/テキスト・Raw 表示は `LOG_FULL_LOAD_LIMIT = 2 * 1024 * 1024`（2 MB）超で自動切替します。
* **比例仮想スクロール**: ブラウザのレイアウト高さ上限による末尾空白化を防ぐため `MAX_VIRTUAL_H = 400000`（40 万 px 上限）の比例スケーリングを行い、先頭から末尾付近までスクロールバーで移動できるようにしています。
* **ナビゲーションバー (`createVirtualNavBanner`)**: 比例スクロールでは数百万行時の 1px あたりの移動幅が大きくなるため、現在表示範囲と推定総行数（`約 ...`）の表示に加え、`⏮ 先頭へ`・行番号指定ジャンプ・`⏭ 末尾へ`（EOF まで改行数を走査して正確な総行数を確定）を提供しています。
* **非同期全行検索・絞り込み (`state.virtualFindApi`)**: 入力中のリアルタイム走査によるフリーズを防ぐため、`Enter` 確定（またはボタン押下）でファイル全体を 4 MB 単位で非同期チャンク走査します（上限 5,000 件、`✕ 中止` / `✕ 解除`、および `jumpToMatch` によるウィンドウ遷移＆ハイライトに対応）。

```mermaid
flowchart LR
    File["大容量ファイル (数MB〜数GB)"] -->|"512 KB チャンク単位で必要部分のみ読込"| Win["メモリ内ウィンドウ (保持上限 約 1.5 MB)"]
    Win -->|"行高固定 / 比例スケーリング (MAX_VIRTUAL_H = 400,000px)"| View["表示領域 (DOM 仮想化)"]
```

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

## 2. CSV / TSV 仮想スクロール (`drawCsvTable`)

* **DOM 仮想化**: 行高 `ROW_H = 31px` 固定で表示領域＋上下 `OVERSCAN = 15` 行のみを `#csvTbody` に描画し、上下余白は `.csv-vspacer` で確保します。`requestAnimationFrame` と `ResizeObserver` で初期高さを再計測します。5 MB 超時は `createVirtualFileSession()` によるチャンク読み込みへ切り替わります。
* **列フィルタ・全行絞り込み・IME 対応**: `state.csvSearchCols`（`null`=全列、または `Set` で複数列指定）に基づき絞り込み、`refreshBodyOnly()` で高速更新します（`compositionstart` / `compositionend` / `e.isComposing` 対応）。大容量時は `Enter` / `🔍 絞込` 確定でファイル全体を非同期チャンク走査して一致行を抽出します（上限 5,000 件、`✕ 中止` / `✕ 解除` 対応）。
* **列幅リサイズ**: `state.csvColWidths` に幅を保持し、`Math.ceil(rect.width) + 1` で `<colgroup>` へ固定します（リサイズ直後の誤ソートは `justResizedCol` で抑止）。
* **検索連携・モーダル・印刷・Raw**: 通常時は `state.csvFindApi`、大容量時は `state.virtualFindApi` で全セルを検索します。長文セルや列数の多い行も確認・再利用しやすいよう、セルダブルクリックで `openCellModal`、行番号セルダブルクリックで `openRowModal`（`Papa.unparse` コピー付き）を開き、印刷時は `state.csvPrintApi` で先頭最大 2,000 行を一時展開します。`highlightCsvText()` による Raw 表示（1 行目ヘッダー・区切り文字・複数行クォート色分け）に対応。

---

## 3. Frictionless Data Package (`renderDataPackageView`)

* **背景・目的**: Excel ブックの代替として、AI が扱いやすい複数の関連 CSV ファイルを 1 つの「複数シートブック」のようにタブで切り替えて閲覧できるようにするための機能です。
* ファイル名が `datapackage.json` で終わる場合、`resources` 配列から `.csv` / `.tsv` エントリを抽出し、下部にシートタブ（`.sheet-tabs-bar`）を備えた CSV ビューとして表示します。`🧩 JSONソース` 切り替え時は `renderJsonView` へ `onRedraw` / `afterMenu` を渡して `📊 シート表示` 復帰ボタンを維持します。

---

## 4. JSON / JSONL (`renderJsonView`, `buildJsonContainer`, `buildJsonNode`, `renderJsonlFile`)

* **背景・目的**: 設定・API レスポンス・テレメトリ等の構造化データを、用途に応じて「階層構造（ツリー）」と「一覧比較（テーブル）」の両面から軽快に調査できるようにしています。
* **ツリー表示**: `depth >= 2` は展開時まで子要素の DOM 生成を遅延し、各階層を `CHUNK_SIZE = 200` 件単位でチャンク描画します。行クリック開閉、ホバー時パス/値コピー、階層展開（1〜3）、`JSONPath:` コピーバー、および未生成サブツリーも生データ走査（`jsonValMatchesNeedle`）する絞り込み（`savedCollapseMap` で展開状態復元）を備えます。
* **テーブル表示 (`initJsonTable`)**: オブジェクト配列（`canTable`）で切り替え可能（行ごとの構造が揃っていることが多い JSONL はデフォルトでテーブル）。CSV 準拠の仮想スクロール、ソート＋`✕ ソート解除`、列幅リサイズ、行／セル詳細モーダル、印刷時最大 2,000 行展開（比較右ペイン時は非登録）に対応します。
* **大容量 JSONL (`LOG_FULL_LOAD_LIMIT = 2 * 1024 * 1024` / 2 MB 超)**: `createVirtualFileSession()` で仮想ウィンドウ表示し、テーブル・ツリー双方で **1 始まりの通し行番号**、表示モード切替時の画面上部行位置の相互同期（見失い防止）、ツリー表示時のツールバー＆ナビゲーションバー上部固定、`Enter` 確定の全行絞り込み（上限 5,000 件）および `state.virtualFindApi` によるドキュメント内検索に対応します。
* **Raw 表示**: `state.jsonRaw` で `renderCodeView(text, 'json', false)`（2 MB 超 JSONL は `renderVirtualCodeView`）を呼び出し、`onRedraw` / `afterMenu` オプションで `datapackage.json` の `📊 シート表示` 復帰ボタンを維持します。
