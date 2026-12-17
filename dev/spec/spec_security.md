# セキュリティ設計・多層防御仕様 (`spec_security.md`)

本仕様書は、MF Viewer が第三者・Web・AI 生成のファイル（Untrusted Input）をローカル環境で安全に閲覧するために実装している **脅威モデル、設計境界、および 4 層の多層防御（Defense in Depth）** の詳細を定義します。

---

## 1. 脅威モデルと設計思想（利便性と安全性の境界）

ローカルの単体 HTML ビューアで信頼できない入力を扱う場合、主要な脅威は次の 4 つに集約されます。

1. **Local XSS（任意スクリプト実行）**: Markdown 内の生 HTML、SVG 内の `<script>` / `onload`、`javascript:` URL 等を介した JavaScript 実行。
2. **データ流出・不正通信（Exfiltration）**: スクリプトによる `fetch` / `XMLHttpRequest` / `WebSocket` / `<form>` 送信、または外部フォント・外部 CSS 経由のリクエスト。
3. **UI 偽装・クリックジャッキング（CSS Injection / UI Redressing）**: `style:` フロントマターやカスタムテーマ CSS による `:root` 変数汚染、`body` 改変、`position: fixed` によるビューア UI 全体へのオーバーレイ。
4. **パーサ差異・混在コンテンツ悪用**: 異なる表現形式（HTML / XML / SVG / PDF / CSS / CSV）を閲覧した際の意図しないスクリプト実行や DOM 汚染。

* **多層防御の全体像**: 信頼できない入力（Untrusted Input）に対して、ネットワーク・DOM・CSS・フォーマット別レンダラの 4 層で危険な能力を遮断します。

```mermaid
flowchart TB
    Input["信頼できない入力 (Untrusted Input)"]

    subgraph L1["第1層: CSP 強制境界 (ブラウザ実行環境 / default-src 'none'・connect-src 'none' で外部通信や外部スクリプトを遮断)"]
        direction TB
        Router{"形式別ルート"}

        subgraph MDPath["Markdown / Marp / Mermaid"]
            direction TB
            L2["第2層: DOM サニタイズ<br/>(DOMParser走査・危険タグ/on*/javascript:除去・Mermaid strict)"]
            L3["第3層: CSS 隔離<br/>(sanitizeCssText + @scope (.md-body / .marp-slide))"]
            L2 --> L3
        end

        subgraph L4["第4層: 非実行レンダリング (形式別隔離)"]
            direction TB
            L4Text["HTML / XML<br/>(不活性パース → escapeHtml ツリー)"]
            L4Data["JSON / CSV / 設定 / CSS / コード / Diff / ログ<br/>(escapeHtml / textContent・機密マスク・style非注入)"]
            L4Img["画像 / SVG<br/>(img src='blob:' で非実行化)"]
            L4Pdf["PDF<br/>(iframe src='blob:' で隔離委譲)"]
        end

        View["安全な画面表示"]

        Router -->|"MD / Marp / Mermaid"| L2
        Router -->|"HTML / XML"| L4Text
        Router -->|"JSON / CSV / 設定 / CSS / コード"| L4Data
        Router -->|"PNG / JPG / SVG 等"| L4Img
        Router -->|"PDF"| L4Pdf

        L3 --> View
        L4Text --> View
        L4Data --> View
        L4Img --> View
        L4Pdf --> View
    end

    Input --> Router
```

### 設計原則
MF Viewer のセキュリティ方針は、**「閲覧体験の本質的な利便性を殺さず、危険な能力だけを構造的に奪う」** ことにあります。
* ドキュメント内の外部 URL 画像（`https://`）まで遮断すると実務上の閲覧性が大きく損なわれるため、スクリプト実行能力を持たない `<img>` 経路のみ表示を許可し、スクリプトや外部 CSS・外部フォント・能動的通信はブラウザ機能で強制遮断する現実的な境界を引いています。

---

## 2. 第 1 層：Content Security Policy（CSP）による強制境界

`dev/src/template.html` の `<head>` には `default-src 'none'` を起点とした最小権限の `<meta http-equiv="Content-Security-Policy">` を埋め込んでいます。万一未知のサニタイズ回避手法（mXSS 等）で外部通信や外部リソース読込が試みられても、ブラウザのネットワーク層・実行層で強制的に拒否されます。

```html
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob: https: http:; font-src data:; frame-src blob: data:; object-src blob: data:; connect-src 'none'; base-uri 'none'; form-action 'none';">
```

