---
marp: true
theme: organization-green
paginate: true
header: ""
footer: "MF Viewer Sample — Why Marp in the AI Era"
---

<!-- _class: cover -->
<!-- _paginate: false -->

# なぜ、AI時代に Marp を使うべきなのか

テキスト正本 × AI共創で実現する次世代スライドワークフロー

---

<!-- _class: toc -->

## 目次

0. Marp とは何か
1. 従来スライドツールの限界
2. Marp が最適解である理由
3. 実践ワークフローと表現力
4. なぜ MF Viewer なのか

> ※ 本スライドは「AI時代に Marp × MF Viewer を使うべき理由」を解説する実例デッキです。  
> ※ 各章の図解・チャート・SVG はすべてテキスト資産として記述されています。

<!-- 発表者ノート: 目次です。Marp の基本から従来ツールの課題、実践的な図解・SVG 表現、そして MF Viewer が最適な理由まで 5 部構成で解説します。 -->

---

<!-- _class: section -->
<!-- _paginate: false -->

## 0. Marp とは何か

---

<!-- _header: 0. Marp とは何か -->

## Marp とは：Markdown をそのままスライドにする仕組み

普段の Markdown に **`marp: true`** を付け、**`---`** で区切るだけで 16:9 の発表資料になります。

```markdown
---
marp: true
theme: organization-green
---
# 1枚目のタイトル
---
## 2枚目の見出し
```

* **学習コストほぼゼロ**: 新しい専用ソフトを覚えなくても、標準的な Markdown 記法をそのまま活用
* **1つの原稿からマルチ出力**: ブラウザ表示だけでなく、HTML・PDF・PPTX への変換にも対応

<!-- 発表者ノート: まずは前提となる Marp の仕組みです。Markdown を区切り線（---）で分けるだけでスライドになるシンプルな構造です。 -->

---

<!-- _class: summary -->
<!-- _header: 0. Marp とは何か -->

## なぜ Marp を使うべきか

### 「テキスト正本 × テーマ分離」が、AI時代の思考力と作成速度を最大化する

* **コンテキストの純度**: 座標や装飾XMLを持たないため、AIが「構成・主張・図解」の推論に集中できる
* **表現と体裁の分離**: デザインはCSSテーマに任せ、Mermaid・数式・SVGも含めて対話で高速に磨ける
* **履歴と差分管理**: 1行単位で変更履歴を追えるため、手戻りが少なくコンテキストにも優しい

1. コンテキスト効率（PPTX比） **10倍+** 装飾XMLを排し、実質情報のみをAIへ伝達
2. 初稿作成のリードタイム **15分 → 3分** 構成・図解・デザインまで一括で下書き生成

> 結論：これからの資料作成は「テキストで書いて、AIと磨き、ビューアで魅せる」（※数値は10枚構成の社内定例資料を想定したモデル試算）

<!-- 発表者ノート: Marp の仕組みを踏まえたうえで、なぜ今 Marp を使うべきかの結論です。PPTXの「見た目を作るためのデータ」をAIに渡さないことが、結果として資料の質とスピードの両方を引き上げます。 -->

---

<!-- _class: section -->
<!-- _paginate: false -->

## 1. 従来スライドツールの限界

---

<!-- _class: cols-3 -->
<!-- _header: 1. 従来スライドツールの限界 -->

## なぜ PowerPoint は AI 時代に噛み合わないのか

* **01. コンテキスト汚染**  
  位置座標・フォント・図形XMLなどの装飾データが文章の何十倍も膨らみ、AIの記憶枠を圧迫して判断精度が落ちる。
* **02. トークンの浪費**  
  本質とは無関係なレイアウト情報の読み書きに大量のトークンを消費し、コスト増加と応答遅延を招く。
* **03. ZIP圧縮・差分管理の壁**  
  ZIP圧縮された複数XML構造のため直接読み書きできず、1行単位の差分レビューやピンポイントの部分更新も困難。

> 「AIに読ませるための変換」を毎回挟む運用は、共創スピードのボトルネックになる

