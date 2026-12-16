# サーバブリッジ仕様 (`spec_server_bridge.md`)

---

## 1. 背景・目的と配信時注入アーキテクチャ

### 背景・目的（なぜサーバブリッジが必要か）
* **背景**: AI コーディングエージェントを活用した開発やドキュメント作成は、手元のローカル PC 上だけでなく、VS Code Remote・DevContainer・Docker コンテナ・WSL2・多段 SSH 先のリモート環境で行われることが増えています。しかし、ブラウザの `File System Access API` や `file://` 参照は「ブラウザが動作している手元 OS のファイルシステム」しか扱えないため、リモートコンテナ内で生成された Markdown / Marp / CSV などの資料を手元のブラウザから直接開くことができません（毎回ファイルをダウンロードする運用では手間がかかり、更新追従も困難です）。また、Firefox や Safari など `File System Access API` に非対応の環境でも、フォルダ単位のツリー閲覧や自動更新が使えない制約があります。
* **目的**: リモートコンテナや非対応ブラウザ環境にあるワークスペースを、手元のブラウザからそのまま**安全かつ読み取り専用で**閲覧・検索・履歴確認・プレゼン発表できるようにすることです。`--name` による環境識別表示（ヘッダー・タブタイトル反映）も、複数コンテナや複数案件を並行して開く現場で取り違えを防ぐために備えています。

### なぜ `viewer.html` 本体から分離するのか（配信時注入アーキテクチャ）
* **分離の理由**: `viewer.html` の信頼モデルの核は「外部通信ゼロ・完全オフラインの単一 HTML（`connect-src 'none'`）」であることです。もし `viewer.html` 本体にサーバー通信用コードを組み込むと、通常のローカル単体利用時にも通信ロジックが混入し、CSP を緩めざるを得なくなるため「社外秘データを安心して開ける」という前提が崩れます。そこで **`viewer.html` 本体は単体完結のまま一切の通信機能を持たせず、`server/mf-server.py` 経由で配信するときだけブリッジスクリプトを動的注入する**分離アーキテクチャを採用しています。
* **`viewer.html` 側**: `mf:mount-dir-handle` / `mf:mount-files` / `mf:set-base-title` / `mf:open-virtual-file` の汎用カスタムイベント受け口のみを配置し、単体利用（`file://`）時は完全オフラインで動作します。
* **`server/mf-server.py`**（Python 3.7+ 標準ライブラリ `ThreadingHTTPServer` のみ、`--name` 必須）: `viewer.html` 配信時のみ `</body>` 直前に `<script src="/mf-server-bridge.js?token=..."></script>` を注入し、同時に CSP を `connect-src 'self'` へ書き換えます。`/api/health` で `hasGuide` を返し、ワークスペース内にない場合も親ディレクトリ配下の `samples/01_guide.md` が辿れる場合は `/api/guide` から配信します。
* **`dev/libs/server-bridge.js`**: `--name` をヘッダーおよびタブタイトルへ反映し（「どのコンテナを開いているか」を即座に判別可能にするため）、「📁 フォルダを開く」「📄 ファイルを開く」を `/api/browse` ピッカーへ差し替え、`/api/tree`・`/api/file`（`?head=` 遅延読み込み対応）・`/api/vcs/*` をラップした仮想 `DirHandle` を生成します。

```mermaid
sequenceDiagram
    participant B as ブラウザ (viewer.html)
    participant S as server/mf-server.py (127.0.0.1)
    participant J as server-bridge.js

    B->>S: GET /?token=...
    S->>S: トークン / Host検証 & CSP書換 (connect-src 'self')
    S-->>B: viewer.html + <script src="/mf-server-bridge.js?token=..."> 注入
    B->>S: GET /mf-server-bridge.js?token=...
    S-->>B: ブリッジスクリプト返却
    J->>B: mf:set-base-title (--name をヘッダー・タブへ反映)
    J->>S: GET /api/tree (X-MF-Token)
    S-->>J: フォルダ構造 JSON
    J->>B: mf:mount-dir-handle (仮想 DirHandle をマウント)
    Note over B,S: 単体 (file://) 時は server-bridge.js が存在せず外部通信ゼロで動作
```

---

## 2. セキュリティ設計

* `127.0.0.1` 限定バインド、起動ごとのランダムトークン検証（`X-MF-Token` / `?token=`）、`Host` / `Origin` ヘッダ検証、`os.path.realpath` によるパストラバーサルおよび公開ルート外シンボリックリンク遮断、完全読み取り専用（`GET` のみ）、および `.git/` 公開対象のホワイトリスト制限（`HEAD`, `refs/`, `packed-refs`, `objects/` のみ）を実施しています。

---

## 3. 今後の拡張候補

* Windows 標準の PowerShell（`System.Net.HttpListener`）を用いた同等サーバー（`mf-serve.ps1`）の追加。
* サーバー側で `jj` / `git` CLI を直接実行することによる非 colocate `.jj` リポジトリの履歴表示対応。
