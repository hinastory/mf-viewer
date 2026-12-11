---
css: ./md_style_test.css
---

# 通常 Markdown スタイル拡張 評価サンプル

フロントマター `css: ./md_style_test.css` により、本文上部に青いライン（`body { border-top: ... }` のスコープ適用）とカスタムクラスが適用されます。 {.lead}

---

## 1. GitHub Alerts（5種類）

> [!NOTE]
> これは **NOTE** アラートです。通常の引用構文をベースにしているため互換性があります。

> [!TIP]
> これは **TIP** アラートです。複数行や
> 改行を含む場合もそのまま表示されます。

> [!IMPORTANT]
> これは **IMPORTANT** アラートです。

> [!WARNING]
> これは **WARNING** アラートです。

> [!CAUTION]
> これは **CAUTION** アラートです。

---

## 2. Fenced Divs（`:::`）

::: note カスタムタイトル付き Note
`::: note タイトル` で任意のタイトルを指定したコールアウトを作れます。
:::

::: {.card}
**組み込み `.card` クラス**

`::: {.card}` で囲むとカード枠として表示されます。
:::

::: {.custom-box #box1}
**外部 CSS 連携（`.custom-box`）**

`md_style_test.css` に定義したグラデーション・破線枠スタイルが適用されます。
:::

---

## 3. 属性拡張（`{.class #id}` / 画像サイズ・配置） {.highlight #attr-section}

見出しの末尾に `{.highlight #attr-section}` を付けて背景ハイライトと ID を付与しています。

文章の途中でも [カスタムバッジ]{.custom-badge} や [インライン強調]{.highlight} のように `[テキスト]{.class}` が使えます。

![ゲージカード図](../../samples/assets/svg_gauge_card.svg){width=55% .center #fig-gauge}

---

## 4. コードブロック内の非干渉確認

以下のコードブロック内の記法は変換されず、そのまま表示される必要があります。

```markdown
> [!NOTE]
> コードブロック内は変換されない

::: {.custom-box}
[変換されない]{.custom-badge}
:::
```