<!-- 発表者ノート: 従来ツールが悪いのではなく、「人間がマウスで微調整する前提」で作られているため、テキストを扱うAIと構造的に相性が悪いのが理由です。1行直しただけで図形や文字がズレて全体を手直しするストレスからも解放されます。 -->

---

<!-- _class: focus-table -->
<!-- _header: 1. 従来スライドツールの限界 -->

## 情報フォーマット別の AI 共創適性比較

| 比較観点 | PowerPoint / Slides | 社内 Wiki / Notion | Marp（Markdown 正本） |
| :--- | :--- | :--- | :--- |
| **AIの読解・生成精度** | 装飾ノイズが多く精度が低下 | 独自ブロック変換が必要 | **純粋なテキストで高精度に生成** |
| **差分管理（`jj` / `git`）** | ZIP圧縮バイナリで差分比較が困難 | 履歴は追えるがローカル統合が弱い | **1行単位で変更理由まで追跡可能** |
| **デザインの統一性** | 担当者ごとに崩れやすい | スライド発表には不向き | **CSS テーマで全ページ自動統一** |
| **図表・数式の保守性** | 画像貼り替えで更新が止まる | ツール依存の埋め込みが多い | **Mermaid / 数式も文字のまま修正** |

> **適用境界**：複雑なアニメ演出・1px単位の自由配置・`.pptx` 編集納品が必須の案件は従来ツールが有利。AI共創と高速反復にこそ Marp が最適。

<!-- 発表者ノート: 表の右列が Marp です。Markdown の軽さと、スライドとしての見栄え・発表体験を両立できる点が最大の強みです。 -->

---

<!-- _class: section -->
<!-- _paginate: false -->

## 2. Marp が最適解である理由

---

<!-- _header: 2. Marp が最適解である理由 -->

## Marp が実現する「3つの両立」

```mermaid
%%{init: {'theme': 'base', 'venn': {'width': 560, 'height': 420, 'padding': 8}}}%%
venn-beta
    set Doc["人が読める"] :12
    set AI["AI親和性"] :12
    set Expr["豊かな表現"] :12
    union Doc,AI["即修正"] :4
    union AI,Expr["自動図解"] :4
    union Doc,Expr["統一美"] :4
    union Doc,AI,Expr["AI共創"] :2
    style Doc fill:#dbeafe,stroke:#0028b8
    style AI fill:#e0e7ff,stroke:#2563eb
    style Expr fill:#d1fae5,stroke:#059669
    style Doc,AI,Expr fill:#fef3c7,stroke:#d97706
```

* **3領域のスイートスポット**: プレーンテキストの軽さを保ったまま、ビジネス資料に必要な図解・数式・デザインを同時に満たす

<!-- 発表者ノート: ベン図自体も Markdown 内のテキスト（Mermaid venn-beta）として記述しているため、ラベルの変更も AI に一言伝えるだけで完了します。 -->

---

<!-- _header: 2. Marp が最適解である理由 -->

## 工数構造の変化：人間が「考える時間」を取り戻す

```mermaid
%%{init: {'theme': 'base', 'xyChart': {'width': 820, 'height': 340, 'titleFontSize': 22, 'yAxis': {'titlePadding': 16, 'labelPadding': 8, 'titleFontSize': 16, 'labelFontSize': 15}, 'xAxis': {'labelPadding': 8, 'labelFontSize': 15}}, 'themeVariables': {'fontSize': '18px', 'xyChart': {'backgroundColor': 'transparent', 'titleColor': '#0028b8', 'xAxisLabelColor': '#1e293b', 'yAxisLabelColor': '#1e293b', 'plotColorPalette': '#94a3b8, #0028b8'}}}}%%
xychart-beta
    title "スライド10枚あたりの工程別 所要時間比較（分）：従来 vs AI×Marp"
    x-axis ["1. 構成案", "2. 下書き執筆", "3. 図解・数式", "4. 体裁調整"]
    y-axis "所要時間 (分)" 0 --> 50
    bar [35, 40, 30, 45]
    bar [8, 10, 5, 2]
```

* **グレー（従来）→ ブルー（AI × Marp）**: 特に「図解作成」と「体裁調整」の時間を圧縮し、人間は **メッセージと意思決定の磨き込み** に集中（※10枚構成の社内定例資料を想定したモデル試算）

