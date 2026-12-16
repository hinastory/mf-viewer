# リモートコンテナ／ローカル HTTP ブリッジ連携仕様 (`spec_server_bridge.md`)

---

## 1. 背景・目的と配信時注入アーキテクチャ

* **背景・なぜ分離するのか**: 多段 SSH や VS Code Remote などのリモートコンテナ環境ではローカルブラウザからコンテナ内のフォルダを直接開けず、`File System Access API` も利用できません。一方で、`viewer.html` 本体にサーバー通信用コードを組み込むと「完全オフライン・外部通信ゼロ」の信頼モデルが崩れます。そのため、`viewer.html` 本体はあくまで単体完結のまま保ち、`server/mf-server.py` 経由で配信するときだけブリッジスクリプトを注入する分離アーキテクチャを採用しています。
* **`viewer.html` 側**: `mf:mount-dir-handle` / `mf:mount-files` / `mf:set-base-title` / `mf:open-virtual-file` の汎用カスタムイベント受け口のみを配置し、単体利用（`file://`）時は完全オフラインで動作します。
* **`server/mf-server.py`**（Python 3.7+ 標準ライブラリ `ThreadingHTTPServer` のみ、`--name` 必須）: `viewer.html` 配信時のみ `</body>` 直前に `<script src="/mf-server-bridge.js?token=..."></script>` を注入します。`/api/health` で `hasGuide` を返し、ワークスペース内にない場合も親ディレクトリ配下の `samples/01_guide.md` が辿れる場合は `/api/guide` から配信します。
* **`dev/libs/server-bridge.js`**: `--name` をヘッダーおよびタブタイトルへ反映し（「どのコンテナを開いているか」を即座に判別可能にするため）、「📁 フォルダを開く」「📄 ファイルを開く」を `/api/browse` ピッカーへ差し替え、`/api/tree`・`/api/file`（`?head=` 遅延読み込み対応）・`/api/vcs/*` をラップした仮想 `DirHandle` を生成します。

---

## 2. セキュリティ設計

* `127.0.0.1` 限定バインド、起動ごとのランダムトークン検証（`X-MF-Token` / `?token=`）、`Host` / `Origin` ヘッダ検証、`os.path.realpath` によるパストラバーサルおよび公開ルート外シンボリックリンク遮断、完全読み取り専用（`GET` のみ）、および `.git/` 公開対象のホワイトリスト制限（`HEAD`, `refs/`, `packed-refs`, `objects/` のみ）を実施しています。

---

## 3. 今後の拡張候補

* Windows 標準の PowerShell（`System.Net.HttpListener`）を用いた同等サーバー（`mf-serve.ps1`）の追加。
* サーバー側で `jj` / `git` CLI を直接実行することによる非 colocate `.jj` リポジトリの履歴表示対応。
