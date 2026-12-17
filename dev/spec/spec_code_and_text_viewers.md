# 設定・DOM・スタイル・Diff・ログ・汎用コードビューア仕様 (`spec_code_and_text_viewers.md`)

本仕様書は、設定ファイル、HTML / XML DOM、スタイルシート、Diff / Patch、ログ、および Mermaid 単体・画像・汎用コードビューアの仕様と、プレビュー対象外形式の方針を定義します。

---

## 1. 設定ファイルビューア (`parse*WithComments`, `buildConfigContainer`, `renderConfigView`)

* **背景・目的**: 設定ファイルはコメントの意図・型・配列テーブル構造が重要である一方、`.env` や `YAML` 等には API キーやパスワードが含まれることも多いため、構造やコメントを見やすく整理しつつ画面共有等での偶発的な機密露出を防ぐ目的で設計しています。
* **対応形式とコメント保持パーサ**: `.ini` / `.toml` / `.yaml` / `.yml` / `.env` / `.env.*` / `.properties` をテーブルビューとして描画し、直前・インラインコメントを紐づけます（構文エラーは `.config-error-banner` に最大 10 件表示してスキップ描画）。
  * **INI**: `[section]`、`=` / `:`、`;` / `#` コメント、型推論。
  * **TOML**: `[table]` / `[[array.of.tables]]`、ドット／クォートキー、複数行文字列、基数・`inf`/`nan`・日付時刻。
  * **YAML**: 複数ドキュメント（`---` / `...`、`Doc#N`）、ブロックスカラー（`|` / `>`）、複数行スカラー、フロー構文、アンカー／エイリアス（`&` / `*`）、マージキー（`<<:`）、YAML 1.2 標準タグおよびカスタムタグ。
  * **.env / .properties**: `export `・複数行クォート（`.env`）、`!` コメント・空白区切り・末尾 `\` 行継続・`\uXXXX`（`.properties`）。
* **UI・機密値マスク (`isSensitiveConfigEntry`)**: セクション折りたたみ、配列テーブルの表形式集約、型／タグバッジ、ツールバー（`すべて展開` / `すべて折りたたむ` / `💬 コメント` / `🏷️ 型` / `🔒 機密マスク` / `📋 JSONコピー` / 幅 `240px` キーワード絞り込み）、およびセル／行ダブルクリック詳細モーダル（`#cellDetailModal`）を提供します。`PASSWORD` / `SECRET` / `TOKEN` / `API_KEY` 等の機密項目はデフォルトでマスク（`••••••••`）し、マスク中は検索値一致からの推測も防ぐため検索対象から除外、`📋 JSONコピー` では `"[MASKED]"` を出力します。Raw 表示（`📝 Raw表示`）・2 画面比較対応。

---

## 2. HTML / XML DOM ビューア (`parseDomDocument`, `buildDomContainer`, `renderDomView`)

* **背景・目的**: 第三者や AI が出力した HTML / XML を通常のブラウザタブで直接開くと内蔵スクリプトが実行されてしまうため、スクリプトを一切動かさずに構造調査・CSS/XPath 検索・属性確認を行える安全なインスペクタとして用意しています。
* **安全な静的パース**: `.html` / `.htm` / `.xhtml` / `.xml` / `.xsl` / `.xslt` を対象に、`<script>` を実行しない静的 DOM ツリーとして描画します。`.xml` / `.xhtml` / `.xsl` / `.xslt` は `DOMParser('application/xml')`、HTML は `<html>` / `<!DOCTYPE>` の有無に応じて `DOMParser('text/html')` または `createHTMLDocument` + `<template>.innerHTML`（HTML 断片対応）で処理します。
* **ツリー・検索・インスペクタ**: `CHUNK_SIZE = 200` 件単位で遅延・チャンク描画し、行クリック開閉時は `overflow-anchor: none` と Y 座標差分補正でスクロールずれを防止します。**テキスト / CSS セレクタ / XPath** の 3 モード検索、`すべて展開`・`すべて折りたたむ`・属性省略・コメント表示・整形コピー、`CSS:` / `XPath:` パスバー、および右側の「🔍 詳細パネル」（`.dom-inspector`、比較表示時は自動折りたたみ／右ペイン非表示）を備え、`📝 Raw表示`・2 画面比較（スクロール同期）に対応します。

---

## 3. スタイルシートプレビュー (`parseStylesheet`, `buildStyleContainer`, `renderStyleView`)

