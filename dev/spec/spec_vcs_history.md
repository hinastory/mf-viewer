# 履歴表示・差分ビューア仕様 (`spec_vcs_history.md`)

本仕様書は、Git / `jj` の履歴表示・過去時点の閲覧・差分比較 UI（`dev/src/js/08-vcs-history.js`）、および完全オフライン読み取りを実現する独自 Git リーダー（`dev/libs/git-reader.js`）の設計思想・仕組み・仕様の充足範囲を定義します。

---

## 1. 背景・目的（なぜ履歴表示が必要か）

* AI アシスタントと協働してドキュメントやコードを編集すると、小さな単位のコミットや変更が高速に積み重なります。その際、エディタやターミナルへ戻らずブラウザ上で **「いつ・どこがどう変わったか」「なぜ変えたか（`## 会話ログ要約`）」** を確認し、さらに **過去の特定コミット時点の資料をそのままレンダリング（Markdown / Marp / CSV 等）して見比べられること** が重要になります。
* 同時に、MF Viewer の **「完全オフライン・単一 HTML・読み取り専用」** という原則を崩さず、外部 CLI（`git` / `jj` コマンド）やサーバーに依存せずにローカルフォルダの `.git` を直接読み取る設計を採用しています。

---

## 2. なぜ `git-reader.js` を独自実装にしたのか

| 設計観点 | 採用した理由・判断 |
| :--- | :--- |
| **単一 HTML のサイズ制約とゼロ依存** | `viewer.html` はビルド時に全ライブラリをインライン埋め込みする単一ファイル構成です。汎用ライブラリ（`isomorphic-git` 等）は書き込み・ステージング・ネットワーク同期まで含むためサイズが大きく、CSP（`connect-src 'none'`）環境では不要な機能が大半を占めます。必要な読み取り機能だけを **ゼロ依存（約 600 行）** で実装し、軽量性を維持しています。 |
| **閲覧専用原則への特化** | MF Viewer はファイル編集やリポジトリ操作を行わないため、`.git` の読み取りと行差分計算だけに責務を限定できました。 |
| **ブラウザ標準 API の活用** | zlib 解凍にブラウザ組み込みの `DecompressionStream('deflate')` を用いることで、圧縮解凍ライブラリの同梱を不要にしています。 |
| **差し替え可能な境界設計** | 本体（`08-vcs-history.js`）からは `window.MfGitReader`（`openRepo`, `computeLineDiff`, `parseCommitMessage`）の 3 関数のみを経由して利用する疎結合設計としており、将来必要に応じて `isomorphic-git` 等へ差し替え可能です。 |

---

## 3. `.git` 読み取りの仕組みと内部構造 (`dev/libs/git-reader.js`)

### FS 抽象化と zlib 解凍 (`createFsaGitFs`, `inflateZlib`)
* **FS 抽象化 (`createFsaGitFs`)**: `FileSystemDirectoryHandle`（およびリモートサーバーモードの仮想 `DirHandle`）をラップし、解決済みディレクトリハンドルを `dirCache` にキャッシュして `.git/` 配下の繰り返しアクセスを高速化します。
* **Packfile 対応の zlib 解凍 (`inflateZlib`)**: Packfile 内では各オブジェクトの正確な圧縮バイト長がヘッダに記録されておらず（展開後サイズのみ記録）、後続オブジェクトのバイト列が続きます。一括投入するとブラウザの `DecompressionStream('deflate')` が末尾の余剰バイト（trailing garbage）でエラー終了するため、**16 KB チャンク単位でストリームへ書き込み、deflate 終端後の trailing bytes エラーを無視する**ことで汎用ライブラリなしの解凍を実現しています。

### オブジェクト解決と Packfile v2 (`readObject`, `applyGitDelta`)

```mermaid
flowchart TB
    Req["readObject(oid) 要求"] --> Cache{"objCache に存在?"}
    Cache -->|Yes| Hit["キャッシュから返却"]
    Cache -->|No| Loose{".git/objects/xx/yyyy...<br/>(Loose object) 存在?"}
    Loose -->|Yes| InfL["inflateZlib で解凍・ヘッダ解析"]
    Loose -->|No| Idx["Packfile v2 (.idx)<br/>256 fanout + 20byte SHA 二分探索"]
    Idx --> Type{"Pack エントリ種別"}
    Type -->|"非デルタ (1..4)"| InfP["inflateZlib で直接解凍"]
    Type -->|"OFS_DELTA (6)"| Ofs["相対オフセット先の基底を再帰読込<br/>→ applyGitDelta で復元"]
    Type -->|"REF_DELTA (7)"| Ref["20byte 基底 OID を再帰読込<br/>→ applyGitDelta で復元"]
    InfL --> Save["objCache に保存して返却"]
    InfP --> Save
    Ofs --> Save
    Ref --> Save
```

### 履歴走査・差分計算の軽量化 (`getLogPage`, `computeLineDiff`)
* **履歴走査**: `getLog` / `getLogPage` はタイムスタンプ優先キューを用いて探索し、リポジトリ全体表示では `maxScan = 120`・30 件ずつのページネーション（無限スクロール）を行います。ファイル単位履歴は各コミットの **第 1 親（`parents[0]`）** との Tree エントリ比較のみで変更有無とステータス（`A` / `M` / `D`）を判定します。
* **行単位差分 (`computeLineDiff`)**: 共通の接頭辞・接尾辞を行単位で除外した後、中間部分の積 `ma * mb <= 250000` であれば標準 DP による LCS（最長共通部分列）差分を計算し、それを超える巨大差分では簡易 `del` + `add` へフォールバックしてブラウザのフリーズを防ぎます。

