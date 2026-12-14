# Mermaid・SVG 作成ガイド (`diagrams-and-svg.md`)

MF Viewer 上で崩れず・読みやすく・テキスト資産として保守しやすい図解を作るためのルールです。

## 1. Mermaid と SVG の使い分け

| 表現したい内容 | 推奨手段 | 理由 |
| :--- | :--- | :--- |
| 処理フロー・判断分岐・状態遷移 | **Mermaid** (`flowchart`, `stateDiagram-v2`) | ノードと矢印の自動配置で修正が容易 |
| システム間連携・時系列やり取り | **Mermaid** (`sequenceDiagram`) | ライフライン・メッセージの追記が簡単 |
| 工程表・ロードマップ・時系列 | **Mermaid** (`gantt`, `timeline`, `journey`) | 日付・フェーズ変更に強い |
| 定量比較・割合・重なり | **Mermaid** (`pie`, `xychart-beta`, `radar-beta`, `quadrantChart`, `venn-beta`) | 数値変更だけで再描画できる |
| 多層アーキテクチャ・自由配置・概念図 | **SVG** (`./assets/<name>.svg`) | 任意座標・グラデーション・矢印の自由度が高い |
| ゲージ・独自マトリクス・UI モック | **SVG** (`./assets/<name>.svg`) | Mermaid の定型レイアウトを超えた視覚表現が可能 |

## 2. Mermaid 作成ルールと罠の回避

### レイアウトを 16:9 スライドに収めるコツ
- フロー図は原則 **`flowchart LR`**（左→右）を使い、横長のスライド領域を活かす。縦に長くなる `TD` は 4〜5 ステップ以内にとどめる。
- ノード内の文言は短くし、必要なら `<br/>` で 2 行程度に折り返す。
- 1 スライドに複数の図を並べる場合は、テーマに `mermaid-grid` クラスがあれば活用する。

### 既知の構文上の注意点
- **`venn-beta` の予約語衝突**: セット識別子に `Text` を使うと構文エラーになるため、`Doc` や `ItemA` など別の識別子を使う。ラベルは `set Doc["正本テキスト"] :12` のように別名で指定する。
- **ノードラベル内の特殊記号**: `(` `)` `[` `]` `:` を含む文字列は必ずダブルクォートで囲む（例: `A["Phase 1 (PoC)"]`）。
- **シーケンス図のミラーアクター**: スライド縦幅を節約するため、下部アクターを省く `%%{init: {'sequence': {'mirrorActors': false}}}%%` を適宜使う。
- **ガントチャート・タイムラインの軸密度**: 期間が長くラベルが重なる場合は `tickInterval 2week` や `tickInterval 1month` で目盛りを間引く。
- **`mermaid-grid` 内での拡大補正**: `gantt` や `journey` をグリッド内で拡大する場合は、タイトルが上端に詰まらないようテーマ側で `transform-origin` を上端寄りにする。

## 3. SVG ファイルの作成規約

MF Viewer では、スライド原稿への `<svg>` タグ直書きではなく、**独立した `.svg` ファイルとして `./assets/` 配下に保存してリンク参照する方式** を標準とする。

### ファイル配置と埋め込み方
- 保存先: スライドと同じ階層の `./assets/<わかりやすい英数字名>.svg`
- 通常の図として中央配置する場合:
  ```markdown
  ![システム構成図](./assets/architecture.svg)
  ```
- 右側ビジュアル（2カラム）として配置する場合:
  ```markdown
  ![bg right:38%](./assets/proposal_roi.svg)
  ```
- 複数枚を並べる場合（テーマに `svg-grid` がある場合）:
  `<!-- _class: svg-grid -->` を指定し、`![図1](./assets/a.svg)` を 1〜4 枚並べる。

### 崩れない・安全な SVG XML の書き方

1. **ルート `<svg>` 属性を必ず明示する**:
   - `xmlns="http://www.w3.org/2000/svg"`、`viewBox="0 0 W H"`、`width="W"`、`height="H"` を必ず設定する。
   - 理由: `width`/`height` が欠落していると、CSS の Flex/Grid 内で高さ `0px` に潰れる場合がある。
   - 単体配置の標準サイズ目安:
     - 中央配置（横長）: `viewBox="0 0 800 360"`
     - 右側/左側分割背景（`bg right:38%` 等）: スライド基準 `960×540` に対して `background-size: cover` で描画されるため、**必ず分割幅に合わせた縦長比率（例: `38%` なら `viewBox="0 0 365 540"`）** にし、下端 `36px` はページ番号との重複回避余白にする。
2. **フォント指定をクロスプラットフォームにする**:
   - `<text>` や `<style>` の `font-family` は Mac / Windows 両対応のフォールバックを書く:
     ```xml
     font-family="'Segoe UI', 'Hiragino Sans', 'Yu Gothic UI', 'Meiryo', sans-serif"
     ```
   - 外部 Web フォント（`@import` や `<link>`）はオフライン・CSP 環境で遮断されるため使用しない。
3. **文字の位置ズレ・はみ出しを防ぐ**:
   - ボックス中央に文字を置くときは `x` をボックス中心座標にし、`text-anchor="middle"` と `dominant-baseline="central"`（または `dy` 微調整）を指定する。
   - 日本語は 1 文字あたり全角幅（`font-size` と同程度）を見積もり、枠幅に十分な余白（左右各 `12px` 以上）を確保する。
4. **MF Viewer のサニタイズ境界を守る**:
   - `<script>`、`<iframe>`、`<foreignObject>`、`on*` イベント属性、`javascript:` URL、SMIL アニメーション（`<animate>`, `<set>` 等）はサニタイザで除去されるため使わない。
   - 配色は使用中のテーマ CSS（緑系・メタル系・赤系など）のプライマリ／アクセントカラーに揃えるとスライド全体の統一感が出る。
