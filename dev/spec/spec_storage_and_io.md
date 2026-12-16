# ファイル読み込み・永続化・同期仕様 (`spec_storage_and_io.md`)

本仕様書は、ファイルの入力経路、ブラウザストレージ（`localStorage` / `IndexedDB`）の設計、非同期競合制御、および自動更新ポーリングを定義します。

---

## 1. 入力経路と用途に応じた画面モード切替

1. **File System Access API**: `window.showDirectoryPicker` / `window.showOpenFilePicker` を優先使用し、ハンドルを永続化します。
2. **フォールバック入力**: `<input type="file" webkitdirectory>` および `<input type="file">` に対応（Safari / Firefox 等でも基本閲覧を妨げないため）。
3. **ドラッグ＆ドロップ・単体表示の最適化**:
   * フォルダドロップ（`webkitGetAsEntry` による再帰走査）時は左ペインを表示。
   * **単体ファイルドロップおよび「📄 ファイルを開く」モーダル経由時**: 1 ファイルだけサッと確認したい場面ではツリーより閲覧領域の広さが優先されるため、左ペインをアニメーションなしで即座に折りたたみ、単体表示モードとして開きます。

---

## 2. ブラウザストレージ設計

作業中のフォルダ・表示モード・ペイン幅・検索設定をリロード後も維持し、「毎回開き直す・設定し直す」手間をなくすため、設定値は `localStorage`（`mv_` 接頭辞で統一し一括初期化可能）、ファイル／ディレクトリハンドルは `IndexedDB` に保存します。

| ストレージ | キー / ストア名 | 保存内容 |
| :--- | :--- | :--- |
| **`localStorage`** | `mv_theme` | `'light'` または `'dark'` |
| **`localStorage`** | `mv_sidebar_width` | 左ペインの幅（px 文字列） |
| **`localStorage`** | `mv_last_file` | 最後に開いたファイルの相対パス |
| **`localStorage`** | `mv_last_dir_name` | 最後に開いたフォルダ名 |
| **`localStorage`** | `mv_last_session_mode` | 直前のセッション種別（単体・D&D 復元用） |
| **`localStorage`** | `mv_last_sidebar_collapsed` | 直前の左ペイン折りたたみ状態 |
| **`localStorage`** | `mv_recent_items` | 最近開いた項目（最大 10 件）のメタデータ配列（JSON） |
| **`localStorage`** | `mv_favorite_items` | お気に入りフォルダのメタデータ配列（JSON） |
| **`localStorage`** | `mv_auto_reload` | 自動更新機能の ON/OFF（`'true'` / `'false'`） |
| **`localStorage`** | `mv_show_outline` | アウトラインパネルの開閉状態（`'true'` / `'false'`） |
| **`localStorage`** | `mv_outline_width` | アウトラインパネルの幅（px 文字列） |
| **`localStorage`** | `mv_sec_<key>` | ナビゲーション各セクション（`outline`, `anchor`, `rel`, `ext`）の開閉状態 |
| **`localStorage`** | `mv_file_view_mode` | 「📄 ファイル表示」モードの ON/OFF（`'true'` / `'false'`） |
| **`localStorage`** | `mv_presentation_mode` | 「📽️ プレゼン表示」モードの ON/OFF（`'true'` / `'false'`） |
| **`localStorage`** | `mv_split_compare` | 「⚖️ 比較表示」モードの ON/OFF（`'true'` / `'false'`） |
| **`localStorage`** | `mv_show_raw` | 「📝 Raw表示」モードの ON/OFF（`'true'` / `'false'`） |
| **`localStorage`** | `mv_slide_grid` | Marp「🗂️ 一覧表示」モードの ON/OFF（`'true'` / `'false'`） |
| **`localStorage`** | `mv_mini_preview` | Marp アウトライン「🖼️ ミニプレビュー」表示の ON/OFF（初期値 ON） |
| **`localStorage`** | `mv_code_wrap` | 「↩️ 折り返し」の ON/OFF（`'true'` / `'false'`） |
| **`localStorage`** | `mv_compare_ratio` | 「⚖️ 比較表示」時の左ペイン幅比率（`20`〜`80`%） |
| **`localStorage`** | `mv_pane_weights` | アウトライン・左メインペイン・比較右ペインの横幅比率 `{ outline, mainLeft, compareRight }`（JSON） |
| **`localStorage`** | `mv_last_compare` | 2 画面ファイル比較の右ペイン表示対象ファイルパス |
| **`localStorage`** | `mv_fs_gitignore` | 全文検索の「.gitignore に従う」ON/OFF（初期値 ON） |
| **`localStorage`** | `mv_fs_case` | 全文検索の「Aa 大文字/小文字を区別」ON/OFF |
| **`localStorage`** | `mv_fs_cat_doc` | 全文検索「ドキュメント」カテゴリ ON/OFF（初期値 ON） |
| **`localStorage`** | `mv_fs_cat_render` | 全文検索「設定・レンダリング用」カテゴリ ON/OFF（初期値 ON） |
| **`localStorage`** | `mv_fs_cat_data` | 全文検索「データ」カテゴリ ON/OFF（初期値 ON） |
| **`localStorage`** | `mv_fs_cat_lang` | 全文検索「言語」カテゴリ ON/OFF（初期値 ON） |
| **`localStorage`** | `mv_fs_left_w` | 全文検索モーダル左ペイン幅比率（`%` 文字列） |
| **`localStorage`** | `mv_show_all_files` | 「👁️ 全ファイル表示」の ON/OFF（`'true'` / `'false'`） |
| **`localStorage`** | `mv_dom_inspector_width` | HTML / XML DOM ビューア右インスペクタパネルの幅（px 文字列） |
| **`localStorage`** | `mv_vcs_width` | 履歴パネル（`#vcsDock`）の幅（px 文字列） |
| **`localStorage`** | `mv_vcs_open` | 履歴パネル（`#vcsDock`）の開閉状態（`'true'` / `'false'`） |
| **`localStorage`** | `mv_pinned_files_by_folder` | フォルダごとのピン留めファイル一覧（JSON） |
| **`localStorage`** | `mv_srv_recent_<serverName>` | サーバブリッジ利用時の最近開いた項目配列（JSON） |
| **`localStorage`** | `mv_srv_fav_<serverName>` | サーバブリッジ利用時のお気に入りフォルダ配列（JSON） |
| **`IndexedDB`** | DB: `multi_viewer_db` / Store: `handles` | `lastDir`、`guideDir`、`lastFiles`、および `dir:<name>` / `file:<name>` |

