# ファイル読み込み・永続化・同期仕様 (`spec_storage_and_io.md`)

本仕様書は、ファイルの入力経路、ブラウザストレージ（`localStorage` / `IndexedDB`）の設計、非同期競合制御、および自動更新ポーリングを定義します。

---

## 1. 入力経路と File System Access API の採用理由

### 入力経路と用途に応じた画面モード切替
1. **File System Access API**: `window.showDirectoryPicker` / `window.showOpenFilePicker` を優先使用し、ハンドルを永続化します。
2. **フォールバック入力**: `<input type="file" webkitdirectory>` および `<input type="file">` に対応（Safari / Firefox 等でも基本閲覧を妨げないため）。
3. **ドラッグ＆ドロップ・単体表示の最適化**:
   * フォルダドロップ（`webkitGetAsEntry` による再帰走査）時は左ペインを表示。
   * **単体ファイルドロップおよび「📄 ファイルを開く」モーダル経由時**: 1 ファイルだけサッと確認したい場面ではツリーより閲覧領域の広さが優先されるため、左ペインをアニメーションなしで即座に折りたたみ、単体表示モードとして開きます。

### なぜ従来の方法ではなく File System Access API を使うのか
* **従来の方法（`<input type="file">` / `webkitdirectory` / D&D）の限界**:
  * **静的スナップショット問題**: 従来の `<input type="file">` や D&D で得られる `File` オブジェクトは選択時点の静的な参照であり、AI アシスタントや別エディタがディスク上のファイルを更新しても再読込できません（自動更新が不可能）。
  * **リロード復元の困難さ**: 従来の `File` 参照はページリロードで失効するため、フォルダを毎回選び直す必要があります（フォルダ丸ごとを `IndexedDB` へ複製する方式は容量・鮮度の両面で現実的ではありません）。
  * **`.git` 配下のアクセス制約**: `webkitdirectory` ではブラウザによって `.git` 等の隠しディレクトリ取得が制限・スキップされる場合がありますが、ハンドル経由であれば明示的に `.git` を辿り完全オフラインの履歴表示を実現できます。
* **使用している API の範囲（読み取り専用 `{ mode: 'read' }` に限定）**:
  * **選択ピッカー**: `window.showDirectoryPicker({ mode: 'read' })` / `window.showOpenFilePicker({ multiple: true })`（閲覧専用原則に基づき `readwrite` 権限や `createWritable()` 等の書き込み API は一切使用しません）。
  * **権限確認・再要求**: `handle.queryPermission({ mode: 'read' })` および `handle.requestPermission({ mode: 'read' })`（リロード復元・お気に入り／最近開いた項目・自動更新中の失効時に `#permRegrantBtn` から再許可要求）。
  * **走査・個別取得**: `dirHandle.values()` による再帰走査（`.git` / `.jj` / `node_modules` は通常ツリーから除外）、`getDirectoryHandle()` / `getFileHandle()`（ガイド検証・`.git` 読込）、および `fileHandle.getFile()`（最新 `File`・部分 `slice()` 読込）。
  * **永続化**: ハンドル自体を `IndexedDB`（`multi_viewer_db` / `handles`）へ保存し、ファイル本文を複製せずにリロード復元を実現します。
* **メリット・デメリットとブラウザ互換性**:
  * **メリット**: 2.5 秒ポーリングによる自動更新、リロード後のフォルダ復元、大容量ファイルのオンデマンド `slice()` 読込がローカル単一 HTML だけで成立します。
  * **デメリット・互換性**: Chromium 系（Microsoft Edge / Google Chrome 等）では全機能が動作する一方、**Firefox / Safari では `showDirectoryPicker` / `showOpenFilePicker` が未サポート**であり、初期画面に `#emptyBrowserNote` を表示して案内します。また、Chromium 系でもブラウザ再起動後などは権限が `'prompt'` に戻るためワンクリックの再許可が必要です。
  * **フォールバック**: 非対応ブラウザでは `<input type="file" webkitdirectory>` / `<input type="file">` および D&D で基本閲覧を維持し、リモート環境や非対応ブラウザで自動更新・履歴表示まで使いたい場合は `server/mf-server.py`（[spec_server_bridge.md](./spec_server_bridge.md)）の仮想 `DirHandle` で補完します。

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
| **`localStorage`** | `mv_fs_subdir` | 全文検索の「選択フォルダ配下」ON/OFF（フォルダ選択時のみ表示） |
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

