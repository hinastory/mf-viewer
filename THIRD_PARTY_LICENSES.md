# Third-Party Licenses

MF Viewer (`viewer.html`) には、オフライン動作を実現するために以下のサードパーティ製オープンソースソフトウェア（OSS）がバンドルされています。各ライブラリの著作権およびライセンスはそれぞれの著作者に帰属します。

## バンドルライブラリ一覧

| ライブラリ | バージョン | 用途 | ライセンス | 配布元 |
| :--- | :--- | :--- | :--- | :--- |
| **marked** | 15.0.12 | Markdown パース・HTML 変換 | MIT | https://github.com/markedjs/marked |
| **Papa Parse** | 5.7.1 | CSV / TSV パース | MIT | https://github.com/mholt/PapaParse |
| **Highlight.js** | 11.12.0 | コードブロックのシンタックスハイライト | BSD-3-Clause | https://github.com/highlightjs/highlight.js |
| **GitHub Syntax Dark (Primer)** | 2021-05-15 | Highlight.js 用ダークテーマ CSS | MIT | https://github.com/primer/github-syntax-dark |
| **Mermaid** | 11.17.2 | フローチャート・シーケンス図等の描画 | MIT | https://github.com/mermaid-js/mermaid |
| **MathJax** | 3.2.2 | LaTeX 数式の SVG レンダリング | Apache-2.0 | https://github.com/mathjax/MathJax |

> ※ `dev/libs/git-reader.js` および `dev/libs/server-bridge.js` は MF Viewer 本体の独自コードであり、サードパーティ OSS ではありません。

---

## 各ライブラリの著作権表示・ライセンス情報

### 1. marked (v15.0.12)
- **Copyright**: Copyright (c) 2011-2025, Christopher Jeffrey
- **License**: MIT License (https://opensource.org/licenses/MIT)
- **Repository**: https://github.com/markedjs/marked

### 2. Papa Parse (v5.7.1)
- **Copyright**: Copyright (c) 2015 Matthew Holt
- **License**: MIT License (https://opensource.org/licenses/MIT)
- **Repository**: https://github.com/mholt/PapaParse

### 3. Highlight.js (v11.12.0)
- **Copyright**: Copyright (c) 2006-2026 Josh Goebel <hello@joshgoebel.com> and other contributors
- **License**: BSD 3-Clause License (https://opensource.org/licenses/BSD-3-Clause)
- **Repository**: https://github.com/highlightjs/highlight.js

### 4. GitHub Syntax Dark / Highlight.js GitHub Dark Theme
- **Author / Maintainer**: github.com / @Hirse (Updated: 2021-05-15)
- **License**: MIT License (https://opensource.org/licenses/MIT)
- **Repository**: https://github.com/primer/github-syntax-dark

### 5. Mermaid (v11.17.2)
- **Copyright**: Copyright (c) 2014 - 2022 Knut Sveidqvist
- **License**: MIT License (https://opensource.org/licenses/MIT)
- **Repository**: https://github.com/mermaid-js/mermaid

### 6. MathJax (v3.2.2)
- **Copyright**: Copyright (c) 2009-2022 The MathJax Consortium (bundles `speech-rule-engine` v4.0.6, Apache-2.0)
- **License**: Apache License 2.0 (https://www.apache.org/licenses/LICENSE-2.0)
- **Repository**: https://github.com/mathjax/MathJax