* **背景・目的**: CSS / SCSS / LESS のデザインシステム（カラーパレット・変数・詳細度・WCAG コントラスト比）を、ビューア自身の画面へスタイル注入せずに安全に検証できるようにしています。
* **解析・変数解決・コメント**: `.css` / `.scss` / `.less` を対象に、コメント・アットルール・セレクタ・変数定義（`--*` / `$*` / `@*`）を解析します。`resolveStyleValue()` で最大 12 段階の連鎖変数を解決し、7 行以上のコメントは折りたたみカード化します。
* **カラーパレット・WCAG 対比 (`parseCssColorToRgba`, `calcWcagContrast`)**: 色リテラルを集約し、「元の表記 / HEX / RGB / HSL」変換コピー、使用回数／出現行／色相順ソート、白・暗背景および任意背景色指定による WCAG 2.1 対比試算、ルール一覧ジャンプ（`🔍`）を提供します。
* **未使用変数・重複宣言・詳細度・参照連携**: `collectStyleVarRefs()` で未使用変数を `.is-unused-var` 強調し、`markDuplicateDeclarations()` で同一ルール内重複をハイライトします。ネスト展開に基づく `(a,b,c)` 詳細度バッジ、`gradient`/`box-shadow`/`border-radius` プレビュー、`@import` / `@use` / `@forward` の `state.files` 照合連携（`👁️ プレビュー` / `↗ 開く`）、およびクイックフィルタを備え、2 画面比較・Raw 表示でもそのまま動作します。

---

## 4. Diff / Patch ビューア (`parseUnifiedDiff`, `buildDiffContainer`, `renderDiffView`)

* `.diff` / `.patch` の Unified Diff をファイル単位・ハンク単位で解析し、`Split`（左右 50% / 50% 均等幅固定・折り返し OFF 時は各セル独立横スクロール）と `Unified` を切り替えられます。ファイル別折りたたみ・ジャンプ・Raw 表示・比較表示に対応します。

---

## 5. ログビューア (`parseLogLines`, `buildLogContainer`, `buildVirtualLogContainer`, `renderLogFile`)

* `.log` のタイムスタンプ（ISO 8601 / syslog / Apache 等）、レベル（`ERROR` / `WARN` / `INFO` / `DEBUG`）、連続スタックトレースを解析します。`LOG_FULL_LOAD_LIMIT = 2 MB` 以下は 500 行単位のチャンク描画、2 MB 超は `createVirtualFileSession()` ＋ `buildVirtualLogContainer()`（`ROW_H = 24px`, `MAX_VIRTUAL_H = 400000`）による仮想スクロールへ自動切り替えします。レベル別件数ピル絞り込み、キーワードフィルタ（2 MB 超は `Enter` 確定の全行チャンク走査・上限 5,000 件）、`state.virtualFindApi` によるドキュメント内検索、スタックトレース折りたたみ、折り返し、Raw 表示・比較表示に対応します。

---

## 6. Mermaid 単体・画像ビューア・汎用コードビューと非プレビュー方針

* **Mermaid (`.mmd` / `.mermaid`)**: `<svg>` の `viewBox` / 実寸法を取得し `initPanZoomStage` でズーム・パン表示。ライト／ダークテーマ連動の配色に対応し、Raw 時は `highlightMermaidText()` でワンパストークナイズ色分けします。
* **画像ビューア (`renderImagePanZoom`)**: `naturalWidth` / `naturalHeight` を取得し、`initPanZoomStage` で 10%〜800% のカーソル中心ズーム・`PointerEvent` パン・ダブルクリック切替を提供します（サブバーの PanZoom コントロールは 縮小 `-` SVG / ズーム率 `%` / 拡大 `+` SVG / `フィット` / `100%`）。
* **汎用コードビュー (`renderCodeView`, `renderCodeFile`, `renderVirtualCodeView`, `registerExtraHljsLanguages`, `highlightDockerfileText`)**: `extToLang` と `registerExtraHljsLanguages()`（7 言語追加）でハイライトし、標準バンドル外の `Dockerfile` は `highlightDockerfileText()` で色分けします。`LOG_FULL_LOAD_LIMIT`（2 MB）超のテキスト・コード・各種 Raw 表示は `renderVirtualCodeView()` により仮想スクロール（`MAX_VIRTUAL_H = 400000`, `MAX_LINE_DISPLAY = 4000`）、ナビゲーションバー、`state.virtualFindApi` 検索に対応します。メイン表示の `.code-viewer`（ソース・TXT・各種 Raw 共通）は長文コードの可読性のため最大幅 `1280px` 中央寄せ（比較ペイン・全文検索プレビュー内では全幅）、ライトモード時は明るい配色へ切り替わり、下スクロール時は `#scrollTopBtn`（「↑ 先頭へ戻る」）の表示・スクロール復帰にも対応します。
* **AsciiDoc / reStructuredText / LaTeX の非プレビュー方針**: `.adoc` / `.rst` / `.tex` 等は仕様規模が大きく、軽量パーサでは不完全な再現にとどまる一方、本格レンダラ同梱は単一 HTML の軽量性と非実行原則を損なうため、今後も専用プレビューは持たずシンタックスハイライト付き Raw 表示に徹します。
