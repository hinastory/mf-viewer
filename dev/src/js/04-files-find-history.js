  /**
   * 04-files-find-history.js — ファイル一覧ツリー・アイコン・お気に入り、ファイル読み込み、ドキュメント内検索（Ctrl+F）、ブラウザ履歴復元
   * 依存: 01-core-state.js, 03-modals-and-dnd.js
   */
  function getExt(name) {
    const base = String(name || '').split('/').pop() || '';
    const baseLower = base.toLowerCase();
    if (baseLower === '.env') return 'env';
    if (baseLower.startsWith('.env.')) {
      const tail = baseLower.match(/\.([a-z0-9]+)$/)?.[1] || '';
      if (!tail || !['json', 'jsonl', 'yaml', 'yml', 'toml', 'ini', 'js', 'ts', 'md', 'txt', 'sh'].includes(tail)) {
        return 'env';
      }
    }
    if (/^\.[^.]+$/.test(base)) {
      return '';
    }
    const m = baseLower.match(/\.([a-z0-9]+)$/);
    return m ? m[1] : '';
  }

  async function detectMarpFile(file) {
    try {
      const head = await file.slice(0, 1024).text();
      const m = head.match(/^---\r?\n([\s\S]*?)\r?\n---/);
      return !!(m && /^marp:\s*true\b/m.test(m[1]));
    } catch (_) {
      return false;
    }
  }

  const CODE_EXTS = new Set(['txt','log','html','htm','xhtml','xml','xsl','xslt','css','scss','less','js','mjs','cjs','ts','tsx','jsx','py','pyi','rb','go','rs','java','kt','kts','c','cpp','cc','cxx','h','hpp','hh','hxx','cs','php','sh','bash','zsh','ps1','psm1','psd1','bat','cmd','sql','pls','pkb','pks','yaml','yml','toml','ini','conf','cfg','env','diff','patch','dockerfile','makefile','mk','swift','r','lua','pl','pm','graphql','gql','m','mm','vb','vbs','vba','bas','wat','wast','scala','sc','sbt','tf','tfvars','hcl','tex','sty','cls','ltx','properties','nginx','apache','dart','proto','groovy','gradle','cmake','ex','exs','hs','lhs','clj','cljs','cljc','edn','nix','adoc','asciidoc','rst','jl','zig','ml','mli','fs','fsx','fsi','erl','hrl','sol','prisma','thrift','pas','dpr','adb','ads','tcl','exp','awk','vue','svelte','astro']);
  const SUPPORTED_EXTS = new Set(['md', 'markdown', 'mmd', 'mermaid', 'csv', 'tsv', 'json', 'jsonl', 'pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif', 'bmp', 'ico', ...CODE_EXTS]);
  const IMG_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif', 'bmp', 'ico']);
  const KNOWN_BINARY_EXTS = new Set(['zip','tar','gz','tgz','bz2','xz','7z','rar','exe','dll','so','dylib','bin','dat','dmg','iso','pkg','deb','rpm','wasm','woff','woff2','ttf','otf','eot','mp3','wav','flac','ogg','aac','m4a','mp4','mov','avi','mkv','webm','wmv','flv','pyc','pyo','class','o','a','obj','lib','sqlite','sqlite3','db','docx','xlsx','pptx','odt','ods','odp','psd','ai','sketch','fig','icns']);

  function isLikelyTextBytes(bytes) {
    if (!bytes || bytes.length === 0) return true;
    if (bytes.length >= 2 && ((bytes[0] === 0xFF && bytes[1] === 0xFE) || (bytes[0] === 0xFE && bytes[1] === 0xFF))) {
      return true;
    }
    if (bytes.length >= 4) {
      const b0 = bytes[0], b1 = bytes[1], b2 = bytes[2], b3 = bytes[3];
      if ((b0 === 0x50 && b1 === 0x4B && b2 === 0x03 && b3 === 0x04) ||
          (b0 === 0x89 && b1 === 0x50 && b2 === 0x4E && b3 === 0x47) ||
          (b0 === 0x7F && b1 === 0x45 && b2 === 0x4C && b3 === 0x46) ||
          (b0 === 0xCF && b1 === 0xFA && b2 === 0xED && b3 === 0xFE) ||
          (b0 === 0xFE && b1 === 0xED && b2 === 0xFA && b3 === 0xCF) ||
          (b0 === 0xCA && b1 === 0xFE && b2 === 0xBA && b3 === 0xBE) ||
          (b0 === 0x00 && b1 === 0x00 && b2 === 0x00 && b3 === 0x01)) {
        return false;
      }
    }
    let ctrlCount = 0;
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i];
      if (b === 0x00) return false;
      if (b < 0x20 && b !== 0x09 && b !== 0x0A && b !== 0x0D && b !== 0x0C && b !== 0x1B) {
        ctrlCount++;
      }
    }
    return (ctrlCount / bytes.length) <= 0.05;
  }

  async function detectTextFormatFromContent(baseName, sampleText, file, rawExt = '') {
    const lower = String(baseName || '').toLowerCase();
    const text = String(sampleText || '').replace(/^\uFEFF/, '');
    const firstLine = (text.split(/\r?\n/, 1)[0] || '').trim();

    if (firstLine.startsWith('#!')) {
      if (/\b(bash|sh|zsh|ksh|dash)\b/i.test(firstLine)) return 'sh';
      if (/\bpython[23]?\b/i.test(firstLine)) return 'py';
      if (/\b(node|nodejs|deno|bun)\b/i.test(firstLine)) return 'js';
      if (/\bruby\b/i.test(firstLine)) return 'rb';
      if (/\bphp\b/i.test(firstLine)) return 'php';
      if (/\bperl\b/i.test(firstLine)) return 'pl';
      if (/\blua\b/i.test(firstLine)) return 'lua';
      if (/\bawk\b/i.test(firstLine)) return 'awk';
      if (/\b(?:tclsh|wish|expect)\b/i.test(firstLine)) return 'tcl';
      return 'sh';
    }

    if (lower === 'dockerfile' || lower.startsWith('dockerfile.')) return 'dockerfile';
    if (lower === 'makefile' || lower === 'gnumakefile' || lower.startsWith('makefile.')) return 'makefile';
    if (lower === '.env' || lower.startsWith('.env.')) return 'env';
    if (lower === '.editorconfig' || lower === '.gitconfig' || lower === '.gitmodules') return 'ini';
    if (lower === '.bashrc' || lower === '.zshrc' || lower === '.profile' || lower === '.bash_profile' || lower === '.zprofile') return 'sh';
    if (lower === '.gitignore' || lower === '.dockerignore' || lower === '.npmignore' || lower === '.eslintignore') return 'txt';

    const trimmed = text.trimStart();
    if (!trimmed) return 'txt';

    if (/^<\?xml\b/i.test(trimmed)) return 'xml';
    if (/^(?:<!doctype\s+html\b|<html[\s>])/i.test(trimmed)) return 'html';
    if ((trimmed[0] === '{' || trimmed[0] === '[') && file && file.size <= 512 * 1024) {
      try {
        const full = file.size <= 8192 ? text : await file.text();
        JSON.parse(full.replace(/^\uFEFF/, ''));
        return 'json';
      } catch (_) {}
    }

    const lines = text.split(/\r?\n/);
    let sectionLines = 0;
    let kvLines = 0;
    let meaningfulLines = 0;
    let hasCodeFence = false;
    for (const rawL of lines) {
      const t = rawL.trim();
      if (!t || t.startsWith('#') || t.startsWith(';')) continue;
      if (/^```/.test(t)) { hasCodeFence = true; break; }
      meaningfulLines++;
      if (/^\[[^\]\r\n]+\]\s*(?:[;#].*)?$/.test(t)) {
        sectionLines++;
      } else if (/^[A-Za-z0-9_.\-/:\s]+\s*=\s*.*$/.test(t) && !t.startsWith('=')) {
        kvLines++;
      }
    }
    if (!hasCodeFence && sectionLines >= 1 && kvLines >= 1 && meaningfulLines > 0 && ((sectionLines + kvLines) / meaningfulLines) >= 0.7) {
      return 'ini';
    }

    if (!rawExt) {
      if (/^---\r?\n[\s\S]*?\r?\n---\r?\n\s*\S/.test(text)) {
        return 'md';
      }
      let mdScore = 0;
      if (/^#{1,6}\s+\S/m.test(text)) mdScore += 2;
      if (/^\s*```/m.test(text)) mdScore += 2;
      if (/\[[^\]\n]{1,120}\]\([^)\n]+\)/.test(text)) mdScore += 2;
      if (/^\s*\|?(?:\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?\s*$/m.test(text)) mdScore += 2;
      if (/\*\*[^*\n]{2,80}\*\*/.test(text) || /`[^`\n]{1,60}`/.test(text)) mdScore += 1;
      if (/^[-*+]\s+\S/m.test(text) || /^>\s+\S/m.test(text)) mdScore += 1;
      if (mdScore >= 3) return 'md';
    }

    return 'txt';
  }

  async function classifyFileEntry(norm, file) {
    const baseName = String(norm || '').split('/').pop() || '';
    const lowerBase = baseName.toLowerCase();
    const rawExt = getExt(norm);

    if (lowerBase === 'nginx.conf' || lowerBase.endsWith('.nginx.conf')) {
      return { file, ext: 'nginx', rawExt: rawExt || 'conf', supported: true, isMarp: false, detectedFromContent: false };
    }
    if (lowerBase === '.htaccess' || lowerBase === 'httpd.conf' || lowerBase === 'apache2.conf') {
      return { file, ext: 'apache', rawExt: rawExt || 'conf', supported: true, isMarp: false, detectedFromContent: false };
    }
    if (lowerBase === 'jenkinsfile' || lowerBase.startsWith('jenkinsfile.')) {
      return { file, ext: 'groovy', rawExt: rawExt || '', supported: true, isMarp: false, detectedFromContent: false };
    }
    if (lowerBase === 'cmakelists.txt') {
      return { file, ext: 'cmake', rawExt: rawExt || 'txt', supported: true, isMarp: false, detectedFromContent: false };
    }
    if (SUPPORTED_EXTS.has(rawExt)) {
      const isMarp = (rawExt === 'md' || rawExt === 'markdown') ? await detectMarpFile(file) : false;
      return { file, ext: rawExt, rawExt, supported: true, isMarp, detectedFromContent: false };
    }

    if (rawExt && KNOWN_BINARY_EXTS.has(rawExt)) {
      return { file, ext: rawExt, rawExt, supported: false, isMarp: false, detectedFromContent: false };
    }

    try {
      const buf = await file.slice(0, 8192).arrayBuffer();
      const bytes = new Uint8Array(buf);
      if (!isLikelyTextBytes(bytes)) {
        return { file, ext: rawExt, rawExt, supported: false, isMarp: false, detectedFromContent: false };
      }
      const sampleText = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      const detectedExt = await detectTextFormatFromContent(baseName, sampleText, file, rawExt);
      const isMarp = (detectedExt === 'md' || detectedExt === 'markdown') ? await detectMarpFile(file) : false;
      return { file, ext: detectedExt, rawExt, supported: true, isMarp, detectedFromContent: true };
    } catch (_) {
      return { file, ext: rawExt, rawExt, supported: false, isMarp: false, detectedFromContent: false };
    }
  }

  async function loadFileEntries(entries, append = false, preferPath = null, options = {}) {
    if (!append) {
      for (const url of state.blobUrls.values()) URL.revokeObjectURL(url);
      state.files.clear();
      state.blobUrls.clear();
      state.fileHandles.clear();
      if (!options.keepDirHandle) {
        state.dirHandle = null;
        state.compareRightPath = null;
        state.compareRightShowRaw = false;
        state.compareRightPaneEl = null;
        state.fileScrollPositions.clear();
        state.fileSlideIndices.clear();
        resetVcsState();
      }
    }
    if (!append && !options.keepDirHandle && !options.skipSessionSave && entries.length > 0) {
      saveLastFilesSession(entries, {
        rootFolderName: state.rootFolderName,
        allowUnsupportedFallback: !!options.allowUnsupportedFallback
      });
    }
    entries.sort((a, b) => a.rel.localeCompare(b.rel, 'ja'));
    const gitignoreRaw = [];
    const classifiedEntries = await mapWithConcurrency(entries, 12, async ({ rel, file, handle }) => {
      const norm = rel.replace(/\\/g, '/').replace(/^\.\//, '').normalize('NFC');
      if (norm === '.gitignore' || norm.endsWith('/.gitignore')) {
        gitignoreRaw.push({ norm, file });
      }
      const info = await classifyFileEntry(norm, file);
      return { norm, file, handle, info };
    });
    for (const { norm, handle, info } of classifiedEntries) {
      state.files.set(norm, info);
      if (handle) state.fileHandles.set(norm, handle);
    }
    state.gitignoreMap = await buildGitignoreMap(gitignoreRaw);
    let firstViewable = null;
    let firstSupported = null;
    for (const [norm, info] of state.files.entries()) {
      if (!state.showAllFiles && isIgnoredByGitignore(norm, state.gitignoreMap, false)) continue;
      if (info.supported) {
        if (!firstSupported) firstSupported = norm;
        if (!firstViewable && !IMG_EXTS.has(info.ext)) {
          firstViewable = norm;
          break;
        }
      }
    }
    if (!firstViewable) {
      firstViewable = firstSupported || ((state.showAllFiles || options.allowUnsupportedFallback) ? Array.from(state.files.keys())[0] : null);
    }
    const hashTarget = parseViewerHash(window.location.hash);
    const useHashFile = !preferPath && hashTarget.file && state.files.has(hashTarget.file);
    const targetPath = (preferPath && state.files.has(preferPath)) ? preferPath : (useHashFile ? hashTarget.file : firstViewable);
    const targetAnchor = (targetPath && targetPath === hashTarget.file) ? hashTarget.anchor : (options.anchor || '');
    if (hashTarget.vcs === 'diff' && targetPath && targetPath === hashTarget.file) {
      state.compareRightPath = null;
      state.compareRightPaneEl = null;
    } else if (hashTarget.compare && state.files.has(hashTarget.compare)) {
      state.compareRightPath = hashTarget.compare;
      state.compareRightPaneEl = null;
    } else if (!hashTarget.file && !append && !options.keepDirHandle) {
      let lastCmp = '';
      try { lastCmp = localStorage.getItem('mv_last_compare') || ''; } catch (_) {}
      state.compareRightPath = (lastCmp && state.files.has(lastCmp)) ? lastCmp : null;
      state.compareRightPaneEl = null;
    } else if (state.compareRightPath && !state.files.has(state.compareRightPath)) {
      state.compareRightPath = null;
      state.compareRightPaneEl = null;
    }
    renderFileList();
    renderPinnedBar();
    if (targetPath && targetPath === hashTarget.file && hashTarget.vcs === 'diff') {
      const restored = await restoreVcsDiffFromHash(hashTarget, { replaceHistory: true });
      if (!restored) {
        await openFile(targetPath, { preserveViewState: !!options.preserveViewState, replaceHistory: !options.preserveViewState, anchor: targetAnchor });
      }
    } else if (targetPath) {
      await openFile(targetPath, { preserveViewState: !!options.preserveViewState, replaceHistory: !options.preserveViewState, anchor: targetAnchor });
    }
    if (!options.preserveViewState && !el.sidebar.classList.contains('collapsed')) {
      el.fileList.focus({ preventScroll: true });
    }
  }


  function syncFileListMetrics() {
    if (!el.fileList) return;
    const cs = getComputedStyle(el.fileList);
    const innerW = Math.max(0, el.fileList.clientWidth - parseFloat(cs.paddingLeft || 0) - parseFloat(cs.paddingRight || 0));
    el.fileList.style.setProperty('--fl-cw', `${innerW}px`);
    el.fileList.style.setProperty('--fl-sl', `${el.fileList.scrollLeft}px`);
  }
  el.fileList.addEventListener('scroll', syncFileListMetrics);
  if (window.ResizeObserver) {
    new ResizeObserver(syncFileListMetrics).observe(el.fileList);
  }

  el.fileFilterInput.addEventListener('input', renderFileList);

  el.expandAllBtn.addEventListener('click', () => {
    state.collapsedDirs.clear();
    renderFileList();
    el.fileList.focus({ preventScroll: true });
  });

  el.collapseAllBtn.addEventListener('click', () => {
    state.collapsedDirs.clear();
    for (const path of state.files.keys()) {
      const parts = path.split('/');
      for (let i = 0; i < parts.length - 1; i++) {
        state.collapsedDirs.add(parts.slice(0, i + 1).join('/'));
      }
    }
    renderFileList();
    el.fileList.focus({ preventScroll: true });
  });

  if (el.favFolderBtn) {
    el.favFolderBtn.addEventListener('click', async () => {
      if (!state.dirHandle) return;
      const name = state.dirHandle.name || state.rootFolderName || 'folder';
      const key = `dir:${name}`;
      let list = getFavItems();
      const exists = list.some(x => x.key === key);
      if (exists) {
        list = list.filter(x => x.key !== key);
      } else {
        await saveHandleByKey(key, state.dirHandle);
        list.unshift({ key, type: 'folder', name, path: name, ext: '' });
      }
      saveFavItems(list);
      updateFavButtonState();
      renderFavMenu();
    });
  }

  function getFileIcon(ext, isMarp = false, isPkg = false, supported = true) {
    if (!supported) return '📎';
    if (isPkg) return '📚';
    if (isMarp || ext === 'marp') return '🎞️';
    if (['md','markdown','adoc','asciidoc','rst'].includes(ext)) return '📝';
    if (ext === 'mmd' || ext === 'mermaid') return '🔀';
    if (ext === 'csv' || ext === 'tsv') return '📊';
    if (ext === 'json' || ext === 'jsonl') return '🧩';
    if (['png','jpg','jpeg','gif','webp','svg','avif','bmp','ico'].includes(ext)) return '🖼️';
    if (ext === 'html' || ext === 'htm' || ext === 'xhtml') return '🌐';
    if (['css','scss','less'].includes(ext)) return '🎨';
    if (ext === 'pdf') return '📕';
    if (['diff','patch'].includes(ext)) return '⚖️';
    if (ext === 'log') return '📋';
    if (['ini','toml','yaml','yml','env','properties','tf','tfvars','hcl','nginx','apache','nix','cmake'].includes(ext)) return '⚙️';
    if (['txt','conf'].includes(ext)) return '📄';
    return '💻';
  }

  function renderFileList() {
    if (el.sidebarFolderName) {
      el.sidebarFolderName.textContent = state.rootFolderName ? `📁 ${state.rootFolderName}` : '';
      el.sidebarFolderName.title = state.rootFolderName ? `開いているフォルダ: ${state.rootFolderName}` : '';
    }
    const q = el.fileFilterInput.value.trim().toLowerCase();
    el.fileList.innerHTML = '';

    // Build nested tree
    const root = { dirs: new Map(), files: [] };
    for (const [path, info] of state.files.entries()) {
      const isIgnored = isIgnoredByGitignore(path, state.gitignoreMap, false);
      if (!state.showAllFiles && (!info.supported || isIgnored)) continue;
      if (q && !path.toLowerCase().includes(q)) continue;
      const parts = path.split('/');
      let node = root;
      for (let i = 0; i < parts.length - 1; i++) {
        const dName = parts[i];
        if (!node.dirs.has(dName)) {
          node.dirs.set(dName, { name: dName, path: parts.slice(0, i + 1).join('/'), dirs: new Map(), files: [] });
        }
        node = node.dirs.get(dName);
      }
      const fname = parts[parts.length - 1];
      node.files.push({ name: fname, path, ext: info.ext, rawExt: info.rawExt || '', supported: info.supported !== false, isMarp: !!info.isMarp, isPkg: fname.toLowerCase() === 'datapackage.json' });
    }

    function renderNode(node, depth) {
      const sortedFiles = [...node.files].sort((a, b) => a.name.localeCompare(b.name, 'ja'));
      for (const f of sortedFiles) {
        const row = document.createElement('div');
        const isRightCmp = f.path === state.compareRightPath;
        const isIgnored = isIgnoredByGitignore(f.path, state.gitignoreMap, false);
        row.className = 'tree-row' + (f.path === state.activePath ? ' active' : '') + (isRightCmp ? ' compare-right' : '') + (f.path === state.selectedTreePath ? ' focused' : '') + (!f.supported ? ' unsupported' : '') + (isIgnored ? ' gitignored' : '');
        row.dataset.path = f.path;
        row.style.paddingLeft = `${depth * 14 + 22}px`;
        const displayExt = f.ext === 'dockerfile' ? 'DOCKER' : (f.ext === 'makefile' ? 'MAKE' : (f.ext === 'txt' && f.rawExt ? f.rawExt : f.ext));
        const labelExt = !f.supported ? (f.rawExt || 'BIN') : (f.isPkg ? 'PKG' : (f.isMarp ? 'MARP' : displayExt));
        const cmpBtnHtml = f.supported
          ? `<button type="button" class="tree-compare-btn${isRightCmp ? ' active' : ''}" title="${isRightCmp ? '比較右ペインを閉じる' : '比較右ペインに表示'}" aria-label="比較右ペインに表示">◫</button>`
          : '';
        row.innerHTML = `
          <div class="tree-label">
            <span class="tree-icon">${getFileIcon(f.ext, f.isMarp, f.isPkg, f.supported)}</span>
            <span class="tree-name" title="${escapeHtml(f.path)}">${escapeHtml(f.name)}</span>
          </div>
          ${cmpBtnHtml}
          <span class="file-ext">${escapeHtml(labelExt)}</span>
        `;
        state.visibleTreeItems.push({ type: 'file', path: f.path, parentPath: node.path || null });
        const cmpBtn = row.querySelector('.tree-compare-btn');
        if (cmpBtn) {
          cmpBtn.onclick = (e) => {
            e.stopPropagation();
            openCompareRightFile(f.path);
          };
        }
        row.onclick = () => {
          state.selectedTreePath = f.path;
          openFile(f.path);
          el.fileList.focus();
        };
        el.fileList.appendChild(row);
      }

      const sortedDirs = Array.from(node.dirs.values()).sort((a, b) => a.name.localeCompare(b.name, 'ja'));
      for (const dir of sortedDirs) {
        const isCollapsed = !q && state.collapsedDirs.has(dir.path);
        const isIgnored = isIgnoredByGitignore(dir.path, state.gitignoreMap, true);
        const row = document.createElement('div');
        row.className = 'tree-row folder' + (isIgnored ? ' gitignored' : '');
        row.style.paddingLeft = `${depth * 14 + 8}px`;
        row.innerHTML = `
          <div class="tree-label">
            <span class="tree-chevron">${isCollapsed ? '▸' : '▾'}</span>
            <span class="tree-icon">${isCollapsed ? '📁' : '📂'}</span>
            <span class="tree-name" title="${escapeHtml(dir.path)}">${escapeHtml(dir.name)}</span>
          </div>
        `;
        if (dir.path === state.selectedTreePath) row.classList.add('focused');
        row.dataset.path = dir.path;
        state.visibleTreeItems.push({ type: 'dir', path: dir.path, parentPath: node.path || null, collapsed: isCollapsed });
        row.onclick = () => {
          state.selectedTreePath = dir.path;
          if (state.collapsedDirs.has(dir.path)) state.collapsedDirs.delete(dir.path);
          else state.collapsedDirs.add(dir.path);
          renderFileList();
          el.fileList.focus();
        };
        el.fileList.appendChild(row);
        if (!isCollapsed) renderNode(dir, depth + 1);
      }
    }

    state.visibleTreeItems = [];
    renderNode(root, 0);
    el.fileList.classList.add('measuring');
    const maxW = el.fileList.scrollWidth;
    el.fileList.classList.remove('measuring');
    const spacer = document.createElement('div');
    spacer.className = 'tree-scroll-spacer';
    spacer.style.width = `${maxW}px`;
    el.fileList.appendChild(spacer);
    el.fileList.style.setProperty('--fl-max', `${maxW}px`);
    syncFileListMetrics();
    if (state.selectedTreePath) {
      const selEl = Array.from(el.fileList.children).find(c => c.dataset.path === state.selectedTreePath);
      if (selEl) selEl.scrollIntoView({ block: 'nearest' });
    }
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function highlightMatchHtml(raw, query) {
    const str = String(raw ?? '');
    const q = (query || '').trim();
    if (!q) return escapeHtml(str);
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    let out = '';
    let last = 0;
    let m;
    while ((m = re.exec(str)) !== null) {
      if (m.index > last) out += escapeHtml(str.slice(last, m.index));
      out += `<mark class="csv-hl">${escapeHtml(m[0])}</mark>`;
      last = m.index + m[0].length;
      if (m[0].length === 0) break;
    }
    if (last < str.length) out += escapeHtml(str.slice(last));
    return out;
  }

  function highlightFindMatchHtml(raw, query, caseSensitive = false, isCurrent = false) {
    const str = String(raw ?? '');
    const q = String(query || '');
    if (!q) return escapeHtml(str);
    const flags = caseSensitive ? 'g' : 'gi';
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags);
    let out = '';
    let last = 0;
    let m;
    while ((m = re.exec(str)) !== null) {
      if (m.index > last) out += escapeHtml(str.slice(last, m.index));
      out += `<mark class="find-hl${isCurrent ? ' current' : ''}">${escapeHtml(m[0])}</mark>`;
      last = m.index + m[0].length;
      if (m[0].length === 0) break;
    }
    if (last < str.length) out += escapeHtml(str.slice(last));
    return out;
  }

  function getOrCreateBlobUrl(path) {
    if (!path) return '';
    const cached = state.blobUrls.get(path);
    if (cached) return cached;
    const info = state.files.get(path);
    if (!info || !info.file) return '';
    const url = URL.createObjectURL(info.file);
    state.blobUrls.set(path, url);
    return url;
  }

  function resolveAssetUrl(rawUrl, baseFilePath) {
    if (!rawUrl || /^(https?:|data:|blob:)/i.test(rawUrl)) return rawUrl;
    const clean = decodeURIComponent(rawUrl.split('#')[0].split('?')[0]).replace(/\\/g, '/').normalize('NFC');
    const baseParts = String(baseFilePath || '').normalize('NFC').split('/').slice(0, -1);
    for (const seg of clean.split('/')) {
      if (!seg || seg === '.') continue;
      if (seg === '..') baseParts.pop();
      else baseParts.push(seg);
    }
    const resolved = baseParts.join('/');
    const exactInfo = state.files.get(resolved);
    if (exactInfo && exactInfo.supported && IMG_EXTS.has(exactInfo.ext)) {
      return getOrCreateBlobUrl(resolved) || rawUrl;
    }
    // Fallback: match by suffix / basename
    const cleanSuffix = clean.replace(/^\.\//, '');
    for (const [k, info] of state.files.entries()) {
      if (info && info.supported && IMG_EXTS.has(info.ext) && (k === cleanSuffix || k.endsWith('/' + cleanSuffix))) {
        return getOrCreateBlobUrl(k) || rawUrl;
      }
    }
    return rawUrl;
  }

  function formatBytesHuman(bytes) {
    if (bytes < 1024) return `${bytes.toLocaleString()} B`;
    const units = ['KB', 'MB', 'GB', 'TB'];
    let val = bytes / 1024;
    let idx = 0;
    while (val >= 1024 && idx < units.length - 1) {
      val /= 1024;
      idx++;
    }
    const formatted = val.toFixed(1).replace(/\.0$/, '');
    return `${formatted} ${units[idx]}`;
  }

  function formatModifiedTime(ts, withSeconds = false) {
    if (!ts || !Number.isFinite(ts)) return '';
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, '0');
    const base = `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    return withSeconds ? `${base}:${pad(d.getSeconds())}` : base;
  }

  function updateFileMeta(fileSize, text = null, dimensions = null, lineInfo = null) {
    if (!el.currentFileMeta) return;
    const size = Number(fileSize || 0);
    const bytesStr = `${size.toLocaleString()} B`;
    const sizeStr = formatBytesHuman(size);
    const activeFile = state.activePath ? state.files.get(state.activePath)?.file : null;
    const mtime = activeFile && activeFile.lastModified ? formatModifiedTime(activeFile.lastModified, false) : '';
    const mtimeFull = activeFile && activeFile.lastModified ? formatModifiedTime(activeFile.lastModified, true) : '';
    const parts = [];
    if (mtime) parts.push(mtime);
    if (lineInfo && typeof lineInfo.count === 'number') {
      parts.push(lineInfo.isExact ? `${lineInfo.count.toLocaleString()} 行` : `約 ${lineInfo.count.toLocaleString()} 行`);
    } else if (typeof text === 'string') {
      const lineCount = text.length === 0 ? 0 : text.split(/\r?\n/).length;
      parts.push(`${lineCount.toLocaleString()} 行`);
    }
    if (dimensions && dimensions.width > 0 && dimensions.height > 0) {
      parts.push(`${Math.round(dimensions.width).toLocaleString()} × ${Math.round(dimensions.height).toLocaleString()} px`);
    }
    parts.push(sizeStr);
    el.currentFileMeta.innerHTML = parts.map(p => `<span class="file-meta-badge">${escapeHtml(p)}</span>`).join('');
    el.currentFileMeta.title = mtimeFull ? `変更日時: ${mtimeFull} / サイズ: ${bytesStr}` : bytesStr;
  }

  function initPanZoomStage(stageEl, targetEl, itemW, itemH, options = {}) {
    const w = Math.max(1, Number(itemW) || 1);
    const h = Math.max(1, Number(itemH) || 1);
    let scale = 1;
    let tx = 0;
    let ty = 0;
    let fitScale = 1;

    const controlsContainer = options.controlsContainer || el.subbarControls;
    if (options.controlsContainer) {
      controlsContainer.innerHTML = '';
    } else {
      controlsContainer.querySelectorAll('.panzoom-sub-btn').forEach(b => b.remove());
    }
    const zoomOutBtn = document.createElement('button');
    zoomOutBtn.className = 'panzoom-sub-btn';
    zoomOutBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/></svg>';
    zoomOutBtn.title = '縮小';
    zoomOutBtn.setAttribute('aria-label', '縮小');

    const zoomLabel = document.createElement('span');
    zoomLabel.className = 'panzoom-zoom-label panzoom-sub-btn';

    const zoomInBtn = document.createElement('button');
    zoomInBtn.className = 'panzoom-sub-btn';
    zoomInBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
    zoomInBtn.title = '拡大';
    zoomInBtn.setAttribute('aria-label', '拡大');

    const fitBtn = document.createElement('button');
    fitBtn.className = 'panzoom-sub-btn';
    fitBtn.textContent = 'フィット';
    fitBtn.title = '表示枠に合わせる';

    const resetBtn = document.createElement('button');
    resetBtn.className = 'panzoom-sub-btn';
    resetBtn.textContent = '100%';
    resetBtn.title = '原寸 (100%) で表示';

    controlsContainer.append(zoomOutBtn, zoomLabel, zoomInBtn, fitBtn, resetBtn);

    function applyTransform() {
      targetEl.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
      zoomLabel.textContent = `${Math.round(scale * 100)}%`;
    }

    function computeFit() {
      const sw = Math.max(100, stageEl.clientWidth - 32);
      const sh = Math.max(100, stageEl.clientHeight - 32);
      const maxFit = options.allowUpscaleFit ? 4 : 1;
      fitScale = Math.min(maxFit, sw / w, sh / h);
      scale = fitScale;
      tx = (stageEl.clientWidth - w * scale) / 2;
      ty = (stageEl.clientHeight - h * scale) / 2;
      applyTransform();
    }

    function setScaleAt(nextScale, cx, cy) {
      const clamped = Math.max(0.1, Math.min(8, nextScale));
      const ratio = clamped / scale;
      tx = cx - (cx - tx) * ratio;
      ty = cy - (cy - ty) * ratio;
      scale = clamped;
      applyTransform();
    }

    function setCenterScale(nextScale) {
      setScaleAt(nextScale, stageEl.clientWidth / 2, stageEl.clientHeight / 2);
    }

    zoomOutBtn.onclick = () => setCenterScale(scale / 1.25);
    zoomInBtn.onclick = () => setCenterScale(scale * 1.25);
    fitBtn.onclick = () => computeFit();
    resetBtn.onclick = () => {
      scale = 1;
      tx = (stageEl.clientWidth - w) / 2;
      ty = (stageEl.clientHeight - h) / 2;
      applyTransform();
    };

    stageEl.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rect = stageEl.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      setScaleAt(scale * factor, mx, my);
    }, { passive: false });

    let dragging = false;
    let startX = 0;
    let startY = 0;
    let startTx = 0;
    let startTy = 0;
    stageEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      startTx = tx;
      startTy = ty;
      stageEl.classList.add('dragging');
      stageEl.setPointerCapture(e.pointerId);
    });
    stageEl.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      tx = startTx + (e.clientX - startX);
      ty = startTy + (e.clientY - startY);
      applyTransform();
    });
    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      stageEl.classList.remove('dragging');
      try { stageEl.releasePointerCapture(e.pointerId); } catch (_) {}
    };
    stageEl.addEventListener('pointerup', endDrag);
    stageEl.addEventListener('pointercancel', endDrag);

    stageEl.addEventListener('dblclick', (e) => {
      const rect = stageEl.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      if (Math.abs(scale - fitScale) < 0.05) {
        const targetScale = fitScale < 0.95 ? 1 : (fitScale > 1.15 ? 1 : 2);
        setScaleAt(targetScale, mx, my);
      } else {
        computeFit();
      }
    });

    computeFit();
    requestAnimationFrame(() => computeFit());
  }

  function renderImagePanZoom(url, path, fileSize, svgText = null) {
    el.contentArea.innerHTML = `<div class="panzoom-stage" id="pzStage"><div class="panzoom-target" id="pzTarget"><img src="${url}" alt="${escapeHtml(path)}" draggable="false"></div></div>`;
    const stageEl = document.getElementById('pzStage');
    const targetEl = document.getElementById('pzTarget');
    const imgEl = targetEl.querySelector('img');
    const setup = () => {
      if (!stageEl.isConnected) return;
      const rect = imgEl.getBoundingClientRect();
      const w = imgEl.naturalWidth || rect.width || 800;
      const h = imgEl.naturalHeight || rect.height || 600;
      updateFileMeta(fileSize, svgText, { width: w, height: h });
      initPanZoomStage(stageEl, targetEl, w, h);
    };
    if (imgEl.complete) setup();
    else imgEl.onload = setup;
  }

  function updateFindCountDisplay() {
    if (!el.findCount) return;
    const total = state.findMatches.length;
    const cur = total > 0 && state.findIndex >= 0 ? state.findIndex + 1 : 0;
    const plus = state.virtualFindTruncated ? '+' : '';
    el.findCount.textContent = `${cur.toLocaleString()} / ${total.toLocaleString()}${plus}`;
  }

  function clearFindHighlights() {
    const marks = el.contentArea.querySelectorAll('mark.find-hl');
    if (marks.length) {
      const parents = new Set();
      marks.forEach(m => {
        if (m.parentNode) {
          parents.add(m.parentNode);
          m.replaceWith(document.createTextNode(m.textContent));
        }
      });
      parents.forEach(p => { try { p.normalize(); } catch (_) {} });
    }
    el.contentArea.querySelectorAll('td.csv-find-current').forEach(td => td.classList.remove('csv-find-current'));
    el.contentArea.querySelectorAll('.find-diagram-hit').forEach(node => node.classList.remove('find-diagram-hit', 'current'));
    el.contentArea.querySelectorAll('.svg-find-bg').forEach(node => node.remove());
    el.contentArea.querySelectorAll('.svg-find-hit').forEach(node => node.classList.remove('svg-find-hit', 'current'));
    state.findMatches = [];
    state.findIndex = -1;
    updateFindCountDisplay();
  }

  function highlightSvgTextElements(svgRoot, re, hitClass = 'svg-find-hit', bgClass = 'svg-find-bg') {
    if (!svgRoot || !re) return [];
    const hits = [];
    const svgNs = 'http://www.w3.org/2000/svg';
    svgRoot.querySelectorAll('text').forEach(textEl => {
      if (textEl.closest('mjx-container, button, .marp-notes')) return;
      const content = textEl.textContent || '';
      re.lastIndex = 0;
      if (!re.test(content)) return;
      textEl.classList.add(hitClass);
      hits.push(textEl);
      try {
        const bbox = textEl.getBBox();
        if (bbox && bbox.width > 0 && bbox.height > 0 && textEl.parentNode) {
          const rect = document.createElementNS(svgNs, 'rect');
          rect.setAttribute('class', bgClass);
          rect.setAttribute('x', String(bbox.x - 2));
          rect.setAttribute('y', String(bbox.y - 1));
          rect.setAttribute('width', String(bbox.width + 4));
          rect.setAttribute('height', String(bbox.height + 2));
          rect.setAttribute('rx', '3');
          rect.setAttribute('pointer-events', 'none');
          const tf = textEl.getAttribute('transform');
          if (tf) rect.setAttribute('transform', tf);
          textEl.parentNode.insertBefore(rect, textEl);
        }
      } catch (_) {}
    });
    return hits;
  }

  async function focusCurrentFindMatch() {
    if (state.virtualFindApi) {
      const match = state.findMatches[state.findIndex];
      const expectedKey = `${state.findCase ? '1' : '0'}:${state.findQuery}`;
      const expectedIdx = state.findIndex;
      if (match) {
        await state.virtualFindApi.jumpToMatch(match);
        if (`${state.findCase ? '1' : '0'}:${state.findQuery}` !== expectedKey || state.findIndex !== expectedIdx) return;
      }
      updateFindCountDisplay();
      return;
    }
    if (state.csvFindApi) {
      const match = state.findMatches[state.findIndex];
      if (match) state.csvFindApi.jumpToMatch(match);
      updateFindCountDisplay();
      return;
    }
    el.contentArea.querySelectorAll('mark.find-hl.current, .find-diagram-hit.current, .svg-find-hit.current, .svg-find-bg.current').forEach(m => m.classList.remove('current'));
    const cur = state.findMatches[state.findIndex];
    if (cur && cur.isConnected) {
      if (cur.closest('.json-container')) {
        let p = cur.parentElement;
        while (p && !p.classList.contains('json-container')) {
          if (p.classList.contains('json-children') && p.style.display === 'none') {
            const jNode = p.parentElement;
            if (jNode && typeof jNode._setCollapsed === 'function') jNode._setCollapsed(false);
          }
          if (p.classList.contains('json-str-clamped')) {
            p.classList.remove('json-str-clamped');
            const toggleBtn = p.parentElement?.querySelector('.json-str-toggle');
            if (toggleBtn) toggleBtn.textContent = '折りたたむ';
          }
          p = p.parentElement;
        }
      }
      if (cur.closest('.config-container')) {
        const sec = cur.closest('.config-section');
        if (sec && sec.classList.contains('collapsed') && typeof sec._setCollapsed === 'function') {
          sec._setCollapsed(false);
        }
        const clamped = cur.closest('.config-str-clamped');
        if (clamped) {
          clamped.classList.remove('config-str-clamped');
          const toggleBtn = clamped.parentElement?.querySelector('.config-str-toggle');
          if (toggleBtn) toggleBtn.textContent = '折りたたむ';
        }
      }
      if (cur.closest('.dom-container')) {
        let p = cur.parentElement;
        while (p && !p.classList.contains('dom-container')) {
          if (p.classList.contains('dom-children') && p.style.display === 'none') {
            const dNode = p.parentElement;
            if (dNode && typeof dNode._setCollapsed === 'function') dNode._setCollapsed(false);
          }
          if (p.classList.contains('dom-str-clamped')) {
            p.classList.remove('dom-str-clamped');
            const toggleBtn = p.parentElement?.querySelector('.dom-str-toggle');
            if (toggleBtn) toggleBtn.textContent = '折りたたむ';
          }
          p = p.parentElement;
        }
      }
      if (cur.closest('.style-container')) {
        const styleContainer = cur.closest('.style-container');
        const panel = cur.closest('.style-tab-panel');
        if (panel && panel.dataset.tab && typeof styleContainer._setTab === 'function') {
          styleContainer._setTab(panel.dataset.tab);
        }
        let p = cur.parentElement;
        while (p && p !== styleContainer) {
          if ((p.classList.contains('style-at-block') || p.classList.contains('style-rule')) &&
              p.classList.contains('collapsed') &&
              typeof p._setCollapsed === 'function') {
            p._setCollapsed(false);
          }
          p = p.parentElement;
        }
      }
      if (cur.closest('.diff-container')) {
        const card = cur.closest('.diff-file-card');
        if (card && card.classList.contains('collapsed') && typeof card._setCollapsed === 'function') {
          card._setCollapsed(false);
        }
      }
      if (cur.closest('.log-container')) {
        const logContainer = cur.closest('.log-container');
        const row = cur.closest('tr.log-row-cont');
        if (row && row.classList.contains('log-row-hidden') && typeof logContainer._expandStackGroup === 'function') {
          logContainer._expandStackGroup(row.dataset.groupId);
        }
      }
      cur.classList.add('current');
      if (cur.previousElementSibling && cur.previousElementSibling.classList.contains('svg-find-bg')) {
        cur.previousElementSibling.classList.add('current');
      }
      cur.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    }
    updateFindCountDisplay();
  }

  async function runDocumentFind(keepIndex = false) {
    if (state.virtualFindApi) {
      if (state.virtualFindSignal) state.virtualFindSignal.aborted = true;
      state.virtualFindSignal = null;
      const mySeq = ++state.virtualFindSeq;
      clearFindHighlights();
      const q = state.findQuery;
      if (!q) {
        state.virtualFindLastKey = '';
        state.virtualFindTruncated = false;
        state.virtualFindApi.redraw();
        return;
      }
      const curKey = `${state.findCase ? '1' : '0'}:${q}`;
      const sig = { aborted: false };
      state.virtualFindSignal = sig;
      state.virtualFindTruncated = false;
      if (el.findCount) el.findCount.textContent = '検索中… 0%';
      try {
        const res = await state.virtualFindApi.findMatches(q, state.findCase, {
          signal: sig,
          onProgress: (done, total, hitCount) => {
            if (sig.aborted || mySeq !== state.virtualFindSeq || !el.findCount) return;
            const pct = total > 0 ? Math.min(99, Math.round((done / total) * 100)) : 0;
            el.findCount.textContent = `検索中… ${pct}% (${(hitCount || 0).toLocaleString()})`;
          }
        });
        if (sig.aborted || mySeq !== state.virtualFindSeq) return;
        state.virtualFindSignal = null;
        state.virtualFindLastKey = curKey;
        state.virtualFindTruncated = !!(res && res.truncated);
        const matches = (res && res.matches) ? res.matches : [];
        state.findMatches = matches;
        if (matches.length) {
          state.findIndex = keepIndex && state.findIndex >= 0 ? Math.min(state.findIndex, matches.length - 1) : 0;
          await focusCurrentFindMatch();
        } else {
          state.virtualFindApi.redraw();
          updateFindCountDisplay();
        }
      } catch (_) {
        if (state.virtualFindSignal === sig) state.virtualFindSignal = null;
        if (mySeq === state.virtualFindSeq) updateFindCountDisplay();
      }
      return;
    }
    clearFindHighlights();
    const q = state.findQuery;
    if (!q) return;

    if (state.csvFindApi) {
      const matches = state.csvFindApi.findMatches(q, state.findCase);
      state.findMatches = matches;
      if (matches.length) {
        state.findIndex = keepIndex && state.findIndex >= 0 ? Math.min(state.findIndex, matches.length - 1) : 0;
        focusCurrentFindMatch();
      } else {
        state.csvFindApi.redraw();
        updateFindCountDisplay();
      }
      return;
    }

    const codeCells = el.contentArea.querySelectorAll('.code-table td.lc');
    const roots = codeCells.length ? Array.from(codeCells) : [el.contentArea];
    const textNodes = [];
    for (const root of roots) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          if (!node.nodeValue) return NodeFilter.FILTER_REJECT;
          const p = node.parentElement;
          if (!p || p.closest('script, style, button, input, textarea, .marp-notes, mjx-container')) return NodeFilter.FILTER_REJECT;
          if (p.closest('svg') && !p.closest('foreignObject')) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });
      let n;
      while ((n = walker.nextNode()) !== null) textNodes.push(n);
    }

    const flags = state.findCase ? 'g' : 'gi';
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags);
    const matchedMarks = [];

    for (const tNode of textNodes) {
      const str = tNode.nodeValue;
      re.lastIndex = 0;
      if (!re.test(str)) continue;
      re.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let last = 0;
      let m;
      while ((m = re.exec(str)) !== null) {
        if (m.index > last) frag.appendChild(document.createTextNode(str.slice(last, m.index)));
        const mark = document.createElement('mark');
        mark.className = 'find-hl';
        mark.textContent = m[0];
        frag.appendChild(mark);
        matchedMarks.push(mark);
        last = m.index + m[0].length;
        if (!m[0].length) break;
      }
      if (last < str.length) frag.appendChild(document.createTextNode(str.slice(last)));
      tNode.parentNode.replaceChild(frag, tNode);
    }

    const svgHits = [];
    const diagramHits = [];
    if (!codeCells.length) {
      el.contentArea.querySelectorAll('svg').forEach(svg => {
        if (svg.closest('mjx-container, button, .marp-notes')) return;
        svgHits.push(...highlightSvgTextElements(svg, re));
      });
      const needle = state.findCase ? q : q.toLowerCase();
      const checkDiagramHit = (node, text) => {
        if (!node || node.closest('.marp-notes, button')) return;
        if (node.querySelector('mark.find-hl, .svg-find-hit')) return;
        const hay = state.findCase ? text : text.toLowerCase();
        if (hay.indexOf(needle) !== -1) {
          node.classList.add('find-diagram-hit');
          diagramHits.push(node);
        }
      };
      el.contentArea.querySelectorAll('.mermaid-wrap').forEach(wrap => {
        checkDiagramHit(wrap, `${wrap.dataset.raw || ''}\n${wrap.textContent || ''}`);
      });
      el.contentArea.querySelectorAll('svg').forEach(svg => {
        if (svg.closest('.mermaid-wrap, mjx-container, button')) return;
        checkDiagramHit(svg, svg.textContent || '');
      });
      el.contentArea.querySelectorAll('mjx-container').forEach(mjx => {
        checkDiagramHit(mjx, mjx.textContent || '');
      });
    }

    const allMatches = (svgHits.length || diagramHits.length)
      ? [...matchedMarks, ...svgHits, ...diagramHits].sort((a, b) => {
          if (a === b) return 0;
          const pos = a.compareDocumentPosition(b);
          return (pos & Node.DOCUMENT_POSITION_FOLLOWING) ? -1 : 1;
        })
      : matchedMarks;

    state.findMatches = allMatches;
    if (allMatches.length) {
      state.findIndex = keepIndex && state.findIndex >= 0 ? Math.min(state.findIndex, allMatches.length - 1) : 0;
      focusCurrentFindMatch();
    } else {
      updateFindCountDisplay();
    }
  }

  function stepDocumentFind(delta) {
    if (state.virtualFindApi) {
      if (!state.findQuery) return;
      const curKey = `${state.findCase ? '1' : '0'}:${state.findQuery}`;
      if (state.virtualFindLastKey !== curKey || (!state.findMatches.length && !(state.virtualFindSignal && !state.virtualFindSignal.aborted))) {
        runDocumentFind(false);
        return;
      }
      if (!state.findMatches.length) return;
      const len = state.findMatches.length;
      state.findIndex = (state.findIndex + delta + len) % len;
      focusCurrentFindMatch();
      return;
    }
    if (!state.findMatches.length) {
      if (state.findQuery) runDocumentFind(false);
      return;
    }
    const len = state.findMatches.length;
    state.findIndex = (state.findIndex + delta + len) % len;
    focusCurrentFindMatch();
  }

  function setFindEnabled(enabled) {
    state.findEnabled = !!enabled;
    if (el.findBar) el.findBar.classList.toggle('visible', state.findEnabled);
    if (!state.findEnabled) clearFindHighlights();
  }

  function focusFindBar() {
    if (!state.activePath || !state.findEnabled || !el.findInput) return;
    const sel = window.getSelection ? String(window.getSelection()).trim() : '';
    if (sel && !sel.includes('\n') && sel.length <= 80) {
      state.findQuery = sel;
      el.findInput.value = sel;
      runDocumentFind(false);
    }
    el.findInput.focus();
    el.findInput.select();
  }

  function clearFindInput() {
    if (!el.findInput) return;
    if (state.virtualFindSignal) {
      state.virtualFindSignal.aborted = true;
      state.virtualFindSignal = null;
    }
    state.virtualFindSeq++;
    state.virtualFindLastKey = '';
    state.virtualFindTruncated = false;
    state.findQuery = '';
    el.findInput.value = '';
    clearFindHighlights();
    if (state.virtualFindApi) state.virtualFindApi.redraw();
    else if (state.csvFindApi) state.csvFindApi.redraw();
  }

  if (el.findClearBtn) {
    el.findClearBtn.addEventListener('click', () => {
      clearFindInput();
      el.findInput.focus();
    });
  }
  if (el.findPrevBtn) {
    el.findPrevBtn.addEventListener('click', () => stepDocumentFind(-1));
  }
  if (el.findNextBtn) {
    el.findNextBtn.addEventListener('click', () => stepDocumentFind(1));
  }
  if (el.findCaseBtn) {
    el.findCaseBtn.addEventListener('click', () => {
      state.findCase = !state.findCase;
      el.findCaseBtn.classList.toggle('active', state.findCase);
      if (state.findQuery) runDocumentFind(false);
      el.findInput.focus();
    });
  }
  if (el.findInput) {
    let findComposing = false;
    const handleFindTyping = (val) => {
      state.findQuery = val;
      if (state.virtualFindApi) {
        if (!val) {
          clearFindInput();
        } else if (state.virtualFindLastKey !== `${state.findCase ? '1' : '0'}:${val}`) {
          if (state.virtualFindSignal) { state.virtualFindSignal.aborted = true; state.virtualFindSignal = null; }
          state.virtualFindSeq++;
          state.virtualFindTruncated = false;
          clearFindHighlights();
          state.virtualFindApi.redraw();
        }
        return;
      }
      runDocumentFind(false);
    };
    el.findInput.addEventListener('compositionstart', () => { findComposing = true; });
    el.findInput.addEventListener('compositionend', (e) => {
      findComposing = false;
      handleFindTyping(e.target.value);
    });
    el.findInput.addEventListener('input', (e) => {
      if (findComposing || e.isComposing) return;
      handleFindTyping(e.target.value);
    });
    el.findInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !findComposing && !e.isComposing) {
        e.preventDefault();
        stepDocumentFind(e.shiftKey ? -1 : 1);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (state.virtualFindSignal && !state.virtualFindSignal.aborted) {
          state.virtualFindSignal.aborted = true;
          state.virtualFindSignal = null;
          state.virtualFindSeq++;
          state.virtualFindTruncated = false;
          clearFindHighlights();
          if (state.virtualFindApi) state.virtualFindApi.redraw();
        } else if (state.findQuery) {
          clearFindInput();
        } else {
          el.findInput.blur();
        }
      }
    });
  }

  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      if (!state.activePath || !state.findEnabled) return;
      e.preventDefault();
      focusFindBar();
    }
  });

  function safeDecodeHashPart(s) {
    let cur = String(s || '');
    for (let i = 0; i < 2; i++) {
      try {
        const next = decodeURIComponent(cur);
        if (next === cur) break;
        cur = next;
      } catch (_) { break; }
    }
    return cur;
  }

  function encodeReadableHashVal(s) {
    return safeDecodeHashPart(s).replace(/[&=#?%\s]/g, ch => encodeURIComponent(ch));
  }

  function buildViewerHash(filePath, anchor = '', comparePath = state.compareRightPath) {
    if (!filePath) return '';
    const encFile = safeDecodeHashPart(filePath).split('/').map(seg => encodeReadableHashVal(seg)).join('/');
    let h = `#file=${encFile}`;
    if (anchor) h += `&anchor=${encodeReadableHashVal(anchor)}`;
    if (comparePath) {
      const encCmp = safeDecodeHashPart(comparePath).split('/').map(seg => encodeReadableHashVal(seg)).join('/');
      h += `&compare=${encCmp}`;
    }
    return h;
  }

  function parseViewerHash(rawHash = window.location.hash) {
    const h = (rawHash || '').replace(/^#/, '');
    if (!h) return { file: '', anchor: '', compare: '', vcs: '', oldOid: '', newOid: '', diffMode: '' };
    const params = new URLSearchParams(h);
    return {
      file: safeDecodeHashPart(params.get('file') || ''),
      anchor: safeDecodeHashPart(params.get('anchor') || ''),
      compare: safeDecodeHashPart(params.get('compare') || ''),
      vcs: safeDecodeHashPart(params.get('vcs') || ''),
      oldOid: safeDecodeHashPart(params.get('old') || ''),
      newOid: safeDecodeHashPart(params.get('new') || ''),
      diffMode: safeDecodeHashPart(params.get('diffMode') || '')
    };
  }

  function buildViewerDiffHash(filePath, { oldOid = null, newOid = null, newIsWorktree = false, diffMode = state.vcsDiffMode } = {}) {
    if (!filePath) return '';
    const encFile = safeDecodeHashPart(filePath).split('/').map(seg => encodeReadableHashVal(seg)).join('/');
    const oldVal = oldOid ? encodeReadableHashVal(oldOid) : 'none';
    const newVal = newIsWorktree ? 'worktree' : encodeReadableHashVal(newOid || '');
    let h = `#file=${encFile}&vcs=diff&old=${oldVal}&new=${newVal}`;
    if (diffMode === 'unified') h += '&diffMode=unified';
    return h;
  }

  function updateVcsDiffHistory(m, replace = false) {
    if (!m || !m.path) return;
    const nextHash = buildViewerDiffHash(m.path, {
      oldOid: m.oldOid || null,
      newOid: m.newOid || null,
      newIsWorktree: !!m.newIsWorktree,
      diffMode: state.vcsDiffMode
    });
    if (!nextHash) return;
    const nextState = {
      path: m.path,
      anchor: '',
      vcs: 'diff',
      oldOid: m.oldOid || null,
      newOid: m.newOid || null,
      newIsWorktree: !!m.newIsWorktree,
      diffMode: state.vcsDiffMode,
      scrollTop: 0,
      csvScrollTop: 0
    };
    try {
      if (replace) {
        history.replaceState(nextState, '', nextHash);
      } else if (safeDecodeHashPart(window.location.hash) !== safeDecodeHashPart(nextHash)) {
        saveScrollStateToHistory();
        history.pushState(nextState, '', nextHash);
      }
    } catch (_) {
      try { if (!replace) window.location.hash = nextHash; } catch (__) {}
    }
  }

  let historyScrollTimer = null;
  function saveScrollStateToHistory() {
    if (historyScrollTimer) {
      clearTimeout(historyScrollTimer);
      historyScrollTimer = null;
    }
    if (!state.activePath) return;
    try {
      const cur = (history.state && typeof history.state === 'object') ? history.state : { path: state.activePath, anchor: '' };
      if (cur.path && cur.path !== state.activePath) return;
      const cw = document.getElementById('csvTableWrap');
      const nextState = {
        ...cur,
        path: state.activePath,
        scrollTop: el.contentArea ? el.contentArea.scrollTop : 0,
        csvScrollTop: cw ? cw.scrollTop : 0,
        slideIndex: state.slideIndex,
        slideGrid: state.slideGrid,
        presentationMode: !!state.presentationMode,
        fileViewMode: !!state.fileViewMode
      };
      history.replaceState(nextState, '', window.location.hash || buildViewerHash(state.activePath, cur.anchor || ''));
    } catch (_) {}
  }

  function scheduleSaveScrollToHistory() {
    if (!state.activePath) return;
    if (historyScrollTimer) clearTimeout(historyScrollTimer);
    historyScrollTimer = setTimeout(saveScrollStateToHistory, 120);
  }
  el.contentArea.addEventListener('scroll', scheduleSaveScrollToHistory, { passive: true });

  function updateViewerHistory(filePath, anchor = '', replace = false, skipPreSaveScroll = false) {
    const nextHash = buildViewerHash(filePath, anchor, state.compareRightPath);
    if (!nextHash) return;
    const cleanAnchor = safeDecodeHashPart(anchor || '');
    const nextState = {
      path: filePath,
      anchor: cleanAnchor,
      compare: state.compareRightPath || '',
      scrollTop: 0,
      csvScrollTop: 0,
      presentationMode: !!state.presentationMode,
      fileViewMode: !!state.fileViewMode
    };
    try {
      if (replace) {
        history.replaceState(nextState, '', nextHash);
      } else if (safeDecodeHashPart(window.location.hash) !== safeDecodeHashPart(nextHash)) {
        if (!skipPreSaveScroll) saveScrollStateToHistory();
        history.pushState(nextState, '', nextHash);
      }
    } catch (_) {
      try { if (!replace) window.location.hash = nextHash; } catch (__) {}
    }
  }

  function syncMarpSlideHistory(filePath, slideIdx) {
    if (!filePath || state.activePath !== filePath) return;
    const anchor = `slide-${slideIdx + 1}`;
    const nextHash = buildViewerHash(filePath, anchor);
    if (!nextHash) return;
    try {
      const cur = (history.state && typeof history.state === 'object') ? history.state : {};
      if (cur.path && cur.path !== filePath) return;
      const nextState = {
        ...cur,
        path: filePath,
        anchor,
        scrollTop: el.contentArea ? el.contentArea.scrollTop : 0,
        csvScrollTop: 0,
        slideIndex: slideIdx,
        slideGrid: false,
        presentationMode: !!state.presentationMode,
        fileViewMode: !!state.fileViewMode
      };
      history.replaceState(nextState, '', nextHash);
    } catch (_) {}
  }

  function openGuidePromptModal() {
    if (el.guidePromptModal) el.guidePromptModal.classList.add('visible');
  }
  function closeGuidePromptModal() {
    if (el.guidePromptModal) el.guidePromptModal.classList.remove('visible');
  }
  function showGuideError(msg) {
    if (el.guideErrorMsg) el.guideErrorMsg.textContent = msg;
    if (el.guideErrorModal) el.guideErrorModal.classList.add('visible');
  }
  function closeGuideErrorModal() {
    if (el.guideErrorModal) el.guideErrorModal.classList.remove('visible');
  }

  if (el.guidePromptCancelBtn) el.guidePromptCancelBtn.addEventListener('click', closeGuidePromptModal);
  if (el.guidePromptModal) {
    el.guidePromptModal.addEventListener('click', (e) => {
      if (e.target === el.guidePromptModal) closeGuidePromptModal();
    });
  }
  if (el.guideErrorCloseBtn) el.guideErrorCloseBtn.addEventListener('click', closeGuideErrorModal);
  if (el.guideErrorModal) {
    el.guideErrorModal.addEventListener('click', (e) => {
      if (e.target === el.guideErrorModal) closeGuideErrorModal();
    });
  }

  async function findGuidePathInDirHandle(dirHandle) {
    try {
      const samplesDir = await dirHandle.getDirectoryHandle('samples');
      await samplesDir.getFileHandle('01_guide.md');
      return 'samples/01_guide.md';
    } catch (_) {}
    try {
      await dirHandle.getFileHandle('01_guide.md');
      return '01_guide.md';
    } catch (_) {}
    return null;
  }

  async function loadGuideFromDirHandle(dirHandle, guidePath) {
    if (!(await confirmOpenFolderIfDuplicate(dirHandle, dirHandle.name))) return;
    await saveHandleByKey(GUIDE_HANDLE_KEY, dirHandle);
    await saveDirHandle(dirHandle);
    await recordRecentItem({ key: `dir:${dirHandle.name}`, type: 'folder', name: dirHandle.name, path: dirHandle.name }, dirHandle);
    await loadFromDirHandle(dirHandle, guidePath);
  }

  if (el.guidePromptOpenBtn) {
    el.guidePromptOpenBtn.addEventListener('click', async () => {
      closeGuidePromptModal();
      if (!window.showDirectoryPicker) {
        showGuideError('お使いのブラウザはフォルダ選択機能に対応していません。Microsoft Edge または Google Chrome をご利用ください。');
        return;
      }
      try {
        const dirHandle = await window.showDirectoryPicker({ mode: 'read' });
        const guidePath = await findGuidePathInDirHandle(dirHandle);
        if (!guidePath) {
          showGuideError('選択されたフォルダ内にガイドファイル（samples/01_guide.md または 01_guide.md）が見つかりませんでした。viewer.html が含まれている正しいフォルダを指定してください。');
          return;
        }
        await loadGuideFromDirHandle(dirHandle, guidePath);
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        showGuideError('フォルダを開けませんでした: ' + (err?.message || String(err)));
      }
    });
  }

  async function openGuide() {
    let guideKey = null;
    for (const k of state.files.keys()) {
      if (k === '01_guide.md' || k.endsWith('/01_guide.md')) {
        guideKey = k;
        break;
      }
    }
    if (guideKey) {
      const parts = guideKey.split('/');
      for (let i = 0; i < parts.length - 1; i++) {
        state.collapsedDirs.delete(parts.slice(0, i + 1).join('/'));
      }
      await openFile(guideKey);
      return;
    }

    if (!window.showDirectoryPicker) {
      showGuideError('お使いのブラウザはフォルダ選択機能に対応していません。Microsoft Edge または Google Chrome をご利用ください。');
      return;
    }

    const cachedHandle = await loadHandleByKey(GUIDE_HANDLE_KEY);
    if (cachedHandle) {
      try {
        let perm = await cachedHandle.queryPermission({ mode: 'read' });
        if (perm !== 'granted') perm = await cachedHandle.requestPermission({ mode: 'read' });
        if (perm === 'granted') {
          const guidePath = await findGuidePathInDirHandle(cachedHandle);
          if (guidePath) {
            await loadGuideFromDirHandle(cachedHandle, guidePath);
            return;
          }
        }
      } catch (_) {}
    }

    openGuidePromptModal();
  }

  function decodeCsvBuffer(buf, { encoding = state.csvEncoding || 'utf-8', autoDetect = !state.csvEncodingManual, updateState = true } = {}) {
    if (autoDetect && encoding === 'utf-8') {
      try {
        return new TextDecoder('utf-8', { fatal: true }).decode(buf);
      } catch (_) {
        if (updateState) state.csvEncoding = 'shift_jis';
        return new TextDecoder('shift_jis').decode(buf);
      }
    }
    return new TextDecoder(encoding).decode(buf);
  }

  async function openFile(path, options = {}) {
    const isVirtual = !!options.virtualFile;
    const preserve = !!options.preserveViewState;
    const prevScroll = preserve ? captureContentScrollState() : null;
    const restoreScroll = () => {
      if (!preserve) return;
      restoreContentScrollState(prevScroll);
    };

    const seq = ++state.openSeq;
    if (!preserve && !isVirtual && !options.skipHistory && !options.replaceHistory && !options.skipPreSaveScroll) {
      saveScrollStateToHistory();
    }
    if (!preserve && !isVirtual && state.activePath && !state.vcsMode && el.contentArea) {
      const prevSnap = captureContentScrollState();
      if (prevSnap) state.fileScrollPositions.set(state.activePath, prevSnap);
      if (state.activeMarpSlides && !state.slideGrid && !state.mdShowRaw) {
        state.fileSlideIndices.set(state.activePath, state.slideIndex);
      }
    }
    state.activePath = path;
    state.selectedTreePath = path;
    if (!isVirtual) {
      try { localStorage.setItem('mv_last_file', path); } catch (_) {}
      saveTabSessionMeta({ lastFile: path });
      if (!preserve && !options.skipHistory) {
        updateViewerHistory(path, options.anchor || '', !!options.replaceHistory, !!options.skipPreSaveScroll);
      }
    }
    if (!options.preserveVcsMode && !isVirtual) {
      state.vcsMode = null;
    } else if (options.vcsMode) {
      state.vcsMode = options.vcsMode;
    }
    updateVcsBanner();

    if (!preserve) {
      state.mdMode = 'auto';
      state.mdShowRaw = !!state.showRawPref;
      state.mmdShowRaw = !!state.showRawPref;
      state.slideGrid = typeof options.restoreSlideGrid === 'boolean' ? options.restoreSlideGrid : !!state.slideGrid;
      state.slideIndex = typeof options.restoreSlideIndex === 'number'
        ? options.restoreSlideIndex
        : ((!isVirtual && !state.vcsMode && !options.anchor && !state.slideGrid && !state.mdShowRaw && state.fileSlideIndices.has(path))
            ? state.fileSlideIndices.get(path)
            : 0);
      state.csvEncoding = 'utf-8';
      state.csvEncodingManual = false;
      state.csvPage = 0;
      state.csvSortCol = null;
      state.csvSearch = '';
      state.csvSearchCols = null;
      state.csvColWidths = null;
      state.csvHasHeader = true;
      state.csvShowRaw = !!state.showRawPref;
      state.jsonRaw = !!state.showRawPref;
      state.configRaw = !!state.showRawPref;
      state.domRaw = !!state.showRawPref;
      state.styleRaw = !!state.showRawPref;
      state.diffRaw = !!state.showRawPref;
      state.logRaw = !!state.showRawPref;
      state.findQuery = '';
      if (el.findInput) el.findInput.value = '';
    }
    const flScroll = preserve ? el.fileList.scrollTop : null;
    renderFileList();
    if (flScroll !== null) el.fileList.scrollTop = flScroll;

    let info = state.files.get(path);
    if (isVirtual) {
      info = await classifyFileEntry(path, options.virtualFile);
    }
    if (!info) return;
    if (state.vcsOpen && !isVirtual && !preserve) {
      renderVcsDock();
    }
    if (state.virtualFindSignal) {
      state.virtualFindSignal.aborted = true;
      state.virtualFindSignal = null;
    }
    state.virtualFindSeq++;
    state.virtualFindApi = null;
    state.virtualFindLastKey = '';
    state.virtualFindTruncated = false;
    state.csvFindApi = null;
    state.csvPrintApi = null;
    clearPrintMarpDeck();
    state.activeMarpSlides = null;
    state.activeSlideTitle = '';
    if (!preserve) {
      state.marpTempTheme = null;
      if (el.marpTempThemeBanner) el.marpTempThemeBanner.classList.remove('visible');
      state.presAnnotations.clear();
    }
    if (!preserve) hideMarpNotesUI();
    clearFindHighlights();
    if (state.presentationMode && (!info.supported || (info.ext !== 'md' && info.ext !== 'markdown'))) {
      state.presentationMode = false;
      state.fileViewMode = true;
      try {
        localStorage.setItem('mv_presentation_mode', 'false');
        localStorage.setItem('mv_file_view_mode', 'true');
      } catch (_) {}
    }
    updateScrollTopBtn();
    el.subbar.style.display = 'flex';
    updatePinButtonState(isVirtual);
    renderPinnedBar();
    applyPresentationMode();
    applyFileViewMode();
    const badgeExtLabel = info.isMarp ? 'MARP' : (info.ext === 'dockerfile' ? 'DOCKER' : (info.ext === 'makefile' ? 'MAKE' : (info.ext === 'txt' && info.rawExt ? info.rawExt.toUpperCase() : (info.ext ? info.ext.toUpperCase() : 'TXT'))));
    el.currentTypeBadge.textContent = info.supported
      ? badgeExtLabel
      : (info.rawExt ? `${info.rawExt.toUpperCase()} (未対応)` : '未対応');
    el.currentTypeBadge.title = (info.supported && info.detectedFromContent)
      ? `中身から自動判定: ${badgeExtLabel}`
      : '';
    updateFileMeta(info.file.size, null);
    resetSubbarAll();
    if (!info.supported || (info.ext !== 'md' && info.ext !== 'markdown')) {
      clearOutline();
    }
    state.activeDocPrintHeader = true;
    if (state.customStyleEl && !(info.ext === 'md' || info.ext === 'markdown')) {
      state.customStyleEl.remove();
      state.customStyleEl = null;
    }

    if (!info.supported) {
      setFindEnabled(false);
      closeSubbarMoreMenu();
      if (el.subbarMoreBtn) el.subbarMoreBtn.disabled = !state.fileViewMode;
      const fname = path.split('/').pop() || path;
      el.contentArea.innerHTML = `
        <div class="unsupported-wrap">
          <div class="empty-state unsupported-state">
            <div class="unsupported-icon" aria-hidden="true">⚠️</div>
            <h2>このファイル形式には対応していません</h2>
            <p class="unsupported-name">${escapeHtml(fname)}</p>
            <p>未対応のファイル形式、またはバイナリファイルのため表示できません。</p>
            <div class="unsupported-formats">
              <div class="unsupported-formats-title">対応している主なファイル形式</div>
              <ul>
                <li><strong>ドキュメント・図:</strong> Markdown (.md), Marpスライド, Mermaid (.mmd), PDF</li>
                <li><strong>データ・設定:</strong> CSV / TSV, JSON / JSONL, YAML, TOML, INI, XML, .env, LOG</li>
                <li><strong>画像:</strong> PNG, JPG, GIF, WebP, SVG, AVIF, BMP, ICO</li>
                <li><strong>コード・テキスト:</strong> HTML, CSS, JS / TS, Python, Go, Rust, SQL, diff 等の各種テキスト</li>
              </ul>
            </div>
          </div>
        </div>
      `;
      return;
    }

    const LARGE_FILE_THRESHOLD = 50 * 1024;
    if (!preserve && info.file.size >= LARGE_FILE_THRESHOLD && info.ext !== 'pdf') {
      const fname = path.split('/').pop() || path;
      el.contentArea.innerHTML = `
        <div class="viewer-loading">
          <div class="loading-spinner"></div>
          <div><strong>${escapeHtml(fname)}</strong> (${escapeHtml(formatBytesHuman(info.file.size))}) を読み込み中...</div>
        </div>
      `;
      await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
      if (seq !== state.openSeq) return;
    }

    const maybeMountRightCompare = () => {
      if (state.compareRightPath && !isVirtual && !state.presentationMode && !state.vcsMode) {
        restoreOrMountCompareRightPane();
      }
    };

    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp', 'ico'].includes(info.ext)) {
      setFindEnabled(false);
      const url = !isVirtual ? (getOrCreateBlobUrl(path) || URL.createObjectURL(info.file)) : URL.createObjectURL(info.file);
      renderImagePanZoom(url, path, info.file.size, null);
      maybeMountRightCompare();
      return;
    }
    if (info.ext === 'svg') {
      const text = await info.file.text();
      if (seq !== state.openSeq) return;
      updateFileMeta(info.file.size, text);
      const url = !isVirtual ? (getOrCreateBlobUrl(path) || URL.createObjectURL(info.file)) : URL.createObjectURL(info.file);
      const drawSvg = () => {
        const showCode = !!state.showRawPref;
        resetSubbarAll();
        addCompareAndRawMenuItems({ isRaw: showCode, onRedraw: drawSvg });
        setFindEnabled(showCode || state.splitCompare);
        if (showCode) {
          updateFileMeta(info.file.size, text, null);
          renderCodeView(text, 'xml', false);
          if (state.findEnabled && state.findQuery) runDocumentFind(false);
        } else {
          renderImagePanZoom(url, path, info.file.size, text);
          if (state.splitCompare) wrapCompareWithRaw(text, 'xml');
        }
        maybeMountRightCompare();
      };
      drawSvg();
      restoreScroll();
      return;
    }

    if (info.ext === 'pdf') {
      setFindEnabled(false);
      const url = !isVirtual ? (getOrCreateBlobUrl(path) || URL.createObjectURL(info.file)) : URL.createObjectURL(info.file);
      el.contentArea.innerHTML = `<iframe class="pdf-viewer-frame" src="${url}" title="${escapeHtml(path)}"></iframe>`;
      maybeMountRightCompare();
      return;
    }

    const applyHistoryScroll = () => {
      if (preserve) return false;
      const hasHistoryScroll = typeof options.restoreScrollTop === 'number';
      const savedPos = (!hasHistoryScroll && !isVirtual && !state.vcsMode && !options.anchor)
        ? state.fileScrollPositions.get(path)
        : null;
      if (!hasHistoryScroll && !savedPos) return false;
      const targetTop = hasHistoryScroll
        ? options.restoreScrollTop
        : (savedPos.main ? savedPos.main.top : 0);
      const targetCsvTop = hasHistoryScroll
        ? (typeof options.restoreCsvScrollTop === 'number' ? options.restoreCsvScrollTop : 0)
        : (savedPos.innerSelector === '#csvTableWrap' && savedPos.inner ? savedPos.inner.top : 0);
      const innerSel = !hasHistoryScroll && savedPos ? savedPos.innerSelector : null;
      const innerTop = !hasHistoryScroll && savedPos && savedPos.inner ? savedPos.inner.top : 0;
      const applyPos = () => {
        if (seq !== state.openSeq) return;
        el.contentArea.scrollTop = targetTop;
        const cw = document.getElementById('csvTableWrap');
        if (cw && targetCsvTop) cw.scrollTop = targetCsvTop;
        if (innerSel && innerSel !== '#csvTableWrap' && innerTop) {
          const innerEl = el.contentArea.querySelector(innerSel);
          if (innerEl) innerEl.scrollTop = innerTop;
        }
        if (state.outlineScrollHandler) state.outlineScrollHandler();
        updateScrollTopBtn();
      };
      applyPos();
      requestAnimationFrame(applyPos);
      el.contentArea.querySelectorAll('img').forEach(img => {
        if (!img.complete) img.addEventListener('load', applyPos, { once: true });
      });
      return true;
    };

    if (info.ext === 'csv' || info.ext === 'tsv') {
      setFindEnabled(true);
      await renderCsvFile(info.file, info.ext === 'tsv');
      if (state.findEnabled && state.findQuery) runDocumentFind(false);
      applyHistoryScroll();
      restoreScroll();
      maybeMountRightCompare();
      return;
    }

    if (info.ext === 'log') {
      setFindEnabled(true);
      await renderLogFile(info.file, info.ext, path);
      if (state.findEnabled && state.findQuery) runDocumentFind(false);
      applyHistoryScroll();
      restoreScroll();
      maybeMountRightCompare();
      return;
    }

    if (info.ext === 'jsonl') {
      setFindEnabled(true);
      await renderJsonlFile(info.file, path);
      if (state.findEnabled && state.findQuery) runDocumentFind(false);
      applyHistoryScroll();
      restoreScroll();
      maybeMountRightCompare();
      return;
    }

    const SPECIAL_TEXT_EXTS = new Set([
      'json', 'ini', 'toml', 'yaml', 'yml', 'env', 'properties',
      'html', 'htm', 'xhtml', 'xml', 'xsl', 'xslt',
      'css', 'scss', 'less', 'diff', 'patch', 'mmd', 'mermaid', 'md', 'markdown'
    ]);
    const isDatapackage = path.toLowerCase().endsWith('datapackage.json');
    if (!isDatapackage && (!SPECIAL_TEXT_EXTS.has(info.ext) || (state.showRawPref && info.file.size > 2 * 1024 * 1024))) {
      setFindEnabled(true);
      await renderCodeFile(info.file, info.ext, path);
      if (state.findEnabled && state.findQuery) runDocumentFind(false);
      applyHistoryScroll();
      restoreScroll();
      maybeMountRightCompare();
      return;
    }

    const text = await info.file.text();
    if (seq !== state.openSeq) return;
    updateFileMeta(info.file.size, text);
    if (path.toLowerCase().endsWith('datapackage.json')) {
      setFindEnabled(true);
      await renderDataPackageView(text, path);
    } else if (info.ext === 'json') {
      setFindEnabled(true);
      renderJsonView(text, false);
    } else if (info.ext === 'ini' || info.ext === 'toml' || info.ext === 'yaml' || info.ext === 'yml' || info.ext === 'env' || info.ext === 'properties') {
      setFindEnabled(true);
      renderConfigView(text, info.ext);
    } else if (info.ext === 'html' || info.ext === 'htm' || info.ext === 'xhtml' || info.ext === 'xml' || info.ext === 'xsl' || info.ext === 'xslt') {
      setFindEnabled(true);
      renderDomView(text, info.ext);
    } else if (info.ext === 'css' || info.ext === 'scss' || info.ext === 'less') {
      setFindEnabled(true);
      renderStyleView(text, info.ext);
    } else if (info.ext === 'diff' || info.ext === 'patch') {
      setFindEnabled(true);
      renderDiffView(text, info.ext);
    } else if (info.ext === 'mmd' || info.ext === 'mermaid') {
      await renderMermaidStandalone(text);
    } else if (info.ext === 'md' || info.ext === 'markdown') {
      setFindEnabled(true);
      await renderMarkdownFile(text, path, !preserve ? (options.anchor || '') : '');
    } else {
      setFindEnabled(true);
      renderCodeView(text, info.ext, true);
    }
    if (state.findEnabled && state.findQuery) runDocumentFind(false);
    if (applyHistoryScroll()) {
      // restored from history state
    } else if (!preserve && options.anchor) {
      scrollToHeadingAnchor(options.anchor);
      requestAnimationFrame(() => scrollToHeadingAnchor(options.anchor));
    } else if (!preserve && !options.anchor) {
      el.contentArea.scrollTop = 0;
    }
    restoreScroll();
    maybeMountRightCompare();
  }