| ディレクティブ | 設定値（単体 `viewer.html`） | 防御する攻撃ベクトルと意図 |
| :--- | :--- | :--- |
| `default-src` | `'none'` | 未指定リソースの暗黙許可をすべて排除するフェイルセーフ基底 |
| `connect-src` | `'none'` | `fetch` / `XHR` / `WebSocket` / `EventSource` / `sendBeacon` による外部送信を完全禁止 |
| `script-src` | `'unsafe-inline'` | HTML 内蔵バンドルのみ実行可とし、外部 `.js` 読込を禁止（サーバー配信時は `'self'` を追加） |
| `style-src` | `'unsafe-inline'` | 外部 CSS 読込を禁止し、CSS 経由の外部リソース取得や遅延攻撃を遮断 |
| `font-src` | `data:` | 外部 Web フォント（WOFF/TTF）へのリクエストを遮断 |
| `img-src` | `data: blob: https: http:` | ローカル画像・生成画像・ドキュメント内外部画像の表示を維持しつつ、`<img>` 非実行性を前提に許可 |
| `frame-src` / `object-src` | `blob: data:` | ローカル PDF 表示用の `blob:` `<iframe>` のみ許可し、外部サイトの埋め込みを禁止 |
| `base-uri` / `form-action` | `'none'` | `<base>` 乗っ取りによる相対パス改ざんと `<form>` による外部送信を禁止 |

* **サーバー配信時の動的書き換え**: `server/mf-server.py` を経由して配信する場合に限り、配信時のみ `connect-src 'self'` と `script-src 'self' 'unsafe-inline'` へ書き換えてローカルブリッジ通信を許可します。単体 `viewer.html` にはサーバー用コードを一切含みません。

---

## 3. 第 2 層：Markdown / Marp / SVG / Mermaid の DOM サニタイズ

CSP だけでは同一オリジン上で動く HTML 内蔵スクリプトへの「DOM 注入型 XSS」までは防げないため、Markdown / Marp の変換パイプライン（`05-markdown-and-preview.js` の `renderMdToHtml()`）では、正規表現ではなくブラウザ標準の **`DOMParser('text/html')` による不活性パース＋全ノード走査サニタイズ**（`sanitizeRenderedHtml()`）を実施しています。

* **危険要素の完全除去**:
  * HTML 系: `script`, `iframe`, `object`, `embed`, `applet`, `frame`, `frameset`, `base`, `meta`, `link`, `style`, `form`, `input`（GFM タスクリストの `type="checkbox"` かつ `disabled` のみ例外許可し、`checked` 以外の属性を除去）, `button`, `textarea`, `select`, `option`, `noscript`, `template`
  * SVG / SMIL 系: `foreignobject`, `animate`, `animatemotion`, `animatetransform`, `set`（SVG 経由の HTML 埋め込みや SMIL スクリプト的挙動を防止）
* **イベント・トラッキング属性の除去**:
  * すべての `on*` イベントハンドラ、`srcdoc`、`formaction`、リンククリック時のバックグラウンド送信属性（`ping` / `attributionsrc`）を無条件で削除。
* **URL スキームの厳格検証 (`isSafeSanitizedUrl`)**:
  * `href`, `src`, `xlink:href`, `action`, `poster`, `data`, `cite`, `background` に対し、制御文字・空白（`\u0000-\u0020`）を除去したうえで `javascript:`・`vbscript:` を全面遮断。
  * `data:` スキームは **`img[src]` におけるラスター画像 MIME（`png` / `jpeg` / `gif` / `webp` / `avif` / `bmp` / `ico`）のみ** を許可（`data:image/svg+xml` や `data:text/html` は拒否）。`srcset` / `imagesrcset` も同様に検査。
* **インライン `style` 属性の無害化**:
  * コメント除去後の小文字文字列に対し `expression(` / `javascript:` / `vbscript:` / `-moz-binding` / 危険 `url(...)` を検出した場合は属性ごと削除し、`position: fixed` は `position: absolute` へ置換。
* **Mermaid の Strict モード**:
  * Mermaid v11 は `securityLevel: 'strict'` で初期化し、ダイアグラム内のクリックイベントや生 HTML 注入をエンジン側でも遮断。

---

## 4. 第 3 層：CSS Injection / UI Redressing 対策（`@scope` 隔離）

悪意ある CSS がドキュメントルートに適用されると、ビューア側の CSS 変数（`--bg` 等）の上書きや `position: fixed` による UI 偽装（ボタンのすり替え等）が可能になります。`05-markdown-and-preview.js` では以下の 2 段階でスタイルを隔離しています。

1. **`sanitizeCssText()` による危険構文の無害化**:
   * `@import` ルールの除去
   * `expression(...)` → `none`、`-moz-binding: ...` の除去
   * `javascript:` / `vbscript:` / `data:text/html` を含む `url(...)` → `none`
   * `position: fixed` → `position: absolute` への強制置換
