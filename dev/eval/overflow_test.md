---
marp: true
theme: organization-green
paginate: true
footer: "MF Viewer — Overflow Check Sample (Temporary)"
---

<!-- _class: cover -->
<!-- _paginate: false -->

# はみ出し検知 確認用サンプル

通常・縦はみ出し・横はみ出しの動作確認用（確認後に削除予定）

---

<!-- _header: 1. 正常スライド -->

## 問題なく収まっているスライド

* 16:9（960×540）の枠内に余裕をもって収まっている状態です。
* 右上の `⚠ はみ出し` バッジや下端ハイライト、アウトラインの `⚠` は表示されません。

> 正常系：はみ出しなし

---

<!-- _header: 2. 縦はみ出し（テキスト・箇条書き） -->

## 縦方向にはみ出しているスライド（テキスト過多）

* 項目 1：長めの説明テキストを入れて縦方向の高さを意図的に超過させています。
* 項目 2：通常表示では右上に `⚠ はみ出し (+〇〇px)` が表示され、下端に薄いアンバーのグラデーションが出ます。
* 項目 3：左アウトラインのサムネイル右上にも `⚠` バッジが付きます。
* 項目 4：上部サブバーの `⚠ ○枚はみ出し` をクリックすると該当スライドへ順番に移動できます。
* 項目 5：さらに縦スペースを消費するための追加行です。
* 項目 6：さらに縦スペースを消費するための追加行です。
* 項目 7：さらに縦スペースを消費するための追加行です。
* 項目 8：ここまで入ると 540px に近づきます。
* 項目 9：さらに縦スペースを消費するための追加行です（ここで確実に溢れさせます）。
* 項目 10：さらに縦スペースを消費するための追加行です。
* 項目 11：さらに縦スペースを消費するための追加行です。
* 項目 12：ここまで入ると確実に 540px を超えて縦スクロールバーと警告バッジが出ます。

> 縦はみ出しテスト：この下の部分が枠外に溢れています

---

<!-- _header: 3. 縦はみ出し（表） -->

## 縦方向にはみ出しているスライド（表）

| No | 項目 | 内容説明 | 備考 |
| :--- | :--- | :--- | :--- |
| 1 | テスト行 A | テーブル行数が多すぎてスライド高さを超えるケース | 縦超過 |
| 2 | テスト行 B | テーブル行数が多すぎてスライド高さを超えるケース | 縦超過 |
| 3 | テスト行 C | テーブル行数が多すぎてスライド高さを超えるケース | 縦超過 |
| 4 | テスト行 D | テーブル行数が多すぎてスライド高さを超えるケース | 縦超過 |
| 5 | テスト行 E | テーブル行数が多すぎてスライド高さを超えるケース | 縦超過 |
| 6 | テスト行 F | テーブル行数が多すぎてスライド高さを超えるケース | 縦超過 |
| 7 | テスト行 G | テーブル行数が多すぎてスライド高さを超えるケース | 縦超過 |
| 8 | テスト行 H | テーブル行数が多すぎてスライド高さを超えるケース | 縦超過 |
| 9 | テスト行 I | テーブル行数が多すぎてスライド高さを超えるケース | 縦超過 |
| 10 | テスト行 J | テーブル行数が多すぎてスライド高さを超えるケース | 縦超過 |

> 表の縦はみ出しテスト

---

<!-- _header: 4. 横はみ出し -->

## 横方向にはみ出しているスライド

列が多すぎる表など、要素自体がスライドの横幅（960px）を超えてはみ出す場合のテストです。

| 列1 | 列2 | 列3 | 列4 | 列5 | 列6 | 列7 | 列8 | 列9 | 列10 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| LongUnbreakableToken_0001 | LongUnbreakableToken_0002 | LongUnbreakableToken_0003 | LongUnbreakableToken_0004 | LongUnbreakableToken_0005 | LongUnbreakableToken_0006 | LongUnbreakableToken_0007 | LongUnbreakableToken_0008 | LongUnbreakableToken_0009 | LongUnbreakableToken_0010 |

> 横はみ出しテスト：`⚠ はみ出し (横+〇〇px)` と表示されます

---

<!-- _header: 5. 縦・横 両方はみ出し -->

## 縦・横の両方にはみ出しているスライド

列数と行数の両方がスライド枠（960×540）を超える場合のテストです。

| 列1 | 列2 | 列3 | 列4 | 列5 | 列6 | 列7 | 列8 | 列9 | 列10 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| LongToken_01_A | LongToken_02_A | LongToken_03_A | LongToken_04_A | LongToken_05_A | LongToken_06_A | LongToken_07_A | LongToken_08_A | LongToken_09_A | LongToken_10_A |
| LongToken_01_B | LongToken_02_B | LongToken_03_B | LongToken_04_B | LongToken_05_B | LongToken_06_B | LongToken_07_B | LongToken_08_B | LongToken_09_B | LongToken_10_B |
| LongToken_01_C | LongToken_02_C | LongToken_03_C | LongToken_04_C | LongToken_05_C | LongToken_06_C | LongToken_07_C | LongToken_08_C | LongToken_09_C | LongToken_10_C |
| LongToken_01_D | LongToken_02_D | LongToken_03_D | LongToken_04_D | LongToken_05_D | LongToken_06_D | LongToken_07_D | LongToken_08_D | LongToken_09_D | LongToken_10_D |
| LongToken_01_E | LongToken_02_E | LongToken_03_E | LongToken_04_E | LongToken_05_E | LongToken_06_E | LongToken_07_E | LongToken_08_E | LongToken_09_E | LongToken_10_E |
| LongToken_01_F | LongToken_02_F | LongToken_03_F | LongToken_04_F | LongToken_05_F | LongToken_06_F | LongToken_07_F | LongToken_08_F | LongToken_09_F | LongToken_10_F |
| LongToken_01_G | LongToken_02_G | LongToken_03_G | LongToken_04_G | LongToken_05_G | LongToken_06_G | LongToken_07_G | LongToken_08_G | LongToken_09_G | LongToken_10_G |
| LongToken_01_H | LongToken_02_H | LongToken_03_H | LongToken_04_H | LongToken_05_H | LongToken_06_H | LongToken_07_H | LongToken_08_H | LongToken_09_H | LongToken_10_H |
| LongToken_01_I | LongToken_02_I | LongToken_03_I | LongToken_04_I | LongToken_05_I | LongToken_06_I | LongToken_07_I | LongToken_08_I | LongToken_09_I | LongToken_10_I |
| LongToken_01_J | LongToken_02_J | LongToken_03_J | LongToken_04_J | LongToken_05_J | LongToken_06_J | LongToken_07_J | LongToken_08_J | LongToken_09_J | LongToken_10_J |

> 縦・横はみ出しテスト：`⚠ はみ出し (縦+〇〇px / 横+〇〇px)` と表示されます
