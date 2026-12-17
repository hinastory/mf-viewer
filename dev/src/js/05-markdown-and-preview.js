  /**
   * 05-markdown-and-preview.js — Markdown/Marpパース・拡張レンダリング、Mermaid/MathJax確定処理、リンク簡易プレビューモーダル
   * 依存: 01-core-state.js, 02-presentation-and-print.js, 03-modals-and-dnd.js, 06-outline-and-marp.js
   */
  // --- Markdown & Marp Renderer ---
  function parseFrontmatter(text) {
    const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
    if (!m) return { meta: {}, body: text };
    const meta = {};
    const lines = m[1].split(/\r?\n/);
    let currentKey = null;
    let blockLines = [];
    for (const line of lines) {
      if (currentKey && (/^\s+/.test(line) || line.trim() === '')) {
        blockLines.push(line);
        continue;
      } else if (currentKey) {
        meta[currentKey] = blockLines.join('\n').replace(/^ {2}/gm, '');
        currentKey = null;
        blockLines = [];
      }
      const kv = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
      if (kv) {
        const k = kv[1];
        const v = kv[2].trim();
        if (v === '|' || v === '>') {
          currentKey = k;
        } else {
          meta[k] = v.replace(/^['"]|['"]$/g, '');
        }
      }
    }
    if (currentKey) meta[currentKey] = blockLines.join('\n').replace(/^ {2}/gm, '');
    return { meta, body: m[2] };
  }

  function rescueCjkBold(text) {
    const openPunctRe = /^[「『（【《〈〔“‘"'(\[]/;
    const closePunctRe = /[」』）】》〉〕”’"')\]、。！？]$/;
    const cjkOrWordRe = /[\p{L}\p{N}_]/u;
    return text.replace(/(?<![\\*])\*\*([^\n*](?:[^\n]*?[^\n*])?)\*\*(?!\*)/g, (full, inner, offset, src) => {
      if (inner.includes('**') || /^\s|\s$/.test(inner)) return full;
      const prevCh = offset > 0 ? src[offset - 1] : '';
      const afterIdx = offset + full.length;
      const nextCh = afterIdx < src.length ? src[afterIdx] : '';
      const openBroken = openPunctRe.test(inner) && !!prevCh && cjkOrWordRe.test(prevCh);
      const closeBroken = closePunctRe.test(inner) && !!nextCh && cjkOrWordRe.test(nextCh);
      if (!openBroken && !closeBroken) return full;
      return `<strong>${inner}</strong>`;
    });
  }

  function protectMathAndMermaid(mdText) {
    const mathTokens = [];
    const codeTokens = [];
    // 1. Protect fenced code blocks (CommonMark-compliant: start of line with 0-3 spaces)
    const lines = String(mdText || '').split(/\r?\n/);
    const outLines = [];
    let fenceChar = '';
    let fenceLen = 0;
    let fenceBuf = [];
    for (const line of lines) {
      const m = line.match(/^[ \t]{0,3}(`{3,}|~{3,})(.*)$/);
      if (!fenceChar) {
        if (m && !(m[1][0] === '`' && m[2].includes('`'))) {
          fenceChar = m[1][0];
          fenceLen = m[1].length;
          fenceBuf = [line];
          continue;
        }
        outLines.push(line);
      } else {
        fenceBuf.push(line);
        if (m && m[1][0] === fenceChar && m[1].length >= fenceLen && m[2].trim() === '') {
          const id = `@@CODE_${codeTokens.length}@@`;
          codeTokens.push(fenceBuf.join('\n'));
          outLines.push(id);
          fenceChar = '';
          fenceLen = 0;
          fenceBuf = [];
        }
      }
    }
    if (fenceChar && fenceBuf.length) {
      const id = `@@CODE_${codeTokens.length}@@`;
      codeTokens.push(fenceBuf.join('\n'));
      outLines.push(id);
    }

    // 2. Protect inline code spans (exact backtick-run length matching per CommonMark)
    const protectInlineCodeInLine = (line) => {
      if (!line.includes('`')) return line;
      let res = '';
      let i = 0;
      while (i < line.length) {
        if (line[i] !== '`') {
          res += line[i++];
          continue;
        }
        let openLen = 0;
        while (i + openLen < line.length && line[i + openLen] === '`') openLen++;
        let j = i + openLen;
        let closeStart = -1;
        while (j < line.length) {
          if (line[j] !== '`') {
            j++;
            continue;
          }
          let closeLen = 0;
          while (j + closeLen < line.length && line[j + closeLen] === '`') closeLen++;
          if (closeLen === openLen) {
            closeStart = j;
            break;
          }
          j += closeLen;
        }
        if (closeStart >= 0) {
          const id = `@@CODE_${codeTokens.length}@@`;
          codeTokens.push(line.slice(i, closeStart + openLen));
          res += id;
          i = closeStart + openLen;
        } else {
          res += line.slice(i, i + openLen);
          i += openLen;
        }
      }
      return res;
    };

    let tmp = outLines.map(line => (/^@@CODE_\d+@@$/.test(line) ? line : protectInlineCodeInLine(line))).join('\n');
    // Protect display math $$...$$ and \[...\]
    tmp = tmp.replace(/\$\$([\s\S]+?)\$\$/g, (m) => {
      const id = `@@MATH_${mathTokens.length}@@`;
      mathTokens.push(m);
      return id;
    });
    tmp = tmp.replace(/\\\[([\s\S]+?)\\\]/g, (m) => {
      const id = `@@MATH_${mathTokens.length}@@`;
      mathTokens.push(m);
      return id;
    });
    // Protect inline math $...$ and \(...\)
    tmp = tmp.replace(/\$([^\n$]+?)\$/g, (m) => {
      const id = `@@MATH_${mathTokens.length}@@`;
      mathTokens.push(m);
      return id;
    });
    tmp = tmp.replace(/\\\(([^\n]+?)\\\)/g, (m) => {
      const id = `@@MATH_${mathTokens.length}@@`;
      mathTokens.push(m);
      return id;
    });
    // Rescue CJK punctuation-adjacent **...** bold before restoring code blocks
    tmp = rescueCjkBold(tmp);
    // Restore code tokens
    tmp = tmp.replace(/@@CODE_(\d+)@@/g, (_, i) => codeTokens[Number(i)]);
    return { text: tmp, mathTokens };
  }

  const MD_ALERT_DEFS = {
    note: { label: 'Note', icon: 'ℹ️' },
    info: { label: 'Info', icon: 'ℹ️', alertClass: 'note' },
    tip: { label: 'Tip', icon: '💡' },
    important: { label: 'Important', icon: '❗' },
    warning: { label: 'Warning', icon: '⚠️' },
    caution: { label: 'Caution', icon: '🛑' }
  };

  function parseMarkdownAttrList(attrStr) {
    const classes = [];
    let id = '';
    const styles = [];
    const tokenRe = /#([a-zA-Z0-9_-]+)|\.([a-zA-Z0-9_-]+)|(width|height)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s"'}]+))/gi;
    let m;
    while ((m = tokenRe.exec(attrStr)) !== null) {
      if (m[1]) id = m[1];
      else if (m[2]) classes.push(m[2]);
      else if (m[3]) {
        const prop = m[3].toLowerCase();
        const rawVal = (m[4] || m[5] || m[6] || '').trim();
        if (/^\d+(?:\.\d+)?(?:px|%|em|rem|vw|vh|cm|mm|in|pt)?$/i.test(rawVal)) {
          const val = /^\d+(?:\.\d+)?$/.test(rawVal) ? `${rawVal}px` : rawVal;
          styles.push(`${prop}:${val}`);
        }
      }
    }
    return { id, classes, styles };
  }

  function applyMarkdownAttrsToEl(targetEl, attrs) {
    if (!targetEl || !attrs) return;
    if (attrs.id) targetEl.id = attrs.id;
    if (attrs.classes && attrs.classes.length) {
      attrs.classes.forEach(c => targetEl.classList.add(c));
    }
    if (attrs.styles && attrs.styles.length) {
      const prev = (targetEl.getAttribute('style') || '').trim();
      const sep = prev && !prev.endsWith(';') ? ';' : '';
      targetEl.setAttribute('style', `${prev}${sep}${attrs.styles.join(';')};`);
    }
  }

  function preprocessFencedDivs(md) {
    const lines = md.split(/\r?\n/);
    const out = [];
    const stack = [];
    let fenceChar = '';
    let fenceLen = 0;
    for (const line of lines) {
      const fenceMatch = line.match(/^\s{0,3}(`{3,}|~{3,})(.*)$/);
      if (fenceMatch) {
        const fc = fenceMatch[1][0];
        const fl = fenceMatch[1].length;
        if (!fenceChar) {
          fenceChar = fc;
          fenceLen = fl;
        } else if (fc === fenceChar && fl >= fenceLen && fenceMatch[2].trim() === '') {
          fenceChar = '';
          fenceLen = 0;
        }
        out.push(line);
        continue;
      }
      if (fenceChar) {
        out.push(line);
        continue;
      }
      const closeMatch = line.match(/^\s{0,3}:::\s*$/);
      if (closeMatch && stack.length > 0) {
        const top = stack.pop();
        out.push('');
        out.push(top.isAlert ? '</div></div>' : '</div>');
        out.push('');
        continue;
      }
      const openMatch = line.match(/^\s{0,3}:::+\s*(.+?)\s*$/);
      if (openMatch) {
        const spec = openMatch[1].trim();
        const alertMatch = spec.match(/^(note|info|tip|important|warning|caution)(?:\s+(.*))?$/i);
        if (alertMatch) {
          const key = alertMatch[1].toLowerCase();
          const def = MD_ALERT_DEFS[key];
          const kind = def.alertClass || key;
          const titleText = (alertMatch[2] || '').trim() || def.label;
          stack.push({ isAlert: true });
          out.push(`<div class="md-alert md-alert-${kind}">`);
          out.push(`<div class="md-alert-title">${def.icon} ${escapeHtml(titleText)}</div>`);
          out.push('<div class="md-alert-body">');
          out.push('');
          continue;
        }
        let attrs;
        if (spec.startsWith('{') && spec.endsWith('}')) {
          attrs = parseMarkdownAttrList(spec.slice(1, -1));
        } else {
          const cls = spec.split(/\s+/).map(s => s.replace(/^\./, '')).filter(s => /^[a-zA-Z0-9_-]+$/.test(s));
          attrs = { id: '', classes: cls, styles: [] };
        }
        const idAttr = attrs.id ? ` id="${escapeHtml(attrs.id)}"` : '';
        const clsAttr = attrs.classes.length ? ` class="${escapeHtml(attrs.classes.join(' '))}"` : '';
        stack.push({ isAlert: false });
        out.push(`<div${idAttr}${clsAttr}>`);
        out.push('');
        continue;
      }
      out.push(line);
    }
    while (stack.length > 0) {
      const top = stack.pop();
      out.push('');
      out.push(top.isAlert ? '</div></div>' : '</div>');
    }
    return out.join('\n');
  }

  function enhanceRenderedMarkdownHtml(html) {
    const tmp = document.createElement('div');
    tmp.innerHTML = html;

    // 1. GitHub Alerts: > [!NOTE], [!TIP], [!IMPORTANT], [!WARNING], [!CAUTION]
    tmp.querySelectorAll('blockquote').forEach(bq => {
      const firstP = bq.querySelector(':scope > p:first-child');
      if (!firstP) return;
      const m = firstP.innerHTML.match(/^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:\s*<br\s*\/?>|\r?\n|\s+|$)([\s\S]*)$/i);
      if (!m) return;
      const key = m[1].toLowerCase();
      const def = MD_ALERT_DEFS[key];
      if (!def) return;
      const restHtml = (m[2] || '').trim();
      if (restHtml) firstP.innerHTML = restHtml;
      else firstP.remove();
      const wrap = document.createElement('div');
      wrap.className = `md-alert md-alert-${def.alertClass || key}`;
      const titleEl = document.createElement('div');
      titleEl.className = 'md-alert-title';
      titleEl.textContent = `${def.icon} ${def.label}`;
      const bodyEl = document.createElement('div');
      bodyEl.className = 'md-alert-body';
      while (bq.firstChild) bodyEl.appendChild(bq.firstChild);
      wrap.append(titleEl, bodyEl);
      bq.replaceWith(wrap);
    });

    // 2. Pandoc-style image attributes: ![alt](url){width=60% .center}
    tmp.querySelectorAll('img').forEach(img => {
      const next = img.nextSibling;
      if (!next || next.nodeType !== Node.TEXT_NODE) return;
      const m = next.nodeValue.match(/^\s*\{([^}\n]+)\}(.*)$/);
      if (!m) return;
      const attrs = parseMarkdownAttrList(m[1]);
      if (!attrs.id && !attrs.classes.length && !attrs.styles.length) return;
      applyMarkdownAttrsToEl(img, attrs);
      next.nodeValue = m[2];
    });

    // 3. Heading & paragraph trailing attributes: ## Title {.highlight #sec1}
    tmp.querySelectorAll('h1, h2, h3, h4, h5, h6, p').forEach(node => {
      const last = node.lastChild;
      if (!last || last.nodeType !== Node.TEXT_NODE) return;
      const m = last.nodeValue.match(/^(.*?)\s+\{([^}\n]+)\}\s*$/);
      if (!m) return;
      const attrs = parseMarkdownAttrList(m[2]);
      if (!attrs.id && !attrs.classes.length) return;
      applyMarkdownAttrsToEl(node, attrs);
      last.nodeValue = m[1];
    });

    // 4. Inline bracketed spans: [text]{.class #id}
    const walker = document.createTreeWalker(tmp, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    let tn;
    while ((tn = walker.nextNode())) {
      if (!tn.nodeValue || !tn.nodeValue.includes(']{')) continue;
      if (tn.parentElement && tn.parentElement.closest('code, pre, script, style')) continue;
      textNodes.push(tn);
    }
    textNodes.forEach(node => {
      const val = node.nodeValue;
      const re = /\[([^\[\]\n]+)\]\{([.#a-zA-Z0-9_\s-]+)\}/g;
      let match;
      let lastIdx = 0;
      const frag = document.createDocumentFragment();
      let changed = false;
      while ((match = re.exec(val)) !== null) {
        const attrs = parseMarkdownAttrList(match[2]);
        if (!attrs.id && !attrs.classes.length) continue;
        changed = true;
        if (match.index > lastIdx) {
          frag.appendChild(document.createTextNode(val.slice(lastIdx, match.index)));
        }
        const span = document.createElement('span');
        span.textContent = match[1];
        applyMarkdownAttrsToEl(span, attrs);
        frag.appendChild(span);
        lastIdx = re.lastIndex;
      }
      if (changed) {
        if (lastIdx < val.length) frag.appendChild(document.createTextNode(val.slice(lastIdx)));
        node.parentNode.replaceChild(frag, node);
      }
    });

    return tmp.innerHTML;
  }

  async function loadDocumentCssFiles(cssMeta, baseFilePath) {
    if (!cssMeta) return '';
    const rawItems = String(cssMeta)
      .split(/\r?\n|,/)
      .map(s => s.trim().replace(/^[-*]\s*/, '').replace(/^["']|["']$/g, '').trim())
      .filter(Boolean);
    if (!rawItems.length) return '';
    let result = '';
    for (const item of rawItems) {
      const { resolved } = resolveLinkTarget(item, baseFilePath || '');
      let entry = resolved ? state.files.get(resolved) : null;
      if (!entry) {
        const targetName = item.split('/').pop().toLowerCase();
        for (const [k, info] of state.files.entries()) {
          if (info.ext === 'css' && k.split('/').pop().toLowerCase() === targetName) {
            entry = info;
            break;
          }
        }
      }
      if (entry && entry.file) {
        try {
          const text = await entry.file.text();
          if (text) result += (result ? '\n' : '') + text;
        } catch (_) {}
      }
    }
    return result;
  }

  function sanitizeCssText(cssText) {
    if (!cssText) return '';
    let out = String(cssText);
    out = out.replace(/@import\s+(?:url\([^)]*\)|['"][^'"]*['"])[^;]*;?/gi, '');
    out = out.replace(/expression\s*\([^)]*\)/gi, 'none');
    out = out.replace(/-moz-binding\s*:[^;}\n]+;?/gi, '');
    out = out.replace(/url\s*\(\s*['"]?\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^)]*\)/gi, 'none');
    out = out.replace(/position\s*:\s*fixed\b/gi, 'position: absolute');
    return out;
  }

  function scopeDocumentCss(cssText, scopeSelector = '.md-body') {
    if (!cssText) return '';
    const sanitized = sanitizeCssText(cssText);
    const trimmed = sanitized.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith(`@scope (${scopeSelector})`)) return trimmed;
    let normalized = trimmed.replace(/(^|[,}\s])(html|body|:root)(?=[\s,{:.\[#>+~)]|$)/gi, '$1:scope');
    const targetRootMatch = String(scopeSelector).trim().match(/(\.[a-zA-Z0-9_-]+)$/);
    if (targetRootMatch) {
      const escapedRoot = targetRootMatch[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rootRe = new RegExp(`(^|[,}\\s])${escapedRoot}(?=[\\s,{:.\\[#>+~)]|$)`, 'g');
      normalized = normalized.replace(rootRe, '$1:scope');
    }
    return `@scope (${scopeSelector}) {\n${normalized}\n}`;
  }

  function isSafeSanitizedUrl(rawUrl, tagName, attrName) {
    const cleaned = String(rawUrl || '').replace(/[\u0000-\u0020]+/g, '').trim();
    if (!cleaned) return true;
    if (/^(javascript|vbscript):/i.test(cleaned)) return false;
    if (/^data:/i.test(cleaned)) {
      if (tagName === 'img' && attrName === 'src') {
        return /^data:image\/(?:png|jpe?g|gif|webp|avif|bmp|ico);/i.test(cleaned);
      }
      return false;
    }
    return true;
  }

  function sanitizeRenderedHtml(rawHtml) {
    if (!rawHtml) return '';
    const parser = new DOMParser();
    const doc = parser.parseFromString(String(rawHtml), 'text/html');
    const blockedTags = 'script, iframe, object, embed, applet, frame, frameset, base, meta, link, style, form, button, textarea, select, option, noscript, template, foreignobject, animate, animatemotion, animatetransform, set';
    doc.body.querySelectorAll(blockedTags).forEach(node => node.remove());
    // GFM タスクリストの読み取り専用チェックボックス（type="checkbox" かつ disabled）のみ許可し、その他の <input> と不要属性を除去する
    doc.body.querySelectorAll('input').forEach(node => {
      const type = (node.getAttribute('type') || '').toLowerCase();
      if (type !== 'checkbox' || !node.hasAttribute('disabled')) {
        node.remove();
        return;
      }
      const isChecked = node.hasAttribute('checked');
      Array.from(node.attributes).forEach(attr => node.removeAttribute(attr.name));
      node.setAttribute('type', 'checkbox');
      node.setAttribute('disabled', '');
      if (isChecked) node.setAttribute('checked', '');
    });

    const urlAttrs = new Set(['href', 'src', 'xlink:href', 'action', 'poster', 'data', 'cite', 'background']);
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_ELEMENT);
    const elements = [];
    let cur;
    while ((cur = walker.nextNode())) elements.push(cur);

    for (const elem of elements) {
      const tag = (elem.tagName || '').toLowerCase();
      const attrs = Array.from(elem.attributes || []);
      for (const attr of attrs) {
        const name = attr.name.toLowerCase();
        const val = attr.value || '';
        if (name.startsWith('on') || name === 'srcdoc' || name === 'formaction' || name === 'ping' || name === 'attributionsrc') {
          elem.removeAttribute(attr.name);
          continue;
        }
        if ((name === 'srcset' || name === 'imagesrcset') && /(?:javascript|vbscript|data:(?!image\/(?:png|jpe?g|gif|webp|avif|bmp|ico);))/i.test(val.replace(/[\u0000-\u0020]+/g, ''))) {
          elem.removeAttribute(attr.name);
          continue;
        }
        if (urlAttrs.has(name) && !isSafeSanitizedUrl(val, tag, name)) {
          elem.removeAttribute(attr.name);
          continue;
        }
        if (name === 'style') {
          const low = val.replace(/\/\*[\s\S]*?\*\//g, '').toLowerCase();
          if (/expression\s*\(|javascript:|vbscript:|-moz-binding|url\s*\(\s*['"]?\s*(?:javascript|vbscript|data:text\/html)/i.test(low)) {
            elem.removeAttribute(attr.name);
          } else if (/position\s*:\s*fixed\b/i.test(low)) {
            elem.setAttribute(attr.name, val.replace(/position\s*:\s*fixed\b/gi, 'position: absolute'));
          }
        }
      }
    }
    return doc.body.innerHTML;
  }

  function renderMdToHtml(mdRaw, filePath) {
    const withDivs = preprocessFencedDivs(mdRaw);
    const { text, mathTokens } = protectMathAndMermaid(withDivs);
    const renderer = new marked.Renderer();
    const origCode = renderer.code.bind(renderer);
    renderer.code = function(code, infostring, escaped) {
      // marked v12+ passes object { text, lang } or (code, lang)
      let rawCode = typeof code === 'object' ? code.text : code;
      let lang = typeof code === 'object' ? (code.lang || '') : (infostring || '');
      if (lang.trim().toLowerCase() === 'mermaid') {
        return `<div class="mermaid-wrap"><div class="mermaid">${escapeHtml(rawCode)}</div></div>`;
      }
      const html = origCode(code, infostring, escaped);
      const cleanLang = lang.trim().split(/\s+/)[0];
      if (cleanLang) {
        return html.replace(/^<pre>/, `<pre class="has-lang" data-lang="${escapeHtml(cleanLang)}">`);
      }
      return html;
    };
    renderer.image = function(href, title, text) {
      let url = typeof href === 'object' ? href.href : href;
      let alt = typeof href === 'object' ? (href.text || '') : (text || '');
      const resolved = resolveAssetUrl(url, filePath);
      let style = '';
      const wMatch = alt.match(/\bw:(\d+(?:px|%|cm|em|rem)?)/);
      const hMatch = alt.match(/\bh:(\d+(?:px|%|cm|em|rem)?)/);
      if (wMatch) style += `width:${wMatch[1]};`;
      if (hMatch) style += `height:${hMatch[1]};`;
      return `<img src="${escapeHtml(resolved)}" alt="${escapeHtml(alt)}" style="${style}" loading="lazy" decoding="async">`;
    };
    let html = marked.parse(text, { renderer, gfm: true, breaks: false });
    html = sanitizeRenderedHtml(html);
    html = enhanceRenderedMarkdownHtml(html);
    html = html.replace(/@@MATH_(\d+)@@/g, (_, i) => escapeHtml(mathTokens[Number(i)]));
    return html;
  }

  let mermaidRenderQueue = Promise.resolve();

  function resolveMermaidEdgeLabelOverlaps(svg) {
    const items = [];
    svg.querySelectorAll('g.edgeLabel').forEach(g => {
      if (!(g.textContent || '').trim()) return;
      const tr = g.getAttribute('transform') || '';
      const m = tr.match(/translate\(\s*([+-]?\d+(?:\.\d+)?)\s*[,\s]\s*([+-]?\d+(?:\.\d+)?)\s*\)/);
      const fo = g.querySelector('foreignObject');
      if (!m || !fo) return;
      const cx = parseFloat(m[1]);
      const cy = parseFloat(m[2]);
      const w = parseFloat(fo.getAttribute('width'));
      const h = parseFloat(fo.getAttribute('height'));
      if (![cx, cy, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return;
      items.push({ g, tr, cx, cy, w, h });
    });
    if (items.length < 2) return;
    const gap = 10;
    for (let iter = 0; iter < 4; iter++) {
      let moved = false;
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i];
          const b = items[j];
          const dx = b.cx - a.cx;
          const dy = b.cy - a.cy;
          const ox = (a.w + b.w) / 2 + gap - Math.abs(dx);
          const oy = (a.h + b.h) / 2 + gap - Math.abs(dy);
          if (ox > 0 && oy > 0) {
            moved = true;
            if (oy <= ox) {
              const shift = oy / 2;
              const sign = dy >= 0 ? 1 : -1;
              a.cy -= sign * shift;
              b.cy += sign * shift;
            } else {
              const shift = ox / 2;
              const sign = dx >= 0 ? 1 : -1;
              a.cx -= sign * shift;
              b.cx += sign * shift;
            }
          }
        }
      }
      if (!moved) break;
    }
    for (const it of items) {
      const nextTr = it.tr.replace(
        /translate\(\s*[+-]?\d+(?:\.\d+)?\s*[,\s]\s*[+-]?\d+(?:\.\d+)?\s*\)/,
        `translate(${+it.cx.toFixed(2)}, ${+it.cy.toFixed(2)})`
      );
      it.g.setAttribute('transform', nextTr);
    }
  }

  function padMermaidForeignObjects(nodes) {
    for (const node of nodes || []) {
      const svg = node && node.querySelector ? node.querySelector('svg') : null;
      if (!svg) continue;
      if (!svg.dataset.mfOverlapResolved) {
        resolveMermaidEdgeLabelOverlaps(svg);
        svg.dataset.mfOverlapResolved = '1';
      }
      svg.querySelectorAll('foreignObject').forEach(fo => {
        if (fo.dataset.mfPadded) return;
        const w = parseFloat(fo.getAttribute('width'));
        const h = parseFloat(fo.getAttribute('height'));
        if (Number.isFinite(w) && w > 0) {
          fo.setAttribute('width', String(+(w + Math.max(14, w * 0.08)).toFixed(2)));
        }
        if (Number.isFinite(h) && h > 0) {
          fo.setAttribute('height', String(+(h + 4).toFixed(2)));
        }
        fo.style.overflow = 'visible';
        fo.dataset.mfPadded = '1';
      });
    }
  }

  function runMermaidSerialized(nodes, overrideDocIsDark = null) {
    const list = Array.from(nodes || []);
    if (!list.length) return Promise.resolve();
    const task = async () => {
      const pending = list.filter(n => n.isConnected && !n.querySelector('svg'));
      if (!pending.length) return;
      const marpNodes = [];
      const docNodes = [];
      for (const n of pending) {
        if (n.closest && n.closest('.marp-slide')) marpNodes.push(n);
        else docNodes.push(n);
      }
      const docIsDark = overrideDocIsDark === null ? isViewerDarkTheme() : !!overrideDocIsDark;
      const groups = [
        { items: marpNodes, isDark: false },
        { items: docNodes, isDark: docIsDark }
      ];
      for (const grp of groups) {
        if (!grp.items.length) continue;
        applyMermaidConfig(grp.isDark);
        try {
          await mermaid.run({ nodes: grp.items });
          padMermaidForeignObjects(grp.items);
        } catch (err) {
          console.warn('Mermaid batch render warning:', err);
        }
        const remaining = grp.items.filter(n => n.isConnected && !n.querySelector('svg'));
        for (const node of remaining) {
          node.removeAttribute('data-processed');
          try {
            await mermaid.run({ nodes: [node] });
            padMermaidForeignObjects([node]);
          } catch (err) {
            console.warn('Mermaid node render warning:', err);
          }
        }
      }
      applyMermaidConfig(isViewerDarkTheme());
    };
    mermaidRenderQueue = mermaidRenderQueue.then(task, task);
    return mermaidRenderQueue;
  }

  async function rerenderMermaidForTheme(overrideDocIsDark = null) {
    const allNodes = Array.from(document.querySelectorAll('.mermaid'));
    const targets = [];
    const preservedStyles = new Map();
    for (const m of allNodes) {
      if (m.closest('.marp-slide')) continue;
      const wrap = m.closest('.mermaid-wrap');
      const raw = m.dataset.raw || (wrap && wrap.dataset.raw);
      if (!raw) continue;
      const prevSvg = m.querySelector('svg');
      if (prevSvg && prevSvg.style.maxWidth) {
        preservedStyles.set(m, prevSvg.style.maxWidth);
      }
      m.removeAttribute('data-processed');
      m.textContent = raw;
      targets.push(m);
    }
    if (!targets.length) return;
    await runMermaidSerialized(targets, overrideDocIsDark);
    for (const [m, maxW] of preservedStyles.entries()) {
      const svg = m.querySelector('svg');
      if (svg) svg.style.maxWidth = maxW;
    }
  }

  function getScrollRootForContainer(container) {
    if (!container) return null;
    if (container === el.contentArea) {
      return container.querySelector(':scope > .compare-split > .compare-pane-left') || el.contentArea;
    }
    if (container.classList && (container.classList.contains('compare-pane-right') || container.classList.contains('compare-pane-left'))) {
      return container;
    }
    if (container.id === 'presPreviewBody' || container.id === 'folderSearchPreviewBody') {
      return container;
    }
    return container.closest ? container.closest('.compare-pane-right, .compare-pane-left, #presPreviewBody, #folderSearchPreviewBody, #contentArea') : null;
  }

  function collectLazyMathBlocks(container) {
    const candidates = Array.from(container.querySelectorAll('p, li, td, th, h1, h2, h3, h4, h5, h6, dt, dd, blockquote'));
    return candidates.filter(node => {
      if (node.closest('pre, code, .mermaid, .mermaid-wrap, mjx-container')) return false;
      if (node.tagName === 'LI' && node.querySelector('p')) return false;
      if (node.tagName === 'BLOCKQUOTE' && node.querySelector('p, li, h1, h2, h3, h4, h5, h6')) return false;
      const txt = node.textContent || '';
      return txt.includes('$') || txt.includes('\\(') || txt.includes('\\[');
    });
  }

  function isElementNearScrollRoot(node, rootRect, margin = 450) {
    const r = node.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return false;
    return r.top <= (rootRect.bottom + margin) && r.bottom >= (rootRect.top - margin);
  }

  async function flushLazyDiagramsAndMath(container) {
    if (!container) return;
    if (container._lazyDiagramObserver) {
      container._lazyDiagramObserver.disconnect();
      container._lazyDiagramObserver = null;
    }
    await finalizeDiagramsAndMath(container, { eager: true });
  }

  async function finalizeDiagramsAndMath(container, options = {}) {
    if (!container) return;
    if (container._lazyDiagramObserver) {
      container._lazyDiagramObserver.disconnect();
      container._lazyDiagramObserver = null;
    }
    container.querySelectorAll('a[href]').forEach(a => {
      const h = (a.getAttribute('href') || '').trim();
      if (/^(https?:|mailto:|tel:)/i.test(h)) {
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
        if (/^https?:/i.test(h) && !a.querySelector('img, svg')) {
          a.classList.add('ext-link');
        }
      }
    });
    if (window.hljs) {
      container.querySelectorAll('pre code').forEach(block => {
        if (!block.closest('.mermaid') && !block.classList.contains('hljs')) {
          try { hljs.highlightElement(block); } catch (_) {}
        }
      });
    }

    const isPrint = !!(options.eager || (container.closest && container.closest('.print-marp-deck')));
    const scrollRoot = !isPrint ? getScrollRootForContainer(container) : null;
    const canObserve = !isPrint && !!scrollRoot && !!window.IntersectionObserver;

    const mermaidNodes = Array.from(container.querySelectorAll('.mermaid'));
    mermaidNodes.forEach(m => {
      if (!m.dataset.raw && !m.querySelector('svg')) {
        m.dataset.raw = m.textContent || '';
      }
      const wrap = m.closest('.mermaid-wrap');
      if (wrap && !wrap.dataset.raw && m.dataset.raw) {
        wrap.dataset.raw = m.dataset.raw;
      }
    });

    const pendingMermaid = mermaidNodes.filter(m => !m.querySelector('svg'));
    const useLazyMermaid = canObserve && pendingMermaid.length >= 4;
    const hasMathJax = !!(window.MathJax && MathJax.typesetPromise);
    const mathBlocks = (canObserve && hasMathJax) ? collectLazyMathBlocks(container) : null;
    const useLazyMath = !!(mathBlocks && mathBlocks.length >= 12);

    let rootRect = null;
    if (useLazyMermaid || useLazyMath) {
      const rr = scrollRoot.getBoundingClientRect();
      rootRect = rr.height > 0 ? rr : { top: 0, bottom: window.innerHeight || 900 };
    }

    const deferredMermaid = [];
    if (pendingMermaid.length) {
      if (useLazyMermaid) {
        const initialMermaid = [];
        for (const m of pendingMermaid) {
          if (isElementNearScrollRoot(m, rootRect)) initialMermaid.push(m);
          else deferredMermaid.push(m);
        }
        if (initialMermaid.length) await runMermaidSerialized(initialMermaid);
      } else {
        await runMermaidSerialized(pendingMermaid);
      }
    }

    const deferredMath = [];
    if (hasMathJax) {
      try {
        if (useLazyMath) {
          const initialMath = [];
          for (const mb of mathBlocks) {
            if (isElementNearScrollRoot(mb, rootRect)) initialMath.push(mb);
            else deferredMath.push(mb);
          }
          if (initialMath.length) await MathJax.typesetPromise(initialMath);
        } else {
          await MathJax.typesetPromise([container]);
        }
      } catch (err) {
        console.warn('MathJax render warning:', err);
      }
    }

    if ((deferredMermaid.length || deferredMath.length) && canObserve) {
      const observer = new IntersectionObserver((entries) => {
        const mmdBatch = [];
        const mathBatch = [];
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const target = entry.target;
          observer.unobserve(target);
          if (target.classList && target.classList.contains('mermaid')) {
            if (!target.querySelector('svg')) mmdBatch.push(target);
          } else if (target.isConnected) {
            mathBatch.push(target);
          }
        }
        if (mmdBatch.length) {
          runMermaidSerialized(mmdBatch);
        }
        if (mathBatch.length && window.MathJax && MathJax.typesetPromise) {
          MathJax.typesetPromise(mathBatch).catch(err => {
            console.warn('MathJax lazy render warning:', err);
          });
        }
      }, {
        root: scrollRoot,
        rootMargin: '450px 0px'
      });
      container._lazyDiagramObserver = observer;
      for (const m of deferredMermaid) observer.observe(m);
      for (const mb of deferredMath) observer.observe(mb);
    }
  }

  function slugifyHeading(s) {
    return String(s || '').toLowerCase().trim()
      .replace(/[^\w\u3041-\u3096\u30a1-\u30f6\u30fc\u4e00-\u9fff\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function findMarpSlideIndexForAnchor(slidesRaw, rawHash) {
    let hash = '';
    try { hash = decodeURIComponent(rawHash || '').trim(); } catch (_) { hash = (rawHash || '').trim(); }
    if (!hash) return -1;
    const sm = hash.match(/^slide-(\d+)$/i);
    if (sm) {
      const idx = Number(sm[1]) - 1;
      if (idx >= 0 && idx < slidesRaw.length) return idx;
    }
    const targetSlug = slugifyHeading(hash);
    const targetCompact = targetSlug.replace(/-/g, '');
    for (let i = 0; i < slidesRaw.length; i++) {
      const lines = slidesRaw[i].split(/\r?\n/);
      let inFence = false;
      for (const raw of lines) {
        const line = raw.trim();
        if (/^```/.test(line)) { inFence = !inFence; continue; }
        if (inFence) continue;
        const hm = line.match(/^#{1,6}\s+(.+)$/);
        if (hm) {
          const hText = hm[1].trim();
          const hSlug = slugifyHeading(hText);
          if (hText === hash || (targetSlug && hSlug === targetSlug) || (targetCompact && hSlug.replace(/-/g, '') === targetCompact)) {
            return i;
          }
        }
      }
    }
    return -1;
  }

  function findHeadingAnchorTarget(container, rawHash) {
    if (!container) return null;
    let hash = '';
    try { hash = decodeURIComponent(rawHash || '').trim(); } catch (_) { hash = (rawHash || '').trim(); }
    if (!hash) return null;
    const targetSlug = slugifyHeading(hash);
    const targetCompact = targetSlug.replace(/-/g, '');
    const candidates = container.querySelectorAll('[id], .md-body h1, .md-body h2, .md-body h3, .md-body h4, .md-body h5, .md-body h6, .marp-inner h1, .marp-inner h2, .marp-inner h3');
    for (const node of candidates) {
      const txt = (node.textContent || '').trim();
      const nodeSlug = slugifyHeading(txt);
      if (node.id === hash || txt === hash || (targetSlug && nodeSlug === targetSlug) || (targetCompact && nodeSlug.replace(/-/g, '') === targetCompact)) {
        return node;
      }
    }
    return null;
  }

  function scrollToHeadingAnchor(rawHash) {
    const target = findHeadingAnchorTarget(el.contentArea, rawHash);
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function resolveLinkTarget(rawHref, basePath = state.activePath || '') {
    const hashIdx = rawHref.indexOf('#');
    const pathPart = (hashIdx >= 0 ? rawHref.slice(0, hashIdx) : rawHref).split('?')[0];
    const hashPart = hashIdx >= 0 ? rawHref.slice(hashIdx + 1) : '';
    let decoded = pathPart;
    try { decoded = decodeURIComponent(pathPart); } catch (_) {}
    let resolved = resolveRelativeFilePath(decoded, basePath);
    if (!state.files.has(resolved)) {
      const clean = decoded.replace(/^(\.\/|\/)+/, '');
      for (const k of state.files.keys()) {
        if (k === clean || k.endsWith('/' + clean)) {
          resolved = k;
          break;
        }
      }
    }
    return { resolved, decoded, hashPart };
  }

  let presPreviewTarget = null;
  let presPreviewSeq = 0;
  let presPreviewAnimSeq = 0;
  let presPreviewCloseTimer = null;
  let lastPresPreviewOrigin = null;
  let presPreviewStyleEl = null;
  let presPreviewResizeObs = null;

  function animatePresPreviewOpen(origin) {
    animateModalOpenFromOrigin({
      modal: el.presPreviewModal,
      cardSelector: '.pres-preview-card',
      origin,
      bumpSeq: () => ++presPreviewAnimSeq,
      getSeq: () => presPreviewAnimSeq
    });
  }

  function clearPresPreviewResources() {
    if (presPreviewResizeObs) {
      presPreviewResizeObs.disconnect();
      presPreviewResizeObs = null;
    }
    if (presPreviewStyleEl) {
      presPreviewStyleEl.remove();
      presPreviewStyleEl = null;
    }
    if (state.customStyleEl) {
      state.customStyleEl.disabled = false;
    }
  }

  function closePresPreviewModal(immediate = false) {
    presPreviewSeq++;
    presPreviewAnimSeq++;
    if (presPreviewCloseTimer) {
      clearTimeout(presPreviewCloseTimer);
      presPreviewCloseTimer = null;
    }
    animateModalCloseToOrigin({
      modal: el.presPreviewModal,
      cardSelector: '.pres-preview-card',
      lastOrigin: lastPresPreviewOrigin,
      immediate,
      getSeq: () => presPreviewSeq,
      setCloseTimer: (t) => { presPreviewCloseTimer = t; },
      onFinish: () => {
        clearPresPreviewResources();
        if (el.presPreviewBody) el.presPreviewBody.innerHTML = '';
        presPreviewTarget = null;
        lastPresPreviewOrigin = null;
      }
    });
  }

  async function openPresPreviewModal(filePath, anchor = '', origin = null) {
    const info = state.files.get(filePath);
    if (!info || !el.presPreviewModal || !el.presPreviewBody) return;
    if (presPreviewCloseTimer) {
      clearTimeout(presPreviewCloseTimer);
      presPreviewCloseTimer = null;
    }
    const wasVisible = el.presPreviewModal.classList.contains('visible') && !el.presPreviewModal.classList.contains('is-closing');
    const seq = ++presPreviewSeq;
    clearPresPreviewResources();
    presPreviewTarget = { path: filePath, anchor };
    if (!wasVisible) {
      lastPresPreviewOrigin = origin;
    }
    const fname = filePath.split('/').pop() || filePath;
    if (el.presPreviewTitle) el.presPreviewTitle.textContent = fname;
    const decodedAnchorDisplay = anchor ? safeDecodeHashPart(anchor) : '';
    const displayPath = decodedAnchorDisplay ? `${filePath}#${decodedAnchorDisplay}` : filePath;
    if (el.presPreviewPath) {
      el.presPreviewPath.textContent = displayPath;
      el.presPreviewPath.title = displayPath;
    }
    if (el.presPreviewBadge) el.presPreviewBadge.textContent = (info.ext || 'FILE').toUpperCase();
    el.presPreviewBody.innerHTML = '<div class="viewer-loading"><div class="loading-spinner"></div><div>プレビューを読み込み中...</div></div>';
    el.presPreviewBody.scrollTop = 0;
    if (!wasVisible) {
      animatePresPreviewOpen(origin);
    } else {
      el.presPreviewModal.classList.remove('is-closing');
      el.presPreviewModal.classList.add('visible', 'is-open');
    }

    try {
      if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp', 'ico', 'svg'].includes(info.ext)) {
        const url = getOrCreateBlobUrl(filePath) || URL.createObjectURL(info.file);
        el.presPreviewBody.innerHTML = `<img class="pres-preview-media" src="${url}" alt="${escapeHtml(fname)}">`;
        return;
      }
      if (info.ext === 'pdf') {
        const url = getOrCreateBlobUrl(filePath) || URL.createObjectURL(info.file);
        el.presPreviewBody.innerHTML = `<iframe class="pres-preview-pdf" src="${url}" title="${escapeHtml(fname)}"></iframe>`;
        return;
      }
      if (info.ext === 'csv' || info.ext === 'tsv') {
        const buf = await info.file.arrayBuffer();
        if (seq !== presPreviewSeq) return;
        const text = decodeCsvBuffer(
          buf,
          filePath === state.activePath ? undefined : { encoding: 'utf-8', autoDetect: true, updateState: false }
        );
        const parsed = Papa.parse(text, { delimiter: info.ext === 'tsv' ? '\t' : '', skipEmptyLines: true });
        const rows = parsed.data || [];
        const maxRows = 50;
        const slice = rows.slice(0, maxRows);
        let html = '';
        if (rows.length > maxRows) {
          html += `<div class="pres-preview-note">先頭 ${maxRows} 行のみ表示中（全 ${rows.length} 行）。全体・検索・ソートは「ファイルを表示」から開けます。</div>`;
        }
        if (slice.length === 0) {
          html += '<div class="pres-preview-note">データがありません。</div>';
        } else {
          const header = slice[0];
          const bodyRows = slice.slice(1);
          html += '<div class="pres-preview-table-wrap"><table class="pres-preview-table"><thead><tr>' + header.map(c => `<th>${escapeHtml(String(c ?? ''))}</th>`).join('') + '</tr></thead><tbody>' + bodyRows.map(r => '<tr>' + header.map((_, i) => `<td>${escapeHtml(String(r[i] ?? ''))}</td>`).join('') + '</tr>').join('') + '</tbody></table></div>';
        }
        el.presPreviewBody.innerHTML = html;
        return;
      }
      const text = await info.file.text();
      if (seq !== presPreviewSeq) return;
      if (info.ext === 'md' || info.ext === 'markdown') {
        const { meta, body } = parseFrontmatter(text);
        const isMarp = meta.marp === 'true';
        if (isMarp) {
          let combinedCss = '';
          if (meta.theme) {
            combinedCss += await loadMarpThemeCss(meta.theme, filePath);
            if (seq !== presPreviewSeq) return;
          }
          if (meta.style) {
            combinedCss += (combinedCss ? '\n' : '') + meta.style;
          }
          if (state.customStyleEl) {
            state.customStyleEl.disabled = true;
          }
          if (combinedCss) {
            presPreviewStyleEl = document.createElement('style');
            presPreviewStyleEl.textContent = scopeDocumentCss(combinedCss, '#presPreviewBody .marp-slide');
            document.head.appendChild(presPreviewStyleEl);
          }
          const slidesRaw = splitMarpSlides(body);
          if (el.presPreviewBadge) el.presPreviewBadge.textContent = 'MARP';
          const grid = document.createElement('div');
          grid.className = 'slide-deck-grid pres-preview-slide-grid';
          slidesRaw.forEach((sRaw, idx) => {
            const card = document.createElement('div');
            card.className = 'slide-grid-card';
            const stage = document.createElement('div');
            stage.className = 'slide-grid-stage';
            stage.appendChild(buildSlideElement(sRaw, idx, slidesRaw.length, meta, filePath));
            card.appendChild(stage);
            grid.appendChild(card);
          });
          el.presPreviewBody.innerHTML = '';
          el.presPreviewBody.appendChild(grid);
          const updateGridScales = () => updateSlideGridCardScales(grid);
          updateGridScales();
          requestAnimationFrame(updateGridScales);
          if (window.ResizeObserver) {
            presPreviewResizeObs = new ResizeObserver(updateGridScales);
            presPreviewResizeObs.observe(grid);
          }
          await finalizeDiagramsAndMath(grid);
          if (seq !== presPreviewSeq) return;
          if (anchor) {
            const decodedAnchor = safeDecodeHashPart(anchor);
            const slideMatch = decodedAnchor.match(/^slide-(\d+)$/i);
            if (slideMatch) {
              const idx = Math.max(0, Math.min(slidesRaw.length - 1, parseInt(slideMatch[1], 10) - 1));
              const cards = grid.querySelectorAll('.slide-grid-card');
              if (cards[idx]) cards[idx].scrollIntoView({ block: 'start' });
            } else {
              const targetEl = grid.querySelector(`[id="${CSS.escape(decodedAnchor)}"]`) || grid.querySelector(`[id="${CSS.escape(anchor)}"]`) || findHeadingAnchorTarget(grid, anchor);
              const card = targetEl && targetEl.closest('.slide-grid-card');
              if (card) card.scrollIntoView({ block: 'start' });
              else if (targetEl) targetEl.scrollIntoView({ block: 'start' });
            }
          }
          return;
        }
        let docCss = '';
        if (meta.css) {
          docCss += await loadDocumentCssFiles(meta.css, filePath);
          if (seq !== presPreviewSeq) return;
        }
        if (meta.style) {
          docCss += (docCss ? '\n' : '') + meta.style;
        }
        if (docCss) {
          presPreviewStyleEl = document.createElement('style');
          presPreviewStyleEl.textContent = scopeDocumentCss(docCss, '#presPreviewBody .md-body');
          document.head.appendChild(presPreviewStyleEl);
        }
        const mdHtml = renderMdToHtml(body, filePath);
        el.presPreviewBody.innerHTML = `<div class="md-body">${mdHtml}</div>`;
        await finalizeDiagramsAndMath(el.presPreviewBody);
        if (seq !== presPreviewSeq) return;
        if (anchor) {
          const decodedAnchor = safeDecodeHashPart(anchor);
          const targetEl = el.presPreviewBody.querySelector(`[id="${CSS.escape(decodedAnchor)}"]`) || el.presPreviewBody.querySelector(`[id="${CSS.escape(anchor)}"]`) || findHeadingAnchorTarget(el.presPreviewBody, anchor);
          if (targetEl) targetEl.scrollIntoView({ block: 'start' });
        }
        return;
      }
      if (info.ext === 'mmd' || info.ext === 'mermaid') {
        el.presPreviewBody.innerHTML = `<div class="mermaid">${escapeHtml(text)}</div>`;
        await finalizeDiagramsAndMath(el.presPreviewBody);
        return;
      }
      let displayText = text;
      if (info.ext === 'json') {
        try { displayText = JSON.stringify(JSON.parse(text), null, 2); } catch (_) {}
      }
      const lines = displayText.split(/\r?\n/);
      const maxLines = 300;
      const maxChars = 60000;
      let truncated = false;
      if (lines.length > maxLines) {
        displayText = lines.slice(0, maxLines).join('\n');
        truncated = true;
      }
      if (displayText.length > maxChars) {
        displayText = displayText.slice(0, maxChars);
        truncated = true;
      }
      const noteHtml = truncated ? `<div class="pres-preview-note">先頭部分のみ表示中（全 ${lines.length} 行）。全体は「ファイルを表示」から開けます。</div>` : '';
      let codeHtml = escapeHtml(displayText);
      if (typeof hljs !== 'undefined') {
        try {
          const lang = (typeof extToLang !== 'undefined' && extToLang[info.ext]) || info.ext;
          if (lang && hljs.getLanguage(lang)) {
            codeHtml = hljs.highlight(displayText, { language: lang }).value;
          } else {
            codeHtml = hljs.highlightAuto(displayText).value;
          }
        } catch (_) {}
      }
      el.presPreviewBody.innerHTML = `${noteHtml}<pre class="pres-preview-pre"><code>${codeHtml}</code></pre>`;
    } catch (err) {
      if (seq !== presPreviewSeq) return;
      el.presPreviewBody.innerHTML = `<div class="pres-preview-note">プレビューの読み込みに失敗しました: ${escapeHtml(err && err.message ? err.message : String(err))}</div>`;
    }
  }

  if (el.presPreviewCloseBtn) {
    el.presPreviewCloseBtn.addEventListener('click', closePresPreviewModal);
  }
  if (el.presPreviewModal) {
    el.presPreviewModal.addEventListener('click', (e) => {
      if (e.target === el.presPreviewModal) closePresPreviewModal();
    });
  }
  if (el.presPreviewOpenBtn) {
    el.presPreviewOpenBtn.addEventListener('click', async () => {
      if (!presPreviewTarget) return;
      const { path, anchor } = presPreviewTarget;
      closePresPreviewModal(true);
      if (el.folderSearchModal && el.folderSearchModal.classList.contains('visible')) {
        closeFolderSearchModal();
      }
      const parts = path.split('/');
      for (let i = 0; i < parts.length - 1; i++) {
        state.collapsedDirs.delete(parts.slice(0, i + 1).join('/'));
      }
      const wasPres = !!state.presentationMode;
      if (wasPres) {
        saveScrollStateToHistory();
        exitPresentationMode();
      }
      await openFile(path, { anchor, skipPreSaveScroll: wasPres });
    });
  }
  function openExternalHref(rawHref) {
    if (state.presentationMode && /^https?:/i.test(rawHref)) {
      const sw = (window.screen && window.screen.availWidth) || 1280;
      const sh = (window.screen && window.screen.availHeight) || 800;
      const w = Math.min(1100, Math.max(720, Math.floor(sw * 0.78)));
      const h = Math.min(800, Math.max(540, Math.floor(sh * 0.82)));
      const left = Math.max(0, Math.floor((sw - w) / 2));
      const top = Math.max(0, Math.floor((sh - h) / 2));
      window.open(rawHref, '_blank', `popup=yes,width=${w},height=${h},left=${left},top=${top},noopener,noreferrer`);
    } else {
      window.open(rawHref, '_blank', 'noopener,noreferrer');
    }
  }

  if (el.presPreviewBody) {
    el.presPreviewBody.addEventListener('click', async (e) => {
      const a = e.target.closest('a[href]');
      if (a) {
        const rawHref = (a.getAttribute('href') || '').trim();
        if (!rawHref) return;
        e.preventDefault();
        e.stopPropagation();
        if (/^(https?:|mailto:|tel:)/i.test(rawHref)) {
          openExternalHref(rawHref);
          return;
        }
        if (rawHref.startsWith('#')) {
          const anchor = safeDecodeHashPart(rawHref.slice(1));
          const targetEl = el.presPreviewBody.querySelector(`[id="${CSS.escape(anchor)}"]`);
          if (targetEl) targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
        const base = (presPreviewTarget && presPreviewTarget.path) || state.activePath || '';
        const { resolved, hashPart } = resolveLinkTarget(rawHref, base);
        if (state.files.has(resolved)) {
          await openPresPreviewModal(resolved, hashPart);
        }
        return;
      }
      if (e.target.closest('.panzoom-stage, .slide-grid-notes-btn, .slide-controls, .code-viewer')) return;
      const mmdWrap = e.target.closest('.md-body .mermaid-wrap, .marp-inner .mermaid-wrap');
      if (mmdWrap && mmdWrap.querySelector('svg')) {
        e.preventDefault();
        e.stopPropagation();
        openMediaLightboxForMermaid(mmdWrap, e);
        return;
      }
      const imgEl = e.target.closest('.md-body img, .marp-inner img, img.pres-preview-media');
      if (imgEl) {
        e.preventDefault();
        e.stopPropagation();
        openMediaLightboxForImg(imgEl, e);
      }
    });
  }

  async function navigateToHref(rawHref, origin = null) {
    if (!rawHref) return;
    if (/^(https?:|mailto:|tel:)/i.test(rawHref)) {
      openExternalHref(rawHref);
      return;
    }
    if (rawHref.startsWith('#')) {
      const anchor = rawHref.slice(1);
      if (state.activeMarpSlides && !state.slideGrid) {
        const targetIdx = findMarpSlideIndexForAnchor(state.activeMarpSlides.slidesRaw, anchor);
        if (targetIdx >= 0 && targetIdx !== state.slideIndex) {
          state.slideIndex = targetIdx;
          await renderMarkdownFile(state.activeMarpSlides.rawText, state.activeMarpSlides.filePath);
        }
      }
      scrollToHeadingAnchor(anchor);
      if (state.activePath) updateViewerHistory(state.activePath, anchor, false);
      return;
    }
    const { resolved, decoded, hashPart } = resolveLinkTarget(rawHref);
    if (state.files.has(resolved)) {
      await openPresPreviewModal(resolved, hashPart, origin);
    } else if (el.currentFileMeta) {
      const prev = el.currentFileMeta.innerHTML;
      el.currentFileMeta.textContent = `リンク先が見つかりません: ${resolved || decoded}`;
      setTimeout(() => {
        if (el.currentFileMeta && el.currentFileMeta.textContent.startsWith('リンク先が見つかりません:')) {
          el.currentFileMeta.innerHTML = prev;
        }
      }, 3500);
    }
  }

  el.contentArea.addEventListener('click', async (e) => {
    const a = e.target.closest('a[href]');
    if (a) {
      const rawHref = (a.getAttribute('href') || '').trim();
      if (!rawHref) return;
      e.preventDefault();
      e.stopPropagation();
      await navigateToHref(rawHref, getLinkOriginPoint(a, e));
      return;
    }

    if (state.presentationMode && state.presTool !== 'laser') return;
    if (e.target.closest('.panzoom-stage, .vcs-diff-img-card, .slide-grid-notes-btn, .slide-controls, .csv-container, .code-viewer')) return;

    const mmdWrap = e.target.closest('.md-body .mermaid-wrap, .marp-inner .mermaid-wrap');
    if (mmdWrap && mmdWrap.querySelector('svg')) {
      e.preventDefault();
      e.stopPropagation();
      openMediaLightboxForMermaid(mmdWrap, e);
      return;
    }

    const imgEl = e.target.closest('.md-body img, .marp-inner img');
    if (imgEl) {
      e.preventDefault();
      e.stopPropagation();
      openMediaLightboxForImg(imgEl, e);
    }
  });

