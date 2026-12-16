  /**
   * 09-folder-search.js — フォルダ内全文検索モーダル、.gitignoreマッチャー、検索結果簡易プレビュー（IIFE終端）
   * 依存: 01-core-state.js, 05-markdown-and-preview.js, 06-outline-and-marp.js
   */
  // --- Folder Full-Text Search & .gitignore Matcher ---
  function globToGitignoreRegex(pattern, anchored) {
    let re = '';
    let i = 0;
    const len = pattern.length;
    while (i < len) {
      const ch = pattern[i];
      if (ch === '\\' && i + 1 < len) {
        re += pattern[i + 1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        i += 2;
        continue;
      }
      if (ch === '*') {
        if (pattern[i + 1] === '*') {
          if (pattern[i + 2] === '/') {
            re += '(?:.*/)?';
            i += 3;
            continue;
          }
          re += '.*';
          i += 2;
          continue;
        }
        re += '[^/]*';
        i++;
        continue;
      }
      if (ch === '?') {
        re += '[^/]';
        i++;
        continue;
      }
      if (ch === '[') {
        const close = pattern.indexOf(']', i + 1);
        if (close > i + 1) {
          let cls = pattern.slice(i + 1, close);
          if (cls.startsWith('!')) cls = '^' + cls.slice(1);
          re += `[${cls}]`;
          i = close + 1;
          continue;
        }
      }
      re += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      i++;
    }
    if (anchored) {
      return new RegExp(`^${re}$`);
    }
    return new RegExp(`(?:^|/)${re}$`);
  }

  function compileGitignoreRules(text) {
    const rules = [];
    const lines = String(text || '').split(/\r?\n/);
    for (const rawLine of lines) {
      let line = rawLine.replace(/(?<!\\)\s+$/, '');
      if (!line || line.startsWith('#')) continue;
      let negated = false;
      if (line.startsWith('!')) {
        negated = true;
        line = line.slice(1);
      } else if (line.startsWith('\\#') || line.startsWith('\\!')) {
        line = line.slice(1);
      }
      if (!line) continue;
      let dirOnly = false;
      if (line.endsWith('/')) {
        dirOnly = true;
        line = line.slice(0, -1);
      }
      if (!line) continue;
      let anchored = false;
      if (line.startsWith('/')) {
        anchored = true;
        line = line.slice(1);
      } else if (line.includes('/')) {
        anchored = true;
      }
      if (!line) continue;
      try {
        rules.push({
          negated,
          dirOnly,
          regex: globToGitignoreRegex(line, anchored)
        });
      } catch (_) {}
    }
    return rules;
  }

  async function buildGitignoreMap(gitignoreRaw) {
    const map = new Map();
    if (!gitignoreRaw || !gitignoreRaw.length) return map;
    for (const { norm, file } of gitignoreRaw) {
      try {
        const text = await file.text();
        const rules = compileGitignoreRules(text);
        if (!rules.length) continue;
        const idx = norm.lastIndexOf('/');
        const baseDir = idx >= 0 ? norm.slice(0, idx) : '';
        map.set(baseDir, rules);
      } catch (_) {}
    }
    return map;
  }

  function evalGitignoreRules(rules, targetPath, isDir) {
    let matched = null;
    for (const r of rules) {
      if (r.dirOnly && !isDir) continue;
      if (r.regex.test(targetPath)) {
        matched = !r.negated;
      }
    }
    return matched;
  }

  function isIgnoredByGitignore(relPath, gitignoreMap, isDir = false) {
    if (!gitignoreMap || gitignoreMap.size === 0) return false;
    const parts = relPath.split('/');
    const baseDirs = [''];
    for (let i = 0; i < parts.length - 1; i++) {
      baseDirs.push(parts.slice(0, i + 1).join('/'));
    }
    let ignored = false;
    for (const baseDir of baseDirs) {
      const rules = gitignoreMap.get(baseDir);
      if (!rules || !rules.length) continue;
      const subPath = baseDir ? relPath.slice(baseDir.length + 1) : relPath;
      const subParts = subPath.split('/');
      for (let i = 0; i < subParts.length - 1; i++) {
        const dirPrefix = subParts.slice(0, i + 1).join('/');
        const res = evalGitignoreRules(rules, dirPrefix, true);
        if (res !== null) ignored = res;
      }
      const fileRes = evalGitignoreRules(rules, subPath, isDir);
      if (fileRes !== null) ignored = fileRes;
    }
    return ignored;
  }

  const FS_BINARY_EXTS = new Set(['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp', 'ico']);
  const FS_EXT_CATEGORIES = {
    doc: new Set(['md', 'markdown', 'txt', 'yaml', 'yml', 'toml', 'ini', 'conf', 'env', 'properties', 'diff', 'patch']),
    render: new Set(['html', 'htm', 'xhtml', 'svg', 'mmd', 'mermaid', 'css', 'scss', 'less', 'tex', 'latex', 'srt', 'vtt']),
    data: new Set(['json', 'jsonl', 'xml', 'xsl', 'xslt', 'csv', 'tsv', 'log']),
    lang: new Set(['js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'rb', 'go', 'rs', 'java', 'kt', 'c', 'cpp', 'h', 'hpp', 'cs', 'php', 'sh', 'bash', 'zsh', 'ps1', 'bat', 'cmd', 'sql', 'dockerfile', 'makefile'])
  };
  function getFolderSearchCategory(ext) {
    if (FS_EXT_CATEGORIES.doc.has(ext)) return 'doc';
    if (FS_EXT_CATEGORIES.render.has(ext)) return 'render';
    if (FS_EXT_CATEGORIES.data.has(ext)) return 'data';
    return 'lang';
  }
  const FS_CHUNK_SCAN_BYTES = 4 * 1024 * 1024;
  const FS_MD_MAX_SCAN_BYTES = 16 * 1024 * 1024;
  const FS_PREVIEW_EXCERPT_THRESHOLD = 2 * 1024 * 1024;
  const FS_PREVIEW_EXCERPT_RADIUS = 100;
  const FS_MAX_MATCHES_PER_FILE = 200;
  const FS_MAX_TOTAL_MATCHES = 5000;
  const FS_CONCURRENCY = 6;

  function getFolderSearchScanLimit(info) {
    const isMd = info && (info.ext === 'md' || info.ext === 'markdown');
    return isMd ? FS_MD_MAX_SCAN_BYTES : FS_CHUNK_SCAN_BYTES;
  }

  function formatScanMb(bytes) {
    if (bytes >= 1024 * 1024) {
      const mb = bytes / (1024 * 1024);
      return `${mb >= 10 ? Math.round(mb) : Math.round(mb * 10) / 10}MB`;
    }
    return `${Math.max(1, Math.round(bytes / 1024))}KB`;
  }

  async function readFolderSearchScanText(file, limitBytes) {
    if (file.size <= limitBytes) {
      return { text: await file.text(), partial: false, scannedBytes: file.size };
    }
    const buf = await file.slice(0, limitBytes).arrayBuffer();
    const u8 = new Uint8Array(buf);
    let cut = u8.length;
    for (let i = u8.length - 1; i >= 0; i--) {
      if (u8[i] === 0x0A) { cut = i + 1; break; }
    }
    const sliceU8 = cut > 0 ? u8.subarray(0, cut) : u8;
    const text = new TextDecoder('utf-8', { fatal: false }).decode(sliceU8);
    return { text, partial: true, scannedBytes: sliceU8.length };
  }

  async function readPreviewExcerpt(file, targetLine, radius = FS_PREVIEW_EXCERPT_RADIUS) {
    const target = Math.max(1, Number(targetLine) || 1);
    const startLine = Math.max(1, target - radius);
    const endLine = target + radius;
    const decoder = new TextDecoder('utf-8', { fatal: false });
    const chunkBytes = FS_CHUNK_SCAN_BYTES;
    let offset = 0;
    let lineNo = 1;
    let carry = new Uint8Array(0);
    const collected = [];
    while (offset < file.size) {
      const nextEnd = Math.min(file.size, offset + chunkBytes);
      const u8 = new Uint8Array(await file.slice(offset, nextEnd).arrayBuffer());
      const isEof = nextEnd >= file.size;
      const combined = carry.length ? (() => { const c = new Uint8Array(carry.length + u8.length); c.set(carry, 0); c.set(u8, carry.length); return c; })() : u8;
      let proc = combined;
      if (!isEof) {
        let lastNl = -1;
        for (let i = combined.length - 1; i >= 0; i--) {
          if (combined[i] === 0x0A) { lastNl = i; break; }
        }
        if (lastNl === -1) {
          carry = combined;
          offset = nextEnd;
          continue;
        }
        proc = combined.subarray(0, lastNl + 1);
        carry = combined.slice(lastNl + 1);
      } else {
        carry = new Uint8Array(0);
      }
      const text = decoder.decode(proc);
      const lines = text.split('\n');
      if (!isEof && lines.length && lines[lines.length - 1] === '') lines.pop();
      for (let i = 0; i < lines.length; i++) {
        const ln = lineNo++;
        const s = lines[i].endsWith('\r') ? lines[i].slice(0, -1) : lines[i];
        if (ln >= startLine && ln <= endLine) collected.push(s);
        if (ln > endLine) break;
      }
      if (lineNo > endLine) break;
      offset = nextEnd;
    }
    return {
      text: collected.join('\n'),
      startLine,
      endLine: startLine + Math.max(0, collected.length - 1)
    };
  }
  const FS_STORAGE_KEYS = {
    gitignore: 'mv_fs_gitignore',
    caseSensitive: 'mv_fs_case',
    subdirOnly: 'mv_fs_subdir',
    catDoc: 'mv_fs_cat_doc',
    catRender: 'mv_fs_cat_render',
    catData: 'mv_fs_cat_data',
    catLang: 'mv_fs_cat_lang',
    leftWidth: 'mv_fs_left_w'
  };

  function loadFolderSearchOptions() {
    try {
      if (el.folderSearchGitignoreChk) {
        const storedGi = localStorage.getItem(FS_STORAGE_KEYS.gitignore);
        el.folderSearchGitignoreChk.checked = storedGi === null ? true : storedGi === '1';
      }
      if (el.folderSearchCaseChk) {
        el.folderSearchCaseChk.checked = localStorage.getItem(FS_STORAGE_KEYS.caseSensitive) === '1';
      }
      if (el.folderSearchSubdirChk) {
        el.folderSearchSubdirChk.checked = localStorage.getItem(FS_STORAGE_KEYS.subdirOnly) === '1';
      }
      const catPairs = [
        [el.folderSearchCatDocChk, FS_STORAGE_KEYS.catDoc],
        [el.folderSearchCatRenderChk, FS_STORAGE_KEYS.catRender],
        [el.folderSearchCatDataChk, FS_STORAGE_KEYS.catData],
        [el.folderSearchCatLangChk, FS_STORAGE_KEYS.catLang]
      ];
      for (const [chk, key] of catPairs) {
        if (!chk) continue;
        const v = localStorage.getItem(key);
        chk.checked = v === null ? true : v === '1';
      }
      const savedW = localStorage.getItem(FS_STORAGE_KEYS.leftWidth);
      if (savedW && el.folderSearchResults) {
        el.folderSearchResults.style.setProperty('--fs-left-w', savedW);
      }
    } catch (_) {}
  }

  function saveFolderSearchOptions() {
    try {
      if (el.folderSearchGitignoreChk) {
        localStorage.setItem(FS_STORAGE_KEYS.gitignore, el.folderSearchGitignoreChk.checked ? '1' : '0');
      }
      if (el.folderSearchCaseChk) {
        localStorage.setItem(FS_STORAGE_KEYS.caseSensitive, el.folderSearchCaseChk.checked ? '1' : '0');
      }
      if (el.folderSearchSubdirChk) {
        localStorage.setItem(FS_STORAGE_KEYS.subdirOnly, el.folderSearchSubdirChk.checked ? '1' : '0');
      }
      if (el.folderSearchCatDocChk) {
        localStorage.setItem(FS_STORAGE_KEYS.catDoc, el.folderSearchCatDocChk.checked ? '1' : '0');
      }
      if (el.folderSearchCatRenderChk) {
        localStorage.setItem(FS_STORAGE_KEYS.catRender, el.folderSearchCatRenderChk.checked ? '1' : '0');
      }
      if (el.folderSearchCatDataChk) {
        localStorage.setItem(FS_STORAGE_KEYS.catData, el.folderSearchCatDataChk.checked ? '1' : '0');
      }
      if (el.folderSearchCatLangChk) {
        localStorage.setItem(FS_STORAGE_KEYS.catLang, el.folderSearchCatLangChk.checked ? '1' : '0');
      }
    } catch (_) {}
  }

  function clearFolderSearchPreviewStyle() {
    if (state.folderSearch.styleEl) {
      state.folderSearch.styleEl.remove();
      state.folderSearch.styleEl = null;
    }
  }

  function resetFolderSearchPreview() {
    state.folderSearch.selectedPath = null;
    state.folderSearch.selectedLine = null;
    state.folderSearch.previewSeq++;
    clearFolderSearchPreviewStyle();
    if (el.folderSearchPreviewPath) el.folderSearchPreviewPath.textContent = 'プレビュー未選択';
    if (el.folderSearchPreviewBadge) {
      el.folderSearchPreviewBadge.style.display = 'none';
      el.folderSearchPreviewBadge.textContent = '';
    }
    if (el.folderSearchPreviewModeBtn) el.folderSearchPreviewModeBtn.style.display = 'none';
    if (el.folderSearchOpenMainBtn) el.folderSearchOpenMainBtn.disabled = true;
    if (el.folderSearchPreviewBody) {
      el.folderSearchPreviewBody.innerHTML = '<div class="fs-empty-hint">左側の検索結果からファイルまたは行をクリックすると、ここにプレビューが表示されます。</div>';
    }
  }

  function getSelectedFolderPath() {
    const sel = state.selectedTreePath;
    if (!sel || state.files.has(sel)) return null;
    const prefix = sel.endsWith('/') ? sel : `${sel}/`;
    for (const p of state.files.keys()) {
      if (p.startsWith(prefix)) return sel;
    }
    if (Array.isArray(state.visibleTreeItems) && state.visibleTreeItems.some(it => it.type === 'dir' && it.path === sel)) {
      return sel;
    }
    return null;
  }

  function updateFolderSearchSubdirOption() {
    const selectedFolder = getSelectedFolderPath();
    const subdirActive = !!(selectedFolder && el.folderSearchSubdirChk && el.folderSearchSubdirChk.checked);
    if (el.folderSearchSubdirOpt) {
      el.folderSearchSubdirOpt.style.display = selectedFolder ? '' : 'none';
    }
    if (el.folderSearchSubdirTip) {
      el.folderSearchSubdirTip.innerHTML = selectedFolder
        ? `ファイル一覧で選択中のフォルダ（<code>${escapeHtml(selectedFolder)}</code>）配下（サブフォルダ含む）のみを検索対象にします。`
        : 'ファイル一覧で選択中のフォルダ配下（サブフォルダ含む）のみを検索対象にします。';
    }
    if (el.folderSearchModalTitle) {
      el.folderSearchModalTitle.textContent = subdirActive
        ? `🔍 フォルダ内全文検索 (${selectedFolder})`
        : '🔍 フォルダ内全文検索';
    }
  }

  function openFolderSearchModal() {
    if (!el.folderSearchModal) return;
    closeFileDropdown();
    loadFolderSearchOptions();
    updateFolderSearchSubdirOption();
    el.folderSearchModal.classList.add('visible');
    if (state.files.size === 0 && el.folderSearchResults && !state.folderSearch.results.length) {
      el.folderSearchResults.innerHTML = '<div class="fs-empty-hint">フォルダが開かれていません。<br>先に「ファイル → フォルダを開く」からフォルダを読み込んでください。</div>';
    }
    if (el.folderSearchInput) {
      updateFolderSearchClearBtn();
      setTimeout(() => {
        el.folderSearchInput.focus();
        el.folderSearchInput.select();
      }, 20);
    }
  }

  let partialModalKeyHandler = null;

  function closePartialFilesModal() {
    const existing = document.querySelector('.fs-partial-modal-backdrop');
    if (existing) existing.remove();
    if (partialModalKeyHandler) {
      window.removeEventListener('keydown', partialModalKeyHandler, true);
      partialModalKeyHandler = null;
    }
  }

  function openPartialFilesModal(partialFiles) {
    if (!partialFiles || !partialFiles.length) return;
    closePartialFilesModal();
    const backdrop = document.createElement('div');
    backdrop.className = 'fs-partial-modal-backdrop';

    const modal = document.createElement('div');
    modal.className = 'fs-partial-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', '一部のみ検索したファイル一覧');

    const hdr = document.createElement('div');
    hdr.className = 'fs-partial-modal-hdr';
    const title = document.createElement('span');
    title.textContent = `⚠️ 一部のみ検索したファイル（スキャン上限超過: ${partialFiles.length} 件）`;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'fs-partial-modal-close';
    closeBtn.title = '閉じる (Esc)';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', closePartialFilesModal);
    hdr.append(title, closeBtn);

    const note = document.createElement('div');
    note.className = 'fs-partial-note';
    note.textContent = '通常ファイルは先頭 4MB、Markdown/Marp は先頭 16MB まで検索しました。後半を含めて検索するにはファイルをクリックして開き、Ctrl/Cmd + F を使用してください。';

    const list = document.createElement('div');
    list.className = 'fs-partial-list';
    for (const pf of partialFiles) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fs-partial-item';
      btn.title = `${pf.path} を本体で開く`;
      const hitBadge = pf.matchCount > 0 ? ` · ${pf.matchCount}${pf.truncated ? '+' : ''}件一致` : '';
      btn.innerHTML = `<span class="fs-partial-path">📄 ${escapeHtml(pf.path)}</span><span class="fs-partial-meta">${formatScanMb(pf.scannedBytes)} / ${formatScanMb(pf.totalBytes)}${hitBadge}</span>`;
      btn.addEventListener('click', async () => {
        const rawQuery = el.folderSearchInput ? el.folderSearchInput.value : '';
        const parsed = parseFolderSearchQuery(rawQuery);
        const findTerm = parsed.allPositiveTerms[0] || rawQuery;
        const caseSensitive = !!(el.folderSearchCaseChk && el.folderSearchCaseChk.checked);
        closePartialFilesModal();
        closeFolderSearchModal();
        await openFile(pf.path);
        if (findTerm) {
          state.findQuery = findTerm;
          state.findCase = caseSensitive;
          if (el.findInput) el.findInput.value = findTerm;
          if (el.findCaseBtn) el.findCaseBtn.classList.toggle('active', caseSensitive);
          if (!state.virtualFindApi) runDocumentFind(false);
          else state.virtualFindApi.redraw();
        }
      });
      list.appendChild(btn);
    }

    modal.append(hdr, note, list);
    backdrop.appendChild(modal);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closePartialFilesModal();
    });
    partialModalKeyHandler = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closePartialFilesModal();
      }
    };
    window.addEventListener('keydown', partialModalKeyHandler, true);
    document.body.appendChild(backdrop);
  }

  function closeFolderSearchModal() {
    if (!el.folderSearchModal) return;
    closePartialFilesModal();
    stopFolderSearch();
    el.folderSearchModal.classList.remove('visible');
    clearFolderSearchPreviewStyle();
  }

  function stopFolderSearch() {
    state.folderSearch.seq++;
    state.folderSearch.running = false;
    if (el.folderSearchRunBtn) el.folderSearchRunBtn.disabled = false;
    if (el.folderSearchStopBtn) el.folderSearchStopBtn.style.display = 'none';
  }

  function buildHighlightedSnippetHtml(lineText, matches) {
    if (!matches || !matches.length) return escapeHtml(lineText);
    const firstStart = matches[0].start;
    let sliceStart = 0;
    let prefix = '';
    if (firstStart > 40) {
      sliceStart = firstStart - 24;
      prefix = '…';
    }
    const sliceEnd = Math.min(lineText.length, sliceStart + 220);
    const suffix = sliceEnd < lineText.length ? '…' : '';
    let html = prefix;
    let cursor = sliceStart;
    for (const m of matches) {
      if (m.end <= sliceStart || m.start >= sliceEnd) continue;
      const s = Math.max(m.start, sliceStart);
      const e = Math.min(m.end, sliceEnd);
      if (s > cursor) html += escapeHtml(lineText.slice(cursor, s));
      html += `<mark class="fs-hl">${escapeHtml(lineText.slice(s, e))}</mark>`;
      cursor = e;
    }
    if (cursor < sliceEnd) html += escapeHtml(lineText.slice(cursor, sliceEnd));
    return html + suffix;
  }

  function parseFolderSearchQuery(rawQuery) {
    const tokens = [];
    const s = String(rawQuery || '').trim();
    let i = 0;
    while (i < s.length) {
      while (i < s.length && /[\s\u3000]/.test(s[i])) i++;
      if (i >= s.length) break;
      let neg = false;
      if (s[i] === '-' && i + 1 < s.length && !/[\s\u3000]/.test(s[i + 1])) {
        neg = true;
        i++;
      }
      if (s[i] === '"' || s[i] === '\u201c') {
        const quoteChar = s[i] === '"' ? '"' : '\u201d';
        i++;
        let buf = '';
        while (i < s.length && s[i] !== quoteChar) {
          if (s[i] === '\\' && i + 1 < s.length) {
            buf += s[i + 1];
            i += 2;
          } else {
            buf += s[i];
            i++;
          }
        }
        if (i < s.length && s[i] === quoteChar) i++;
        if (buf) tokens.push({ type: neg ? 'not' : 'term', value: buf });
      } else {
        let buf = '';
        while (i < s.length && !/[\s\u3000]/.test(s[i])) {
          buf += s[i];
          i++;
        }
        if (!neg && (buf === 'OR' || buf === '|')) {
          tokens.push({ type: 'or' });
        } else if (buf) {
          tokens.push({ type: neg ? 'not' : 'term', value: buf });
        }
      }
    }
    const andGroups = [];
    const notTerms = [];
    let currentOrGroup = null;
    let expectOr = false;
    for (const tok of tokens) {
      if (tok.type === 'not') {
        notTerms.push(tok.value);
        expectOr = false;
      } else if (tok.type === 'or') {
        if (currentOrGroup && currentOrGroup.length) expectOr = true;
      } else if (tok.type === 'term') {
        if (expectOr && currentOrGroup) {
          currentOrGroup.push(tok.value);
          expectOr = false;
        } else {
          currentOrGroup = [tok.value];
          andGroups.push(currentOrGroup);
        }
      }
    }
    const seen = new Set();
    const allPositiveTerms = [];
    for (const grp of andGroups) {
      for (const t of grp) {
        if (!seen.has(t)) {
          seen.add(t);
          allPositiveTerms.push(t);
        }
      }
    }
    return { andGroups, notTerms, allPositiveTerms };
  }

  function buildFolderSearchTermsRegex(terms, caseSensitive) {
    const list = (Array.isArray(terms) ? terms : [terms]).filter(Boolean);
    if (!list.length) return null;
    const sorted = [...new Set(list)].sort((a, b) => b.length - a.length);
    const pattern = sorted.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    return new RegExp(pattern, caseSensitive ? 'g' : 'gi');
  }

  function highlightDomMatches(rootEl, queryOrTerms, caseSensitive) {
    const re = buildFolderSearchTermsRegex(queryOrTerms, caseSensitive);
    if (!rootEl || !re) return [];
    const marks = [];
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue) return NodeFilter.FILTER_REJECT;
        const p = node.parentElement;
        if (!p) return NodeFilter.FILTER_REJECT;
        const tag = p.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'MARK') return NodeFilter.FILTER_REJECT;
        if (p.closest('mjx-container')) return NodeFilter.FILTER_REJECT;
        if (p.closest('svg') && !p.closest('foreignObject')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const textNodes = [];
    let cur;
    while ((cur = walker.nextNode())) {
      re.lastIndex = 0;
      if (re.test(cur.nodeValue)) textNodes.push(cur);
    }
    for (const node of textNodes) {
      const text = node.nodeValue;
      re.lastIndex = 0;
      let pos = 0;
      let m;
      const frag = document.createDocumentFragment();
      let matched = false;
      while ((m = re.exec(text)) !== null) {
        if (!m[0].length) break;
        matched = true;
        if (m.index > pos) frag.appendChild(document.createTextNode(text.slice(pos, m.index)));
        const mark = document.createElement('mark');
        mark.className = 'fs-hl';
        mark.textContent = m[0];
        frag.appendChild(mark);
        marks.push(mark);
        pos = m.index + m[0].length;
      }
      if (!matched) continue;
      if (pos < text.length) frag.appendChild(document.createTextNode(text.slice(pos)));
      node.parentNode.replaceChild(frag, node);
    }
    return marks;
  }

  async function renderFolderSearchPreview(path, targetLine = null) {
    if (!el.folderSearchPreviewBody) return;
    const info = state.files.get(path);
    if (!info) return;

    const previewSeq = ++state.folderSearch.previewSeq;
    state.folderSearch.selectedPath = path;
    state.folderSearch.selectedLine = targetLine;

    const ext = info.ext;
    const isMd = (ext === 'md' || ext === 'markdown');

    if (el.folderSearchPreviewPath) el.folderSearchPreviewPath.textContent = path;
    if (el.folderSearchOpenMainBtn) el.folderSearchOpenMainBtn.disabled = false;
    if (el.folderSearchPreviewBadge) {
      el.folderSearchPreviewBadge.style.display = '';
      el.folderSearchPreviewBadge.textContent = info.isMarp ? 'MARP' : (isMd ? 'MD' : ext.toUpperCase());
    }
    const isLargePreview = !!(info.file && info.file.size > FS_PREVIEW_EXCERPT_THRESHOLD);
    if (el.folderSearchPreviewModeBtn) {
      el.folderSearchPreviewModeBtn.style.display = (isMd && !isLargePreview) ? '' : 'none';
      const rendered = !!state.folderSearch.previewRendered;
      el.folderSearchPreviewModeBtn.textContent = rendered ? '📝 Raw表示' : '✨ プレビュー';
      el.folderSearchPreviewModeBtn.classList.toggle('active', rendered);
      el.folderSearchPreviewModeBtn.title = rendered ? 'Raw表示に切り替え' : 'レンダリング済みプレビューに切り替え';
    }

    const query = el.folderSearchInput ? el.folderSearchInput.value : '';
    const caseSensitive = !!(el.folderSearchCaseChk && el.folderSearchCaseChk.checked);

    if (isLargePreview) {
      clearFolderSearchPreviewStyle();
      const excerpt = await readPreviewExcerpt(info.file, targetLine);
      if (previewSeq !== state.folderSearch.previewSeq) return;
      const lang = extToLang[ext] || 'plaintext';
      const lines = highlightCodeLines(excerpt.text, lang);
      const rowsHtml = lines.map((lineHtml, idx) => {
        const ln = excerpt.startLine + idx;
        const activeCls = (targetLine && ln === targetLine) ? ' class="fs-line-active"' : '';
        return `<tr data-line="${ln}"${activeCls}><td class="ln">${ln}</td><td class="lc">${lineHtml || ' '}</td></tr>`;
      }).join('');
      el.folderSearchPreviewBody.innerHTML = `
        <div class="fs-excerpt-banner">⚡ 大容量ファイル（${formatScanMb(info.file.size)}）のため ${excerpt.startLine.toLocaleString()}〜${excerpt.endLine.toLocaleString()} 行目のみ抜粋表示しています（全体閲覧は「本体で開く」を使用）</div>
        <div class="code-viewer wrap">
          <div class="code-viewer-wrap">
            <table class="code-table"><tbody>${rowsHtml}</tbody></table>
          </div>
        </div>
      `;
      const tbody = el.folderSearchPreviewBody.querySelector('.code-table tbody');
      if (tbody && query) {
        highlightDomMatches(tbody, parseFolderSearchQuery(query).allPositiveTerms, caseSensitive);
      }
      if (targetLine) {
        const row = el.folderSearchPreviewBody.querySelector(`tr[data-line="${targetLine}"]`);
        if (row) row.scrollIntoView({ block: 'center', behavior: 'auto' });
      }
      return;
    }

    let rawText = state.folderSearch.textCache.get(path);
    if (rawText === undefined) {
      rawText = await info.file.text();
      if (previewSeq !== state.folderSearch.previewSeq) return;
      state.folderSearch.textCache.set(path, rawText);
    }

    if (isMd && state.folderSearch.previewRendered) {
      const { meta, body } = parseFrontmatter(rawText);
      const useSlide = (meta.marp === 'true');
      clearFolderSearchPreviewStyle();

      const captureMermaidRaw = (rootEl) => {
        if (!rootEl) return;
        rootEl.querySelectorAll('.mermaid-wrap').forEach(wrap => {
          const m = wrap.querySelector('.mermaid');
          if (m) wrap.dataset.fsRaw = m.textContent || '';
        });
      };

      if (useSlide) {
        let combinedCss = '';
        if (meta.theme) {
          combinedCss += await loadMarpThemeCss(meta.theme, path);
          if (previewSeq !== state.folderSearch.previewSeq) return;
        }
        if (meta.style) {
          combinedCss += (combinedCss ? '\n' : '') + meta.style;
        }
        if (combinedCss) {
          const stEl = document.createElement('style');
          stEl.textContent = scopeDocumentCss(combinedCss, '#folderSearchPreviewBody .marp-slide');
          document.head.appendChild(stEl);
          state.folderSearch.styleEl = stEl;
        }

        const slidesRaw = splitMarpSlides(body);
        const stack = document.createElement('div');
        stack.className = 'fs-marp-stack';
        const availW = Math.max(320, (el.folderSearchPreviewBody.clientWidth || 600) - 40);
        const targetW = Math.min(760, availW);
        const scale = targetW / 960;
        const targetH = Math.round(540 * scale);

        slidesRaw.forEach((sRaw, idx) => {
          const item = document.createElement('div');
          item.className = 'fs-marp-slide-item';
          const lbl = document.createElement('div');
          lbl.className = 'fs-marp-slide-label';
          lbl.textContent = `スライド ${idx + 1} / ${slidesRaw.length}`;
          const frame = document.createElement('div');
          frame.className = 'fs-marp-frame';
          frame.style.width = `${targetW}px`;
          frame.style.height = `${targetH}px`;
          const slideEl = buildSlideElement(sRaw, idx, slidesRaw.length, meta, path);
          slideEl.style.width = '960px';
          slideEl.style.height = '540px';
          slideEl.style.transformOrigin = 'top left';
          slideEl.style.transform = `scale(${scale})`;
          frame.appendChild(slideEl);
          item.appendChild(lbl);
          item.appendChild(frame);
          const notes = extractPresenterNotes(sRaw);
          if (notes.length > 0) {
            const notesEl = document.createElement('details');
            notesEl.className = 'fs-marp-notes';
            notesEl.style.width = `${targetW}px`;
            const summary = document.createElement('summary');
            summary.textContent = notes.length > 1 ? `💬 発表者ノート (${notes.length}件)` : '💬 発表者ノート';
            const bodyDiv = document.createElement('div');
            bodyDiv.className = 'fs-marp-notes-body';
            bodyDiv.innerHTML = escapeHtml(notes.join('\n\n')).replace(/\n/g, '<br>');
            notesEl.appendChild(summary);
            notesEl.appendChild(bodyDiv);
            item.appendChild(notesEl);
          }
          stack.appendChild(item);
        });
        el.folderSearchPreviewBody.innerHTML = '';
        el.folderSearchPreviewBody.appendChild(stack);
        captureMermaidRaw(el.folderSearchPreviewBody);
        await finalizeDiagramsAndMath(el.folderSearchPreviewBody);
        if (previewSeq !== state.folderSearch.previewSeq) return;
      } else {
        const html = renderMdToHtml(body, path);
        el.folderSearchPreviewBody.innerHTML = `<div class="md-body">${html}</div>`;
        captureMermaidRaw(el.folderSearchPreviewBody);
        await finalizeDiagramsAndMath(el.folderSearchPreviewBody);
        if (previewSeq !== state.folderSearch.previewSeq) return;
      }

      const parsedTerms = parseFolderSearchQuery(query).allPositiveTerms;
      const marks = highlightDomMatches(el.folderSearchPreviewBody, parsedTerms, caseSensitive);
      el.folderSearchPreviewBody.querySelectorAll('.fs-marp-notes').forEach(notesEl => {
        if (notesEl.querySelector('mark.fs-hl')) {
          notesEl.open = true;
          notesEl.classList.add('has-hit');
        }
      });
      const svgHits = [];
      const diagramHits = [];
      const diagramRe = buildFolderSearchTermsRegex(parsedTerms, caseSensitive);
      if (diagramRe) {
        el.folderSearchPreviewBody.querySelectorAll('svg').forEach(svg => {
          if (svg.closest('mjx-container')) return;
          svgHits.push(...highlightSvgTextElements(svg, diagramRe));
        });
        const checkHit = (node, text) => {
          if (node.querySelector('mark.fs-hl, .svg-find-hit')) return;
          diagramRe.lastIndex = 0;
          if (diagramRe.test(text)) {
            node.classList.add('fs-diagram-hit');
            diagramHits.push(node);
          }
        };
        el.folderSearchPreviewBody.querySelectorAll('.mermaid-wrap').forEach(wrap => {
          checkHit(wrap, `${wrap.dataset.fsRaw || ''}\n${wrap.textContent || ''}`);
        });
        el.folderSearchPreviewBody.querySelectorAll('svg').forEach(svg => {
          if (svg.closest('.mermaid-wrap, mjx-container')) return;
          checkHit(svg, svg.textContent || '');
        });
        el.folderSearchPreviewBody.querySelectorAll('mjx-container').forEach(mjx => {
          checkHit(mjx, mjx.textContent || '');
        });
      }
      const allHits = [...marks, ...svgHits, ...diagramHits].sort((a, b) => {
        if (a === b) return 0;
        const pos = a.compareDocumentPosition(b);
        return (pos & Node.DOCUMENT_POSITION_FOLLOWING) ? -1 : 1;
      });

      let targetEl = null;
      if (useSlide && targetLine) {
        const starts = getMarpSlideStartLines(rawText);
        if (starts.length) {
          const zeroLine = targetLine - 1;
          let targetSlideIdx = 0;
          for (let i = 0; i < starts.length; i++) {
            if (starts[i] <= zeroLine) targetSlideIdx = i;
            else break;
          }
          const slideItems = el.folderSearchPreviewBody.querySelectorAll('.fs-marp-slide-item');
          if (slideItems[targetSlideIdx]) {
            const slideItem = slideItems[targetSlideIdx];
            const frameHit = slideItem.querySelector('.fs-marp-frame mark.fs-hl, .fs-marp-frame .svg-find-hit, .fs-marp-frame .fs-diagram-hit');
            const noteHit = slideItem.querySelector('.fs-marp-notes mark.fs-hl');
            targetEl = (!frameHit && noteHit) ? noteHit : slideItem;
          }
        }
      } else if (!useSlide && targetLine && allHits.length > 1) {
        const rawLines = rawText.split(/\r?\n/);
        const rawLine = (rawLines[targetLine - 1] || '').trim();
        const headingMatch = rawLine.match(/^(#{1,6})\s+/);
        const isListLine = /^(?:[-*+]|\d+\.)\s+/.test(rawLine);
        const cleaned = rawLine
          .replace(/^[\s>*#\-\d.|]+/, '')
          .replace(/[`*_~[\]()"]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .toLowerCase();
        const rawLower = rawLine.toLowerCase();
        const tokens = cleaned.split(/\s+/).filter(t => t.length >= 2);
        const totalLines = Math.max(1, rawLines.length - 1);
        const targetRatio = (targetLine - 1) / totalLines;
        const totalHits = Math.max(1, allHits.length - 1);
        let bestScore = -1;
        allHits.forEach((hit, hitIdx) => {
          const mmdWrap = hit.closest('.mermaid-wrap');
          const innerBlk = hit.closest('p, li, h1, h2, h3, h4, h5, h6, td, th, blockquote, pre') || hit;
          const blk = mmdWrap || innerBlk;
          const blkRaw = (blk.dataset && blk.dataset.fsRaw) ? blk.dataset.fsRaw.toLowerCase() : '';
          const blkText = `${blkRaw ? blkRaw + ' ' : ''}${blk.textContent || ''}`
            .replace(/\s+/g, ' ')
            .toLowerCase();
          const innerText = (innerBlk.textContent || '').replace(/\s+/g, ' ').toLowerCase();
          let score = 0;
          if (rawLower && blkRaw && blkRaw.includes(rawLower)) score += 120;
          if (cleaned && blkText.includes(cleaned)) score += 100;
          for (const tk of tokens) {
            if (blkText.includes(tk)) score += tk.length;
            if (mmdWrap && innerText.includes(tk)) score += tk.length * 2;
          }
          if (headingMatch && /^H[1-6]$/.test(innerBlk.tagName)) {
            score += (Number(innerBlk.tagName[1]) === headingMatch[1].length) ? 60 : 40;
          } else if (isListLine && innerBlk.tagName === 'LI') {
            score += 20;
          }
          const hitRatio = hitIdx / totalHits;
          score += (1 - Math.abs(targetRatio - hitRatio)) * 15;
          if (score > bestScore) {
            bestScore = score;
            targetEl = hit;
          }
        });
      }
      if (!targetEl && allHits.length) {
        targetEl = allHits[0].closest('.fs-marp-slide-item') || allHits[0];
      }

      if (targetEl) {
        const bodyEl = el.folderSearchPreviewBody;
        const bodyRect = bodyEl.getBoundingClientRect();
        const hitRect = targetEl.getBoundingClientRect();
        const nextTop = hitRect.top - bodyRect.top + bodyEl.scrollTop - Math.max(0, (bodyEl.clientHeight - hitRect.height) / 2);
        bodyEl.scrollTop = Math.max(0, nextTop);
      } else {
        el.folderSearchPreviewBody.scrollTop = 0;
      }
      return;
    }

    clearFolderSearchPreviewStyle();
    const lang = extToLang[ext] || 'plaintext';
    const lines = highlightCodeLines(rawText, lang);
    const rowsHtml = lines.map((lineHtml, idx) => {
      const ln = idx + 1;
      const activeCls = (targetLine && ln === targetLine) ? ' class="fs-line-active"' : '';
      return `<tr data-line="${ln}"${activeCls}><td class="ln">${ln}</td><td class="lc">${lineHtml || ' '}</td></tr>`;
    }).join('');
    el.folderSearchPreviewBody.innerHTML = `
      <div class="code-viewer wrap">
        <div class="code-viewer-wrap">
          <table class="code-table"><tbody>${rowsHtml}</tbody></table>
        </div>
      </div>
    `;
    const tbody = el.folderSearchPreviewBody.querySelector('.code-table tbody');
    if (tbody && query) {
      highlightDomMatches(tbody, parseFolderSearchQuery(query).allPositiveTerms, caseSensitive);
    }
    if (targetLine) {
      const row = el.folderSearchPreviewBody.querySelector(`tr[data-line="${targetLine}"]`);
      if (row) row.scrollIntoView({ block: 'center', behavior: 'auto' });
    }
  }

  function updateFolderSearchSelectionUi(path, line) {
    if (!el.folderSearchResults) return;
    el.folderSearchResults.querySelectorAll('.fs-file-group').forEach(g => {
      g.classList.toggle('active', g.dataset.path === path);
    });
    el.folderSearchResults.querySelectorAll('.fs-match-row').forEach(r => {
      const match = r.dataset.path === path && Number(r.dataset.line) === Number(line);
      r.classList.toggle('active', match);
    });
  }

  function renderFolderSearchResults(results, partialFiles = []) {
    if (!el.folderSearchResults) return;
    if (!results.length && !partialFiles.length) {
      el.folderSearchResults.innerHTML = '<div class="fs-empty-hint">一致する結果が見つかりませんでした。</div>';
      resetFolderSearchPreview();
      return;
    }
    const frag = document.createDocumentFragment();
    if (!results.length) {
      const empty = document.createElement('div');
      empty.className = 'fs-empty-hint';
      empty.style.padding = '18px 14px';
      empty.textContent = partialFiles.length
        ? 'スキャン範囲内で一致する結果は見つかりませんでした。未スキャン範囲を含むファイルは右上の「⚠️ 一部のみ」リンクから確認できます。'
        : 'スキャン範囲内で一致する結果は見つかりませんでした。';
      frag.appendChild(empty);
      resetFolderSearchPreview();
    }
    for (const fileRes of results) {
      const group = document.createElement('div');
      group.className = 'fs-file-group';
      group.dataset.path = fileRes.path;

      const hdr = document.createElement('div');
      hdr.className = 'fs-file-hdr';
      hdr.innerHTML = `
        <span class="fs-file-chev">▾</span>
        <span class="fs-file-path" title="${escapeHtml(fileRes.path)}">${escapeHtml(fileRes.path)}</span>
        <span class="fs-match-count">${fileRes.matches.length}${fileRes.truncated ? '+' : ''}</span>
      `;
      hdr.addEventListener('click', (e) => {
        if (e.target.closest('.fs-file-chev')) {
          group.classList.toggle('collapsed');
          const chev = hdr.querySelector('.fs-file-chev');
          if (chev) chev.textContent = group.classList.contains('collapsed') ? '▸' : '▾';
          return;
        }
        if (state.folderSearch.selectedPath === fileRes.path) {
          group.classList.toggle('collapsed');
          const chev = hdr.querySelector('.fs-file-chev');
          if (chev) chev.textContent = group.classList.contains('collapsed') ? '▸' : '▾';
          return;
        }
        const firstLine = fileRes.matches[0] ? fileRes.matches[0].line : null;
        updateFolderSearchSelectionUi(fileRes.path, firstLine);
        renderFolderSearchPreview(fileRes.path, firstLine);
      });

      const matchesEl = document.createElement('div');
      matchesEl.className = 'fs-file-matches';
      for (const m of fileRes.matches) {
        const row = document.createElement('div');
        row.className = 'fs-match-row';
        row.dataset.path = fileRes.path;
        row.dataset.line = String(m.line);
        row.innerHTML = `<span class="fs-ln">${m.line}</span><span class="fs-snip">${buildHighlightedSnippetHtml(m.text, m.ranges)}</span>`;
        row.addEventListener('click', () => {
          updateFolderSearchSelectionUi(fileRes.path, m.line);
          renderFolderSearchPreview(fileRes.path, m.line);
        });
        matchesEl.appendChild(row);
      }

      group.appendChild(hdr);
      group.appendChild(matchesEl);
      frag.appendChild(group);
    }

    el.folderSearchResults.innerHTML = '';
    el.folderSearchResults.appendChild(frag);
  }

  async function runFolderSearch() {
    if (!el.folderSearchInput) return;
    const query = el.folderSearchInput.value;
    const parsedQuery = parseFolderSearchQuery(query);
    if (!parsedQuery.andGroups.length) {
      if (el.folderSearchStatus) el.folderSearchStatus.textContent = '検索キーワード（ポジティブ語句）を入力してください';
      el.folderSearchInput.focus();
      return;
    }
    if (state.files.size === 0) {
      if (el.folderSearchStatus) el.folderSearchStatus.textContent = 'フォルダが開かれていません';
      if (el.folderSearchResults) {
        el.folderSearchResults.innerHTML = '<div class="fs-empty-hint">フォルダが開かれていません。<br>先に「ファイル → フォルダを開く」からフォルダを読み込んでください。</div>';
      }
      return;
    }

    saveFolderSearchOptions();
    const seq = ++state.folderSearch.seq;
    state.folderSearch.running = true;
    state.folderSearch.results = [];
    state.folderSearch.textCache.clear();
    resetFolderSearchPreview();

    const useGitignore = !!(el.folderSearchGitignoreChk && el.folderSearchGitignoreChk.checked);
    const caseSensitive = !!(el.folderSearchCaseChk && el.folderSearchCaseChk.checked);
    const selectedFolder = getSelectedFolderPath();
    const subdirOnly = !!(selectedFolder && el.folderSearchSubdirChk && el.folderSearchSubdirChk.checked);
    const subdirPrefix = subdirOnly ? (selectedFolder.endsWith('/') ? selectedFolder : `${selectedFolder}/`) : '';
    const enabledCats = {
      doc: !el.folderSearchCatDocChk || el.folderSearchCatDocChk.checked,
      render: !el.folderSearchCatRenderChk || el.folderSearchCatRenderChk.checked,
      data: !el.folderSearchCatDataChk || el.folderSearchCatDataChk.checked,
      lang: !el.folderSearchCatLangChk || el.folderSearchCatLangChk.checked
    };

    const candidates = [];
    let ignoredCount = 0;
    for (const [path, info] of state.files.entries()) {
      if (subdirOnly && !path.startsWith(subdirPrefix)) continue;
      if (!info.supported || FS_BINARY_EXTS.has(info.ext)) continue;
      if (!enabledCats[getFolderSearchCategory(info.ext)]) continue;
      if (useGitignore && isIgnoredByGitignore(path, state.gitignoreMap)) {
        ignoredCount++;
        continue;
      }
      candidates.push({ path, info });
    }
    candidates.sort((a, b) => a.path.localeCompare(b.path, 'ja'));

    if (el.folderSearchRunBtn) el.folderSearchRunBtn.disabled = true;
    if (el.folderSearchStopBtn) el.folderSearchStopBtn.style.display = '';
    if (el.folderSearchProgressWrap) el.folderSearchProgressWrap.style.display = candidates.length ? '' : 'none';
    if (el.folderSearchProgressBar) el.folderSearchProgressBar.style.width = '0%';
    if (el.folderSearchResults) {
      el.folderSearchResults.innerHTML = candidates.length
        ? '<div class="fs-empty-hint">検索中...</div>'
        : '<div class="fs-empty-hint">検索対象のテキストファイルがありません。</div>';
    }

    const foundFiles = [];
    const partialFiles = [];
    let processed = 0;
    let totalMatches = 0;
    let cursorIdx = 0;
    let capped = false;

    const normTerm = (t) => (caseSensitive ? t : t.toLowerCase());
    const notList = parsedQuery.notTerms.map(normTerm);
    const andGroupsNorm = parsedQuery.andGroups.map(grp => grp.map(t => ({ raw: t, norm: normTerm(t) })));

    async function worker() {
      while (cursorIdx < candidates.length && seq === state.folderSearch.seq && !capped) {
        const myIdx = cursorIdx++;
        const { path, info } = candidates[myIdx];
        try {
          const limitBytes = getFolderSearchScanLimit(info);
          const scanRes = await readFolderSearchScanText(info.file, limitBytes);
          const text = scanRes.text;
          if (seq !== state.folderSearch.seq) return;
          if (text.slice(0, 4096).includes('\u0000')) {
            processed++;
            continue;
          }
          const hayFile = caseSensitive ? text : text.toLowerCase();
          if (notList.some(nt => hayFile.indexOf(nt) !== -1)) {
            processed++;
            continue;
          }
          const matchedTerms = [];
          let allGroupsOk = true;
          for (const grp of andGroupsNorm) {
            let grpOk = false;
            for (const item of grp) {
              if (hayFile.indexOf(item.norm) !== -1) {
                grpOk = true;
                matchedTerms.push(item.raw);
              }
            }
            if (!grpOk) {
              allGroupsOk = false;
              break;
            }
          }
          if (!allGroupsOk) {
            processed++;
            continue;
          }
          const lineRe = buildFolderSearchTermsRegex(matchedTerms, caseSensitive);
          if (!lineRe) {
            processed++;
            continue;
          }
          const lines = text.split(/\r?\n/);
          const fileMatches = [];
          let truncated = false;
          for (let li = 0; li < lines.length; li++) {
            const lineText = lines[li];
            lineRe.lastIndex = 0;
            let m;
            const ranges = [];
            while ((m = lineRe.exec(lineText)) !== null) {
              if (!m[0].length) break;
              ranges.push({ start: m.index, end: m.index + m[0].length });
            }
            if (!ranges.length) continue;
            fileMatches.push({ line: li + 1, text: lineText, ranges });
            totalMatches += ranges.length;
            if (fileMatches.length >= FS_MAX_MATCHES_PER_FILE) {
              truncated = true;
              break;
            }
            if (totalMatches >= FS_MAX_TOTAL_MATCHES) {
              capped = true;
              truncated = true;
              break;
            }
          }
          if (scanRes.partial) {
            partialFiles.push({ path, scannedBytes: scanRes.scannedBytes, totalBytes: info.file.size, matchCount: fileMatches.length, truncated });
          }
          if (fileMatches.length) {
            if (!scanRes.partial && info.file.size <= FS_PREVIEW_EXCERPT_THRESHOLD) {
              state.folderSearch.textCache.set(path, text);
            }
            foundFiles.push({ path, matches: fileMatches, truncated });
          }
        } catch (_) {}
        processed++;
        if (seq === state.folderSearch.seq) {
          if (el.folderSearchProgressBar && candidates.length) {
            el.folderSearchProgressBar.style.width = `${Math.round((processed / candidates.length) * 100)}%`;
          }
          if (el.folderSearchStatus) {
            el.folderSearchStatus.textContent = `検索中... ${processed} / ${candidates.length} ファイル (${totalMatches}件)`;
          }
        }
      }
    }

    const workerCount = Math.min(FS_CONCURRENCY, Math.max(1, candidates.length));
    await Promise.all(Array.from({ length: workerCount }, () => worker()));
    if (seq !== state.folderSearch.seq) return;

    state.folderSearch.running = false;
    if (el.folderSearchRunBtn) el.folderSearchRunBtn.disabled = false;
    if (el.folderSearchStopBtn) el.folderSearchStopBtn.style.display = 'none';
    if (el.folderSearchProgressWrap) el.folderSearchProgressWrap.style.display = 'none';

    foundFiles.sort((a, b) => a.path.localeCompare(b.path, 'ja'));
    partialFiles.sort((a, b) => a.path.localeCompare(b.path, 'ja'));
    state.folderSearch.results = foundFiles;

    if (el.folderSearchStatus) {
      const capSuffix = capped ? ' (上限到達)' : '';
      const ignoreSuffix = ignoredCount > 0 ? ` / .gitignore除外 ${ignoredCount}` : '';
      const basePrefix = `${foundFiles.length} ファイル・${totalMatches} 件一致 (対象 ${candidates.length} ファイル${ignoreSuffix}`;
      if (partialFiles.length > 0) {
        el.folderSearchStatus.innerHTML = `${escapeHtml(basePrefix)} / <button type="button" class="fs-status-partial-link" title="スキャン上限を超えたファイル一覧を表示">⚠️ 一部のみ ${partialFiles.length}</button>)${escapeHtml(capSuffix)}`;
        const partialBtn = el.folderSearchStatus.querySelector('.fs-status-partial-link');
        if (partialBtn) {
          partialBtn.addEventListener('click', () => openPartialFilesModal(partialFiles));
        }
      } else {
        el.folderSearchStatus.textContent = `${basePrefix})${capSuffix}`;
      }
    }

    renderFolderSearchResults(foundFiles, partialFiles);
    if (foundFiles.length && foundFiles[0].matches.length) {
      const firstPath = foundFiles[0].path;
      const firstLine = foundFiles[0].matches[0].line;
      updateFolderSearchSelectionUi(firstPath, firstLine);
      await renderFolderSearchPreview(firstPath, firstLine);
    }
  }

  if (el.folderSearchBtn) {
    el.folderSearchBtn.addEventListener('click', () => openFolderSearchModal());
  }
  if (el.folderSearchCloseBtn) {
    el.folderSearchCloseBtn.addEventListener('click', () => closeFolderSearchModal());
  }
  if (el.folderSearchModal) {
    el.folderSearchModal.addEventListener('click', (e) => {
      if (e.target === el.folderSearchModal) closeFolderSearchModal();
    });
  }
  if (el.folderSearchRunBtn) {
    el.folderSearchRunBtn.addEventListener('click', () => runFolderSearch());
  }
  if (el.folderSearchStopBtn) {
    el.folderSearchStopBtn.addEventListener('click', () => {
      stopFolderSearch();
      if (el.folderSearchStatus) el.folderSearchStatus.textContent += ' (中止)';
    });
  }
  function updateFolderSearchClearBtn() {
    if (!el.folderSearchClearBtn) return;
    const hasValue = !!(el.folderSearchInput && el.folderSearchInput.value.length > 0);
    el.folderSearchClearBtn.classList.toggle('hidden', !hasValue);
  }
  if (el.folderSearchInput) {
    el.folderSearchInput.addEventListener('input', updateFolderSearchClearBtn);
    el.folderSearchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        runFolderSearch();
      }
    });
  }
  if (el.folderSearchClearBtn) {
    el.folderSearchClearBtn.addEventListener('click', () => {
      if (el.folderSearchInput) {
        el.folderSearchInput.value = '';
        el.folderSearchInput.focus();
      }
      updateFolderSearchClearBtn();
    });
  }
  [el.folderSearchGitignoreChk, el.folderSearchCaseChk, el.folderSearchSubdirChk, el.folderSearchCatDocChk, el.folderSearchCatRenderChk, el.folderSearchCatDataChk, el.folderSearchCatLangChk].forEach(chk => {
    if (chk) chk.addEventListener('change', () => {
      saveFolderSearchOptions();
      if (chk === el.folderSearchSubdirChk) updateFolderSearchSubdirOption();
    });
  });
  if (el.folderSearchPreviewModeBtn) {
    el.folderSearchPreviewModeBtn.addEventListener('click', () => {
      state.folderSearch.previewRendered = !state.folderSearch.previewRendered;
      if (state.folderSearch.selectedPath) {
        renderFolderSearchPreview(state.folderSearch.selectedPath, state.folderSearch.selectedLine);
      }
    });
  }
  if (el.folderSearchPreviewBody) {
    el.folderSearchPreviewBody.addEventListener('click', async (e) => {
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
          const rawAnchor = rawHref.slice(1);
          let decoded = rawAnchor;
          try { decoded = decodeURIComponent(rawAnchor); } catch (_) {}
          const targetSlug = slugifyHeading(decoded);
          const targetCompact = targetSlug.replace(/-/g, '');
          const candidates = el.folderSearchPreviewBody.querySelectorAll('[id], .md-body h1, .md-body h2, .md-body h3, .md-body h4, .md-body h5, .md-body h6, .marp-inner h1, .marp-inner h2, .marp-inner h3');
          for (const node of candidates) {
            const txt = (node.textContent || '').trim();
            const nodeSlug = slugifyHeading(txt);
            if (node.id === decoded || txt === decoded || (targetSlug && nodeSlug === targetSlug) || (targetCompact && nodeSlug.replace(/-/g, '') === targetCompact)) {
              node.scrollIntoView({ behavior: 'smooth', block: 'start' });
              break;
            }
          }
          return;
        }
        const base = state.folderSearch.selectedPath || state.activePath || '';
        const { resolved, hashPart } = resolveLinkTarget(rawHref, base);
        if (state.files.has(resolved)) {
          await openPresPreviewModal(resolved, hashPart, getLinkOriginPoint(a, e));
        }
        return;
      }
      if (e.target.closest('.panzoom-stage, .code-viewer')) return;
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
  }
  if (el.folderSearchOpenMainBtn) {
    el.folderSearchOpenMainBtn.addEventListener('click', async () => {
      const targetPath = state.folderSearch.selectedPath;
      const targetLine = state.folderSearch.selectedLine;
      if (!targetPath) return;
      const rawQuery = el.folderSearchInput ? el.folderSearchInput.value : '';
      const parsed = parseFolderSearchQuery(rawQuery);
      const findTerm = parsed.allPositiveTerms[0] || rawQuery;
      const caseSensitive = !!(el.folderSearchCaseChk && el.folderSearchCaseChk.checked);
      closeFolderSearchModal();
      await openFile(targetPath);
      if (targetLine && state.virtualFindApi && el.contentArea) {
        let navRef = null;
        const all = el.contentArea.children;
        for (let i = 0; i < all.length; i++) {
          if (all[i]._virtualNav) { navRef = all[i]._virtualNav; break; }
        }
        if (!navRef) {
          const found = el.contentArea.querySelector('.csv-container, .json-container, .log-container, .code-viewer');
          if (found && found._virtualNav) navRef = found._virtualNav;
        }
        if (navRef && typeof navRef.jumpLine === 'function') {
          await navRef.jumpLine(targetLine);
        }
      }
      if (findTerm) {
        state.findQuery = findTerm;
        state.findCase = caseSensitive;
        if (el.findInput) el.findInput.value = findTerm;
        if (el.findCaseBtn) el.findCaseBtn.classList.toggle('active', caseSensitive);
        if (!state.virtualFindApi) {
          runDocumentFind(false);
        } else {
          state.virtualFindApi.redraw();
        }
      }
    });
  }
  if (el.folderSearchResizer && el.folderSearchResults) {
    let fsResizing = false;
    el.folderSearchResizer.addEventListener('mousedown', (e) => {
      e.preventDefault();
      fsResizing = true;
      el.folderSearchResizer.classList.add('dragging');
    });
    window.addEventListener('mousemove', (e) => {
      if (!fsResizing || !el.folderSearchResults) return;
      const splitEl = el.folderSearchResults.parentElement;
      if (!splitEl) return;
      const rect = splitEl.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      const pct = Math.min(70, Math.max(20, (relX / Math.max(1, rect.width)) * 100));
      const val = `${pct.toFixed(1)}%`;
      el.folderSearchResults.style.setProperty('--fs-left-w', val);
      try { localStorage.setItem(FS_STORAGE_KEYS.leftWidth, val); } catch (_) {}
    });
    window.addEventListener('mouseup', () => {
      if (!fsResizing) return;
      fsResizing = false;
      el.folderSearchResizer.classList.remove('dragging');
    });
  }

  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      if (el.folderSearchModal && el.folderSearchModal.classList.contains('visible')) {
        if (el.folderSearchInput) {
          el.folderSearchInput.focus();
          el.folderSearchInput.select();
        }
      } else {
        openFolderSearchModal();
      }
    }
  });
})();
