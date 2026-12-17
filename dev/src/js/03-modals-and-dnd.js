  /**
   * 03-modals-and-dnd.js — モーダル（About / ライセンス / 比較選択 / セル詳細 / 起点アニメーション共通ヘルパー）、自動リロード、ファイルD&D
   * 依存: 01-core-state.js / 共通関数: getLinkOriginPoint, prefersReducedMotion, animateModalOpenFromOrigin, animateModalCloseToOrigin
   */
  const THIRD_PARTY_LICENSES_MD = __THIRD_PARTY_LICENSES_JSON__;
  function openAboutModal() {
    if (el.aboutCopyBtn) el.aboutCopyBtn.textContent = '📋 コピー';
    if (el.aboutModal) el.aboutModal.classList.add('visible');
  }
  function closeAboutModal() {
    if (el.aboutModal) el.aboutModal.classList.remove('visible');
  }
  function openLicensesModal() {
    if (!el.licensesModal || !el.licensesModalBody) return;
    if (typeof marked !== 'undefined' && typeof marked.parse === 'function') {
      el.licensesModalBody.innerHTML = marked.parse(THIRD_PARTY_LICENSES_MD, { gfm: true, breaks: false });
      el.licensesModalBody.querySelectorAll('a[href]').forEach((a) => {
        const href = a.getAttribute('href') || '';
        if (/^https?:\/\//i.test(href)) {
          a.setAttribute('target', '_blank');
          a.setAttribute('rel', 'noopener noreferrer');
          a.classList.add('ext-link');
        }
      });
    } else {
      const pre = document.createElement('pre');
      pre.textContent = THIRD_PARTY_LICENSES_MD;
      el.licensesModalBody.replaceChildren(pre);
    }
    if (el.licensesCopyBtn) el.licensesCopyBtn.textContent = '📋 コピー';
    el.licensesModalBody.scrollTop = 0;
    el.licensesModal.classList.add('visible');
  }
  function closeLicensesModal() {
    if (el.licensesModal) el.licensesModal.classList.remove('visible');
  }
  function openShortcutsModal() {
    if (el.shortcutsModal) el.shortcutsModal.classList.add('visible');
  }
  function closeShortcutsModal() {
    if (el.shortcutsModal) el.shortcutsModal.classList.remove('visible');
  }
  function renderComparePickList() {
    if (!el.comparePickList) return;
    const q = (el.comparePickFilter ? el.comparePickFilter.value : '').trim().toLowerCase();
    const items = [];
    for (const [path, info] of state.files.entries()) {
      if (!info.supported) continue;
      if (q && !path.toLowerCase().includes(q)) continue;
      items.push({ path, info });
    }
    items.sort((a, b) => a.path.localeCompare(b.path, 'ja'));
    el.comparePickList.innerHTML = '';
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'dropdown-empty';
      empty.textContent = '一致するファイルがありません';
      el.comparePickList.appendChild(empty);
      return;
    }
    for (const { path, info } of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'compare-pick-item' + (path === state.compareRightPath ? ' active' : '');
      const fname = path.split('/').pop() || path;
      const icon = getFileIcon(info.ext, info.isMarp, fname.toLowerCase() === 'datapackage.json');
      const extLabel = info.isMarp ? 'MARP' : info.ext.toUpperCase();
      const leftTag = path === state.activePath ? '<span class="file-ext" style="opacity:0.7;">左で表示中</span>' : '';
      btn.innerHTML = `<span style="flex-shrink:0;">${icon}</span><span class="compare-pick-path" title="${escapeHtml(path)}">${escapeHtml(path)}</span>${leftTag}<span class="file-ext">${escapeHtml(extLabel)}</span>`;
      btn.onclick = () => {
        closeComparePickModal();
        openCompareRightFile(path, { forceOpen: true });
      };
      el.comparePickList.appendChild(btn);
    }
  }
  function openComparePickModal() {
    if (!el.comparePickModal) return;
    if (el.comparePickFilter) el.comparePickFilter.value = '';
    renderComparePickList();
    el.comparePickModal.classList.add('visible');
    if (el.comparePickFilter) setTimeout(() => el.comparePickFilter.focus(), 20);
  }
  function closeComparePickModal() {
    if (el.comparePickModal) el.comparePickModal.classList.remove('visible');
  }
  if (el.comparePickFilter) el.comparePickFilter.addEventListener('input', renderComparePickList);
  if (el.comparePickCloseBtn) el.comparePickCloseBtn.addEventListener('click', closeComparePickModal);
  if (el.comparePickModal) {
    el.comparePickModal.addEventListener('click', (e) => {
      if (e.target === el.comparePickModal) closeComparePickModal();
    });
  }
  if (el.pinFileBtn) {
    el.pinFileBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleCurrentFilePin();
    });
  }
  if (el.pinMissingCloseBtn) el.pinMissingCloseBtn.addEventListener('click', closePinMissingModal);
  if (el.pinMissingModal) {
    el.pinMissingModal.addEventListener('click', (e) => {
      if (e.target === el.pinMissingModal) closePinMissingModal();
    });
  }
  if (el.dupFolderWarnCancelBtn) el.dupFolderWarnCancelBtn.addEventListener('click', () => resolveDupFolderWarn(false));
  if (el.dupFolderWarnOkBtn) el.dupFolderWarnOkBtn.addEventListener('click', () => resolveDupFolderWarn(true));
  if (el.dupFolderWarnModal) {
    el.dupFolderWarnModal.addEventListener('click', (e) => {
      if (e.target === el.dupFolderWarnModal) resolveDupFolderWarn(false);
    });
  }
  if (el.restorePickCloseBtn) {
    el.restorePickCloseBtn.addEventListener('click', () => {
      if (el.restorePickModal) el.restorePickModal.classList.remove('visible');
    });
  }
  if (el.restorePickOtherBtn) {
    el.restorePickOtherBtn.addEventListener('click', () => {
      if (el.restorePickModal) el.restorePickModal.classList.remove('visible');
      if (el.openFolderBtn) el.openFolderBtn.click();
    });
  }
  if (el.restorePickModal) {
    el.restorePickModal.addEventListener('click', (e) => {
      if (e.target === el.restorePickModal) el.restorePickModal.classList.remove('visible');
    });
  }

  function getLinkOriginPoint(targetEl, event) {
    if (event && typeof event.clientX === 'number' && typeof event.clientY === 'number' && (event.clientX !== 0 || event.clientY !== 0)) {
      return { x: event.clientX, y: event.clientY };
    }
    if (targetEl && typeof targetEl.getBoundingClientRect === 'function') {
      const rect = targetEl.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) {
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      }
    }
    return null;
  }

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function animateModalOpenFromOrigin({ modal, cardSelector, origin, bumpSeq, getSeq }) {
    const card = modal && modal.querySelector(cardSelector);
    if (!modal || !card) return;
    if (prefersReducedMotion()) {
      modal.classList.remove('is-closing');
      modal.classList.add('visible', 'is-open');
      card.style.transform = '';
      card.style.opacity = '';
      card.style.transition = '';
      return;
    }
    const animId = bumpSeq();
    modal.classList.remove('is-closing', 'is-open');
    modal.classList.add('visible');
    card.style.transition = 'none';
    card.style.transform = 'none';
    card.style.opacity = '0';
    const rect = card.getBoundingClientRect();
    let dx = 0;
    let dy = 16;
    let startScale = 0.92;
    if (origin && rect.width > 0 && rect.height > 0) {
      dx = origin.x - (rect.left + rect.width / 2);
      dy = origin.y - (rect.top + rect.height / 2);
      startScale = 0.16;
    }
    card.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${startScale})`;
    card.style.opacity = '0';
    void card.offsetWidth;
    card.style.transition = '';
    requestAnimationFrame(() => {
      if (animId !== getSeq()) return;
      modal.classList.add('is-open');
      card.style.transform = 'translate3d(0, 0, 0) scale(1)';
      card.style.opacity = '1';
    });
    const cleanup = () => {
      if (animId !== getSeq()) return;
      card.style.transform = '';
      card.style.opacity = '';
    };
    card.addEventListener('transitionend', cleanup, { once: true });
    setTimeout(cleanup, 340);
  }

  function animateModalCloseToOrigin({ modal, cardSelector, lastOrigin, immediate, getSeq, setCloseTimer, onFinish }) {
    const card = modal && modal.querySelector(cardSelector);
    if (!modal || !modal.classList.contains('visible') || immediate === true || prefersReducedMotion() || !card) {
      if (onFinish) onFinish();
      if (modal) modal.classList.remove('visible', 'is-open', 'is-closing');
      if (card) {
        card.style.transform = '';
        card.style.opacity = '';
        card.style.transition = '';
      }
      return;
    }
    const closeSeq = getSeq();
    const rect = card.getBoundingClientRect();
    let dx = 0;
    let dy = 12;
    let endScale = 0.92;
    if (lastOrigin && rect.width > 0 && rect.height > 0) {
      dx = lastOrigin.x - (rect.left + rect.width / 2);
      dy = lastOrigin.y - (rect.top + rect.height / 2);
      endScale = 0.16;
    }
    modal.classList.remove('is-open');
    modal.classList.add('is-closing');
    card.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${endScale})`;
    card.style.opacity = '0';
    const finishClose = () => {
      if (closeSeq !== getSeq()) return;
      setCloseTimer(null);
      if (onFinish) onFinish();
      modal.classList.remove('visible', 'is-open', 'is-closing');
      card.style.transform = '';
      card.style.opacity = '';
      card.style.transition = '';
    };
    card.addEventListener('transitionend', finishClose, { once: true });
    setCloseTimer(setTimeout(finishClose, 220));
  }

  let mediaLightboxSeq = 0;
  let mediaLightboxAnimSeq = 0;
  let mediaLightboxCloseTimer = null;
  let lastMediaLightboxOrigin = null;

  function animateMediaLightboxOpen(origin) {
    animateModalOpenFromOrigin({
      modal: el.mediaLightboxModal,
      cardSelector: '.lightbox-modal-card',
      origin,
      bumpSeq: () => ++mediaLightboxAnimSeq,
      getSeq: () => mediaLightboxAnimSeq
    });
  }

  function closeMediaLightbox(immediate = false) {
    const modal = el.mediaLightboxModal;
    if (!modal) return;
    mediaLightboxSeq++;
    mediaLightboxAnimSeq++;
    if (mediaLightboxCloseTimer) {
      clearTimeout(mediaLightboxCloseTimer);
      mediaLightboxCloseTimer = null;
    }
    animateModalCloseToOrigin({
      modal,
      cardSelector: '.lightbox-modal-card',
      lastOrigin: lastMediaLightboxOrigin,
      immediate,
      getSeq: () => mediaLightboxSeq,
      setCloseTimer: (t) => { mediaLightboxCloseTimer = t; },
      onFinish: () => {
        if (el.mediaLightboxStage) el.mediaLightboxStage.innerHTML = '';
        if (el.mediaLightboxControls) el.mediaLightboxControls.innerHTML = '';
        lastMediaLightboxOrigin = null;
      }
    });
  }

  function openMediaLightboxForMermaid(mmdWrap, originEvent = null) {
    if (!el.mediaLightboxModal || !el.mediaLightboxStage || !mmdWrap) return;
    const svgEl = mmdWrap.querySelector('svg');
    if (!svgEl) return;
    if (mediaLightboxCloseTimer) {
      clearTimeout(mediaLightboxCloseTimer);
      mediaLightboxCloseTimer = null;
    }
    mediaLightboxSeq++;
    const origin = getLinkOriginPoint(mmdWrap, originEvent);
    lastMediaLightboxOrigin = origin;
    const svgClone = svgEl.cloneNode(true);
    let w = 0;
    let h = 0;
    if (svgEl.viewBox && svgEl.viewBox.baseVal && svgEl.viewBox.baseVal.width > 0 && svgEl.viewBox.baseVal.height > 0) {
      w = svgEl.viewBox.baseVal.width;
      h = svgEl.viewBox.baseVal.height;
    } else {
      const rect = svgEl.getBoundingClientRect();
      w = rect.width || 800;
      h = rect.height || 600;
    }
    svgClone.style.maxWidth = 'none';
    svgClone.setAttribute('width', String(w));
    svgClone.setAttribute('height', String(h));

    const targetEl = document.createElement('div');
    targetEl.className = 'panzoom-target mermaid-panzoom';
    targetEl.appendChild(svgClone);

    el.mediaLightboxStage.innerHTML = '';
    el.mediaLightboxStage.appendChild(targetEl);
    if (el.mediaLightboxTitle) el.mediaLightboxTitle.textContent = '🔀 Mermaid図の拡大表示';
    animateMediaLightboxOpen(origin);
    initPanZoomStage(el.mediaLightboxStage, targetEl, w + 32, h + 32, { controlsContainer: el.mediaLightboxControls, allowUpscaleFit: true });
  }

  function openMediaLightboxForImg(imgEl, originEvent = null) {
    if (!el.mediaLightboxModal || !el.mediaLightboxStage || !imgEl) return;
    const src = imgEl.currentSrc || imgEl.src;
    if (!src) return;
    if (mediaLightboxCloseTimer) {
      clearTimeout(mediaLightboxCloseTimer);
      mediaLightboxCloseTimer = null;
    }
    const seq = ++mediaLightboxSeq;
    const origin = getLinkOriginPoint(imgEl, originEvent);
    lastMediaLightboxOrigin = origin;
    const cloneImg = document.createElement('img');
    cloneImg.src = src;
    cloneImg.alt = imgEl.alt || '';
    cloneImg.draggable = false;

    const targetEl = document.createElement('div');
    targetEl.className = 'panzoom-target';
    targetEl.appendChild(cloneImg);

    el.mediaLightboxStage.innerHTML = '';
    el.mediaLightboxStage.appendChild(targetEl);
    const cleanAlt = (imgEl.alt || '').trim();
    if (el.mediaLightboxTitle) el.mediaLightboxTitle.textContent = `🖼️ ${cleanAlt || '画像の拡大表示'}`;
    animateMediaLightboxOpen(origin);

    const startPanZoom = () => {
      if (seq !== mediaLightboxSeq) return;
      if (!el.mediaLightboxModal.classList.contains('visible') || el.mediaLightboxModal.classList.contains('is-closing')) return;
      const rect = imgEl.getBoundingClientRect();
      const w = cloneImg.naturalWidth || imgEl.naturalWidth || rect.width || 800;
      const h = cloneImg.naturalHeight || imgEl.naturalHeight || rect.height || 600;
      initPanZoomStage(el.mediaLightboxStage, targetEl, w, h, { controlsContainer: el.mediaLightboxControls, allowUpscaleFit: true });
    };
    if (cloneImg.complete && cloneImg.naturalWidth > 0) {
      startPanZoom();
    } else {
      cloneImg.addEventListener('load', startPanZoom, { once: true });
      cloneImg.addEventListener('error', startPanZoom, { once: true });
    }
  }

  if (el.mediaLightboxCloseBtn) el.mediaLightboxCloseBtn.addEventListener('click', closeMediaLightbox);
  if (el.mediaLightboxModal) {
    el.mediaLightboxModal.addEventListener('click', (e) => {
      if (e.target === el.mediaLightboxModal) closeMediaLightbox();
    });
  }
  if (el.openAboutBtn) {
    el.openAboutBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeTopbarMoreMenu();
      openAboutModal();
    });
  }
  if (el.aboutLicensesBtn) {
    el.aboutLicensesBtn.addEventListener('click', () => {
      closeAboutModal();
      openLicensesModal();
    });
  }
  if (el.aboutOkBtn) el.aboutOkBtn.addEventListener('click', closeAboutModal);
  if (el.aboutModal) {
    el.aboutModal.addEventListener('click', (e) => {
      if (e.target === el.aboutModal) closeAboutModal();
    });
  }
  if (el.aboutCopyBtn) {
    el.aboutCopyBtn.addEventListener('click', async () => {
      const aboutText = `MF Viewer\nVersion __APP_VERSION__\nCopyright © hinastory`;
      try {
        await navigator.clipboard.writeText(aboutText);
        el.aboutCopyBtn.textContent = '✅ コピー済み';
        setTimeout(() => { el.aboutCopyBtn.textContent = '📋 コピー'; }, 1500);
      } catch (_) {}
    });
  }
  if (el.licensesCloseBtn) el.licensesCloseBtn.addEventListener('click', closeLicensesModal);
  if (el.licensesModal) {
    el.licensesModal.addEventListener('click', (e) => {
      if (e.target === el.licensesModal) closeLicensesModal();
    });
  }
  if (el.licensesCopyBtn) {
    el.licensesCopyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(THIRD_PARTY_LICENSES_MD);
        el.licensesCopyBtn.textContent = '✅ コピー済み';
        setTimeout(() => {
          if (el.licensesCopyBtn) el.licensesCopyBtn.textContent = '📋 コピー';
        }, 1500);
      } catch (_) {}
    });
  }
  if (el.openShortcutsBtn) {
    el.openShortcutsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeTopbarMoreMenu();
      openShortcutsModal();
    });
  }
  if (el.shortcutsCloseBtn) el.shortcutsCloseBtn.addEventListener('click', closeShortcutsModal);
  if (el.shortcutsModal) {
    el.shortcutsModal.addEventListener('click', (e) => {
      if (e.target === el.shortcutsModal) closeShortcutsModal();
    });
  }
  if (el.emptyOpenFolderBtn && el.openFolderBtn) {
    el.emptyOpenFolderBtn.addEventListener('click', () => el.openFolderBtn.click());
  }
  if (el.emptyOpenFilesBtn && el.openFilesBtn) {
    el.emptyOpenFilesBtn.addEventListener('click', () => el.openFilesBtn.click());
  }
  if (el.emptyOpenGuideBtn && el.openGuideBtn) {
    el.emptyOpenGuideBtn.addEventListener('click', () => el.openGuideBtn.click());
  }
  if (!window.showDirectoryPicker && el.emptyBrowserNote) {
    el.emptyBrowserNote.style.display = '';
  }

  function openResetSettingsModal() {
    if (el.resetSettingsOkBtn) el.resetSettingsOkBtn.disabled = false;
    if (el.resetSettingsModal) el.resetSettingsModal.classList.add('visible');
  }
  function closeResetSettingsModal() {
    if (el.resetSettingsModal) el.resetSettingsModal.classList.remove('visible');
  }
  async function resetAllViewerSettings() {
    if (el.resetSettingsOkBtn) el.resetSettingsOkBtn.disabled = true;
    try {
      Object.keys(localStorage)
        .filter(k => k.startsWith('mv_'))
        .forEach(k => localStorage.removeItem(k));
      sessionStorage.removeItem('mv_tab_id');
    } catch (_) {}
    if (window.indexedDB && typeof indexedDB.deleteDatabase === 'function') {
      await new Promise((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          resolve();
        };
        const timer = setTimeout(finish, 500);
        try {
          const req = indexedDB.deleteDatabase('multi_viewer_db');
          req.onsuccess = () => { clearTimeout(timer); finish(); };
          req.onerror = () => { clearTimeout(timer); finish(); };
          req.onblocked = () => { clearTimeout(timer); finish(); };
        } catch (_) {
          clearTimeout(timer);
          finish();
        }
      });
    }
    const cleanUrl = window.location.href.split('#')[0];
    try {
      if (window.location.hash) {
        history.replaceState(null, '', cleanUrl);
      }
    } catch (_) {}
    window.location.reload();
  }
  if (el.resetSettingsBtn) {
    el.resetSettingsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeTopbarMoreMenu();
      openResetSettingsModal();
    });
  }
  if (el.resetSettingsCancelBtn) el.resetSettingsCancelBtn.addEventListener('click', closeResetSettingsModal);
  if (el.resetSettingsOkBtn) el.resetSettingsOkBtn.addEventListener('click', resetAllViewerSettings);
  if (el.resetSettingsModal) {
    el.resetSettingsModal.addEventListener('click', (e) => {
      if (e.target === el.resetSettingsModal) closeResetSettingsModal();
    });
  }

  if (el.subbarMoreBtn) {
    el.subbarMoreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeFileDropdown();
      closeTopbarMoreMenu();
      const isOpen = el.subbarMoreMenu.classList.toggle('visible');
      el.subbarMoreBtn.classList.toggle('open', isOpen);
      el.subbarMoreBtn.setAttribute('aria-expanded', String(isOpen));
    });
  }

  el.fileMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeSubbarMoreMenu();
    closeTopbarMoreMenu();
    renderRecentMenu();
    const isOpen = el.fileDropdownMenu.classList.toggle('visible');
    el.fileMenuBtn.classList.toggle('open', isOpen);
    el.fileMenuBtn.setAttribute('aria-expanded', String(isOpen));
  });

  bindDropdownHoverAutoClose({
    containers: [el.fileMenuBtn, el.fileDropdownMenu],
    menuEl: el.fileDropdownMenu,
    isOpen: () => !!(el.fileDropdownMenu && el.fileDropdownMenu.classList.contains('visible')),
    close: closeFileDropdown
  });

  bindDropdownHoverAutoClose({
    containers: [el.subbarMoreBtn, el.subbarMoreMenu],
    menuEl: el.subbarMoreMenu,
    isOpen: () => !!(el.subbarMoreMenu && el.subbarMoreMenu.classList.contains('visible')),
    close: closeSubbarMoreMenu
  });

  window.addEventListener('click', (e) => {
    if (!el.fileMenuDropdown.contains(e.target)) {
      closeFileDropdown();
    }
    if (el.topbarMoreDropdown && !el.topbarMoreDropdown.contains(e.target)) {
      closeTopbarMoreMenu();
    }
    if (el.subbarMoreDropdown && !el.subbarMoreDropdown.contains(e.target)) {
      closeSubbarMoreMenu();
    }
    const csvColDd = document.getElementById('csvColDropdown');
    const csvColMenuEl = document.getElementById('csvColMenu');
    if (csvColMenuEl && csvColDd && !csvColDd.contains(e.target)) {
      csvColMenuEl.classList.remove('visible');
    }
  });

  // File loading
  el.openFolderBtn.addEventListener('click', async () => {
    closeFileDropdown();
    if (window.showDirectoryPicker) {
      try {
        const dirHandle = await window.showDirectoryPicker({ mode: 'read' });
        if (!(await confirmOpenFolderIfDuplicate(dirHandle, dirHandle.name))) return;
        await saveDirHandle(dirHandle);
        await recordRecentItem({ key: `dir:${dirHandle.name}`, type: 'folder', name: dirHandle.name, path: dirHandle.name }, dirHandle);
        await loadFromDirHandle(dirHandle);
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }
    el.folderInput.click();
  });

  function applyAutoReloadBtn() {
    if (!el.autoReloadBtn) return;
    el.autoReloadBtn.setAttribute('aria-checked', String(state.autoReload));
    const chk = el.autoReloadBtn.querySelector('.auto-reload-check');
    if (chk) chk.textContent = state.autoReload ? '✓' : '';
  }
  try {
    const savedAuto = localStorage.getItem('mv_auto_reload');
    if (savedAuto === 'false') state.autoReload = false;
  } catch (_) {}
  applyAutoReloadBtn();

  el.autoReloadBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    state.autoReload = !state.autoReload;
    applyAutoReloadBtn();
    try { localStorage.setItem('mv_auto_reload', String(state.autoReload)); } catch (_) {}
    if (!state.autoReload) setPermRegrantVisible(false);
    else checkAutoReload({ forceFullScan: true });
  });

  function applyShowAllFilesBtn() {
    if (!el.showAllFilesBtn) return;
    el.showAllFilesBtn.setAttribute('aria-checked', String(state.showAllFiles));
    const chk = el.showAllFilesBtn.querySelector('.show-all-files-check');
    if (chk) chk.textContent = state.showAllFiles ? '✓' : '';
  }
  applyShowAllFilesBtn();

  if (el.showAllFilesBtn) {
    el.showAllFilesBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      state.showAllFiles = !state.showAllFiles;
      applyShowAllFilesBtn();
      try { localStorage.setItem('mv_show_all_files', String(state.showAllFiles)); } catch (_) {}
      const flScroll = el.fileList ? el.fileList.scrollTop : 0;
      renderFileList();
      if (el.fileList) el.fileList.scrollTop = flScroll;
      if (state.showAllFiles && state.dirHandle) {
        await checkAutoReload({ forceFullScan: true });
      }
    });
  }

  function setPermRegrantVisible(show) {
    if (el.permRegrantBtn) el.permRegrantBtn.style.display = show ? 'inline-flex' : 'none';
  }

  if (el.permRegrantBtn) {
    el.permRegrantBtn.addEventListener('click', async () => {
      try {
        if (state.dirHandle) {
          const res = await state.dirHandle.requestPermission({ mode: 'read' });
          if (res === 'granted') {
            setPermRegrantVisible(false);
            await checkAutoReload({ forceFullScan: true });
          }
        } else if (state.fileHandles.size > 0) {
          let allGranted = true;
          for (const handle of state.fileHandles.values()) {
            let p = await handle.queryPermission({ mode: 'read' });
            if (p !== 'granted') p = await handle.requestPermission({ mode: 'read' });
            if (p !== 'granted') allGranted = false;
          }
          if (allGranted) {
            setPermRegrantVisible(false);
            await checkAutoReload({ forceFullScan: true });
          }
        }
      } catch (err) {
        console.warn('Permission re-grant failed:', err);
      }
    });
  }

  function getAutoReloadFullScanIntervalMs() {
    const count = state.files ? state.files.size : 0;
    if (count >= 2000) return 15000;
    if (count >= 500) return 10000;
    return 0;
  }

  async function checkAutoReload(options = {}) {
    if (!state.autoReload) { setPermRegrantVisible(false); return; }
    if (state.autoReloadRunning || document.hidden) return;
    if (!state.dirHandle && state.fileHandles.size === 0) { setPermRegrantVisible(false); return; }
    state.autoReloadRunning = true;
    try {
      if (state.dirHandle) {
        const perm = await state.dirHandle.queryPermission({ mode: 'read' });
        if (perm !== 'granted') { setPermRegrantVisible(true); return; }
        setPermRegrantVisible(false);

        const now = Date.now();
        const fullInterval = getAutoReloadFullScanIntervalMs();
        let needFullScan = !!options.forceFullScan || (now - (state.lastFullAutoReloadAt || 0) >= fullInterval);

        if (!needFullScan) {
          let activeUpdated = false;
          let rightUpdated = false;
          const fastTargets = [];
          if (state.activePath && state.files.has(state.activePath)) fastTargets.push(state.activePath);
          if (state.compareRightPath && state.compareRightPath !== state.activePath && state.files.has(state.compareRightPath)) {
            fastTargets.push(state.compareRightPath);
          }
          for (const targetPath of fastTargets) {
            try {
              const file = await getFileByRelPathFromDirHandle(state.dirHandle, targetPath);
              const prev = state.files.get(targetPath);
              if (file && prev && (prev.file.lastModified !== file.lastModified || prev.file.size !== file.size)) {
                const info = await classifyFileEntry(targetPath, file);
                state.files.set(targetPath, info);
                if (info.supported && IMG_EXTS.has(info.ext)) {
                  const oldUrl = state.blobUrls.get(targetPath);
                  if (oldUrl) {
                    URL.revokeObjectURL(oldUrl);
                    state.blobUrls.delete(targetPath);
                  }
                }
                if (targetPath === state.activePath) activeUpdated = true;
                if (targetPath === state.compareRightPath) rightUpdated = true;
              }
            } catch (err) {
              if (err && (err.name === 'NotFoundError' || err.name === 'TypeMismatchError')) {
                needFullScan = true;
                break;
              }
            }
          }
          if (!needFullScan) {
            if (activeUpdated && state.activePath && !state.vcsMode) {
              await openFile(state.activePath, { preserveViewState: true });
            }
            if (rightUpdated && state.compareRightPath && !state.vcsMode && !state.presentationMode) {
              refreshCompareRightPane();
            }
            await checkVcsAutoReload(activeUpdated);
            return;
          }
        }

        const collected = await collectDirHandleFiles(state.dirHandle, { includeIgnored: state.showAllFiles });
        state.lastFullAutoReloadAt = Date.now();
        const nextMap = new Map();
        const gitignoreRaw = [];
        for (const { rel, file } of collected) {
          const norm = rel.replace(/\\/g, '/').replace(/^\.\//, '').normalize('NFC');
          if (norm === '.gitignore' || norm.endsWith('/.gitignore')) {
            gitignoreRaw.push({ norm, file });
          }
          nextMap.set(norm, { file });
        }
        state.gitignoreMap = await buildGitignoreMap(gitignoreRaw);
        let treeChanged = nextMap.size !== state.files.size;
        const updatedPaths = [];
        let imgUpdated = false;
        let cssUpdated = false;
        for (const [norm, nextInfo] of nextMap.entries()) {
          const prev = state.files.get(norm);
          if (!prev) {
            treeChanged = true;
            updatedPaths.push(norm);
            if (getExt(norm) === 'css') cssUpdated = true;
          } else if (prev.file.lastModified !== nextInfo.file.lastModified || prev.file.size !== nextInfo.file.size) {
            updatedPaths.push(norm);
            if (IMG_EXTS.has(prev.ext)) imgUpdated = true;
            if (prev.ext === 'css') cssUpdated = true;
          }
        }
        if (!treeChanged && updatedPaths.length === 0) return;

        const rebuilt = new Map();
        const sortedKeys = Array.from(nextMap.keys()).sort((a, b) => a.localeCompare(b, 'ja'));
        const classifiedList = await mapWithConcurrency(sortedKeys, 12, async (norm) => {
          const { file } = nextMap.get(norm);
          const prev = state.files.get(norm);
          const unchanged = prev && prev.file.lastModified === file.lastModified && prev.file.size === file.size;
          const info = unchanged ? prev : await classifyFileEntry(norm, file);
          return { norm, file, prev, unchanged, info };
        });
        for (const { norm, file, prev, unchanged, info } of classifiedList) {
          if (prev && (prev.isMarp !== info.isMarp || prev.ext !== info.ext || prev.supported !== info.supported)) treeChanged = true;
          rebuilt.set(norm, info);
          if (info.supported && IMG_EXTS.has(info.ext) && !unchanged) {
            const oldUrl = state.blobUrls.get(norm);
            if (oldUrl) {
              URL.revokeObjectURL(oldUrl);
              state.blobUrls.delete(norm);
            }
          }
        }
        for (const [oldPath, oldUrl] of Array.from(state.blobUrls.entries())) {
          if (!rebuilt.has(oldPath)) {
            URL.revokeObjectURL(oldUrl);
            state.blobUrls.delete(oldPath);
          }
        }
        state.files = rebuilt;

        if (treeChanged) {
          const flScroll = el.fileList.scrollTop;
          renderFileList();
          el.fileList.scrollTop = flScroll;
        }
        if (state.activePath) {
          if (!state.files.has(state.activePath)) {
            if (el.currentFileMeta) el.currentFileMeta.textContent = '（ファイルが削除されました）';
          } else {
            const activeInfo = state.files.get(state.activePath);
            const activeIsMd = activeInfo && (activeInfo.ext === 'md' || activeInfo.ext === 'markdown');
            if (updatedPaths.includes(state.activePath) || (activeIsMd && (imgUpdated || cssUpdated))) {
              if (!state.vcsMode) {
                await openFile(state.activePath, { preserveViewState: true });
              }
            }
          }
        }
        if (state.compareRightPath) {
          if (!state.files.has(state.compareRightPath)) {
            closeCompareRightPane();
          } else if (!state.vcsMode && !state.presentationMode && updatedPaths.includes(state.compareRightPath)) {
            refreshCompareRightPane();
          }
        }
        await checkVcsAutoReload(updatedPaths.includes(state.activePath));
      } else if (state.fileHandles.size > 0) {
        let activeUpdated = false;
        let rightUpdated = false;
        let needsPerm = false;
        for (const [norm, handle] of state.fileHandles.entries()) {
          const perm = await handle.queryPermission({ mode: 'read' });
          if (perm !== 'granted') { needsPerm = true; continue; }
          const file = await handle.getFile();
          const prev = state.files.get(norm);
          if (!prev || prev.file.lastModified !== file.lastModified || prev.file.size !== file.size) {
            const info = await classifyFileEntry(norm, file);
            state.files.set(norm, info);
            if (info.supported && IMG_EXTS.has(info.ext)) {
              const oldUrl = state.blobUrls.get(norm);
              if (oldUrl) {
                URL.revokeObjectURL(oldUrl);
                state.blobUrls.delete(norm);
              }
            }
            if (norm === state.activePath) activeUpdated = true;
            if (norm === state.compareRightPath) rightUpdated = true;
          }
        }
        setPermRegrantVisible(needsPerm);
        if (activeUpdated && state.activePath) {
          await openFile(state.activePath, { preserveViewState: true });
        } else if (rightUpdated && state.compareRightPath && !state.vcsMode && !state.presentationMode) {
          refreshCompareRightPane();
        }
      }
    } catch (err) {
      console.warn('Auto reload warning:', err);
    } finally {
      state.autoReloadRunning = false;
    }
  }

  setInterval(() => checkAutoReload(), 2500);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && state.autoReload) checkAutoReload({ forceFullScan: true });
  });


  let currentCellText = '';
  function closeCellModal() {
    el.cellDetailModal.classList.remove('visible');
  }
  function openCellModal(title, text) {
    currentCellText = text;
    el.cellModalTitle.textContent = title;
    el.cellModalBody.innerHTML = `<pre class="cell-modal-pre">${highlightMatchHtml(text, state.csvSearch)}</pre>`;
    el.cellModalCopyBtn.textContent = '📋 コピー';
    el.cellDetailModal.classList.add('visible');
  }
  function openRowModal(title, headers, rowArr) {
    currentCellText = state.csvHasHeader ? Papa.unparse([headers, rowArr]) : Papa.unparse([rowArr]);
    el.cellModalTitle.textContent = title;
    const rowsHtml = headers.map((h, i) => {
      const colLabel = state.csvHasHeader
        ? `<span style="color:var(--text-muted);font-weight:500;margin-right:6px;">${i + 1}.</span>${escapeHtml(h)}`
        : escapeHtml(h);
      return `
      <tr>
        <th>${colLabel}</th>
        <td>${highlightMatchHtml(rowArr[i] ?? '', state.csvSearch)}</td>
      </tr>
    `;
    }).join('');
    el.cellModalBody.innerHTML = `<table class="row-detail-table"><tbody>${rowsHtml}</tbody></table>`;
    el.cellModalCopyBtn.textContent = '📋 コピー';
    el.cellDetailModal.classList.add('visible');
  }
  el.cellModalCancelBtn.addEventListener('click', closeCellModal);
  el.cellDetailModal.addEventListener('click', (e) => {
    if (e.target === el.cellDetailModal) closeCellModal();
  });
  el.cellModalCopyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(currentCellText);
      el.cellModalCopyBtn.textContent = '✅ コピー済み';
      setTimeout(() => { el.cellModalCopyBtn.textContent = '📋 コピー'; }, 1500);
    } catch (_) {}
  });

  function buildUnsupportedFileErrorHtml(rejectedNames) {
    const names = Array.isArray(rejectedNames) ? rejectedNames.filter(Boolean) : [String(rejectedNames || '')];
    return `
      <div class="modal-file-error-title">⚠️ 非対応のファイル形式のため開けませんでした</div>
      <div class="modal-file-error-names">${escapeHtml(names.join(', '))}</div>
      <div class="modal-file-error-formats">
        <div><strong>対応している主なファイル形式:</strong></div>
        <ul>
          <li><strong>ドキュメント・図:</strong> Markdown (.md), Marpスライド, Mermaid (.mmd), PDF</li>
          <li><strong>データ・設定:</strong> CSV / TSV, JSON / JSONL, YAML, TOML, INI, XML, .env, LOG</li>
          <li><strong>画像:</strong> PNG, JPG, GIF, WebP, SVG, AVIF, BMP, ICO</li>
          <li><strong>コード・テキスト:</strong> HTML, CSS, JS / TS, Python, Go, Rust, SQL, diff 等の各種テキスト</li>
        </ul>
      </div>
    `;
  }

  function clearModalFileError() {
    if (!el.modalFileError) return;
    el.modalFileError.style.display = 'none';
    el.modalFileError.innerHTML = '';
  }

  function showModalFileError(rejectedNames) {
    if (!el.modalFileError) return;
    el.modalFileError.innerHTML = buildUnsupportedFileErrorHtml(rejectedNames);
    el.modalFileError.style.display = '';
  }

  function clearWelcomeFileError() {
    if (!el.welcomeFileError) return;
    el.welcomeFileError.style.display = 'none';
    el.welcomeFileError.innerHTML = '';
  }

  function showWelcomeFileError(rejectedNames) {
    if (!el.welcomeFileError) return;
    el.welcomeFileError.innerHTML = buildUnsupportedFileErrorHtml(rejectedNames);
    el.welcomeFileError.style.display = '';
  }

  function isWelcomeScreenVisible() {
    return !state.activePath && !!(el.contentArea && el.contentArea.querySelector('.empty-state'));
  }

  async function handleModalChosenEntries(entries) {
    if (!entries || !entries.length) return false;
    const checked = await Promise.all(entries.map(async (ent) => {
      const info = await classifyFileEntry(ent.rel, ent.file);
      return { ent, info };
    }));
    const supported = checked.filter(x => x.info.supported);
    if (!supported.length) {
      showModalFileError(entries.map(ent => ent.file.name));
      return false;
    }
    clearModalFileError();
    closeFileModal();
    state.rootFolderName = '';
    collapseSidebarImmediate();
    for (const { ent } of supported) {
      recordRecentItem({ key: `file:${ent.file.name}`, type: 'file', name: ent.file.name, path: ent.file.name, ext: getExt(ent.file.name) }, ent.handle || ent.file);
    }
    loadFileEntries(entries, false, null, { allowUnsupportedFallback: true });
    return true;
  }

  function closeFileModal() {
    el.openFileModal.classList.remove('visible');
    el.modalDropzone.classList.remove('dragover');
    clearModalFileError();
  }

  el.openFilesBtn.addEventListener('click', () => {
    closeFileDropdown();
    clearModalFileError();
    el.openFileModal.classList.add('visible');
  });

  el.modalCancelBtn.addEventListener('click', closeFileModal);

  el.modalSelectBtn.addEventListener('click', async () => {
    if (window.showOpenFilePicker) {
      try {
        const handles = await window.showOpenFilePicker({ multiple: true });
        if (handles && handles.length) {
          const entries = [];
          for (const h of handles) {
            const f = await h.getFile();
            entries.push({ rel: f.name, file: f, handle: h });
          }
          await handleModalChosenEntries(entries);
          return;
        }
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }
    el.filesInput.click();
  });

  el.openFileModal.addEventListener('click', (e) => {
    if (e.target === el.openFileModal) closeFileModal();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const active = document.activeElement;
      if (active && (['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName) || active.isContentEditable)) return;
      if (el.shortcutsModal && el.shortcutsModal.classList.contains('visible')) {
        e.preventDefault();
        closeShortcutsModal();
        return;
      }
      const anyModalOpen =
        el.openFileModal.classList.contains('visible') ||
        el.cellDetailModal.classList.contains('visible') ||
        (el.guidePromptModal && el.guidePromptModal.classList.contains('visible')) ||
        (el.guideErrorModal && el.guideErrorModal.classList.contains('visible')) ||
        (el.aboutModal && el.aboutModal.classList.contains('visible')) ||
        (el.licensesModal && el.licensesModal.classList.contains('visible')) ||
        (el.resetSettingsModal && el.resetSettingsModal.classList.contains('visible')) ||
        (el.comparePickModal && el.comparePickModal.classList.contains('visible')) ||
        (el.pinMissingModal && el.pinMissingModal.classList.contains('visible')) ||
        (el.restorePickModal && el.restorePickModal.classList.contains('visible')) ||
        (el.dupFolderWarnModal && el.dupFolderWarnModal.classList.contains('visible')) ||
        (el.mediaLightboxModal && el.mediaLightboxModal.classList.contains('visible')) ||
        (el.presPreviewModal && el.presPreviewModal.classList.contains('visible')) ||
        (el.folderSearchModal && el.folderSearchModal.classList.contains('visible'));
      if (!anyModalOpen) {
        e.preventDefault();
        openShortcutsModal();
      }
      return;
    }
    if (e.key === 'Escape') {
      const csvColMenuEl = document.getElementById('csvColMenu');
      const hadOpenUi =
        el.openFileModal.classList.contains('visible') ||
        el.cellDetailModal.classList.contains('visible') ||
        (el.guidePromptModal && el.guidePromptModal.classList.contains('visible')) ||
        (el.guideErrorModal && el.guideErrorModal.classList.contains('visible')) ||
        (el.aboutModal && el.aboutModal.classList.contains('visible')) ||
        (el.licensesModal && el.licensesModal.classList.contains('visible')) ||
        (el.shortcutsModal && el.shortcutsModal.classList.contains('visible')) ||
        (el.resetSettingsModal && el.resetSettingsModal.classList.contains('visible')) ||
        (el.comparePickModal && el.comparePickModal.classList.contains('visible')) ||
        (el.pinMissingModal && el.pinMissingModal.classList.contains('visible')) ||
        (el.restorePickModal && el.restorePickModal.classList.contains('visible')) ||
        (el.dupFolderWarnModal && el.dupFolderWarnModal.classList.contains('visible')) ||
        (el.mediaLightboxModal && el.mediaLightboxModal.classList.contains('visible')) ||
        (el.presPreviewModal && el.presPreviewModal.classList.contains('visible')) ||
        (el.folderSearchModal && el.folderSearchModal.classList.contains('visible')) ||
        el.fileDropdownMenu.classList.contains('visible') ||
        (el.topbarMoreMenu && el.topbarMoreMenu.classList.contains('visible')) ||
        (el.subbarMoreMenu && el.subbarMoreMenu.classList.contains('visible')) ||
        (csvColMenuEl && csvColMenuEl.classList.contains('visible'));
      const mediaLightboxOpen = !!(el.mediaLightboxModal && el.mediaLightboxModal.classList.contains('visible'));
      const presPreviewOpen = !!(el.presPreviewModal && el.presPreviewModal.classList.contains('visible'));
      if (el.openFileModal.classList.contains('visible')) closeFileModal();
      if (el.cellDetailModal.classList.contains('visible')) closeCellModal();
      if (el.guidePromptModal && el.guidePromptModal.classList.contains('visible')) closeGuidePromptModal();
      if (el.guideErrorModal && el.guideErrorModal.classList.contains('visible')) closeGuideErrorModal();
      if (el.aboutModal && el.aboutModal.classList.contains('visible')) closeAboutModal();
      if (el.licensesModal && el.licensesModal.classList.contains('visible')) {
        if (typeof resetLicenseModalScroll === 'function') resetLicenseModalScroll(el.licensesModalBody);
        closeLicensesModal();
      }
      if (el.shortcutsModal && el.shortcutsModal.classList.contains('visible')) closeShortcutsModal();
      if (el.resetSettingsModal && el.resetSettingsModal.classList.contains('visible')) closeResetSettingsModal();
      if (el.comparePickModal && el.comparePickModal.classList.contains('visible')) closeComparePickModal();
      if (el.pinMissingModal && el.pinMissingModal.classList.contains('visible')) closePinMissingModal();
      if (el.restorePickModal && el.restorePickModal.classList.contains('visible')) el.restorePickModal.classList.remove('visible');
      if (el.dupFolderWarnModal && el.dupFolderWarnModal.classList.contains('visible')) resolveDupFolderWarn(false);
      if (mediaLightboxOpen) {
        closeMediaLightbox();
      } else if (presPreviewOpen) {
        closePresPreviewModal();
      } else if (el.folderSearchModal && el.folderSearchModal.classList.contains('visible')) {
        closeFolderSearchModal();
      }
      closeFileDropdown();
      closeTopbarMoreMenu();
      closeSubbarMoreMenu();
      if (csvColMenuEl) csvColMenuEl.classList.remove('visible');
      if (hadOpenUi) return;
      if ((el.presToolMenu && el.presToolMenu.classList.contains('open')) || (el.presExitMenu && el.presExitMenu.classList.contains('open'))) {
        e.preventDefault();
        closePresToolMenu();
        closePresExitMenu();
        return;
      }
      if (state.presentationMode) {
        e.preventDefault();
        exitPresentationMode();
        return;
      }

      const active = document.activeElement;
      if (active && (['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName) || active.isContentEditable)) return;
      if (document.body.classList.contains('file-view-mode')) return;
      if (!el.sidebar.classList.contains('collapsed') && state.visibleTreeItems.length && active !== el.fileList) {
        e.preventDefault();
        el.fileList.focus({ preventScroll: true });
      }
    }
  });

  el.modalDropzone.addEventListener('dragenter', (e) => {
    e.preventDefault();
    e.stopPropagation();
    el.modalDropzone.classList.add('dragover');
  });
  el.modalDropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.stopPropagation();
    el.modalDropzone.classList.add('dragover');
  });
  el.modalDropzone.addEventListener('dragleave', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!el.modalDropzone.contains(e.relatedTarget)) {
      el.modalDropzone.classList.remove('dragover');
    }
  });
  el.modalDropzone.addEventListener('drop', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    el.modalDropzone.classList.remove('dragover');
    dragCounter = 0;
    el.dropOverlay.classList.remove('visible');
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length) {
      await handleModalChosenEntries(files.map(f => ({ rel: f.name, file: f })));
    }
  });

  el.folderInput.addEventListener('change', async (e) => {
    const firstRel = e.target.files[0]?.webkitRelativePath || '';
    state.rootFolderName = firstRel.split('/')[0] || 'フォルダ';
    const entries = Array.from(e.target.files).map(f => ({
      rel: f.webkitRelativePath ? f.webkitRelativePath.split('/').slice(1).join('/') || f.name : f.name,
      file: f
    }));
    if (entries.length) el.sidebar.classList.remove('collapsed');
    await loadFileEntries(entries);
    e.target.value = '';
  });

  el.filesInput.addEventListener('change', async (e) => {
    const entries = Array.from(e.target.files).map(f => ({ rel: f.name, file: f }));
    e.target.value = '';
    if (entries.length) {
      await handleModalChosenEntries(entries);
    }
  });

  // Drag & Drop
  let dragCounter = 0;
  function hasDragFiles(e) {
    const types = e.dataTransfer && e.dataTransfer.types;
    return !!(types && Array.from(types).includes('Files'));
  }
  window.addEventListener('dragenter', (e) => {
    if (!hasDragFiles(e)) return;
    e.preventDefault();
    if (el.openFileModal.classList.contains('visible')) return;
    dragCounter++;
    el.dropOverlay.classList.add('visible');
  });
  window.addEventListener('dragleave', (e) => {
    if (!hasDragFiles(e)) return;
    e.preventDefault();
    dragCounter--;
    if (dragCounter <= 0) {
      dragCounter = 0;
      el.dropOverlay.classList.remove('visible');
    }
  });
  window.addEventListener('dragover', (e) => {
    if (!hasDragFiles(e)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  });
  window.addEventListener('drop', async (e) => {
    const dt = e.dataTransfer;
    const droppedFiles = Array.from((dt && dt.files) || []);
    if (!hasDragFiles(e) && !droppedFiles.length) return;
    e.preventDefault();
    dragCounter = 0;
    el.dropOverlay.classList.remove('visible');
    const items = Array.from((dt && dt.items) || []);
    const handlePromises = items.map(i => (typeof i.getAsFileSystemHandle === 'function' ? i.getAsFileSystemHandle().catch(() => null) : Promise.resolve(null)));
    const collected = [];
    async function traverseEntry(entry, prefix) {
      if (entry.isFile) {
        const f = await new Promise(res => entry.file(res, () => res(null)));
        if (f) collected.push({ rel: prefix ? `${prefix}/${entry.name}` : entry.name, file: f });
      } else if (entry.isDirectory && !entry.name.startsWith('.git') && entry.name !== '.jj' && entry.name !== 'node_modules') {
        const reader = entry.createReader();
        const readAll = async () => {
          const batch = await new Promise(res => reader.readEntries(res, () => res([])));
          if (!batch.length) return;
          for (const child of batch) {
            await traverseEntry(child, prefix ? `${prefix}/${entry.name}` : entry.name);
          }
          await readAll();
        };
        await readAll();
      }
    }
    const entries = items.map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
    const fsHandles = await Promise.all(handlePromises);
    if (entries.length) {
      for (const ent of entries) {
        await traverseEntry(ent, '');
      }
      if (collected.length) {
        const filesOnly = entries.every(ent => ent.isFile);
        if (filesOnly && isWelcomeScreenVisible()) {
          const checked = await Promise.all(collected.map(async (ent) => ({
            ent,
            info: await classifyFileEntry(ent.rel, ent.file)
          })));
          if (!checked.some(x => x.info.supported)) {
            showWelcomeFileError(collected.map(ent => ent.file.name));
            return;
          }
          clearWelcomeFileError();
        }
        if (filesOnly) {
          state.rootFolderName = '';
          collapseSidebarImmediate();
        } else {
          const dirEnt = entries.find(ent => ent.isDirectory);
          const droppedDirHandle = fsHandles.find(h => h && h.kind === 'directory') || null;
          const dirName = (droppedDirHandle && droppedDirHandle.name) || (dirEnt ? dirEnt.name : 'フォルダ');
          if (!(await confirmOpenFolderIfDuplicate(droppedDirHandle, dirName))) return;
          if (droppedDirHandle) {
            await saveDirHandle(droppedDirHandle);
            await recordRecentItem({ key: `dir:${droppedDirHandle.name}`, type: 'folder', name: droppedDirHandle.name, path: droppedDirHandle.name }, droppedDirHandle);
            await loadFromDirHandle(droppedDirHandle);
            return;
          }
          state.rootFolderName = dirName;
          updateActiveTabRegistry(dirName);
          el.sidebar.classList.remove('collapsed');
        }
        loadFileEntries(collected, false, null, { allowUnsupportedFallback: filesOnly });
        return;
      }
    }
    if (droppedFiles.length) {
      const fileEntries = droppedFiles.map(f => ({ rel: f.name, file: f }));
      if (isWelcomeScreenVisible()) {
        const checked = await Promise.all(fileEntries.map(async (ent) => ({
          ent,
          info: await classifyFileEntry(ent.rel, ent.file)
        })));
        if (!checked.some(x => x.info.supported)) {
          showWelcomeFileError(fileEntries.map(ent => ent.file.name));
          return;
        }
        clearWelcomeFileError();
      }
      state.rootFolderName = '';
      collapseSidebarImmediate();
      loadFileEntries(fileEntries, false, null, { allowUnsupportedFallback: true });
    }
  });