<!-- 発表者ノート: 従来は体裁調整や図形の配置に多くの時間を奪われていました。Marp では体裁をテーマに任せることで、その時間を本質的な議論に回せます。 -->

---

<!-- _class: section -->
<!-- _paginate: false -->

## 3. 実践ワークフローと表現力

---

<!-- _header: 3. 実践ワークフローと表現力 -->

## AI × Marp の共創サイクル

```mermaid
%%{init: {'sequence': {'mirrorActors': false}}}%%
sequenceDiagram
    participant User as 人間（意図・意思決定）
    participant AI as AIアシスタント
    participant File as Marp原稿 (slide.md)
    participant Viewer as MF Viewer

    User->>AI: 目的・対象読者・伝えたい結論を指示
    AI->>File: 見出し・表・Mermaid図・数式を構造化出力
    Viewer-->>User: 自動更新で16:9スライドを即座に表示
    User->>AI: 「6枚目の図を強調」「結論を1行短く」と対話で修正
```

* **途切れないフィードバック**: 「保存 → 即プレビュー」の短いループにより、対話しながらスライドの完成度を高められる

<!-- 発表者ノート: このワークフローでは、PowerPoint を開いてボックスをドラッグする作業が一切発生しません。 -->

---

<!-- _header: 3. 実践ワークフローと表現力 -->

## 数式で見る「コンテキスト効率」と記述原則

$$
\text{Signal Efficiency} = \frac{\text{本質情報トークン（主張・数値・構造）}}{\text{総コンテキストトークン（装飾・XML含む）}} \times 100
$$

* **原則 1（意味だけを書く）**: 原稿には「見出し・箇条書き・表・図のロジック」だけを書き、色や余白の指定を持ち込まない
* **原則 2（テーマで統一する）**: 1つの CSS テーマを共有するだけで、誰が作っても・AIが何度書き直しても同じ品質に揃う

> 表現を「コード」として扱うことで、美しさと再現性を同時に手に入れる

<!-- 発表者ノート: 数式（MathJax）もテキストのまま埋め込めるため、技術資料やROI試算の説得力を落とさずに運用できます。 -->

---

<!-- _header: 3. 実践ワークフローと表現力 -->

## 表現力と一貫性を両立する 3つの仕掛け

![bg right:38%](./assets/sample_arch.png)

### 書くだけで整う「静かなデザイン基盤」

1. **カスタム `@theme` の分離**  
   `organization-green.css` を置くだけで、表紙・目次・カード・強調テーブルが自動で適用
2. **Mermaid による図のコード化**  
   ベン図・シーケンス図・棒グラフまで、テキストのまま生成と微調整が可能
3. **ローカル完結の発表体験**  
   MF Viewer の全画面プレゼン・ペン注釈・発表者ノートでそのまま登壇できる

<!-- 発表者ノート: 右側の画像配置も `![bg right:38%](...)` の1行だけで実現しています。HTMLやCSSを本文に書く必要はありません。 -->

---

<!-- _class: cols-2 -->
<!-- _header: 3. 実践ワークフローと表現力 -->

## 人間の指示意図をズレなく反映できる「CSS 設計」

* **PowerPoint（意図 → 座標への翻訳ロス）**  
  「上下均等に」「3列カードに」といった曖昧な指示を `X / Y / 幅 / 高さ` の数値計算へ翻訳する必要があり、文字折り返し等で意図とズレやすい。
* **Marp + CSS（意図をそのまま宣言）**  
  `Flex / Grid`・`margin: auto`・セレクタで**構造と条件を1対1で記述**でき、テーマ CSS を数行直すだけで全スライドに意図通り一括反映される。

> 「速い」だけでなく、人間の言葉をそのままレイアウトへ変換できる再現性が CSS の強み

<!-- 発表者ノート: レイアウト修正をAIに頼む場面でも、絶対座標を数値計算するPPTXより、人間の構造的な指示意図をそのまま記述できるCSSの方が正確に反映でき、テーマにルールを蓄積できます。 -->

---

