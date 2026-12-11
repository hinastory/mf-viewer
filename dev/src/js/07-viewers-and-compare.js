  /**
   * 07-viewers-and-compare.js — Mermaid/画像/PDF/JSON/CSV/Codeビューア、パン＆ズーム、Data Packageシート、2画面比較表示
   * 依存: 01-core-state.js, 03-modals-and-dnd.js, 05-markdown-and-preview.js
   */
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

    el.currentTypeBadge.textContent = 'DATA PKG';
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
  function formatJsonChildPath(parentPath, key, isArrayItem) {
    if (isArrayItem) return `${parentPath}[${key}]`;
    const k = String(key);
    return /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k)
      ? `${parentPath}.${k}`
      : `${parentPath}["${k.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`;
  }

  function copyTextWithBtnFeedback(text, btn, doneLabel = '✓') {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(() => {
      const prev = btn.textContent;
      btn.textContent = doneLabel;
      setTimeout(() => { if (btn.isConnected) btn.textContent = prev; }, 1200);
    }).catch(() => {});
  }

  function buildJsonContainer(data, options = {}) {
    const isJsonl = !!options.isJsonl;
    const container = document.createElement('div');
    container.className = 'json-container';

    const toolbar = document.createElement('div');
    toolbar.className = 'json-toolbar';
    const leftGroup = document.createElement('div');
    leftGroup.className = 'json-toolbar-group';

    const filterWrap = document.createElement('div');
    filterWrap.className = 'json-filter-wrap';
    const filterInput = document.createElement('input');
    filterInput.type = 'text';
    filterInput.className = 'search-input json-filter-input';
    filterInput.placeholder = 'キー・値を絞り込み...';
    filterInput.title = 'キー名・値・JSONPath（$.〜）でツリーを絞り込み';
    const filterClearBtn = document.createElement('button');
    filterClearBtn.type = 'button';
    filterClearBtn.className = 'json-filter-clear';
    filterClearBtn.textContent = '✕';
    filterClearBtn.title = '絞り込みをクリア';
    filterClearBtn.setAttribute('aria-label', '絞り込みをクリア');
    filterWrap.append(filterInput, filterClearBtn);

    const filterCountEl = document.createElement('span');
    filterCountEl.className = 'json-filter-count';

    const expandAllBtn = document.createElement('button');
    expandAllBtn.type = 'button';
    expandAllBtn.textContent = 'すべて展開';
    expandAllBtn.title = 'すべての階層を展開';

    const collapseAllBtn = document.createElement('button');
    collapseAllBtn.type = 'button';
    collapseAllBtn.textContent = 'すべて折りたたむ';
    collapseAllBtn.title = 'ルート以外を折りたたむ';

    const depthGroup = document.createElement('div');
    depthGroup.className = 'json-depth-group';
    const depthLabel = document.createElement('span');
    depthLabel.className = 'json-depth-label';
    depthLabel.textContent = '階層';
    depthGroup.appendChild(depthLabel);
    [1, 2, 3].forEach(d => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = String(d);
      b.title = `深さ ${d} まで展開`;
      b.onclick = () => setTreeDepth(d);
      depthGroup.appendChild(b);
    });

    const copyPrettyBtn = document.createElement('button');
    copyPrettyBtn.type = 'button';
    copyPrettyBtn.textContent = '📋 整形コピー';
    copyPrettyBtn.title = '整形済みJSONをクリップボードにコピー';
    copyPrettyBtn.onclick = () => {
      const pretty = JSON.stringify(data, null, 2);
      copyTextWithBtnFeedback(pretty, copyPrettyBtn, '✅ コピー済み');
    };

    const canTable = Array.isArray(data) && data.length > 0
      && data.some(item => item !== null && typeof item === 'object' && !Array.isArray(item));
    let viewMode = 'tree';

    let viewToggleWrap = null;
    let treeViewBtn = null;
    let tableViewBtn = null;
    if (canTable) {
      viewToggleWrap = document.createElement('div');
      viewToggleWrap.className = 'json-view-toggle';
      treeViewBtn = document.createElement('button');
      treeViewBtn.type = 'button';
      treeViewBtn.className = 'active';
      treeViewBtn.textContent = '🌳 ツリー';
      treeViewBtn.title = 'ツリー形式で表示';
      tableViewBtn = document.createElement('button');
      tableViewBtn.type = 'button';
      tableViewBtn.textContent = '📊 テーブル';
      tableViewBtn.title = 'テーブル形式で表示（ソート・セル詳細表示）';
      viewToggleWrap.append(treeViewBtn, tableViewBtn);
      leftGroup.append(viewToggleWrap);
    }

    const clearSortBtn = document.createElement('button');
    clearSortBtn.type = 'button';
    clearSortBtn.textContent = '✕ ソート解除';
    clearSortBtn.title = '並び替えを元の順に戻す';
    clearSortBtn.style.display = 'none';

    leftGroup.append(filterWrap, filterCountEl, expandAllBtn, collapseAllBtn, depthGroup, copyPrettyBtn, clearSortBtn);

    const statsGroup = document.createElement('div');
    statsGroup.className = 'json-stats-group';
    const statsEl = document.createElement('span');
    statsEl.className = 'json-stats';
    if (isJsonl && Array.isArray(data)) {
      statsEl.textContent = `JSONL (${data.length.toLocaleString()} 行)`;
    } else if (Array.isArray(data)) {
      statsEl.textContent = `配列 (${data.length.toLocaleString()} 件)`;
    } else if (data && typeof data === 'object') {
      statsEl.textContent = `オブジェクト (${Object.keys(data).length.toLocaleString()} キー)`;
    } else {
      statsEl.textContent = typeof data;
    }
    const visibleRangeEl = document.createElement('span');
    visibleRangeEl.className = 'json-visible-range';
    visibleRangeEl.style.display = 'none';
    statsGroup.append(statsEl, visibleRangeEl);
    toolbar.append(leftGroup, statsGroup);

    const pathBar = document.createElement('div');
    pathBar.className = 'json-path-bar';
    const pathLabel = document.createElement('span');
    pathLabel.className = 'json-path-label';
    pathLabel.textContent = 'JSONPath:';
    const pathVal = document.createElement('span');
    pathVal.className = 'json-path-val';
    pathVal.textContent = '$';
    pathVal.dataset.path = '$';
    pathVal.title = 'クリックでJSONPathをコピー';
    pathVal.onclick = () => {
      const p = pathVal.dataset.path || '$';
      if (!navigator.clipboard) return;
      navigator.clipboard.writeText(p).then(() => {
        pathVal.textContent = `${p}  (コピー済み)`;
        setTimeout(() => { if (pathVal.isConnected) pathVal.textContent = pathVal.dataset.path || '$'; }, 1200);
      }).catch(() => {});
    };
    pathBar.append(pathLabel, pathVal);

    const treeBody = document.createElement('div');
    treeBody.className = 'json-tree-body';

    function setTreeDepth(maxDepth) {
      function walk(node) {
        if (typeof node._setCollapsed !== 'function') return;
        const shouldCollapse = node._depth >= maxDepth;
        if (!shouldCollapse && typeof node._ensureChildren === 'function') {
          node._ensureChildren(maxDepth === Infinity);
        }
        node._setCollapsed(shouldCollapse);
        if (!shouldCollapse) {
          const cw = node.querySelector(':scope > .json-children');
          if (cw) {
            for (const ch of Array.from(cw.children)) {
              if (ch.classList.contains('json-node')) walk(ch);
            }
          }
        }
      }
      walk(rootNode);
    }

    expandAllBtn.onclick = () => setTreeDepth(Infinity);
    collapseAllBtn.onclick = () => setTreeDepth(1);

    const rootNode = buildJsonNode(null, data, 0, {
      parentPath: '$',
      isArrayItem: false,
      onHoverPath: (p) => {
        pathVal.dataset.path = p;
        pathVal.textContent = p;
      }
    });
    treeBody.appendChild(rootNode);

    let tableWrap = null;
    let tableEl = null;
    let tableInit = false;
    let tableColumns = [];
    let tableSortCol = null;
    let tableSortAsc = true;
    let tableFilteredRows = [];
    let tableTbody = null;
    let tableTheadRow = null;
    let tableColWidths = null;
    let lastTableStart = -1;
    let lastTableEnd = -1;
    const TABLE_ROW_H = 31;
    const TABLE_OVERSCAN = 15;

    function isPlainObject(v) {
      return v !== null && typeof v === 'object' && !Array.isArray(v);
    }

    function formatTableCellSearchText(val) {
      if (val === undefined) return '';
      if (val === null) return 'null';
      if (typeof val === 'object') {
        try { return JSON.stringify(val); } catch (_) { return String(val); }
      }
      return String(val);
    }

    function compareTableCellValues(a, b, asc) {
      const aUndef = a === undefined;
      const bUndef = b === undefined;
      if (aUndef && bUndef) return 0;
      if (aUndef) return 1;
      if (bUndef) return -1;
      const aNull = a === null;
      const bNull = b === null;
      if (aNull && bNull) return 0;
      if (aNull) return 1;
      if (bNull) return -1;
      if (typeof a === 'number' && typeof b === 'number') return (a - b) * asc;
      if (typeof a === 'boolean' && typeof b === 'boolean') return ((a ? 1 : 0) - (b ? 1 : 0)) * asc;
      const sa = typeof a === 'object' ? formatTableCellSearchText(a) : String(a);
      const sb = typeof b === 'object' ? formatTableCellSearchText(b) : String(b);
      return sa.localeCompare(sb, 'ja') * asc;
    }

    function highlightPlainTextToHtml(str, query) {
      if (!query) return escapeHtml(str);
      const re = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      let out = '';
      let last = 0;
      let m;
      while ((m = re.exec(str)) !== null) {
        if (m.index > last) out += escapeHtml(str.slice(last, m.index));
        out += `<mark class="json-filter-hl">${escapeHtml(m[0])}</mark>`;
        last = m.index + m[0].length;
        if (!m[0].length) break;
      }
      if (last < str.length) out += escapeHtml(str.slice(last));
      return out;
    }

    function getRowCellValue(item, col) {
      if (col.isRawValue) return isPlainObject(item) ? undefined : item;
      return isPlainObject(item) && Object.prototype.hasOwnProperty.call(item, col.key) ? item[col.key] : undefined;
    }

    function buildJsonTableRowHtml(entry, rowPos, rawQ) {
      const { item, origIdx } = entry;
      const idxText = String(origIdx);
      const idxHtml = rawQ ? highlightPlainTextToHtml(idxText, rawQ) : escapeHtml(idxText);
      const cells = [`<td class="csv-rn" title="元のインデックス: $[${origIdx}]&#10;ダブルクリックで行の詳細を表示">${idxHtml}</td>`];
      for (const col of tableColumns) {
        const val = getRowCellValue(item, col);
        if (val === undefined) {
          cells.push('<td class="json-table-undef" title="未定義"></td>');
          continue;
        }
        const rawText = formatTableCellSearchText(val);
        const hlText = rawQ ? highlightPlainTextToHtml(rawText, rawQ) : escapeHtml(rawText);
        let cls = '';
        if (val === null) {
          cls = 'json-null';
        } else if (typeof val === 'boolean') {
          cls = 'json-bool';
        } else if (typeof val === 'number') {
          cls = 'json-num';
        } else if (typeof val === 'string') {
          cls = 'json-str';
        } else {
          cls = 'json-table-obj';
        }
        const titleText = (typeof val === 'object' && val !== null)
          ? (rawText.length > 200 ? `${rawText.slice(0, 200)}…` : rawText)
          : rawText;
        cells.push(`<td class="${cls}" title="${escapeHtml(titleText)}&#10;ダブルクリックで詳細を表示">${hlText}</td>`);
      }
      return `<tr data-row-pos="${rowPos}">${cells.join('')}</tr>`;
    }

    function renderVisibleTableRows() {
      if (!tableWrap || !tableTbody) return;
      const total = tableFilteredRows.length;
      const colSpan = tableColumns.length + 1;
      const rawQ = (filterInput.value || '').trim();
      if (!total) {
        visibleRangeEl.textContent = '0 行';
        tableTbody.innerHTML = `<tr><td colspan="${colSpan}" class="json-table-empty">「${escapeHtml(rawQ)}」に一致する行はありません</td></tr>`;
        lastTableStart = -1;
        lastTableEnd = -1;
        return;
      }

      const viewH = tableWrap.clientHeight > 80 ? tableWrap.clientHeight : Math.max(500, window.innerHeight - 230);
      const scrollTop = tableWrap.scrollTop;
      const firstVis = Math.floor(scrollTop / TABLE_ROW_H);
      const visCount = Math.ceil(viewH / TABLE_ROW_H);
      const startIdx = Math.max(0, firstVis - TABLE_OVERSCAN);
      const endIdx = Math.min(total, firstVis + visCount + TABLE_OVERSCAN);

      const shownStart = Math.min(total, firstVis + 1);
      const shownEnd = Math.min(total, firstVis + visCount);
      visibleRangeEl.textContent = `${shownStart.toLocaleString()}–${shownEnd.toLocaleString()} / ${total.toLocaleString()} 行`;

      if (startIdx === lastTableStart && endIdx === lastTableEnd) return;
      lastTableStart = startIdx;
      lastTableEnd = endIdx;

      const topPad = startIdx * TABLE_ROW_H;
      const bottomPad = Math.max(0, (total - endIdx) * TABLE_ROW_H);
      const parts = [];
      if (topPad > 0) parts.push(`<tr class="csv-vspacer"><td colspan="${colSpan}"><div style="height:${topPad}px;"></div></td></tr>`);
      for (let r = startIdx; r < endIdx; r++) {
        parts.push(buildJsonTableRowHtml(tableFilteredRows[r], r, rawQ));
      }
      if (bottomPad > 0) parts.push(`<tr class="csv-vspacer"><td colspan="${colSpan}"><div style="height:${bottomPad}px;"></div></td></tr>`);
      tableTbody.innerHTML = parts.join('');
    }

    const jsonTablePrintApi = {
      expandForPrint() {
        if (!tableTbody) return;
        const maxPrintRows = 2000;
        const limit = Math.min(tableFilteredRows.length, maxPrintRows);
        const rawQ = (filterInput.value || '').trim();
        const colSpan = tableColumns.length + 1;
        const parts = [];
        for (let r = 0; r < limit; r++) {
          parts.push(buildJsonTableRowHtml(tableFilteredRows[r], r, rawQ));
        }
        if (tableFilteredRows.length > maxPrintRows) {
          parts.push(`<tr><td colspan="${colSpan}" style="text-align:center;color:#64748b;padding:8px;">※ 印刷時の負荷軽減のため先頭 ${maxPrintRows.toLocaleString()} 行のみ表示しています（全 ${tableFilteredRows.length.toLocaleString()} 行）</td></tr>`);
        }
        tableTbody.innerHTML = parts.join('');
        lastTableStart = -1;
        lastTableEnd = -1;
      },
      restoreAfterPrint() {
        lastTableStart = -1;
        lastTableEnd = -1;
        renderVisibleTableRows();
      }
    };

    function applyJsonTableTotalWidth() {
      if (!tableEl || !tableColWidths) return;
      let total = tableColWidths.rn || 48;
      for (let i = 0; i < tableColumns.length; i++) total += tableColWidths[i] || 120;
      tableEl.style.width = `${total}px`;
    }

    function resetJsonTableColWidths() {
      tableColWidths = null;
      if (!tableEl) return;
      tableEl.classList.remove('has-col-widths');
      tableEl.style.width = '';
      tableEl.querySelectorAll('colgroup col').forEach(c => { c.style.width = ''; });
    }

    function initJsonTable() {
      if (tableInit || !canTable) return;
      tableInit = true;
      const seenKeys = new Set();
      let hasNonObj = false;
      for (const item of data) {
        if (isPlainObject(item)) {
          for (const k of Object.keys(item)) {
            if (!seenKeys.has(k)) seenKeys.add(k);
          }
        } else {
          hasNonObj = true;
        }
      }
      tableColumns = Array.from(seenKeys).map(k => ({ key: k, label: k, isRawValue: false }));
      if (hasNonObj) {
        tableColumns.push({ key: null, label: '(値)', isRawValue: true });
      }

      tableWrap = document.createElement('div');
      tableWrap.className = 'json-table-wrap';
      tableEl = document.createElement('table');
      tableEl.className = 'csv-table json-table';

      const colgroup = document.createElement('colgroup');
      const rnCol = document.createElement('col');
      colgroup.appendChild(rnCol);
      tableColumns.forEach((_, i) => {
        const colEl = document.createElement('col');
        colEl.dataset.colW = String(i);
        colgroup.appendChild(colEl);
      });

      const thead = document.createElement('thead');
      tableTheadRow = document.createElement('tr');
      const rnTh = document.createElement('th');
      rnTh.className = 'csv-rn-th';
      rnTh.textContent = '#';
      rnTh.title = '配列インデックス ($[i])';
      tableTheadRow.appendChild(rnTh);

      let justResizedCol = false;
      tableColumns.forEach((col, colIdx) => {
        const th = document.createElement('th');
        th.dataset.col = String(colIdx);
        th.title = `${colIdx + 1}列目: ${col.label}\nクリックでソート（昇順 → 降順 → 解除）`;
        const labelSpan = document.createElement('span');
        labelSpan.textContent = col.label;
        const sortIcon = document.createElement('span');
        sortIcon.className = 'csv-sort-icon';
        sortIcon.textContent = '⇅';
        const resizer = document.createElement('span');
        resizer.className = 'csv-col-resizer';
        resizer.dataset.resizeCol = String(colIdx);
        resizer.title = 'ドラッグして列幅を調整（ダブルクリックでリセット）';

        let dragging = false;
        let startX = 0;
        let startW = 0;
        resizer.addEventListener('click', (e) => e.stopPropagation());
        resizer.addEventListener('dblclick', (e) => {
          e.stopPropagation();
          resetJsonTableColWidths();
        });
        resizer.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!tableColWidths) {
            const ths = Array.from(tableTheadRow.querySelectorAll('th[data-col]'));
            tableColWidths = { rn: Math.max(48, Math.ceil(rnTh.getBoundingClientRect().width)) };
            ths.forEach((t, idx) => {
              tableColWidths[idx] = Math.max(48, Math.ceil(t.getBoundingClientRect().width) + 1);
            });
            tableEl.classList.add('has-col-widths');
            rnCol.style.width = `${tableColWidths.rn}px`;
            ths.forEach((_, idx) => {
              const cEl = colgroup.querySelector(`col[data-col-w="${idx}"]`);
              if (cEl) cEl.style.width = `${tableColWidths[idx]}px`;
            });
            applyJsonTableTotalWidth();
          }
          dragging = true;
          startX = e.clientX;
          startW = tableColWidths[colIdx] || 120;
          resizer.classList.add('dragging');
          document.body.style.cursor = 'col-resize';
          resizer.setPointerCapture(e.pointerId);
        });
        resizer.addEventListener('pointermove', (e) => {
          if (!dragging) return;
          const nextW = Math.max(44, Math.min(1600, Math.round(startW + (e.clientX - startX))));
          tableColWidths[colIdx] = nextW;
          const cEl = colgroup.querySelector(`col[data-col-w="${colIdx}"]`);
          if (cEl) cEl.style.width = `${nextW}px`;
          applyJsonTableTotalWidth();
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

        th.append(labelSpan, sortIcon, resizer);
        th.onclick = () => {
          if (justResizedCol) return;
          if (tableSortCol !== colIdx) {
            tableSortCol = colIdx;
            tableSortAsc = true;
          } else if (tableSortAsc) {
            tableSortAsc = false;
          } else {
            tableSortCol = null;
            tableSortAsc = true;
          }
          renderJsonTableBody();
        };
        tableTheadRow.appendChild(th);
      });
      thead.appendChild(tableTheadRow);
      tableTbody = document.createElement('tbody');
      tableTbody.addEventListener('dblclick', (e) => {
        const td = e.target.closest('td');
        if (!td || td.closest('tr.csv-vspacer')) return;
        const tr = td.parentElement;
        const rowPos = Number(tr?.dataset?.rowPos);
        if (!Number.isInteger(rowPos) || !tableFilteredRows[rowPos]) return;
        const entry = tableFilteredRows[rowPos];
        if (td.classList.contains('csv-rn')) {
          const headers = tableColumns.map(c => c.label);
          const rowArr = tableColumns.map(col => {
            const v = getRowCellValue(entry.item, col);
            if (v === undefined) return '';
            if (v === null) return 'null';
            return typeof v === 'object' ? JSON.stringify(v) : String(v);
          });
          openRowModal(`📋 インデックス $[${entry.origIdx}] の詳細（全${tableColumns.length}列）`, headers, rowArr);
          return;
        }
        const colIdx = td.cellIndex - 1;
        const col = tableColumns[colIdx];
        if (!col) return;
        const val = getRowCellValue(entry.item, col);
        if (val === undefined) return;
        const titlePath = col.isRawValue
          ? `$[${entry.origIdx}]`
          : formatJsonChildPath(`$[${entry.origIdx}]`, col.key, false);
        const detail = (typeof val === 'object' && val !== null) ? JSON.stringify(val, null, 2) : String(val);
        openCellModal(`📋 ${titlePath}`, detail);
      });

      let rafPending = false;
      tableWrap.addEventListener('scroll', () => {
        if (rafPending) return;
        rafPending = true;
        requestAnimationFrame(() => {
          rafPending = false;
          renderVisibleTableRows();
        });
      });
      if (window.ResizeObserver) {
        new ResizeObserver(() => {
          if (viewMode !== 'table') return;
          lastTableStart = -1;
          renderVisibleTableRows();
        }).observe(tableWrap);
      }

      clearSortBtn.onclick = () => {
        tableSortCol = null;
        tableSortAsc = true;
        renderJsonTableBody();
      };

      tableEl.append(colgroup, thead, tableTbody);
      tableWrap.appendChild(tableEl);
      container.appendChild(tableWrap);
    }

    function renderJsonTableBody() {
      if (!tableInit) initJsonTable();
      if (!tableTbody || !tableTheadRow) return;

      const rawQ = (filterInput.value || '').trim();
      const needle = rawQ.toLowerCase();

      clearSortBtn.style.display = tableSortCol !== null ? '' : 'none';
      tableTheadRow.querySelectorAll('th[data-col]').forEach(th => {
        const c = Number(th.dataset.col);
        const icon = th.querySelector('.csv-sort-icon');
        const isSorted = tableSortCol === c;
        th.classList.toggle('sorted', isSorted);
        if (icon) icon.textContent = isSorted ? (tableSortAsc ? '▲' : '▼') : '⇅';
      });

      let list = data.map((item, origIdx) => ({ item, origIdx }));
      if (needle) {
        list = list.filter(({ item, origIdx }) => {
          if (`[${origIdx}]`.includes(needle) || `$[${origIdx}]`.includes(needle) || String(origIdx).includes(needle)) {
            return true;
          }
          for (const col of tableColumns) {
            const val = getRowCellValue(item, col);
            if (val === undefined) continue;
            if (formatTableCellSearchText(val).toLowerCase().includes(needle)) return true;
          }
          return false;
        });
      }

      if (tableSortCol !== null && tableColumns[tableSortCol]) {
        const sortCol = tableColumns[tableSortCol];
        const asc = tableSortAsc ? 1 : -1;
        list = [...list].sort((a, b) => compareTableCellValues(getRowCellValue(a.item, sortCol), getRowCellValue(b.item, sortCol), asc));
      }

      tableFilteredRows = list;
      if (rawQ) {
        filterCountEl.textContent = list.length > 0
          ? `${list.length.toLocaleString()} / ${data.length.toLocaleString()} 行`
          : '該当なし';
      } else {
        filterCountEl.textContent = '';
      }

      tableWrap.scrollTop = 0;
      lastTableStart = -1;
      lastTableEnd = -1;
      renderVisibleTableRows();
      requestAnimationFrame(() => {
        lastTableStart = -1;
        renderVisibleTableRows();
      });
    }

    let savedCollapseMap = null;
    function clearFilterMarks() {
      treeBody.querySelectorAll('mark.json-filter-hl').forEach(m => {
        const p = m.parentNode;
        if (p) {
          m.replaceWith(document.createTextNode(m.textContent));
          try { p.normalize(); } catch (_) {}
        }
      });
      const emptyEl = treeBody.querySelector('.json-filter-empty');
      if (emptyEl) emptyEl.remove();
    }

    function highlightNodeText(rowMain, re) {
      if (!rowMain) return;
      const targets = rowMain.querySelectorAll('.json-key, .json-index, .json-str, .json-num, .json-bool, .json-null');
      targets.forEach(elTarget => {
        const walker = document.createTreeWalker(elTarget, NodeFilter.SHOW_TEXT);
        const textNodes = [];
        let n;
        while ((n = walker.nextNode()) !== null) {
          if (n.nodeValue) textNodes.push(n);
        }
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
            const mk = document.createElement('mark');
            mk.className = 'json-filter-hl';
            mk.textContent = m[0];
            frag.appendChild(mk);
            last = m.index + m[0].length;
            if (!m[0].length) break;
          }
          if (last < str.length) frag.appendChild(document.createTextNode(str.slice(last)));
          tNode.parentNode.replaceChild(frag, tNode);
        }
      });
    }

    function jsonValMatchesNeedle(val, keyStr, pathStr, needle, isPathQuery) {
      if (keyStr && keyStr.toLowerCase().includes(needle)) return true;
      if (isPathQuery && pathStr && pathStr.toLowerCase().includes(needle)) return true;
      if (val === null || typeof val !== 'object') {
        const s = val === null ? 'null' : String(val);
        return s.toLowerCase().includes(needle);
      }
      if (Array.isArray(val)) {
        for (let i = 0; i < val.length; i++) {
          const childPath = isPathQuery ? `${pathStr}[${i}]` : '';
          if (jsonValMatchesNeedle(val[i], `[${i}]`, childPath, needle, isPathQuery)) return true;
        }
        return false;
      }
      for (const [k, v] of Object.entries(val)) {
        const childPath = isPathQuery ? formatJsonChildPath(pathStr, k, false) : '';
        if (jsonValMatchesNeedle(v, k, childPath, needle, isPathQuery)) return true;
      }
      return false;
    }

    function applyTreeFilter(rawQuery) {
      clearFilterMarks();
      const q = (rawQuery || '').trim();
      if (!q) {
        filterClearBtn.style.display = 'none';
        filterCountEl.textContent = '';
        treeBody.querySelectorAll('.json-node, .json-more-row').forEach(elItem => {
          elItem.style.display = '';
        });
        if (savedCollapseMap) {
          savedCollapseMap.forEach((wasCollapsed, node) => {
            if (node.isConnected && typeof node._setCollapsed === 'function') {
              node._setCollapsed(wasCollapsed);
            }
          });
          savedCollapseMap = null;
        }
        return;
      }

      if (!savedCollapseMap) {
        savedCollapseMap = new Map();
        treeBody.querySelectorAll('.json-node').forEach(node => {
          if (typeof node._isCollapsed === 'function') {
            savedCollapseMap.set(node, node._isCollapsed());
          }
        });
      }

      filterClearBtn.style.display = 'inline-flex';
      const needle = q.toLowerCase();
      const isPathQuery = q.startsWith('$.') || q.startsWith('$[') || q.includes('.') || q.includes('[');
      const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      let matchCount = 0;

      function walkFilter(node, ancestorMatched) {
        const keyMatch = !!(node._searchKey && node._searchKey.toLowerCase().includes(needle));
        const valMatch = !!(node._searchVal && node._searchVal.toLowerCase().includes(needle));
        const pathMatch = !!(isPathQuery && node._searchPath && node._searchPath.toLowerCase().includes(needle));
        const selfMatch = keyMatch || valMatch || pathMatch;
        if (selfMatch) matchCount++;

        const childrenWrap = node.querySelector(':scope > .json-children');
        if (childrenWrap) {
          if (!ancestorMatched && !selfMatch && !jsonValMatchesNeedle(node._val, '', node._searchPath || '$', needle, isPathQuery)) {
            node.style.display = 'none';
            return false;
          }
          if (typeof node._ensureChildren === 'function') {
            node._ensureChildren(true);
          }
          let anyChildVisible = false;
          for (const ch of Array.from(childrenWrap.children)) {
            if (ch.classList.contains('json-more-row')) {
              ch.style.display = 'none';
              continue;
            }
            if (walkFilter(ch, ancestorMatched || selfMatch)) anyChildVisible = true;
          }
          const visible = ancestorMatched || selfMatch || anyChildVisible;
          node.style.display = visible ? '' : 'none';
          if ((anyChildVisible || selfMatch) && typeof node._setCollapsed === 'function') {
            node._setCollapsed(false);
          }
          if (selfMatch) {
            highlightNodeText(node.querySelector(':scope > .json-row > .json-row-main'), re);
          }
          return visible;
        }

        const visible = ancestorMatched || selfMatch;
        node.style.display = visible ? '' : 'none';
        if (selfMatch) {
          const rowMain = node.querySelector(':scope > .json-row > .json-row-main');
          highlightNodeText(rowMain, re);
          if (valMatch && rowMain) {
            const clampedEl = rowMain.querySelector('.json-str-clamped');
            if (clampedEl) {
              clampedEl.classList.remove('json-str-clamped');
              const tBtn = rowMain.querySelector('.json-str-toggle');
              if (tBtn) tBtn.textContent = '折りたたむ';
            }
          }
        }
        return visible;
      }

      const anyVisible = walkFilter(rootNode, false);
      filterCountEl.textContent = matchCount > 0 ? `${matchCount.toLocaleString()} 件一致` : '該当なし';
      if (!anyVisible) {
        const empty = document.createElement('div');
        empty.className = 'json-filter-empty';
        empty.textContent = `「${q}」に一致するキー・値はありません`;
        treeBody.appendChild(empty);
      }
    }

    function applyJsonFilter(rawQuery) {
      const q = (rawQuery || '').trim();
      filterClearBtn.style.display = q ? 'inline-flex' : 'none';
      if (viewMode === 'table') {
        if (!q && savedCollapseMap) applyTreeFilter('');
        renderJsonTableBody();
      } else {
        applyTreeFilter(rawQuery);
      }
    }

    function setJsonViewMode(nextMode) {
      if (!canTable || nextMode === viewMode) return;
      viewMode = nextMode;
      const isTable = viewMode === 'table';
      treeViewBtn.classList.toggle('active', !isTable);
      tableViewBtn.classList.toggle('active', isTable);
      expandAllBtn.style.display = isTable ? 'none' : '';
      collapseAllBtn.style.display = isTable ? 'none' : '';
      depthGroup.style.display = isTable ? 'none' : '';
      pathBar.style.display = isTable ? 'none' : '';
      treeBody.style.display = isTable ? 'none' : '';
      visibleRangeEl.style.display = isTable ? '' : 'none';
      if (isTable) {
        initJsonTable();
        tableWrap.style.display = 'block';
        if (!options.isRightPane) state.csvPrintApi = jsonTablePrintApi;
        applyJsonFilter(filterInput.value);
      } else {
        if (tableWrap) tableWrap.style.display = 'none';
        clearSortBtn.style.display = 'none';
        if (!options.isRightPane) state.csvPrintApi = null;
        applyJsonFilter(filterInput.value);
      }
    }

    if (canTable) {
      treeViewBtn.onclick = () => setJsonViewMode('tree');
      tableViewBtn.onclick = () => setJsonViewMode('table');
    }

    let filterComposing = false;
    filterInput.addEventListener('compositionstart', () => { filterComposing = true; });
    filterInput.addEventListener('compositionend', (e) => {
      filterComposing = false;
      applyJsonFilter(e.target.value);
    });
    filterInput.addEventListener('input', (e) => {
      if (filterComposing || e.isComposing) return;
      applyJsonFilter(e.target.value);
    });
    filterInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (filterInput.value) {
          filterInput.value = '';
          applyJsonFilter('');
        } else {
          filterInput.blur();
        }
      }
    });
    filterClearBtn.onclick = () => {
      filterInput.value = '';
      applyJsonFilter('');
      filterInput.focus();
    };

    container.append(toolbar, pathBar, treeBody);
    if (isJsonl && canTable) {
      setJsonViewMode('table');
    }
    return container;
  }

  function renderJsonView(text, isJsonl, options = {}) {
    let rawPretty = false;
    const draw = () => {
      resetSubbarAll();
      state.csvPrintApi = null;
      addCompareAndRawMenuItems({
        isRaw: state.jsonRaw,
        onRedraw: options.onRedraw || (() => renderJsonView(text, isJsonl, options))
      });
      if (options.afterMenu) options.afterMenu();

      if (state.jsonRaw) {
        if (!el.currentTypeBadge.textContent.startsWith('DATA PKG')) {
          el.currentTypeBadge.textContent = isJsonl ? 'JSONL (RAW)' : 'JSON (RAW)';
        }
        let displayRaw = text;
        if (rawPretty) {
          try {
            displayRaw = isJsonl
              ? text.split(/\r?\n/).filter(l => l.trim()).map(l => JSON.stringify(JSON.parse(l), null, 2)).join('\n')
              : JSON.stringify(JSON.parse(text), null, 2);
          } catch (_) {}
        }
        renderCodeView(displayRaw, 'json', false);
        const prettyBtn = document.createElement('button');
        setMenuCheckBtnState(prettyBtn, '✨ 整形表示', rawPretty);
        prettyBtn.onclick = (e) => {
          e.stopPropagation();
          rawPretty = !rawPretty;
          draw();
        };
        addSubbarMenuBtn(prettyBtn);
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
        const wrap = buildJsonContainer(data, { isJsonl });
        el.contentArea.innerHTML = '';
        el.contentArea.appendChild(wrap);
        if (state.splitCompare) wrapCompareWithRaw(text, 'json');
      } catch (err) {
        el.contentArea.innerHTML = `<div class="json-container"><div class="json-tree-body"><p style="color:#dc2626;">JSONパースエラー: ${escapeHtml(err.message)}</p><pre>${escapeHtml(text)}</pre></div></div>`;
      }
      restoreOrMountCompareRightPane();
    };
    draw();
  }

  function buildJsonNode(key, val, depth, ctx = {}) {
    const nodePath = depth === 0
      ? (ctx.parentPath || '$')
      : formatJsonChildPath(ctx.parentPath || '$', key, !!ctx.isArrayItem);

    const node = document.createElement('div');
    node.className = 'json-node';
    node._depth = depth;
    node._searchKey = key !== null ? (ctx.isArrayItem ? `[${key}]` : String(key)) : '';
    node._searchPath = nodePath;

    const row = document.createElement('div');
    row.className = 'json-row';
    if (ctx.onHoverPath) {
      row.addEventListener('mouseenter', (e) => {
        e.stopPropagation();
        ctx.onHoverPath(nodePath);
      });
    }

    const keyHtml = ctx.isArrayItem
      ? `<span class="json-index">[${escapeHtml(String(key))}]</span>: `
      : (key !== null ? `<span class="json-key">"${escapeHtml(key)}"</span>: ` : '');

    const actions = document.createElement('span');
    actions.className = 'json-row-actions';
    const copyPathBtn = document.createElement('button');
    copyPathBtn.type = 'button';
    copyPathBtn.className = 'json-act-btn';
    copyPathBtn.textContent = 'パス';
    copyPathBtn.title = `JSONPathをコピー (${nodePath})`;
    copyPathBtn.onclick = (e) => { e.stopPropagation(); copyTextWithBtnFeedback(nodePath, copyPathBtn); };
    const copyValBtn = document.createElement('button');
    copyValBtn.type = 'button';
    copyValBtn.className = 'json-act-btn';
    copyValBtn.textContent = 'コピー';
    copyValBtn.title = 'この値をコピー';
    copyValBtn.onclick = (e) => {
      e.stopPropagation();
      const out = typeof val === 'string' ? val : JSON.stringify(val, null, 2);
      copyTextWithBtnFeedback(out, copyValBtn);
    };
    actions.append(copyPathBtn, copyValBtn);

    const isExpandable = val !== null && typeof val === 'object';
    const entries = isExpandable
      ? (Array.isArray(val) ? val.map((v, i) => [i, v, true]) : Object.entries(val).map(([k, v]) => [k, v, false]))
      : null;

    if (!isExpandable || !entries.length) {
      node._searchVal = !isExpandable ? (val === null ? 'null' : String(val)) : '';
      const spacer = document.createElement('span');
      spacer.className = 'json-leaf-spacer';
      const main = document.createElement('span');
      main.className = 'json-row-main';
      if (val === null) {
        main.innerHTML = `${keyHtml}<span class="json-null">null</span>`;
      } else if (typeof val === 'boolean') {
        main.innerHTML = `${keyHtml}<span class="json-bool">${val}</span>`;
      } else if (typeof val === 'number') {
        main.innerHTML = `${keyHtml}<span class="json-num">${val}</span>`;
      } else if (typeof val === 'string') {
        const trimmed = val.trim();
        const isUrl = /^https?:\/\/\S+$/i.test(trimmed);
        const isLong = val.length > 160 || val.includes('\n');
        const valInner = isUrl
          ? `<a class="json-link" href="${escapeHtml(trimmed)}" target="_blank" rel="noopener noreferrer">${escapeHtml(val)}</a>`
          : escapeHtml(val);
        main.innerHTML = `${keyHtml}<span class="json-str${isLong ? ' json-str-clamped' : ''}">"${valInner}"</span>`;
        if (isLong) {
          const strEl = main.querySelector('.json-str');
          const moreBtn = document.createElement('button');
          moreBtn.type = 'button';
          moreBtn.className = 'json-str-toggle';
          moreBtn.textContent = '全文';
          moreBtn.onclick = (e) => {
            e.stopPropagation();
            const clamped = strEl.classList.toggle('json-str-clamped');
            moreBtn.textContent = clamped ? '全文' : '折りたたむ';
          };
          main.appendChild(moreBtn);
        }
      } else {
        const openCh = Array.isArray(val) ? '[' : '{';
        const closeCh = Array.isArray(val) ? ']' : '}';
        main.innerHTML = `${keyHtml}${openCh}${closeCh}`;
      }
      row.append(spacer, main, actions);
      node.appendChild(row);
      return node;
    }

    node._searchVal = '';
    node._val = val;
    const isArr = Array.isArray(val);
    const openCh = isArr ? '[' : '{';
    const closeCh = isArr ? ']' : '}';
    let collapsed = depth >= 2;
    const CHUNK_SIZE = 200;
    let renderedCount = 0;
    let childrenBuilt = false;
    let moreRow = null;

    const toggle = document.createElement('span');
    toggle.className = 'json-toggle';
    toggle.textContent = collapsed ? '▶' : '▼';

    const main = document.createElement('span');
    main.className = 'json-row-main';
    main.innerHTML = `${keyHtml}${openCh}<span class="json-summary">${collapsed ? ` ... (${entries.length}件) ${closeCh}` : ''}</span>`;
    const summaryEl = main.querySelector('.json-summary');

    const children = document.createElement('div');
    children.className = 'json-children';
    children.style.display = collapsed ? 'none' : 'block';

    function appendChunk(limit = CHUNK_SIZE) {
      if (moreRow && moreRow.parentNode === children) {
        moreRow.remove();
        moreRow = null;
      }
      const nextEnd = Math.min(entries.length, renderedCount + limit);
      const frag = document.createDocumentFragment();
      for (let i = renderedCount; i < nextEnd; i++) {
        const [k, v, isArrItem] = entries[i];
        frag.appendChild(buildJsonNode(k, v, depth + 1, {
          parentPath: nodePath,
          isArrayItem: isArrItem,
          onHoverPath: ctx.onHoverPath
        }));
      }
      renderedCount = nextEnd;
      children.appendChild(frag);
      if (renderedCount < entries.length) {
        const remain = entries.length - renderedCount;
        moreRow = document.createElement('div');
        moreRow.className = 'json-more-row';
        const infoSpan = document.createElement('span');
        infoSpan.textContent = `残り ${remain.toLocaleString()} 件`;
        const nextBtn = document.createElement('button');
        nextBtn.type = 'button';
        nextBtn.className = 'json-more-btn';
        nextBtn.textContent = `+${Math.min(CHUNK_SIZE, remain).toLocaleString()} 件を表示`;
        nextBtn.onclick = (e) => {
          e.stopPropagation();
          appendChunk(CHUNK_SIZE);
        };
        const allBtn = document.createElement('button');
        allBtn.type = 'button';
        allBtn.className = 'json-more-btn';
        allBtn.textContent = 'すべて表示';
        allBtn.onclick = (e) => {
          e.stopPropagation();
          appendChunk(entries.length - renderedCount);
        };
        moreRow.append(infoSpan, nextBtn, allBtn);
        children.appendChild(moreRow);
      }
    }

    function ensureChildren(renderAll = false) {
      if (!childrenBuilt) {
        childrenBuilt = true;
        appendChunk(renderAll ? entries.length : CHUNK_SIZE);
      } else if (renderAll && renderedCount < entries.length) {
        appendChunk(entries.length - renderedCount);
      }
    }

    if (!collapsed) {
      ensureChildren(false);
    }

    const footer = document.createElement('div');
    footer.className = 'json-footer';
    footer.textContent = closeCh;
    footer.style.display = collapsed ? 'none' : 'block';

    const setCollapsed = (next) => {
      collapsed = !!next;
      if (!collapsed) ensureChildren(false);
      toggle.textContent = collapsed ? '▶' : '▼';
      summaryEl.textContent = collapsed ? ` ... (${entries.length}件) ${closeCh}` : '';
      children.style.display = collapsed ? 'none' : 'block';
      footer.style.display = collapsed ? 'none' : 'block';
    };
    node._setCollapsed = setCollapsed;
    node._isCollapsed = () => collapsed;
    node._ensureChildren = ensureChildren;
    row.classList.add('json-row-expandable');
    let downX = 0;
    let downY = 0;
    row.addEventListener('mousedown', (e) => {
      downX = e.clientX;
      downY = e.clientY;
      if (e.detail > 1) e.preventDefault();
    });
    row.onclick = (e) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 4) return;
      setCollapsed(!collapsed);
    };

    row.append(toggle, main, actions);
    node.append(row, children, footer);
    return node;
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
      try {
        const data = info.ext === 'jsonl'
          ? text.split(/\r?\n/).filter(l => l.trim()).map(l => JSON.parse(l))
          : JSON.parse(text);
        bodyEl.replaceChildren(buildJsonContainer(data, { isJsonl: info.ext === 'jsonl', isRightPane: true }));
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

