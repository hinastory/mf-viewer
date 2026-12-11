(() => {
  mermaid.initialize({ startOnLoad: false, theme: 'default', securityLevel: 'loose' });

  const storage = {
    get(key, fallback = null) {
      try { const v = localStorage.getItem(key); return v === null ? fallback : v; } catch (_) { return fallback; }
    },
    getBool(key, fallback = false) {
      const v = this.get(key, null);
      return v === null ? fallback : v === 'true';
    },
    getNum(key, fallback = NaN) {
      const v = this.get(key, null);
      return v === null ? fallback : Number(v);
    },
    getJson(key, fallback = null) {
      try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch (_) { return fallback; }
    },
    set(key, val) {
      try { localStorage.setItem(key, String(val)); } catch (_) {}
    },
    setJson(key, val) {
      try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
    }
  };

  const savedSplitCompare = storage.getBool('mv_split_compare');
  const savedShowRaw = storage.getBool('mv_show_raw');
  const savedSlideGrid = storage.getBool('mv_slide_grid');
  const savedMiniPreview = storage.getBool('mv_mini_preview', true);
  const savedCodeWrap = storage.getBool('mv_code_wrap');

  const state = {
    files: new Map(), // relativePath -> { file, ext, url? }
    blobUrls: new Map(), // normalizedPath -> blobUrl
    activePath: null,
    activeSlideTitle: '',
    splitCompare: savedSplitCompare && !savedShowRaw,
    openSeq: 0,
    dirHandle: null,
    fileHandles: new Map(),
    autoReload: true,
    autoReloadRunning: false,
    rootFolderName: '',
    collapsedDirs: new Set(),
    selectedTreePath: null,
    visibleTreeItems: [],
    mdMode: 'auto', // 'auto' | 'doc' | 'slide'
    showRawPref: savedShowRaw,
    mdShowRaw: savedShowRaw,
    mdShowOutline: true,
    outlineScrollHandler: null,
    mmdShowRaw: savedShowRaw,
    slideIndex: 0,
    slideGrid: savedSlideGrid,
    marpMiniPreview: savedMiniPreview,
    csvEncoding: 'utf-8',
    csvHasHeader: true,
    csvShowRaw: savedShowRaw,
    codeWrapLines: savedCodeWrap,
    csvPage: 0,
    csvPageSize: 100,
    csvSortCol: null,
    csvSortAsc: true,
    csvSearch: '',
    csvSearchCols: null,
    csvColWidths: null,
    jsonRaw: false,
    findEnabled: false,
    findQuery: '',
    findCase: false,
    findMatches: [],
    findIndex: -1,
    csvFindApi: null,
    csvPrintApi: null,
    printMarpPromise: null,
    printMarpSeq: 0,
    printMarpKey: '',
    activeDocPrintHeader: true,
    customStyleEl: null,
    fileViewMode: false,
    presentationMode: false,
    presShowOutline: false,
    presTool: 'laser',
    presColor: '#ef4444',
    presAnnotations: new Map(),
    marpNotesOpen: false,
    marpGridNotesSlideIndex: -1,
    vcs: null,
    vcsOpen: storage.getBool('mv_vcs_open'),
    vcsScope: 'file',
    vcsMode: null,
    vcsDiffMode: 'split',
    vcsExpandedCommit: null,
    vcsSelectedRef: null,
    vcsRefsCache: null,
    vcsRefPopoverOpen: false,
    compareRightPath: null,
    compareRightSlideIndex: 0,
    compareRightShowRaw: false,
    compareRightSeq: 0,
    compareRightPaneEl: null,
    compareClosingTimer: null,
    justOpenedSplitCompare: false,
    gitignoreMap: new Map(),
    folderSearch: {
      running: false,
      seq: 0,
      results: [],
      selectedPath: null,
      selectedLine: null,
      previewRendered: true,
      previewSeq: 0,
      textCache: new Map(),
      styleEl: null
    }
  };

  const el = {
    sidebar: document.getElementById('sidebar'),
    sidebarResizer: document.getElementById('sidebarResizer'),
    toggleSidebarBtn: document.getElementById('toggleSidebarBtn'),
    fileMenuDropdown: document.getElementById('fileMenuDropdown'),
    fileMenuBtn: document.getElementById('fileMenuBtn'),
    fileDropdownMenu: document.getElementById('fileDropdownMenu'),
    recentItemsContainer: document.getElementById('recentItemsContainer'),
    openFolderBtn: document.getElementById('openFolderBtn'),
    findBar: document.getElementById('findBar'),
    findInput: document.getElementById('findInput'),
    findCount: document.getElementById('findCount'),
    findCaseBtn: document.getElementById('findCaseBtn'),
    findPrevBtn: document.getElementById('findPrevBtn'),
    findNextBtn: document.getElementById('findNextBtn'),
    findClearBtn: document.getElementById('findClearBtn'),
    autoReloadBtn: document.getElementById('autoReloadBtn'),
    restoreBanner: document.getElementById('restoreBanner'),
    openFilesBtn: document.getElementById('openFilesBtn'),
    folderInput: document.getElementById('folderInput'),
    filesInput: document.getElementById('filesInput'),
    fileFilterInput: document.getElementById('fileFilterInput'),
    sidebarFolderName: document.getElementById('sidebarFolderName'),
    favItemsContainer: document.getElementById('favItemsContainer'),
    favFolderBtn: document.getElementById('favFolderBtn'),
    expandAllBtn: document.getElementById('expandAllBtn'),
    collapseAllBtn: document.getElementById('collapseAllBtn'),
    fileList: document.getElementById('fileList'),
    subbar: document.getElementById('subbar'),
    currentPath: document.getElementById('currentPath'),
    currentTypeBadge: document.getElementById('currentTypeBadge'),
    marpOverflowBadge: document.getElementById('marpOverflowBadge'),
    currentFileMeta: document.getElementById('currentFileMeta'),
    permRegrantBtn: document.getElementById('permRegrantBtn'),
    subbarControls: document.getElementById('subbarControls'),
    subbarMoreDropdown: document.getElementById('subbarMoreDropdown'),
    subbarMoreBtn: document.getElementById('subbarMoreBtn'),
    subbarMoreMenu: document.getElementById('subbarMoreMenu'),
    subbarMoreTopItems: document.getElementById('subbarMoreTopItems'),
    subbarMoreFormatItems: document.getElementById('subbarMoreFormatItems'),
    subbarMoreDivider: document.getElementById('subbarMoreDivider'),
    fileViewModeBtn: document.getElementById('fileViewModeBtn'),
    fileViewModeCheck: document.getElementById('fileViewModeCheck'),
    contentArea: document.getElementById('contentArea'),
    scrollTopBtn: document.getElementById('scrollTopBtn'),
    presExitBtn: document.getElementById('presExitBtn'),
    presExitMenu: document.getElementById('presExitMenu'),
    presExitConfirmBtn: document.getElementById('presExitConfirmBtn'),
    presToolBtn: document.getElementById('presToolBtn'),
    presToolIcon: document.getElementById('presToolIcon'),
    presToolColorDot: document.getElementById('presToolColorDot'),
    presToolMenu: document.getElementById('presToolMenu'),
    presColorRow: document.getElementById('presColorRow'),
    presClearDrawBtn: document.getElementById('presClearDrawBtn'),
    presFixedHlCanvas: document.getElementById('presFixedHlCanvas'),
    presFixedCanvas: document.getElementById('presFixedCanvas'),
    presLaserDot: document.getElementById('presLaserDot'),
    marpNotesBtn: document.getElementById('marpNotesBtn'),
    marpNotesBadge: document.getElementById('marpNotesBadge'),
    marpNotesPopup: document.getElementById('marpNotesPopup'),
    marpNotesPopupTitle: document.getElementById('marpNotesPopupTitle'),
    marpNotesPopupBody: document.getElementById('marpNotesPopupBody'),
    marpNotesCloseBtn: document.getElementById('marpNotesCloseBtn'),
    outlineDock: document.getElementById('outlineDock'),
    outlineList: document.getElementById('outlineList'),
    outlineResizer: document.getElementById('outlineResizer'),
    outlineEdgeToggle: document.getElementById('outlineEdgeToggle'),
    dropOverlay: document.getElementById('dropOverlay'),
    openFileModal: document.getElementById('openFileModal'),
    modalDropzone: document.getElementById('modalDropzone'),
    modalCancelBtn: document.getElementById('modalCancelBtn'),
    modalSelectBtn: document.getElementById('modalSelectBtn'),
    cellDetailModal: document.getElementById('cellDetailModal'),
    cellModalTitle: document.getElementById('cellModalTitle'),
    cellModalBody: document.getElementById('cellModalBody'),
    cellModalCancelBtn: document.getElementById('cellModalCancelBtn'),
    cellModalCopyBtn: document.getElementById('cellModalCopyBtn'),
    topbarMoreDropdown: document.getElementById('topbarMoreDropdown'),
    topbarMoreBtn: document.getElementById('topbarMoreBtn'),
    topbarMoreMenu: document.getElementById('topbarMoreMenu'),
    printDocHeader: document.getElementById('printDocHeader'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    openGuideBtn: document.getElementById('openGuideBtn'),
    guidePromptModal: document.getElementById('guidePromptModal'),
    guidePromptCancelBtn: document.getElementById('guidePromptCancelBtn'),
    guidePromptOpenBtn: document.getElementById('guidePromptOpenBtn'),
    guideErrorModal: document.getElementById('guideErrorModal'),
    guideErrorMsg: document.getElementById('guideErrorMsg'),
    guideErrorCloseBtn: document.getElementById('guideErrorCloseBtn'),
    openAboutBtn: document.getElementById('openAboutBtn'),
    aboutModal: document.getElementById('aboutModal'),
    aboutOkBtn: document.getElementById('aboutOkBtn'),
    aboutCopyBtn: document.getElementById('aboutCopyBtn'),
    aboutLicensesBtn: document.getElementById('aboutLicensesBtn'),
    licensesModal: document.getElementById('licensesModal'),
    licensesModalBody: document.getElementById('licensesModalBody'),
    licensesCopyBtn: document.getElementById('licensesCopyBtn'),
    licensesCloseBtn: document.getElementById('licensesCloseBtn'),
    vcsHistoryBtn: document.getElementById('vcsHistoryBtn'),
    vcsHistoryCheck: document.getElementById('vcsHistoryCheck'),
    vcsDock: document.getElementById('vcsDock'),
    vcsResizer: document.getElementById('vcsResizer'),
    vcsRefPickerBtn: document.getElementById('vcsRefPickerBtn'),
    vcsDockBadge: document.getElementById('vcsDockBadge'),
    vcsRefPopover: document.getElementById('vcsRefPopover'),
    vcsRefSearchInput: document.getElementById('vcsRefSearchInput'),
    vcsRefList: document.getElementById('vcsRefList'),
    vcsDockCloseBtn: document.getElementById('vcsDockCloseBtn'),
    vcsScopeFileBtn: document.getElementById('vcsScopeFileBtn'),
    vcsScopeRepoBtn: document.getElementById('vcsScopeRepoBtn'),
    vcsDockBody: document.getElementById('vcsDockBody'),
    vcsPastBanner: document.getElementById('vcsPastBanner'),
    vcsPastBannerText: document.getElementById('vcsPastBannerText'),
    vcsBackLatestBtn: document.getElementById('vcsBackLatestBtn'),
    comparePickModal: document.getElementById('comparePickModal'),
    comparePickTitle: document.getElementById('comparePickTitle'),
    comparePickFilter: document.getElementById('comparePickFilter'),
    comparePickList: document.getElementById('comparePickList'),
    comparePickCloseBtn: document.getElementById('comparePickCloseBtn'),
    mediaLightboxModal: document.getElementById('mediaLightboxModal'),
    mediaLightboxTitle: document.getElementById('mediaLightboxTitle'),
    mediaLightboxControls: document.getElementById('mediaLightboxControls'),
    mediaLightboxCloseBtn: document.getElementById('mediaLightboxCloseBtn'),
    mediaLightboxStage: document.getElementById('mediaLightboxStage'),
    presPreviewModal: document.getElementById('presPreviewModal'),
    presPreviewBadge: document.getElementById('presPreviewBadge'),
    presPreviewTitle: document.getElementById('presPreviewTitle'),
    presPreviewPath: document.getElementById('presPreviewPath'),
    presPreviewOpenBtn: document.getElementById('presPreviewOpenBtn'),
    presPreviewCloseBtn: document.getElementById('presPreviewCloseBtn'),
    presPreviewBody: document.getElementById('presPreviewBody'),
    folderSearchBtn: document.getElementById('folderSearchBtn'),
    folderSearchModal: document.getElementById('folderSearchModal'),
    folderSearchCloseBtn: document.getElementById('folderSearchCloseBtn'),
    folderSearchInput: document.getElementById('folderSearchInput'),
    folderSearchClearBtn: document.getElementById('folderSearchClearBtn'),
    folderSearchRunBtn: document.getElementById('folderSearchRunBtn'),
    folderSearchStopBtn: document.getElementById('folderSearchStopBtn'),
    folderSearchGitignoreChk: document.getElementById('folderSearchGitignoreChk'),
    folderSearchCaseChk: document.getElementById('folderSearchCaseChk'),
    folderSearchCatDocChk: document.getElementById('folderSearchCatDocChk'),
    folderSearchCatRenderChk: document.getElementById('folderSearchCatRenderChk'),
    folderSearchCatDataChk: document.getElementById('folderSearchCatDataChk'),
    folderSearchCatLangChk: document.getElementById('folderSearchCatLangChk'),
    folderSearchStatus: document.getElementById('folderSearchStatus'),
    folderSearchProgressWrap: document.getElementById('folderSearchProgressWrap'),
    folderSearchProgressBar: document.getElementById('folderSearchProgressBar'),
    folderSearchResults: document.getElementById('folderSearchResults'),
    folderSearchResizer: document.getElementById('folderSearchResizer'),
    folderSearchPreviewPane: document.getElementById('folderSearchPreviewPane'),
    folderSearchPreviewPath: document.getElementById('folderSearchPreviewPath'),
    folderSearchPreviewBadge: document.getElementById('folderSearchPreviewBadge'),
    folderSearchPreviewModeBtn: document.getElementById('folderSearchPreviewModeBtn'),
    folderSearchOpenMainBtn: document.getElementById('folderSearchOpenMainBtn'),
    folderSearchPreviewBody: document.getElementById('folderSearchPreviewBody')
  };

  const GUIDE_HANDLE_KEY = 'guideDir';

  // Theme toggle & persistence
  function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    el.themeToggleBtn.textContent = isDark ? '☀️ ライトモード' : '🌙 ダークモード';
  }
  const savedTheme = storage.get('mv_theme');
  if (savedTheme === 'dark' || savedTheme === 'light') applyTheme(savedTheme);

  el.themeToggleBtn.addEventListener('click', () => {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const nextTheme = isDark ? 'light' : 'dark';
    applyTheme(nextTheme);
    storage.set('mv_theme', nextTheme);
    closeTopbarMoreMenu();
  });

  el.toggleSidebarBtn.addEventListener('click', () => {
    el.sidebar.classList.toggle('collapsed');
  });


  // --- Folder Handle Persistence (IndexedDB) ---
  function openHandleDb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('IndexedDB unavailable'));
      const req = indexedDB.open('multi_viewer_db', 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('handles')) {
          req.result.createObjectStore('handles');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveDirHandle(handle) {
    try {
      const db = await openHandleDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('handles', 'readwrite');
        tx.objectStore('handles').put(handle, 'lastDir');
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      localStorage.setItem('mv_last_dir_name', handle.name || '');
    } catch (err) {
      console.warn('Failed to save dirHandle:', err);
    }
  }

  async function loadDirHandle() {
    try {
      const db = await openHandleDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('handles', 'readonly');
        const req = tx.objectStore('handles').get('lastDir');
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch (_) {
      return null;
    }
  }

  async function collectDirHandleFiles(dirHandle) {
    const collected = [];
    async function walk(handle, prefix) {
      for await (const entry of handle.values()) {
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.kind === 'file') {
          const f = await entry.getFile();
          collected.push({ rel, file: f });
        } else if (entry.kind === 'directory' && !entry.name.startsWith('.git') && entry.name !== '.jj' && entry.name !== 'node_modules') {
          await walk(entry, rel);
        }
      }
    }
    await walk(dirHandle, '');
    return collected;
  }

  async function loadFromDirHandle(dirHandle, preferPath = null, preserveViewState = false) {
    const collected = await collectDirHandleFiles(dirHandle);
    state.dirHandle = dirHandle;
    state.rootFolderName = dirHandle.name || '';
    el.sidebar.classList.remove('collapsed');
    updateFavButtonState();
    await initVcsForDirHandle(dirHandle);
    await loadFileEntries(collected, false, preferPath, { keepDirHandle: true, preserveViewState });
  }


  // --- Recent Items (Max 5) & File Menu Dropdown ---
  function getRecentItems() {
    try {
      const raw = localStorage.getItem('mv_recent_items');
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  async function saveHandleByKey(key, val) {
    try {
      const db = await openHandleDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('handles', 'readwrite');
        tx.objectStore('handles').put(val, key);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    } catch (err) {
      console.warn('saveHandleByKey failed:', err);
    }
  }

  async function loadHandleByKey(key) {
    try {
      const db = await openHandleDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('handles', 'readonly');
        const req = tx.objectStore('handles').get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch (_) {
      return null;
    }
  }

  async function recordRecentItem(item, handleOrFile = null) {
    const key = item.key;
    if (handleOrFile) {
      await saveHandleByKey(key, handleOrFile);
    }
    let list = getRecentItems().filter(x => x.key !== key);
    list.unshift({
      key,
      type: item.type,
      name: item.name,
      path: item.path || item.name,
      ext: item.ext || ''
    });
    list = list.slice(0, 10);
    try { localStorage.setItem('mv_recent_items', JSON.stringify(list)); } catch (_) {}
    renderRecentMenu();
  }

  function closeFileDropdown() {
    el.fileDropdownMenu.classList.remove('visible');
  }

  let recentPruneSeq = 0;
  function renderRecentMenu(skipPrune = false) {
    if (!el.recentItemsContainer) return;
    const list = getRecentItems();
    el.recentItemsContainer.innerHTML = '';
    if (!list.length) {
      el.recentItemsContainer.innerHTML = '<div class="dropdown-empty">履歴はまだありません</div>';
      return;
    }
    for (const item of list) {
      const btn = document.createElement('button');
      btn.className = 'dropdown-item';
      btn.title = item.path || item.name;
      const icon = item.type === 'folder' ? '📁' : getFileIcon(item.ext);
      const kind = item.type === 'folder' ? 'フォルダ' : (item.ext || 'file').toUpperCase();
      btn.innerHTML = `<span>${icon}</span><span class="recent-name">${escapeHtml(item.name)}</span><span class="recent-kind">${escapeHtml(kind)}</span><span class="recent-del" title="履歴から削除" aria-label="履歴から削除">✕</span>`;
      const delBtn = btn.querySelector('.recent-del');
      if (delBtn) {
        delBtn.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          removeRecentItem(item.key);
        };
      }
      btn.onclick = async () => {
        closeFileDropdown();
        await openRecentItem(item);
      };
      el.recentItemsContainer.appendChild(btn);
    }
    if (!skipPrune) {
      const seq = ++recentPruneSeq;
      pruneMissingRecentItems(list, seq);
    }
  }

  function getFavItems() {
    try {
      const raw = localStorage.getItem('mv_favorite_items');
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  function saveFavItems(list) {
    try { localStorage.setItem('mv_favorite_items', JSON.stringify(list)); } catch (_) {}
  }

  function updateFavButtonState() {
    if (!el.favFolderBtn) return;
    if (!state.dirHandle) {
      el.favFolderBtn.disabled = true;
      el.favFolderBtn.classList.remove('is-fav');
      el.favFolderBtn.title = 'フォルダを開くとお気に入りに登録できます';
      return;
    }
    el.favFolderBtn.disabled = false;
    const name = state.dirHandle.name || state.rootFolderName || '';
    const key = `dir:${name}`;
    const isFav = getFavItems().some(x => x.key === key);
    el.favFolderBtn.classList.toggle('is-fav', isFav);
    el.favFolderBtn.title = isFav ? 'お気に入りから解除' : 'このフォルダをお気に入りに追加';
  }

  function removeFavItem(key) {
    const list = getFavItems().filter(x => x.key !== key);
    saveFavItems(list);
    updateFavButtonState();
    renderFavMenu();
  }

  function renderFavMenu() {
    if (!el.favItemsContainer) return;
    const list = getFavItems();
    el.favItemsContainer.innerHTML = '';
    if (!list.length) {
      el.favItemsContainer.innerHTML = '<div class="dropdown-empty">お気に入りはまだありません</div>';
      return;
    }
    for (const item of list) {
      const btn = document.createElement('button');
      btn.className = 'dropdown-item';
      btn.title = item.path || item.name;
      btn.innerHTML = `<span>⭐</span><span class="recent-name">${escapeHtml(item.name)}</span><span class="recent-kind">お気に入り</span><span class="recent-del" title="お気に入りから削除" aria-label="お気に入りから削除">✕</span>`;
      const delBtn = btn.querySelector('.recent-del');
      if (delBtn) {
        delBtn.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          removeFavItem(item.key);
        };
      }
      btn.onclick = async () => {
        closeFileDropdown();
        await openRecentItem(item);
      };
      el.favItemsContainer.appendChild(btn);
    }
  }

  async function pruneMissingRecentItems(list, seq) {
    const missingKeys = [];
    for (const item of list) {
      if (seq !== recentPruneSeq) return;
      try {
        const stored = await loadHandleByKey(item.key);
        if (!stored) {
          missingKeys.push(item.key);
          continue;
        }
        if (typeof stored.queryPermission === 'function') {
          const perm = await stored.queryPermission({ mode: 'read' });
          if (perm === 'granted') {
            if (item.type === 'folder' && typeof stored.values === 'function') {
              await stored.values().next();
            } else if (item.type !== 'folder' && typeof stored.getFile === 'function') {
              await stored.getFile();
            }
          }
        }
      } catch (err) {
        if (err && (err.name === 'NotFoundError' || err.name === 'TypeMismatchError')) {
          missingKeys.push(item.key);
        }
      }
    }
    if (seq !== recentPruneSeq || !missingKeys.length) return;
    const filtered = getRecentItems().filter(x => !missingKeys.includes(x.key));
    try { localStorage.setItem('mv_recent_items', JSON.stringify(filtered)); } catch (_) {}
    renderRecentMenu(true);
  }

  function removeRecentItem(key) {
    const list = getRecentItems().filter(x => x.key !== key);
    try { localStorage.setItem('mv_recent_items', JSON.stringify(list)); } catch (_) {}
    renderRecentMenu(true);
  }

  async function openRecentItem(item) {
    if (item.type === 'folder') {
      const handle = await loadHandleByKey(item.key);
      if (!handle) {
        removeRecentItem(item.key);
        alert('このフォルダの参照が見つかりません。履歴から削除しました。もう一度「フォルダを開く」から選択してください。');
        return;
      }
      try {
        let perm = await handle.queryPermission({ mode: 'read' });
        if (perm !== 'granted') perm = await handle.requestPermission({ mode: 'read' });
        if (perm === 'granted') {
          await saveDirHandle(handle);
          await loadFromDirHandle(handle);
        }
      } catch (err) {
        console.warn('Failed to reopen recent folder:', err);
        if (err && (err.name === 'NotFoundError' || err.name === 'TypeMismatchError')) {
          removeRecentItem(item.key);
          alert(`フォルダ「${item.name}」は名前変更または削除されたため見つかりません。履歴から削除しました。`);
        }
      }
      return;
    }
    // File item
    if (state.files.has(item.path)) {
      await openFile(item.path);
      return;
    }
    const stored = await loadHandleByKey(item.key);
    if (!stored) {
      removeRecentItem(item.key);
      alert('このファイルの参照が見つかりません。履歴から削除しました。もう一度開いてください。');
      return;
    }
    try {
      let f = stored;
      if (typeof stored.getFile === 'function') {
        let perm = await stored.queryPermission({ mode: 'read' });
        if (perm !== 'granted') perm = await stored.requestPermission({ mode: 'read' });
        if (perm !== 'granted') return;
        f = await stored.getFile();
      }
      el.sidebar.classList.add('collapsed');
      loadFileEntries([{ rel: f.name, file: f, handle: typeof stored.getFile === 'function' ? stored : null }], false);
    } catch (err) {
      console.warn('Failed to reopen recent file:', err);
      if (err && (err.name === 'NotFoundError' || err.name === 'TypeMismatchError')) {
        removeRecentItem(item.key);
        alert(`ファイル「${item.name}」は名前変更または削除されたため見つかりません。履歴から削除しました。`);
      }
    }
  }

  function clearSubbarMenu() {
    if (el.subbarMoreTopItems) el.subbarMoreTopItems.innerHTML = '';
    if (el.subbarMoreFormatItems) el.subbarMoreFormatItems.innerHTML = '';
    if (el.subbarMoreDropdown) el.subbarMoreDropdown.style.display = 'inline-block';
  }
  function resetSubbarAll() {
    el.subbarControls.innerHTML = '';
    clearSubbarMenu();
  }
  function closeSubbarMoreMenu() {
    if (el.subbarMoreMenu) el.subbarMoreMenu.classList.remove('visible');
  }
  function addSubbarMenuBtn(btn, prepend = false, slot = 'format') {
    const container = slot === 'top' ? el.subbarMoreTopItems : el.subbarMoreFormatItems;
    if (!container || !el.subbarMoreDropdown) return;
    btn.classList.add('dropdown-item');
    if (prepend) container.prepend(btn);
    else container.appendChild(btn);
    el.subbarMoreDropdown.style.display = 'inline-block';
  }

  function updateDocumentTitle() {
    const baseTitle = document.documentElement.dataset.mfBaseTitle || 'MF Viewer';
    const p = state.activePath || '';
    const fname = p ? (p.split('/').pop() || p) : '';
    document.title = fname ? `${fname} - ${baseTitle}` : baseTitle;
  }

  function updateCurrentPathDisplay() {
    updateDocumentTitle();
    if (!el.currentPath) return;
    const p = state.activePath || '';
    if (!p) {
      el.currentPath.textContent = '';
      el.currentPath.title = '';
      return;
    }
    const display = state.fileViewMode ? (p.split('/').pop() || p) : p;
    el.currentPath.textContent = display;
    el.currentPath.title = state.activeSlideTitle ? `${p} (${state.activeSlideTitle})` : p;
  }

  function setMenuCheckBtnState(btn, label, isActive) {
    if (!btn) return;
    btn.classList.add('has-check');
    btn.setAttribute('role', 'menuitemcheckbox');
    btn.setAttribute('aria-checked', String(!!isActive));
    btn.classList.toggle('active', !!isActive);
    btn.innerHTML = `<span style="display:inline-block;width:16px;text-align:center;font-weight:700;color:var(--accent);">${isActive ? '✓' : ''}</span><span>${escapeHtml(label)}</span>`;
  }

  function setCompareMenuBtnState(btn, isActive) {
    setMenuCheckBtnState(btn, '⚖️ 比較表示', isActive);
  }

  function addCompareAndRawMenuItems({ isRaw, onRedraw }) {
    const cmpBtn = document.createElement('button');
    setCompareMenuBtnState(cmpBtn, state.splitCompare && !isRaw);
    cmpBtn.onclick = (e) => {
      e.stopPropagation();
      if (state.splitCompare) {
        setSplitCompare(false);
        animateCompareRightOut(() => onRedraw());
      } else {
        state.justOpenedSplitCompare = !state.compareRightPath;
        setSplitCompare(true);
        onRedraw();
      }
    };
    addSubbarMenuBtn(cmpBtn);

    const rawBtn = document.createElement('button');
    setMenuCheckBtnState(rawBtn, '📝 Raw表示', isRaw);
    rawBtn.onclick = (e) => {
      e.stopPropagation();
      setShowRaw(!isRaw);
      onRedraw();
    };
    addSubbarMenuBtn(rawBtn);
  }

  function setSplitCompare(val) {
    state.splitCompare = !!val;
    storage.set('mv_split_compare', state.splitCompare);
    if (state.splitCompare) {
      setShowRaw(false);
      if (state.compareRightPath) {
        state.compareRightPath = null;
        state.compareRightPaneEl = null;
        syncCompareRightHistory();
        renderFileList();
      }
    }
  }

  function setShowRaw(val) {
    const v = !!val;
    state.showRawPref = v;
    state.mdShowRaw = v;
    state.mmdShowRaw = v;
    state.csvShowRaw = v;
    state.jsonRaw = v;
    storage.set('mv_show_raw', v);
    if (v) setSplitCompare(false);
  }

  function setSlideGrid(val) {
    state.slideGrid = !!val;
    storage.set('mv_slide_grid', state.slideGrid);
  }

  function setMarpMiniPreview(val) {
    state.marpMiniPreview = !!val;
    storage.set('mv_mini_preview', state.marpMiniPreview);
  }

  function setCodeWrap(val) {
    state.codeWrapLines = !!val;
    storage.set('mv_code_wrap', state.codeWrapLines);
  }

  function applyFileViewMode() {
    const active = !!(state.fileViewMode && state.activePath);
    document.body.classList.toggle('file-view-mode', active);
    if (el.fileViewModeBtn) {
      el.fileViewModeBtn.setAttribute('aria-checked', String(state.fileViewMode));
      el.fileViewModeBtn.classList.toggle('active', !!state.fileViewMode);
    }
    if (el.fileViewModeCheck) el.fileViewModeCheck.textContent = state.fileViewMode ? '✓' : '';
    updateCurrentPathDisplay();
  }

  function hidePresLaser() {
    if (el.presLaserDot) {
      el.presLaserDot.classList.remove('visible', 'clicking');
    }
  }

  function applyPresentationMode() {
    const active = !!(state.presentationMode && state.activePath);
    document.body.classList.toggle('presentation-mode', active);
    if (el.subbar) el.subbar.style.display = active ? 'none' : (state.activePath ? 'flex' : 'none');
    if (!active) hidePresLaser();
  }

  function updatePresentationSlideScale() {
    const stageEl = document.querySelector('.slide-stage');
    const frameEl = stageEl ? stageEl.querySelector('.marp-slide-frame') : null;
    const slideEl = stageEl ? stageEl.querySelector('.marp-slide') : null;
    if (!slideEl) return;
    if (state.presentationMode) {
      if (frameEl) { frameEl.style.width = ''; frameEl.style.height = ''; frameEl.style.maxWidth = ''; }
      slideEl.style.width = '';
      slideEl.style.height = '';
      slideEl.style.maxWidth = '';
      slideEl.style.transformOrigin = 'center center';
      const availW = Math.max(320, (el.contentArea ? el.contentArea.clientWidth : window.innerWidth) - 32);
      const availH = Math.max(180, (el.contentArea ? el.contentArea.clientHeight : window.innerHeight) - 24);
      const scale = Math.min(availW / 960, availH / 540);
      slideEl.style.transform = `scale(${scale})`;
      return;
    }
    const parentPane = stageEl.closest('.compare-pane-left') || el.contentArea;
    const cs = parentPane ? getComputedStyle(parentPane) : null;
    const padX = cs ? (parseFloat(cs.paddingLeft || 0) + parseFloat(cs.paddingRight || 0)) : 48;
    const padY = cs ? (parseFloat(cs.paddingTop || 0) + parseFloat(cs.paddingBottom || 0)) : 48;
    const paneW = parentPane ? parentPane.clientWidth : 960;
    const paneH = parentPane ? parentPane.clientHeight : 720;
    const availW = Math.max(240, paneW - padX);
    const titleEl = stageEl.querySelector('.slide-deck-title');
    const controlsEl = stageEl.querySelector('.slide-controls');
    const titleH = titleEl ? (titleEl.offsetHeight + 14) : 0;
    const controlsH = controlsEl ? (controlsEl.offsetHeight + 14) : 0;
    const availH = Math.max(180, paneH - padY - titleH - controlsH - 4);
    const targetW = Math.max(240, Math.min(availW, paneW * 0.9));
    const scale = Math.min(targetW / 960, availH / 540);
    if (frameEl) {
      frameEl.style.maxWidth = 'none';
      frameEl.style.width = `${Math.round(960 * scale)}px`;
      frameEl.style.height = `${Math.round(540 * scale)}px`;
    }
    slideEl.style.width = '960px';
    slideEl.style.height = '540px';
    slideEl.style.maxWidth = 'none';
    slideEl.style.transformOrigin = 'top left';
    slideEl.style.transform = `scale(${scale})`;
  }
  window.addEventListener('resize', updatePresentationSlideScale);
  if (window.ResizeObserver && el.contentArea) {
    new ResizeObserver(updatePresentationSlideScale).observe(el.contentArea);
  }

  let wasInFullscreen = false;
  function getFullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }
  function requestPresentationFullscreen() {
    try {
      if (getFullscreenElement()) return;
      const root = document.documentElement;
      const fn = root.requestFullscreen || root.webkitRequestFullscreen;
      if (fn) {
        const res = fn.call(root);
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch (_) {}
  }
  function exitPresentationFullscreen() {
    try {
      if (!getFullscreenElement()) return;
      const fn = document.exitFullscreen || document.webkitExitFullscreen;
      if (fn) {
        const res = fn.call(document);
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch (_) {}
  }
  function onFullscreenChange() {
    const inFs = !!getFullscreenElement();
    if (inFs) {
      wasInFullscreen = true;
      updatePresentationSlideScale();
      requestAnimationFrame(updatePresentationSlideScale);
    } else if (wasInFullscreen) {
      wasInFullscreen = false;
      if (state.presentationMode) exitPresentationMode();
    }
  }
  document.addEventListener('fullscreenchange', onFullscreenChange);
  document.addEventListener('webkitfullscreenchange', onFullscreenChange);

  const PRES_TOOL_ICONS = {
    laser: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3" fill="#ef4444" stroke="#ef4444"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12M4.93 19.07l2.12-2.12M16.95 7.05l2.12-2.12"/></svg>',
    pen: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    highlighter: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/></svg>',
    eraser: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/></svg>'
  };

  function closePresToolMenu() {
    if (el.presToolMenu) el.presToolMenu.classList.remove('open');
    if (el.presToolBtn) el.presToolBtn.classList.remove('open');
  }
  function closePresExitMenu() {
    if (el.presExitMenu) el.presExitMenu.classList.remove('open');
    if (el.presExitBtn) el.presExitBtn.classList.remove('open');
  }

  function applyPresToolState() {
    const t = state.presTool;
    const isDrawing = state.presentationMode && t !== 'laser';
    document.body.classList.toggle('pres-drawing-active', isDrawing);
    document.body.classList.toggle('pres-tool-pen', state.presentationMode && t === 'pen');
    document.body.classList.toggle('pres-tool-highlighter', state.presentationMode && t === 'highlighter');
    document.body.classList.toggle('pres-tool-eraser', state.presentationMode && t === 'eraser');
    if (t === 'eraser') hidePresLaser();
    if (el.presLaserDot) {
      el.presLaserDot.classList.toggle('pres-pointer-pen', t === 'pen');
      el.presLaserDot.classList.toggle('pres-pointer-highlighter', t === 'highlighter');
      el.presLaserDot.style.background = t === 'pen' ? state.presColor : '';
    }
    if (el.presToolIcon) el.presToolIcon.innerHTML = PRES_TOOL_ICONS[t] || PRES_TOOL_ICONS.laser;
    if (el.presToolColorDot) {
      const showDot = t === 'pen' || t === 'highlighter';
      el.presToolColorDot.classList.toggle('visible', showDot);
      el.presToolColorDot.style.background = t === 'highlighter' ? '#ffff00' : state.presColor;
    }
    if (el.presToolMenu) {
      el.presToolMenu.querySelectorAll('[data-pres-tool]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.presTool === t);
      });
    }
    if (el.presColorRow) {
      el.presColorRow.querySelectorAll('[data-pres-color]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.presColor === state.presColor);
      });
    }
  }

  function getPresAnnotationKey() {
    if (state.activeMarpSlides && !state.slideGrid) {
      return `${state.activePath || ''}::slide-${state.slideIndex}`;
    }
    return `${state.activePath || ''}::doc`;
  }

  function drawStrokeListOnCanvas(canvas, strokes) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!strokes || !strokes.length) return;
    for (const s of strokes) {
      if (!s.points || !s.points.length) continue;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = s.color;
      ctx.fillStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.globalAlpha = s.tool === 'highlighter' ? 0.88 : 1;
      if (s.points.length === 1) {
        ctx.beginPath();
        ctx.arc(s.points[0].x, s.points[0].y, s.width / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(s.points[0].x, s.points[0].y);
        for (let i = 1; i < s.points.length; i++) {
          ctx.lineTo(s.points[i].x, s.points[i].y);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function redrawPresCanvas(canvas, key) {
    if (!canvas) return;
    const strokes = state.presAnnotations.get(key) || [];
    const hlCanvas = canvas.previousElementSibling && (canvas.previousElementSibling.classList.contains('pres-hl-canvas') || canvas.previousElementSibling.id === 'presFixedHlCanvas')
      ? canvas.previousElementSibling
      : null;
    if (hlCanvas) {
      drawStrokeListOnCanvas(hlCanvas, strokes.filter(s => s.tool === 'highlighter'));
      drawStrokeListOnCanvas(canvas, strokes.filter(s => s.tool !== 'highlighter'));
    } else {
      drawStrokeListOnCanvas(canvas, strokes);
    }
  }

  function distToSegmentSq(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    if (dx === 0 && dy === 0) return (px - x1) * (px - x1) + (py - y1) * (py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
    const nx = x1 + t * dx;
    const ny = y1 + t * dy;
    return (px - nx) * (px - nx) + (py - ny) * (py - ny);
  }

  function erasePresAtPoint(canvas, key, x, y, radius = 22) {
    const strokes = state.presAnnotations.get(key);
    if (!strokes || !strokes.length) return;
    let changed = false;
    const kept = strokes.filter(s => {
      const thr = radius + (s.width || 6) / 2;
      const thrSq = thr * thr;
      const pts = s.points;
      if (!pts || !pts.length) return false;
      if (pts.length === 1) {
        if ((x - pts[0].x) ** 2 + (y - pts[0].y) ** 2 <= thrSq) { changed = true; return false; }
        return true;
      }
      for (let i = 0; i < pts.length - 1; i++) {
        if (distToSegmentSq(x, y, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y) <= thrSq) {
          changed = true;
          return false;
        }
      }
      return true;
    });
    if (changed) {
      if (kept.length) state.presAnnotations.set(key, kept);
      else state.presAnnotations.delete(key);
      redrawPresCanvas(canvas, key);
    }
  }

  function bindPresCanvasEvents(canvas) {
    if (!canvas || canvas.dataset.presBound === '1') return;
    canvas.dataset.presBound = '1';
    let activeStroke = null;
    let activeKey = '';
    let erasing = false;
    const getPt = (e) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
        y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height
      };
    };
    canvas.addEventListener('pointerdown', (e) => {
      if (!state.presentationMode || state.presTool === 'laser' || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      closePresToolMenu();
      activeKey = getPresAnnotationKey();
      const pt = getPt(e);
      canvas.setPointerCapture(e.pointerId);
      if (state.presTool === 'eraser') {
        erasing = true;
        erasePresAtPoint(canvas, activeKey, pt.x, pt.y);
        return;
      }
      const isHl = state.presTool === 'highlighter';
      activeStroke = {
        tool: state.presTool,
        color: isHl ? '#ffff00' : state.presColor,
        width: isHl ? 28 : 5,
        points: [pt]
      };
      const list = state.presAnnotations.get(activeKey) || [];
      list.push(activeStroke);
      state.presAnnotations.set(activeKey, list);
      redrawPresCanvas(canvas, activeKey);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!activeStroke && !erasing) return;
      const pt = getPt(e);
      if (erasing) {
        erasePresAtPoint(canvas, activeKey, pt.x, pt.y);
        return;
      }
      const prev = activeStroke.points[activeStroke.points.length - 1];
      if ((pt.x - prev.x) ** 2 + (pt.y - prev.y) ** 2 >= 4) {
        activeStroke.points.push(pt);
        redrawPresCanvas(canvas, activeKey);
      }
    });
    const endDraw = (e) => {
      activeStroke = null;
      erasing = false;
      try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
    };
    canvas.addEventListener('pointerup', endDraw);
    canvas.addEventListener('pointercancel', endDraw);
  }

  function syncPresCanvas() {
    const slideEl = document.querySelector('.slide-stage .marp-slide');
    if (slideEl && state.activeMarpSlides && !state.slideGrid) {
      document.body.classList.remove('pres-has-fixed-canvas');
      let hlCanvas = slideEl.querySelector('.pres-hl-canvas');
      if (!hlCanvas) {
        hlCanvas = document.createElement('canvas');
        hlCanvas.className = 'pres-hl-canvas';
        hlCanvas.width = 1920;
        hlCanvas.height = 1080;
        slideEl.appendChild(hlCanvas);
      }
      let canvas = slideEl.querySelector('.pres-draw-canvas');
      if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.className = 'pres-draw-canvas';
        canvas.width = 1920;
        canvas.height = 1080;
        slideEl.appendChild(canvas);
        bindPresCanvasEvents(canvas);
      }
      redrawPresCanvas(canvas, getPresAnnotationKey());
    } else if (state.presentationMode && el.presFixedCanvas) {
      document.body.classList.add('pres-has-fixed-canvas');
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(window.innerWidth * dpr);
      const h = Math.round(window.innerHeight * dpr);
      if (el.presFixedHlCanvas && (el.presFixedHlCanvas.width !== w || el.presFixedHlCanvas.height !== h)) {
        el.presFixedHlCanvas.width = w;
        el.presFixedHlCanvas.height = h;
      }
      if (el.presFixedCanvas.width !== w || el.presFixedCanvas.height !== h) {
        el.presFixedCanvas.width = w;
        el.presFixedCanvas.height = h;
      }
      bindPresCanvasEvents(el.presFixedCanvas);
      redrawPresCanvas(el.presFixedCanvas, getPresAnnotationKey());
    } else {
      document.body.classList.remove('pres-has-fixed-canvas');
    }
  }

  applyPresToolState();

  if (el.presToolBtn && el.presToolMenu) {
    el.presToolBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      closePresExitMenu();
      const isOpen = el.presToolMenu.classList.toggle('open');
      el.presToolBtn.classList.toggle('open', isOpen);
    });
    el.presToolMenu.addEventListener('click', (e) => e.stopPropagation());
    el.presToolMenu.querySelectorAll('[data-pres-tool]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.presTool = btn.dataset.presTool;
        applyPresToolState();
        closePresToolMenu();
      });
    });
    if (el.presColorRow) {
      el.presColorRow.querySelectorAll('[data-pres-color]').forEach(btn => {
        btn.addEventListener('click', () => {
          state.presColor = btn.dataset.presColor;
          if (state.presTool !== 'pen') {
            state.presTool = 'pen';
          }
          applyPresToolState();
          closePresToolMenu();
        });
      });
    }
    if (el.presClearDrawBtn) {
      el.presClearDrawBtn.addEventListener('click', () => {
        state.presAnnotations.delete(getPresAnnotationKey());
        syncPresCanvas();
        closePresToolMenu();
      });
    }
    window.addEventListener('click', (e) => {
      if (!el.presToolMenu.contains(e.target) && !el.presToolBtn.contains(e.target)) {
        closePresToolMenu();
      }
    });
  }

  function enterPresentationMode() {
    if (!state.activePath) return;
    if (state.compareRightPath) {
      unwrapCompareSplitForPresentation();
      state.compareRightPath = null;
      state.compareRightShowRaw = false;
      state.compareRightPaneEl = null;
      syncCompareRightHistory();
      renderFileList();
    }
    state.presentationMode = true;
    state.presShowOutline = false;
    try { localStorage.setItem('mv_presentation_mode', 'true'); } catch (_) {}
    requestPresentationFullscreen();
    applyPresentationMode();
    applyPresToolState();
    applyOutlineState();
    updateScrollTopBtn();
    updatePresentationSlideScale();
    syncPresCanvas();
    requestAnimationFrame(updatePresentationSlideScale);
    if (el.contentArea) el.contentArea.focus({ preventScroll: true });
  }

  function exitPresentationMode() {
    if (!state.presentationMode) return;
    state.presentationMode = false;
    state.fileViewMode = true;
    state.presTool = 'laser';
    state.presAnnotations.clear();
    closePresToolMenu();
    closePresExitMenu();
    try {
      localStorage.setItem('mv_presentation_mode', 'false');
      localStorage.setItem('mv_file_view_mode', 'true');
    } catch (_) {}
    exitPresentationFullscreen();
    applyPresentationMode();
    applyPresToolState();
    applyFileViewMode();
    applyOutlineState();
    updateScrollTopBtn();
    updatePresentationSlideScale();
    syncPresCanvas();
  }

  if (el.presExitBtn && el.presExitMenu) {
    el.presExitBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      closePresToolMenu();
      const isOpen = el.presExitMenu.classList.toggle('open');
      el.presExitBtn.classList.toggle('open', isOpen);
    });
    el.presExitMenu.addEventListener('click', (e) => e.stopPropagation());
    if (el.presExitConfirmBtn) {
      el.presExitConfirmBtn.addEventListener('click', () => {
        closePresExitMenu();
        exitPresentationMode();
      });
    }
    window.addEventListener('click', (e) => {
      if (!el.presExitMenu.contains(e.target) && !el.presExitBtn.contains(e.target)) {
        closePresExitMenu();
      }
    });
  }

  function hideMarpNotesUI() {
    state.marpNotesOpen = false;
    state.marpGridNotesSlideIndex = -1;
    if (el.marpNotesBtn) el.marpNotesBtn.classList.remove('visible', 'active');
    if (el.marpNotesBadge) { el.marpNotesBadge.textContent = ''; el.marpNotesBadge.classList.remove('visible'); }
    if (el.marpNotesPopup) el.marpNotesPopup.classList.remove('open', 'in-grid');
    document.querySelectorAll('.slide-grid-notes-btn.active').forEach(b => b.classList.remove('active'));
  }

  function updateMarpNotesUI(notes, slideIdx, totalSlides) {
    if (!el.marpNotesBtn || !el.marpNotesPopup) return;
    const count = Array.isArray(notes) ? notes.length : 0;
    const showFab = !state.slideGrid && (count > 0 || state.marpNotesOpen);
    el.marpNotesBtn.classList.toggle('visible', showFab);
    el.marpNotesBtn.classList.toggle('active', state.marpNotesOpen);
    if (el.marpNotesBadge) {
      el.marpNotesBadge.textContent = count > 1 ? String(count) : '';
      el.marpNotesBadge.classList.toggle('visible', count > 1);
    }
    if (el.marpNotesPopupTitle) {
      el.marpNotesPopupTitle.textContent = `💬 発表者ノート (${slideIdx + 1} / ${totalSlides})`;
    }
    if (el.marpNotesPopupBody) {
      el.marpNotesPopupBody.innerHTML = count > 0
        ? escapeHtml(notes.join('\n\n')).replace(/\n/g, '<br>')
        : '<span class="marp-notes-empty">このスライドに発表者ノートはありません</span>';
    }
    el.marpNotesPopup.classList.toggle('in-grid', !!state.slideGrid);
    el.marpNotesPopup.classList.toggle('open', state.marpNotesOpen);
  }

  if (el.marpNotesBtn) {
    el.marpNotesBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.marpNotesOpen = !state.marpNotesOpen;
      el.marpNotesBtn.classList.toggle('active', state.marpNotesOpen);
      if (el.marpNotesPopup) el.marpNotesPopup.classList.toggle('open', state.marpNotesOpen);
    });
  }
  if (el.marpNotesCloseBtn) {
    el.marpNotesCloseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.marpNotesOpen = false;
      state.marpGridNotesSlideIndex = -1;
      if (el.marpNotesBtn) el.marpNotesBtn.classList.remove('active');
      if (el.marpNotesPopup) el.marpNotesPopup.classList.remove('open');
      document.querySelectorAll('.slide-grid-notes-btn.active').forEach(b => b.classList.remove('active'));
    });
  }

  const updatePresPointerPos = (e) => {
    if (!state.presentationMode || !el.presLaserDot || state.presTool === 'eraser') {
      hidePresLaser();
      return;
    }
    if (e.target && e.target.closest && e.target.closest('#outlineDock, #presExitBtn, #presExitMenu, #presToolBtn, #presToolMenu, #marpNotesBtn, #marpNotesPopup, .modal-backdrop')) {
      hidePresLaser();
      return;
    }
    el.presLaserDot.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
    el.presLaserDot.classList.add('visible');
  };
  window.addEventListener('pointermove', updatePresPointerPos, { passive: true });
  window.addEventListener('mousemove', updatePresPointerPos, { passive: true });
  window.addEventListener('mousedown', () => {
    if (state.presentationMode && el.presLaserDot && el.presLaserDot.classList.contains('visible')) {
      el.presLaserDot.classList.add('clicking');
    }
  });
  window.addEventListener('mouseup', () => {
    if (el.presLaserDot) el.presLaserDot.classList.remove('clicking');
  });
  document.addEventListener('mouseleave', hidePresLaser);
  window.addEventListener('blur', hidePresLaser);

  try {
    if (localStorage.getItem('mv_file_view_mode') === 'true') state.fileViewMode = true;
    if (localStorage.getItem('mv_presentation_mode') === 'true') state.presentationMode = true;
  } catch (_) {}
  applyFileViewMode();
  applyPresentationMode();

  if (el.fileViewModeBtn) {
    el.fileViewModeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.fileViewMode = !state.fileViewMode;
      try { localStorage.setItem('mv_file_view_mode', String(state.fileViewMode)); } catch (_) {}
      applyFileViewMode();
    });
  }

  function closeTopbarMoreMenu() {
    if (el.topbarMoreMenu) el.topbarMoreMenu.classList.remove('visible');
  }

  if (el.topbarMoreBtn) {
    el.topbarMoreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeFileDropdown();
      closeSubbarMoreMenu();
      el.topbarMoreMenu.classList.toggle('visible');
    });
  }

  function preparePrintHeader() {
    if (!el.printDocHeader) return;
    const isMarpView = !!(state.activeMarpSlides && !state.mdShowRaw);
    const hideHeader = isMarpView || (state.activeDocPrintHeader === false && !state.mdShowRaw);
    document.body.classList.toggle('print-no-header', hideHeader);
    if (!state.activePath || hideHeader) {
      el.printDocHeader.innerHTML = '';
      return;
    }
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const ts = `${now.getFullYear()}/${pad(now.getMonth() + 1)}/${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
    el.printDocHeader.innerHTML = `<span>${escapeHtml(state.activePath)}</span><span>${escapeHtml(ts)}</span>`;
  }

  function getPrintMarpHost() {
    return (el.contentArea && el.contentArea.closest('main.viewer-main')) || document.body;
  }

  function getPrintMarpKey() {
    if (!state.activeMarpSlides) return '';
    const { slidesRaw, rawText, filePath } = state.activeMarpSlides;
    return `${filePath || ''}::${(rawText || '').length}::${slidesRaw ? slidesRaw.length : 0}`;
  }

  function clearPrintMarpDeck() {
    state.printMarpSeq++;
    state.printMarpPromise = null;
    state.printMarpKey = '';
    document.body.classList.remove('print-has-marp-deck');
    document.querySelectorAll('.print-marp-deck').forEach(d => d.remove());
  }

  function syncRenderedMermaidFromThumbnails(deck) {
    if (!deck || !el.outlineList) return;
    const thumbStages = el.outlineList.querySelectorAll('.outline-slide-thumb-stage');
    if (!thumbStages.length) return;
    const deckItems = deck.querySelectorAll(':scope > .print-marp-slide-item');
    deckItems.forEach((item, idx) => {
      const thumbStage = thumbStages[idx];
      if (!thumbStage) return;
      const targetMermaids = item.querySelectorAll('.mermaid');
      const sourceMermaids = thumbStage.querySelectorAll('.mermaid');
      targetMermaids.forEach((mNode, mIdx) => {
        if (mNode.querySelector('svg')) return;
        const src = sourceMermaids[mIdx];
        if (src && src.querySelector('svg')) {
          mNode.innerHTML = src.innerHTML;
          mNode.setAttribute('data-processed', 'true');
        }
      });
    });
  }

  function mountPrintMarpDeck() {
    if (!state.activeMarpSlides || state.slideGrid || state.mdShowRaw) {
      clearPrintMarpDeck();
      return null;
    }
    const key = getPrintMarpKey();
    const host = getPrintMarpHost();
    const existing = host ? host.querySelector(':scope > .print-marp-deck') : null;
    if (existing && state.printMarpKey === key) {
      document.body.classList.add('print-has-marp-deck');
      return existing;
    }
    clearPrintMarpDeck();
    const { slidesRaw, filePath, meta } = state.activeMarpSlides;
    if (!slidesRaw || !slidesRaw.length || !host) return null;
    const deck = document.createElement('div');
    deck.className = 'print-marp-deck';
    slidesRaw.forEach((sRaw, idx) => {
      const item = document.createElement('div');
      item.className = 'print-marp-slide-item';
      item.appendChild(buildSlideElement(sRaw, idx, slidesRaw.length, meta || {}, filePath));
      deck.appendChild(item);
    });
    host.appendChild(deck);
    state.printMarpKey = key;
    document.body.classList.add('print-has-marp-deck');
    void deck.offsetHeight;
    return deck;
  }

  function preloadPrintMarpDeck() {
    if (!state.activeMarpSlides || state.slideGrid || state.mdShowRaw) {
      clearPrintMarpDeck();
      return null;
    }
    const deck = mountPrintMarpDeck();
    if (!deck) return null;
    const allRendered = Array.from(deck.querySelectorAll('.mermaid')).every(n => n.querySelector('svg'));
    if (state.printMarpPromise && allRendered) return state.printMarpPromise;
    const mySeq = ++state.printMarpSeq;
    state.printMarpPromise = (async () => {
      await new Promise(r => requestAnimationFrame(() => r()));
      if (mySeq !== state.printMarpSeq || !deck.isConnected) return;
      await finalizeDiagramsAndMath(deck);
    })();
    return state.printMarpPromise;
  }

  function refreshGridScalesForPrint() {
    if (!el.contentArea) return;
    el.contentArea.querySelectorAll('.slide-grid-card').forEach(c => {
      const w = c.clientWidth;
      const st = c.firstElementChild;
      if (st && w > 0) st.style.transform = `scale(${w / 960})`;
    });
  }

  function prepareForPrintSync() {
    preparePrintHeader();
    const deck = mountPrintMarpDeck();
    if (deck) syncRenderedMermaidFromThumbnails(deck);
    refreshGridScalesForPrint();
    if (state.csvPrintApi && typeof state.csvPrintApi.expandForPrint === 'function') {
      state.csvPrintApi.expandForPrint();
    }
    return deck;
  }

  function cleanupAfterPrint() {
    document.body.classList.remove('print-no-header');
    if (state.csvPrintApi && typeof state.csvPrintApi.restoreAfterPrint === 'function') {
      state.csvPrintApi.restoreAfterPrint();
    }
    requestAnimationFrame(refreshGridScalesForPrint);
  }

  async function triggerPrint() {
    if (!state.activePath && !el.contentArea?.querySelector('.md-body, .slide-stage, .slide-deck-grid, .csv-container, .json-container, .code-viewer, .panzoom-stage, .image-viewer, .vcs-diff-wrap')) return;
    const deck = prepareForPrintSync();
    if (deck) {
      if (state.printMarpPromise) {
        try { await state.printMarpPromise; } catch (_) {}
      }
      const hasUnrendered = Array.from(deck.querySelectorAll('.mermaid')).some(n => !n.querySelector('svg'));
      if (hasUnrendered) {
        await new Promise(r => requestAnimationFrame(() => r()));
        await finalizeDiagramsAndMath(deck);
      }
    }
    window.print();
  }

  window.addEventListener('beforeprint', prepareForPrintSync);
  window.addEventListener('afterprint', cleanupAfterPrint);

  if (el.openGuideBtn) {
    el.openGuideBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      closeTopbarMoreMenu();
      await openGuide();
    });
  }

  const THIRD_PARTY_LICENSES_MD = __THIRD_PARTY_LICENSES_JSON__;
  function openAboutModal() {
    if (el.aboutCopyBtn) el.aboutCopyBtn.textContent = 'Copy';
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
  function renderComparePickList() {
    if (!el.comparePickList) return;
    const q = (el.comparePickFilter ? el.comparePickFilter.value : '').trim().toLowerCase();
    const items = [];
    for (const [path, info] of state.files.entries()) {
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

  let mediaLightboxSeq = 0;
  let mediaLightboxAnimSeq = 0;
  let mediaLightboxCloseTimer = null;
  let lastMediaLightboxOrigin = null;

  function animateMediaLightboxOpen(origin) {
    const modal = el.mediaLightboxModal;
    const card = modal && modal.querySelector('.lightbox-modal-card');
    if (!modal || !card) return;
    if (prefersReducedMotion()) {
      modal.classList.remove('is-closing');
      modal.classList.add('visible', 'is-open');
      card.style.transform = '';
      card.style.opacity = '';
      card.style.transition = '';
      return;
    }
    const animId = ++mediaLightboxAnimSeq;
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
      if (animId !== mediaLightboxAnimSeq) return;
      modal.classList.add('is-open');
      card.style.transform = 'translate3d(0, 0, 0) scale(1)';
      card.style.opacity = '1';
    });
    const cleanup = () => {
      if (animId !== mediaLightboxAnimSeq) return;
      card.style.transform = '';
      card.style.opacity = '';
    };
    card.addEventListener('transitionend', cleanup, { once: true });
    setTimeout(cleanup, 340);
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
    const card = modal.querySelector('.lightbox-modal-card');
    if (!modal.classList.contains('visible') || immediate === true || prefersReducedMotion() || !card) {
      modal.classList.remove('visible', 'is-open', 'is-closing');
      if (card) {
        card.style.transform = '';
        card.style.opacity = '';
        card.style.transition = '';
      }
      if (el.mediaLightboxStage) el.mediaLightboxStage.innerHTML = '';
      if (el.mediaLightboxControls) el.mediaLightboxControls.innerHTML = '';
      lastMediaLightboxOrigin = null;
      return;
    }
    const closeSeq = mediaLightboxSeq;
    const rect = card.getBoundingClientRect();
    let dx = 0;
    let dy = 12;
    let endScale = 0.92;
    if (lastMediaLightboxOrigin && rect.width > 0 && rect.height > 0) {
      dx = lastMediaLightboxOrigin.x - (rect.left + rect.width / 2);
      dy = lastMediaLightboxOrigin.y - (rect.top + rect.height / 2);
      endScale = 0.16;
    }
    modal.classList.remove('is-open');
    modal.classList.add('is-closing');
    card.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${endScale})`;
    card.style.opacity = '0';
    const finishClose = () => {
      if (closeSeq !== mediaLightboxSeq) return;
      mediaLightboxCloseTimer = null;
      modal.classList.remove('visible', 'is-open', 'is-closing');
      card.style.transform = '';
      card.style.opacity = '';
      card.style.transition = '';
      if (el.mediaLightboxStage) el.mediaLightboxStage.innerHTML = '';
      if (el.mediaLightboxControls) el.mediaLightboxControls.innerHTML = '';
      lastMediaLightboxOrigin = null;
    };
    card.addEventListener('transitionend', finishClose, { once: true });
    mediaLightboxCloseTimer = setTimeout(finishClose, 220);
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
        el.aboutCopyBtn.textContent = 'Copied!';
        setTimeout(() => { el.aboutCopyBtn.textContent = 'Copy'; }, 1500);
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

  if (el.subbarMoreBtn) {
    el.subbarMoreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeFileDropdown();
      closeTopbarMoreMenu();
      el.subbarMoreMenu.classList.toggle('visible');
    });
  }

  el.fileMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeSubbarMoreMenu();
    closeTopbarMoreMenu();
    renderRecentMenu();
    el.fileDropdownMenu.classList.toggle('visible');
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
    else checkAutoReload();
  });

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
            await checkAutoReload();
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
            await checkAutoReload();
          }
        }
      } catch (err) {
        console.warn('Permission re-grant failed:', err);
      }
    });
  }

  async function checkAutoReload() {
    if (!state.autoReload) { setPermRegrantVisible(false); return; }
    if (state.autoReloadRunning || document.hidden) return;
    if (!state.dirHandle && state.fileHandles.size === 0) { setPermRegrantVisible(false); return; }
    state.autoReloadRunning = true;
    try {
      if (state.dirHandle) {
        const perm = await state.dirHandle.queryPermission({ mode: 'read' });
        if (perm !== 'granted') { setPermRegrantVisible(true); return; }
        setPermRegrantVisible(false);
        const collected = await collectDirHandleFiles(state.dirHandle);
        const nextMap = new Map();
        const gitignoreRaw = [];
        for (const { rel, file } of collected) {
          const norm = rel.replace(/\\/g, '/').replace(/^\.\//, '').normalize('NFC');
          if (norm === '.gitignore' || norm.endsWith('/.gitignore')) {
            gitignoreRaw.push({ norm, file });
          }
          const ext = getExt(norm);
          if (!SUPPORTED_EXTS.has(ext)) continue;
          nextMap.set(norm, { file, ext });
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
            if (nextInfo.ext === 'css') cssUpdated = true;
          } else if (prev.file.lastModified !== nextInfo.file.lastModified || prev.file.size !== nextInfo.file.size) {
            updatedPaths.push(norm);
            if (IMG_EXTS.has(nextInfo.ext)) imgUpdated = true;
            if (nextInfo.ext === 'css') cssUpdated = true;
          }
        }
        if (!treeChanged && updatedPaths.length === 0) return;

        const rebuilt = new Map();
        const sortedKeys = Array.from(nextMap.keys()).sort((a, b) => a.localeCompare(b, 'ja'));
        for (const norm of sortedKeys) {
          const { file, ext } = nextMap.get(norm);
          const prev = state.files.get(norm);
          const unchanged = prev && prev.file.lastModified === file.lastModified && prev.file.size === file.size;
          const isMarp = unchanged ? prev.isMarp : ((ext === 'md' || ext === 'markdown') ? await detectMarpFile(file) : false);
          if (prev && prev.isMarp !== isMarp) treeChanged = true;
          rebuilt.set(norm, { file, ext, isMarp });
          if (IMG_EXTS.has(ext) && !unchanged) {
            const oldUrl = state.blobUrls.get(norm);
            if (oldUrl) URL.revokeObjectURL(oldUrl);
            state.blobUrls.set(norm, URL.createObjectURL(file));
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
            const ext = getExt(norm);
            const isMarp = (ext === 'md' || ext === 'markdown') ? await detectMarpFile(file) : false;
            state.files.set(norm, { file, ext, isMarp });
            if (IMG_EXTS.has(ext)) {
              const oldUrl = state.blobUrls.get(norm);
              if (oldUrl) URL.revokeObjectURL(oldUrl);
              state.blobUrls.set(norm, URL.createObjectURL(file));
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

  setInterval(checkAutoReload, 2500);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && state.autoReload) checkAutoReload();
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

  function closeFileModal() {
    el.openFileModal.classList.remove('visible');
    el.modalDropzone.classList.remove('dragover');
  }

  el.openFilesBtn.addEventListener('click', () => {
    closeFileDropdown();
    el.openFileModal.classList.add('visible');
  });

  el.modalCancelBtn.addEventListener('click', closeFileModal);

  el.modalSelectBtn.addEventListener('click', async () => {
    closeFileModal();
    if (window.showOpenFilePicker) {
      try {
        const handles = await window.showOpenFilePicker({ multiple: true });
        if (handles && handles.length) {
          const entries = [];
          for (const h of handles) {
            const f = await h.getFile();
            entries.push({ rel: f.name, file: f, handle: h });
            await recordRecentItem({ key: `file:${f.name}`, type: 'file', name: f.name, path: f.name, ext: getExt(f.name) }, h);
          }
          el.sidebar.classList.add('collapsed');
          loadFileEntries(entries, false);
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
    if (e.key === 'Escape') {
      const csvColMenuEl = document.getElementById('csvColMenu');
      const hadOpenUi =
        el.openFileModal.classList.contains('visible') ||
        el.cellDetailModal.classList.contains('visible') ||
        (el.guidePromptModal && el.guidePromptModal.classList.contains('visible')) ||
        (el.guideErrorModal && el.guideErrorModal.classList.contains('visible')) ||
        (el.aboutModal && el.aboutModal.classList.contains('visible')) ||
        (el.licensesModal && el.licensesModal.classList.contains('visible')) ||
        (el.comparePickModal && el.comparePickModal.classList.contains('visible')) ||
        (el.mediaLightboxModal && el.mediaLightboxModal.classList.contains('visible')) ||
        (el.presPreviewModal && el.presPreviewModal.classList.contains('visible')) ||
        (el.folderSearchModal && el.folderSearchModal.classList.contains('visible')) ||
        el.fileDropdownMenu.classList.contains('visible') ||
        (el.topbarMoreMenu && el.topbarMoreMenu.classList.contains('visible')) ||
        (el.subbarMoreMenu && el.subbarMoreMenu.classList.contains('visible')) ||
        (csvColMenuEl && csvColMenuEl.classList.contains('visible'));
      if (el.openFileModal.classList.contains('visible')) closeFileModal();
      if (el.cellDetailModal.classList.contains('visible')) closeCellModal();
      if (el.guidePromptModal && el.guidePromptModal.classList.contains('visible')) closeGuidePromptModal();
      if (el.guideErrorModal && el.guideErrorModal.classList.contains('visible')) closeGuideErrorModal();
      if (el.aboutModal && el.aboutModal.classList.contains('visible')) closeAboutModal();
      if (el.licensesModal && el.licensesModal.classList.contains('visible')) closeLicensesModal();
      if (el.comparePickModal && el.comparePickModal.classList.contains('visible')) closeComparePickModal();
      if (el.mediaLightboxModal && el.mediaLightboxModal.classList.contains('visible')) closeMediaLightbox();
      if (el.presPreviewModal && el.presPreviewModal.classList.contains('visible')) closePresPreviewModal();
      if (el.folderSearchModal && el.folderSearchModal.classList.contains('visible')) closeFolderSearchModal();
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
    closeFileModal();
    dragCounter = 0;
    el.dropOverlay.classList.remove('visible');
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length) {
      el.sidebar.classList.add('collapsed');
      for (const f of files) {
        recordRecentItem({ key: `file:${f.name}`, type: 'file', name: f.name, path: f.name, ext: getExt(f.name) }, f);
      }
      loadFileEntries(files.map(f => ({ rel: f.name, file: f })), false);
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

  el.filesInput.addEventListener('change', (e) => {
    const entries = Array.from(e.target.files).map(f => ({ rel: f.name, file: f }));
    if (entries.length) {
      el.sidebar.classList.add('collapsed');
      for (const ent of entries) {
        recordRecentItem({ key: `file:${ent.file.name}`, type: 'file', name: ent.file.name, path: ent.file.name, ext: getExt(ent.file.name) }, ent.file);
      }
      loadFileEntries(entries, false);
    }
    e.target.value = '';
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
  });
  window.addEventListener('drop', async (e) => {
    if (!hasDragFiles(e)) return;
    e.preventDefault();
    dragCounter = 0;
    el.dropOverlay.classList.remove('visible');
    const items = Array.from(e.dataTransfer.items || []);
    const collected = [];
    async function traverseEntry(entry, prefix) {
      if (entry.isFile) {
        const f = await new Promise(res => entry.file(res));
        collected.push({ rel: prefix ? `${prefix}/${entry.name}` : entry.name, file: f });
      } else if (entry.isDirectory && !entry.name.startsWith('.git') && entry.name !== '.jj' && entry.name !== 'node_modules') {
        const reader = entry.createReader();
        const readAll = async () => {
          const batch = await new Promise(res => reader.readEntries(res));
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
    if (entries.length) {
      for (const ent of entries) {
        await traverseEntry(ent, '');
      }
      const filesOnly = entries.every(ent => ent.isFile);
      if (filesOnly) {
        el.sidebar.classList.add('collapsed');
      } else {
        const dirEnt = entries.find(ent => ent.isDirectory);
        state.rootFolderName = dirEnt ? dirEnt.name : 'フォルダ';
        el.sidebar.classList.remove('collapsed');
      }
      loadFileEntries(collected, false);
    } else if (e.dataTransfer.files?.length) {
      el.sidebar.classList.add('collapsed');
      loadFileEntries(Array.from(e.dataTransfer.files).map(f => ({ rel: f.name, file: f })), false);
    }
  });

  function getExt(name) {
    const m = name.toLowerCase().match(/\.([a-z0-9]+)$/);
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

  const CODE_EXTS = new Set(['txt','log','html','htm','xml','css','scss','less','js','mjs','cjs','ts','tsx','jsx','py','rb','go','rs','java','kt','c','cpp','h','hpp','cs','php','sh','bash','zsh','ps1','bat','cmd','sql','yaml','yml','toml','ini','conf','env','diff','patch','dockerfile','makefile']);
  const SUPPORTED_EXTS = new Set(['md', 'markdown', 'mmd', 'mermaid', 'csv', 'tsv', 'json', 'jsonl', 'pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif', 'bmp', 'ico', ...CODE_EXTS]);
  const IMG_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif', 'bmp', 'ico']);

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
        resetVcsState();
      }
    }
    let firstViewable = null;

    entries.sort((a, b) => a.rel.localeCompare(b.rel, 'ja'));
    const gitignoreRaw = [];
    for (const { rel, file, handle } of entries) {
      const norm = rel.replace(/\\/g, '/').replace(/^\.\//, '').normalize('NFC');
      if (norm === '.gitignore' || norm.endsWith('/.gitignore')) {
        gitignoreRaw.push({ norm, file });
      }
      const ext = getExt(norm);
      if (!SUPPORTED_EXTS.has(ext)) continue;
      const isMarp = (ext === 'md' || ext === 'markdown') ? await detectMarpFile(file) : false;
      state.files.set(norm, { file, ext, isMarp });
      if (handle) state.fileHandles.set(norm, handle);
      if (IMG_EXTS.has(ext)) {
        const url = URL.createObjectURL(file);
        state.blobUrls.set(norm, url);
      }
      if (!firstViewable && !IMG_EXTS.has(ext)) firstViewable = norm;
    }
    state.gitignoreMap = await buildGitignoreMap(gitignoreRaw);
    if (!firstViewable && entries.length) {
      firstViewable = Array.from(state.files.keys())[0];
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

  function getFileIcon(ext, isMarp = false, isPkg = false) {
    if (isPkg) return '📚';
    if (isMarp || ext === 'marp') return '🎞️';
    if (ext === 'md' || ext === 'markdown') return '📝';
    if (ext === 'mmd' || ext === 'mermaid') return '🔀';
    if (ext === 'csv' || ext === 'tsv') return '📊';
    if (ext === 'json' || ext === 'jsonl') return '🧩';
    if (['png','jpg','jpeg','gif','webp','svg','avif','bmp','ico'].includes(ext)) return '🖼️';
    if (ext === 'html' || ext === 'htm') return '🌐';
    if (['css','scss','less'].includes(ext)) return '🎨';
    if (ext === 'pdf') return '📕';
    if (['txt','log','ini','conf','env'].includes(ext)) return '📄';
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
      node.files.push({ name: fname, path, ext: info.ext, isMarp: !!info.isMarp, isPkg: fname.toLowerCase() === 'datapackage.json' });
    }

    function renderNode(node, depth) {
      const sortedFiles = [...node.files].sort((a, b) => a.name.localeCompare(b.name, 'ja'));
      for (const f of sortedFiles) {
        const row = document.createElement('div');
        const isRightCmp = f.path === state.compareRightPath;
        row.className = 'tree-row' + (f.path === state.activePath ? ' active' : '') + (isRightCmp ? ' compare-right' : '') + (f.path === state.selectedTreePath ? ' focused' : '');
        row.dataset.path = f.path;
        row.style.paddingLeft = `${depth * 14 + 22}px`;
        const labelExt = f.isPkg ? 'PKG' : (f.isMarp ? 'MARP' : f.ext);
        row.innerHTML = `
          <div class="tree-label">
            <span class="tree-icon">${getFileIcon(f.ext, f.isMarp, f.isPkg)}</span>
            <span class="tree-name" title="${escapeHtml(f.path)}">${escapeHtml(f.name)}</span>
          </div>
          <button type="button" class="tree-compare-btn${isRightCmp ? ' active' : ''}" title="${isRightCmp ? '右ペインを閉じる' : '右に並べて表示'}" aria-label="右に並べて表示">◫</button>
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
        const row = document.createElement('div');
        row.className = 'tree-row folder';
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
    if (state.blobUrls.has(resolved)) return state.blobUrls.get(resolved);
    // Fallback: match by suffix / basename
    const cleanSuffix = clean.replace(/^\.\//, '');
    for (const [k, v] of state.blobUrls.entries()) {
      if (k === cleanSuffix || k.endsWith('/' + cleanSuffix)) return v;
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

  function updateFileMeta(fileSize, text = null, dimensions = null) {
    if (!el.currentFileMeta) return;
    const size = Number(fileSize || 0);
    const bytesStr = `${size.toLocaleString()} B`;
    const sizeStr = formatBytesHuman(size);
    const activeFile = state.activePath ? state.files.get(state.activePath)?.file : null;
    const mtime = activeFile && activeFile.lastModified ? formatModifiedTime(activeFile.lastModified, false) : '';
    const mtimeFull = activeFile && activeFile.lastModified ? formatModifiedTime(activeFile.lastModified, true) : '';
    const parts = [];
    if (mtime) parts.push(mtime);
    if (typeof text === 'string') {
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
    zoomOutBtn.textContent = '➖';
    zoomOutBtn.title = '縮小';

    const zoomLabel = document.createElement('span');
    zoomLabel.className = 'panzoom-zoom-label panzoom-sub-btn';

    const zoomInBtn = document.createElement('button');
    zoomInBtn.className = 'panzoom-sub-btn';
    zoomInBtn.textContent = '➕';
    zoomInBtn.title = '拡大';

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
    el.findCount.textContent = `${cur} / ${total}`;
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

  function focusCurrentFindMatch() {
    if (state.csvFindApi) {
      const match = state.findMatches[state.findIndex];
      if (match) state.csvFindApi.jumpToMatch(match);
      updateFindCountDisplay();
      return;
    }
    el.contentArea.querySelectorAll('mark.find-hl.current, .find-diagram-hit.current, .svg-find-hit.current, .svg-find-bg.current').forEach(m => m.classList.remove('current'));
    const cur = state.findMatches[state.findIndex];
    if (cur && cur.isConnected) {
      cur.classList.add('current');
      if (cur.previousElementSibling && cur.previousElementSibling.classList.contains('svg-find-bg')) {
        cur.previousElementSibling.classList.add('current');
      }
      cur.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    }
    updateFindCountDisplay();
  }

  function runDocumentFind(keepIndex = false) {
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
    state.findQuery = '';
    el.findInput.value = '';
    clearFindHighlights();
    if (state.csvFindApi) state.csvFindApi.redraw();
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
    el.findInput.addEventListener('compositionstart', () => { findComposing = true; });
    el.findInput.addEventListener('compositionend', (e) => {
      findComposing = false;
      state.findQuery = e.target.value;
      runDocumentFind(false);
    });
    el.findInput.addEventListener('input', (e) => {
      if (findComposing || e.isComposing) return;
      state.findQuery = e.target.value;
      runDocumentFind(false);
    });
    el.findInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        stepDocumentFind(e.shiftKey ? -1 : 1);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (state.findQuery) clearFindInput();
        else el.findInput.blur();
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

  async function openFile(path, options = {}) {
    const isVirtual = !!options.virtualFile;
    const preserve = !!options.preserveViewState;
    const prevContentScroll = preserve ? el.contentArea.scrollTop : 0;
    const prevCsvWrap = preserve ? document.getElementById('csvTableWrap') : null;
    const prevCsvScroll = prevCsvWrap ? prevCsvWrap.scrollTop : 0;
    const restoreScroll = () => {
      if (!preserve) return;
      requestAnimationFrame(() => {
        el.contentArea.scrollTop = prevContentScroll;
        const cw = document.getElementById('csvTableWrap');
        if (cw && prevCsvScroll) cw.scrollTop = prevCsvScroll;
      });
    };

    const seq = ++state.openSeq;
    if (!preserve && !isVirtual && !options.skipHistory && !options.replaceHistory && !options.skipPreSaveScroll) {
      saveScrollStateToHistory();
    }
    state.activePath = path;
    state.selectedTreePath = path;
    if (!isVirtual) {
      try { localStorage.setItem('mv_last_file', path); } catch (_) {}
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
      state.slideIndex = typeof options.restoreSlideIndex === 'number' ? options.restoreSlideIndex : 0;
      state.slideGrid = typeof options.restoreSlideGrid === 'boolean' ? options.restoreSlideGrid : !!state.slideGrid;
      state.csvPage = 0;
      state.csvSortCol = null;
      state.csvSearch = '';
      state.csvSearchCols = null;
      state.csvColWidths = null;
      state.csvHasHeader = true;
      state.csvShowRaw = !!state.showRawPref;
      state.jsonRaw = !!state.showRawPref;
      state.findQuery = '';
      if (el.findInput) el.findInput.value = '';
    }
    const flScroll = preserve ? el.fileList.scrollTop : null;
    renderFileList();
    if (flScroll !== null) el.fileList.scrollTop = flScroll;

    let info = state.files.get(path);
    if (isVirtual) {
      const ext = getExt(path);
      const isMarp = (ext === 'md' || ext === 'markdown') ? await detectMarpFile(options.virtualFile) : false;
      info = { file: options.virtualFile, ext, isMarp };
    }
    if (!info) return;
    if (state.vcsOpen && !isVirtual && !preserve) {
      renderVcsDock();
    }
    state.csvFindApi = null;
    state.csvPrintApi = null;
    clearPrintMarpDeck();
    state.activeMarpSlides = null;
    state.activeSlideTitle = '';
    if (!preserve) {
      state.presAnnotations.clear();
    }
    if (!preserve) hideMarpNotesUI();
    clearFindHighlights();
    if (state.presentationMode && info.ext !== 'md' && info.ext !== 'markdown') {
      state.presentationMode = false;
      state.fileViewMode = true;
      try {
        localStorage.setItem('mv_presentation_mode', 'false');
        localStorage.setItem('mv_file_view_mode', 'true');
      } catch (_) {}
    }
    updateScrollTopBtn();
    el.subbar.style.display = 'flex';
    applyPresentationMode();
    applyFileViewMode();
    el.currentTypeBadge.textContent = info.ext.toUpperCase();
    updateFileMeta(info.file.size, null);
    resetSubbarAll();
    clearOutline();
    state.activeDocPrintHeader = true;
    if (state.customStyleEl) { state.customStyleEl.remove(); state.customStyleEl = null; }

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
      const url = (!isVirtual && state.blobUrls.get(path)) || URL.createObjectURL(info.file);
      renderImagePanZoom(url, path, info.file.size, null);
      maybeMountRightCompare();
      return;
    }
    if (info.ext === 'svg') {
      const text = await info.file.text();
      if (seq !== state.openSeq) return;
      updateFileMeta(info.file.size, text);
      const url = state.blobUrls.get(path) || URL.createObjectURL(info.file);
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
      let url = state.blobUrls.get(path);
      if (!url) {
        url = URL.createObjectURL(info.file);
        state.blobUrls.set(path, url);
      }
      el.contentArea.innerHTML = `<iframe class="pdf-viewer-frame" src="${url}" title="${escapeHtml(path)}"></iframe>`;
      maybeMountRightCompare();
      return;
    }

    const applyHistoryScroll = () => {
      if (preserve || typeof options.restoreScrollTop !== 'number') return false;
      const targetTop = options.restoreScrollTop;
      const targetCsvTop = typeof options.restoreCsvScrollTop === 'number' ? options.restoreCsvScrollTop : 0;
      const applyPos = () => {
        if (seq !== state.openSeq) return;
        el.contentArea.scrollTop = targetTop;
        const cw = document.getElementById('csvTableWrap');
        if (cw && targetCsvTop) cw.scrollTop = targetCsvTop;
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

    const text = await info.file.text();
    if (seq !== state.openSeq) return;
    updateFileMeta(info.file.size, text);
    if (path.toLowerCase().endsWith('datapackage.json')) {
      setFindEnabled(true);
      await renderDataPackageView(text, path);
    } else if (info.ext === 'json' || info.ext === 'jsonl') {
      setFindEnabled(true);
      renderJsonView(text, info.ext === 'jsonl');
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

  function protectMathAndMermaid(mdText) {
    const mathTokens = [];
    // Protect fenced code blocks first so $ inside code isn't treated as math
    const codeTokens = [];
    let tmp = mdText.replace(/```[\s\S]*?```/g, (m) => {
      const id = `@@CODE_${codeTokens.length}@@`;
      codeTokens.push(m);
      return id;
    });
    tmp = tmp.replace(/`[^`\n]+`/g, (m) => {
      const id = `@@CODE_${codeTokens.length}@@`;
      codeTokens.push(m);
      return id;
    });
    // Protect display math $$...$$
    tmp = tmp.replace(/\$\$([\s\S]+?)\$\$/g, (m) => {
      const id = `@@MATH_${mathTokens.length}@@`;
      mathTokens.push(m);
      return id;
    });
    // Protect inline math $...$
    tmp = tmp.replace(/\$([^\n$]+?)\$/g, (m) => {
      const id = `@@MATH_${mathTokens.length}@@`;
      mathTokens.push(m);
      return id;
    });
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

  function scopeDocumentCss(cssText, scopeSelector = '.md-body') {
    if (!cssText) return '';
    if (cssText.includes(scopeSelector)) return cssText;
    const normalized = cssText.replace(/(^|[,}\s])(html|body|:root)(?=[\s,{:.\[#])/gi, '$1:scope');
    return `@scope (${scopeSelector}) {\n${normalized}\n}`;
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
      return origCode(code, infostring, escaped);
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
      return `<img src="${escapeHtml(resolved)}" alt="${escapeHtml(alt)}" style="${style}">`;
    };
    let html = marked.parse(text, { renderer, gfm: true, breaks: false });
    html = enhanceRenderedMarkdownHtml(html);
    html = html.replace(/@@MATH_(\d+)@@/g, (_, i) => escapeHtml(mathTokens[Number(i)]));
    return html;
  }

  let mermaidRenderQueue = Promise.resolve();

  function runMermaidSerialized(nodes) {
    const list = Array.from(nodes || []);
    if (!list.length) return Promise.resolve();
    const task = async () => {
      const pending = list.filter(n => n.isConnected && !n.querySelector('svg'));
      if (!pending.length) return;
      try {
        await mermaid.run({ nodes: pending });
      } catch (err) {
        console.warn('Mermaid batch render warning:', err);
      }
      const remaining = pending.filter(n => n.isConnected && !n.querySelector('svg'));
      for (const node of remaining) {
        node.removeAttribute('data-processed');
        try {
          await mermaid.run({ nodes: [node] });
        } catch (err) {
          console.warn('Mermaid node render warning:', err);
        }
      }
    };
    mermaidRenderQueue = mermaidRenderQueue.then(task, task);
    return mermaidRenderQueue;
  }

  async function finalizeDiagramsAndMath(container) {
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
        if (!block.closest('.mermaid')) {
          try { hljs.highlightElement(block); } catch (_) {}
        }
      });
    }
    const mermaidNodes = container.querySelectorAll('.mermaid');
    if (mermaidNodes.length) {
      mermaidNodes.forEach(m => {
        const wrap = m.closest('.mermaid-wrap');
        if (wrap && !wrap.dataset.raw && !m.querySelector('svg')) {
          wrap.dataset.raw = m.textContent || '';
        }
      });
      await runMermaidSerialized(mermaidNodes);
    }
    if (window.MathJax && MathJax.typesetPromise) {
      try {
        await MathJax.typesetPromise([container]);
      } catch (err) {
        console.warn('MathJax render warning:', err);
      }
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

  function scrollToHeadingAnchor(rawHash) {
    let hash = '';
    try { hash = decodeURIComponent(rawHash || '').trim(); } catch (_) { hash = (rawHash || '').trim(); }
    if (!hash) return;
    const targetSlug = slugifyHeading(hash);
    const targetCompact = targetSlug.replace(/-/g, '');
    const candidates = el.contentArea.querySelectorAll('[id], .md-body h1, .md-body h2, .md-body h3, .md-body h4, .md-body h5, .md-body h6, .marp-inner h1, .marp-inner h2, .marp-inner h3');
    for (const node of candidates) {
      const txt = (node.textContent || '').trim();
      const nodeSlug = slugifyHeading(txt);
      if (node.id === hash || txt === hash || (targetSlug && nodeSlug === targetSlug) || (targetCompact && nodeSlug.replace(/-/g, '') === targetCompact)) {
        node.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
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

  function animatePresPreviewOpen(origin) {
    const modal = el.presPreviewModal;
    const card = modal && modal.querySelector('.pres-preview-card');
    if (!modal || !card) return;
    if (prefersReducedMotion()) {
      modal.classList.remove('is-closing');
      modal.classList.add('visible', 'is-open');
      card.style.transform = '';
      card.style.opacity = '';
      card.style.transition = '';
      return;
    }
    const animId = ++presPreviewAnimSeq;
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
      if (animId !== presPreviewAnimSeq) return;
      modal.classList.add('is-open');
      card.style.transform = 'translate3d(0, 0, 0) scale(1)';
      card.style.opacity = '1';
    });
    const cleanup = () => {
      if (animId !== presPreviewAnimSeq) return;
      card.style.transform = '';
      card.style.opacity = '';
    };
    card.addEventListener('transitionend', cleanup, { once: true });
    setTimeout(cleanup, 340);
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
    const modal = el.presPreviewModal;
    const card = modal && modal.querySelector('.pres-preview-card');
    if (!modal || !modal.classList.contains('visible') || immediate === true || prefersReducedMotion() || !card) {
      clearPresPreviewResources();
      if (modal) modal.classList.remove('visible', 'is-open', 'is-closing');
      if (card) {
        card.style.transform = '';
        card.style.opacity = '';
        card.style.transition = '';
      }
      if (el.presPreviewBody) el.presPreviewBody.innerHTML = '';
      presPreviewTarget = null;
      lastPresPreviewOrigin = null;
      return;
    }
    const closeSeq = presPreviewSeq;
    const rect = card.getBoundingClientRect();
    let dx = 0;
    let dy = 12;
    let endScale = 0.92;
    if (lastPresPreviewOrigin && rect.width > 0 && rect.height > 0) {
      dx = lastPresPreviewOrigin.x - (rect.left + rect.width / 2);
      dy = lastPresPreviewOrigin.y - (rect.top + rect.height / 2);
      endScale = 0.16;
    }
    modal.classList.remove('is-open');
    modal.classList.add('is-closing');
    card.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${endScale})`;
    card.style.opacity = '0';
    const finishClose = () => {
      if (closeSeq !== presPreviewSeq) return;
      presPreviewCloseTimer = null;
      clearPresPreviewResources();
      modal.classList.remove('visible', 'is-open', 'is-closing');
      card.style.transform = '';
      card.style.opacity = '';
      card.style.transition = '';
      if (el.presPreviewBody) el.presPreviewBody.innerHTML = '';
      presPreviewTarget = null;
      lastPresPreviewOrigin = null;
    };
    card.addEventListener('transitionend', finishClose, { once: true });
    presPreviewCloseTimer = setTimeout(finishClose, 220);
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
    if (el.presPreviewPath) el.presPreviewPath.textContent = anchor ? `${filePath}#${anchor}` : filePath;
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
        let url = state.blobUrls.get(filePath);
        if (!url) {
          url = URL.createObjectURL(info.file);
          state.blobUrls.set(filePath, url);
        }
        el.presPreviewBody.innerHTML = `<img class="pres-preview-media" src="${url}" alt="${escapeHtml(fname)}">`;
        return;
      }
      if (info.ext === 'pdf') {
        let url = state.blobUrls.get(filePath);
        if (!url) {
          url = URL.createObjectURL(info.file);
          state.blobUrls.set(filePath, url);
        }
        el.presPreviewBody.innerHTML = `<iframe class="pres-preview-pdf" src="${url}" title="${escapeHtml(fname)}"></iframe>`;
        return;
      }
      if (info.ext === 'csv' || info.ext === 'tsv') {
        const buf = await info.file.arrayBuffer();
        if (seq !== presPreviewSeq) return;
        const decoder = new TextDecoder(state.csvEncoding || 'utf-8');
        const text = decoder.decode(buf);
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
            presPreviewStyleEl.textContent = combinedCss;
            document.head.appendChild(presPreviewStyleEl);
          }
          const slidesRaw = splitMarpSlides(body);
          if (el.presPreviewBadge) el.presPreviewBadge.textContent = `MARP (${slidesRaw.length}枚)`;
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
          const updateGridScales = () => {
            grid.querySelectorAll('.slide-grid-card').forEach(c => {
              const w = c.clientWidth;
              const st = c.firstElementChild;
              if (st && w > 0) st.style.transform = `scale(${w / 960})`;
            });
          };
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
              const targetEl = grid.querySelector(`[id="${CSS.escape(decodedAnchor)}"]`) || grid.querySelector(`[id="${CSS.escape(anchor)}"]`);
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
          const targetEl = el.presPreviewBody.querySelector(`[id="${CSS.escape(decodedAnchor)}"]`) || el.presPreviewBody.querySelector(`[id="${CSS.escape(anchor)}"]`);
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
          if (info.ext && hljs.getLanguage(info.ext)) {
            codeHtml = hljs.highlight(displayText, { language: info.ext }).value;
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
      if (!a) return;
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
    const rawEntries = overrideRawLinks || Array.from(el.contentArea.querySelectorAll('.md-body a[href], .marp-inner a[href]')).map(a => ({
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
      const key = `${href}\0${label}`;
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

  async function renderMarkdownFile(rawText, filePath, initialAnchor = '') {
    const { meta, body } = parseFrontmatter(rawText);
    const useSlide = (meta.marp === 'true');
    state.activeDocPrintHeader = !(meta.print_header === 'false' || meta['print-header'] === 'false');

    let combinedCss = '';
    if (!state.mdShowRaw && useSlide && meta.theme) {
      combinedCss += await loadMarpThemeCss(meta.theme, filePath);
      if (state.activePath !== filePath) return;
    }
    if (!state.mdShowRaw && meta.css) {
      const docCss = await loadDocumentCssFiles(meta.css, filePath);
      if (state.activePath !== filePath) return;
      if (docCss) {
        combinedCss += (combinedCss ? '\n' : '') + (useSlide ? docCss : scopeDocumentCss(docCss, '.md-body'));
      }
    }
    if (!state.mdShowRaw && meta.style) {
      const inlineStyle = useSlide ? meta.style : scopeDocumentCss(meta.style, '.md-body');
      combinedCss += (combinedCss ? '\n' : '') + inlineStyle;
    }

    const canReuseSingleSlideUi = !!(
      useSlide &&
      !state.mdShowRaw &&
      !state.slideGrid &&
      state.activeMarpSlides &&
      state.activeMarpSlides.filePath === filePath &&
      state.activeMarpSlides.rawText === rawText &&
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
      clearOutline();
      state.activeMarpSlides = null;
    }
    updateScrollTopBtn();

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
      el.currentTypeBadge.textContent = useSlide ? 'MARP (RAW)' : 'MD (RAW)';
      renderCodeView(rawText, 'md', false);
      restoreOrMountCompareRightPane();
      return;
    }
    el.currentTypeBadge.textContent = useSlide ? 'MARP' : 'MD';

    if (!useSlide) {
      clearPrintMarpDeck();
      hideMarpNotesUI();
      const html = renderMdToHtml(body, filePath);
      el.contentArea.innerHTML = `<div class="md-body">${html}</div>`;
      await finalizeDiagramsAndMath(el.contentArea);
      buildMarkdownOutline();
      syncPresCanvas();
      if (state.splitCompare) wrapCompareWithRaw(rawText, 'md');
      restoreOrMountCompareRightPane();
      return;
    }

    // Split slides by --- outside code fences
    const slidesRaw = splitMarpSlides(body);
    if (initialAnchor) {
      const anchorIdx = findMarpSlideIndexForAnchor(slidesRaw, initialAnchor);
      if (anchorIdx >= 0) state.slideIndex = anchorIdx;
    }
    state.activeMarpSlides = { slidesRaw, rawText, filePath, meta };
    el.currentTypeBadge.textContent = `MARP (${slidesRaw.length}枚)`;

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
        stage.appendChild(buildSlideElement(sRaw, idx, slidesRaw.length, meta, filePath));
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
      el.contentArea.innerHTML = '';
      el.contentArea.appendChild(grid);
      const updateGridScales = () => {
        grid.querySelectorAll('.slide-grid-card').forEach(c => {
          const w = c.clientWidth;
          const st = c.firstElementChild;
          if (st && w > 0) st.style.transform = `scale(${w / 960})`;
        });
      };
      if (window.ResizeObserver) {
        new ResizeObserver(updateGridScales).observe(grid);
      }
      buildMarpOutline(slidesRaw, rawText, filePath, grid, meta);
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
      lastBtn.textContent = '最後 ⏭';
      lastBtn.title = '最終スライドへ (End)';
      lastBtn.disabled = state.slideIndex >= slidesRaw.length - 1;
      lastBtn.onclick = () => { state.slideIndex = slidesRaw.length - 1; renderMarkdownFile(rawText, filePath); };

      controls.append(firstBtn, prevBtn, counter, nextBtn, lastBtn);
      const slideEl = buildSlideElement(slidesRaw[state.slideIndex], state.slideIndex, slidesRaw.length, meta, filePath);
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
        buildMarpOutline(slidesRaw, rawText, filePath, null, meta);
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

  // Scroll-to-top floating button for Markdown
  function updateScrollTopBtn() {
    if (!el.scrollTopBtn) return;
    const info = state.activePath ? state.files.get(state.activePath) : null;
    const isMdScrollable = !!(info && (info.ext === 'md' || info.ext === 'markdown') && (!state.activeMarpSlides || state.slideGrid) && !state.mdShowRaw);
    const show = isMdScrollable && el.contentArea.scrollTop > 240;
    el.scrollTopBtn.classList.toggle('visible', show);
  }
  el.contentArea.addEventListener('scroll', updateScrollTopBtn, { passive: true });
  if (el.scrollTopBtn) {
    el.scrollTopBtn.addEventListener('click', () => {
      el.contentArea.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  // --- Mermaid Standalone ---
  async function renderMermaidStandalone(text) {
    const fileSize = state.files.get(state.activePath)?.file?.size || 0;
    resetSubbarAll();
    addCompareAndRawMenuItems({
      isRaw: state.mmdShowRaw,
      onRedraw: () => renderMermaidStandalone(text)
    });

    if (state.mmdShowRaw) {
      setFindEnabled(true);
      el.currentTypeBadge.textContent = 'MMD (RAW)';
      updateFileMeta(fileSize, text, null);
      renderCodeView(text, 'mmd', false);
      if (state.findEnabled && state.findQuery) runDocumentFind(false);
      restoreOrMountCompareRightPane();
      return;
    }
    setFindEnabled(state.splitCompare);
    el.currentTypeBadge.textContent = 'MMD';
    el.contentArea.innerHTML = `<div class="panzoom-stage" id="pzMmdStage"><div class="panzoom-target mermaid-panzoom" id="pzMmdTarget"><div class="mermaid">${escapeHtml(text)}</div></div></div>`;
    await finalizeDiagramsAndMath(el.contentArea);
    if (state.splitCompare) wrapCompareWithRaw(text, 'mmd');
    const stageEl = document.getElementById('pzMmdStage');
    const targetEl = document.getElementById('pzMmdTarget');
    const svgEl = targetEl ? targetEl.querySelector('svg') : null;
    if (stageEl && targetEl && svgEl) {
      const vb = svgEl.viewBox && svgEl.viewBox.baseVal;
      const rect = svgEl.getBoundingClientRect();
      const w = (vb && vb.width > 0) ? vb.width : (rect.width || 600);
      const h = (vb && vb.height > 0) ? vb.height : (rect.height || 400);
      svgEl.style.maxWidth = 'none';
      svgEl.setAttribute('width', String(w));
      svgEl.setAttribute('height', String(h));
      updateFileMeta(fileSize, text, { width: w, height: h });
      initPanZoomStage(stageEl, targetEl, w + 32, h + 32);
    }
    restoreOrMountCompareRightPane();
  }

  // --- CSV / TSV Viewer ---
  let currentCsvData = { allRows: [], headers: [], rows: [] };
  function applyCsvHeaderMode() {
    const all = currentCsvData.allRows;
    if (state.csvHasHeader) {
      currentCsvData.headers = all[0] || [];
      currentCsvData.rows = all.slice(1);
    } else {
      const colCount = all.reduce((m, r) => Math.max(m, r.length), 0);
      currentCsvData.headers = Array.from({ length: colCount }, (_, i) => `列${i + 1}`);
      currentCsvData.rows = all;
    }
  }

  async function renderCsvFile(file, isTsv) {
    const buf = await file.arrayBuffer();
    const decoder = new TextDecoder(state.csvEncoding);
    const text = decoder.decode(buf);
    updateFileMeta(file.size, text);
    const parsed = Papa.parse(text, {
      delimiter: isTsv ? '\t' : '',
      skipEmptyLines: true
    });
    currentCsvData.allRows = parsed.data || [];
    applyCsvHeaderMode();

    const renderView = () => {
      resetSubbarAll();
      addCompareAndRawMenuItems({
        isRaw: state.csvShowRaw,
        onRedraw: renderView
      });

      const hdrBtn = document.createElement('button');
      setMenuCheckBtnState(hdrBtn, '1行目がヘッダー', state.csvHasHeader);
      hdrBtn.disabled = !!state.csvShowRaw;
      hdrBtn.onclick = (e) => {
        e.stopPropagation();
        state.csvHasHeader = !state.csvHasHeader;
        state.csvSortCol = null;
        state.csvSearchCols = null;
        state.csvColWidths = null;
        applyCsvHeaderMode();
        renderView();
      };
      addSubbarMenuBtn(hdrBtn);

      const encBtn = document.createElement('button');
      encBtn.textContent = `文字コード: ${state.csvEncoding.toUpperCase()}`;
      encBtn.onclick = (e) => {
        e.stopPropagation();
        state.csvEncoding = state.csvEncoding === 'utf-8' ? 'shift_jis' : 'utf-8';
        renderCsvFile(file, isTsv);
      };
      addSubbarMenuBtn(encBtn);

      if (state.csvShowRaw) {
        state.csvFindApi = null;
        state.csvPrintApi = null;
        el.currentTypeBadge.textContent = (isTsv ? 'TSV' : 'CSV') + ' (RAW)';
        renderCodeView(text, isTsv ? 'tsv' : 'csv', false);
      } else {
        el.currentTypeBadge.textContent = isTsv ? 'TSV' : 'CSV';
        drawCsvTable(null);
        if (state.splitCompare) wrapCompareWithRaw(text, isTsv ? 'tsv' : 'csv', { csvScroll: true });
      }
      restoreOrMountCompareRightPane();
    };
    renderView();
  }

  function drawCsvTable(dpContext = null) {
    let rows = [];

    function computeFilteredAndSortedRows() {
      let list = currentCsvData.rows;
      const q = state.csvSearch.trim().toLowerCase();
      if (q) {
        const cols = state.csvSearchCols;
        list = list.filter(r => {
          if (cols === null) return r.some(cell => String(cell).toLowerCase().includes(q));
          for (const c of cols) {
            if (String(r[c] ?? '').toLowerCase().includes(q)) return true;
          }
          return false;
        });
      }
      if (state.csvSortCol !== null) {
        const col = state.csvSortCol;
        const asc = state.csvSortAsc ? 1 : -1;
        list = [...list].sort((a, b) => {
          const va = a[col] ?? '';
          const vb = b[col] ?? '';
          const na = Number(va), nb = Number(vb);
          if (va !== '' && vb !== '' && !isNaN(na) && !isNaN(nb)) return (na - nb) * asc;
          return String(va).localeCompare(String(vb), 'ja') * asc;
        });
      }
      rows = list;
    }

    computeFilteredAndSortedRows();

    const dpHeaderHtml = dpContext ? `
      <div class="dp-header">
        <div class="dp-title">📚 ${escapeHtml(dpContext.title)}</div>
        ${dpContext.description ? `<div class="dp-desc">${escapeHtml(dpContext.description)}</div>` : ''}
      </div>` : '';
    const dpTabsHtml = dpContext ? `
      <div class="sheet-tabs-bar">
        ${dpContext.resources.map((r, i) => `
          <button class="sheet-tab ${i === dpContext.activeIndex ? 'active' : ''}" data-sheet-idx="${i}" title="${escapeHtml(r.path || '')}">
            ${escapeHtml(r.title || r.name || r.path)}
          </button>
        `).join('')}
      </div>` : '';

    el.contentArea.innerHTML = `
      <div class="csv-container">
        ${dpHeaderHtml}
        <div class="csv-toolbar">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <input type="text" class="search-input" id="csvSearchBox" style="width:210px;" placeholder="行を絞り込み..." value="${escapeHtml(state.csvSearch)}">
            <div class="dropdown" id="csvColDropdown">
              <button id="csvColBtn" type="button" title="絞り込み対象の列を選択">対象列: 全列 ▾</button>
              <div class="dropdown-menu csv-col-menu" id="csvColMenu">
                <label class="csv-col-item">
                  <input type="checkbox" id="csvColAllChk" ${state.csvSearchCols === null ? 'checked' : ''}>
                  <span><strong>すべての列（全列）</strong></span>
                </label>
                <div class="dropdown-divider"></div>
                <div class="csv-col-list" id="csvColList">
                  ${currentCsvData.headers.map((h, i) => {
                    const isChk = state.csvSearchCols === null || state.csvSearchCols.has(i);
                    return `<label class="csv-col-item" title="${i + 1}. ${escapeHtml(h)}"><input type="checkbox" data-col-idx="${i}" ${isChk ? 'checked' : ''}><span class="csv-col-name"><span style="color:var(--text-muted);margin-right:4px;">${i + 1}.</span>${escapeHtml(h)}</span></label>`;
                  }).join('')}
                </div>
              </div>
            </div>
            <span id="csvCountBadge" style="font-size:13px;color:var(--text-muted);">${rows.length.toLocaleString()} 行 × ${currentCsvData.headers.length} 列</span>
            ${state.csvSortCol !== null ? `<button id="csvClearSort" title="並び替えを元の順に戻す">✕ ソート解除</button>` : ''}
          </div>
          <div style="font-size:12px;color:var(--text-muted);" id="csvVisibleRange"></div>
        </div>
        <div class="csv-table-wrap" id="csvTableWrap">
          <table class="csv-table${state.csvColWidths ? ' has-col-widths' : ''}" id="csvTable"${state.csvColWidths ? ` style="width:${(state.csvColWidths.rn || 48) + currentCsvData.headers.reduce((s, _, i) => s + (state.csvColWidths[i] || 120), 0)}px"` : ''}>
            <colgroup><col${state.csvColWidths?.rn ? ` style="width:${state.csvColWidths.rn}px"` : ''}>${currentCsvData.headers.map((_, i) => `<col data-col-w="${i}"${state.csvColWidths?.[i] ? ` style="width:${state.csvColWidths[i]}px"` : ''}>`).join('')}</colgroup>
            <thead><tr><th class="csv-rn-th">#</th>${currentCsvData.headers.map((h, i) => {
              const isSorted = state.csvSortCol === i;
              const mark = isSorted ? (state.csvSortAsc ? '▲' : '▼') : '⇅';
              return `<th data-col="${i}" class="${isSorted ? 'sorted' : ''}" title="${i + 1}列目: ${escapeHtml(h)}&#10;クリックでソート（昇順 → 降順 → 解除）">${escapeHtml(h)}<span class="csv-sort-icon">${mark}</span><span class="csv-col-resizer" data-resize-col="${i}" title="ドラッグして列幅を調整（ダブルクリックでリセット）"></span></th>`;
            }).join('')}</tr></thead>
            <tbody id="csvTbody"></tbody>
          </table>
        </div>
        ${dpTabsHtml}
      </div>
    `;

    const wrap = document.getElementById('csvTableWrap');
    const tbody = document.getElementById('csvTbody');
    const rangeEl = document.getElementById('csvVisibleRange');
    const countBadge = document.getElementById('csvCountBadge');
    const ROW_H = 31;
    const OVERSCAN = 15;
    const colSpan = currentCsvData.headers.length + 1;
    let lastStart = -1;
    let lastEnd = -1;

    function renderVisibleRows() {
      const viewH = wrap.clientHeight > 80 ? wrap.clientHeight : Math.max(500, window.innerHeight - 230);
      const scrollTop = wrap.scrollTop;
      const firstVis = Math.floor(scrollTop / ROW_H);
      const visCount = Math.ceil(viewH / ROW_H);
      const startIdx = Math.max(0, firstVis - OVERSCAN);
      const endIdx = Math.min(rows.length, firstVis + visCount + OVERSCAN);

      if (rows.length) {
        const shownStart = Math.min(rows.length, firstVis + 1);
        const shownEnd = Math.min(rows.length, firstVis + visCount);
        rangeEl.textContent = `${shownStart.toLocaleString()}–${shownEnd.toLocaleString()} / ${rows.length.toLocaleString()} 行`;
      } else {
        rangeEl.textContent = '0 行';
      }

      if (startIdx === lastStart && endIdx === lastEnd) return;
      lastStart = startIdx;
      lastEnd = endIdx;

      const topPad = startIdx * ROW_H;
      const bottomPad = Math.max(0, (rows.length - endIdx) * ROW_H);
      const slice = rows.slice(startIdx, endIdx);

      const activeFind = (state.findEnabled && state.findQuery && state.findMatches[state.findIndex]) ? state.findMatches[state.findIndex] : null;
      const parts = [];
      if (topPad > 0) parts.push(`<tr class="csv-vspacer"><td colspan="${colSpan}"><div style="height:${topPad}px;"></div></td></tr>`);
      for (let i = 0; i < slice.length; i++) {
        parts.push(buildCsvRowHtml(slice[i], startIdx + i, activeFind));
      }
      if (bottomPad > 0) parts.push(`<tr class="csv-vspacer"><td colspan="${colSpan}"><div style="height:${bottomPad}px;"></div></td></tr>`);
      tbody.innerHTML = parts.join('');
    }

    function buildCsvRowHtml(r, rIdx, activeFind) {
      const rowNum = rIdx + 1;
      return `<tr><td class="csv-rn" title="ダブルクリックで行の詳細を表示">${rowNum}</td>${currentCsvData.headers.map((_, c) => {
        const val = r[c] ?? '';
        const isCur = !!(activeFind && activeFind.rowIdx === rIdx && activeFind.colIdx === c);
        let cellHtml;
        if (state.findEnabled && state.findQuery) {
          const flags = state.findCase ? 'g' : 'gi';
          const re = new RegExp(state.findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags);
          const str = String(val);
          let out = '', last = 0, m;
          while ((m = re.exec(str)) !== null) {
            if (m.index > last) out += escapeHtml(str.slice(last, m.index));
            out += `<mark class="find-hl${isCur ? ' current' : ''}">${escapeHtml(m[0])}</mark>`;
            last = m.index + m[0].length;
            if (!m[0].length) break;
          }
          if (last < str.length) out += escapeHtml(str.slice(last));
          cellHtml = out;
        } else {
          const colMatch = state.csvSearchCols === null || state.csvSearchCols.has(c);
          cellHtml = colMatch ? highlightMatchHtml(val, state.csvSearch) : escapeHtml(val);
        }
        return `<td class="${isCur ? 'csv-find-current' : ''}" title="${escapeHtml(val)}">${cellHtml}</td>`;
      }).join('')}</tr>`;
    }

    state.csvPrintApi = {
      expandForPrint() {
        const maxPrintRows = 2000;
        const limit = Math.min(rows.length, maxPrintRows);
        const parts = [];
        for (let i = 0; i < limit; i++) {
          parts.push(buildCsvRowHtml(rows[i], i, null));
        }
        if (rows.length > maxPrintRows) {
          parts.push(`<tr><td colspan="${colSpan}" style="text-align:center;color:#64748b;padding:8px;">※ 印刷時の負荷軽減のため先頭 ${maxPrintRows.toLocaleString()} 行のみ表示しています（全 ${rows.length.toLocaleString()} 行）</td></tr>`);
        }
        tbody.innerHTML = parts.join('');
        lastStart = -1;
        lastEnd = -1;
      },
      restoreAfterPrint() {
        lastStart = -1;
        lastEnd = -1;
        renderVisibleRows();
      }
    };

    state.csvFindApi = {
      findMatches(q, caseSensitive) {
        const matches = [];
        const needle = caseSensitive ? q : q.toLowerCase();
        for (let r = 0; r < rows.length; r++) {
          const row = rows[r];
          for (let c = 0; c < currentCsvData.headers.length; c++) {
            const cell = String(row[c] ?? '');
            const hay = caseSensitive ? cell : cell.toLowerCase();
            if (hay.includes(needle)) matches.push({ rowIdx: r, colIdx: c });
          }
        }
        return matches;
      },
      jumpToMatch(match) {
        if (!match) return;
        const viewH = wrap.clientHeight > 80 ? wrap.clientHeight : 500;
        wrap.scrollTop = Math.max(0, match.rowIdx * ROW_H - viewH / 2 + ROW_H / 2);
        lastStart = -1;
        renderVisibleRows();
        requestAnimationFrame(() => {
          const curTd = tbody.querySelector('td.csv-find-current');
          if (curTd) curTd.scrollIntoView({ block: 'nearest', inline: 'center' });
        });
      },
      redraw() {
        lastStart = -1;
        renderVisibleRows();
      }
    };

    function refreshBodyOnly() {
      computeFilteredAndSortedRows();
      countBadge.textContent = `${rows.length.toLocaleString()} 行 × ${currentCsvData.headers.length} 列`;
      wrap.scrollTop = 0;
      lastStart = -1;
      lastEnd = -1;
      renderVisibleRows();
      if (state.findEnabled && state.findQuery) runDocumentFind(false);
    }

    let rafPending = false;
    wrap.addEventListener('scroll', () => {
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(() => {
        rafPending = false;
        renderVisibleRows();
      });
    });

    renderVisibleRows();
    requestAnimationFrame(() => {
      lastStart = -1;
      renderVisibleRows();
    });
    if (window.ResizeObserver) {
      new ResizeObserver(() => {
        lastStart = -1;
        renderVisibleRows();
      }).observe(wrap);
    }

    tbody.addEventListener('dblclick', (e) => {
      const td = e.target.closest('td');
      if (!td || td.closest('tr.csv-vspacer')) return;
      const tr = td.parentElement;
      const rnCell = tr.querySelector('td.csv-rn');
      const rowNum = rnCell ? Number(rnCell.textContent) : 0;
      if (rowNum < 1) return;
      if (td.classList.contains('csv-rn')) {
        const rowArr = rows[rowNum - 1] || [];
        openRowModal(`📋 行 ${rowNum} の詳細（全${currentCsvData.headers.length}列）`, currentCsvData.headers, rowArr);
        return;
      }
      const colIdx = td.cellIndex - 1;
      if (colIdx < 0) return;
      const rawVal = rows[rowNum - 1]?.[colIdx] ?? '';
      const colName = currentCsvData.headers[colIdx] ?? `列${colIdx + 1}`;
      openCellModal(`📋 行 ${rowNum} / ${colName}`, String(rawVal));
    });

    const csvColBtn = document.getElementById('csvColBtn');
    const csvColMenu = document.getElementById('csvColMenu');
    const csvColAllChk = document.getElementById('csvColAllChk');
    const csvColList = document.getElementById('csvColList');

    function updateCsvColBtnLabel() {
      if (!csvColBtn) return;
      if (state.csvSearchCols === null) {
        csvColBtn.textContent = '対象列: 全列 ▾';
      } else if (state.csvSearchCols.size === 0) {
        csvColBtn.textContent = '対象列: 未選択 ▾';
      } else if (state.csvSearchCols.size === 1) {
        const onlyIdx = Array.from(state.csvSearchCols)[0];
        const colName = String(currentCsvData.headers[onlyIdx] ?? `列${onlyIdx + 1}`);
        const shortName = colName.length > 10 ? colName.slice(0, 10) + '…' : colName;
        csvColBtn.textContent = `対象列: ${shortName} ▾`;
      } else {
        csvColBtn.textContent = `対象列: ${state.csvSearchCols.size}列 ▾`;
      }
    }
    updateCsvColBtnLabel();

    if (csvColBtn && csvColMenu) {
      csvColBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        csvColMenu.classList.toggle('visible');
      });
      csvColMenu.addEventListener('click', (e) => e.stopPropagation());
    }
    if (csvColAllChk && csvColList) {
      csvColAllChk.addEventListener('change', () => {
        const boxes = Array.from(csvColList.querySelectorAll('input[data-col-idx]'));
        if (csvColAllChk.checked) {
          state.csvSearchCols = null;
          boxes.forEach(b => { b.checked = true; });
        } else {
          state.csvSearchCols = new Set();
          boxes.forEach(b => { b.checked = false; });
        }
        updateCsvColBtnLabel();
        refreshBodyOnly();
      });
      csvColList.addEventListener('change', () => {
        const boxes = Array.from(csvColList.querySelectorAll('input[data-col-idx]'));
        const checked = boxes.filter(b => b.checked).map(b => Number(b.dataset.colIdx));
        if (checked.length === boxes.length) {
          state.csvSearchCols = null;
          csvColAllChk.checked = true;
        } else {
          state.csvSearchCols = new Set(checked);
          csvColAllChk.checked = false;
        }
        updateCsvColBtnLabel();
        refreshBodyOnly();
      });
    }

    const searchBox = document.getElementById('csvSearchBox');
    let isComposing = false;
    searchBox.addEventListener('compositionstart', () => { isComposing = true; });
    searchBox.addEventListener('compositionend', (e) => {
      isComposing = false;
      state.csvSearch = e.target.value;
      refreshBodyOnly();
    });
    searchBox.addEventListener('input', (e) => {
      if (isComposing || e.isComposing) return;
      state.csvSearch = e.target.value;
      refreshBodyOnly();
    });

    if (dpContext) {
      el.contentArea.querySelectorAll('.sheet-tab[data-sheet-idx]').forEach(btn => {
        btn.onclick = () => dpContext.onSelectSheet(Number(btn.dataset.sheetIdx));
      });
    }
    const clearSortBtn = document.getElementById('csvClearSort');
    if (clearSortBtn) {
      clearSortBtn.onclick = () => {
        state.csvSortCol = null;
        state.csvSortAsc = true;
        drawCsvTable(dpContext);
      };
    }
    let justResizedCol = false;
    const tableEl = document.getElementById('csvTable');
    function applyTableTotalWidth() {
      if (!tableEl || !state.csvColWidths) return;
      let total = state.csvColWidths.rn || 48;
      for (let i = 0; i < currentCsvData.headers.length; i++) { total += state.csvColWidths[i] || 120; }
      tableEl.style.width = `${total}px`;
    }
    el.contentArea.querySelectorAll('.csv-col-resizer').forEach(resizer => {
      const colIdx = Number(resizer.dataset.resizeCol);
      let dragging = false;
      let startX = 0;
      let startW = 0;
      resizer.addEventListener('click', (e) => e.stopPropagation());
      resizer.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        state.csvColWidths = null;
        drawCsvTable(dpContext);
      });
      resizer.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!tableEl) return;
        if (!state.csvColWidths) {
          const ths = Array.from(tableEl.querySelectorAll('thead th[data-col]'));
          const rnTh = tableEl.querySelector('thead th.csv-rn-th');
          state.csvColWidths = { rn: rnTh ? Math.max(48, Math.ceil(rnTh.getBoundingClientRect().width)) : 48 };
          ths.forEach((t, idx) => {
            state.csvColWidths[idx] = Math.max(48, Math.ceil(t.getBoundingClientRect().width) + 1);
          });
          tableEl.classList.add('has-col-widths');
          const rnCol = tableEl.querySelector('colgroup col:first-child');
          if (rnCol) rnCol.style.width = `${state.csvColWidths.rn}px`;
          ths.forEach((_, idx) => {
            const cEl = tableEl.querySelector(`colgroup col[data-col-w="${idx}"]`);
            if (cEl) cEl.style.width = `${state.csvColWidths[idx]}px`;
          });
          applyTableTotalWidth();
        }
        dragging = true;
        startX = e.clientX;
        startW = state.csvColWidths[colIdx] || 120;
        resizer.classList.add('dragging');
        document.body.style.cursor = 'col-resize';
        resizer.setPointerCapture(e.pointerId);
      });
      resizer.addEventListener('pointermove', (e) => {
        if (!dragging || !tableEl) return;
        const nextW = Math.max(44, Math.min(1600, Math.round(startW + (e.clientX - startX))));
        state.csvColWidths[colIdx] = nextW;
        const cEl = tableEl.querySelector(`colgroup col[data-col-w="${colIdx}"]`);
        if (cEl) cEl.style.width = `${nextW}px`;
        applyTableTotalWidth();
      });
      const endColResize = (e) => {
        if (!dragging) return;
        dragging = false;
        justResizedCol = true;
        setTimeout(() => { justResizedCol = false; }, 100);
        resizer.classList.remove('dragging');
        document.body.style.cursor = '';
        try { resizer.releasePointerCapture(e.pointerId); } catch (_) {}
      };
      resizer.addEventListener('pointerup', endColResize);
      resizer.addEventListener('pointercancel', endColResize);
    });

    el.contentArea.querySelectorAll('th[data-col]').forEach(th => {
      th.onclick = () => {
        if (justResizedCol) return;
        const col = Number(th.dataset.col);
        if (state.csvSortCol !== col) {
          state.csvSortCol = col;
          state.csvSortAsc = true;
        } else if (state.csvSortAsc) {
          state.csvSortAsc = false;
        } else {
          state.csvSortCol = null;
          state.csvSortAsc = true;
        }
        drawCsvTable(dpContext);
      };
    });
  }

  // --- Frictionless Data Package Workbook Viewer ---
  function resolveRelativeFilePath(relPath, baseFilePath) {
    const clean = relPath.replace(/\\/g, '/').replace(/^\.\//, '');
    const baseParts = baseFilePath.split('/').slice(0, -1);
    for (const seg of clean.split('/')) {
      if (!seg || seg === '.') continue;
      if (seg === '..') baseParts.pop();
      else baseParts.push(seg);
    }
    return baseParts.join('/');
  }

  async function renderDataPackageView(rawText, pkgPath) {
    let pkg;
    try {
      pkg = JSON.parse(rawText);
    } catch (err) {
      renderJsonView(rawText, false);
      return;
    }
    const resources = Array.isArray(pkg.resources)
      ? pkg.resources.filter(r => typeof r.path === 'string' && /\.(csv|tsv)$/i.test(r.path))
      : [];
    if (!resources.length) {
      renderJsonView(rawText, false);
      return;
    }

    el.currentTypeBadge.textContent = `DATA PKG (${resources.length}シート)`;
    let activeIndex = 0;
    let showJsonSource = false;

    async function draw() {
      resetSubbarAll();
      const srcBtn = document.createElement('button');
      srcBtn.textContent = showJsonSource ? '📊 シート表示' : '🧩 JSONソース';
      srcBtn.onclick = (e) => {
        e.stopPropagation();
        showJsonSource = !showJsonSource;
        if (showJsonSource) state.jsonRaw = false;
        draw();
      };

      if (showJsonSource) {
        renderJsonView(rawText, false, {
          onRedraw: () => draw(),
          afterMenu: () => addSubbarMenuBtn(srcBtn, true)
        });
        return;
      }

      const encBtn = document.createElement('button');
      encBtn.textContent = `文字コード: ${state.csvEncoding.toUpperCase()}`;
      encBtn.onclick = (e) => {
        e.stopPropagation();
        state.csvEncoding = state.csvEncoding === 'utf-8' ? 'shift_jis' : 'utf-8';
        draw();
      };
      addSubbarMenuBtn(srcBtn);
      addSubbarMenuBtn(encBtn);

      const res = resources[activeIndex];
      const targetPath = resolveRelativeFilePath(res.path, pkgPath);
      const fileInfo = state.files.get(targetPath);
      if (!fileInfo) {
        el.contentArea.innerHTML = `
          <div class="csv-container">
            <div class="dp-header">
              <div class="dp-title">📚 ${escapeHtml(pkg.title || pkg.name || 'Data Package')}</div>
              <div class="dp-desc" style="color:#dc2626;">参照先のファイルが見つかりません: ${escapeHtml(targetPath)}（フォルダを開いてください）</div>
            </div>
          </div>`;
        restoreOrMountCompareRightPane();
        return;
      }

      const isTsv = fileInfo.ext === 'tsv' || res.format === 'tsv';
      const buf = await fileInfo.file.arrayBuffer();
      const text = new TextDecoder(state.csvEncoding).decode(buf);
      const parsed = Papa.parse(text, { delimiter: isTsv ? '\t' : '', skipEmptyLines: true });
      currentCsvData.allRows = parsed.data || [];
      applyCsvHeaderMode();

      drawCsvTable({
        title: pkg.title || pkg.name || 'Data Package',
        description: pkg.description || '',
        resources,
        activeIndex,
        onSelectSheet: (idx) => {
          activeIndex = idx;
          state.csvPage = 0;
          state.csvSortCol = null;
          state.csvSearch = '';
          state.csvSearchCols = null;
          state.csvColWidths = null;
          draw();
        }
      });
      restoreOrMountCompareRightPane();
    }

    await draw();
  }

  // --- JSON Tree Viewer ---
  function renderJsonView(text, isJsonl, options = {}) {
    resetSubbarAll();
    addCompareAndRawMenuItems({
      isRaw: state.jsonRaw,
      onRedraw: options.onRedraw || (() => renderJsonView(text, isJsonl, options))
    });
    if (options.afterMenu) options.afterMenu();

    if (state.jsonRaw) {
      if (!el.currentTypeBadge.textContent.startsWith('DATA PKG')) {
        el.currentTypeBadge.textContent = isJsonl ? 'JSONL (RAW)' : 'JSON (RAW)';
      }
      renderCodeView(text, 'json', false);
      restoreOrMountCompareRightPane();
      return;
    }
    if (!el.currentTypeBadge.textContent.startsWith('DATA PKG')) {
      el.currentTypeBadge.textContent = isJsonl ? 'JSONL' : 'JSON';
    }

    try {
      const data = isJsonl
        ? text.split(/\r?\n/).filter(l => l.trim()).map(l => JSON.parse(l))
        : JSON.parse(text);
      const wrap = document.createElement('div');
      wrap.className = 'json-container';
      wrap.appendChild(buildJsonNode(null, data, 0));
      el.contentArea.innerHTML = '';
      el.contentArea.appendChild(wrap);
      if (state.splitCompare) wrapCompareWithRaw(text, 'json');
    } catch (err) {
      el.contentArea.innerHTML = `<div class="json-container"><p style="color:#dc2626;">JSONパースエラー: ${escapeHtml(err.message)}</p><pre>${escapeHtml(text)}</pre></div>`;
    }
    restoreOrMountCompareRightPane();
  }

  function buildJsonNode(key, val, depth) {
    const row = document.createElement('div');
    if (depth > 0) row.className = 'json-node';
    const keyHtml = key !== null ? `<span class="json-key">"${escapeHtml(key)}"</span>: ` : '';

    if (val === null) {
      row.innerHTML = `${keyHtml}<span class="json-null">null</span>`;
    } else if (typeof val === 'boolean') {
      row.innerHTML = `${keyHtml}<span class="json-bool">${val}</span>`;
    } else if (typeof val === 'number') {
      row.innerHTML = `${keyHtml}<span class="json-num">${val}</span>`;
    } else if (typeof val === 'string') {
      row.innerHTML = `${keyHtml}<span class="json-str">"${escapeHtml(val)}"</span>`;
    } else if (Array.isArray(val) || typeof val === 'object') {
      const isArr = Array.isArray(val);
      const entries = isArr ? val.map((v, i) => [null, v]) : Object.entries(val);
      const openCh = isArr ? '[' : '{';
      const closeCh = isArr ? ']' : '}';
      if (!entries.length) {
        row.innerHTML = `${keyHtml}${openCh}${closeCh}`;
        return row;
      }
      let collapsed = depth >= 2;
      const toggle = document.createElement('span');
      toggle.className = 'json-toggle';
      toggle.textContent = collapsed ? '▶' : '▼';

      const header = document.createElement('span');
      header.innerHTML = `${keyHtml}${openCh}<span class="json-summary" style="color:var(--text-muted);font-size:12px;">${collapsed ? ` ... (${entries.length}件) ${closeCh}` : ''}</span>`;

      const children = document.createElement('div');
      children.style.display = collapsed ? 'none' : 'block';
      for (const [k, v] of entries) {
        children.appendChild(buildJsonNode(k, v, depth + 1));
      }
      const footer = document.createElement('div');
      footer.textContent = closeCh;
      footer.style.display = collapsed ? 'none' : 'block';

      toggle.onclick = () => {
        collapsed = !collapsed;
        toggle.textContent = collapsed ? '▶' : '▼';
        header.querySelector('.json-summary').textContent = collapsed ? ` ... (${entries.length}件) ${closeCh}` : '';
        children.style.display = collapsed ? 'none' : 'block';
        footer.style.display = collapsed ? 'none' : 'block';
      };

      row.append(toggle, header, children, footer);
    }
    return row;
  }

  // --- Code & Raw Text Viewer ---
  const extToLang = {
    md: 'markdown', markdown: 'markdown', mmd: 'mermaid', mermaid: 'mermaid', csv: 'csv', tsv: 'tsv', json: 'json', jsonl: 'json', txt: 'plaintext', log: 'plaintext', env: 'ini', conf: 'ini', ini: 'ini',
    html: 'xml', htm: 'xml', xml: 'xml', svg: 'xml',
    css: 'css', scss: 'scss', less: 'less',
    js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'javascript',
    ts: 'typescript', tsx: 'typescript',
    py: 'python', rb: 'ruby', go: 'go', rs: 'rust',
    java: 'java', kt: 'kotlin', c: 'c', cpp: 'cpp', h: 'c', hpp: 'cpp', cs: 'csharp', php: 'php',
    sh: 'bash', bash: 'bash', zsh: 'bash', ps1: 'powershell', bat: 'dos', cmd: 'dos',
    sql: 'sql', yaml: 'yaml', yml: 'yaml', toml: 'ini', diff: 'diff', patch: 'diff',
    dockerfile: 'dockerfile', makefile: 'makefile'
  };

  function getMarpSlideStartLines(rawText) {
    const lines = rawText.split(/\r?\n/);
    let i = 0;
    if (lines[0]?.trim() === '---') {
      for (let j = 1; j < lines.length; j++) {
        if (lines[j].trim() === '---') { i = j + 1; break; }
      }
    }
    const starts = [];
    let curStart = i;
    let hasContent = false;
    let inCode = false;
    for (; i < lines.length; i++) {
      const t = lines[i].trim();
      if (/^```/.test(t)) inCode = !inCode;
      if (!inCode && /^---\s*$/.test(t)) {
        if (hasContent) starts.push(curStart);
        curStart = i + 1;
        hasContent = false;
      } else if (t.length > 0) {
        hasContent = true;
      }
    }
    if (hasContent) starts.push(curStart);
    return starts;
  }

  function unwrapCompareSplitForPresentation() {
    const split = el.contentArea ? el.contentArea.querySelector(':scope > .compare-split') : null;
    const leftPane = split ? split.querySelector(':scope > .compare-pane-left') : null;
    if (split && leftPane) {
      const frag = document.createDocumentFragment();
      while (leftPane.firstChild) frag.appendChild(leftPane.firstChild);
      el.contentArea.replaceChildren(frag);
    }
  }

  function animateCompareRightIn(resizer, rightPane) {
    if (!rightPane) return;
    rightPane.classList.add('is-collapsed', 'is-animating');
    if (resizer) resizer.classList.add('is-collapsed');
    requestAnimationFrame(() => {
      void rightPane.offsetWidth;
      rightPane.classList.remove('is-collapsed');
      if (resizer) resizer.classList.remove('is-collapsed');
      setTimeout(() => {
        if (rightPane.isConnected) rightPane.classList.remove('is-animating');
        updatePresentationSlideScale();
      }, 230);
    });
  }

  function animateCompareRightOut(onDone) {
    if (state.compareClosingTimer) {
      clearTimeout(state.compareClosingTimer);
      state.compareClosingTimer = null;
    }
    const split = el.contentArea ? el.contentArea.querySelector(':scope > .compare-split') : null;
    const resizer = split ? split.querySelector(':scope > .compare-resizer') : null;
    const rightPane = split ? split.querySelector(':scope > .compare-pane-right') : null;
    if (!split || !rightPane) {
      onDone();
      return;
    }
    rightPane.classList.add('is-animating', 'is-collapsed');
    if (resizer) resizer.classList.add('is-collapsed');
    state.compareClosingTimer = setTimeout(() => {
      state.compareClosingTimer = null;
      onDone();
    }, 220);
  }

  function attachCompareSplitResizer(split, leftPane, resizer, rightPane) {
    try {
      const savedRatio = Number(localStorage.getItem('mv_compare_ratio'));
      if (savedRatio >= 20 && savedRatio <= 80) {
        rightPane.style.setProperty('--cmp-right-w', `${(100 - savedRatio).toFixed(2)}%`);
      }
    } catch (_) {}

    let dragging = false;
    resizer.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      dragging = true;
      resizer.classList.add('dragging', 'resizing');
      rightPane.classList.add('resizing');
      document.body.style.cursor = 'col-resize';
      resizer.setPointerCapture(e.pointerId);
    });
    if (window.ResizeObserver) {
      new ResizeObserver(() => updatePresentationSlideScale()).observe(leftPane);
    }
    resizer.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const rect = split.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = Math.max(20, Math.min(80, ((e.clientX - rect.left) / rect.width) * 100));
      rightPane.style.setProperty('--cmp-right-w', `${(100 - pct).toFixed(2)}%`);
      updatePresentationSlideScale();
    });
    const endResize = (e) => {
      if (!dragging) return;
      dragging = false;
      resizer.classList.remove('dragging', 'resizing');
      rightPane.classList.remove('resizing');
      document.body.style.cursor = '';
      try { resizer.releasePointerCapture(e.pointerId); } catch (_) {}
      const rect = split.getBoundingClientRect();
      if (rect.width > 0) {
        const pct = Math.max(20, Math.min(80, (leftPane.getBoundingClientRect().width / rect.width) * 100));
        try { localStorage.setItem('mv_compare_ratio', pct.toFixed(1)); } catch (_) {}
      }
    };
    resizer.addEventListener('pointerup', endResize);
    resizer.addEventListener('pointercancel', endResize);
  }

  function renderRightCodeTable(text, ext, targetEl) {
    const lang = extToLang[ext] || 'plaintext';
    const lines = highlightCodeLines(text, lang);
    const rowsHtml = lines.map((lineHtml, idx) =>
      `<tr><td class="ln">${idx + 1}</td><td class="lc">${lineHtml || ' '}</td></tr>`
    ).join('');
    targetEl.innerHTML = `
      <div class="code-viewer ${state.codeWrapLines ? 'wrap' : ''}">
        <div class="code-viewer-wrap">
          <table class="code-table"><tbody>${rowsHtml}</tbody></table>
        </div>
      </div>
    `;
  }

  function renderRightCsvTable(text, isTsv, bodyEl) {
    const parsed = Papa.parse(text, { delimiter: isTsv ? '\t' : '', skipEmptyLines: true });
    const rows = parsed && Array.isArray(parsed.data) ? parsed.data : [];
    if (!rows.length) {
      bodyEl.innerHTML = '<div class="empty-state"><p>データがありません</p></div>';
      return;
    }
    const headers = rows[0];
    const dataRows = rows.slice(1);
    const maxPreview = 500;
    const truncated = dataRows.length > maxPreview;
    const shown = truncated ? dataRows.slice(0, maxPreview) : dataRows;

    const container = document.createElement('div');
    container.className = 'csv-container';
    const toolbar = document.createElement('div');
    toolbar.className = 'csv-toolbar';
    toolbar.innerHTML = `<span style="font-size:12px;color:var(--text-muted);">${dataRows.length.toLocaleString()} 行 × ${headers.length} 列${truncated ? `（先頭 ${maxPreview} 行を表示）` : ''}</span>`;
    const wrap = document.createElement('div');
    wrap.className = 'csv-table-wrap';
    const table = document.createElement('table');
    table.className = 'csv-table';
    const thead = document.createElement('thead');
    const headTr = document.createElement('tr');
    const rnTh = document.createElement('th');
    rnTh.className = 'csv-rn-th';
    rnTh.textContent = '#';
    headTr.appendChild(rnTh);
    headers.forEach(h => {
      const th = document.createElement('th');
      th.textContent = String(h ?? '');
      headTr.appendChild(th);
    });
    thead.appendChild(headTr);
    const tbody = document.createElement('tbody');
    shown.forEach((r, idx) => {
      const tr = document.createElement('tr');
      const rnTd = document.createElement('td');
      rnTd.className = 'csv-rn';
      rnTd.textContent = String(idx + 1);
      tr.appendChild(rnTd);
      for (let c = 0; c < headers.length; c++) {
        const td = document.createElement('td');
        const val = r[c] !== undefined ? String(r[c]) : '';
        td.textContent = val;
        td.title = val;
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    });
    table.append(thead, tbody);
    wrap.appendChild(table);
    container.append(toolbar, wrap);
    bodyEl.replaceChildren(container);
  }

  function saveCompareRightStorage(path) {
    try {
      if (path) localStorage.setItem('mv_last_compare', path);
      else localStorage.removeItem('mv_last_compare');
    } catch (_) {}
  }

  function syncCompareRightHistory() {
    saveCompareRightStorage(state.compareRightPath);
    if (state.activePath && !state.vcsMode) {
      const cur = (history.state && typeof history.state === 'object') ? history.state : {};
      const curAnchor = (cur.path === state.activePath && cur.anchor) ? cur.anchor : '';
      const nextHash = buildViewerHash(state.activePath, curAnchor, state.compareRightPath);
      if (nextHash) {
        try {
          const nextState = { ...cur, path: state.activePath, anchor: curAnchor, compare: state.compareRightPath || '' };
          history.replaceState(nextState, '', nextHash);
        } catch (_) {}
      }
    }
  }

  function openCompareRightFile(path, options = {}) {
    if (!path || !state.files.has(path)) return;
    if (!state.activePath) {
      openFile(path);
      return;
    }
    if (state.compareClosingTimer) {
      clearTimeout(state.compareClosingTimer);
      state.compareClosingTimer = null;
    }
    if (!options.forceOpen && state.compareRightPath === path) {
      closeCompareRightPane();
      return;
    }
    const wasSplitCompare = !!state.splitCompare;
    const alreadyHasSplit = !!(el.contentArea && el.contentArea.querySelector(':scope > .compare-split'));
    state.compareRightPath = path;
    state.compareRightSlideIndex = 0;
    state.compareRightShowRaw = false;
    state.compareRightPaneEl = null;
    if (wasSplitCompare) setSplitCompare(false);
    syncCompareRightHistory();
    renderFileList();
    if (wasSplitCompare) {
      openFile(state.activePath, { preserveViewState: true });
    } else {
      mountCompareRightFilePane(path, { animate: !alreadyHasSplit });
    }
  }

  function closeCompareRightPane() {
    if (!state.compareRightPath) return;
    state.compareRightPath = null;
    state.compareRightShowRaw = false;
    state.compareRightPaneEl = null;
    syncCompareRightHistory();
    renderFileList();
    animateCompareRightOut(() => {
      if (state.activePath && !state.vcsMode && !state.compareRightPath) {
        openFile(state.activePath, { preserveViewState: true });
      }
    });
  }

  function swapComparePanes() {
    if (!state.activePath || !state.compareRightPath) return;
    const oldLeft = state.activePath;
    const oldRight = state.compareRightPath;
    state.compareRightPath = oldLeft;
    state.compareRightSlideIndex = 0;
    state.compareRightShowRaw = false;
    state.compareRightPaneEl = null;
    saveCompareRightStorage(state.compareRightPath);
    renderFileList();
    openFile(oldRight);
  }

  function refreshCompareRightPane() {
    if (!state.compareRightPath || state.presentationMode || state.vcsMode) return;
    state.compareRightPaneEl = null;
    mountCompareRightFilePane(state.compareRightPath);
  }

  function restoreOrMountCompareRightPane() {
    if (!state.compareRightPath || state.presentationMode || state.vcsMode) return;
    if (!state.files.has(state.compareRightPath)) {
      state.compareRightPath = null;
      state.compareRightPaneEl = null;
      renderFileList();
      return;
    }
    mountCompareRightFilePane(state.compareRightPath, { preserveExisting: true });
  }

  function mountCompareRightFilePane(rightPath, options = {}) {
    if (!el.contentArea || !rightPath || !state.files.has(rightPath)) return;
    let split = el.contentArea.querySelector(':scope > .compare-split');
    let rightPane = split ? split.querySelector(':scope > .compare-pane-right') : null;
    if (split && rightPane && options.preserveExisting && rightPane.dataset.comparePath === rightPath) {
      return;
    }
    if (!split || !rightPane) {
      split = document.createElement('div');
      split.className = 'compare-split';

      const leftPane = document.createElement('div');
      leftPane.className = 'compare-pane compare-pane-left';
      while (el.contentArea.firstChild) {
        leftPane.appendChild(el.contentArea.firstChild);
      }

      const resizer = document.createElement('div');
      resizer.className = 'compare-resizer';
      resizer.title = 'ドラッグして左右の幅を調整';

      if (options.preserveExisting && state.compareRightPaneEl && state.compareRightPaneEl.dataset.comparePath === rightPath) {
        rightPane = state.compareRightPaneEl;
        split.append(leftPane, resizer, rightPane);
        el.contentArea.appendChild(split);
        attachCompareSplitResizer(split, leftPane, resizer, rightPane);
        const existingBody = rightPane.querySelector(':scope > .compare-right-body');
        if (existingBody && typeof rightPane._savedScrollTop === 'number') {
          requestAnimationFrame(() => { existingBody.scrollTop = rightPane._savedScrollTop; });
        }
        requestAnimationFrame(updatePresentationSlideScale);
        return;
      }

      rightPane = document.createElement('div');
      rightPane.className = 'compare-pane compare-pane-right';

      split.append(leftPane, resizer, rightPane);
      el.contentArea.appendChild(split);
      attachCompareSplitResizer(split, leftPane, resizer, rightPane);
      if (options.animate) {
        animateCompareRightIn(resizer, rightPane);
      } else {
        requestAnimationFrame(updatePresentationSlideScale);
      }
    }

    rightPane.dataset.comparePath = rightPath;
    rightPane._savedScrollTop = 0;
    state.compareRightPaneEl = rightPane;
    rightPane.innerHTML = '';
    const headerEl = document.createElement('div');
    headerEl.className = 'compare-right-header';
    const bodyEl = document.createElement('div');
    bodyEl.className = 'compare-right-body';
    bodyEl.addEventListener('scroll', () => { rightPane._savedScrollTop = bodyEl.scrollTop; }, { passive: true });
    rightPane.append(headerEl, bodyEl);
    renderFileIntoRightPane(rightPath, bodyEl, headerEl);
  }

  async function renderFileIntoRightPane(rightPath, bodyEl, headerEl) {
    const seq = ++state.compareRightSeq;
    const info = state.files.get(rightPath);
    if (!info) {
      closeCompareRightPane();
      return;
    }
    const fname = rightPath.split('/').pop() || rightPath;
    const icon = getFileIcon(info.ext, info.isMarp, fname.toLowerCase() === 'datapackage.json');
    const canToggleRaw = ['md', 'markdown', 'mmd', 'mermaid', 'csv', 'tsv', 'json', 'jsonl', 'svg'].includes(info.ext);

    headerEl.innerHTML = '';
    const titleDiv = document.createElement('div');
    titleDiv.className = 'compare-right-title';
    titleDiv.title = rightPath;
    titleDiv.innerHTML = `<span style="flex-shrink:0;">${icon}</span><span class="compare-right-name">${escapeHtml(fname)}</span>`;
    const actionsDiv = document.createElement('div');
    actionsDiv.className = 'compare-right-actions';

    if (canToggleRaw) {
      const rawBtn = document.createElement('button');
      rawBtn.type = 'button';
      rawBtn.className = state.compareRightShowRaw ? 'active' : '';
      rawBtn.textContent = state.compareRightShowRaw ? '✨ プレビュー' : '📝 Raw';
      rawBtn.title = state.compareRightShowRaw ? 'プレビュー表示に切り替え' : '元のテキスト(Raw)を表示';
      rawBtn.onclick = () => {
        state.compareRightShowRaw = !state.compareRightShowRaw;
        renderFileIntoRightPane(rightPath, bodyEl, headerEl);
      };
      actionsDiv.appendChild(rawBtn);
    }

    const changeBtn = document.createElement('button');
    changeBtn.type = 'button';
    changeBtn.textContent = '📄 別のファイルを選ぶ...';
    changeBtn.title = '右側に表示する別のファイルを選ぶ';
    changeBtn.onclick = () => openComparePickModal();

    const swapBtn = document.createElement('button');
    swapBtn.type = 'button';
    swapBtn.textContent = '⇄ 入替';
    swapBtn.title = '左右のファイルを入れ替える';
    swapBtn.onclick = () => swapComparePanes();

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '✕';
    closeBtn.title = '右ペインを閉じる';
    closeBtn.setAttribute('aria-label', '右ペインを閉じる');
    closeBtn.onclick = () => closeCompareRightPane();

    actionsDiv.append(changeBtn, swapBtn, closeBtn);
    headerEl.append(titleDiv, actionsDiv);

    bodyEl.innerHTML = '<div class="viewer-loading"><div class="loading-spinner"></div><div>読み込み中...</div></div>';

    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp', 'ico'].includes(info.ext)) {
      const url = state.blobUrls.get(rightPath) || URL.createObjectURL(info.file);
      bodyEl.innerHTML = `<div class="image-viewer"><img src="${url}" alt="${escapeHtml(rightPath)}"></div>`;
      return;
    }
    if (info.ext === 'pdf') {
      let url = state.blobUrls.get(rightPath);
      if (!url) {
        url = URL.createObjectURL(info.file);
        state.blobUrls.set(rightPath, url);
      }
      bodyEl.innerHTML = `<iframe class="pdf-viewer-frame" src="${url}" title="${escapeHtml(rightPath)}"></iframe>`;
      return;
    }

    const text = await info.file.text();
    if (seq !== state.compareRightSeq || !bodyEl.isConnected) return;

    if (info.ext === 'svg') {
      if (state.compareRightShowRaw) {
        renderRightCodeTable(text, 'xml', bodyEl);
      } else {
        const url = state.blobUrls.get(rightPath) || URL.createObjectURL(info.file);
        bodyEl.innerHTML = `<div class="image-viewer"><img src="${url}" alt="${escapeHtml(rightPath)}"></div>`;
      }
      return;
    }

    if (state.compareRightShowRaw && canToggleRaw) {
      renderRightCodeTable(text, info.ext, bodyEl);
      return;
    }

    if (info.ext === 'csv' || info.ext === 'tsv') {
      renderRightCsvTable(text, info.ext === 'tsv', bodyEl);
      return;
    }

    if (info.ext === 'json' || info.ext === 'jsonl') {
      const container = document.createElement('div');
      container.className = 'json-container';
      try {
        if (info.ext === 'jsonl') {
          const lines = text.split(/\r?\n/).filter(l => l.trim());
          const arr = lines.map(l => JSON.parse(l));
          container.appendChild(buildJsonNode(null, arr, 0));
        } else {
          container.appendChild(buildJsonNode(null, JSON.parse(text), 0));
        }
        bodyEl.replaceChildren(container);
      } catch (e) {
        renderRightCodeTable(text, info.ext, bodyEl);
      }
      return;
    }

    if (info.ext === 'mmd' || info.ext === 'mermaid') {
      bodyEl.innerHTML = `<div class="mermaid-wrap"><div class="mermaid">${escapeHtml(text)}</div></div>`;
      await finalizeDiagramsAndMath(bodyEl);
      return;
    }

    if (info.ext === 'md' || info.ext === 'markdown') {
      const { meta, body } = parseFrontmatter(text);
      const isMarp = meta.marp === true || meta.marp === 'true';
      if (isMarp) {
        const slidesRaw = splitMarpSlides(body);
        if (state.compareRightSlideIndex >= slidesRaw.length) {
          state.compareRightSlideIndex = Math.max(0, slidesRaw.length - 1);
        }
        const drawRightMarp = async () => {
          if (seq !== state.compareRightSeq || !bodyEl.isConnected) return;
          const idx = state.compareRightSlideIndex;
          const stage = document.createElement('div');
          stage.className = 'slide-stage';
          const controls = document.createElement('div');
          controls.className = 'slide-controls';
          const prevBtn = document.createElement('button');
          prevBtn.textContent = '◀ 前へ';
          prevBtn.disabled = idx <= 0;
          prevBtn.onclick = () => { state.compareRightSlideIndex = Math.max(0, idx - 1); drawRightMarp(); };
          const counter = document.createElement('span');
          counter.className = 'slide-counter';
          counter.textContent = `${idx + 1} / ${slidesRaw.length}`;
          const nextBtn = document.createElement('button');
          nextBtn.textContent = '次へ ▶';
          nextBtn.disabled = idx >= slidesRaw.length - 1;
          nextBtn.onclick = () => { state.compareRightSlideIndex = Math.min(slidesRaw.length - 1, idx + 1); drawRightMarp(); };
          controls.append(prevBtn, counter, nextBtn);

          const frame = document.createElement('div');
          frame.className = 'marp-slide-frame';
          const slideEl = buildSlideElement(slidesRaw[idx] || '', idx, slidesRaw.length, meta, rightPath);
          frame.appendChild(slideEl);
          stage.append(controls, frame);

          bodyEl.replaceChildren(stage);
          if (meta.theme) {
            const themeCss = await loadMarpThemeCss(meta.theme, rightPath);
            if (seq !== state.compareRightSeq || !bodyEl.isConnected) return;
            if (themeCss) {
              const styleEl = document.createElement('style');
              styleEl.textContent = themeCss;
              bodyEl.prepend(styleEl);
            }
          }
          await finalizeDiagramsAndMath(stage);
          const fitRightSlide = () => {
            if (!bodyEl.isConnected || !frame.isConnected) return;
            const cs = getComputedStyle(bodyEl);
            const padX = parseFloat(cs.paddingLeft || 0) + parseFloat(cs.paddingRight || 0);
            const availW = Math.max(220, bodyEl.clientWidth - padX);
            if (availW >= 960) {
              frame.style.width = '';
              frame.style.height = '';
              slideEl.style.width = '';
              slideEl.style.height = '';
              slideEl.style.maxWidth = '';
              slideEl.style.transformOrigin = '';
              slideEl.style.transform = '';
            } else {
              const scale = availW / 960;
              frame.style.width = `${Math.round(960 * scale)}px`;
              frame.style.height = `${Math.round(540 * scale)}px`;
              slideEl.style.width = '960px';
              slideEl.style.height = '540px';
              slideEl.style.maxWidth = 'none';
              slideEl.style.transformOrigin = 'top left';
              slideEl.style.transform = `scale(${scale})`;
            }
          };
          fitRightSlide();
          requestAnimationFrame(fitRightSlide);
          if (window.ResizeObserver) {
            new ResizeObserver(fitRightSlide).observe(bodyEl);
          }
        };
        await drawRightMarp();
        return;
      }

      const html = renderMdToHtml(body, rightPath);
      bodyEl.innerHTML = `<div class="md-body">${html}</div>`;
      await finalizeDiagramsAndMath(bodyEl);
      return;
    }

    renderRightCodeTable(text, info.ext, bodyEl);
  }

  function wrapCompareWithRaw(rawText, ext, options = {}) {
    if (!state.splitCompare || state.compareRightPath) return;
    const split = document.createElement('div');
    split.className = 'compare-split';

    const leftPane = document.createElement('div');
    leftPane.className = 'compare-pane compare-pane-left';
    while (el.contentArea.firstChild) {
      leftPane.appendChild(el.contentArea.firstChild);
    }

    const resizer = document.createElement('div');
    resizer.className = 'compare-resizer';
    resizer.title = 'ドラッグして左右の幅を調整';

    const rightPane = document.createElement('div');
    rightPane.className = 'compare-pane compare-pane-right';

    const rightHeader = document.createElement('div');
    rightHeader.className = 'compare-right-header';
    rightHeader.innerHTML = `
      <div class="compare-right-title">
        <span>📝</span>
        <span class="compare-right-name">元のテキスト (Raw)</span>
      </div>
      <div class="compare-right-actions">
        <button type="button" id="comparePickOtherBtn" title="別のファイルを右に並べて比較する">📄 別のファイルを選ぶ...</button>
        <button type="button" id="compareCloseRawBtn" title="比較表示を閉じる">✕ 閉じる</button>
      </div>
    `;
    const rightBody = document.createElement('div');
    rightBody.className = 'compare-right-body';
    rightPane.append(rightHeader, rightBody);

    split.append(leftPane, resizer, rightPane);
    el.contentArea.appendChild(split);

    const pickOtherBtn = rightHeader.querySelector('#comparePickOtherBtn');
    if (pickOtherBtn) pickOtherBtn.onclick = () => openComparePickModal();
    const closeRawBtn = rightHeader.querySelector('#compareCloseRawBtn');
    if (closeRawBtn) {
      closeRawBtn.onclick = () => {
        setSplitCompare(false);
        animateCompareRightOut(() => {
          if (state.activePath && !state.vcsMode && !state.splitCompare) {
            openFile(state.activePath, { preserveViewState: true });
          }
        });
      };
    }

    renderRightCodeTable(rawText, ext, rightBody);
    attachCompareSplitResizer(split, leftPane, resizer, rightPane);
    if (state.justOpenedSplitCompare) {
      state.justOpenedSplitCompare = false;
      animateCompareRightIn(resizer, rightPane);
    }

    const rightScrollEl = rightBody.querySelector('.code-viewer-wrap') || rightBody;
    if (options.marpSlideIndex !== undefined && options.marpSlideIndex >= 0) {
      const starts = getMarpSlideStartLines(rawText);
      const targetLine = starts[options.marpSlideIndex];
      if (typeof targetLine === 'number') {
        requestAnimationFrame(() => {
          const rows = rightBody.querySelectorAll('.code-table tr');
          const row = rows[targetLine];
          if (row) {
            rightScrollEl.scrollTop = Math.max(0, row.offsetTop - 16);
          }
        });
      }
    } else {
      const leftScrollEl = options.csvScroll ? leftPane.querySelector('#csvTableWrap') : leftPane;
      if (leftScrollEl) {
        let syncLock = null;
        const syncScroll = (from, to, tag) => {
          if (syncLock && syncLock !== tag) return;
          const fromMax = from.scrollHeight - from.clientHeight;
          const toMax = to.scrollHeight - to.clientHeight;
          if (fromMax <= 0 || toMax <= 0) return;
          syncLock = tag;
          to.scrollTop = (from.scrollTop / fromMax) * toMax;
          requestAnimationFrame(() => { if (syncLock === tag) syncLock = null; });
        };
        leftScrollEl.addEventListener('scroll', () => syncScroll(leftScrollEl, rightScrollEl, 'L'), { passive: true });
        rightScrollEl.addEventListener('scroll', () => syncScroll(rightScrollEl, leftScrollEl, 'R'), { passive: true });
      }
    }
  }

  function splitHighlightedLines(html) {
    const rawLines = html.split(/\r?\n/);
    const openTags = [];
    return rawLines.map(line => {
      const prefix = openTags.join('');
      const tagRe = /<(\/?)span([^>]*)>/g;
      let m;
      while ((m = tagRe.exec(line)) !== null) {
        if (m[1] === '/') {
          if (openTags.length) openTags.pop();
        } else {
          openTags.push(`<span${m[2]}>`);
        }
      }
      const suffix = '</span>'.repeat(openTags.length);
      return prefix + line + suffix;
    });
  }

  function highlightMermaidText(mmd) {
    const tokenRe = /(%%.*$)|("(?:\\.|[^"])*"|'(?:\\.|[^'])*')|(<-->|<->|-->>|->>|-->|-\.->|==>|---|\.\.\.|===|--x|--o)|\b(flowchart|graph|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|journey|gantt|pie|gitGraph|mindmap|timeline|quadrantChart|requirementDiagram|C4Context|subgraph|end|direction|participant|actor|Note|over|loop|alt|else|opt|par|and|critical|break|rect|activate|deactivate|autonumber|classDef|class|style|linkStyle|click|section|title|state|as|LR|RL|TB|TD|BT)\b|(\b\d+(?:\.\d+)?\b)/g;
    return mmd.split(/\r?\n/).map(line => {
      if (/^\s*%%/.test(line)) return `<span class="hljs-comment">${escapeHtml(line)}</span>`;
      let out = '';
      let last = 0;
      tokenRe.lastIndex = 0;
      let m;
      while ((m = tokenRe.exec(line)) !== null) {
        if (m.index > last) out += escapeHtml(line.slice(last, m.index));
        const val = escapeHtml(m[0]);
        if (m[1]) out += `<span class="hljs-comment">${val}</span>`;
        else if (m[2]) out += `<span class="hljs-string">${val}</span>`;
        else if (m[3]) out += `<span class="hljs-operator">${val}</span>`;
        else if (m[4]) out += `<span class="hljs-keyword">${val}</span>`;
        else if (m[5]) out += `<span class="hljs-number">${val}</span>`;
        else out += val;
        last = m.index + m[0].length;
      }
      if (last < line.length) out += escapeHtml(line.slice(last));
      return out;
    });
  }

  function highlightMarkdownText(md) {
    const rawLines = md.split(/\r?\n/);
    const out = [];
    let i = 0;
    // YAML frontmatter
    if (rawLines[0]?.trim() === '---') {
      let endIdx = -1;
      for (let j = 1; j < rawLines.length; j++) {
        if (rawLines[j].trim() === '---') { endIdx = j; break; }
      }
      if (endIdx !== -1) {
        out.push(`<span class="hljs-meta">---</span>`);
        const yamlBody = rawLines.slice(1, endIdx).join('\n');
        const yamlHtml = (window.hljs && hljs.getLanguage('yaml'))
          ? hljs.highlight(yamlBody, { language: 'yaml' }).value
          : escapeHtml(yamlBody);
        out.push(...splitHighlightedLines(yamlHtml));
        out.push(`<span class="hljs-meta">---</span>`);
        i = endIdx + 1;
      }
    }
    let inFence = false;
    let fenceLang = '';
    let fenceBuf = [];
    for (; i < rawLines.length; i++) {
      const line = rawLines[i];
      const fenceMatch = line.match(/^```([a-zA-Z0-9_-]*)/);
      if (fenceMatch) {
        if (!inFence) {
          inFence = true;
          fenceLang = fenceMatch[1].toLowerCase();
          fenceBuf = [];
          out.push(`<span class="hljs-code">${escapeHtml(line)}</span>`);
        } else {
          if (fenceBuf.length) {
            const codeStr = fenceBuf.join('\n');
            if (fenceLang === 'mermaid') {
              out.push(...highlightMermaidText(codeStr));
            } else if (window.hljs && fenceLang && hljs.getLanguage(fenceLang)) {
              out.push(...splitHighlightedLines(hljs.highlight(codeStr, { language: fenceLang }).value));
            } else {
              out.push(...fenceBuf.map(l => `<span class="hljs-code">${escapeHtml(l)}</span>`));
            }
          }
          out.push(`<span class="hljs-code">${escapeHtml(line)}</span>`);
          inFence = false;
          fenceLang = '';
        }
        continue;
      }
      if (inFence) {
        fenceBuf.push(line);
        continue;
      }
      if (/^---\s*$/.test(line.trim())) {
        out.push(`<span class="hljs-meta">${escapeHtml(line)}</span>`);
      } else if (/^<!--.*-->$/.test(line.trim())) {
        out.push(`<span class="hljs-comment">${escapeHtml(line)}</span>`);
      } else if (/^#{1,6}\s/.test(line)) {
        out.push(`<span class="hljs-section">${escapeHtml(line)}</span>`);
      } else if (/^>\s?/.test(line)) {
        out.push(`<span class="hljs-quote">${escapeHtml(line)}</span>`);
      } else {
        let h = escapeHtml(line);
        h = h.replace(/^(\s*(?:[-*+]|\d+\.)\s+)/, '<span class="hljs-bullet">$1</span>');
        h = h.replace(/(`[^`]+`)/g, '<span class="hljs-code">$1</span>');
        h = h.replace(/(\*\*[^*]+\*\*)/g, '<span class="hljs-strong">$1</span>');
        h = h.replace(/(\$\$[^$]+\$\$|\$[^$\n]+\$)/g, '<span class="hljs-formula">$1</span>');
        h = h.replace(/(!?\[[^\]]*\]\([^)]+\))/g, '<span class="hljs-link">$1</span>');
        out.push(h);
      }
    }
    return out;
  }

  function highlightCsvText(csv, isTsv) {
    const delim = isTsv ? '\t' : ',';
    const rawLines = csv.split(/\r?\n/);
    let inQuotes = false;
    return rawLines.map((line, lineIdx) => {
      const parts = [];
      let i = 0;
      const n = line.length;
      while (i < n) {
        if (inQuotes) {
          const start = i;
          while (i < n) {
            if (line[i] === '"') {
              if (i + 1 < n && line[i + 1] === '"') {
                i += 2;
              } else {
                i++;
                inQuotes = false;
                break;
              }
            } else {
              i++;
            }
          }
          parts.push(`<span class="hljs-string">${escapeHtml(line.slice(start, i))}</span>`);
        } else if (line[i] === delim) {
          parts.push(`<span class="csv-delim">${escapeHtml(delim)}</span>`);
          i++;
        } else if (line[i] === '"') {
          inQuotes = true;
          const start = i;
          i++;
          while (i < n) {
            if (line[i] === '"') {
              if (i + 1 < n && line[i + 1] === '"') {
                i += 2;
              } else {
                i++;
                inQuotes = false;
                break;
              }
            } else {
              i++;
            }
          }
          parts.push(`<span class="hljs-string">${escapeHtml(line.slice(start, i))}</span>`);
        } else {
          const start = i;
          while (i < n && line[i] !== delim && line[i] !== '"') i++;
          const val = line.slice(start, i);
          if (lineIdx === 0 && state.csvHasHeader) {
            parts.push(`<span class="csv-header">${escapeHtml(val)}</span>`);
          } else if (/^-?\d+(?:\.\d+)?$/.test(val.trim())) {
            parts.push(`<span class="hljs-number">${escapeHtml(val)}</span>`);
          } else {
            parts.push(escapeHtml(val));
          }
        }
      }
      return parts.join('');
    });
  }

  function highlightCodeLines(text, lang) {
    if (lang === 'markdown') return highlightMarkdownText(text);
    if (lang === 'mermaid') return highlightMermaidText(text);
    if (lang === 'csv' || lang === 'tsv') return highlightCsvText(text, lang === 'tsv');
    if (window.hljs && lang !== 'plaintext' && hljs.getLanguage(lang)) {
      return splitHighlightedLines(hljs.highlight(text, { language: lang }).value);
    }
    return escapeHtml(text).split(/\r?\n/);
  }

  function renderCodeView(text, ext, resetControls = true, targetEl = el.contentArea) {
    let wrapLines = !!state.codeWrapLines;
    let htmlPreview = false;
    const isHtml = (ext === 'html' || ext === 'htm');
    const lang = extToLang[ext] || 'plaintext';

    const draw = () => {
      if (resetControls) resetSubbarAll();

      const copyBtn = document.createElement('button');
      copyBtn.textContent = '📋 コピー';
      copyBtn.onclick = async (e) => {
        e.stopPropagation();
        try {
          await navigator.clipboard.writeText(text);
          copyBtn.textContent = '✅ コピー済み';
          setTimeout(() => { copyBtn.textContent = '📋 コピー'; }, 1500);
        } catch (_) {}
      };

      const wrapBtn = document.createElement('button');
      setMenuCheckBtnState(wrapBtn, '↩️ 折り返し', wrapLines);
      wrapBtn.onclick = (e) => { e.stopPropagation(); setCodeWrap(!wrapLines); wrapLines = state.codeWrapLines; draw(); };

      if (!resetControls && el.subbarMoreMenu) {
        el.subbarMoreMenu.querySelectorAll('.code-sub-btn').forEach(b => b.remove());
      }
      copyBtn.classList.add('code-sub-btn');
      wrapBtn.classList.add('code-sub-btn');
      addSubbarMenuBtn(copyBtn);
      addSubbarMenuBtn(wrapBtn);

      if (isHtml && resetControls) {
        const prevBtn = document.createElement('button');
        prevBtn.textContent = htmlPreview ? '📝 ソース表示' : '🌐 HTMLプレビュー';
        prevBtn.className = htmlPreview ? 'active' : '';
        prevBtn.onclick = (e) => { e.stopPropagation(); htmlPreview = !htmlPreview; draw(); };
        addSubbarMenuBtn(prevBtn);
      }

      if (htmlPreview) {
        const iframe = document.createElement('iframe');
        iframe.className = 'html-preview-frame';
        iframe.sandbox = 'allow-scripts';
        iframe.srcdoc = text;
        el.contentArea.innerHTML = '';
        el.contentArea.appendChild(iframe);
        if (targetEl === el.contentArea) restoreOrMountCompareRightPane();
        return;
      }

      const lines = highlightCodeLines(text, lang);
      const rowsHtml = lines.map((lineHtml, idx) =>
        `<tr><td class="ln">${idx + 1}</td><td class="lc">${lineHtml || ' '}</td></tr>`
      ).join('');

      targetEl.innerHTML = `
        <div class="code-viewer ${wrapLines ? 'wrap' : ''}">
          <div class="code-viewer-wrap">
            <table class="code-table"><tbody>${rowsHtml}</tbody></table>
          </div>
        </div>
      `;
      if (targetEl === el.contentArea) restoreOrMountCompareRightPane();
    };
    draw();
  }

  renderFavMenu();
  renderRecentMenu();
  updateFavButtonState();

  // --- Browser Back / Forward History Navigation ---
  window.addEventListener('popstate', async (e) => {
    const st = (e.state && e.state.path) ? e.state : null;
    const hashTarget = parseViewerHash(window.location.hash);
    if (hashTarget.vcs === 'diff' && hashTarget.file && state.files.has(hashTarget.file)) {
      const restored = await restoreVcsDiffFromHash(hashTarget, { skipHistory: true });
      if (restored) return;
    } else if (st && st.vcs === 'diff' && st.path && state.files.has(st.path)) {
      const restored = await restoreVcsDiffFromHash({
        file: st.path,
        vcs: 'diff',
        oldOid: st.oldOid || 'none',
        newOid: st.newIsWorktree ? 'worktree' : (st.newOid || ''),
        diffMode: st.diffMode || 'split'
      }, { skipHistory: true });
      if (restored) return;
    }

    const wasVcsMode = !!state.vcsMode;
    if (wasVcsMode) {
      state.vcsMode = null;
      updateVcsBanner();
    }

    const parsed = st ? { file: st.path, anchor: st.anchor || '' } : hashTarget;
    if (!parsed.file || !state.files.has(parsed.file)) return;
    const targetPres = (st && typeof st.presentationMode === 'boolean') ? st.presentationMode : null;
    const targetCompare = (st && typeof st.compare === 'string') ? st.compare : (hashTarget.compare || '');
    const nextCompare = (targetPres !== true && targetCompare && state.files.has(targetCompare)) ? targetCompare : null;
    const compareChanged = nextCompare !== (state.compareRightPath || null);
    if (compareChanged) {
      if (targetPres === true && state.compareRightPath) {
        unwrapCompareSplitForPresentation();
        state.compareRightShowRaw = false;
      }
      state.compareRightPath = nextCompare;
      state.compareRightPaneEl = null;
      saveCompareRightStorage(state.compareRightPath);
      renderFileList();
    }
    if (targetPres === true) {
      state.presentationMode = true;
      state.presShowOutline = false;
      try { localStorage.setItem('mv_presentation_mode', 'true'); } catch (_) {}
      requestPresentationFullscreen();
    } else if (targetPres === false) {
      if (state.presentationMode) {
        exitPresentationMode();
      }
      if (typeof st.fileViewMode === 'boolean') {
        state.fileViewMode = st.fileViewMode;
        try { localStorage.setItem('mv_file_view_mode', state.fileViewMode ? 'true' : 'false'); } catch (_) {}
        applyFileViewMode();
      }
    }
    if (parsed.file !== state.activePath || wasVcsMode || compareChanged) {
      const parts = parsed.file.split('/');
      for (let i = 0; i < parts.length - 1; i++) {
        state.collapsedDirs.delete(parts.slice(0, i + 1).join('/'));
      }
      await openFile(parsed.file, {
        skipHistory: true,
        anchor: parsed.anchor,
        restoreScrollTop: (st && typeof st.scrollTop === 'number') ? st.scrollTop : undefined,
        restoreCsvScrollTop: (st && typeof st.csvScrollTop === 'number') ? st.csvScrollTop : undefined,
        restoreSlideIndex: (st && typeof st.slideIndex === 'number') ? st.slideIndex : undefined,
        restoreSlideGrid: (targetPres === true)
          ? ((st && typeof st.slideGrid === 'boolean') ? st.slideGrid : false)
          : ((st && typeof st.slideGrid === 'boolean') ? st.slideGrid : undefined)
      });
    } else if (st && typeof st.scrollTop === 'number') {
      if (state.activeMarpSlides && typeof st.slideGrid === 'boolean' && st.slideGrid !== state.slideGrid) {
        state.slideGrid = st.slideGrid;
      }
      if (state.activeMarpSlides && !state.slideGrid) {
        const nextIdx = typeof st.slideIndex === 'number' ? st.slideIndex : (parsed.anchor ? findMarpSlideIndexForAnchor(state.activeMarpSlides.slidesRaw, parsed.anchor) : 0);
        if (nextIdx >= 0 && nextIdx !== state.slideIndex) {
          state.slideIndex = nextIdx;
          await renderMarkdownFile(state.activeMarpSlides.rawText, state.activeMarpSlides.filePath);
        }
      }
      el.contentArea.scrollTop = st.scrollTop;
      if (state.outlineScrollHandler) state.outlineScrollHandler();
      updateScrollTopBtn();
    } else if (parsed.anchor) {
      if (state.activeMarpSlides && !state.slideGrid) {
        const idx = findMarpSlideIndexForAnchor(state.activeMarpSlides.slidesRaw, parsed.anchor);
        if (idx >= 0 && idx !== state.slideIndex) {
          state.slideIndex = idx;
          await renderMarkdownFile(state.activeMarpSlides.rawText, state.activeMarpSlides.filePath);
        }
      }
      scrollToHeadingAnchor(parsed.anchor);
    } else {
      if (state.activeMarpSlides && !state.slideGrid && state.slideIndex !== 0) {
        state.slideIndex = 0;
        await renderMarkdownFile(state.activeMarpSlides.rawText, state.activeMarpSlides.filePath);
      }
      el.contentArea.scrollTo({ top: 0, behavior: 'smooth' });
    }
    if (state.presentationMode) {
      applyPresentationMode();
      applyPresToolState();
      applyOutlineState();
      updateScrollTopBtn();
      updatePresentationSlideScale();
      syncPresCanvas();
      requestAnimationFrame(updatePresentationSlideScale);
    }
  });

  // --- Restore last folder on load ---
  (async () => {
    try {
      const savedHandle = await loadDirHandle();
      if (!savedHandle) return;
      let lastFile = null;
      try { lastFile = localStorage.getItem('mv_last_file'); } catch (_) {}
      const hashTarget = parseViewerHash(window.location.hash);
      const preferFile = (hashTarget.file && hashTarget.file) || lastFile;
      const perm = await savedHandle.queryPermission({ mode: 'read' });
      if (perm === 'granted') {
        await loadFromDirHandle(savedHandle, preferFile);
        return;
      }
      if (el.restoreBanner) {
        el.restoreBanner.style.display = 'block';
        el.restoreBanner.innerHTML = `
          <div style="margin-bottom:8px;font-weight:600;">前回のフォルダ「${escapeHtml(savedHandle.name)}」が記憶されています</div>
          <button class="primary" id="restoreFolderBtn">🔄 前回のフォルダを再開</button>
        `;
        document.getElementById('restoreFolderBtn').onclick = async () => {
          const res = await savedHandle.requestPermission({ mode: 'read' });
          if (res === 'granted') {
            const curHash = parseViewerHash(window.location.hash);
            await loadFromDirHandle(savedHandle, curHash.file || lastFile);
          }
        };
      }
    } catch (err) {
      console.warn('Restore check failed:', err);
    } finally {
      document.documentElement.classList.remove('mv-restoring', 'mv-restoring-file-view');
    }
  })();

  async function focusRightPaneForFile(path) {
    if (path && path !== state.activePath) {
      await openFile(path);
    }
    if (el.contentArea) el.contentArea.focus({ preventScroll: true });
  }

  // --- Tree Keyboard Navigation ---
  el.fileList.addEventListener('keydown', (e) => {
    const items = state.visibleTreeItems;
    if (!items.length) return;
    if (!['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Enter', ' '].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();

    let idx = items.findIndex(it => it.path === state.selectedTreePath);
    if (idx === -1) idx = 0;
    const curr = items[idx];

    if (e.key === 'ArrowDown') {
      const next = items[Math.min(items.length - 1, idx + 1)];
      state.selectedTreePath = next.path;
      if (next.type === 'file') openFile(next.path);
      else renderFileList();
    } else if (e.key === 'ArrowUp') {
      const prev = items[Math.max(0, idx - 1)];
      state.selectedTreePath = prev.path;
      if (prev.type === 'file') openFile(prev.path);
      else renderFileList();
    } else if (e.key === 'ArrowRight') {
      if (curr.type === 'dir') {
        if (curr.collapsed) {
          state.collapsedDirs.delete(curr.path);
          renderFileList();
        } else if (idx + 1 < items.length && items[idx + 1].parentPath === curr.path) {
          const child = items[idx + 1];
          state.selectedTreePath = child.path;
          if (child.type === 'file') openFile(child.path);
          else renderFileList();
        }
      } else {
        focusRightPaneForFile(curr.path);
      }
    } else if (e.key === 'ArrowLeft') {
      if (curr.type === 'dir' && !curr.collapsed) {
        state.collapsedDirs.add(curr.path);
        renderFileList();
      } else if (curr.parentPath) {
        state.selectedTreePath = curr.parentPath;
        renderFileList();
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (curr.type === 'dir') {
        if (curr.collapsed) state.collapsedDirs.delete(curr.path);
        else state.collapsedDirs.add(curr.path);
        renderFileList();
      } else if (e.key === ' ') {
        focusRightPaneForFile(curr.path);
      } else {
        openFile(curr.path);
      }
    }
  });

  // --- Pane Width Resize & Persistence ---
  function initPaneResizer({ resizer, target, cssVar, storageKey, defaultW, minW, maxSavedW, resizingClassTarget = null, computeWidth }) {
    if (!resizer || !target) return;
    let currentW = defaultW;
    const savedW = storage.getNum(storageKey);
    if (savedW && savedW >= minW && savedW <= maxSavedW) {
      currentW = savedW;
      target.style.setProperty(cssVar, `${savedW}px`);
    }
    let isResizing = false;
    resizer.addEventListener('mousedown', (e) => {
      e.preventDefault();
      isResizing = true;
      if (resizingClassTarget) resizingClassTarget.classList.add('resizing');
      resizer.classList.add('dragging');
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    });
    window.addEventListener('mousemove', (e) => {
      if (!isResizing) return;
      const newW = Math.round(computeWidth(e, target));
      currentW = newW;
      target.style.setProperty(cssVar, `${newW}px`);
    });
    window.addEventListener('mouseup', () => {
      if (!isResizing) return;
      isResizing = false;
      if (resizingClassTarget) resizingClassTarget.classList.remove('resizing');
      resizer.classList.remove('dragging');
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      storage.set(storageKey, currentW);
    });
  }

  initPaneResizer({
    resizer: el.sidebarResizer,
    target: el.sidebar,
    cssVar: '--sidebar-w',
    storageKey: 'mv_sidebar_width',
    defaultW: 280,
    minW: 160,
    maxSavedW: 800,
    resizingClassTarget: el.sidebar,
    computeWidth: (e) => {
      const maxW = Math.max(240, window.innerWidth - 280);
      return Math.max(160, Math.min(maxW, e.clientX));
    }
  });

  initPaneResizer({
    resizer: el.outlineResizer,
    target: el.outlineDock,
    cssVar: '--outline-w',
    storageKey: 'mv_outline_width',
    defaultW: 240,
    minW: 150,
    maxSavedW: 560,
    resizingClassTarget: el.outlineDock,
    computeWidth: (e, dock) => {
      const dockLeft = dock.getBoundingClientRect().left;
      const maxW = Math.max(200, Math.min(560, window.innerWidth - dockLeft - 240));
      return Math.max(150, Math.min(maxW, e.clientX - dockLeft));
    }
  });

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
    const d = new Date(ts * 1000);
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

  async function openPastVersion(commit, path) {
    if (!state.vcs || !state.vcs.reader) return;
    const fileObj = await state.vcs.reader.readFileAtCommit(commit.oid, path);
    if (!fileObj) {
      alert(`${commit.shortOid} の時点では ${path} は存在しませんでした。`);
      return;
    }
    const name = path.split('/').pop() || path;
    const virtualFile = new File([fileObj.bytes], name, { lastModified: (commit.timestamp || 0) * 1000 });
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
    if (el.currentPath) el.currentPath.textContent = path;
    updateDocumentTitle();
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
      ? `<div class="vcs-jj-summary">${parsed.logSections.map(s => `<div class="vcs-jj-row"><span class="vcs-jj-label">${escapeHtml(s.label)}</span><span>${escapeHtml(s.text)}</span></div>`).join('')}</div>`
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
      isHeadDirty = headBytes ? !bytesEqual(headBytes, workBytes) : true;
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

  async function renderVcsRepoScope({ refBannerHtml, bindBackHeadBtn, refsMap, startOid }) {
    const commits = await state.vcs.reader.getLog({ limit: 30, startOid });
    if (!commits.length) {
      el.vcsDockBody.innerHTML = refBannerHtml + `<div class="vcs-notice">コミット履歴がありません。</div>`;
      bindBackHeadBtn();
      return;
    }
    const diffOldOid = state.vcsMode?.type === 'diff' ? state.vcsMode.oldOid : null;
    const diffNewOid = state.vcsMode?.type === 'diff' ? state.vcsMode.newOid : null;
    el.vcsDockBody.innerHTML = refBannerHtml + commits.map(c => renderCommitCardHtml(c, {
      showFiles: state.vcsExpandedCommit === c.oid,
      diffRole: c.oid === diffNewOid ? 'new' : (c.oid === diffOldOid ? 'old' : null),
      refsMap
    })).join('');
    bindBackHeadBtn();
    const commitMap = new Map(commits.map(c => [c.oid, c]));
    el.vcsDockBody.querySelectorAll('[data-vcs-action="toggle-files"]').forEach(btn => {
      btn.addEventListener('click', () => {
        const oid = btn.dataset.oid;
        state.vcsExpandedCommit = state.vcsExpandedCommit === oid ? null : oid;
        renderVcsDock();
      });
    });
    if (state.vcsExpandedCommit && commitMap.has(state.vcsExpandedCommit)) {
      await renderVcsRepoChangedFiles(commitMap.get(state.vcsExpandedCommit));
    }
  }

  async function renderVcsDock() {
    if (!el.vcsDockBody || !state.vcs) return;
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
    }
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

  function isIgnoredByGitignore(relPath, gitignoreMap) {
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
      const fileRes = evalGitignoreRules(rules, subPath, false);
      if (fileRes !== null) ignored = fileRes;
    }
    return ignored;
  }

  const FS_BINARY_EXTS = new Set(['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp', 'ico']);
  const FS_EXT_CATEGORIES = {
    doc: new Set(['md', 'markdown', 'txt', 'yaml', 'yml', 'toml', 'ini', 'conf', 'env', 'diff', 'patch']),
    render: new Set(['html', 'htm', 'svg', 'mmd', 'mermaid', 'css', 'scss', 'less', 'tex', 'latex', 'srt', 'vtt']),
    data: new Set(['json', 'jsonl', 'xml', 'csv', 'tsv', 'log']),
    lang: new Set(['js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'rb', 'go', 'rs', 'java', 'kt', 'c', 'cpp', 'h', 'hpp', 'cs', 'php', 'sh', 'bash', 'zsh', 'ps1', 'bat', 'cmd', 'sql', 'dockerfile', 'makefile'])
  };
  function getFolderSearchCategory(ext) {
    if (FS_EXT_CATEGORIES.doc.has(ext)) return 'doc';
    if (FS_EXT_CATEGORIES.render.has(ext)) return 'render';
    if (FS_EXT_CATEGORIES.data.has(ext)) return 'data';
    return 'lang';
  }
  const FS_MAX_FILE_BYTES = 5 * 1024 * 1024;
  const FS_MAX_MATCHES_PER_FILE = 200;
  const FS_MAX_TOTAL_MATCHES = 5000;
  const FS_CONCURRENCY = 6;
  const FS_STORAGE_KEYS = {
    gitignore: 'mv_fs_gitignore',
    caseSensitive: 'mv_fs_case',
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

  function openFolderSearchModal() {
    if (!el.folderSearchModal) return;
    closeFileDropdown();
    loadFolderSearchOptions();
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

  function closeFolderSearchModal() {
    if (!el.folderSearchModal) return;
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
    if (el.folderSearchPreviewModeBtn) {
      el.folderSearchPreviewModeBtn.style.display = isMd ? '' : 'none';
      const rendered = !!state.folderSearch.previewRendered;
      el.folderSearchPreviewModeBtn.textContent = rendered ? '📝 Raw表示' : '✨ プレビュー';
      el.folderSearchPreviewModeBtn.classList.toggle('active', rendered);
      el.folderSearchPreviewModeBtn.title = rendered ? 'Raw表示に切り替え' : 'レンダリング済みプレビューに切り替え';
    }

    let rawText = state.folderSearch.textCache.get(path);
    if (rawText === undefined) {
      rawText = await info.file.text();
      if (previewSeq !== state.folderSearch.previewSeq) return;
      state.folderSearch.textCache.set(path, rawText);
    }

    const query = el.folderSearchInput ? el.folderSearchInput.value : '';
    const caseSensitive = !!(el.folderSearchCaseChk && el.folderSearchCaseChk.checked);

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
          stEl.textContent = combinedCss;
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

  function renderFolderSearchResults(results) {
    if (!el.folderSearchResults) return;
    if (!results.length) {
      el.folderSearchResults.innerHTML = '<div class="fs-empty-hint">一致する結果が見つかりませんでした。</div>';
      resetFolderSearchPreview();
      return;
    }
    const frag = document.createDocumentFragment();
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
    const enabledCats = {
      doc: !el.folderSearchCatDocChk || el.folderSearchCatDocChk.checked,
      render: !el.folderSearchCatRenderChk || el.folderSearchCatRenderChk.checked,
      data: !el.folderSearchCatDataChk || el.folderSearchCatDataChk.checked,
      lang: !el.folderSearchCatLangChk || el.folderSearchCatLangChk.checked
    };

    const candidates = [];
    let skippedBigOrIgnored = 0;
    for (const [path, info] of state.files.entries()) {
      if (FS_BINARY_EXTS.has(info.ext)) continue;
      if (!enabledCats[getFolderSearchCategory(info.ext)]) continue;
      if (useGitignore && isIgnoredByGitignore(path, state.gitignoreMap)) {
        skippedBigOrIgnored++;
        continue;
      }
      if (info.file && info.file.size > FS_MAX_FILE_BYTES) {
        skippedBigOrIgnored++;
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
          const text = await info.file.text();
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
          if (fileMatches.length) {
            state.folderSearch.textCache.set(path, text);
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
    state.folderSearch.results = foundFiles;

    if (el.folderSearchStatus) {
      const capSuffix = capped ? ' (上限到達)' : '';
      const skipSuffix = skippedBigOrIgnored > 0 ? ` / 除外 ${skippedBigOrIgnored}` : '';
      el.folderSearchStatus.textContent = `${foundFiles.length} ファイル・${totalMatches} 件一致 (対象 ${candidates.length} ファイル${skipSuffix})${capSuffix}`;
    }

    renderFolderSearchResults(foundFiles);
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
  [el.folderSearchGitignoreChk, el.folderSearchCaseChk, el.folderSearchCatDocChk, el.folderSearchCatRenderChk, el.folderSearchCatDataChk, el.folderSearchCatLangChk].forEach(chk => {
    if (chk) chk.addEventListener('change', saveFolderSearchOptions);
  });
  if (el.folderSearchPreviewModeBtn) {
    el.folderSearchPreviewModeBtn.addEventListener('click', () => {
      state.folderSearch.previewRendered = !state.folderSearch.previewRendered;
      if (state.folderSearch.selectedPath) {
        renderFolderSearchPreview(state.folderSearch.selectedPath, state.folderSearch.selectedLine);
      }
    });
  }
  if (el.folderSearchOpenMainBtn) {
    el.folderSearchOpenMainBtn.addEventListener('click', async () => {
      const targetPath = state.folderSearch.selectedPath;
      if (!targetPath) return;
      const rawQuery = el.folderSearchInput ? el.folderSearchInput.value : '';
      const parsed = parseFolderSearchQuery(rawQuery);
      const findTerm = parsed.allPositiveTerms[0] || rawQuery;
      const caseSensitive = !!(el.folderSearchCaseChk && el.folderSearchCaseChk.checked);
      closeFolderSearchModal();
      await openFile(targetPath);
      if (findTerm) {
        state.findQuery = findTerm;
        state.findCase = caseSensitive;
        if (el.findInput) el.findInput.value = findTerm;
        if (el.findCaseBtn) el.findCaseBtn.classList.toggle('active', caseSensitive);
        runDocumentFind(false);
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