---

## 4. Git / `jj` 仕様の充足範囲と切り捨てた範囲

オフライン単一 HTML での実用性とコード規模のバランスを取るため、仕様の取捨選択を明確にしています。

| 区分 | 充足（対応している仕様） | 切り捨て（意図的に非対応・割り切り） |
| :--- | :--- | :--- |
| **オブジェクト・ハッシュ** | SHA-1（40 桁 hex）、`commit` / `tree` / `blob` / `tag`（注釈付きタグの `peel` 含む） | SHA-256 リポジトリ（64 桁 OID）、書き込み・状態変更系全般 |
| **オブジェクト格納** | Loose object、Packfile v2（`.idx` v2 / 64-bit オフセット / `OFS_DELTA` / `REF_DELTA`） | Packfile v1、`multi-pack-index`（`.midx`）、bitmap、`commit-graph`、`.git/objects/info/alternates`、shallow clone、submodule、Git LFS |
| **参照（Refs）** | `HEAD`（シンボリック / detached）、`.git/refs/heads/*`、`.git/refs/tags/*`、`.git/packed-refs`（`^` peeled 行含む）、`jj` colocate 時の detached HEAD ブランチ名逆引き | `refs/remotes/*`、`refs/stash`、`.git/logs/*`（reflog）、非 colocate の純粋 `.jj` リポジトリ |
| **作業ツリー・差分** | `HEAD` と実ファイルの直接比較（CRLF/LF 改行差のみの除外対応）、第 1 親比較による `A` / `M` / `D` 判定、LCS 行差分 | **`.git/index`（ステージング領域の解析・Stage/Unstage 区別）**、リネーム／コピー検知（`-M` / `-C`：削除＋追加として扱う） |
| **メモリ・スケール制約** | オブジェクト／コミット／ツリーのメモリキャッシュとページネーション走査 | `.pack` ファイルを `Uint8Array` で丸ごとメモリ読込する設計のため、数 GB 級の超巨大 packfile を持つリポジトリは対象外 |

---

## 5. 履歴パネル・差分表示 UI 仕様 (`dev/src/js/08-vcs-history.js`)

### 検出・履歴パネル表示・非 colocate 案内
* フォルダ選択時に `.git` / `.jj` を検出し、「表示モード ▾」に `🕒 履歴表示`（`#vcsHistoryBtn`）を表示します。
* **履歴パネル（`#vcsDock`）UI 呼称**: ヘッダー（`🕒 履歴`、ブランチ・タグ切替ピッカー `#vcsRefPickerBtn` ＆ポップオーバー `#vcsRefPopover`・絞り込み `#vcsRefSearchInput`、閉じるボタン `✕` `#vcsDockCloseBtn`）、スコープ切替タブ（`📄 このファイル` `#vcsScopeFileBtn` / `📁 全体` `#vcsScopeRepoBtn`）。`initPaneResizer` で幅リサイズ可、`mv_vcs_width` / `mv_vcs_open` 保存、`--vcs-right-offset` で右下フローティングボタンとの重なりを回避します。
* `.jj` のみ存在し `.git` がない（非 colocate）場合は、対象外である旨の案内メッセージを表示します（`jj git init --colocate` 環境を対象）。

### スコープ切替・未コミット変更・コミット一覧
* **「📄 このファイル」/「📁 全体」切替**:
  * ファイル単位では、作業ツリーと `HEAD` を `vcsContentEqual()`（テキストは CRLF/LF 差を正規化して無視）で比較し、差分があれば「✏️ 未コミットの変更があります」カードから `⚖️ HEADとの差分を見る` を提供します。
  * リポジトリ全体では `IntersectionObserver` + スクロール検知で 30 件ずつ無限スクロール読み込みし、コミット内の変更ファイル一覧（`👁️` / `⚖️`）を展開できます。
* **コミットカード表示**: `parseCommitMessage()` により、`## 会話ログ要約` 形式の箇条書き（`- 依頼・背景:` 等）を構造化バッジとして整形表示し、該当コミットを指すブランチ／タグピルも併記します。

### 過去時点の閲覧・差分比較・ブランチ切替・復元
* **過去時点の閲覧 (`openPastVersion`)**: コミット時点の Blob を仮想 `File` オブジェクトとして `openFile(path, { virtualFile })` へ渡すことで、Markdown / Marp / CSV / 画像等の全ビューア機能をそのまま使って過去バージョンを閲覧できます（上部の通知バナー帯 `#vcsPastBanner` に履歴情報と `最新に戻る` ボタン `#vcsBackLatestBtn` を表示）。
* **差分比較 (`renderVcsDiffContent`, `openVcsDiffMenu`)**:
  * テキストは Split / Unified 切替とコンテキスト前後 3 行以外の折りたたみ展開に対応。画像は Before / After の並置表示に対応します。
  * 各コミットの `⚖️ 差分表示 ▾` メニューから「最新との差分」「1〜3 つ前との差分」「任意の N つ前／後との差分」を選択できます。比較元（`.active-diff-old`）・比較先（`.active-diff-new`）のカードを色分け表示します。
* **ブランチ・タグ参照切替**: ドックヘッダーのバッジから `HEAD` を変更せずに他のブランチ／タグの履歴へ切り替えて参照できます（8 件超で検索フィルタ表示）。
* **URL ハッシュ復元と自動更新**: `#file=...&vcs=diff&old=...&new=...&diffMode=...` でリロード・`popstate` 復元に対応し、`checkVcsAutoReload()` で `.git/HEAD` や参照先 ref の更新を検知すると `invalidateCache()` のうえ履歴パネルを自動再描画します。
