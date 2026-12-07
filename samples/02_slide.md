---
marp: true
theme: default
paginate: true
header: AI Knowledge Base Sample
footer: Marp + Mermaid + MathJax
---

<!-- _class: lead -->

# テキストベース情報蓄積設計
## Marp + Mermaid + PNG 運用モデル

<!-- 発表者ノート: 1枚目は表紙（leadクラス）の動作確認です。 -->

---

## 1. なぜテキストを正本にするのか

* **トークン効率**: PPTXやWordのXMLに比べ、実質的な情報のみを記述できる
* **差分管理**: Gitで1行単位の変更履歴を追跡可能
* **マルチユース**: 1つの原稿からブラウザ閲覧・PDF・PPTXへ展開

<!-- 発表者ノート: 矢印キー（← / →）でスライドを切り替えられます。 -->

---

## 2. 画像の左右分割レイアウト（bg right）

![bg right:42%](./assets/sample_arch.png)

* 右側にローカルのPNG画像を配置
* 左側に箇条書きを自動レイアウト
* HTML/CSSを書かずに2カラムを実現

---

## 3. シーケンス図の描画（Mermaid）

```mermaid
sequenceDiagram
    participant User as 人間 (Windows Edge)
    participant Viewer as viewer.html
    participant AI as AIエージェント
    AI->>Viewer: MD/CSV/JSON を更新
    User->>Viewer: フォルダを開いて閲覧
    Viewer-->>User: スライド・図・表をオフライン描画
```

---

<!-- _class: invert -->

## 4. 数式表示（ダーク背景 invert テスト）

$$
\text{Efficiency} = \frac{\text{Signal Tokens}}{\text{Total Context Tokens}} \times 100
$$

* `<!-- _class: invert -->` による単ページ配色反転
* MathJax（SVG出力）によるオフライン数式レンダリング

---

## 5. 関連資料と参考リンク（リンクテスト）

* **内部ジャンプ（同一Marp内）**: [3. シーケンス図へ](#3-シーケンス図の描画mermaid) / [4. 数式表示へ](#4-数式表示ダーク背景-invert-テスト)
* **相対リンク（別ファイル）**: [01_guide.md](./01_guide.md) / [04_metrics.csv](./04_metrics.csv) / [sample_arch.png](./assets/sample_arch.png)
* **相対リンク（別ファイル＋見出し）**: [処理フロー図（Mermaid）へ](./01_guide.md#2-処理フロー図mermaid)
* **外部リンク（別タブ）**: [Marp 公式サイト](https://marp.app/) / [Mermaid 公式サイト](https://mermaid.js.org/)

<!-- 発表者ノート: 6枚目は内部ジャンプ・相対リンク（別ファイル・見出し付き）・外部リンクの動作確認用スライドです。 -->

