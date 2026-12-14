---
name: marp-slide
description: MF Viewer向けのMarp形式（marp: true）Markdownプレゼンテーションスライドを作成・構成・ページ単位で修正するためのスキル。カスタムテーマCSSの動的認識、Mermaid図とSVGファイル（assets/*.svg）の効果的な使い分け、16:9枠からはみ出さないレイアウト設計、ページ番号を指定した局所編集を行うときに使用する。Use when creating, editing, structuring, or updating Marp slides for MF Viewer.
---

# marp-slide (MF Viewer)

MF Viewer で美しく安全に表示・発表できる Marp 形式（`marp: true`）の Markdown スライドを作成・編集するためのガイドラインです。

## 動作環境に関する前提

- すべてのファイルは **UTF-8（BOM なし）・改行コード LF** で作成する。
- 画像や SVG のパスは OS に依存しない **`/` 区切りの相対パス**（例: `./assets/diagram.svg`）のみを使用する。
- 特定の OS コマンドや特定エディタ機能に依存せず、ファイルの検索・閲覧・作成・部分編集によって作業を完結させる。

## 基本ワークフロー

### 1. カスタムテーマを認識する（新規作成・テーマ変更時）

スライドを書き始める前に、必ず作業フォルダ周辺からテーマ CSS を探して仕様を読み取る。詳細は [references/theme-discovery.md](references/theme-discovery.md) を参照。

- `themes/*.css` や、先頭付近に `/* @theme <テーマ名> */` を含む `.css` ファイルを探索する。
- 見つかった CSS の**冒頭ガイドラインコメント**と**定義済みクラス（`.class-*` / `section.*`）**を読み取り、そのテーマが想定する Markdown 構造に合わせる。
- テーマが複数ある場合はユーザーに確認するか、資料のトーンに合うものを提案して `theme: <テーマ名>` に設定する。テーマが見つからない場合は標準スタイル（`theme` 省略または `default`）で汎用的に組む。

### 2. フロントマターと全体構成を設計する

ファイル先頭に YAML フロントマターを配置する。

```yaml
---
marp: true
theme: organization-green
paginate: true
header: ""
footer: "© 組織名 2026"
---
```

- **標準構成**:
  1. **表紙**（`<!-- _class: cover -->` ＋ `<!-- _paginate: false -->`）: `# タイトル` と日付・作成者のみ。
  2. **目次**（`<!-- _class: toc -->`）: 複数章にわたる場合に配置。番号付きリスト ＋ `> 注記`。
  3. **本文・章扉**: 各章の先頭に `<!-- _class: section -->` ＋ `<!-- _paginate: false -->`（`## 章タイトル` のみ）。本文スライドには `<!-- _header: I. 章タイトル -->` を付ける。
- **印刷時の余白制御**: 印刷時にブラウザ標準のヘッダー・フッター・ページ番号を隠したい場合は、フロントマターに `print_header: false` を追加する。

### 3. テーマクラスと標準 Markdown でスライドを組む

MF Viewer はセキュリティ上、原稿内の `<script>` や危険な HTML 属性をサニタイズし、テーマ CSS を `@scope` で隔離する。**原稿内に `<div>`・`<span>`・インライン `style` を直書きせず、標準 Markdown 要素とテーマクラスでレイアウトを組む。**

- `## 見出し`: スライドタイトル（MF Viewer のアウトラインに自動抽出される）
- `### リード文`: スライドのキーメッセージ（1行〜2行以内）
- `> 引用`: 結論・強調帯（1ページ末尾に1つまで）
- `![bg right:38%](./assets/xxx.svg)`: 右側ビジュアル付きの2カラムレイアウト
- `<!-- 発表者ノート: ... -->`: 各スライド末尾に発表用の補足トークを記載（任意）

### 4. Mermaid と SVG を使い分ける

図解の性質に応じて Mermaid と SVG を使い分ける。具体的な構文ルール・SVG 作成規約・陥りやすい罠は [references/diagrams-and-svg.md](references/diagrams-and-svg.md) を参照。

- **Mermaid を使う場面**: フロー図、シーケンス図、状態遷移、ER図、ガントチャート、タイムライン、ベン図（`venn-beta`）、円・レーダー・4象限チャートなど。
- **SVG を使う場面**: 多層アーキテクチャ図、自由配置の比較図、円弧ゲージ、担当マトリクスなど定型図では表現しにくい図解。原稿に `<svg>` を直書きせず、`./assets/<図名>.svg` として保存し、`![説明](./assets/図名.svg)` で埋め込む。

### 5. ページ単位で修正・見直しを行う

既存スライドの「○ページ目を直して」「図を追加して」といった修正依頼では、他ページを壊さないようページ索引を作ってから局所編集する。手順は [references/page-editing.md](references/page-editing.md) を参照。

## 16:9 枠（960×540）のはみ出し防止基準

MF Viewer は `960×540` 比率で描画し、はみ出しを自動検知する。以下を目安に情報量を抑える。

- **1スライドあたりの目安**: 見出し 1 つ ＋ 箇条書き 3〜5 項目（各 1〜2 行）、または 表 1 つ（5〜6 行程度）、または 図 1〜2 枚 ＋ 結論帯 1 行。
- **長文化への対処**: 箇条書きが 6 項目を超える場合や図と表が両方大きい場合は、無理に詰め込まず **2 ページに分割** する。
- **コードブロック**: 横幅が長い行は折り返すか抜粋し、縦は 10〜12 行以内を目安にする。

## 関連リファレンス

- カスタムテーマの探索とクラス読み取り: [references/theme-discovery.md](references/theme-discovery.md)
- Mermaid / SVG の作成ルールと注意点: [references/diagrams-and-svg.md](references/diagrams-and-svg.md)
- ページ単位の修正・整合性チェック手順: [references/page-editing.md](references/page-editing.md)
