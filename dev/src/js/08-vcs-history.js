  /**
   * 08-vcs-history.js — Git/jj履歴パネル、コミット間・作業ツリー差分表示（テキスト・画像・Markdown/Marp）
   * 依存: 01-core-state.js, 04-files-find-history.js, 07-viewers-and-compare.js, git-reader.js
   */
  // --- VCS History & Diff Integration ---
  function resetVcsState() {
    state.vcs = null;
    state.vcsOpen = false;
    state.vcsMode = null;
    state.vcsExpandedCommit = null;
    state.vcsSelectedRef = null;
    state.vcsRefsCache = null;
    state.vcsRefPopoverOpen = false;
    if (el.vcsRefPopover) el.vcsRefPopover.classList.add('hidden');
    if (el.vcsHistoryBtn) el.vcsHistoryBtn.style.display = 'none';
    if (el.vcsDock) el.vcsDock.classList.add('hidden');
    updateVcsBanner();
    updateVcsRightOffset();
    if (typeof applyProportionalPaneWidths === 'function') applyProportionalPaneWidths();
  }

  function updateVcsRightOffset() {
    const isVisible = !!(el.vcsDock && !document.body.classList.contains('presentation-mode'));
    const offset = isVisible ? Math.round(el.vcsDock.getBoundingClientRect().width) : 0;
    document.documentElement.style.setProperty('--vcs-right-offset', `${offset}px`);
  }

  function updateVcsButtons(options = {}) {
    if (!el.vcsHistoryBtn || !el.vcsDock) return;
    if (!state.vcs || (!state.vcs.hasGit && !state.vcs.hasJj)) {
      el.vcsHistoryBtn.style.display = 'none';
      el.vcsDock.classList.add('hidden');
      updateVcsRightOffset();
      if (typeof applyProportionalPaneWidths === 'function') applyProportionalPaneWidths();
      return;
    }
    el.vcsHistoryBtn.style.display = 'flex';
    el.vcsHistoryBtn.classList.toggle('active', state.vcsOpen);
    el.vcsHistoryBtn.setAttribute('aria-checked', String(!!state.vcsOpen));
    if (el.vcsHistoryCheck) el.vcsHistoryCheck.textContent = state.vcsOpen ? '✓' : '';
    const noAnim = !!(options && options.instant) || document.documentElement.classList.contains('mv-restoring');
    if (noAnim) el.vcsDock.classList.add('resizing');
    el.vcsDock.classList.toggle('hidden', !state.vcsOpen);
    if (noAnim) {
      void el.vcsDock.offsetWidth;
      requestAnimationFrame(() => {
        if (el.vcsDock) el.vcsDock.classList.remove('resizing');
      });
    }
    if (typeof applyProportionalPaneWidths === 'function') applyProportionalPaneWidths();
    updateVcsRightOffset();
    let label = '';
    if (state.vcs.hasJj && state.vcs.hasGit) {
      const br = state.vcs.headInfo?.branch ? ` · ${state.vcs.headInfo.branch}` : '';
      label = `jj+git${br}`;
    } else if (state.vcs.hasGit) {
      const br = state.vcs.headInfo?.branch ? ` · ${state.vcs.headInfo.branch}` : '';
      label = `git${br}`;
    } else if (state.vcs.hasJj) {
      label = 'jj (非colocate)';
    }
    if (el.vcsDockBadge) {
      if (state.vcsSelectedRef) {
        el.vcsDockBadge.textContent = `${state.vcsSelectedRef.type === 'tag' ? '🏷️' : '🌿'} ${state.vcsSelectedRef.name}`;
      } else {
        el.vcsDockBadge.textContent = label;
      }
    }
    if (el.vcsRefPickerBtn) {
      el.vcsRefPickerBtn.disabled = !state.vcs.hasGit;
    }
  }

  function updateVcsBanner() {
    if (!el.vcsPastBanner || !el.vcsPastBannerText) return;
    if (!state.vcsMode) {
      el.vcsPastBanner.classList.remove('visible');
      el.vcsPastBannerText.textContent = '';
      return;
    }
    el.vcsPastBanner.classList.add('visible');
    if (state.vcsMode.type === 'past') {
      const c = state.vcsMode.commit;
      const parsed = window.MfGitReader.parseCommitMessage(c.message);
      el.vcsPastBannerText.textContent = `🕒 過去バージョン閲覧中: ${c.shortOid} (${formatVcsDate(c.timestamp)}) — ${parsed.title}`;
    } else if (state.vcsMode.type === 'diff') {
      el.vcsPastBannerText.textContent = `⚖️ 差分表示中: ${state.vcsMode.path} (${state.vcsMode.oldLabel} → ${state.vcsMode.newLabel})`;
    }
  }

  function formatVcsDate(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  async function readVcsRefStat(vcs) {
    if (!vcs || !vcs.hasGit || !vcs.fs) return null;
    const headStat = await vcs.fs.statFile('.git/HEAD');
    const refStat = vcs.headInfo?.refPath ? await vcs.fs.statFile(vcs.headInfo.refPath) : null;
    return {
      head: headStat ? `${headStat.lastModified}:${headStat.size}` : '',
      ref: refStat ? `${refStat.lastModified}:${refStat.size}` : ''
    };
  }

  async function initVcsForDirHandle(dirHandle) {
    if (!window.MfGitReader || !dirHandle) {
      resetVcsState();
      return;
    }
    try {
      const repo = await window.MfGitReader.openRepo(dirHandle);
      if (!repo.hasGit && !repo.hasJj) {
        resetVcsState();
        return;
      }
      const headInfo = repo.hasGit ? await repo.reader.getHeadInfo() : null;
      state.vcs = { ...repo, headInfo, refStat: null };
      state.vcs.refStat = await readVcsRefStat(state.vcs);
      state.vcsMode = null;
      state.vcsExpandedCommit = null;
      state.vcsSelectedRef = null;
      state.vcsRefsCache = null;
      state.vcsRefPopoverOpen = false;
      updateVcsButtons();
      updateVcsBanner();
      if (state.vcsOpen) renderVcsDock();
    } catch (err) {
      console.warn('VCS init warning:', err);
      resetVcsState();
    }
  }

  async function checkVcsAutoReload(activeFileUpdated) {
    if (!state.vcs || !state.vcs.hasGit) return;
    try {
      const nextStat = await readVcsRefStat(state.vcs);
      const prev = state.vcs.refStat;
      const repoChanged = !prev || prev.head !== nextStat?.head || prev.ref !== nextStat?.ref;
      if (repoChanged) {
        state.vcs.reader.invalidateCache();
        state.vcs.headInfo = await state.vcs.reader.getHeadInfo();
        state.vcs.refStat = await readVcsRefStat(state.vcs);
        state.vcsRefsCache = null;
        updateVcsButtons();
      }
      if (state.vcsOpen && (repoChanged || activeFileUpdated)) {
        await renderVcsDock();
      }
    } catch (err) {
      console.warn('VCS auto reload warning:', err);
    }
  }

  function bytesEqual(a, b) {
    if (!a || !b || a.byteLength !== b.byteLength) return false;
    for (let i = 0; i < a.byteLength; i++) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }

  function normalizeCrLfBytes(bytes) {
    if (!bytes || bytes.byteLength === 0) return bytes;
    let hasCrLf = false;
    for (let i = 0; i < bytes.byteLength - 1; i++) {
      if (bytes[i] === 0x0d && bytes[i + 1] === 0x0a) {
        hasCrLf = true;
        break;
      }
    }
    if (!hasCrLf) return bytes;
    const out = new Uint8Array(bytes.byteLength);
    let j = 0;
    for (let i = 0; i < bytes.byteLength; i++) {
      if (bytes[i] === 0x0d && i + 1 < bytes.byteLength && bytes[i + 1] === 0x0a) continue;
      out[j++] = bytes[i];
    }
    return out.subarray(0, j);
  }

  function vcsContentEqual(a, b) {
    if (bytesEqual(a, b)) return true;
    if (!a || !b) return false;
    const isText = typeof isLikelyTextBytes === 'function'
      ? (isLikelyTextBytes(a.subarray(0, 8192)) && isLikelyTextBytes(b.subarray(0, 8192)))
      : false;
    if (!isText) return false;
    return bytesEqual(normalizeCrLfBytes(a), normalizeCrLfBytes(b));
  }

  async function openPastVersion(commit, path) {
    if (!state.vcs || !state.vcs.reader) return;
    const fileObj = await state.vcs.reader.readFileAtCommit(commit.oid, path);
    if (!fileObj) {
      alert(`${commit.shortOid} の時点では ${path} は存在しませんでした。`);
      return;
    }
    const name = path.split('/').pop() || path;
    const virtualFile = new File([fileObj.bytes], name, { lastModified: commit.timestamp || 0 });
    await openFile(path, {
      virtualFile,
      preserveVcsMode: true,
      vcsMode: { type: 'past', commit, path }
    });
    if (state.vcsOpen) renderVcsDock();
  }

  async function openVcsDiff({ oldBytes, newBytes, oldLabel, newLabel, oldOid = null, newOid = null, newIsWorktree = false, path, commit = null, isDirty = false }, options = {}) {
    const prevPath = state.activePath;
    state.activePath = path;
    updateCurrentPathDisplay();
    try { localStorage.setItem('mv_last_file', path); } catch (_) {}
    if (prevPath !== path) {
      const parts = path.split('/');
      for (let i = 0; i < parts.length - 1; i++) {
        state.collapsedDirs.delete(parts.slice(0, i + 1).join('/'));
      }
      renderFileList();
    }
    state.vcsMode = { type: 'diff', oldBytes, newBytes, oldLabel, newLabel, oldOid, newOid, newIsWorktree, path, commit, isDirty };
    updateVcsBanner();
    clearOutline();
    resetSubbarAll();
    setFindEnabled(false);
    el.subbar.style.display = 'flex';
    el.currentTypeBadge.textContent = 'DIFF';
    if (!options.skipHistory) {
      updateVcsDiffHistory(state.vcsMode, !!options.replaceHistory);
    }
    await renderVcsDiffContent();
    if (state.vcsOpen) renderVcsDock();
  }

  async function restoreVcsDiffFromHash(hashTarget, { replaceHistory = true, skipHistory = false } = {}) {
    if (!hashTarget || hashTarget.vcs !== 'diff' || !hashTarget.file) return false;
    if (!state.vcs || !state.vcs.hasGit || !state.vcs.reader) return false;
    const filePath = hashTarget.file;
    if (!state.files.has(filePath)) return false;

    const oldOid = (hashTarget.oldOid && hashTarget.oldOid !== 'none') ? hashTarget.oldOid : null;
    const newIsWorktree = hashTarget.newOid === 'worktree';
    const newOid = (!newIsWorktree && hashTarget.newOid) ? hashTarget.newOid : null;
    if (!newIsWorktree && !newOid) return false;

    if (hashTarget.diffMode === 'unified' || hashTarget.diffMode === 'split') {
      state.vcsDiffMode = hashTarget.diffMode;
    }

    try {
      let oldBytes = null;
      let oldLabel = 'なし (新規)';
      if (oldOid) {
        const oldObj = await state.vcs.reader.readFileAtCommit(oldOid, filePath);
        oldBytes = oldObj ? oldObj.bytes : null;
        oldLabel = oldOid.slice(0, 7);
      }

      let newBytes = null;
      let newLabel = '';
      if (newIsWorktree) {
        const info = state.files.get(filePath);
        if (!info || !info.file) return false;
        newBytes = new Uint8Array(await info.file.arrayBuffer());
        newLabel = '作業ツリー (最新)';
      } else {
        const newObj = await state.vcs.reader.readFileAtCommit(newOid, filePath);
        newBytes = newObj ? newObj.bytes : null;
        newLabel = newOid.slice(0, 7);
      }

      await openVcsDiff({
        oldBytes,
        newBytes,
        oldLabel,
        newLabel,
        oldOid,
        newOid,
        newIsWorktree,
        path: filePath,
        isDirty: newIsWorktree
      }, { replaceHistory, skipHistory });
      return true;
    } catch (err) {
      console.warn('Failed to restore diff from hash:', err);
      return false;
    }
  }

  async function renderVcsDiffContent() {
    const m = state.vcsMode;
    if (!m || m.type !== 'diff') return;
    const ext = getExt(m.path);
    const isBinaryImage = IMG_EXTS.has(ext) && ext !== 'svg';

    if (isBinaryImage) {
      const oldUrl = m.oldBytes ? URL.createObjectURL(new Blob([m.oldBytes])) : '';
      const newUrl = m.newBytes ? URL.createObjectURL(new Blob([m.newBytes])) : '';
      el.contentArea.innerHTML = `
        <div class="vcs-diff-wrap">
          <div class="vcs-diff-toolbar">
            <div><strong>${escapeHtml(m.path)}</strong> — 画像差分 (${escapeHtml(m.oldLabel)} → ${escapeHtml(m.newLabel)})</div>
            <button type="button" class="vcs-action-btn" id="vcsDiffBackBtn">最新に戻る</button>
          </div>
          <div class="vcs-diff-img-grid">
            <div class="vcs-diff-img-card">
              <div style="font-size:12px;font-weight:700;">Before (${escapeHtml(m.oldLabel)})</div>
              ${oldUrl ? `<img src="${oldUrl}" alt="before">` : '<div class="vcs-notice">ファイルなし</div>'}
            </div>
            <div class="vcs-diff-img-card">
              <div style="font-size:12px;font-weight:700;">After (${escapeHtml(m.newLabel)})</div>
              ${newUrl ? `<img src="${newUrl}" alt="after">` : '<div class="vcs-notice">ファイル削除</div>'}
            </div>
          </div>
        </div>
      `;
      const backBtn = document.getElementById('vcsDiffBackBtn');
      if (backBtn) backBtn.onclick = () => openFile(m.path);
      return;
    }

    const dec = new TextDecoder('utf-8', { fatal: false });
    const oldText = m.oldBytes ? dec.decode(m.oldBytes) : '';
    const newText = m.newBytes ? dec.decode(m.newBytes) : '';
    const ops = window.MfGitReader.computeLineDiff(oldText, newText);
    const addedCount = ops.reduce((n, o) => n + (o.type === 'add' ? 1 : 0), 0);
    const deletedCount = ops.reduce((n, o) => n + (o.type === 'del' ? 1 : 0), 0);

    const ctx = 3;
    const keep = new Uint8Array(ops.length);
    for (let i = 0; i < ops.length; i++) {
      if (ops[i].type !== 'eq') {
        const from = Math.max(0, i - ctx);
        const to = Math.min(ops.length - 1, i + ctx);
        for (let k = from; k <= to; k++) keep[k] = 1;
      }
    }

    const mode = state.vcsDiffMode || 'split';
    let rowsHtml = '';
    let i = 0;
    while (i < ops.length) {
      if (!keep[i]) {
        let j = i;
        while (j < ops.length && !keep[j]) j++;
        const hiddenCount = j - i;
        if (hiddenCount > 2) {
          const colSpan = mode === 'split' ? 4 : 3;
          rowsHtml += `<tr class="vcs-diff-fold-row" data-fold-start="${i}" data-fold-end="${j}"><td colspan="${colSpan}"><button type="button" class="vcs-diff-fold-btn" data-fold-start="${i}" data-fold-end="${j}">⋯ ${hiddenCount} 行を省略（クリックで展開） ⋯</button></td></tr>`;
          i = j;
          continue;
        }
      }
      if (mode === 'unified') {
        const op = ops[i];
        const cls = op.type === 'add' ? 'vcs-diff-add' : (op.type === 'del' ? 'vcs-diff-del' : '');
        const prefix = op.type === 'add' ? '+' : (op.type === 'del' ? '-' : ' ');
        rowsHtml += `<tr class="${cls}"><td class="vcs-diff-ln">${op.oldLine ?? ''}</td><td class="vcs-diff-ln">${op.newLine ?? ''}</td><td>${escapeHtml(prefix + op.text)}</td></tr>`;
        i++;
      } else {
        const op = ops[i];
        if (op.type === 'eq') {
          rowsHtml += `<tr><td class="vcs-diff-ln">${op.oldLine}</td><td>${escapeHtml(op.text)}</td><td class="vcs-diff-ln">${op.newLine}</td><td>${escapeHtml(op.text)}</td></tr>`;
          i++;
        } else {
          const dels = [];
          const adds = [];
          while (i < ops.length && ops[i].type === 'del') { dels.push(ops[i]); i++; }
          while (i < ops.length && ops[i].type === 'add') { adds.push(ops[i]); i++; }
          const maxLen = Math.max(dels.length, adds.length);
          for (let k = 0; k < maxLen; k++) {
            const d = dels[k];
            const a = adds[k];
            rowsHtml += `<tr>`;
            if (d) {
              rowsHtml += `<td class="vcs-diff-ln vcs-diff-del">${d.oldLine}</td><td class="vcs-diff-del">${escapeHtml(d.text)}</td>`;
            } else {
              rowsHtml += `<td class="vcs-diff-ln vcs-diff-empty"></td><td class="vcs-diff-empty"></td>`;
            }
            if (a) {
              rowsHtml += `<td class="vcs-diff-ln vcs-diff-add">${a.newLine}</td><td class="vcs-diff-add">${escapeHtml(a.text)}</td>`;
            } else {
              rowsHtml += `<td class="vcs-diff-ln vcs-diff-empty"></td><td class="vcs-diff-empty"></td>`;
            }
            rowsHtml += `</tr>`;
          }
        }
      }
    }

    if (!rowsHtml) {
      const colSpan = mode === 'split' ? 4 : 3;
      rowsHtml = `<tr><td colspan="${colSpan}" style="padding:16px;text-align:center;color:var(--text-muted);">差分はありません。</td></tr>`;
    }

    el.contentArea.innerHTML = `
      <div class="vcs-diff-wrap">
        <div class="vcs-diff-toolbar">
          <div><strong>${escapeHtml(m.path)}</strong> <span style="color:var(--text-muted);">(${escapeHtml(m.oldLabel)} → ${escapeHtml(m.newLabel)})</span></div>
          <div class="vcs-diff-stats">
            <span class="vcs-stat-add">+${addedCount}</span>
            <span class="vcs-stat-del">-${deletedCount}</span>
          </div>
          <div class="vcs-diff-mode-group">
            <button type="button" class="vcs-action-btn ${mode === 'split' ? 'active' : ''}" id="vcsDiffSplitBtn" style="${mode === 'split' ? 'border-color:var(--accent);color:var(--accent);' : ''}">Split</button>
            <button type="button" class="vcs-action-btn ${mode === 'unified' ? 'active' : ''}" id="vcsDiffUnifiedBtn" style="${mode === 'unified' ? 'border-color:var(--accent);color:var(--accent);' : ''}">Unified</button>
            <button type="button" class="vcs-action-btn" id="vcsDiffBackBtn">最新に戻る</button>
          </div>
        </div>
        <div style="overflow-x:auto;">
          <table class="vcs-diff-table">
            ${mode === 'split' ? '<colgroup><col style="width:44px;"><col><col style="width:44px;"><col></colgroup>' : '<colgroup><col style="width:44px;"><col style="width:44px;"><col></colgroup>'}
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </div>
    `;
    const splitBtn = document.getElementById('vcsDiffSplitBtn');
    const unifiedBtn = document.getElementById('vcsDiffUnifiedBtn');
    const backBtn = document.getElementById('vcsDiffBackBtn');
    if (splitBtn) splitBtn.onclick = () => { state.vcsDiffMode = 'split'; updateVcsDiffHistory(m, true); renderVcsDiffContent(); };
    if (unifiedBtn) unifiedBtn.onclick = () => { state.vcsDiffMode = 'unified'; updateVcsDiffHistory(m, true); renderVcsDiffContent(); };
    if (backBtn) backBtn.onclick = () => openFile(m.path);
    el.contentArea.querySelectorAll('.vcs-diff-fold-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const s = Number(btn.dataset.foldStart);
        const e = Number(btn.dataset.foldEnd);
        const row = btn.closest('tr');
        if (!row) return;
        const frag = document.createDocumentFragment();
        for (let idx = s; idx < e; idx++) {
          const op = ops[idx];
          const tr = document.createElement('tr');
          if (mode === 'unified') {
            tr.innerHTML = `<td class="vcs-diff-ln">${op.oldLine ?? ''}</td><td class="vcs-diff-ln">${op.newLine ?? ''}</td><td>${escapeHtml(' ' + op.text)}</td>`;
          } else {
            tr.innerHTML = `<td class="vcs-diff-ln">${op.oldLine}</td><td>${escapeHtml(op.text)}</td><td class="vcs-diff-ln">${op.newLine}</td><td>${escapeHtml(op.text)}</td>`;
          }
          frag.appendChild(tr);
        }
        row.replaceWith(frag);
      });
    });
  }

  function renderCommitCardHtml(commit, { path = null, isPastActive = false, diffRole = null, showFiles = false, refsMap = null } = {}) {
    const parsed = window.MfGitReader.parseCommitMessage(commit.message);
    const jjSummaryHtml = parsed.logSections.length
      ? `<div class="vcs-jj-summary">${parsed.logSections.map(s => `<div class="vcs-jj-row"><span class="vcs-jj-label">${escapeHtml(s.label)}</span><span class="vcs-jj-text">${escapeHtml(s.text)}</span></div>`).join('')}</div>`
      : '';
    const statusPill = commit.fileStatus ? `<span class="vcs-status-pill">${escapeHtml(commit.fileStatus)}</span>` : '';
    const diffRoleBadge = diffRole === 'old'
      ? '<span class="vcs-diff-role-badge is-old">比較元 (旧)</span>'
      : (diffRole === 'new' ? '<span class="vcs-diff-role-badge is-new">比較先 (新)</span>' : '');
    const cardStateClass = diffRole === 'old'
      ? 'active-diff-old'
      : (diffRole === 'new' ? 'active-diff-new' : (isPastActive ? 'active-past' : ''));
    const refList = refsMap ? (refsMap.get(commit.oid) || []) : [];
    const refPillsHtml = refList.map(r => `<span class="vcs-ref-pill ${r.type === 'tag' ? 'is-tag' : ''}">${r.type === 'tag' ? '🏷️' : '🌿'} ${escapeHtml(r.name)}</span>`).join('');
    const actionsHtml = path
      ? `<div class="vcs-commit-actions">
          <button type="button" class="vcs-action-btn" data-vcs-action="view" data-oid="${escapeHtml(commit.oid)}">👁️ この時点を表示</button>
          <div class="vcs-diff-menu-wrap">
            <button type="button" class="vcs-action-btn" data-vcs-action="diff-menu" data-oid="${escapeHtml(commit.oid)}">⚖️ 差分表示 ▾</button>
          </div>
        </div>`
      : `<div class="vcs-commit-actions">
          <button type="button" class="vcs-action-btn" data-vcs-action="toggle-files" data-oid="${escapeHtml(commit.oid)}">${showFiles ? '▲ 変更ファイルを閉じる' : '📂 変更ファイルを見る'}</button>
        </div>`;
    return `
      <div class="vcs-commit-card ${cardStateClass}" data-oid="${escapeHtml(commit.oid)}">
        <div class="vcs-commit-title">${escapeHtml(parsed.title)}</div>
        <div class="vcs-commit-meta">
          <span class="vcs-oid">${escapeHtml(commit.shortOid)}</span>
          ${diffRoleBadge}
          ${statusPill}
          ${refPillsHtml}
          <span>${escapeHtml(formatVcsDate(commit.timestamp))}</span>
          <span>${escapeHtml(commit.author)}</span>
        </div>
        ${jjSummaryHtml}
        ${actionsHtml}
        ${showFiles ? `<div class="vcs-repo-files" id="vcsRepoFiles_${escapeHtml(commit.shortOid)}"><div class="vcs-notice">変更ファイルを読み込み中...</div></div>` : ''}
      </div>
    `;
  }

  function closeAllVcsDiffMenus() {
    el.vcsDockBody?.querySelectorAll('.vcs-diff-menu').forEach(m => m.remove());
  }

  function bindVcsDiffMenuDismissOnce() {
    if (window._vcsDiffMenuDocBound) return;
    window._vcsDiffMenuDocBound = true;
    document.addEventListener('click', (e) => {
      if (e.target && e.target.closest && e.target.closest('.vcs-diff-menu-wrap')) return;
      closeAllVcsDiffMenus();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeAllVcsDiffMenus();
    });
  }

  async function runVcsRelativeDiff({ commit, commits, path, startOid, currentInfo, steps, dir = 'prev' }) {
    const n = Math.max(1, Math.floor(Number(steps) || 1));
    let list = commits;
    let idx = list.findIndex(c => c.oid === commit.oid);
    if (dir === 'next') {
      if (idx < 0) return;
      const targetIdx = idx - n;
      if (targetIdx >= 0) {
        const targetCommit = list[targetIdx];
        const [oldObj, newObj] = await Promise.all([
          state.vcs.reader.readFileAtCommit(commit.oid, path),
          state.vcs.reader.readFileAtCommit(targetCommit.oid, path)
        ]);
        await openVcsDiff({
          oldBytes: oldObj ? oldObj.bytes : null,
          newBytes: newObj ? newObj.bytes : null,
          oldLabel: commit.shortOid,
          newLabel: `${n}つ後 (${targetCommit.shortOid})`,
          oldOid: commit.oid,
          newOid: targetCommit.oid,
          path,
          commit
        });
      } else if (targetIdx === -1 && currentInfo) {
        const [oldObj, workBuf] = await Promise.all([
          state.vcs.reader.readFileAtCommit(commit.oid, path),
          currentInfo.file.arrayBuffer()
        ]);
        await openVcsDiff({
          oldBytes: oldObj ? oldObj.bytes : null,
          newBytes: new Uint8Array(workBuf),
          oldLabel: commit.shortOid,
          newLabel: '作業ツリー (最新)',
          oldOid: commit.oid,
          newIsWorktree: true,
          path,
          commit
        });
      } else {
        alert(`指定された数だけ新しい履歴がありません（最新コミットまであと ${idx} 件です）。`);
      }
      return;
    }

    if (idx >= 0 && idx + n >= list.length) {
      list = await state.vcs.reader.getLog({ limit: idx + n + 5, path, startOid });
      idx = list.findIndex(c => c.oid === commit.oid);
    }
    const targetCommit = (idx >= 0 && idx + n < list.length) ? list[idx + n] : null;
    const [oldObj, newObj] = await Promise.all([
      targetCommit ? state.vcs.reader.readFileAtCommit(targetCommit.oid, path) : Promise.resolve(null),
      state.vcs.reader.readFileAtCommit(commit.oid, path)
    ]);
    const oldLabel = targetCommit
      ? `${n}つ前 (${targetCommit.shortOid})`
      : (n === 1 ? 'なし (新規)' : `${n}つ前 (新規作成前)`);
    await openVcsDiff({
      oldBytes: oldObj ? oldObj.bytes : null,
      newBytes: newObj ? newObj.bytes : null,
      oldLabel,
      newLabel: commit.shortOid,
      oldOid: targetCommit ? targetCommit.oid : null,
      newOid: commit.oid,
      path,
      commit
    });
  }

  function openVcsDiffMenu({ wrap, commit, commits, path, startOid, currentInfo, isHeadDirty, selectedRef, headInfo }) {
    const existing = wrap.querySelector('.vcs-diff-menu');
    closeAllVcsDiffMenus();
    if (existing) return;

    const idx = commits.findIndex(c => c.oid === commit.oid);
    const maxPrev = idx >= 0 ? Math.max(0, commits.length - 1 - idx) : 0;
    const maxNext = idx >= 0 ? Math.max(0, idx) : 0;
    const defaultDir = maxPrev > 0 ? 'prev' : (maxNext > 0 ? 'next' : 'prev');
    const isSameAsLatest = !isHeadDirty && ((!selectedRef && idx === 0) || (headInfo?.oid && commit.oid === headInfo.oid));

    const menu = document.createElement('div');
    menu.className = 'vcs-diff-menu';
    menu.innerHTML = `
      ${currentInfo ? `<button type="button" class="vcs-diff-menu-item" data-diff-choice="work" ${isSameAsLatest ? 'disabled style="opacity:0.45;cursor:not-allowed;"' : ''}>📄 最新との差分</button><div class="vcs-diff-menu-divider"></div>` : ''}
      <button type="button" class="vcs-diff-menu-item" data-diff-choice="rel" data-steps="1">${maxPrev === 0 ? '1つ前との差分 (新規)' : '1つ前との差分'}</button>
      <button type="button" class="vcs-diff-menu-item" data-diff-choice="rel" data-steps="2" ${maxPrev < 2 ? 'disabled style="opacity:0.45;cursor:not-allowed;"' : ''}>2つ前との差分</button>
      <button type="button" class="vcs-diff-menu-item" data-diff-choice="rel" data-steps="3" ${maxPrev < 3 ? 'disabled style="opacity:0.45;cursor:not-allowed;"' : ''}>3つ前との差分</button>
      <div class="vcs-diff-menu-divider"></div>
      <div class="vcs-diff-custom-row">
        <input type="number" class="vcs-diff-custom-input" min="1" max="${Math.max(1, maxPrev, maxNext)}" value="1" aria-label="相対コミット数">
        <span>つ</span>
        <select class="vcs-diff-dir-select" aria-label="方向">
          <option value="prev" ${defaultDir === 'prev' ? 'selected' : ''} ${maxPrev === 0 ? 'disabled' : ''}>前</option>
          <option value="next" ${defaultDir === 'next' ? 'selected' : ''} ${maxNext === 0 ? 'disabled' : ''}>後</option>
        </select>
        <button type="button" class="vcs-action-btn" data-diff-choice="custom">表示</button>
      </div>
    `;
    wrap.appendChild(menu);

    const customInput = menu.querySelector('.vcs-diff-custom-input');
    const dirSelect = menu.querySelector('.vcs-diff-dir-select');
    const customBtn = menu.querySelector('[data-diff-choice="custom"]');

    const getCurMax = () => (dirSelect?.value === 'next' ? maxNext : maxPrev);
    const syncCustomBounds = () => {
      const maxVal = getCurMax();
      if (!customInput || !customBtn) return;
      if (maxVal <= 0) {
        customInput.min = '0';
        customInput.max = '0';
        customInput.value = '0';
        customInput.disabled = true;
        customBtn.disabled = true;
      } else {
        customInput.disabled = false;
        customBtn.disabled = false;
        customInput.min = '1';
        customInput.max = String(maxVal);
        const cur = Math.floor(Number(customInput.value) || 1);
        customInput.value = String(Math.max(1, Math.min(maxVal, cur)));
      }
    };
    syncCustomBounds();

    const triggerCustomDiff = async () => {
      const maxVal = getCurMax();
      if (maxVal <= 0) return;
      const steps = Math.max(1, Math.min(maxVal, Math.floor(Number(customInput?.value || 1))));
      const dir = dirSelect?.value === 'next' ? 'next' : 'prev';
      closeAllVcsDiffMenus();
      await runVcsRelativeDiff({ commit, commits, path, startOid, currentInfo, steps, dir });
    };

    menu.querySelectorAll('[data-diff-choice]').forEach(item => {
      item.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        if (item.disabled) return;
        const choice = item.dataset.diffChoice;
        if (choice === 'work' && currentInfo) {
          closeAllVcsDiffMenus();
          const useLatestCommit = !isHeadDirty && !selectedRef && commits.length > 0 && commits[0].oid !== commit.oid;
          if (useLatestCommit) {
            const latestCommit = commits[0];
            const [oldObj, newObj] = await Promise.all([
              state.vcs.reader.readFileAtCommit(commit.oid, path),
              state.vcs.reader.readFileAtCommit(latestCommit.oid, path)
            ]);
            await openVcsDiff({
              oldBytes: oldObj ? oldObj.bytes : null,
              newBytes: newObj ? newObj.bytes : null,
              oldLabel: commit.shortOid,
              newLabel: `最新 (${latestCommit.shortOid})`,
              oldOid: commit.oid,
              newOid: latestCommit.oid,
              path,
              commit
            });
          } else {
            const [oldObj, workBuf] = await Promise.all([
              state.vcs.reader.readFileAtCommit(commit.oid, path),
              currentInfo.file.arrayBuffer()
            ]);
            await openVcsDiff({
              oldBytes: oldObj ? oldObj.bytes : null,
              newBytes: new Uint8Array(workBuf),
              oldLabel: commit.shortOid,
              newLabel: '作業ツリー (最新)',
              oldOid: commit.oid,
              newIsWorktree: true,
              path,
              commit
            });
          }
        } else if (choice === 'rel') {
          const steps = Number(item.dataset.steps || 1);
          closeAllVcsDiffMenus();
          await runVcsRelativeDiff({ commit, commits, path, startOid, currentInfo, steps, dir: 'prev' });
        } else if (choice === 'custom') {
          await triggerCustomDiff();
        }
      });
    });

    if (dirSelect) {
      dirSelect.addEventListener('click', (ev) => ev.stopPropagation());
      dirSelect.addEventListener('change', () => syncCustomBounds());
    }
    if (customInput) {
      customInput.addEventListener('click', (ev) => ev.stopPropagation());
      customInput.addEventListener('input', () => {
        const maxVal = getCurMax();
        if (maxVal <= 0 || customInput.value === '') return;
        const v = Math.floor(Number(customInput.value));
        if (!Number.isFinite(v) || v < 1) customInput.value = '1';
        else if (v > maxVal) customInput.value = String(maxVal);
      });
      customInput.addEventListener('change', () => syncCustomBounds());
      customInput.addEventListener('keydown', async (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          await triggerCustomDiff();
        }
      });
    }
  }

  async function renderVcsFileScope({ refBannerHtml, bindBackHeadBtn, refsMap, selectedRef, startOid }) {
    const path = state.activePath;
    if (!path) {
      el.vcsDockBody.innerHTML = refBannerHtml + `<div class="vcs-notice">ファイルを選択すると履歴を表示します。</div>`;
      bindBackHeadBtn();
      return;
    }
    const [headInfo, commits] = await Promise.all([
      state.vcs.reader.getHeadInfo(),
      state.vcs.reader.getLog({ limit: 200, maxScan: 1000, path, startOid })
    ]);
    let dirtyHtml = '';
    let headBytes = null;
    let isHeadDirty = false;
    const currentInfo = state.files.get(path);
    if (headInfo?.oid && currentInfo) {
      const [headObj, workBuf] = await Promise.all([
        state.vcs.reader.readFileAtCommit(headInfo.oid, path),
        currentInfo.file.arrayBuffer()
      ]);
      headBytes = headObj ? headObj.bytes : null;
      const workBytes = new Uint8Array(workBuf);
      isHeadDirty = headBytes ? !vcsContentEqual(headBytes, workBytes) : true;
      const diffOldOid = state.vcsMode?.type === 'diff' ? state.vcsMode.oldOid : null;
      const diffNewOid = state.vcsMode?.type === 'diff' ? state.vcsMode.newOid : null;
      const isDiffNewWorktree = state.vcsMode?.type === 'diff' && !!state.vcsMode.newIsWorktree;
      if (!selectedRef && isHeadDirty) {
        dirtyHtml = `
          <div class="vcs-dirty-card ${isDiffNewWorktree ? 'active-diff-new' : ''}">
            <div class="vcs-dirty-title">✏️ 未コミットの変更があります ${isDiffNewWorktree ? '<span class="vcs-diff-role-badge is-new">比較先 (新)</span>' : ''}</div>
            <div class="vcs-commit-actions">
              <button type="button" class="vcs-action-btn" id="vcsDiffHeadBtn">⚖️ HEADとの差分を見る</button>
            </div>
          </div>
        `;
      } else if (isDiffNewWorktree) {
        dirtyHtml = `
          <div class="vcs-dirty-card active-diff-new">
            <div class="vcs-dirty-title">📄 作業ツリー (最新) <span class="vcs-diff-role-badge is-new">比較先 (新)</span></div>
          </div>
        `;
      }
    }
    if (!commits.length && !dirtyHtml) {
      el.vcsDockBody.innerHTML = refBannerHtml + `<div class="vcs-notice"><code>${escapeHtml(path)}</code> のコミット履歴はまだありません。</div>`;
      bindBackHeadBtn();
      return;
    }
    const activePastOid = state.vcsMode?.type === 'past' ? state.vcsMode.commit.oid : null;
    const diffOldOid = state.vcsMode?.type === 'diff' ? state.vcsMode.oldOid : null;
    const diffNewOid = state.vcsMode?.type === 'diff' ? state.vcsMode.newOid : null;
    el.vcsDockBody.innerHTML = refBannerHtml + dirtyHtml + commits.map(c => renderCommitCardHtml(c, {
      path,
      isPastActive: c.oid === activePastOid,
      diffRole: c.oid === diffNewOid ? 'new' : (c.oid === diffOldOid ? 'old' : null),
      refsMap
    })).join('');
    bindBackHeadBtn();

    const diffHeadBtn = document.getElementById('vcsDiffHeadBtn');
    if (diffHeadBtn && currentInfo) {
      diffHeadBtn.onclick = async () => {
        const workBuf = await currentInfo.file.arrayBuffer();
        await openVcsDiff({
          oldBytes: headBytes,
          newBytes: new Uint8Array(workBuf),
          oldLabel: `HEAD (${headInfo.oid.slice(0, 7)})`,
          newLabel: '作業ツリー (最新)',
          oldOid: headInfo.oid,
          newIsWorktree: true,
          path,
          isDirty: true
        });
      };
    }

    bindVcsDiffMenuDismissOnce();

    const commitMap = new Map(commits.map(c => [c.oid, c]));
    el.vcsDockBody.querySelectorAll('[data-vcs-action]').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const action = btn.dataset.vcsAction;
        const commit = commitMap.get(btn.dataset.oid);
        if (!commit) return;
        if (action === 'view') {
          closeAllVcsDiffMenus();
          await openPastVersion(commit, path);
        } else if (action === 'diff-menu') {
          e.stopPropagation();
          const wrap = btn.closest('.vcs-diff-menu-wrap');
          if (!wrap) return;
          openVcsDiffMenu({ wrap, commit, commits, path, startOid, currentInfo, isHeadDirty, selectedRef, headInfo });
        }
      });
    });
  }

  async function renderVcsRepoChangedFiles(commit) {
    const container = document.getElementById(`vcsRepoFiles_${commit.shortOid}`);
    if (!container) return;
    const changed = await state.vcs.reader.getCommitChangedFiles(commit.oid, commit.parents[0] || null);
    if (!changed.length) {
      container.innerHTML = `<div class="vcs-notice">変更ファイルはありません。</div>`;
      return;
    }
    container.innerHTML = changed.map(f => `
      <div class="vcs-repo-file-row">
        <span class="vcs-status-pill">${escapeHtml(f.status)}</span>
        <span class="vcs-repo-file-path" data-repo-path="${escapeHtml(f.path)}" title="${escapeHtml(f.path)}">${escapeHtml(f.path)}</span>
        ${f.status !== 'D' ? `<button type="button" class="vcs-action-btn" data-repo-view="${escapeHtml(f.path)}" title="この時点を表示">👁️</button>` : ''}
        <button type="button" class="vcs-action-btn" data-repo-diff="${escapeHtml(f.path)}" title="親との差分">⚖️</button>
      </div>
    `).join('');
    container.querySelectorAll('[data-repo-path]').forEach(span => {
      span.addEventListener('click', () => {
        const p = span.dataset.repoPath;
        if (state.files.has(p)) openFile(p);
      });
    });
    container.querySelectorAll('[data-repo-view]').forEach(b => {
      b.addEventListener('click', () => openPastVersion(commit, b.dataset.repoView));
    });
    container.querySelectorAll('[data-repo-diff]').forEach(b => {
      b.addEventListener('click', async () => {
        const p = b.dataset.repoDiff;
        const parentOid = commit.parents[0] || null;
        const [oldObj, newObj] = await Promise.all([
          parentOid ? state.vcs.reader.readFileAtCommit(parentOid, p) : Promise.resolve(null),
          state.vcs.reader.readFileAtCommit(commit.oid, p)
        ]);
        await openVcsDiff({
          oldBytes: oldObj ? oldObj.bytes : null,
          newBytes: newObj ? newObj.bytes : null,
          oldLabel: parentOid ? parentOid.slice(0, 7) : 'なし (新規)',
          newLabel: commit.shortOid,
          oldOid: parentOid,
          newOid: commit.oid,
          path: p,
          commit
        });
      });
    });
  }

  let vcsRepoObserver = null;
  let vcsRepoScrollHandler = null;
  let vcsRepoLoadSession = 0;

  function cleanupVcsRepoInfiniteScroll() {
    vcsRepoLoadSession++;
    if (vcsRepoObserver) {
      vcsRepoObserver.disconnect();
      vcsRepoObserver = null;
    }
    if (vcsRepoScrollHandler && el.vcsDockBody) {
      el.vcsDockBody.removeEventListener('scroll', vcsRepoScrollHandler);
      vcsRepoScrollHandler = null;
    }
  }

  async function renderVcsRepoScope({ refBannerHtml, bindBackHeadBtn, refsMap, startOid }) {
    cleanupVcsRepoInfiniteScroll();
    const session = vcsRepoLoadSession;
    const pageSize = 30;
    const firstPage = await state.vcs.reader.getLogPage({ limit: pageSize, maxScan: 120, startOid });
    if (session !== vcsRepoLoadSession) return;

    const commits = [...firstPage.commits];
    let cursor = firstPage.nextCursor;
    let hasMore = firstPage.hasMore;
    let loading = false;

    if (!commits.length) {
      el.vcsDockBody.innerHTML = refBannerHtml + `<div class="vcs-notice">コミット履歴がありません。</div>`;
      bindBackHeadBtn();
      return;
    }

    const diffOldOid = state.vcsMode?.type === 'diff' ? state.vcsMode.oldOid : null;
    const diffNewOid = state.vcsMode?.type === 'diff' ? state.vcsMode.newOid : null;
    const buildCardsHtml = (list) => list.map(c => renderCommitCardHtml(c, {
      showFiles: state.vcsExpandedCommit === c.oid,
      diffRole: c.oid === diffNewOid ? 'new' : (c.oid === diffOldOid ? 'old' : null),
      refsMap
    })).join('');

    el.vcsDockBody.innerHTML = refBannerHtml + buildCardsHtml(commits) + `<div class="vcs-load-sentinel" id="vcsRepoSentinel"></div>`;
    bindBackHeadBtn();

    const commitMap = new Map(commits.map(c => [c.oid, c]));
    const sentinel = document.getElementById('vcsRepoSentinel');

    const updateSentinel = () => {
      if (!sentinel) return;
      if (loading) {
        sentinel.innerHTML = `<span class="vcs-load-spinner"></span><span>履歴を読み込み中...</span>`;
      } else if (hasMore) {
        sentinel.innerHTML = `<span>スクロールでさらに読み込み...</span>`;
      } else {
        sentinel.innerHTML = `<span>すべての履歴を表示しました（全 ${commits.length} 件）</span>`;
      }
    };
    updateSentinel();

    const bindToggleFilesButtons = () => {
      el.vcsDockBody.querySelectorAll('[data-vcs-action="toggle-files"]:not([data-bound])').forEach(btn => {
        btn.dataset.bound = '1';
        btn.addEventListener('click', async () => {
          const oid = btn.dataset.oid;
          const commit = commitMap.get(oid);
          const card = btn.closest('.vcs-commit-card');
          if (!commit || !card) return;

          const existing = card.querySelector('.vcs-repo-files');
          if (existing) {
            existing.remove();
            btn.textContent = '📂 変更ファイルを見る';
            if (state.vcsExpandedCommit === oid) state.vcsExpandedCommit = null;
            return;
          }

          el.vcsDockBody.querySelectorAll('.vcs-commit-card .vcs-repo-files').forEach(openEl => {
            const openCard = openEl.closest('.vcs-commit-card');
            const openBtn = openCard?.querySelector('[data-vcs-action="toggle-files"]');
            if (openBtn) openBtn.textContent = '📂 変更ファイルを見る';
            openEl.remove();
          });

          state.vcsExpandedCommit = oid;
          btn.textContent = '▲ 変更ファイルを閉じる';
          card.insertAdjacentHTML('beforeend', `<div class="vcs-repo-files" id="vcsRepoFiles_${escapeHtml(commit.shortOid)}"><div class="vcs-notice">変更ファイルを読み込み中...</div></div>`);
          await renderVcsRepoChangedFiles(commit);
        });
      });
    };
    bindToggleFilesButtons();

    if (state.vcsExpandedCommit && commitMap.has(state.vcsExpandedCommit)) {
      await renderVcsRepoChangedFiles(commitMap.get(state.vcsExpandedCommit));
    }

    const loadNextPage = async () => {
      if (session !== vcsRepoLoadSession || loading || !hasMore || !sentinel || !sentinel.isConnected) return;
      loading = true;
      updateSentinel();
      try {
        const nextPage = await state.vcs.reader.getLogPage({ limit: pageSize, maxScan: 120, cursor });
        if (session !== vcsRepoLoadSession || !sentinel.isConnected) return;
        cursor = nextPage.nextCursor;
        hasMore = nextPage.hasMore;
        if (nextPage.commits.length) {
          commits.push(...nextPage.commits);
          for (const c of nextPage.commits) commitMap.set(c.oid, c);
          sentinel.insertAdjacentHTML('beforebegin', buildCardsHtml(nextPage.commits));
          bindToggleFilesButtons();
        }
      } catch (err) {
        console.warn('VCS repo loadMore warning:', err);
        hasMore = false;
      } finally {
        if (session === vcsRepoLoadSession) {
          loading = false;
          updateSentinel();
          if (!hasMore) {
            if (vcsRepoObserver) { vcsRepoObserver.disconnect(); vcsRepoObserver = null; }
            if (vcsRepoScrollHandler && el.vcsDockBody) {
              el.vcsDockBody.removeEventListener('scroll', vcsRepoScrollHandler);
              vcsRepoScrollHandler = null;
            }
          } else {
            requestAnimationFrame(() => maybeLoadMore());
          }
        }
      }
    };

    const maybeLoadMore = () => {
      if (session !== vcsRepoLoadSession || loading || !hasMore || !el.vcsDockBody) return;
      const remain = el.vcsDockBody.scrollHeight - el.vcsDockBody.scrollTop - el.vcsDockBody.clientHeight;
      if (remain < 260) {
        loadNextPage();
      }
    };

    if (hasMore && sentinel) {
      if (typeof IntersectionObserver === 'function') {
        vcsRepoObserver = new IntersectionObserver((entries) => {
          if (entries.some(e => e.isIntersecting)) {
            loadNextPage();
          }
        }, { root: el.vcsDockBody, rootMargin: '0px 0px 260px 0px', threshold: 0 });
        vcsRepoObserver.observe(sentinel);
      }
      vcsRepoScrollHandler = () => maybeLoadMore();
      el.vcsDockBody.addEventListener('scroll', vcsRepoScrollHandler, { passive: true });
      requestAnimationFrame(() => maybeLoadMore());
    }
  }

  async function renderVcsDock() {
    if (!el.vcsDockBody || !state.vcs) return;
    cleanupVcsRepoInfiniteScroll();
    el.vcsScopeFileBtn?.classList.toggle('active', state.vcsScope === 'file');
    el.vcsScopeRepoBtn?.classList.toggle('active', state.vcsScope === 'repo');

    if (!state.vcs.hasGit && state.vcs.hasJj) {
      el.vcsDockBody.innerHTML = `
        <div class="vcs-notice">
          <strong>.jj</strong> ディレクトリを検出しましたが、<strong>.git</strong> が見つかりません（非 colocate モード）。<br>
          フェーズ1では <code>jj git init --colocate</code> されたリポジトリの履歴・差分表示に対応しています。
        </div>
      `;
      return;
    }
    if (!state.vcs.hasGit) {
      el.vcsDockBody.innerHTML = `<div class="vcs-notice">Gitリポジトリが見つかりません。</div>`;
      return;
    }

    el.vcsDockBody.innerHTML = `<div class="vcs-notice">履歴を読み込み中...</div>`;
    try {
      if (!state.vcsRefsCache) {
        state.vcsRefsCache = await state.vcs.reader.listRefs();
      }
      const refsMap = state.vcsRefsCache?.oidToRefs || null;
      const selectedRef = state.vcsSelectedRef;
      const startOid = selectedRef ? selectedRef.oid : null;
      const refBannerHtml = selectedRef
        ? `<div class="vcs-ref-banner">
            <span>${selectedRef.type === 'tag' ? '🏷️' : '🌿'} <strong>${escapeHtml(selectedRef.name)}</strong> を参照中</span>
            <button type="button" class="vcs-action-btn" id="vcsBackHeadBtn">HEADに戻る</button>
          </div>`
        : '';

      const bindBackHeadBtn = () => {
        const b = document.getElementById('vcsBackHeadBtn');
        if (b) {
          b.onclick = () => {
            state.vcsSelectedRef = null;
            state.vcsExpandedCommit = null;
            updateVcsButtons();
            renderVcsDock();
          };
        }
      };

      if (state.vcsScope === 'file') {
        await renderVcsFileScope({ refBannerHtml, bindBackHeadBtn, refsMap, selectedRef, startOid });
      } else {
        await renderVcsRepoScope({ refBannerHtml, bindBackHeadBtn, refsMap, startOid });
      }
    } catch (err) {
      console.warn('VCS dock render warning:', err);
      el.vcsDockBody.innerHTML = `<div class="vcs-notice">履歴の読み込みに失敗しました: ${escapeHtml(err.message || String(err))}</div>`;
    }
  }

  function closeRefPopover() {
    state.vcsRefPopoverOpen = false;
    if (el.vcsRefPopover) el.vcsRefPopover.classList.add('hidden');
  }

  async function renderRefPopover(filterText = '') {
    if (!el.vcsRefList || !state.vcs || !state.vcs.hasGit) return;
    if (!state.vcsRefsCache) {
      el.vcsRefList.innerHTML = `<div class="vcs-notice">ブランチ・タグを読み込み中...</div>`;
      state.vcsRefsCache = await state.vcs.reader.listRefs();
    }
    const { branches, tags } = state.vcsRefsCache;
    const total = branches.length + tags.length;
    if (el.vcsRefSearchInput) {
      el.vcsRefSearchInput.style.display = total > 8 ? 'block' : 'none';
    }
    const q = filterText.trim().toLowerCase();
    const headName = state.vcs.headInfo?.branch || 'HEAD';
    const isHeadSelected = !state.vcsSelectedRef;

    let html = `
      <button type="button" class="vcs-ref-item ${isHeadSelected ? 'active' : ''}" data-ref-type="head">
        <span>🏠 HEAD (${escapeHtml(headName)})</span>
        <span class="vcs-oid">${escapeHtml((state.vcs.headInfo?.oid || '').slice(0, 7))}</span>
      </button>
    `;

    const filteredBranches = branches.filter(b => !q || b.name.toLowerCase().includes(q));
    if (filteredBranches.length) {
      html += `<div class="vcs-ref-section">ブランチ (${filteredBranches.length})</div>`;
      html += filteredBranches.map(b => {
        const active = state.vcsSelectedRef?.type === 'branch' && state.vcsSelectedRef.name === b.name;
        return `<button type="button" class="vcs-ref-item ${active ? 'active' : ''}" data-ref-type="branch" data-ref-name="${escapeHtml(b.name)}" data-ref-oid="${escapeHtml(b.oid)}"><span>🌿 ${escapeHtml(b.name)}</span><span class="vcs-oid">${escapeHtml(b.oid.slice(0, 7))}</span></button>`;
      }).join('');
    }

    const filteredTags = tags.filter(t => !q || t.name.toLowerCase().includes(q));
    if (filteredTags.length) {
      html += `<div class="vcs-ref-section">タグ (${filteredTags.length})</div>`;
      html += filteredTags.map(t => {
        const active = state.vcsSelectedRef?.type === 'tag' && state.vcsSelectedRef.name === t.name;
        const targetOid = t.targetOid || t.oid;
        return `<button type="button" class="vcs-ref-item ${active ? 'active' : ''}" data-ref-type="tag" data-ref-name="${escapeHtml(t.name)}" data-ref-oid="${escapeHtml(targetOid)}"><span>🏷️ ${escapeHtml(t.name)}</span><span class="vcs-oid">${escapeHtml(targetOid.slice(0, 7))}</span></button>`;
      }).join('');
    }

    if (!filteredBranches.length && !filteredTags.length && q) {
      html += `<div class="vcs-notice">一致するブランチ・タグがありません。</div>`;
    }

    el.vcsRefList.innerHTML = html;
    el.vcsRefList.querySelectorAll('.vcs-ref-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const type = btn.dataset.refType;
        if (type === 'head') {
          state.vcsSelectedRef = null;
        } else {
          state.vcsSelectedRef = { type, name: btn.dataset.refName, oid: btn.dataset.refOid };
        }
        state.vcsExpandedCommit = null;
        closeRefPopover();
        updateVcsButtons();
        renderVcsDock();
      });
    });
  }

  if (el.vcsRefPickerBtn) {
    el.vcsRefPickerBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!state.vcs || !state.vcs.hasGit) return;
      state.vcsRefPopoverOpen = !state.vcsRefPopoverOpen;
      if (el.vcsRefPopover) el.vcsRefPopover.classList.toggle('hidden', !state.vcsRefPopoverOpen);
      if (state.vcsRefPopoverOpen) {
        if (el.vcsRefSearchInput) el.vcsRefSearchInput.value = '';
        await renderRefPopover('');
        if (el.vcsRefSearchInput && el.vcsRefSearchInput.style.display !== 'none') {
          el.vcsRefSearchInput.focus();
        }
      }
    });
  }
  if (el.vcsRefSearchInput) {
    el.vcsRefSearchInput.addEventListener('input', () => {
      renderRefPopover(el.vcsRefSearchInput.value);
    });
  }
  document.addEventListener('click', (e) => {
    if (!state.vcsRefPopoverOpen) return;
    if (el.vcsRefPopover && el.vcsRefPopover.contains(e.target)) return;
    if (el.vcsRefPickerBtn && el.vcsRefPickerBtn.contains(e.target)) return;
    closeRefPopover();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.vcsRefPopoverOpen) closeRefPopover();
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'p') {
      e.preventDefault();
      triggerPrint();
    }
  });

  if (el.vcsHistoryBtn) {
    el.vcsHistoryBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.vcsOpen = !state.vcsOpen;
      try { localStorage.setItem('mv_vcs_open', String(state.vcsOpen)); } catch (_) {}
      if (!state.vcsOpen) closeRefPopover();
      updateVcsButtons();
      if (state.vcsOpen) renderVcsDock();
    });
  }
  if (el.vcsDockCloseBtn) {
    el.vcsDockCloseBtn.addEventListener('click', () => {
      state.vcsOpen = false;
      try { localStorage.setItem('mv_vcs_open', 'false'); } catch (_) {}
      closeRefPopover();
      updateVcsButtons();
    });
  }
  if (el.vcsScopeFileBtn) {
    el.vcsScopeFileBtn.addEventListener('click', () => {
      state.vcsScope = 'file';
      renderVcsDock();
    });
  }
  if (el.vcsScopeRepoBtn) {
    el.vcsScopeRepoBtn.addEventListener('click', () => {
      state.vcsScope = 'repo';
      renderVcsDock();
    });
  }
  if (el.vcsBackLatestBtn) {
    el.vcsBackLatestBtn.addEventListener('click', () => {
      const target = state.vcsMode?.path || state.activePath;
      if (target && state.files.has(target)) {
        openFile(target);
      } else {
        state.vcsMode = null;
        updateVcsBanner();
      }
    });
  }

  // --- VCS Dock Width Resize & Persistence ---
  initPaneResizer({
    resizer: el.vcsResizer,
    target: el.vcsDock,
    cssVar: '--vcs-w',
    storageKey: 'mv_vcs_width',
    defaultW: 340,
    minW: 240,
    maxSavedW: 720,
    resizingClassTarget: el.vcsDock,
    computeWidth: (e, dock) => {
      const dockRight = dock.getBoundingClientRect().right;
      const maxW = Math.max(260, Math.min(720, window.innerWidth - 260));
      return Math.max(240, Math.min(maxW, dockRight - e.clientX));
    },
    onResize: () => { if (typeof applyProportionalPaneWidths === 'function') applyProportionalPaneWidths(); },
    onResizeEnd: () => { if (typeof applyProportionalPaneWidths === 'function') applyProportionalPaneWidths(); }
  });
  if (el.vcsDock && typeof ResizeObserver === 'function') {
    new ResizeObserver(() => updateVcsRightOffset()).observe(el.vcsDock);
  }
  window.addEventListener('resize', updateVcsRightOffset);

  window.addEventListener('mf:mount-dir-handle', (e) => {
    const dh = e && e.detail && e.detail.dirHandle;
    if (dh) loadFromDirHandle(dh, e.detail.preferPath || null, !!e.detail.preserveViewState);
  });

  window.addEventListener('mf:mount-files', (e) => {
    const entries = e && e.detail && e.detail.entries;
    if (entries && entries.length) {
      el.sidebar.classList.add('collapsed');
      loadFileEntries(entries, false);
    }
  });

  window.addEventListener('mf:open-virtual-file', (e) => {
    const d = e && e.detail;
    if (d && d.path && d.file) {
      openFile(d.path, { virtualFile: d.file });
    }
  });

  window.addEventListener('mf:set-base-title', (e) => {
    const baseTitle = e && e.detail && e.detail.baseTitle;
    if (baseTitle) {
      document.documentElement.dataset.mfBaseTitle = baseTitle;
      updateDocumentTitle();
    }
  });

