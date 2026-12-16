/**
 * 01-core-state.js — アプリ全体の初期化、定数、状態管理（state）、DOM参照（el）、テーマ・IndexedDB・表示モード制御
 * 依存: なし（IIFEの先頭ファイル。02〜09のすべてのファイルから参照される）
 */
(() => {
  function isViewerDarkTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark';
  }

  function buildMermaidConfig(isDark) {
    const shadow = isDark ? '0 3px 6px rgba(0, 0, 0, 0.48)' : '0 3px 5px rgba(0, 0, 0, 0.22)';
    const edgeBg = isDark ? 'rgba(48, 54, 61, 0.9)' : 'rgba(232, 232, 232, 0.85)';
    return {
      startOnLoad: false,
      theme: isDark ? 'dark' : 'default',
      securityLevel: 'strict',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic UI", Meiryo, sans-serif',
      flowchart: { wrappingWidth: 300, nodeSpacing: 50, rankSpacing: 50, subGraphTitleMargin: { top: 8, bottom: 8 } },
      state: { wrappingWidth: 320, nodeSpacing: 85, rankSpacing: 65 },
      themeCSS: [
        `.node rect, .node circle, .node ellipse, .node polygon, .node path, .cluster rect { filter: drop-shadow(${shadow}); }`,
        `.edgeLabel .labelBkg:has(> span.edgeLabel:not(:empty)) { display: inline-block; background-color: ${edgeBg} !important; border-radius: 3px; padding: 1px 2px; }`,
        '.edgeLabel span.edgeLabel { background-color: transparent !important; font-size: 12.5px; line-height: 1.4; }',
        '.edgeLabel p { background-color: transparent !important; line-height: 1.4; margin: 0; }'
      ].join('\n')
    };
  }

  function applyMermaidConfig(isDark) {
    mermaid.initialize(buildMermaidConfig(!!isDark));
  }

  applyMermaidConfig(isViewerDarkTheme());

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
    fileScrollPositions: new Map(),
    fileSlideIndices: new Map(),
    autoReload: true,
    autoReloadRunning: false,
    showAllFiles: storage.getBool('mv_show_all_files', false),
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
    marpTempTheme: null,
    csvEncoding: 'utf-8',
    csvEncodingManual: false,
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
    configRaw: savedShowRaw,
    domRaw: savedShowRaw,
    styleRaw: savedShowRaw,
    diffRaw: savedShowRaw,
    logRaw: savedShowRaw,
    findEnabled: false,
    findQuery: '',
    findCase: false,
    findMatches: [],
    findIndex: -1,
    csvFindApi: null,
    virtualFindApi: null,
    virtualFindSeq: 0,
    virtualFindSignal: null,
    virtualFindLastKey: '',
    virtualFindTruncated: false,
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
    paneWeights: (() => {
      const def = { outline: 20, mainLeft: 56, compareRight: 56 };
      try {
        const raw = localStorage.getItem('mv_pane_weights');
        if (raw) {
          const p = JSON.parse(raw);
          if (p && p.outline > 0 && p.mainLeft > 0 && p.compareRight > 0) {
            return { outline: Number(p.outline), mainLeft: Number(p.mainLeft), compareRight: Number(p.compareRight) };
          }
        }
        const cmpRatio = Number(localStorage.getItem('mv_compare_ratio'));
        if (cmpRatio >= 20 && cmpRatio <= 80) {
          const pair = def.mainLeft + def.compareRight;
          def.mainLeft = Number((pair * (cmpRatio / 100)).toFixed(2));
          def.compareRight = Number((pair * ((100 - cmpRatio) / 100)).toFixed(2));
        }
      } catch (_) {}
      return def;
    })(),
    lastFullAutoReloadAt: 0,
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
    showAllFilesBtn: document.getElementById('showAllFilesBtn'),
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
    currentBreadcrumb: document.getElementById('currentBreadcrumb'),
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
    emptyOpenFolderBtn: document.getElementById('emptyOpenFolderBtn'),
    emptyOpenFilesBtn: document.getElementById('emptyOpenFilesBtn'),
    emptyOpenGuideBtn: document.getElementById('emptyOpenGuideBtn'),
    welcomeFileError: document.getElementById('welcomeFileError'),
    emptyBrowserNote: document.getElementById('emptyBrowserNote'),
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
    modalFileError: document.getElementById('modalFileError'),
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
    openShortcutsBtn: document.getElementById('openShortcutsBtn'),
    shortcutsModal: document.getElementById('shortcutsModal'),
    shortcutsCloseBtn: document.getElementById('shortcutsCloseBtn'),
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
    resetSettingsBtn: document.getElementById('resetSettingsBtn'),
    resetSettingsModal: document.getElementById('resetSettingsModal'),
    resetSettingsCancelBtn: document.getElementById('resetSettingsCancelBtn'),
    resetSettingsOkBtn: document.getElementById('resetSettingsOkBtn'),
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
    marpTempThemeBanner: document.getElementById('marpTempThemeBanner'),
    marpTempThemeBannerText: document.getElementById('marpTempThemeBannerText'),
    marpTempThemeResetBtn: document.getElementById('marpTempThemeResetBtn'),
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
    folderSearchModalTitle: document.getElementById('folderSearchModalTitle'),
    folderSearchCloseBtn: document.getElementById('folderSearchCloseBtn'),
    folderSearchInput: document.getElementById('folderSearchInput'),
    folderSearchClearBtn: document.getElementById('folderSearchClearBtn'),
    folderSearchRunBtn: document.getElementById('folderSearchRunBtn'),
    folderSearchStopBtn: document.getElementById('folderSearchStopBtn'),
    folderSearchGitignoreChk: document.getElementById('folderSearchGitignoreChk'),
    folderSearchCaseChk: document.getElementById('folderSearchCaseChk'),
    folderSearchSubdirOpt: document.getElementById('folderSearchSubdirOpt'),
    folderSearchSubdirChk: document.getElementById('folderSearchSubdirChk'),
    folderSearchSubdirTip: document.getElementById('folderSearchSubdirTip'),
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
    folderSearchPreviewBody: document.getElementById('folderSearchPreviewBody'),
    topbarPinsContainer: document.getElementById('topbarPinsContainer'),
    pinFileBtn: document.getElementById('pinFileBtn'),
    pinMissingModal: document.getElementById('pinMissingModal'),
    pinMissingMsg: document.getElementById('pinMissingMsg'),
    pinMissingCloseBtn: document.getElementById('pinMissingCloseBtn'),
    restorePickModal: document.getElementById('restorePickModal'),
    restorePickDesc: document.getElementById('restorePickDesc'),
    restorePickList: document.getElementById('restorePickList'),
    restorePickOtherBtn: document.getElementById('restorePickOtherBtn'),
    restorePickCloseBtn: document.getElementById('restorePickCloseBtn'),
    dupFolderWarnModal: document.getElementById('dupFolderWarnModal'),
    dupFolderWarnMsg: document.getElementById('dupFolderWarnMsg'),
    dupFolderWarnCancelBtn: document.getElementById('dupFolderWarnCancelBtn'),
    dupFolderWarnOkBtn: document.getElementById('dupFolderWarnOkBtn')
  };

  const GUIDE_HANDLE_KEY = 'guideDir';

  // Theme toggle & persistence
  function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    el.themeToggleBtn.textContent = isDark ? '☀️ ライトモード' : '🌙 ダークモード';
    applyMermaidConfig(isDark);
  }
  const savedTheme = storage.get('mv_theme');
  if (savedTheme === 'dark' || savedTheme === 'light') applyTheme(savedTheme);

  el.themeToggleBtn.addEventListener('click', () => {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const nextTheme = isDark ? 'light' : 'dark';
    applyTheme(nextTheme);
    storage.set('mv_theme', nextTheme);
    closeTopbarMoreMenu();
    if (typeof rerenderMermaidForTheme === 'function') rerenderMermaidForTheme();
  });

  function savePaneWeights() {
    try {
      localStorage.setItem('mv_pane_weights', JSON.stringify(state.paneWeights));
      const pair = state.paneWeights.mainLeft + state.paneWeights.compareRight;
      if (pair > 0) {
        const pct = Math.max(20, Math.min(80, (state.paneWeights.mainLeft / pair) * 100));
        localStorage.setItem('mv_compare_ratio', pct.toFixed(1));
      }
    } catch (_) {}
  }

  function getProportionalPaneState(options = {}) {
    const appBody = document.querySelector('.app-body');
    const totalW = appBody ? appBody.clientWidth : window.innerWidth;
    const sidebarVisible = !!(el.sidebar && !el.sidebar.classList.contains('collapsed') && getComputedStyle(el.sidebar).display !== 'none');
    let sidebarW = 0;
    if (sidebarVisible) {
      const varW = parseFloat(getComputedStyle(el.sidebar).getPropertyValue('--sidebar-w'));
      sidebarW = Number.isFinite(varW) && varW > 0 ? varW : el.sidebar.getBoundingClientRect().width;
    }
    const resizerVisible = !!(el.sidebarResizer && getComputedStyle(el.sidebarResizer).display !== 'none');
    const resizerW = resizerVisible ? (el.sidebarResizer.getBoundingClientRect().width || 5) : 0;

    const vcsOpen = !!(el.vcsDock && !el.vcsDock.classList.contains('hidden'));
    let vcsW = 0;
    if (vcsOpen) {
      const varVcs = parseFloat(getComputedStyle(el.vcsDock).getPropertyValue('--vcs-w'));
      vcsW = Number.isFinite(varVcs) && varVcs > 0 ? varVcs : (el.vcsDock.getBoundingClientRect().width || 340);
    }

    const availW = Math.max(280, totalW - sidebarW - resizerW - vcsW);

    const outlineOpen = !!(el.outlineDock && !el.outlineDock.classList.contains('hidden') && !el.outlineDock.classList.contains('collapsed'));
    const rightPane = el.contentArea ? el.contentArea.querySelector(':scope > .compare-split > .compare-pane-right') : null;
    const compareOpen = options.compareClosing ? false : !!(rightPane && !rightPane.classList.contains('is-collapsed'));
    return { availW, outlineOpen, compareOpen, rightPane };
  }

  function applyProportionalPaneWidths(options = {}) {
    if (document.body.classList.contains('presentation-mode')) return;
    const { availW, outlineOpen, compareOpen, rightPane } = getProportionalPaneState(options);
    if (availW <= 0) return;

    const w = state.paneWeights;
    const savedOutlineW = storage.getNum('mv_outline_width');
    const baseOutlineW = (Number.isFinite(savedOutlineW) && savedOutlineW >= 150 && savedOutlineW <= 560) ? savedOutlineW : 280;
    let outlinePx = outlineOpen ? baseOutlineW : 0;
    const minMainTotal = compareOpen ? 400 : 220;
    const maxSideTotal = Math.max(0, availW - minMainTotal);
    if (outlinePx > maxSideTotal) {
      outlinePx = Math.max(120, maxSideTotal);
    }

    if (outlineOpen && el.outlineDock && !options.skipOutline) {
      el.outlineDock.style.setProperty('--outline-w', `${outlinePx}px`);
    }
    if (compareOpen && rightPane && !options.skipCompare) {
      const pair = w.mainLeft + w.compareRight;
      if (pair > 0) {
        const rightPct = Math.max(20, Math.min(80, (w.compareRight / pair) * 100));
        rightPane.style.setProperty('--cmp-right-w', `${rightPct.toFixed(2)}%`);
      }
    }
    if (typeof updatePresentationSlideScale === 'function') {
      requestAnimationFrame(updatePresentationSlideScale);
    }
  }

  function updatePaneWeightFromDrag(paneKey, newPx) {
    const { availW, outlineOpen, compareOpen } = getProportionalPaneState();
    if (availW <= 0) return;
    const w = state.paneWeights;
    const totalWeight = (outlineOpen ? w.outline : 0) + w.mainLeft + (compareOpen ? w.compareRight : 0);
    if (totalWeight <= 0) return;
    const pairSum = w[paneKey] + w.mainLeft;
    const targetWeight = (newPx / availW) * totalWeight;
    const clamped = Math.max(6, Math.min(pairSum - 10, targetWeight));
    w[paneKey] = Number(clamped.toFixed(2));
    w.mainLeft = Number((pairSum - w[paneKey]).toFixed(2));
  }

  window.addEventListener('resize', () => applyProportionalPaneWidths());

  el.toggleSidebarBtn.addEventListener('click', () => {
    el.sidebar.classList.toggle('collapsed');
    applyProportionalPaneWidths();
  });

  function collapseSidebarImmediate() {
    if (!el.sidebar || el.sidebar.classList.contains('collapsed')) return;
    el.sidebar.style.transition = 'none';
    el.sidebar.classList.add('collapsed');
    void el.sidebar.offsetWidth;
    el.sidebar.style.transition = '';
  }


  // --- Multi-Tab Tracking & Hybrid Persistence ---
  const ACTIVE_TABS_KEY = 'mv_active_tabs';
  const TAB_SESSIONS_KEY = 'mv_tab_sessions';
  const TAB_ID_SESSION_KEY = 'mv_tab_id';
  const TAB_HEARTBEAT_MS = 10000;
  const TAB_STALE_MS = 150000;

  function generateTabId() {
    return `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function readActiveTabsMap() {
    try {
      const raw = localStorage.getItem(ACTIVE_TABS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      if (!parsed || typeof parsed !== 'object') return {};
      const now = Date.now();
      const cleaned = {};
      for (const [tid, info] of Object.entries(parsed)) {
        if (info && typeof info.updatedAt === 'number' && (now - info.updatedAt) < TAB_STALE_MS) {
          cleaned[tid] = info;
        }
      }
      return cleaned;
    } catch (_) {
      return {};
    }
  }

  function writeActiveTabsMap(map) {
    try {
      localStorage.setItem(ACTIVE_TABS_KEY, JSON.stringify(map));
    } catch (_) {}
  }

  const CURRENT_TAB_ID = (() => {
    let tid = '';
    try { tid = sessionStorage.getItem(TAB_ID_SESSION_KEY) || ''; } catch (_) {}
    const activeMap = readActiveTabsMap();
    // If another live tab already owns this tabId (e.g. Chrome Duplicate Tab), assign a new one
    if (!tid || activeMap[tid]) {
      tid = generateTabId();
    }
    try { sessionStorage.setItem(TAB_ID_SESSION_KEY, tid); } catch (_) {}
    return tid;
  })();

  function getCurrentTabDirName() {
    return state.dirHandle ? (state.dirHandle.name || '') : (state.rootFolderName || '');
  }

  function updateActiveTabRegistry(dirName = getCurrentTabDirName()) {
    const map = readActiveTabsMap();
    map[CURRENT_TAB_ID] = {
      dirName: dirName || '',
      updatedAt: Date.now()
    };
    writeActiveTabsMap(map);
  }

  function removeActiveTabRegistry() {
    const map = readActiveTabsMap();
    if (Object.prototype.hasOwnProperty.call(map, CURRENT_TAB_ID)) {
      delete map[CURRENT_TAB_ID];
      writeActiveTabsMap(map);
    }
  }

  function getOtherActiveTabs() {
    const map = readActiveTabsMap();
    const list = [];
    for (const [tid, info] of Object.entries(map)) {
      if (tid !== CURRENT_TAB_ID && info) {
        list.push({ tabId: tid, dirName: info.dirName || '', updatedAt: info.updatedAt });
      }
    }
    return list;
  }

  updateActiveTabRegistry('');
  setInterval(() => updateActiveTabRegistry(), TAB_HEARTBEAT_MS);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) updateActiveTabRegistry();
  });
  window.addEventListener('pagehide', removeActiveTabRegistry);

  function getTabSessionMeta(tabId = CURRENT_TAB_ID) {
    try {
      const raw = localStorage.getItem(TAB_SESSIONS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return (parsed && typeof parsed === 'object' && parsed[tabId]) ? parsed[tabId] : null;
    } catch (_) {
      return null;
    }
  }

  function saveTabSessionMeta(patch) {
    try {
      const raw = localStorage.getItem(TAB_SESSIONS_KEY);
      const parsed = (raw ? JSON.parse(raw) : {}) || {};
      const cur = (parsed[CURRENT_TAB_ID] && typeof parsed[CURRENT_TAB_ID] === 'object') ? parsed[CURRENT_TAB_ID] : {};
      parsed[CURRENT_TAB_ID] = { ...cur, ...patch, updatedAt: Date.now() };
      const entries = Object.entries(parsed).sort((a, b) => ((b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0)));
      const trimmed = {};
      for (const [k, v] of entries.slice(0, 20)) trimmed[k] = v;
      localStorage.setItem(TAB_SESSIONS_KEY, JSON.stringify(trimmed));
    } catch (_) {}
  }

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
        const store = tx.objectStore('handles');
        store.put(handle, 'lastDir');
        store.put(handle, `tabDir:${CURRENT_TAB_ID}`);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      localStorage.setItem('mv_last_dir_name', handle.name || '');
      localStorage.setItem('mv_last_session_mode', 'dir');
      localStorage.setItem('mv_last_sidebar_collapsed', 'false');
      updateActiveTabRegistry(handle.name || '');
      saveTabSessionMeta({ mode: 'dir', dirName: handle.name || '' });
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

  async function loadTabDirHandle(tabId = CURRENT_TAB_ID) {
    return loadHandleByKey(`tabDir:${tabId}`);
  }

  async function clearTabDirHandle(tabId = CURRENT_TAB_ID) {
    try {
      const db = await openHandleDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('handles', 'readwrite');
        tx.objectStore('handles').delete(`tabDir:${tabId}`);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    } catch (_) {}
  }

  async function getActiveOtherDirHandles() {
    const others = getOtherActiveTabs().filter(t => t.dirName);
    const results = [];
    for (const t of others) {
      const handle = await loadTabDirHandle(t.tabId);
      results.push({ tabId: t.tabId, dirName: t.dirName, handle: handle || null });
    }
    return results;
  }

  async function isSameDirHandleOrName(handleA, nameA, handleB, nameB) {
    if (handleA && handleB && typeof handleA.isSameEntry === 'function') {
      try {
        return await handleA.isSameEntry(handleB);
      } catch (_) {}
    }
    return !!(nameA && nameB && nameA === nameB);
  }

  async function findOtherTabWithSameDir(targetHandle, targetName = '') {
    const name = targetName || (targetHandle && targetHandle.name) || '';
    if (!targetHandle && !name) return null;
    const activeOthers = await getActiveOtherDirHandles();
    for (const other of activeOthers) {
      if (await isSameDirHandleOrName(targetHandle, name, other.handle, other.dirName)) {
        return other;
      }
    }
    return null;
  }

  let dupFolderWarnResolver = null;
  function resolveDupFolderWarn(accepted) {
    if (el.dupFolderWarnModal) el.dupFolderWarnModal.classList.remove('visible');
    const res = dupFolderWarnResolver;
    dupFolderWarnResolver = null;
    if (typeof res === 'function') res(!!accepted);
  }

  async function confirmOpenFolderIfDuplicate(targetHandle, targetName = '') {
    const conflict = await findOtherTabWithSameDir(targetHandle, targetName);
    if (!conflict) return true;
    const displayName = targetName || (targetHandle && targetHandle.name) || conflict.dirName || 'このフォルダ';
    if (!el.dupFolderWarnModal || !el.dupFolderWarnMsg) return true;
    el.dupFolderWarnMsg.textContent = `フォルダ「${displayName}」は、すでに別のタブで開かれています。このタブでも開きますか？`;
    el.dupFolderWarnModal.classList.add('visible');
    return new Promise((resolve) => {
      dupFolderWarnResolver = resolve;
    });
  }

  const MAX_SESSION_FILES_BYTES = 50 * 1024 * 1024;
  async function saveLastFilesSession(entries, meta = {}) {
    try {
      if (!Array.isArray(entries) || entries.length === 0) return;
      let totalBytes = 0;
      for (const ent of entries) {
        if (ent && ent.file && typeof ent.file.size === 'number') {
          totalBytes += ent.file.size;
        }
      }
      if (totalBytes > MAX_SESSION_FILES_BYTES) {
        const hasHandles = entries.some(ent => ent && ent.handle);
        if (!hasHandles) return;
      }
      const items = entries
        .filter(ent => ent && ent.rel && (ent.file || ent.handle))
        .map(ent => ({
          rel: ent.rel,
          file: totalBytes <= MAX_SESSION_FILES_BYTES ? (ent.file || null) : null,
          handle: ent.handle || null
        }));
      if (!items.length) return;
      const payload = {
        rootFolderName: meta.rootFolderName || '',
        allowUnsupportedFallback: !!meta.allowUnsupportedFallback,
        items
      };
      const db = await openHandleDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('handles', 'readwrite');
        tx.objectStore('handles').put(payload, 'lastFiles');
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      await clearTabDirHandle();
      localStorage.setItem('mv_last_session_mode', 'files');
      localStorage.setItem('mv_last_sidebar_collapsed', meta.rootFolderName ? 'false' : 'true');
      localStorage.removeItem('mv_last_dir_name');
      updateActiveTabRegistry(meta.rootFolderName || '');
      saveTabSessionMeta({ mode: 'files', dirName: meta.rootFolderName || '' });
    } catch (err) {
      console.warn('Failed to save lastFiles session:', err);
    }
  }

  async function loadLastFilesSession() {
    try {
      const db = await openHandleDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('handles', 'readonly');
        const req = tx.objectStore('handles').get('lastFiles');
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch (_) {
      return null;
    }
  }

  async function mapWithConcurrency(items, concurrency, mapper) {
    const results = new Array(items.length);
    let idx = 0;
    const workers = Array.from({ length: Math.min(concurrency, Math.max(1, items.length)) }, async () => {
      while (idx < items.length) {
        const cur = idx++;
        results[cur] = await mapper(items[cur], cur);
      }
    });
    await Promise.all(workers);
    return results;
  }

  async function getFileByRelPathFromDirHandle(dirHandle, relPath) {
    if (!dirHandle || !relPath) return null;
    const parts = String(relPath).split('/').filter(Boolean);
    if (!parts.length) return null;
    let cur = dirHandle;
    for (let i = 0; i < parts.length - 1; i++) {
      cur = await cur.getDirectoryHandle(parts[i]);
    }
    const fh = await cur.getFileHandle(parts[parts.length - 1]);
    return await fh.getFile();
  }

  async function collectDirHandleFiles(dirHandle, options = {}) {
    const includeIgnored = !!options.includeIgnored;
    const gitignoreMap = includeIgnored ? null : new Map();
    const collected = [];
    async function walk(handle, prefix) {
      const entries = [];
      for await (const entry of handle.values()) {
        entries.push(entry);
      }
      if (!includeIgnored && gitignoreMap && typeof compileGitignoreRules === 'function') {
        const giEntry = entries.find(e => e.kind === 'file' && e.name === '.gitignore');
        if (giEntry) {
          try {
            const giFile = await giEntry.getFile();
            const rules = compileGitignoreRules(await giFile.text());
            if (rules.length) {
              gitignoreMap.set(prefix, rules);
            }
          } catch (_) {}
        }
      }
      for (const entry of entries) {
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.kind === 'file') {
          const f = await entry.getFile();
          collected.push({ rel, file: f });
        } else if (entry.kind === 'directory' && !entry.name.startsWith('.git') && entry.name !== '.jj' && entry.name !== 'node_modules') {
          if (!includeIgnored && gitignoreMap && typeof isIgnoredByGitignore === 'function' && isIgnoredByGitignore(rel, gitignoreMap, true)) {
            continue;
          }
          await walk(entry, rel);
        }
      }
    }
    await walk(dirHandle, '');
    return collected;
  }

  async function loadFromDirHandle(dirHandle, preferPath = null, preserveViewState = false) {
    const collected = await collectDirHandleFiles(dirHandle, { includeIgnored: state.showAllFiles });
    state.dirHandle = dirHandle;
    state.rootFolderName = dirHandle.name || '';
    state.lastFullAutoReloadAt = Date.now();
    updateActiveTabRegistry(state.rootFolderName);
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
    if (el.fileMenuBtn) {
      el.fileMenuBtn.classList.remove('open');
      el.fileMenuBtn.setAttribute('aria-expanded', 'false');
    }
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

  // --- Pinned Files per Folder ---
  const PINNED_FILES_STORAGE_KEY = 'mv_pinned_files_by_folder';
  function getPinnedFolderKey() {
    const name = state.dirHandle ? state.dirHandle.name : state.rootFolderName;
    return name ? `dir:${name}` : null;
  }
  function getPinnedFilesMap() {
    try {
      const raw = localStorage.getItem(PINNED_FILES_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_) {
      return {};
    }
  }
  function getPinnedFiles(folderKey = getPinnedFolderKey()) {
    if (!folderKey) return [];
    const map = getPinnedFilesMap();
    const list = map[folderKey];
    return Array.isArray(list) ? list.filter(x => typeof x === 'string' && x) : [];
  }
  function savePinnedFiles(list, folderKey = getPinnedFolderKey()) {
    if (!folderKey) return;
    const map = getPinnedFilesMap();
    if (list.length) map[folderKey] = list;
    else delete map[folderKey];
    try { localStorage.setItem(PINNED_FILES_STORAGE_KEY, JSON.stringify(map)); } catch (_) {}
  }
  function removePinnedFile(path, folderKey = getPinnedFolderKey()) {
    if (!folderKey || !path) return;
    const next = getPinnedFiles(folderKey).filter(p => p !== path);
    savePinnedFiles(next, folderKey);
    updatePinButtonState();
    renderPinnedBar();
  }
  function openPinMissingModal(path) {
    if (el.pinMissingMsg) {
      el.pinMissingMsg.textContent = `ピン留めされていたファイル「${path}」が見つかりませんでした。削除または移動された可能性があるため、ピン留めを解除しました。`;
    }
    if (el.pinMissingModal) el.pinMissingModal.classList.add('visible');
  }
  function closePinMissingModal() {
    if (el.pinMissingModal) el.pinMissingModal.classList.remove('visible');
  }
  function updatePinButtonState(isVirtual = false) {
    if (!el.pinFileBtn) return;
    const folderKey = getPinnedFolderKey();
    const path = state.activePath;
    if (!folderKey || !path || isVirtual) {
      el.pinFileBtn.style.display = 'none';
      el.pinFileBtn.classList.remove('pinned');
      el.pinFileBtn.setAttribute('aria-pressed', 'false');
      return;
    }
    el.pinFileBtn.style.display = 'inline-flex';
    const pinned = getPinnedFiles(folderKey).includes(path);
    el.pinFileBtn.classList.toggle('pinned', pinned);
    el.pinFileBtn.setAttribute('aria-pressed', String(pinned));
    el.pinFileBtn.title = pinned ? 'ピン留めを解除' : 'このファイルをトップバーにピン留め';
  }
  function renderPinnedBar() {
    if (!el.topbarPinsContainer) return;
    const folderKey = getPinnedFolderKey();
    el.topbarPinsContainer.innerHTML = '';
    if (!folderKey) return;
    const list = getPinnedFiles(folderKey);
    for (const pinnedPath of list) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'topbar-pin-item' + (pinnedPath === state.activePath ? ' active' : '');
      btn.title = pinnedPath;
      const fname = pinnedPath.split('/').pop() || pinnedPath;
      const info = state.files.get(pinnedPath);
      const icon = info ? getFileIcon(info.ext, info.isMarp, fname.toLowerCase() === 'datapackage.json', info.supported !== false) : getFileIcon(getExt(pinnedPath));
      btn.innerHTML = `<span style="flex-shrink:0;line-height:1;">${icon}</span><span class="topbar-pin-name">${escapeHtml(fname)}</span>`;
      btn.onclick = async () => {
        if (!state.files.has(pinnedPath)) {
          removePinnedFile(pinnedPath, folderKey);
          openPinMissingModal(pinnedPath);
          return;
        }
        await openFile(pinnedPath);
      };
      el.topbarPinsContainer.appendChild(btn);
    }
  }
  function toggleCurrentFilePin() {
    const folderKey = getPinnedFolderKey();
    const path = state.activePath;
    if (!folderKey || !path) return;
    const list = getPinnedFiles(folderKey);
    const exists = list.includes(path);
    const next = exists ? list.filter(p => p !== path) : [...list, path];
    savePinnedFiles(next, folderKey);
    updatePinButtonState();
    renderPinnedBar();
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
      el.favItemsContainer.innerHTML = '<div class="dropdown-empty">お気に入りフォルダはまだありません</div>';
      return;
    }
    for (const item of list) {
      const btn = document.createElement('button');
      btn.className = 'dropdown-item';
      btn.title = item.path || item.name;
      btn.innerHTML = `<span>⭐</span><span class="recent-name">${escapeHtml(item.name)}</span><span class="recent-kind">フォルダ</span><span class="recent-del" title="お気に入りから削除" aria-label="お気に入りから削除">✕</span>`;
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
          if (!(await confirmOpenFolderIfDuplicate(handle, handle.name))) return;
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
      state.rootFolderName = '';
      collapseSidebarImmediate();
      loadFileEntries([{ rel: f.name, file: f, handle: typeof stored.getFile === 'function' ? stored : null }], false, null, { allowUnsupportedFallback: true });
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
    if (el.subbarMoreBtn) el.subbarMoreBtn.disabled = false;
  }
  function resetSubbarAll() {
    el.subbarControls.innerHTML = '';
    clearSubbarMenu();
    document.body.classList.remove('topbar-scroll-hidden', 'topbar-hover-peek');
  }
  function closeSubbarMoreMenu() {
    if (el.subbarMoreMenu) el.subbarMoreMenu.classList.remove('visible');
    if (el.subbarMoreBtn) {
      el.subbarMoreBtn.classList.remove('open');
      el.subbarMoreBtn.setAttribute('aria-expanded', 'false');
    }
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
    const p = state.activePath || '';
    if (el.currentPath) {
      if (!p) {
        el.currentPath.textContent = '';
        el.currentPath.title = '';
      } else {
        el.currentPath.textContent = p.split('/').pop() || p;
        el.currentPath.title = state.activeSlideTitle ? `${p} (${state.activeSlideTitle})` : p;
      }
    }
    if (el.currentBreadcrumb) {
      const hasRootFolder = !!(state.dirHandle || state.rootFolderName);
      if (!p || state.fileViewMode || !hasRootFolder) {
        el.currentBreadcrumb.innerHTML = '';
        el.currentBreadcrumb.title = '';
      } else {
        const parts = p.split('/').filter(Boolean);
        const segs = parts.map((seg, idx) => {
          const isLast = idx === parts.length - 1;
          return `<span class="subbar-bc-seg${isLast ? ' is-file' : ''}">${escapeHtml(seg)}</span>`;
        });
        segs.unshift('<span class="subbar-bc-seg">/</span>');
        el.currentBreadcrumb.innerHTML = segs.join('<span class="subbar-bc-sep" aria-hidden="true">&gt;</span>');
        el.currentBreadcrumb.title = `/${p}`;
      }
    }
  }

  function setMenuCheckBtnState(btn, label, isActive) {
    if (!btn) return;
    btn.classList.add('has-check');
    btn.setAttribute('role', 'menuitemcheckbox');
    btn.setAttribute('aria-checked', String(!!isActive));
    btn.classList.toggle('active', !!isActive);
    btn.innerHTML = `<span>${escapeHtml(label)}</span><span style="margin-left:auto;width:16px;text-align:center;font-weight:700;color:var(--accent);flex-shrink:0;">${isActive ? '✓' : ''}</span>`;
  }

  function setCompareMenuBtnState(btn, isActive) {
    setMenuCheckBtnState(btn, '⚖️ 比較表示', isActive);
  }

  function getActiveScrollTargets() {
    const area = el.contentArea;
    if (!area) return { mainTarget: null, innerTarget: null, innerSelector: null };
    const leftPane = area.querySelector(':scope > .compare-split > .compare-pane-left');
    const mainTarget = leftPane || area;
    const innerSelectors = ['#csvTableWrap', '.json-table-wrap', '.json-tree-body', '.config-body', '.dom-tree-pane', '.style-body', '.diff-body', '.log-body', '.code-viewer-wrap'];
    let innerTarget = null;
    let innerSelector = null;
    for (const sel of innerSelectors) {
      const found = mainTarget.querySelector(sel);
      if (found && found.scrollHeight > found.clientHeight) {
        innerTarget = found;
        innerSelector = sel;
        break;
      }
    }
    return { mainTarget, innerTarget, innerSelector };
  }

  function captureContentScrollState() {
    const { mainTarget, innerTarget, innerSelector } = getActiveScrollTargets();
    const snap = (node) => {
      if (!node) return null;
      const max = node.scrollHeight - node.clientHeight;
      return {
        top: node.scrollTop,
        ratio: max > 0 ? Math.min(1, Math.max(0, node.scrollTop / max)) : 0
      };
    };
    return {
      main: snap(mainTarget),
      innerSelector,
      inner: snap(innerTarget)
    };
  }

  function restoreContentScrollState(saved) {
    if (!saved) return;
    const apply = () => {
      const area = el.contentArea;
      if (!area) return;
      const leftPane = area.querySelector(':scope > .compare-split > .compare-pane-left');
      const mainTarget = leftPane || area;
      const mainMax = mainTarget ? (mainTarget.scrollHeight - mainTarget.clientHeight) : 0;
      let fallbackRatio = 0;

      if (saved.main && mainTarget && mainMax > 0) {
        mainTarget.scrollTop = saved.main.ratio > 0 ? Math.round(saved.main.ratio * mainMax) : saved.main.top;
      } else if (saved.main && saved.main.ratio > 0) {
        fallbackRatio = saved.main.ratio;
      }

      if (saved.inner && saved.innerSelector) {
        const innerTarget = mainTarget.querySelector(saved.innerSelector);
        if (innerTarget) {
          const innerMax = innerTarget.scrollHeight - innerTarget.clientHeight;
          if (innerMax > 0) {
            innerTarget.scrollTop = saved.inner.ratio > 0 ? Math.round(saved.inner.ratio * innerMax) : saved.inner.top;
          }
        } else if (saved.inner.ratio > 0 && mainTarget && mainMax > 0 && (!saved.main || saved.main.ratio === 0)) {
          mainTarget.scrollTop = Math.round(saved.inner.ratio * mainMax);
        }
      } else if (fallbackRatio > 0 && mainTarget) {
        const codeWrap = mainTarget.querySelector('.code-viewer-wrap');
        if (codeWrap) {
          const codeMax = codeWrap.scrollHeight - codeWrap.clientHeight;
          if (codeMax > 0) codeWrap.scrollTop = Math.round(fallbackRatio * codeMax);
        }
      }
    };
    requestAnimationFrame(() => {
      apply();
      requestAnimationFrame(apply);
    });
  }

  function addCompareAndRawMenuItems({ isRaw, onRedraw }) {
    const cmpBtn = document.createElement('button');
    setCompareMenuBtnState(cmpBtn, state.splitCompare && !isRaw);
    cmpBtn.onclick = (e) => {
      e.stopPropagation();
      const saved = captureContentScrollState();
      if (state.splitCompare) {
        setSplitCompare(false);
        animateCompareRightOut(async () => {
          await Promise.resolve(onRedraw());
          restoreContentScrollState(saved);
        });
      } else {
        state.justOpenedSplitCompare = !state.compareRightPath;
        setSplitCompare(true);
        Promise.resolve(onRedraw()).then(() => restoreContentScrollState(saved));
      }
    };
    addSubbarMenuBtn(cmpBtn);

    const rawBtn = document.createElement('button');
    setMenuCheckBtnState(rawBtn, '📝 Raw表示', isRaw);
    rawBtn.onclick = (e) => {
      e.stopPropagation();
      const saved = captureContentScrollState();
      setShowRaw(!isRaw);
      Promise.resolve(onRedraw()).then(() => restoreContentScrollState(saved));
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
    state.configRaw = v;
    state.domRaw = v;
    state.styleRaw = v;
    state.diffRaw = v;
    state.logRaw = v;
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

  const DROPDOWN_AUTO_CLOSE_DELAY_MS = 6000;
  function bindDropdownHoverAutoClose({ containers, menuEl, isOpen, close, delayMs = DROPDOWN_AUTO_CLOSE_DELAY_MS }) {
    const targets = (containers || []).filter(Boolean);
    if (!targets.length || !menuEl || typeof isOpen !== 'function' || typeof close !== 'function') return null;

    let timer = null;
    let cleanupClosingTimer = null;

    const clearTimer = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };

    const isPointerInside = () => targets.some((node) => node.matches(':hover'));

    const scheduleClose = () => {
      clearTimer();
      if (!menuEl.isConnected || !isOpen()) return;
      timer = setTimeout(() => {
        timer = null;
        if (!menuEl.isConnected || !isOpen() || isPointerInside()) return;
        menuEl.classList.add('is-auto-closing');
        if (cleanupClosingTimer !== null) clearTimeout(cleanupClosingTimer);
        cleanupClosingTimer = setTimeout(() => {
          cleanupClosingTimer = null;
          menuEl.classList.remove('is-auto-closing');
        }, 500);
        close();
      }, delayMs);
    };

    for (const target of targets) {
      target.addEventListener('mouseenter', () => {
        clearTimer();
      });
      target.addEventListener('mouseleave', (e) => {
        const next = e.relatedTarget;
        if (next && targets.some((node) => node.contains(next))) return;
        if (menuEl.isConnected && isOpen()) scheduleClose();
      });
    }

    if (typeof MutationObserver === 'function') {
      let wasOpen = isOpen();
      const observer = new MutationObserver(() => {
        const nowOpen = isOpen();
        if (nowOpen === wasOpen) return;
        wasOpen = nowOpen;
        if (nowOpen) {
          if (cleanupClosingTimer !== null) {
            clearTimeout(cleanupClosingTimer);
            cleanupClosingTimer = null;
          }
          menuEl.classList.remove('is-auto-closing');
          if (!isPointerInside()) scheduleClose();
        } else {
          clearTimer();
        }
      });
      observer.observe(menuEl, { attributes: true, attributeFilter: ['class'] });
    }

    return { clearTimer, scheduleClose };
  }

