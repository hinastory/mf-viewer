  /**
   * 02-presentation-and-print.js — プレゼンモード（全画面・描画ツール・レーザー・発表者ノート）と印刷レイアウト制御
   * 依存: 01-core-state.js / 共通関数: updateSlideGridCardScales
   */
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
    bindDropdownHoverAutoClose({
      containers: [el.presToolBtn, el.presToolMenu],
      menuEl: el.presToolMenu,
      isOpen: () => el.presToolMenu.classList.contains('open'),
      close: closePresToolMenu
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
    bindDropdownHoverAutoClose({
      containers: [el.presExitBtn, el.presExitMenu],
      menuEl: el.presExitMenu,
      isOpen: () => el.presExitMenu.classList.contains('open'),
      close: closePresExitMenu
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
    if (el.topbarMoreBtn) {
      el.topbarMoreBtn.classList.remove('open');
      el.topbarMoreBtn.setAttribute('aria-expanded', 'false');
    }
  }

  if (el.topbarMoreBtn) {
    el.topbarMoreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeFileDropdown();
      closeSubbarMoreMenu();
      const isOpen = el.topbarMoreMenu.classList.toggle('visible');
      el.topbarMoreBtn.classList.toggle('open', isOpen);
      el.topbarMoreBtn.setAttribute('aria-expanded', String(isOpen));
    });
    bindDropdownHoverAutoClose({
      containers: [el.topbarMoreBtn, el.topbarMoreMenu],
      menuEl: el.topbarMoreMenu,
      isOpen: () => !!(el.topbarMoreMenu && el.topbarMoreMenu.classList.contains('visible')),
      close: closeTopbarMoreMenu
    });
  }

  function syncPrintPageStyle(mode) {
    let st = document.getElementById('mfPrintPageStyle');
    if (mode === 'marp-single' || mode === 'md-doc') {
      if (!st) {
        st = document.createElement('style');
        st.id = 'mfPrintPageStyle';
        document.head.appendChild(st);
      }
      st.textContent = mode === 'marp-single'
        ? '@page { size: 254mm 142.875mm; margin: 0; }'
        : '@page { size: A4 portrait; margin: 6mm; }';
    } else if (st) {
      st.textContent = '';
    }
  }

  function preparePrintHeader() {
    const isMarpSingle = !!(state.activeMarpSlides && !state.slideGrid && !state.mdShowRaw);
    const isMdDoc = !!(!isMarpSingle && !state.mdShowRaw && el.contentArea && el.contentArea.querySelector('.md-body'));
    syncPrintPageStyle(isMarpSingle ? 'marp-single' : (isMdDoc ? 'md-doc' : 'default'));
    if (!el.printDocHeader) return;
    const isMarpView = !!(state.activeMarpSlides && !state.mdShowRaw);
    const hideHeader = isMarpView || isMdDoc || (state.activeDocPrintHeader === false && !state.mdShowRaw);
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

  function updateSlideGridCardScales(container) {
    if (!container) return;
    container.querySelectorAll('.slide-grid-card').forEach(c => {
      const w = c.clientWidth;
      const st = c.firstElementChild;
      if (st && w > 0) st.style.transform = `scale(${w / 960})`;
    });
  }

  function refreshGridScalesForPrint() {
    updateSlideGridCardScales(el.contentArea);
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
    syncPrintPageStyle('default');
    document.body.classList.remove('print-no-header');
    if (state.csvPrintApi && typeof state.csvPrintApi.restoreAfterPrint === 'function') {
      state.csvPrintApi.restoreAfterPrint();
    }
    if (typeof isViewerDarkTheme === 'function' && isViewerDarkTheme() && typeof rerenderMermaidForTheme === 'function') {
      rerenderMermaidForTheme(true);
    }
    requestAnimationFrame(refreshGridScalesForPrint);
  }

  async function triggerPrint() {
    if (!state.activePath && !el.contentArea?.querySelector('.md-body, .slide-stage, .slide-deck-grid, .csv-container, .json-container, .diff-container, .log-container, .code-viewer, .panzoom-stage, .image-viewer, .vcs-diff-wrap')) return;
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
    } else {
      if (typeof flushLazyDiagramsAndMath === 'function' && el.contentArea) {
        await flushLazyDiagramsAndMath(el.contentArea);
      }
      if (typeof isViewerDarkTheme === 'function' && isViewerDarkTheme() && typeof rerenderMermaidForTheme === 'function') {
        await rerenderMermaidForTheme(false);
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