<!-- _class: focus-table -->
<!-- _header: 3. 実践ワークフローと表現力 -->

## 図解もテキストで持つ：Mermaid ＋ SVG の使い分け

| 観点 | 固定画像・画像生成 AI / PPT図形 | Mermaid ＋ SVG（テキスト図解） |
| :--- | :--- | :--- |
| **部分修正の正確さ** | 画像は再生成で崩れ、PPT図形は座標XMLが複雑 | **1行の編集で他要素を壊さず100%反映** |
| **コンテキスト消費** | 画像1枚で数百〜千超トークン／PPTはXMLが肥大 | **数行〜軽量SVGテキストで構造を表現** |
| **日本語・整合性** | 細かい日本語が潰れやすく検索・差分比較が不可 | **本文と同じ文字資産で整合性・差分を即確認** |
| **複雑な自由図形** | PPTの図形結合・座標調整はAIにとって壊れやすい | **Mermaidで足りない図はWeb標準SVGで記述** |

> 構造図は Mermaid・自由配置は SVG に任せることで、AIの修正精度と表現力を両立

<!-- 発表者ノート: 図解を画像やPPT図形ではなく Mermaid と SVG のテキストとして持つことで、コンテキスト消費を抑えつつ、「矢印を1本変える」「複雑な概念図を描く」まで破綻なく行えます。 -->

---

<!-- _class: mermaid-grid -->
<!-- _header: 3. 実践ワークフローと表現力 -->

## 業務の主要図解もテキスト完結：計画・進捗の可視化

```mermaid
%%{init: {'theme': 'default', 'gantt': {'fontSize': 14, 'sectionFontSize': 14, 'titleTopMargin': 16, 'barHeight': 22, 'barGap': 5, 'leftPadding': 65, 'rightPadding': 20}}}%%
gantt
    title 導入スケジュール (Gantt)
    dateFormat YYYY-MM-DD
    axisFormat %m/%d
    tickInterval 2week
    section PoC
    テンプレ整備 :done, a1, 2027-01-05, 14d
    先行検証     :active, a2, after a1, 20d
    section 展開
    全社運用     :a3, after a2, 25d
```

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'fontSize': '20px'}}}%%
timeline
    title 変革ロードマップ (Timeline)
    1月 : 企画部PoC : 雛形確定
    2月 : 部門展開 : AI下書き定着
    3月 : 全社標準化 : 工数半減
```

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'fontSize': '18px'}}}%%
kanban
  todo[未着手]
    t1[議事録テンプレ]
  doing[進行中]
    t2[KPIスライド刷新]
  done[完了]
    t3[提案書Marp化]
```

```mermaid
%%{init: {'theme': 'base', 'journey': {'diagramMarginX': 20, 'diagramMarginY': 10, 'leftMargin': 90, 'width': 150, 'height': 54, 'boxMargin': 8, 'boxTextMargin': 5, 'taskMargin': 36}, 'themeVariables': {'fontSize': '18px'}}}%%
journey
    title 体験ジャーニー (Journey)
    section 下書き
      メモ入力: 5: 担当
      AI構成生成: 5: AI
    section 仕上げ
      即プレビュー: 5: Viewer
      発表・共有: 5: 担当
```

> 計画・ロードマップ・タスク管理・体験設計まで、すべて数行のテキストとして AI と共同更新できる

<!-- 発表者ノート: スライド内でまだ使っていなかった Gantt・Timeline・Kanban・User Journey の4種類を1枚にまとめたショーケースです。すべてテキストのまま生成・修正できます。 -->

---

<!-- _class: mermaid-grid -->
<!-- _header: 3. 実践ワークフローと表現力 -->

## 定量報告も画像貼り替え不要：数値テキストのまま描画

