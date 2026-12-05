# AI向けテキストベース情報蓄積ガイド（サンプル）

このドキュメントは、`viewer.html` での通常Markdown・数式・Mermaid・PNG画像の表示確認用サンプルです。

## 1. フォーマットの役割分担

| 用途 | 採用フォーマット | 特徴 |
| :--- | :--- | :--- |
| 文書・スライド | Markdown / Marp | テキストベースでGit差分管理が可能 |
| 構成図・UML | Mermaid | コードとしてAIが直接読み書き可能 |
| 固定画像 | PNG | スクショやイラストの確実な表示 |
| 表データ | CSV | 大量レコードの高速検索・集計に対応 |
| 階層データ | JSON | 設定やメタデータの構造化に最適 |

## 2. 処理フロー図（Mermaid）

```mermaid
flowchart LR
    A[テキスト正本 MD/CSV/JSON] --> B{AIによる読み書き}
    B --> C[viewer.html で即時確認]
    B --> D[Marp CLI で PDF/PPTX 出力]
```

## 3. 数式表示の確認（MathJax）

インライン数式： $E = mc^2$ や $\bar{x} = \frac{1}{n}\sum_{i=1}^{n} x_i$

ブロック数式：

$$
f(x) = \int_{-\infty}^{\infty} \hat{f}(\xi)\,e^{2\pi i \xi x}\,d\xi
$$

## 4. ローカルPNG画像の埋め込み確認

![w:480px](./assets/sample_arch.png)
