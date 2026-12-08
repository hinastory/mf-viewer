---
marp: true
theme: organization
paginate: true
header: ""
footer: "© XXX Systems Inc. 2026"
---

<!-- _class: cover -->
<!-- _paginate: false -->

# 生成AI活用による業務プロセス改善提案

2026年 12月 7日<br>業務システム・DX推進グループ

<!-- 発表者ノート: 1枚目（表紙）です。カスタマーサポートおよびバックオフィス部門における、定型レポート作成と一次回答業務のDX・自動化提案をご説明します。 -->

---

<!-- _class: toc -->

## 目次

1. 現状の負荷構造と改善ターゲット選定
2. AIワークフロー構成とセキュリティ設計
3. 効果推移予測と段階的ロールアウト計画

> ※ 本資料に記載の件数・削減時間・予算はDX提案サンプル用の架空データです。  
> ※ すべての自動化フローは「Human-in-the-Loop（人間による最終承認）」を前提に設計しています。

<!-- 発表者ノート: 本日のアジェンダは3部構成です。現状の工数内訳と対象業務の優先度づけ、安全なワークフロー設計、そして月次での削減効果予測をご説明します。 -->

---

<!-- _class: summary -->
<!-- _header: エグゼクティブサマリー -->

### 「Human-in-the-Loop」設計により、一次対応時間を78%短縮

* **現状の課題**: 1件あたり18分のうち、**約67%（12分）が社内規定・過去事例の検索** に消費
* **設計原則**: AIが「調査・要約・下書き」を自動化し、**最終確認と送信は人間が担当**
* **安全性**: 法人向けAPI（学習除外）と個人情報マスキングにより、情報システム基準に準拠

1. 一次対応時間の短縮 **18分 → 4分** 1件あたり -78%削減（検索時間をゼロ化）
2. 月間創出工数 **240時間** 担当者8名の残業削減・コア業務シフトを実現

> Step 1（1月）：社内ITヘルプデスク（月500件規模）での先行パイロット開始を申請

<!-- 発表者ノート: 完全無人化ではなく「AIが8割の下準備を済ませ、人が2割の最終チェックと対話に集中する」設計により、品質とスピードを両立します。 -->

---

<!-- _class: section -->
<!-- _paginate: false -->

## I. 現状の負荷構造と改善ターゲット選定

<!-- 発表者ノート: 第1章では、現場の作業時間の内訳を可視化し、どの業務から優先的にAI化すべきかを整理します。 -->

---

<!-- _header: I. 現状の負荷構造と改善ターゲット選定 -->

## 現状の対応時間内訳：時間の約7割が「検索と転記」

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'fontSize': '18px', 'pie1': '#3b6cb7', 'pie2': '#c0504d', 'pie3': '#8fae4b', 'pie4': '#7c62a1', 'pieStrokeColor': '#ffffff', 'pieStrokeWidth': '3px', 'pieOuterStrokeWidth': '0px', 'pieOpacity': '1', 'pieSectionTextColor': '#ffffff'}}}%%
pie showData
    title 問い合わせ一次対応（平均18分/件）の作業内訳
    "規定・過去事例の検索 (12分)" : 12
    "要約・下書き作成 (4分)" : 4
    "内容確認・送信 (2分)" : 2
```

* 担当者が最も時間を奪われているのは **「答えを探す・まとめる」定型作業（計16分 / 89%）**
* AIによる検索・下書き自動化で、人間は最後の **「確認と顧客への配慮（4分）」** に集中可能

<!-- 発表者ノート: 1件18分の内訳を分解すると、実は12分が検索、4分が文章作成で、顧客と向き合う時間はわずかです。ここをAIで圧縮します。 -->

---

<!-- _header: I. 現状の負荷構造と改善ターゲット選定 -->

## 改善ターゲットの優先度マトリクス

```mermaid
%%{init: {'theme': 'base', 'quadrantChart': {'chartWidth': 780, 'chartHeight': 400, 'titleFontSize': 22, 'quadrantLabelFontSize': 18, 'quadrantTextTopPadding': 14, 'xAxisLabelFontSize': 17, 'yAxisLabelFontSize': 17, 'pointLabelFontSize': 17, 'pointRadius': 8, 'pointTextPadding': 16}, 'themeVariables': {'fontSize': '18px', 'quadrant1Fill': '#dbeafe', 'quadrant2Fill': '#f8fafc', 'quadrant3Fill': '#f1f5f9', 'quadrant4Fill': '#f8fafc', 'quadrant1TextFill': '#0028b8', 'quadrant2TextFill': '#475569', 'quadrant3TextFill': '#64748b', 'quadrant4TextFill': '#1e40af', 'quadrantExternalBorderStrokeFill': '#cbd5e1', 'quadrantInternalBorderStrokeFill': '#cbd5e1', 'quadrantPointFill': '#0028b8', 'quadrantPointTextFill': '#0f172a', 'quadrantTitleFill': '#0028b8', 'quadrantXAxisTextFill': '#334155', 'quadrantYAxisTextFill': '#334155'}}}%%
quadrantChart
    title 導入容易性 × 月間削減効果による対象業務マッピング
    x-axis "導入の容易さ（低）" --> "導入の容易さ（高）"
    y-axis "削減効果（小）" --> "削減効果（大）"
    quadrant-1 "最優先（Step 1-2）"
    quadrant-2 "中長期検討"
    quadrant-3 "対象外"
    quadrant-4 "順次自動化"
    "一次回答下書き": [0.85, 0.88]
    "週次KPI集計": [0.78, 0.72]
    "障害要約": [0.62, 0.65]
    "FAQ更新": [0.72, 0.36]