2. **`scopeDocumentCss()` による `@scope` 強制カプセル化**:
   * 通常 Markdown の `meta.css` / `meta.style` は `@scope (.md-body)` に、Marp スライドの `theme:` / `meta.css` / `meta.style` は `@scope (.marp-slide)`（簡易プレビュー・比較ペイン・フォルダ検索では各コンテナ配下のセレクタ）に閉じ込めます。
   * `html` / `body` / `:root` およびターゲットのルートクラス名自身を `:scope` へ正規化し、先頭が `@scope (<scopeSelector>)` で始まらない限り必ず `@scope (...) { ... }` でラップします。

---

## 5. 第 4 層：全フォーマット別レンダリングの非実行設計と機密保護

Markdown 以外の全対応フォーマットについても、原則として **「ファイル内容をライブ DOM の HTML として解釈しない」** 設計を徹底しています。

| フォーマット | 描画・解析アーキテクチャ | 非実行の根拠 |
| :--- | :--- | :--- |
| **HTML / XHTML / XML** | `DOMParser`（XML/完全 HTML）または分離ドキュメント上の `<template>`（HTML 断片）で解析 | 不活性ドキュメント上で構文木のみ抽出し、`escapeHtml()` / `textContent` でツリー表示するため一切実行されない |
| **JSON / JSONL / CSV / TSV** | `JSON.parse()` / `Papa.parse()` 後にエスケープ描画 | 値・キーはすべて `escapeHtml()` / `textContent` 経由で、URL リンク化も `http(s)://` のみ許可 |
| **INI / TOML / YAML / .env / コード / Diff / ログ** | 独自パーサ / `hljs` 後に `textContent` / `escapeHtml()` 描画 | テキストノードまたはエスケープ済み HTML としてのみ出力 |
| **CSS / SCSS / LESS** | 独自字句・構文解析による構造化プレビュー | `<style>` タグとしてページへ注入せず、色見本のみ個別要素の `style.background` 等へ安全に反映 |
| **画像 / SVG** | `URL.createObjectURL()` による `<img src="blob:...">` 表示 | `<img>` コンテキスト内の SVG はブラウザ仕様によりスクリプト実行と外部サブリソース読込が禁止される |
| **PDF** | `<iframe src="blob:...">` でブラウザ内蔵ビューアへ委譲 | ホスト側 DOM/JS からは完全に分離（なお `<iframe sandbox>` は主要ブラウザの内蔵 PDF ビューアを破壊するため不採用） |

* **設定ファイルの機密値マスク (`isSensitiveConfigEntry`)**: `.env` や `YAML` 等で `PASSWORD` / `SECRET` / `TOKEN` / `API_KEY` 等に該当するキーはデフォルトでマスク（`••••••••`）し、マスク中は検索一致除外・`📋 JSONコピー` 時の `"[MASKED]"` 出力により画面共有やクリップボード経由の偶発的露出を防ぎます。

---

## 6. サーバーブリッジ配信時のセキュリティ境界 (`server/mf-server.py`)

リモートコンテナ環境向けの HTTP ブリッジは、以下の制限のもとでローカル版と同等の安全性を維持します。
* `127.0.0.1` 限定バインド（外部ネットワークからの直接接続を禁止）
* 起動ごとに生成するランダムトークン検証（`X-MF-Token` ヘッダ / `?token=` クエリ）
* `Host` / `Origin` ヘッダ検証（DNS リバインディングおよび他オリジンからの不正アクセス防止）
* `os.path.realpath` によるパストラバーサルおよび公開ルート外シンボリックリンクの遮断
* 完全読み取り専用（`GET` のみ、変更・削除 API なし）
* `.git/` 配下の公開対象ホワイトリスト制限（`HEAD`, `refs/`, `packed-refs`, `objects/` のみ）

---

## 7. 意図的に残している残存リスクと境界

完全性を偽らず正確な脅威評価を行えるよう、利便性とのトレードオフとして残る境界を明記します。

* **外部画像リクエストによるパッシブ通知**: `img-src https: http:` を許可しているため、Markdown 内の外部画像 URL や CSS の `background: url(https://...)` を開いた際、画像取得の GET リクエストに伴うアクセス情報（IP アドレスや User-Agent）が画像ホスト側へ送信されます（ローカルファイル内容やスクリプトによるデータ持ち出しはできません）。
* **PDF バイナリ解析のエンジン依存**: PDF 自体はホストページから隔離されていますが、PDF ファイル内部のバイナリパースおよび PDF 内リンクのクリック時遷移は、ご利用ブラウザ内蔵の PDF エンジン（PDFium 等）の安全性に依存します。