### 保持期間・有効期限・削除方法
* **保持期間・有効期限**:
  * `localStorage` と `IndexedDB` の保存データにはアプリ側の明示的な TTL（有効期限）はなく、削除操作を行うまでブラウザ内に永続保持されます。
  * ただし、ブラウザのセキュリティ仕様上、`IndexedDB` に保存した `FileSystemHandle` の読み取り権限はタブを閉じて再訪問した際などに失効することがあります（ハンドル自体は残り、再アクセス時に再許可を求めます）。
  * 画像・PDF プレビュー用の `ObjectURL`（`state.blobUrls`）はオンメモリのみに保持され、ファイル一覧の再構築やページ終了時に破棄されます。
* **自動整理・上書きルール**:
  * `mv_recent_items` は最大 10 件を超えると古い項目から押し出され、参照切れ時は `pruneMissingRecentItems()` またはクリック時に自動削除されます。
  * `mv_pinned_files_by_folder` はショートカット先の不在検知時に自動削除されます。
* **削除方法**:
  * **一括削除（推奨）**: 右上 `⋯` メニュー →「🗑️ 設定の初期化」（`resetAllViewerSettings()`）を実行すると、`localStorage` の `mv_*` 全キー削除、`IndexedDB`（`multi_viewer_db`）の削除（500ms タイムアウト保護付き）、URL `#hash` の除去およびリロードが行われます。
  * **個別削除**: 「最近開いた項目」の `✕` ボタン（`removeRecentItem()`）、お気に入り解除、ピン留め解除で対象データのみを削除できます。
  * **ブラウザ側の削除**: ブラウザの「サイトデータの削除」でも `localStorage` / `IndexedDB` を完全に消去できます。

### 秘密情報・機微情報の混入リスクと設計上の見解
* **認証情報・秘密鍵は保存しない**: API キー・パスワード・認証トークン（`server/mf-server.py` のセッション限定トークンを含む）を `localStorage` / `IndexedDB` へ永続保存する仕様はありません。また、単体利用時は CSP（`connect-src 'none'`）により外部通信も遮断されています。
* **機微情報・社内機密が残り得る箇所**:
  1. **`IndexedDB`（`lastFiles` / `file:<name>`）**: 単体ファイル選択や D&D で開いた場合、合計 `50 MiB` 以下であれば **`File` オブジェクトの実体（機密文書や個人情報を含むファイル本文そのもの）** がブラウザの `IndexedDB` にそのまま保存されます（`dirHandle` 経由の場合はハンドルのみで本文は保存されません）。
  2. **`localStorage`（パス・ファイル名・フォルダ名）**: 本文は入りませんが、`mv_last_file`・`mv_last_dir_name`・`mv_recent_items`・`mv_favorite_items`・`mv_pinned_files_by_folder`・`mv_srv_*` には**ファイル名やフォルダパス**が平文で残ります（案件名や顧客名・個人名がパスに含まれる場合は機微情報になり得ます）。
  3. **URL ハッシュ・ブラウザ履歴**: `#file=...&compare=...&anchor=...` として相対パスや見出しアンカーがブラウザ履歴に残ります。
* **運用上の見解**: ローカル端末上のブラウザに閉じる限り外部送信はされませんが、**共有 PC や他人がアクセスできる端末**で社外秘・個人情報を含むファイルを開いた場合は、作業終了時に「🗑️ 設定の初期化」を実行するか、ブラウザのプライベート／シークレットウィンドウで開く運用を前提としています。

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