```mermaid
%%{init: {'theme': 'base', 'xyChart': {'width': 520, 'height': 240, 'titleFontSize': 20, 'yAxis': {'titlePadding': 10, 'labelPadding': 6, 'titleFontSize': 14, 'labelFontSize': 14}, 'xAxis': {'labelPadding': 6, 'labelFontSize': 14}}, 'themeVariables': {'fontSize': '16px', 'xyChart': {'backgroundColor': 'transparent', 'titleColor': '#0028b8', 'xAxisLabelColor': '#1e293b', 'yAxisLabelColor': '#1e293b', 'plotColorPalette': '#0028b8'}}}}%%
xychart-beta
    title "導入部門の拡大推移 (棒グラフ)"
    x-axis ["Q1", "Q2", "Q3", "Q4"]
    y-axis "部署数" 0 --> 20
    bar [3, 7, 12, 18]
```

```mermaid
%%{init: {'theme': 'base', 'xyChart': {'width': 520, 'height': 240, 'titleFontSize': 20, 'yAxis': {'titlePadding': 10, 'labelPadding': 6, 'titleFontSize': 14, 'labelFontSize': 14}, 'xAxis': {'labelPadding': 6, 'labelFontSize': 14}}, 'themeVariables': {'fontSize': '16px', 'xyChart': {'backgroundColor': 'transparent', 'titleColor': '#0028b8', 'xAxisLabelColor': '#1e293b', 'yAxisLabelColor': '#1e293b', 'plotColorPalette': '#10b981'}}}}%%
xychart-beta
    title "初稿作成時間の推移 (折れ線)"
    x-axis ["導入前", "1週目", "1ヶ月", "3ヶ月"]
    y-axis "時間 (分)" 0 --> 60
    line [50, 22, 12, 8]
```

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'fontSize': '18px', 'pie1': '#0028b8', 'pie2': '#3b82f6', 'pie3': '#94a3b8', 'pieStrokeColor': '#ffffff', 'pieStrokeWidth': '3px', 'pieOuterStrokeWidth': '0px', 'pieOpacity': '1', 'pieSectionTextColor': '#ffffff'}}}%%
pie showData
    title 従来資料の工数内訳 (円グラフ)
    "調査・構成" : 35
    "執筆・図解" : 30
    "体裁調整" : 35
```

```mermaid
%%{init: {'theme': 'base', 'radar': {'width': 440, 'height': 300, 'marginTop': 72, 'marginBottom': 36, 'marginLeft': 110, 'marginRight': 140}, 'themeVariables': {'fontSize': '18px', 'cScale0': '#94a3b8', 'cScale1': '#0028b8'}}}%%
radar-beta
    title 従来ツール vs Marp (レーダー)
    axis A["AI精度"], B["修正速度"], C["一貫性"], D["差分管理"], E["軽量性"]
    curve old["PPTX"]{40, 45, 55, 20, 30}
    curve marp["Marp"]{95, 95, 90, 98, 98}
    max 100
    min 0
    graticule polygon
    showLegend true