```

* 右上の第1象限に位置する **「一次回答下書き」と「週次KPI集計」** を最優先ターゲットに設定

<!-- 発表者ノート: 4つの候補業務を「導入のしやすさ」と「削減効果の大きさ」でプロットしました。右上にある一次回答と週次集計から着手します。 -->

---

<!-- _class: section -->
<!-- _paginate: false -->

## II. AIワークフロー構成とセキュリティ設計

<!-- 発表者ノート: 第2章では、具体的なシステム構成と、企業導入において不可欠なセキュリティ・ガバナンス設計をご説明します。 -->

---

<!-- _header: II. AIワークフロー構成とセキュリティ設計 -->

## 導入コンセプトとセキュアAI構成

![bg right:38%](./assets/dx_workflow.svg)

### 「書かせない・漏らさない」3層の安全防波堤

1. **法人API（学習オプトアウト）限定**
   入力データがモデルの再学習に利用されない契約環境のみを使用
2. **PII（個人情報）自動マスキング**
   API送信前に氏名・電話番号・口座番号を自動で匿名化置換
3. **権限継承と監査ログ保存**
   社内IdPと連携し権限外の機密文書は検索除外、全入出力を90日保存

<!-- 発表者ノート: 情報システム部門のセキュリティ基準を満たすため、学習除外・PIIマスキング・権限継承の3つを必須要件として組み込んでいます。 -->

---

<!-- _header: II. AIワークフロー構成とセキュリティ設計 -->

## 業務フロー変革（To-Be シーケンス）

```mermaid
%%{init: {'sequence': {'mirrorActors': false}}}%%
sequenceDiagram
    participant C as 顧客 / 社内依頼者
    participant AI as AIワークフロー基盤
    participant KB as 社内マニュアル (MD/CSV)
    participant Staff as サポート担当者

    C->>AI: 問い合わせ受信（PII自動マスク）
    AI->>KB: 権限範囲内で関連規定・過去事例を検索
    AI-->>Staff: 要約＋回答案＋参照元リンクを提示
    Staff->>Staff: 内容確認・表現の微調整（約4分）
    Staff-->>C: 正式回答を送信
```

* **根拠リンクの併記**: 参照した社内マニュアルの見出しを同時提示し、ハルシネーションを即検知

<!-- 発表者ノート: 担当者はAIが提示した「要約・回答案・根拠リンク」の3点セットを確認し、必要に応じて微調整するだけで送信できます。 -->

---

<!-- _class: section -->
<!-- _paginate: false -->

## III. 効果推移予測と段階的ロールアウト計画

<!-- 発表者ノート: 第3章では、来年1月からの段階導入に伴う作業時間の推移予測と、本日のご承認事項をご説明します。 -->

---

<!-- _header: III. 効果推移予測と段階的ロールアウト計画 -->

## 月間定型作業時間の削減推移と導入ステップ

```mermaid
%%{init: {'theme': 'base', 'xyChart': {'width': 820, 'height': 340, 'titleFontSize': 22, 'yAxis': {'titlePadding': 16, 'labelPadding': 8, 'titleFontSize': 16, 'labelFontSize': 15}, 'xAxis': {'labelPadding': 8, 'labelFontSize': 15}}, 'themeVariables': {'fontSize': '18px', 'xyChart': {'backgroundColor': 'transparent', 'titleColor': '#0028b8', 'xAxisLabelColor': '#1e293b', 'yAxisLabelColor': '#1e293b', 'plotColorPalette': '#0028b8, #10b981'}}}}%%
xychart-beta
    title "対象業務の月間作業時間推移（時間）"
    x-axis ["12月 (現状)", "1月 (社内検証)", "2月 (精度改善)", "3月 (本番展開)"]
    y-axis "月間作業時間 (h)" 0 --> 350
    bar [310, 220, 130, 70]
    line [310, 220, 130, 70]
```

* **段階展開**: 1月は社内ヘルプデスク（月500件）で検証し、正答率90%確認後に3月から顧客窓口へ展開

> 本日のご承認事項：1月からの社内ヘルプデスク先行パイロット（予算80万円）の開始

<!-- 発表者ノート: 1月の社内パイロットから段階的に適用範囲を広げ、3月の本格稼働時には月間310時間かかっていた定型作業を70時間まで圧縮する計画です。ご承認のほどよろしくお願いいたします。 -->