### `localStorage` の値形式・スキーマ・排他ルール
* **真偽値の保存形式**: 一般の設定キーは `'true'` / `'false'`（`mv_sec_<key>` は `'false'` のみ折りたたみ、未設定は展開）で保存しますが、全文検索モーダル系（`mv_fs_gitignore`, `mv_fs_case`, `mv_fs_cat_*`）のみ **`'1'` / `'0'`** で保存します。
* **セッション種別とフォルダ名の排他**: `mv_last_session_mode` は `'dir'` または `'files'` を保持します。`'files'`（単体・D&D セッション）保存時は `mv_last_dir_name` を `removeItem()` で削除し、次回リロード時に古いフォルダが誤復元されないようにします。
* **JSON 構造と上限**:
  * `mv_recent_items`: `[{ key, type, name, path, ext }]` の配列（先頭が最新、最大 10 件）。`key` は `IndexedDB` のハンドル保存キーと 1:1 対応します。
  * `mv_favorite_items`: `key`（`dir:<folderName>`）を含むフォルダメタデータオブジェクトの配列。
  * `mv_pinned_files_by_folder`: `{ "dir:<folderName>": string[] }` 形式のマップ。フォルダ内のピン留めが 0 件になった場合は該当キーごと削除します。
  * `mv_pane_weights`: `{ outline, mainLeft, compareRight }` の数値オブジェクト（左ペイン・右ドック以外の比例配分比率）。

### `IndexedDB`（`multi_viewer_db` / `handles` ストア）の詳細
* **`lastDir` / `guideDir`**: `FileSystemDirectoryHandle` をそのまま保存します（`lastDir` は直近に開いたフォルダ、`guideDir` は「ご利用ガイド」検証済みのフォルダ）。
* **`lastFiles`（単体・D&D セッション復元用）**: `{ rootFolderName, allowUnsupportedFallback, items: [{ rel, file, handle }] }` 形式で保存します。合計サイズが `50 MiB`（`50 * 1024 * 1024` バイト）を超える場合、`handle` が 1 つも無ければ保存自体をスキップし、`handle` がある場合は容量圧迫を防ぐため `file: null` としてハンドルのみ保存します。
* **`dir:<name>` / `file:<name>`**: `mv_recent_items` および `mv_favorite_items` の `item.key` に対応する `FileSystemHandle` または `File` オブジェクトを保持します。

---

## 3. 非同期競合制御

* `openFile(path)` 呼び出しごとに `state.openSeq` をインクリメントし、`await` 完了時にシーケンス番号を照合することで、連続切り替え時の古い描画結果による上書きを防いでいます。

---

## 4. 自動更新ポーリング (`checkAutoReload`)

* **背景・目的**: AI アシスタントや別エディタがファイルを更新・保存した直後に、手動リロードなしでブラウザ表示へ即座に反映し、「AI に修正させる → すぐ確認する」反復サイクルを止めないための機能です。
* `File System Access API` 経由の `state.dirHandle` および単体 `state.fileHandles` に対し、`document.hidden === false` の間 2.5 秒間隔および `visibilitychange` 復帰時（別アプリからタブに戻った瞬間）に `lastModified` / `size` 差分を検査します。
* 追加・削除時は折りたたみ・スクロール位置を保ってツリーを再構築し、開いているファイルや参照画像の更新時は `openFile(path, { preserveViewState: true })` で表示位置を維持したまま再描画します。

```mermaid
sequenceDiagram
    participant T as タイマー (2.5秒) / visibilitychange
    participant AR as checkAutoReload
    participant FS as FileSystemFileHandle
    participant OF as openFile (state.openSeq)

    T->>AR: ポーリング起動 (document.hidden === false)
    AR->>FS: getFile() で lastModified / size を確認
    alt 更新を検知
        AR->>OF: openFile(path, { preserveViewState: true })
        OF->>OF: seq = ++state.openSeq
        Note over OF: 非同期読込・パース中に別ファイルへ切替された場合
        OF->>OF: seq !== state.openSeq なら古い描画結果を破棄
        OF-->>AR: 表示位置を維持したまま再描画完了
    end
```