```

> 数値データを書き換えるだけで最新グラフに自動反映（※各チャートはサンプルデータ（架空値）です）

<!-- 発表者ノート: ビジネス資料で頻出の棒グラフ・折れ線グラフ・円グラフ・レーダーチャートも、すべて数値テキストのまま記述・更新できます。 -->

---

<!-- _class: svg-grid -->
<!-- _header: 3. 実践ワークフローと表現力 -->

## 自由度の高い業務図形も、SVG ならテキストで保守できる

![多層アーキテクチャ図](./assets/svg_arch_layers.svg)

![ダッシュボード・ゲージ](./assets/svg_gauge_card.svg)

![プロジェクト・ガントチャート](./slides/03_プロジェクト進捗報告/assets/gantt_schedule.svg)

> 構成図・KPIゲージ・担当マトリクス付きガントまで、数KBのテキスト（SVG）でAIと直接更新できる

<!-- 発表者ノート: Mermaidの定型レイアウトでは表現しづらい、多層アーキテクチャ・ダッシュボード風ゲージ・担当マトリクス付きガントチャートの3例です。すべてテキストベースのため、色・数値・ラベルをAIでピンポイントに修正できます。 -->

---

<!-- _class: section -->
<!-- _paginate: false -->

## 4. なぜ MF Viewer なのか

---

<!-- _class: cols-3 -->
<!-- _header: 4. なぜ MF Viewer なのか -->

## AI時代の Marp に、なぜ MF Viewer が最適なのか

* **01. AI編集を即座にプレビュー**  
  フォルダ監視による自動リロードで、AIが `.md` や `SVG` を書き換えた瞬間に表示を更新。CLI変換やビルド待ちなしで対話ループが続く。
* **02. 単一HTML・ローカル完結**  
  環境構築もサーバー送信も不要で `viewer.html` を開くだけ。社外秘の企画書やAIとの試行錯誤データも手元から外に出さず安全に扱える。
* **03. 閲覧〜登壇までシームレス**  
  カスタム `@theme`・Mermaid・数式・SVG の描画に加え、全画面プレゼン・ペン注釈・発表者ノート・相対リンク遷移まで1つで完結。

> AIが「書く速度」を上げ、MF Viewer が「確かめて魅せる体験」をゼロ摩擦にする

<!-- 発表者ノート: Marpは素晴らしいフォーマットですが、毎回コマンドで変換したり外部サービスへアップロードしたりするとAIとの共創テンポが落ちます。ローカル単一HTMLで自動更新・プレゼンまで完結する MF Viewer こそが、AI×Marp 時代の最適な相棒になります。 -->

---

<!-- _class: cols-2 -->
<!-- _header: 4. なぜ MF Viewer なのか -->

## 従来環境 vs MF Viewer と「小さく始める」3ステップ

* **従来の Marp 運用との違い**  
  CLI コマンドでの変換待ちや、外部プレビューサイトへの機密ファイル送信が不要。`viewer.html` 1つで、自動更新から全画面プレゼン・差分確認までローカル完結で回る。
* **既存運用からの段階的移行（3ステップ）**  
  1. **Step 1**：自分用のメモや AI との構成下書きから試す  
  2. **Step 2**：社内定例・勉強会では MF Viewer のまま発表する  
  3. **Step 3**：`.pptx` 納品が必須の社外案件のみ変換を併用する

> すべてを一度に置き換える必要はありません。まずは「社内資料の1本目」から始められます

<!-- 発表者ノート: 既存の PowerPoint 資産や社内規定がある場合でも、まずは社内定例や AI 下書きから小さく取り入れることで無理なく移行できます。 -->

---

<!-- _header: まとめ -->

## このプレゼン自体が「テキスト×AI共創」の証明です

![このプレゼン資料の実測構成データ](./assets/svg_deck_xray.svg)

> テキストで書いて、AIと磨き、ビューアで魅せる — まずは `表示モード ▾ → ⚖️ 比較表示` で今すぐ正本をご覧ください

<!-- 発表者ノート: 本プレゼンのまとめです。いまご覧いただいているこの25枚のスライド自体が、約23KBのMarkdownとテキスト図解・CSSテーマだけで作られています。右上の「表示モード ▾ → ⚖️ 比較表示」を開けば、その場で中身を確かめることができます。 -->

---

<!-- _header: Appendix：補足資料 -->

## 目的別のビジネススライド実例（`samples/slides/`）

### 用途に合わせてそのまま出発点にできる参考サンプル

* **新規事業の企画・ROI試算・ベン図を見たい場合**: [01_企画提案書](./slides/01_企画提案書/01_企画提案書.md)
* **数値実績・達成率比較表・KPI報告を見たい場合**: [02_四半期KPIレビュー](./slides/02_四半期KPIレビュー/02_四半期KPIレビュー.md)
* **マイルストーン・SVGガントチャート・課題管理を見たい場合**: [03_プロジェクト進捗報告](./slides/03_プロジェクト進捗報告/03_プロジェクト進捗報告.md)
* **業務課題の整理・改善施策と効果比較を見たい場合**: [04_DX業務改善提案](./slides/04_DX業務改善提案/04_DX業務改善提案.md)
* **マインドマップや図解中心の勉強会資料を見たい場合**: [05_社内勉強会](./slides/05_社内勉強会/05_社内勉強会.md)

> 補足資料：本編の記法やテーマは、上記サンプルを開いて比較表示ですぐ試せます

<!-- 発表者ノート: 補足資料として、目的別のサンプルスライド集をまとめています。ご自身の業務に近いものを選んでテンプレートの出発点にご活用ください。 -->
