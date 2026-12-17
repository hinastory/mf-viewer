  /**
   * 06-outline-and-marp.js — アウトラインドック、Marpスライド分割・構築・はみ出し検知・キーボード/ホイール操作
   * 依存: 01-core-state.js, 02-presentation-and-print.js, 05-markdown-and-preview.js
   */
  try {
    const savedOutline = localStorage.getItem('mv_show_outline');
    if (savedOutline === 'false') state.mdShowOutline = false;
  } catch (_) {}

  function applyOutlineState() {
    if (!el.outlineDock || !el.outlineEdgeToggle) return;
    const show = state.presentationMode ? state.presShowOutline : state.mdShowOutline;
    el.outlineDock.classList.toggle('collapsed', !show);
    el.outlineEdgeToggle.textContent = show ? '‹' : '›';
    el.outlineEdgeToggle.title = show ? 'アウトラインを閉じる' : 'アウトラインを開く';
    if (typeof applyProportionalPaneWidths === 'function') applyProportionalPaneWidths();
  }

  let marpOverflowTimer = null;

  function hideMarpOverflowBadge() {
    if (el.marpOverflowBadge) {
      el.marpOverflowBadge.style.display = 'none';
      el.marpOverflowBadge.textContent = '';
      el.marpOverflowBadge.onclick = null;
    }
  }

  function measureMarpSlideOverflow(slideEl) {
    if (!slideEl) return { overflowY: 0, overflowX: 0, hasOverflow: false };
    const inner = slideEl.querySelector('.marp-inner');
    if (!inner) return { overflowY: 0, overflowX: 0, hasOverflow: false };
    const dy = Math.ceil(inner.scrollHeight - inner.clientHeight);
    const dx = Math.ceil(inner.scrollWidth - inner.clientWidth);
    const overflowY = dy > 2 ? dy : 0;
    const overflowX = dx > 2 ? dx : 0;
    return { overflowY, overflowX, hasOverflow: overflowY > 0 || overflowX > 0 };
  }

  function formatOverflowDeltaText(res) {
    if (res.overflowY > 0 && res.overflowX > 0) return `縦+${res.overflowY}px / 横+${res.overflowX}px`;
    if (res.overflowY > 0) return `+${res.overflowY}px`;
    return `横+${res.overflowX}px`;
  }

  function applyMarpSlideOverflowBadge(slideEl, res) {
    if (!slideEl) return;
    slideEl.classList.toggle('has-overflow', res.hasOverflow);
    slideEl.classList.toggle('has-overflow-y', res.overflowY > 0);
    let badge = slideEl.querySelector(':scope > .marp-overflow-badge');
    if (!res.hasOverflow) {
      if (badge) badge.remove();
      return;
    }
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'marp-overflow-badge';
      slideEl.appendChild(badge);
    }
    const deltaText = formatOverflowDeltaText(res);
    badge.textContent = `⚠ はみ出し (${deltaText})`;
    badge.title = `スライド枠を超えています（${deltaText}）。文字量・余白・表サイズ等の調整を推奨します。`;
  }

  function updateMarpOverflowIndicators() {
    if (!state.activeMarpSlides) {
      hideMarpOverflowBadge();
      return;
    }
    const mainSlides = Array.from(el.contentArea.querySelectorAll('.slide-stage .marp-slide, .slide-grid-stage .marp-slide'));
    const mainMap = new Map();
    mainSlides.forEach((sEl, i) => {
      const res = measureMarpSlideOverflow(sEl);
      applyMarpSlideOverflowBadge(sEl, res);
      const keyIdx = state.slideGrid ? i : state.slideIndex;
      mainMap.set(keyIdx, res);
    });

    const outlineSec = el.outlineList && el.outlineList.querySelector('.outline-section');
    const outlineItems = outlineSec ? Array.from(outlineSec.querySelectorAll('.outline-item')) : [];
    const overflowIndices = [];
    const totalSlides = state.activeMarpSlides.slidesRaw ? state.activeMarpSlides.slidesRaw.length : outlineItems.length;

    for (let idx = 0; idx < totalSlides; idx++) {
      const item = outlineItems[idx];
      let res = null;
      if (item) {
        const thumbSlide = item.querySelector('.outline-slide-thumb-stage .marp-slide');
        if (thumbSlide) {
          res = measureMarpSlideOverflow(thumbSlide);
        } else if (mainMap.has(idx)) {
          res = mainMap.get(idx);
        }
      } else if (mainMap.has(idx)) {
        res = mainMap.get(idx);
      }
      if (res && res.hasOverflow) overflowIndices.push(idx);
      if (item) {
        const hasOv = !!(res && res.hasOverflow);
        item.classList.toggle('has-overflow', hasOv);
        const thumbWrap = item.querySelector('.outline-slide-thumb-wrap');
        if (thumbWrap) {
          thumbWrap.classList.toggle('has-overflow', hasOv);
          let tBadge = thumbWrap.querySelector(':scope > .outline-thumb-overflow-badge');
          if (hasOv) {
            if (!tBadge) {
              tBadge = document.createElement('span');
              tBadge.className = 'outline-thumb-overflow-badge';
              thumbWrap.appendChild(tBadge);
            }
            const deltaText = formatOverflowDeltaText(res);
            tBadge.textContent = '⚠';
            tBadge.title = `スライド ${idx + 1}: はみ出し (${deltaText})`;
          } else if (tBadge) {
            tBadge.remove();
          }
        } else {
          let lBadge = item.querySelector(':scope > .outline-item-overflow-badge');
          if (hasOv) {
            if (!lBadge) {
              lBadge = document.createElement('span');
              lBadge.className = 'outline-item-overflow-badge';
              item.appendChild(lBadge);
            }
            const deltaText = formatOverflowDeltaText(res);
            lBadge.textContent = `⚠ ${deltaText}`;
            lBadge.title = `スライド ${idx + 1}: はみ出し (${deltaText})`;
          } else if (lBadge) {
            lBadge.remove();
          }
        }
      }
    }

    if (el.marpOverflowBadge) {
      if (overflowIndices.length > 0) {
        el.marpOverflowBadge.style.display = 'inline-flex';
        el.marpOverflowBadge.textContent = `⚠ ${overflowIndices.length}枚はみ出し`;
        const pageList = overflowIndices.map(i => i + 1).join(', ');
        el.marpOverflowBadge.title = `スライド ${pageList} 枚目が枠をはみ出しています（クリックで移動）`;
        el.marpOverflowBadge.onclick = () => {
          if (!state.activeMarpSlides) return;
          const cur = state.slideIndex;
          const nextIdx = overflowIndices.find(i => i > cur) ?? overflowIndices[0];
          if (state.slideGrid) {
            const cards = el.contentArea.querySelectorAll('.slide-grid-card');
            if (cards[nextIdx]) cards[nextIdx].scrollIntoView({ behavior: 'smooth', block: 'center' });
          } else if (nextIdx !== state.slideIndex) {
            state.slideIndex = nextIdx;
            renderMarkdownFile(state.activeMarpSlides.rawText, state.activeMarpSlides.filePath);
          }
        };
      } else {
        hideMarpOverflowBadge();
      }
    }
  }

  function scheduleMarpOverflowCheck(delay = 60) {
    if (marpOverflowTimer) clearTimeout(marpOverflowTimer);
    marpOverflowTimer = setTimeout(() => {
      marpOverflowTimer = null;
      updateMarpOverflowIndicators();
    }, delay);
  }

  function bindMarpSlideOverflowImageWatchers(container) {
    if (!container) return;
    container.querySelectorAll('.marp-inner img').forEach(img => {
      if (!img.complete) {
        img.addEventListener('load', () => scheduleMarpOverflowCheck(40), { once: true });
        img.addEventListener('error', () => scheduleMarpOverflowCheck(40), { once: true });
      }
    });
  }

  function clearOutline() {
    if (state.outlineScrollHandler) {
      el.contentArea.removeEventListener('scroll', state.outlineScrollHandler);
      state.outlineScrollHandler = null;
    }
    if (el.outlineDock) el.outlineDock.classList.add('hidden');
    if (el.outlineList) el.outlineList.innerHTML = '';
    hideMarpOverflowBadge();
    if (typeof applyProportionalPaneWidths === 'function') applyProportionalPaneWidths();
  }

  if (el.outlineEdgeToggle) {
    el.outlineEdgeToggle.addEventListener('click', () => {
      if (state.presentationMode) {
        state.presShowOutline = !state.presShowOutline;
      } else {
        state.mdShowOutline = !state.mdShowOutline;
        try { localStorage.setItem('mv_show_outline', String(state.mdShowOutline)); } catch (_) {}
      }
      applyOutlineState();
      if (state.presentationMode) {
        updatePresentationSlideScale();
        setTimeout(updatePresentationSlideScale, 240);
      }
    });
  }

  function attachOutlineToggleButton(hasItems) {
    if (!hasItems) {
      clearOutline();
      return;
    }
    if (el.outlineDock) el.outlineDock.classList.remove('hidden');
    applyOutlineState();
  }

  function createOutlineSection(secKey, title, count) {
    let collapsed = false;
    try { collapsed = localStorage.getItem(`mv_sec_${secKey}`) === 'false'; } catch (_) {}
    const sec = document.createElement('div');
    sec.className = 'outline-section' + (collapsed ? ' collapsed' : '');
    const hdr = document.createElement('div');
    hdr.className = 'outline-sec-header';
    hdr.innerHTML = `<span class="outline-sec-title"><span class="outline-sec-chev">▾</span><span>${escapeHtml(title)}</span></span><span class="outline-sec-count">${count}</span>`;
    const bodyWrap = document.createElement('div');
    bodyWrap.className = 'outline-sec-body-wrap';
    const body = document.createElement('div');
    body.className = 'outline-sec-body';
    bodyWrap.appendChild(body);
    hdr.onclick = () => {
      collapsed = !collapsed;
      sec.classList.toggle('collapsed', collapsed);
      try { localStorage.setItem(`mv_sec_${secKey}`, String(!collapsed)); } catch (_) {}
    };
    sec.append(hdr, bodyWrap);
    el.outlineList.appendChild(sec);
    return body;
  }

  function extractLinksFromSlides(slidesRaw) {
    const out = [];
    const linkRe = /(!?)\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|<(https?:\/\/[^>\s]+)>/g;
    slidesRaw.forEach((sRaw, idx) => {
      const stripped = sRaw
        .replace(/```[\s\S]*?```/g, '')
        .replace(/`[^`\n]+`/g, '');
      linkRe.lastIndex = 0;
      let m;
      while ((m = linkRe.exec(stripped)) !== null) {
        if (m[4]) {
          out.push({ href: m[4], label: m[4], slideIdx: idx });
        } else if (m[1] !== '!') {
          out.push({ href: m[3], label: m[2].trim(), slideIdx: idx });
        }
      }
    });
    return out;
  }

  function appendLinkSections(overrideRawLinks = null) {
    const rawEntries = overrideRawLinks || Array.from(el.contentArea.querySelectorAll('.md-body a[href]:not(.md-heading-anchor), .marp-inner a[href]')).map(a => ({
      href: (a.getAttribute('href') || '').trim(),
      label: (a.textContent || '').trim()
    }));
    const anchorLinks = [];
    const relLinks = [];
    const extLinks = [];
    const seen = new Set();
    for (const ent of rawEntries) {
      const href = (ent.href || '').trim();
      if (!href) continue;
      const label = ent.label || href;
      const key = href.startsWith('#') ? href : `${href}\0${label}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (/^(https?:|mailto:|tel:)/i.test(href)) {
        let host = '';
        try { host = new URL(href).hostname; } catch (_) {}
        extLinks.push({ href, label, host, slideIdx: ent.slideIdx });
      } else if (href.startsWith('#')) {
        anchorLinks.push({ href, label, slideIdx: ent.slideIdx });
      } else {
        const { resolved } = resolveLinkTarget(href);
        const missing = !state.files.has(resolved);
        relLinks.push({ href, label, missing, slideIdx: ent.slideIdx });
      }
    }

    if (anchorLinks.length) {
      const ancBody = createOutlineSection('anchor', '📌 内部ジャンプ', anchorLinks.length);
      anchorLinks.forEach((lk) => {
        const item = document.createElement('div');
        item.className = 'outline-item';
        const slideNote = lk.slideIdx !== undefined ? ` (スライド${lk.slideIdx + 1})` : '';
        item.title = lk.href + slideNote;
        const sub = lk.slideIdx !== undefined ? `<span class="outline-link-sub">P${lk.slideIdx + 1}</span>` : '';
        item.innerHTML = `<span class="outline-slide-num">§</span><span class="outline-item-text">${escapeHtml(lk.label)}</span>${sub}`;
        item.onclick = (e) => navigateToHref(lk.href, getLinkOriginPoint(item, e));
        ancBody.appendChild(item);
      });
    }

    if (relLinks.length) {
      const relBody = createOutlineSection('rel', '🔗 相対リンク', relLinks.length);
      relLinks.forEach((lk) => {
        const item = document.createElement('div');
        item.className = 'outline-item' + (lk.missing ? ' outline-link-missing' : '');
        const slideNote = lk.slideIdx !== undefined ? ` (スライド${lk.slideIdx + 1})` : '';
        item.title = (lk.missing ? `未読込または存在しないパス: ${lk.href}` : lk.href) + slideNote;
        const icon = lk.missing ? '⚠' : '📄';
        const sub = lk.slideIdx !== undefined ? `<span class="outline-link-sub">P${lk.slideIdx + 1}</span>` : '';
        item.innerHTML = `<span class="outline-slide-num">${icon}</span><span class="outline-item-text">${escapeHtml(lk.label)}</span>${sub}`;
        item.onclick = (e) => navigateToHref(lk.href, getLinkOriginPoint(item, e));
        relBody.appendChild(item);
      });
    }

    if (extLinks.length) {
      const extBody = createOutlineSection('ext', '🌐 外部リンク', extLinks.length);
      extLinks.forEach((lk) => {
        const item = document.createElement('div');
        item.className = 'outline-item';
        const slideNote = lk.slideIdx !== undefined ? ` (スライド${lk.slideIdx + 1})` : '';
        item.title = lk.href + slideNote;
        item.innerHTML = `<span class="outline-item-text">${escapeHtml(lk.label)}</span>${lk.host ? `<span class="outline-link-sub">${escapeHtml(lk.host)}</span>` : ''}`;
        item.onclick = (e) => navigateToHref(lk.href, getLinkOriginPoint(item, e));
        extBody.appendChild(item);
      });
    }
    return anchorLinks.length + relLinks.length + extLinks.length;
  }

  function buildMarkdownOutline() {
    clearOutline();
    const headings = Array.from(el.contentArea.querySelectorAll('.md-body h1, .md-body h2, .md-body h3, .md-body h4'));
    if (headings.length) {
      const secBody = createOutlineSection('outline', '📑 アウトライン', headings.length);
      const root = { level: 0, children: [] };
      const stack = [root];
      headings.forEach((h, idx) => {
        if (!h.id) h.id = `mv-heading-${idx}`;
        const title = h.textContent.trim();
        const anchor = slugifyHeading(title) || h.id;
        if (!h.querySelector(':scope > .md-heading-anchor') && anchor) {
          const a = document.createElement('a');
          a.className = 'md-heading-anchor';
          a.href = state.activePath ? buildViewerHash(state.activePath, anchor) : `#${anchor}`;
          a.dataset.anchor = anchor;
          a.setAttribute('aria-label', `${title} へのリンク`);
          const defaultTitle = `リンクURLをコピー (#${anchor})`;
          a.title = defaultTitle;
          let copiedTimer = null;
          a.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            h.scrollIntoView({ behavior: 'smooth', block: 'start' });
            items.forEach((it, i) => it && it.classList.toggle('active', i === idx));
            if (state.activePath && anchor) updateViewerHistory(state.activePath, anchor, false);
            if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
              const targetUrl = state.activePath
                ? `${window.location.href.split('#')[0]}${buildViewerHash(state.activePath, anchor)}`
                : `${window.location.href.split('#')[0]}#${anchor}`;
              navigator.clipboard.writeText(targetUrl).then(() => {
                if (copiedTimer) clearTimeout(copiedTimer);
                a.classList.add('is-copied');
                a.title = 'リンクURLをコピーしました';
                copiedTimer = setTimeout(() => {
                  copiedTimer = null;
                  a.classList.remove('is-copied');
                  a.title = defaultTitle;
                }, 1500);
              }).catch(() => {});
            }
          });
          h.appendChild(a);
        }
        const level = Number(h.tagName[1]);
        while (stack.length > 1 && stack[stack.length - 1].level >= level) {
          stack.pop();
        }
        const node = { h, idx, level, children: [] };
        stack[stack.length - 1].children.push(node);
        stack.push(node);
      });

      const items = new Array(headings.length);
      function renderTreeNodes(nodes, container, depth) {
        nodes.forEach((node) => {
          const wrap = document.createElement('div');
          wrap.className = 'outline-tree-node';
          const item = document.createElement('div');
          item.className = 'outline-item' + (node.idx === 0 ? ' active' : '');
          item.style.paddingLeft = `${depth * 12 + 4}px`;
          const title = node.h.textContent.trim();
          item.title = title;
          if (node.children.length) {
            const chev = document.createElement('span');
            chev.className = 'outline-tree-chev';
            chev.textContent = '▾';
            chev.title = '折りたたむ / 展開';
            chev.onclick = (e) => {
              e.stopPropagation();
              wrap.classList.toggle('collapsed');
            };
            item.appendChild(chev);
          } else {
            const sp = document.createElement('span');
            sp.className = 'outline-tree-spacer';
            item.appendChild(sp);
          }
          const txtSpan = document.createElement('span');
          txtSpan.className = 'outline-item-text';
          txtSpan.textContent = title;
          item.appendChild(txtSpan);
          item.onclick = () => {
            node.h.scrollIntoView({ behavior: 'smooth', block: 'start' });
            items.forEach((it, i) => it && it.classList.toggle('active', i === node.idx));
            const anchor = slugifyHeading(title) || node.h.id;
            if (state.activePath && anchor) updateViewerHistory(state.activePath, anchor, false);
          };
          wrap.appendChild(item);
          items[node.idx] = item;
          if (node.children.length) {
            const cWrap = document.createElement('div');
            cWrap.className = 'outline-tree-children-wrap';
            const cInner = document.createElement('div');
            cInner.className = 'outline-tree-children';
            renderTreeNodes(node.children, cInner, depth + 1);
            cWrap.appendChild(cInner);
            wrap.appendChild(cWrap);
          }
          container.appendChild(wrap);
        });
      }
      renderTreeNodes(root.children, secBody, 0);

      const onScroll = () => {
        const topEdge = el.contentArea.getBoundingClientRect().top + 48;
        let activeIdx = 0;
        if (el.contentArea.scrollTop > 0 && el.contentArea.scrollTop + el.contentArea.clientHeight >= el.contentArea.scrollHeight - 4) {
          activeIdx = headings.length - 1;
        } else {
          for (let i = 0; i < headings.length; i++) {
            if (headings[i].getBoundingClientRect().top <= topEdge) activeIdx = i;
            else break;
          }
        }
        items.forEach((it, i) => it.classList.toggle('active', i === activeIdx));
        if (items[activeIdx]) items[activeIdx].scrollIntoView({ block: 'nearest' });
      };
      state.outlineScrollHandler = onScroll;
      el.contentArea.addEventListener('scroll', onScroll, { passive: true });
    }
    const linkCount = appendLinkSections();
    if (headings.length + linkCount > 0) attachOutlineToggleButton(true);
  }

  function extractSlideTitle(slideMd, idx) {
    const lines = slideMd.split(/\r?\n/);
    let inFence = false;
    let fallback = '';
    for (const raw of lines) {
      const line = raw.trim();
      if (/^```/.test(line)) { inFence = !inFence; continue; }
      if (inFence || !line) continue;
      if (/^<!--/.test(line) || /^!\[/.test(line) || /^---+$/.test(line)) continue;
      const clean = (s) => s.replace(/<[^>]+>/g, '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*]+)\*/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
      const hm = line.match(/^#{1,6}\s+(.+)$/);
      if (hm) {
        const t = clean(hm[1]);
        if (t) return t;
      }
      if (!fallback) {
        const t = clean(line.replace(/^(?:[-*+]|\d+\.)\s+/, ''));
        if (t) fallback = t;
      }
    }
    return fallback || `スライド ${idx + 1}`;
  }

  function updateMarpOutlineThumbScales() {
    if (!el.outlineList) return;
    el.outlineList.querySelectorAll('.outline-slide-thumb-wrap').forEach(wrap => {
      const w = wrap.clientWidth;
      const stage = wrap.firstElementChild;
      if (!stage || w <= 0) return;
      stage.style.transform = `scale(${w / 960})`;
    });
  }

  function buildMarpOutline(slidesRaw, rawText, filePath, gridEl = null, meta = {}) {
    clearOutline();
    if (slidesRaw.length) {
      const secBody = createOutlineSection('outline', '📑 アウトライン', slidesRaw.length);
      const useThumb = !!state.marpMiniPreview;
      const items = [];
      slidesRaw.forEach((sRaw, idx) => {
        const title = extractSlideTitle(sRaw, idx);
        const item = document.createElement('div');
        item.className = 'outline-item' + (useThumb ? ' has-thumb' : '') + (!state.slideGrid && idx === state.slideIndex ? ' active' : '');
        item.title = `${idx + 1}. ${title}`;
        if (useThumb) {
          const row = document.createElement('div');
          row.className = 'outline-slide-thumb-row';
          const numSpan = document.createElement('span');
          numSpan.className = 'outline-slide-num is-page';
          numSpan.textContent = String(idx + 1);
          const thumbWrap = document.createElement('div');
          thumbWrap.className = 'outline-slide-thumb-wrap';
          const thumbStage = document.createElement('div');
          thumbStage.className = 'outline-slide-thumb-stage';
          thumbStage.appendChild(buildSlideElement(sRaw, idx, slidesRaw.length, meta, filePath));
          thumbWrap.appendChild(thumbStage);
          row.append(numSpan, thumbWrap);
          const titleEl = document.createElement('div');
          titleEl.className = 'outline-thumb-title';
          titleEl.textContent = title;
          item.append(row, titleEl);
        } else {
          item.innerHTML = `<span class="outline-slide-num is-page">${idx + 1}</span><span class="outline-item-text">${escapeHtml(title)}</span>`;
        }
        item.onclick = () => {
          if (state.slideGrid && gridEl && gridEl.children[idx]) {
            gridEl.children[idx].scrollIntoView({ behavior: 'smooth', block: 'center' });
            items.forEach((it, i) => it.classList.toggle('active', i === idx));
          } else {
            state.slideIndex = idx;
            renderMarkdownFile(rawText, filePath);
          }
          updateViewerHistory(filePath, `slide-${idx + 1}`, false);
        };
        secBody.appendChild(item);
        items.push(item);
      });
      if (useThumb) {
        if (window.ResizeObserver && el.outlineList && !el.outlineList._thumbResizeBound) {
          el.outlineList._thumbResizeBound = true;
          new ResizeObserver(updateMarpOutlineThumbScales).observe(el.outlineList);
        }
        updateMarpOutlineThumbScales();
        requestAnimationFrame(updateMarpOutlineThumbScales);
        bindMarpSlideOverflowImageWatchers(secBody);
        finalizeDiagramsAndMath(secBody).then(() => scheduleMarpOverflowCheck(40)).catch(() => {});
      }
      if (!state.slideGrid && items[state.slideIndex]) {
        items[state.slideIndex].scrollIntoView({ block: 'nearest' });
      }
    }
    const linkCount = appendLinkSections(extractLinksFromSlides(slidesRaw));
    if (slidesRaw.length + linkCount > 0) attachOutlineToggleButton(true);
  }

  async function loadMarpThemeCss(themeName, baseFilePath) {
    if (!themeName) return '';
    const builtin = new Set(['default', 'dark', 'gaia', 'uncover']);
    if (builtin.has(themeName)) return '';
    const cssEntries = [];
    for (const [k, info] of state.files.entries()) {
      if (info.ext === 'css') cssEntries.push({ path: k, file: info.file });
    }
    if (!cssEntries.length) return '';

    const baseParts = (baseFilePath || '').split('/').slice(0, -1);
    const scoreEntry = (p) => {
      let s = 0;
      const fname = p.split('/').pop().toLowerCase();
      if (fname === `${themeName.toLowerCase()}.css`) s += 100;
      if (p.toLowerCase().includes('/themes/') || p.toLowerCase().startsWith('themes/')) s += 20;
      const pParts = p.split('/').slice(0, -1);
      let common = 0;
      while (common < baseParts.length && common < pParts.length && baseParts[common] === pParts[common]) common++;
      return s + common * 5;
    };
    cssEntries.sort((a, b) => scoreEntry(b.path) - scoreEntry(a.path));

    let matchedCss = '';
    for (const ent of cssEntries) {
      const text = await ent.file.text();
      const m = text.match(/\/\*\s*@theme\s+([^\s*]+)\s*\*\//);
      if (m && m[1].trim() === themeName) {
        matchedCss = text;
        break;
      }
    }
    if (!matchedCss) {
      const byName = cssEntries.find(e => e.path.split('/').pop().toLowerCase() === `${themeName.toLowerCase()}.css`);
      if (byName) matchedCss = await byName.file.text();
    }
    if (!matchedCss) return '';

    let css = matchedCss.replace(/@import\s+['"][^'"]+['"]\s*;/g, '');
    if (!css.includes('.marp-slide')) {
      const cls = `.marp-slide.theme-${themeName}`;
      css = css
        .replace(/(^|[},\s])section(\.[a-zA-Z0-9_-]+)?/g, (_, pre, mod) => `${pre}${cls}${mod ? `.class-${mod.slice(1)}` : ''}`)
        .replace(/(^|[},\s])header\b/g, `$1${cls} .marp-header`)
        .replace(/(^|[},\s])footer\b/g, `$1${cls} .marp-footer`);
    }
    return css;
  }

  const MARP_BUILTIN_THEMES = ['default', 'dark', 'gaia', 'uncover'];

  async function discoverMarpThemes(baseFilePath) {
    const builtinSet = new Set(MARP_BUILTIN_THEMES);
    const cssEntries = [];
    for (const [k, info] of state.files.entries()) {
      if (info.ext === 'css') cssEntries.push({ path: k, file: info.file });
    }
    const baseParts = (baseFilePath || '').split('/').slice(0, -1);
    const scoreEntry = (p) => {
      let s = 0;
      if (p.toLowerCase().includes('/themes/') || p.toLowerCase().startsWith('themes/')) s += 20;
      const pParts = p.split('/').slice(0, -1);
      let common = 0;
      while (common < baseParts.length && common < pParts.length && baseParts[common] === pParts[common]) common++;
      return s + common * 5;
    };
    cssEntries.sort((a, b) => scoreEntry(b.path) - scoreEntry(a.path) || a.path.localeCompare(b.path));

    const seen = new Set();
    const userThemes = [];
    for (const ent of cssEntries) {
      try {
        const text = await ent.file.text();
        const m = text.match(/\/\*\s*@theme\s+([^\s*]+)\s*\*\//);
        let name = m ? m[1].trim() : '';
        if (!name && (ent.path.toLowerCase().includes('/themes/') || ent.path.toLowerCase().startsWith('themes/'))) {
          name = (ent.path.split('/').pop() || '').replace(/\.css$/i, '');
        }
        if (!name || builtinSet.has(name) || seen.has(name)) continue;
        seen.add(name);
        userThemes.push({ name, path: ent.path });
      } catch (_) {}
    }
    return { userThemes, builtinThemes: MARP_BUILTIN_THEMES };
  }

  function updateMarpTempThemeBanner(originalTheme, active) {
    if (!el.marpTempThemeBanner || !el.marpTempThemeBannerText) return;
    if (!active || !state.marpTempTheme) {
      el.marpTempThemeBanner.classList.remove('visible');
      el.marpTempThemeBannerText.textContent = '';
      return;
    }
    const origLabel = originalTheme || '未指定 (default)';
    el.marpTempThemeBannerText.textContent = `🎨 一時テーマ表示中: ${state.marpTempTheme}（元のテーマ: ${origLabel}）`;
    el.marpTempThemeBanner.classList.add('visible');
  }

  if (el.marpTempThemeResetBtn) {
    el.marpTempThemeResetBtn.addEventListener('click', () => {
      state.marpTempTheme = null;
      if (state.activeMarpSlides) {
        renderMarkdownFile(state.activeMarpSlides.rawText, state.activeMarpSlides.filePath);
      } else {
        updateMarpTempThemeBanner('', false);
      }
    });
  }

  async function renderMarkdownFile(rawText, filePath, initialAnchor = '') {
    const { meta, body } = parseFrontmatter(rawText);
    const useSlide = (meta.marp === 'true');
    const originalTheme = (meta.theme || '').trim();
    const effectiveMeta = (useSlide && state.marpTempTheme) ? { ...meta, theme: state.marpTempTheme } : meta;
    state.activeDocPrintHeader = !(meta.print_header === 'false' || meta['print-header'] === 'false');
    updateMarpTempThemeBanner(originalTheme, useSlide && !state.mdShowRaw);

    let combinedCss = '';
    if (!state.mdShowRaw && useSlide && effectiveMeta.theme) {
      const themeCss = await loadMarpThemeCss(effectiveMeta.theme, filePath);
      if (state.activePath !== filePath) return;
      if (themeCss) {
        combinedCss += scopeDocumentCss(themeCss, '.marp-slide');
      }
    }
    if (!state.mdShowRaw && meta.css) {
      const docCss = await loadDocumentCssFiles(meta.css, filePath);
      if (state.activePath !== filePath) return;
      if (docCss) {
        combinedCss += (combinedCss ? '\n' : '') + scopeDocumentCss(docCss, useSlide ? '.marp-slide' : '.md-body');
      }
    }
    if (!state.mdShowRaw && meta.style) {
      const inlineStyle = scopeDocumentCss(meta.style, useSlide ? '.marp-slide' : '.md-body');
      combinedCss += (combinedCss ? '\n' : '') + inlineStyle;
    }

    const canReuseSingleSlideUi = !!(
      useSlide &&
      !state.mdShowRaw &&
      !state.slideGrid &&
      state.activeMarpSlides &&
      state.activeMarpSlides.filePath === filePath &&
      state.activeMarpSlides.rawText === rawText &&
      (state.activeMarpSlides.meta ? (state.activeMarpSlides.meta.theme || '') : '') === (effectiveMeta.theme || '') &&
      el.contentArea &&
      el.contentArea.querySelector('.slide-stage') &&
      !el.contentArea.querySelector('.slide-deck-grid') &&
      !!el.contentArea.querySelector('.compare-split') === !!state.splitCompare &&
      !!(el.outlineList && el.outlineList.querySelector('.outline-slide-thumb-wrap')) === !!state.marpMiniPreview &&
      el.outlineDock &&
      !el.outlineDock.classList.contains('hidden')
    );

    if (!canReuseSingleSlideUi) {
      resetSubbarAll();
      if (state.mdShowRaw) clearOutline();
      state.activeMarpSlides = null;
    }
    updateScrollTopBtn();

    const applyCustomStyle = () => {
      if (combinedCss) {
        if (!state.customStyleEl || state.customStyleEl.textContent !== combinedCss) {
          if (state.customStyleEl) state.customStyleEl.remove();
          state.customStyleEl = document.createElement('style');
          state.customStyleEl.textContent = combinedCss;
          document.head.appendChild(state.customStyleEl);
        }
      } else if (state.customStyleEl) {
        state.customStyleEl.remove();
        state.customStyleEl = null;
      }
    };

    if (!canReuseSingleSlideUi) {
      if (useSlide) {
        const gridBtn = document.createElement('button');
        setMenuCheckBtnState(gridBtn, '🗂️ 一覧表示', state.slideGrid);
        gridBtn.disabled = !!state.mdShowRaw;
        gridBtn.onclick = (e) => { e.stopPropagation(); setSlideGrid(!state.slideGrid); renderMarkdownFile(rawText, filePath); };
        addSubbarMenuBtn(gridBtn, false, 'top');

        const miniBtn = document.createElement('button');
        setMenuCheckBtnState(miniBtn, '🖼️ ミニプレビュー', state.marpMiniPreview);
        miniBtn.disabled = !!state.mdShowRaw;
        miniBtn.onclick = (e) => { e.stopPropagation(); setMarpMiniPreview(!state.marpMiniPreview); renderMarkdownFile(rawText, filePath); };
        addSubbarMenuBtn(miniBtn, false, 'top');
      }

      addCompareAndRawMenuItems({
        isRaw: state.mdShowRaw,
        onRedraw: () => renderMarkdownFile(rawText, filePath)
      });

      const presBtn = document.createElement('button');
      presBtn.textContent = '📽️ プレゼン表示';
      presBtn.onclick = async () => {
        closeSubbarMoreMenu();
        requestPresentationFullscreen();
        if (state.mdShowRaw || state.slideGrid || state.splitCompare) {
          setShowRaw(false);
          setSlideGrid(false);
          setSplitCompare(false);
          await renderMarkdownFile(rawText, filePath);
        }
        enterPresentationMode();
      };
      addSubbarMenuBtn(presBtn);

      const printBtn = document.createElement('button');
      printBtn.textContent = '🖨️ PDF / 印刷';
      printBtn.disabled = !!state.mdShowRaw;
      printBtn.title = '印刷レイアウト / PDF保存を開きます (Ctrl+P / Cmd+P)';
      printBtn.onclick = () => {
        closeSubbarMoreMenu();
        triggerPrint();
      };
      addSubbarMenuBtn(printBtn);

      if (useSlide) {
        const themePickerWrap = document.createElement('div');
        themePickerWrap.className = 'marp-theme-picker-wrap';
        const themeToggleBtn = document.createElement('button');
        themeToggleBtn.type = 'button';
        themeToggleBtn.className = 'dropdown-item marp-theme-toggle-btn';
        if (state.marpTempTheme) themeToggleBtn.classList.add('active');
        themeToggleBtn.disabled = !!state.mdShowRaw;
        themeToggleBtn.title = '表示確認用にテーマを一時切り替えします（ファイルは変更しません）';
        themeToggleBtn.innerHTML = `<span>🎨 テーマを一時変更${state.marpTempTheme ? ` (${escapeHtml(state.marpTempTheme)})` : ''}</span><span class="marp-theme-toggle-arrow">▸</span>`;
        const themePanel = document.createElement('div');
        themePanel.className = 'marp-theme-picker-panel';
        let themesLoaded = false;
        themeToggleBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const willOpen = !themePickerWrap.classList.contains('open');
          themePickerWrap.classList.toggle('open', willOpen);
          if (!willOpen || themesLoaded) return;
          themesLoaded = true;
          themePanel.innerHTML = '<div class="marp-theme-empty">読み込み中...</div>';
          const { userThemes, builtinThemes } = await discoverMarpThemes(filePath);
          themePanel.innerHTML = '';
          const activeThemeName = state.marpTempTheme || originalTheme || 'default';
          const origThemeName = originalTheme || 'default';
          if (state.marpTempTheme) {
            const resetItem = document.createElement('button');
            resetItem.type = 'button';
            resetItem.className = 'dropdown-item marp-theme-reset-item';
            resetItem.textContent = `↩ 元のテーマに戻す (${originalTheme || 'default'})`;
            resetItem.onclick = (ev) => {
              ev.stopPropagation();
              state.marpTempTheme = null;
              closeSubbarMoreMenu();
              renderMarkdownFile(rawText, filePath);
            };
            themePanel.appendChild(resetItem);
          }
          const makeOptBtn = (name, titlePath) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'dropdown-item has-check marp-theme-opt';
            const isCurrent = activeThemeName === name;
            const isOrig = origThemeName === name;
            if (isCurrent) b.classList.add('active');
            if (titlePath) b.title = titlePath;
            const checkSpan = `<span style="display:inline-block;width:16px;text-align:center;font-weight:700;color:var(--accent);flex-shrink:0;">${isCurrent ? '✓' : ''}</span>`;
            const origTag = isOrig ? '<span class="marp-theme-orig-tag">元</span>' : '';
            b.innerHTML = `<span class="marp-theme-opt-left"><span>${escapeHtml(name)}</span></span><span style="display:inline-flex;align-items:center;gap:6px;margin-left:auto;flex-shrink:0;">${origTag}${checkSpan}</span>`;
            b.onclick = (ev) => {
              ev.stopPropagation();
              if (name === originalTheme || (name === 'default' && !originalTheme)) {
                state.marpTempTheme = null;
              } else {
                state.marpTempTheme = name;
              }
              closeSubbarMoreMenu();
              renderMarkdownFile(rawText, filePath);
            };
            return b;
          };
          const userLabel = document.createElement('div');
          userLabel.className = 'marp-theme-group-label';
          userLabel.textContent = 'ユーザーテーマ';
          themePanel.appendChild(userLabel);
          if (userThemes.length) {
            userThemes.forEach(t => themePanel.appendChild(makeOptBtn(t.name, t.path)));
          } else {
            const emptyEl = document.createElement('div');
            emptyEl.className = 'marp-theme-empty';
            emptyEl.textContent = 'フォルダ内にテーマCSSなし';
            themePanel.appendChild(emptyEl);
          }
          const builtinLabel = document.createElement('div');
          builtinLabel.className = 'marp-theme-group-label';
          builtinLabel.textContent = 'ビルトインテーマ';
          themePanel.appendChild(builtinLabel);
          builtinThemes.forEach(name => themePanel.appendChild(makeOptBtn(name, `ビルトイン: ${name}`)));
        });
        themePickerWrap.append(themeToggleBtn, themePanel);
        el.subbarMoreFormatItems.appendChild(themePickerWrap);
      }
    }

    if (useSlide) {
      let deckTitle = (meta.title || '').trim();
      if (!deckTitle) {
        const firstSlide = splitMarpSlides(body)[0];
        if (firstSlide) {
          const extracted = extractSlideTitle(firstSlide, 0);
          if (extracted && extracted !== 'スライド 1') deckTitle = extracted;
        }
      }
      state.activeSlideTitle = deckTitle;
    } else {
      state.activeSlideTitle = '';
    }
    updateCurrentPathDisplay();

    if (state.mdShowRaw) {
      clearPrintMarpDeck();
      hideMarpNotesUI();
      applyCustomStyle();
      el.currentTypeBadge.textContent = useSlide ? 'MARP' : 'MD';
      renderCodeView(rawText, 'md', false);
      restoreOrMountCompareRightPane();
      return;
    }
    el.currentTypeBadge.textContent = useSlide ? 'MARP' : 'MD';

    if (!useSlide) {
      clearPrintMarpDeck();
      hideMarpNotesUI();
      const html = renderMdToHtml(body, filePath);
      applyCustomStyle();
      el.contentArea.innerHTML = `<div class="md-body">${html}</div>`;
      buildMarkdownOutline();
      syncPresCanvas();
      if (state.splitCompare) wrapCompareWithRaw(rawText, 'md');
      restoreOrMountCompareRightPane();
      updateTopbarScrollVisibility();
      await finalizeDiagramsAndMath(el.contentArea);
      return;
    }

    // Split slides by --- outside code fences
    const slidesRaw = splitMarpSlides(body);
    if (initialAnchor) {
      const anchorIdx = findMarpSlideIndexForAnchor(slidesRaw, initialAnchor);
      if (anchorIdx >= 0) state.slideIndex = anchorIdx;
    }
    state.activeMarpSlides = { slidesRaw, rawText, filePath, meta: effectiveMeta };

    if (state.slideGrid) {
      clearPrintMarpDeck();
      hideMarpNotesUI();
      const grid = document.createElement('div');
      grid.className = 'slide-deck-grid';
      slidesRaw.forEach((sRaw, idx) => {
        const card = document.createElement('div');
        card.className = 'slide-grid-card';
        const stage = document.createElement('div');
        stage.className = 'slide-grid-stage';
        stage.appendChild(buildSlideElement(sRaw, idx, slidesRaw.length, effectiveMeta, filePath));
        card.appendChild(stage);
        const notes = extractPresenterNotes(sRaw);
        if (notes.length > 0) {
          const notesBtn = document.createElement('button');
          notesBtn.type = 'button';
          notesBtn.className = 'slide-grid-notes-btn';
          notesBtn.title = notes.length > 1 ? `発表者ノート (${notes.length}件) を表示` : '発表者ノートを表示';
          notesBtn.setAttribute('aria-label', notesBtn.title);
          notesBtn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>${notes.length > 1 ? `<span class="slide-grid-notes-count">${notes.length}</span>` : ''}`;
          notesBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const isSameOpen = state.marpNotesOpen && state.marpGridNotesSlideIndex === idx;
            grid.querySelectorAll('.slide-grid-notes-btn.active').forEach(b => b.classList.remove('active'));
            if (isSameOpen) {
              state.marpNotesOpen = false;
              state.marpGridNotesSlideIndex = -1;
              if (el.marpNotesPopup) el.marpNotesPopup.classList.remove('open');
            } else {
              state.marpNotesOpen = true;
              state.marpGridNotesSlideIndex = idx;
              notesBtn.classList.add('active');
              updateMarpNotesUI(notes, idx, slidesRaw.length);
            }
          });
          card.appendChild(notesBtn);
        }
        grid.appendChild(card);
      });
      applyCustomStyle();
      el.contentArea.innerHTML = '';
      el.contentArea.appendChild(grid);
      const updateGridScales = () => updateSlideGridCardScales(grid);
      if (window.ResizeObserver) {
        new ResizeObserver(updateGridScales).observe(grid);
      }
      buildMarpOutline(slidesRaw, rawText, filePath, grid, effectiveMeta);
      bindMarpSlideOverflowImageWatchers(grid);
      await finalizeDiagramsAndMath(grid);
      if (state.splitCompare) wrapCompareWithRaw(rawText, 'md', { marpSlideIndex: -1 });
      updateGridScales();
      requestAnimationFrame(updateGridScales);
      scheduleMarpOverflowCheck(40);
      restoreOrMountCompareRightPane();
    } else {
      if (state.slideIndex >= slidesRaw.length) state.slideIndex = Math.max(0, slidesRaw.length - 1);
      const stage = document.createElement('div');
      stage.className = 'slide-stage';

      const controls = document.createElement('div');
      controls.className = 'slide-controls';
      const firstBtn = document.createElement('button');
      firstBtn.className = 'slide-first-btn';
      firstBtn.textContent = '⏮ 先頭';
      firstBtn.title = '先頭スライドへ (Home)';
      firstBtn.disabled = state.slideIndex === 0;
      firstBtn.onclick = () => { state.slideIndex = 0; renderMarkdownFile(rawText, filePath); };

      const prevBtn = document.createElement('button');
      prevBtn.className = 'slide-prev-btn';
      prevBtn.textContent = '◀ 前へ';
      prevBtn.disabled = state.slideIndex === 0;
      prevBtn.onclick = () => { state.slideIndex--; renderMarkdownFile(rawText, filePath); };

      const counter = document.createElement('span');
      counter.className = 'slide-counter';
      counter.textContent = `${state.slideIndex + 1} / ${slidesRaw.length}`;

      const nextBtn = document.createElement('button');
      nextBtn.className = 'slide-next-btn';
      nextBtn.textContent = '次へ ▶';
      nextBtn.disabled = state.slideIndex >= slidesRaw.length - 1;
      nextBtn.onclick = () => { state.slideIndex++; renderMarkdownFile(rawText, filePath); };

      const lastBtn = document.createElement('button');
      lastBtn.className = 'slide-last-btn';
      lastBtn.textContent = '末尾 ⏭';
      lastBtn.title = '最終スライドへ (End)';
      lastBtn.disabled = state.slideIndex >= slidesRaw.length - 1;
      lastBtn.onclick = () => { state.slideIndex = slidesRaw.length - 1; renderMarkdownFile(rawText, filePath); };

      controls.append(firstBtn, prevBtn, counter, nextBtn, lastBtn);
      const slideEl = buildSlideElement(slidesRaw[state.slideIndex], state.slideIndex, slidesRaw.length, effectiveMeta, filePath);
      if (state.activeSlideTitle) {
        const titleEl = document.createElement('div');
        titleEl.className = 'slide-deck-title';
        titleEl.textContent = state.activeSlideTitle;
        titleEl.title = state.activeSlideTitle;
        stage.appendChild(titleEl);
      }
      const slideFrame = document.createElement('div');
      slideFrame.className = 'marp-slide-frame';
      slideFrame.appendChild(slideEl);
      stage.append(slideFrame, controls);

      const notes = extractPresenterNotes(slidesRaw[state.slideIndex]);
      updateMarpNotesUI(notes, state.slideIndex, slidesRaw.length);

      applyCustomStyle();
      el.contentArea.innerHTML = '';
      el.contentArea.appendChild(stage);
      syncMarpSlideHistory(filePath, state.slideIndex);
      updatePresentationSlideScale();
      syncPresCanvas();
      if (canReuseSingleSlideUi) {
        const outlineSec = el.outlineList && el.outlineList.querySelector('.outline-section');
        if (outlineSec) {
          const items = Array.from(outlineSec.querySelectorAll('.outline-item'));
          items.forEach((it, i) => it.classList.toggle('active', i === state.slideIndex));
          if (items[state.slideIndex]) items[state.slideIndex].scrollIntoView({ block: 'nearest' });
        }
      } else {
        buildMarpOutline(slidesRaw, rawText, filePath, null, effectiveMeta);
      }
      bindMarpSlideOverflowImageWatchers(slideEl);
      await finalizeDiagramsAndMath(slideEl);
      scheduleMarpOverflowCheck(40);
      if (state.splitCompare) {
        wrapCompareWithRaw(rawText, 'md', { marpSlideIndex: state.slideIndex });
        updatePresentationSlideScale();
      }
      restoreOrMountCompareRightPane();
      preloadPrintMarpDeck();
    }
  }

  function splitMarpSlides(body) {
    const lines = body.split(/\r?\n/);
    const slides = [];
    let current = [];
    let inCode = false;
    for (const line of lines) {
      if (/^```/.test(line.trim())) inCode = !inCode;
      if (!inCode && /^---\s*$/.test(line.trim())) {
        slides.push(current.join('\n'));
        current = [];
      } else {
        current.push(line);
      }
    }
    slides.push(current.join('\n'));
    return slides.filter(s => s.trim().length > 0);
  }

  function extractPresenterNotes(slideMd) {
    const notes = [];
    const re = /<!--([\s\S]*?)-->/g;
    let m;
    while ((m = re.exec(slideMd)) !== null) {
      const inner = m[1].trim();
      if (/^(_?[a-zA-Z0-9_-]+:|fit$|scoped$)/.test(inner)) continue;
      if (inner) notes.push(inner);
    }
    return notes;
  }

  function buildSlideElement(slideMd, index, total, meta, filePath) {
    const slide = document.createElement('section');
    slide.className = 'marp-slide';
    if (meta.theme) slide.classList.add(`theme-${meta.theme}`);

    // Spot directives
    let bgColor = '';
    let textColor = '';
    let slideHeader = meta.header || '';
    let slideFooter = meta.footer || '';
    let slidePaginate = meta.paginate || '';
    const commentRe = /<!--([\s\S]*?)-->/g;
    let cm;
    while ((cm = commentRe.exec(slideMd)) !== null) {
      const lines = cm[1].split(/\r?\n/);
      for (const l of lines) {
        const kv = l.trim().match(/^_?(class|backgroundColor|color|header|footer|paginate):\s*(.*)$/);
        if (kv) {
          const val = kv[2].trim().replace(/^['"]|['"]$/g, '');
          if (kv[1] === 'class') val.split(/\s+/).filter(Boolean).forEach(c => slide.classList.add(`class-${c}`));
          if (kv[1] === 'backgroundColor') bgColor = val;
          if (kv[1] === 'color') textColor = val;
          if (kv[1] === 'header') slideHeader = val;
          if (kv[1] === 'footer') slideFooter = val;
          if (kv[1] === 'paginate') slidePaginate = val;
        }
      }
    }
    if (bgColor) slide.style.backgroundColor = bgColor;
    if (textColor) slide.style.color = textColor;

    // Detect Marp bg image syntax: ![bg left:40%](url) or ![bg right:45%](url) or ![bg](url)
    let splitLeft = null;
    let splitRight = null;
    let fullBg = null;
    const cleanedMd = slideMd.replace(/!\[([^\]]*bg[^\]]*)\]\(([^)]+)\)/gi, (full, alt, href) => {
      const resolved = resolveAssetUrl(href.trim(), filePath);
      const leftM = alt.match(/\bleft(?::(\d+%))?/i);
      const rightM = alt.match(/\bright(?::(\d+%))?/i);
      if (leftM) {
        splitLeft = { url: resolved, width: leftM[1] || '50%' };
      } else if (rightM) {
        splitRight = { url: resolved, width: rightM[1] || '50%' };
      } else {
        fullBg = resolved;
      }
      return '';
    });

    if (fullBg) {
      const bgDiv = document.createElement('div');
      bgDiv.className = 'marp-bg-full';
      bgDiv.style.backgroundImage = `url("${fullBg}")`;
      slide.appendChild(bgDiv);
    }
    if (splitLeft) {
      const d = document.createElement('div');
      d.className = 'marp-bg-split';
      d.style.width = splitLeft.width;
      d.style.backgroundImage = `url("${splitLeft.url}")`;
      slide.appendChild(d);
    }

    const inner = document.createElement('div');
    inner.className = 'marp-inner';
    inner.innerHTML = renderMdToHtml(cleanedMd, filePath);
    slide.appendChild(inner);

    if (splitRight) {
      const d = document.createElement('div');
      d.className = 'marp-bg-split';
      d.style.width = splitRight.width;
      d.style.backgroundImage = `url("${splitRight.url}")`;
      slide.appendChild(d);
    }

    if (slideHeader) {
      slide.classList.add('has-header');
      const h = document.createElement('div');
      h.className = 'marp-header';
      h.textContent = slideHeader;
      slide.appendChild(h);
    }
    if (slideFooter || slidePaginate === 'true') {
      const f = document.createElement('div');
      f.className = 'marp-footer';
      f.innerHTML = `<span>${escapeHtml(slideFooter)}</span><span>${slidePaginate === 'true' ? `${index + 1} / ${total}` : ''}</span>`;
      slide.appendChild(f);
    }

    return slide;
  }

  // Keyboard navigation for slides & normal Markdown scrolling
  window.addEventListener('keydown', (e) => {
    if (!state.activePath) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const active = document.activeElement;
    if (active && (['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName) || active.isContentEditable || active === el.fileList)) return;
    if (document.querySelector('.modal-backdrop.visible')) return;

    if (state.activeMarpSlides && !state.slideGrid && !state.mdShowRaw) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') {
        const nextBtn = document.querySelector('.slide-controls .slide-next-btn');
        if (nextBtn) {
          e.preventDefault();
          if (!nextBtn.disabled) nextBtn.click();
        }
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === 'Backspace') {
        const prevBtn = document.querySelector('.slide-controls .slide-prev-btn');
        if (prevBtn) {
          e.preventDefault();
          if (!prevBtn.disabled) prevBtn.click();
        }
      } else if (e.key === 'Home') {
        const firstBtn = document.querySelector('.slide-controls .slide-first-btn');
        if (firstBtn) {
          e.preventDefault();
          if (!firstBtn.disabled) firstBtn.click();
        }
      } else if (e.key === 'End') {
        const lastBtn = document.querySelector('.slide-controls .slide-last-btn');
        if (lastBtn) {
          e.preventDefault();
          if (!lastBtn.disabled) lastBtn.click();
        }
      }
      return;
    }

    const info = state.files.get(state.activePath);
    if (info && (info.ext === 'md' || info.ext === 'markdown') && !state.activeMarpSlides && !state.mdShowRaw) {
      const pageStep = Math.max(200, Math.round(el.contentArea.clientHeight * 0.85));
      const behavior = e.repeat ? 'auto' : 'smooth';
      if (e.key === ' ') {
        e.preventDefault();
        el.contentArea.scrollBy({ top: e.shiftKey ? -pageStep : pageStep, behavior });
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        el.contentArea.scrollBy({ top: pageStep, behavior });
      } else if (e.key === 'Backspace' || e.key === 'ArrowUp') {
        e.preventDefault();
        el.contentArea.scrollBy({ top: -pageStep, behavior });
      }
    }
  });

  // Wheel navigation for Marp 1-slide view
  (() => {
    let lastWheelNavAt = 0;
    let lastWheelEventAt = 0;
    let wheelDeltaAcc = 0;
    el.contentArea.addEventListener('wheel', (e) => {
      if (!state.activePath || !state.activeMarpSlides || state.slideGrid || state.mdShowRaw) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('.modal-backdrop.visible')) return;
      if (e.target && e.target.closest && e.target.closest('.compare-pane-right, .compare-resizer')) return;
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || e.deltaY === 0) return;

      const inner = e.target.closest('.marp-inner');
      if (inner && inner.scrollHeight > inner.clientHeight + 2) {
        const atTop = inner.scrollTop <= 1;
        const atBottom = inner.scrollTop + inner.clientHeight >= inner.scrollHeight - 2;
        if ((e.deltaY > 0 && !atBottom) || (e.deltaY < 0 && !atTop)) return;
      }

      e.preventDefault();
      const now = performance.now();
      if (now - lastWheelNavAt < 450) return;
      if (now - lastWheelEventAt > 220 || (wheelDeltaAcc !== 0 && Math.sign(wheelDeltaAcc) !== Math.sign(e.deltaY))) {
        wheelDeltaAcc = 0;
      }
      lastWheelEventAt = now;
      wheelDeltaAcc += e.deltaY;
      if (Math.abs(wheelDeltaAcc) < 100) return;

      const dir = wheelDeltaAcc > 0 ? 1 : -1;
      wheelDeltaAcc = 0;
      lastWheelNavAt = now;
      const btn = document.querySelector(dir > 0 ? '.slide-controls .slide-next-btn' : '.slide-controls .slide-prev-btn');
      if (btn && !btn.disabled) btn.click();
    }, { passive: false });
  })();

  // Auto-hide topbar on scroll for Markdown preview and Raw/Code view (single pane)
  let topbarAutoHideLockUntil = 0;
  function getTopbarScrollTarget() {
    if (!state.activePath || state.fileViewMode || state.presentationMode || state.splitCompare) return null;
    if (el.contentArea.querySelector(':scope > .compare-split')) return null;
    if (el.contentArea.querySelector(':scope > .md-body')) return el.contentArea;
    const codeWrap = el.contentArea.querySelector(':scope > .code-viewer > .code-viewer-wrap');
    if (codeWrap) return codeWrap;
    return null;
  }

  function updateTopbarScrollVisibility(e) {
    const target = getTopbarScrollTarget();
    if (!target) {
      document.body.classList.remove('topbar-scroll-hidden', 'topbar-hover-peek');
      return;
    }
    if (e && e.target && e.target !== target) return;
    const menuOpen = (el.fileDropdownMenu && el.fileDropdownMenu.classList.contains('visible')) ||
                     (el.topbarMoreMenu && el.topbarMoreMenu.classList.contains('visible'));
    if (menuOpen) {
      document.body.classList.remove('topbar-scroll-hidden', 'topbar-hover-peek');
      return;
    }
    const st = target.scrollTop || 0;
    const maxScroll = Math.max(0, (target.scrollHeight || 0) - (target.clientHeight || 0));
    const isHidden = document.body.classList.contains('topbar-scroll-hidden');
    if (!isHidden) {
      if (st > 56 && maxScroll > 140) {
        document.body.classList.add('topbar-scroll-hidden');
        topbarAutoHideLockUntil = performance.now() + 420;
      }
    } else if (st <= 12 && performance.now() >= topbarAutoHideLockUntil) {
      document.body.classList.remove('topbar-scroll-hidden', 'topbar-hover-peek');
    }
  }
  el.contentArea.addEventListener('scroll', updateTopbarScrollVisibility, { capture: true, passive: true });

  // Peek hidden topbar on hover over subbar (filename bar) and keep visible while hovering topbar/subbar
  (() => {
    const topbarEl = document.querySelector('header.topbar');
    const subbarEl = el.subbar;
    if (!topbarEl || !subbarEl) return;
    let hideTimer = null;

    const clearHideTimer = () => {
      if (hideTimer !== null) {
        clearTimeout(hideTimer);
        hideTimer = null;
      }
    };

    const isAnyTopMenuOpen = () => !!(
      (el.fileDropdownMenu && el.fileDropdownMenu.classList.contains('visible')) ||
      (el.topbarMoreMenu && el.topbarMoreMenu.classList.contains('visible')) ||
      (el.subbarMoreMenu && el.subbarMoreMenu.classList.contains('visible'))
    );

    const showPeek = () => {
      clearHideTimer();
      if (state.fileViewMode || state.presentationMode) return;
      if (document.body.classList.contains('topbar-scroll-hidden')) {
        document.body.classList.add('topbar-hover-peek');
      }
    };

    const scheduleHidePeek = () => {
      clearHideTimer();
      hideTimer = setTimeout(() => {
        hideTimer = null;
        if (topbarEl.matches(':hover') || subbarEl.matches(':hover') || isAnyTopMenuOpen()) return;
        document.body.classList.remove('topbar-hover-peek');
      }, 160);
    };

    subbarEl.addEventListener('mouseenter', showPeek);
    topbarEl.addEventListener('mouseenter', () => {
      if (document.body.classList.contains('topbar-hover-peek')) {
        clearHideTimer();
      }
    });
    const onLeave = (e) => {
      const next = e.relatedTarget;
      if (!next) {
        clearHideTimer();
        return;
      }
      if (topbarEl.contains(next) || subbarEl.contains(next)) return;
      if (document.body.classList.contains('topbar-hover-peek')) {
        scheduleHidePeek();
      }
    };
    subbarEl.addEventListener('mouseleave', onLeave);
    topbarEl.addEventListener('mouseleave', onLeave);

    document.addEventListener('mouseover', (e) => {
      if (!document.body.classList.contains('topbar-hover-peek')) return;
      const target = e.target;
      if (target && (topbarEl.contains(target) || subbarEl.contains(target))) {
        clearHideTimer();
        return;
      }
      if (isAnyTopMenuOpen()) return;
      scheduleHidePeek();
    }, { passive: true });

    if (typeof MutationObserver === 'function') {
      const menuObserver = new MutationObserver(() => {
        if (!document.body.classList.contains('topbar-hover-peek')) return;
        if (!isAnyTopMenuOpen() && !topbarEl.matches(':hover') && !subbarEl.matches(':hover')) {
          scheduleHidePeek();
        }
      });
      [el.fileDropdownMenu, el.topbarMoreMenu, el.subbarMoreMenu].filter(Boolean).forEach((m) => {
        menuObserver.observe(m, { attributes: true, attributeFilter: ['class'] });
      });
    }
  })();

  // Scroll-to-top floating button for Markdown preview and Raw/Code view
  function getScrollTopTarget() {
    if (!state.activePath || state.presentationMode) return null;
    const info = state.files.get(state.activePath);
    if (!info) return null;
    const isMdScrollable = !!((info.ext === 'md' || info.ext === 'markdown') && (!state.activeMarpSlides || state.slideGrid) && !state.mdShowRaw);
    if (isMdScrollable) return el.contentArea;
    const codeWrap = el.contentArea.querySelector(':scope > .code-viewer > .code-viewer-wrap, :scope > .compare-split > .compare-pane-left > .code-viewer > .code-viewer-wrap');
    if (codeWrap) return codeWrap;
    return null;
  }

  function updateScrollTopBtn(e) {
    updateTopbarScrollVisibility(e);
    if (!el.scrollTopBtn) return;
    const target = getScrollTopTarget();
    if (e && e.target && target && e.target !== target) return;
    const show = !!(target && target.scrollTop > 240);
    el.scrollTopBtn.classList.toggle('visible', show);
  }
  el.contentArea.addEventListener('scroll', updateScrollTopBtn, { capture: true, passive: true });
  if (el.scrollTopBtn) {
    el.scrollTopBtn.addEventListener('click', () => {
      const target = getScrollTopTarget();
      if (target) target.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

