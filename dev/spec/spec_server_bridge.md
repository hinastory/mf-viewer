# リモートコンテナ／ローカル HTTP ブリッジ連携仕様 (`spec_server_bridge.md`)

多段 SSH＋リモートコンテナ環境など `File System Access API` が使えない環境向けに、`viewer.html` 本体にサーバー通信コードを含めない配信時注入アーキテクチャを採用しています。

---

## 1. 配信時注入アーキテクチャ

* **`viewer.html` 側**: `mf:mount-dir-handle` / `mf:mount-files` / `mf:set-base-title` / `mf:open-virtual-file` の汎用カスタムイベント受け口のみを配置し、単体利用（`file://`）時は完全オフラインで動作します。
* **`server/mf-server.py`**（Python 3.7+ 標準ライブラリ `ThreadingHTTPServer` のみ、`--name` 必須）: `viewer.html` 配信時のみ `</body>` 直前に `<script src="/mf-server-bridge.js?token=..."></script>` を注入します。`/api/health` で `hasGuide` を返し、ワークスペース内にない場合も親ディレクトリ配下の `samples/01_guide.md` が辿れる場合は `/api/guide` から配信します。
* **`dev/libs/server-bridge.js`**: `--name` をヘッダーおよびタブタイトルへ反映し、「📁 フォルダを開く」「📄 ファイルを開く」を `/api/browse` ピッカーへ差し替え、`/api/tree`・`/api/file`（`?head=` 遅延読み込み対応）・`/api/vcs/*` をラップした仮想 `DirHandle` を生成します。

---

## 2. セキュリティ設計

* `127.0.0.1` 限定バインド、起動ごとのランダムトークン検証（`X-MF-Token` / `?token=`）、`Host` / `Origin` ヘッダ検証、`os.path.realpath` によるパストラバーサル防止、完全読み取り専用（`GET` のみ）、および `.git/` 公開対象のホワイトリスト制限（`HEAD`, `refs/`, `packed-refs`, `objects/` のみ）を実施しています。

---

## 3. 今後の拡張候補

* Windows 標準の PowerShell（`System.Net.HttpListener`）を用いた同等サーバー（`mf-serve.ps1`）の追加。
* サーバー側で `jj` / `git` CLI を直接実行することによる非 colocate `.jj` リポジトリの履歴表示対応。
