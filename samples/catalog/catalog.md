---
css: ./catalog.css
print_header: false
---

::: {.hero-banner}
LUMINA EDGE AI SOLUTIONS — 2027 PRODUCT CATALOG {.hero-eyebrow}

# LUMINA Edge AI Series 2027

工場・物流・店舗の現場映像を、クラウドに送らずその場でリアルタイム解析する産業用エッジ AI アプライアンス総合カタログ
:::

現場のカメラやセンサー映像を **15ms 未満** の超低遅延で推論し、異常検知・外観検査・人流解析をオンプレミスで完結させる次世代エッジ AI プラットフォームです。 {.lead}

::: {.kpi-grid}
::: {.kpi-card}
**&lt; 15ms**
推論レイテンシ（4K@30fps）
:::
::: {.kpi-card}
**98% 削減**
クラウド通信帯域コスト
:::
::: {.kpi-card}
**3年間保証**
24時間365日連続稼働対応
:::
:::

## 1. 製品ラインナップ概要 {.section-title #lineup}

用途規模に合わせて選べる 3 モデルを展開しています。全モデルに推論エンジン **LuminaOS 4.2** を標準搭載し、モデル入れ替えもブラウザからワンクリックで完結します。

![LUMINA Edge AI Series ラインナップ](./assets/lumina_lineup.svg){width=94% .center #fig-lineup}

> [!TIP]
> 初期検証や PoC には **Lumina-M4** [推奨]{.badge-rec} が最も選ばれています。PoE+ 4ポートを本体に内蔵しているため、既存の IP カメラを LAN ケーブル 1 本でそのまま接続できます。

::: {.page-break}
:::

## 2. モデル別仕様・比較表 {.section-title #specs}

::: {.spec-grid}
::: {.spec-card}
### Lumina-S1 [COMPACT]{.badge-spec}

小規模ライン・店舗バックヤード向けのファンレス静音モデル。DIN レール・VESA マウント対応で既設盤内にも収まります。

* **AI 演算性能**: 40 TOPS（INT8）
* **対応カメラ**: 最大 2ch（1GbE × 2）
* **耐環境**: ファンレス / 動作温度 -10〜55℃
* **標準価格**: **¥98,000**（税別）
:::

::: {.spec-card}
### Lumina-M4 [推奨]{.badge-rec} [NEW]{.badge-new}

PoE+ スイッチと高速 NVMe を一体化した中核モデル。外観検査と安全監視の同時実行に対応します。

* **AI 演算性能**: 120 TOPS（INT8）
* **対応カメラ**: 最大 8ch（PoE+ × 4ch 内蔵）
* **耐環境**: [IP40]{.badge-spec} 防塵筐体 / -10〜50℃
* **標準価格**: **¥248,000**（税別）
:::
:::

### 全モデル主要スペック比較

| 比較項目 | Lumina-S1 | Lumina-M4 [推奨]{.badge-rec} | Lumina-X8 |
| :--- | :--- | :--- | :--- |
| **AI 演算性能 (INT8)** | 40 TOPS | 120 TOPS | **320 TOPS** |
| **同時映像解析数 (1080p)** | 最大 2 ch | 最大 8 ch | **最大 24 ch** |
| **メモリ / ストレージ** | 16 GB / 256 GB NVMe | 32 GB / 1 TB NVMe | **64 GB / 2 TB RAID1** |
| **ネットワーク** | 1GbE × 2 | 2.5GbE × 2 + PoE+ × 4 | **10GbE SFP+ × 2 + 2.5GbE × 2** |
| **電源仕様** | DC 12-24V (30W) | AC 100-240V (90W) | **冗長電源 250W** |
| **標準価格（税別）** | ¥98,000 | ¥248,000 | ¥680,000 |

> [!NOTE]
> 全モデルとも **ONNX / TensorRT / OpenVINO** 形式の学習済みモデルをそのままインポート可能です。専用クラウド契約や推論従量課金は一切不要です。

::: {.page-break}
:::

## 3. システム構成と導入フロー {.section-title #architecture}

既存のネットワークカメラや PLC と直結し、推論結果のメタデータ（軽量 JSON）のみを上位システムへ連携します。

![システム連携アーキテクチャ](./assets/lumina_arch.svg){width=94% .center #fig-arch}

### 導入から本稼働までの標準ステップ

```mermaid
flowchart LR
    A["1. 現場ヒアリング<br/>カメラ台数・検知対象の確認"] --> B["2. 検証機貸出 (2週間)<br/>実映像での精度評価"]
    B --> C["3. モデル最適化<br/>量子化・しきい値調整"]
    C --> D["4. 本番配備<br/>既存PLC / MES連携"]
```

> [!WARNING]
> **設置時のご注意**：**Lumina-X8** は高出力モデルのため、密閉型制御盤内に設置する場合は盤内温度が 45℃ を超えないよう換気ファンを併用してください。

> [!IMPORTANT]
> **セキュリティ要件について**：工場内閉域網での運用を前提に、出荷時設定で外部インターネット接続は無効化されています。ファームウェア更新もローカル USB または社内リポジトリ経由で実施可能です。

::: {.catalog-footer-note}
**お問い合わせ・デモ機貸出のお申し込み**（架空サンプル）  
株式会社ルミナ・エッジシステムズ 法人ソリューション営業部 / `sales@lumina-edge.example.jp`  
※ 本カタログは MF Viewer の Markdown スタイル拡張（`css:`・Alerts・Fenced Divs・属性拡張・`.page-break`）確認用の架空サンプルです。
:::
