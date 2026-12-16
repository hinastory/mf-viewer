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
      el.currentTypeBadge.textContent = 'MMD';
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

  const CSV_FULL_LOAD_LIMIT = 5 * 1024 * 1024;
  const CSV_CHUNK_BYTES = 1024 * 1024;

  async function renderCsvFile(file, isTsv) {
    const isPartial = file.size > CSV_FULL_LOAD_LIMIT;

    if (!isPartial) {
      const buf = await file.arrayBuffer();
      const loadedText = decodeCsvBuffer(buf);
      updateFileMeta(file.size, loadedText);
      const parsed = Papa.parse(loadedText, {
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
          state.csvEncodingManual = true;
          state.csvEncoding = state.csvEncoding === 'utf-8' ? 'shift_jis' : 'utf-8';
          renderCsvFile(file, isTsv);
        };
        addSubbarMenuBtn(encBtn);

        if (state.csvShowRaw) {
          state.csvFindApi = null;
          state.csvPrintApi = null;
          el.currentTypeBadge.textContent = isTsv ? 'TSV' : 'CSV';
          renderCodeView(loadedText, isTsv ? 'tsv' : 'csv', false);
        } else {
          el.currentTypeBadge.textContent = isTsv ? 'TSV' : 'CSV';
          drawCsvTable();
          if (state.splitCompare) wrapCompareWithRaw(loadedText, isTsv ? 'tsv' : 'csv', { csvScroll: true });
        }
        restoreOrMountCompareRightPane();
      };
      renderView();
      return;
    }

    const session = createVirtualFileSession(file, { decodeBytes: decodeCsvBuffer });
    await session.init();
    await session.ensureHeaderLine();
    const fullSearchState = { result: null, signal: null };

    const parseCurrentWindow = () => {
      const st = session.state;
      const winText = session.getLoadedText();
      const textToParse = (st.startByte > 0 && state.csvHasHeader && st.headerLineText)
        ? `${st.headerLineText}${winText}`
        : winText;
      const parsed = Papa.parse(textToParse, {
        delimiter: isTsv ? '\t' : '',
        skipEmptyLines: true
      });
      currentCsvData.allRows = parsed.data || [];
      applyCsvHeaderMode();
    };

    const renderView = () => {
      parseCurrentWindow();
      updateFileMeta(file.size, null, null, session.getLineCountInfo());

      const addCsvMenuButtons = () => {
        const hdrBtn = document.createElement('button');
        setMenuCheckBtnState(hdrBtn, '1行目がヘッダー', state.csvHasHeader);
        hdrBtn.disabled = !!state.csvShowRaw;
        hdrBtn.onclick = (e) => {
          e.stopPropagation();
          state.csvHasHeader = !state.csvHasHeader;
          state.csvSortCol = null;
          state.csvSearchCols = null;
          state.csvColWidths = null;
          renderView();
        };
        addSubbarMenuBtn(hdrBtn);

        const encBtn = document.createElement('button');
        encBtn.textContent = `文字コード: ${state.csvEncoding.toUpperCase()}`;
        encBtn.onclick = (e) => {
          e.stopPropagation();
          state.csvEncodingManual = true;
          state.csvEncoding = state.csvEncoding === 'utf-8' ? 'shift_jis' : 'utf-8';
          renderCsvFile(file, isTsv);
        };
        addSubbarMenuBtn(encBtn);
      };

      if (state.csvShowRaw) {
        state.csvFindApi = null;
        state.csvPrintApi = null;
        el.currentTypeBadge.textContent = isTsv ? 'TSV' : 'CSV';
        renderVirtualCodeView(session, isTsv ? 'tsv' : 'csv', {
          resetControls: true,
          beforeMenu: () => {
            addCompareAndRawMenuItems({ isRaw: state.csvShowRaw, onRedraw: renderView });
            addCsvMenuButtons();
          }
        });
        return;
      }

      resetSubbarAll();
      addCompareAndRawMenuItems({ isRaw: state.csvShowRaw, onRedraw: renderView });
      addCsvMenuButtons();
      el.currentTypeBadge.textContent = isTsv ? 'TSV' : 'CSV';

      let navRef = null;
      const st = session.state;
      const dataStart = (st.startByte === 0 && state.csvHasHeader) ? 1 : (state.csvHasHeader ? Math.max(1, st.startLine - 1) : st.startLine);
      const dataEnd = dataStart + Math.max(0, currentCsvData.rows.length - 1);
      const totalInfo = session.getLineCountInfo();
      const adjTotal = { count: Math.max(1, state.csvHasHeader ? totalInfo.count - 1 : totalInfo.count), isExact: totalInfo.isExact };
      const banner = createVirtualNavBanner({
        startLine: dataStart,
        endLine: dataEnd,
        lineCountInfo: adjTotal,
        isExactPos: st.startLineExact,
        onJumpHead: async () => { if (navRef) await navRef.jumpHead(); },
        onJumpLine: async (lineNum, onProgress) => { if (navRef) await navRef.jumpLine(lineNum, onProgress); },
        onJumpTail: async (onProgress) => { if (navRef) await navRef.jumpTail(onProgress); }
      });

      const tableApi = drawCsvTable(null, {
        partialBannerEl: banner,
        virtualSession: session,
        parseCurrentWindow,
        isTsv,
        fullSearchState
      });
      if (tableApi && tableApi._virtualNav) navRef = tableApi._virtualNav;
      restoreOrMountCompareRightPane();
    };
    renderView();
  }

  function drawCsvTable(dpContext = null, tableOptions = {}) {
    let rows = [];
    const vs = tableOptions.virtualSession || null;
    const fullSearch = tableOptions.fullSearchState || null;
    const hasFullSearch = () => !!(vs && fullSearch && fullSearch.result);

    function computeFilteredAndSortedRows() {
      if (hasFullSearch()) {
        let list = fullSearch.result.rows;
        if (state.csvSortCol !== null) {
          const col = state.csvSortCol;
          const asc = state.csvSortAsc ? 1 : -1;
          list = [...list].sort((a, b) => {
            const va = a.row[col] ?? '';
            const vb = b.row[col] ?? '';
            const na = Number(va), nb = Number(vb);
            if (va !== '' && vb !== '' && !isNaN(na) && !isNaN(nb)) return (na - nb) * asc;
            return String(va).localeCompare(String(vb), 'ja') * asc;
          });
        }
        rows = list;
        return;
      }
      let list = currentCsvData.rows;
      const q = !vs ? state.csvSearch.trim().toLowerCase() : '';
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
            <input type="text" class="search-input" id="csvSearchBox" style="width:210px;" placeholder="${vs ? '全行から絞り込み (Enter)…' : '行を絞り込み...'}" value="${escapeHtml(state.csvSearch)}">
            ${vs ? `<button type="button" id="csvSearchRunBtn" title="ファイル全体から絞り込み (Enter)">🔍 絞込</button><button type="button" id="csvSearchClearBtn" style="display:none;" title="絞り込みを解除">✕ 解除</button>` : ''}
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
        <div id="csvPartialBannerSlot"></div>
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
    if (tableOptions.partialBannerEl) {
      const slot = document.getElementById('csvPartialBannerSlot');
      if (slot) slot.replaceWith(tableOptions.partialBannerEl);
    }

    const wrap = document.getElementById('csvTableWrap');
    const tbody = document.getElementById('csvTbody');
    const rangeEl = document.getElementById('csvVisibleRange');
    const countBadge = document.getElementById('csvCountBadge');
    const ROW_H = 31;
    const OVERSCAN = 15;
    const colSpan = currentCsvData.headers.length + 1;
    let lastStart = -1;
    let lastEnd = -1;
    let vsFetchSeq = 0;
    let vsIsFetching = false;
    let vsSeekTimer = null;
    const MAX_VIRTUAL_H = 400000;

    const getWinStartIdx = () => {
      if (!vs) return 0;
      if (vs.state.startByte === 0 && state.csvHasHeader) return 0;
      return Math.max(0, state.csvHasHeader ? vs.state.startLine - 2 : vs.state.startLine - 1);
    };

    const syncCsvVirtualBanner = () => {
      if (!vs) return;
      const rawInfo = vs.getLineCountInfo();
      const adjInfo = { count: Math.max(1, state.csvHasHeader ? rawInfo.count - 1 : rawInfo.count), isExact: rawInfo.isExact };
      updateFileMeta(vs.file.size, null, null, rawInfo);
      const winStart = getWinStartIdx() + 1;
      const winEnd = winStart + Math.max(0, rows.length - 1);
      if (tableOptions.partialBannerEl && tableOptions.partialBannerEl._updateStatus) {
        tableOptions.partialBannerEl._updateStatus(winStart, winEnd, adjInfo, vs.state.startLineExact);
      }
    };

    const triggerCsvVsFetch = (fn) => {
      if (!vs || vsIsFetching) return;
      vsIsFetching = true;
      const mySeq = vsFetchSeq;
      fn().then((changed) => {
        vsIsFetching = false;
        if (changed && mySeq === vsFetchSeq) {
          if (tableOptions.parseCurrentWindow) tableOptions.parseCurrentWindow();
          computeFilteredAndSortedRows();
          lastStart = -1;
          lastEnd = -1;
          syncCsvVirtualBanner();
          renderVisibleRows();
        }
      }).catch(() => { vsIsFetching = false; });
    };

    function renderVisibleRows() {
      const viewH = wrap.clientHeight > 80 ? wrap.clientHeight : Math.max(500, window.innerHeight - 230);
      const scrollTop = wrap.scrollTop;
      const isFilteredOrSorted = hasFullSearch() || state.csvSortCol !== null;

      if (vs && !isFilteredOrSorted) {
        const rawInfo = vs.getLineCountInfo();
        const totalRows = Math.max(1, state.csvHasHeader ? rawInfo.count - 1 : rawInfo.count);
        const layout = computeVirtualWindowLayout(scrollTop, viewH, totalRows, ROW_H, OVERSCAN, MAX_VIRTUAL_H);

        const winStartIdx = getWinStartIdx();
        const winLen = rows.length;
        const winEndIdx = winStartIdx + Math.max(0, winLen - 1);

        if (layout.targetEnd > winEndIdx && layout.targetEnd <= winEndIdx + 400 && vs.state.endByte < vs.file.size) {
          triggerCsvVsFetch(() => vs.shiftDown());
        } else if (layout.targetStart < winStartIdx && layout.targetStart >= winStartIdx - 400 && vs.state.startByte > 0) {
          triggerCsvVsFetch(() => vs.shiftUp());
        } else if (layout.targetStart > winEndIdx || layout.targetEnd < winStartIdx) {
          if (vsSeekTimer) clearTimeout(vsSeekTimer);
          vsSeekTimer = setTimeout(() => {
            const mySeq = ++vsFetchSeq;
            vs.seekByRatio(layout.ratio).then((changed) => {
              if (changed && mySeq === vsFetchSeq) {
                if (tableOptions.parseCurrentWindow) tableOptions.parseCurrentWindow();
                computeFilteredAndSortedRows();
                lastStart = -1;
                lastEnd = -1;
                syncCsvVirtualBanner();
                renderVisibleRows();
              }
            });
          }, 70);
        } else {
          if (winEndIdx - layout.targetEnd < 200 && vs.state.endByte < vs.file.size) {
            triggerCsvVsFetch(() => vs.shiftDown());
          } else if (layout.targetStart - winStartIdx < 200 && vs.state.startByte > 0) {
            triggerCsvVsFetch(() => vs.shiftUp());
          }
        }

        const shownStart = Math.min(totalRows, layout.firstVis + 1);
        const shownEnd = Math.min(totalRows, layout.firstVis + layout.visCount);
        const prefix = rawInfo.isExact ? '' : '約 ';
        rangeEl.textContent = `${shownStart.toLocaleString()}–${shownEnd.toLocaleString()} / ${prefix}${totalRows.toLocaleString()} 行`;
        countBadge.textContent = `${prefix}${totalRows.toLocaleString()} 行 × ${currentCsvData.headers.length} 列`;

        const drawStart = Math.max(layout.targetStart, winStartIdx);
        const drawEnd = Math.min(layout.targetEnd, winEndIdx);
        const { topPad, bottomPad } = computeVirtualPads(scrollTop, layout, drawStart, drawEnd, ROW_H);

        if (drawStart === lastStart && drawEnd === lastEnd) {
          const topDiv = tbody.querySelector('tr.csv-vspacer.is-top div');
          const botDiv = tbody.querySelector('tr.csv-vspacer.is-bot div');
          if (topDiv) topDiv.style.height = `${topPad}px`;
          if (botDiv) botDiv.style.height = `${bottomPad}px`;
          return;
        }
        lastStart = drawStart;
        lastEnd = drawEnd;

        const activeFind = (state.findEnabled && state.findQuery && state.findMatches[state.findIndex]) ? state.findMatches[state.findIndex] : null;
        const parts = [];
        parts.push(`<tr class="csv-vspacer is-top"><td colspan="${colSpan}"><div style="height:${topPad}px;"></div></td></tr>`);
        if (drawStart <= drawEnd && winLen > 0) {
          for (let g = drawStart; g <= drawEnd; g++) {
            const localIdx = g - winStartIdx;
            parts.push(buildCsvRowHtml(rows[localIdx], g, activeFind));
          }
        }
        parts.push(`<tr class="csv-vspacer is-bot"><td colspan="${colSpan}"><div style="height:${bottomPad}px;"></div></td></tr>`);
        tbody.innerHTML = parts.join('');
        return;
      }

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
      const fullMode = hasFullSearch();
      for (let i = 0; i < slice.length; i++) {
        const item = slice[i];
        if (fullMode) {
          parts.push(buildCsvRowHtml(item.row, item.origRowNum - 1, activeFind, startIdx + i));
        } else {
          parts.push(buildCsvRowHtml(item, startIdx + i, activeFind, startIdx + i));
        }
      }
      if (bottomPad > 0) parts.push(`<tr class="csv-vspacer"><td colspan="${colSpan}"><div style="height:${bottomPad}px;"></div></td></tr>`);
      tbody.innerHTML = parts.join('');
    }

    function buildCsvRowHtml(r, rIdx, activeFind, localRowPos = rIdx) {
      const rowNum = rIdx + 1;
      return `<tr data-local-pos="${localRowPos}"><td class="csv-rn" title="ダブルクリックで行の詳細を表示">${rowNum}</td>${currentCsvData.headers.map((_, c) => {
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

    if (vs && !tableOptions.isRightPane) {
      state.csvFindApi = null;
      state.virtualFindApi = {
        async findMatches(q, caseSensitive, opts = {}) {
          const needle = caseSensitive ? q : q.toLowerCase();
          if (hasFullSearch()) {
            const matches = [];
            let truncated = false;
            for (let pos = 0; pos < rows.length; pos++) {
              const item = rows[pos];
              const rArr = item.row || [];
              const rIdx = item.origRowNum - 1;
              for (let c = 0; c < currentCsvData.headers.length; c++) {
                const cell = String(rArr[c] ?? '');
                const hay = caseSensitive ? cell : cell.toLowerCase();
                if (hay.includes(needle)) {
                  matches.push({ rowIdx: rIdx, colIdx: c, localPos: pos });
                  if (matches.length >= 5000) { truncated = true; break; }
                }
              }
              if (truncated) break;
            }
            return { matches, truncated };
          }
          const delim = tableOptions.isTsv ? '\t' : '';
          const colCount = currentCsvData.headers.length;
          return await vs.searchLines({
            query: q,
            rawPreFilter: true,
            expandArrays: true,
            maxResults: 5000,
            skipFirstLine: state.csvHasHeader,
            signal: opts.signal,
            onProgress: opts.onProgress,
            lineMatcher: (lineText, physLineNo) => {
              const p = Papa.parse(lineText, { delimiter: delim, skipEmptyLines: false });
              const cells = (p.data && p.data[0]) ? p.data[0] : [];
              const rIdx = state.csvHasHeader ? (physLineNo - 2) : (physLineNo - 1);
              const hits = [];
              const limit = Math.max(colCount, cells.length);
              for (let c = 0; c < limit; c++) {
                const cell = String(cells[c] ?? '');
                const hay = caseSensitive ? cell : cell.toLowerCase();
                if (hay.includes(needle)) hits.push({ rowIdx: rIdx, colIdx: c });
              }
              return hits.length ? hits : null;
            }
          });
        },
        async jumpToMatch(match) {
          if (!match) return;
          const viewH = wrap.clientHeight > 80 ? wrap.clientHeight : 500;
          if (hasFullSearch()) {
            let pos = (match.localPos !== undefined && rows[match.localPos] && (rows[match.localPos].origRowNum - 1) === match.rowIdx)
              ? match.localPos
              : rows.findIndex(r => (r.origRowNum - 1) === match.rowIdx);
            if (pos < 0) pos = 0;
            wrap.scrollTop = Math.max(0, pos * ROW_H - viewH / 2 + ROW_H / 2);
          } else {
            const winStart = getWinStartIdx();
            const winEnd = winStart + rows.length - 1;
            if (match.rowIdx < winStart || match.rowIdx > winEnd) {
              const targetLine = state.csvHasHeader ? (match.rowIdx + 2) : (match.rowIdx + 1);
              await vs.jumpToLine(targetLine);
              tableOptions.parseCurrentWindow();
              computeFilteredAndSortedRows();
              syncCsvVirtualBanner();
            }
            const rawInfo = vs.getLineCountInfo();
            const totalRows = Math.max(1, state.csvHasHeader ? rawInfo.count - 1 : rawInfo.count);
            wrap.scrollTop = calcVirtualJumpScrollTop(match.rowIdx, viewH, totalRows, ROW_H, MAX_VIRTUAL_H);
          }
          lastStart = -1;
          lastEnd = -1;
          renderVisibleRows();
          requestAnimationFrame(() => {
            const curTd = tbody.querySelector('td.csv-find-current');
            if (curTd) curTd.scrollIntoView({ block: 'nearest', inline: 'center' });
          });
        },
        redraw() {
          lastStart = -1;
          lastEnd = -1;
          renderVisibleRows();
        }
      };
    } else if (!tableOptions.isRightPane) {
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
    }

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
      let prevW = wrap.clientWidth;
      let prevH = wrap.clientHeight;
      new ResizeObserver(() => {
        if (wrap.clientWidth === prevW && wrap.clientHeight === prevH) return;
        prevW = wrap.clientWidth;
        prevH = wrap.clientHeight;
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
      let rowArr;
      if (hasFullSearch()) {
        const pos = Number(tr.dataset.localPos);
        rowArr = (Number.isInteger(pos) && rows[pos]) ? rows[pos].row : [];
      } else {
        const localRowIdx = vs && state.csvSortCol === null ? (rowNum - 1 - getWinStartIdx()) : (rowNum - 1);
        rowArr = rows[localRowIdx] || [];
      }
      if (td.classList.contains('csv-rn')) {
        openRowModal(`📋 行 ${rowNum} の詳細（全${currentCsvData.headers.length}列）`, currentCsvData.headers, rowArr);
        return;
      }
      const colIdx = td.cellIndex - 1;
      if (colIdx < 0) return;
      const rawVal = rowArr[colIdx] ?? '';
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
      bindDropdownHoverAutoClose({
        containers: [csvColBtn, csvColMenu],
        menuEl: csvColMenu,
        isOpen: () => csvColMenu.classList.contains('visible'),
        close: () => csvColMenu.classList.remove('visible')
      });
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
    const csvSearchRunBtn = document.getElementById('csvSearchRunBtn');
    const csvSearchClearBtn = document.getElementById('csvSearchClearBtn');

    const updateCsvFullSearchUi = () => {
      if (!vs) return;
      const isSearching = !!(fullSearch && fullSearch.signal && !fullSearch.signal.aborted);
      if (csvSearchRunBtn) {
        csvSearchRunBtn.disabled = false;
        if (!isSearching) csvSearchRunBtn.textContent = '🔍 絞込';
      }
      if (csvSearchClearBtn) {
        csvSearchClearBtn.style.display = (hasFullSearch() || isSearching) ? '' : 'none';
        csvSearchClearBtn.textContent = isSearching ? '✕ 中止' : '✕ 解除';
      }
      if (hasFullSearch()) {
        const r = fullSearch.result;
        const limText = r.truncated ? ' (上限5,000件)' : (r.aborted ? ' (中断)' : '');
        countBadge.textContent = `絞込結果: ${rows.length.toLocaleString()} 件${limText} × ${currentCsvData.headers.length} 列`;
      }
    };

    const clearCsvFullSearch = () => {
      if (!vs || !fullSearch) return;
      if (fullSearch.signal) { fullSearch.signal.aborted = true; fullSearch.signal = null; }
      fullSearch.result = null;
      state.csvSearch = '';
      searchBox.value = '';
      updateCsvFullSearchUi();
      refreshBodyOnly();
      syncCsvVirtualBanner();
    };

    const runFullCsvSearch = async (queryStr) => {
      if (!vs || !fullSearch) return;
      if (fullSearch.signal) fullSearch.signal.aborted = true;
      const q = String(queryStr || '').trim();
      state.csvSearch = queryStr;
      if (!q) {
        clearCsvFullSearch();
        return;
      }
      const needle = q.toLowerCase();
      const cols = state.csvSearchCols;
      const delim = tableOptions.isTsv ? '\t' : '';
      const sig = { aborted: false };
      fullSearch.signal = sig;
      if (csvSearchRunBtn) csvSearchRunBtn.textContent = '検索中… 0%';
      updateCsvFullSearchUi();
      try {
        const res = await vs.searchLines({
          query: q,
          maxResults: 5000,
          skipFirstLine: state.csvHasHeader,
          signal: sig,
          onProgress: (done, total, hitCount) => {
            if (sig.aborted) return;
            const pct = total > 0 ? Math.min(99, Math.round((done / total) * 100)) : 0;
            if (csvSearchRunBtn) csvSearchRunBtn.textContent = `検索中… ${pct}% (${hitCount.toLocaleString()})`;
          },
          lineMatcher: (lineText, physLineNo) => {
            const p = Papa.parse(lineText, { delimiter: delim, skipEmptyLines: false });
            const r = p.data && p.data[0];
            if (!r) return null;
            if (cols !== null) {
              let matched = false;
              for (const c of cols) {
                if (String(r[c] ?? '').toLowerCase().includes(needle)) { matched = true; break; }
              }
              if (!matched) return null;
            }
            const origRowNum = state.csvHasHeader ? (physLineNo - 1) : physLineNo;
            return { row: r, origRowNum };
          }
        });
        if (fullSearch.signal !== sig) return;
        fullSearch.signal = null;
        fullSearch.result = { query: q, rows: res.matches, truncated: res.truncated, aborted: res.aborted };
        refreshBodyOnly();
        updateCsvFullSearchUi();
        syncCsvVirtualBanner();
      } catch (err) {
        if (fullSearch.signal === sig) fullSearch.signal = null;
        updateCsvFullSearchUi();
      }
    };

    if (vs) updateCsvFullSearchUi();

    let isComposing = false;
    searchBox.addEventListener('compositionstart', () => { isComposing = true; });
    searchBox.addEventListener('compositionend', (e) => {
      isComposing = false;
      state.csvSearch = e.target.value;
      if (!vs) refreshBodyOnly();
    });
    searchBox.addEventListener('input', (e) => {
      if (isComposing || e.isComposing) return;
      state.csvSearch = e.target.value;
      if (!vs) refreshBodyOnly();
    });
    if (vs) {
      searchBox.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !isComposing && !e.isComposing) {
          e.preventDefault();
          runFullCsvSearch(searchBox.value);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          if (searchBox.value || hasFullSearch()) clearCsvFullSearch();
        }
      });
      if (csvSearchRunBtn) csvSearchRunBtn.onclick = () => runFullCsvSearch(searchBox.value);
      if (csvSearchClearBtn) csvSearchClearBtn.onclick = () => clearCsvFullSearch();
    }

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
        drawCsvTable(dpContext, tableOptions);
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
        drawCsvTable(dpContext, tableOptions);
      };
    });

    if (vs) {
      return {
        _virtualNav: {
          async jumpHead() {
            if (vsSeekTimer) { clearTimeout(vsSeekTimer); vsSeekTimer = null; }
            if (fullSearch) {
              if (fullSearch.signal) { fullSearch.signal.aborted = true; fullSearch.signal = null; }
              fullSearch.result = null;
            }
            state.csvSearch = '';
            if (searchBox) searchBox.value = '';
            updateCsvFullSearchUi();
            vsFetchSeq++;
            await vs.init();
            if (tableOptions.parseCurrentWindow) tableOptions.parseCurrentWindow();
            computeFilteredAndSortedRows();
            lastStart = -1;
            lastEnd = -1;
            wrap.scrollTop = 0;
            syncCsvVirtualBanner();
            renderVisibleRows();
          },
          async jumpLine(lineNum, onProgress) {
            if (vsSeekTimer) { clearTimeout(vsSeekTimer); vsSeekTimer = null; }
            if (fullSearch) {
              if (fullSearch.signal) { fullSearch.signal.aborted = true; fullSearch.signal = null; }
              fullSearch.result = null;
            }
            const mySeq = ++vsFetchSeq;
            const physLine = state.csvHasHeader ? (lineNum + 1) : lineNum;
            const res = await vs.jumpToLine(physLine, onProgress);
            if (mySeq !== vsFetchSeq) return;
            state.csvSearch = '';
            if (searchBox) searchBox.value = '';
            state.csvSortCol = null;
            updateCsvFullSearchUi();
            if (tableOptions.parseCurrentWindow) tableOptions.parseCurrentWindow();
            computeFilteredAndSortedRows();
            lastStart = -1;
            lastEnd = -1;
            const rawInfo = vs.getLineCountInfo();
            const totalRows = Math.max(1, state.csvHasHeader ? rawInfo.count - 1 : rawInfo.count);
            const vh = wrap.clientHeight > 80 ? wrap.clientHeight : Math.max(500, window.innerHeight - 230);
            const targetDataIdx = state.csvHasHeader ? Math.max(0, res.actualLine - 2) : Math.max(0, res.actualLine - 1);
            wrap.scrollTop = calcVirtualJumpScrollTop(targetDataIdx, vh, totalRows, ROW_H, MAX_VIRTUAL_H);
            syncCsvVirtualBanner();
            renderVisibleRows();
          },
          async jumpTail(onProgress) {
            if (vsSeekTimer) { clearTimeout(vsSeekTimer); vsSeekTimer = null; }
            if (fullSearch) {
              if (fullSearch.signal) { fullSearch.signal.aborted = true; fullSearch.signal = null; }
              fullSearch.result = null;
            }
            state.csvSearch = '';
            if (searchBox) searchBox.value = '';
            updateCsvFullSearchUi();
            vsFetchSeq++;
            await vs.jumpToTail(onProgress);
            if (tableOptions.parseCurrentWindow) tableOptions.parseCurrentWindow();
            computeFilteredAndSortedRows();
            lastStart = -1;
            lastEnd = -1;
            const rawInfo = vs.getLineCountInfo();
            const totalRows = Math.max(1, state.csvHasHeader ? rawInfo.count - 1 : rawInfo.count);
            const vh = wrap.clientHeight > 80 ? wrap.clientHeight : Math.max(500, window.innerHeight - 230);
            wrap.scrollTop = calcVirtualJumpScrollTop(totalRows, vh, totalRows, ROW_H, MAX_VIRTUAL_H);
            syncCsvVirtualBanner();
            renderVisibleRows();
            wrap.scrollTop = Math.max(0, wrap.scrollHeight - wrap.clientHeight);
          }
        }
      };
    }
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
        state.csvEncodingManual = true;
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
      const text = decodeCsvBuffer(buf);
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
    const isVirtualJson = !!options.virtualSession;
    filterInput.type = 'text';
    filterInput.className = 'search-input json-filter-input';
    filterInput.placeholder = isVirtualJson ? '全行から絞り込み (Enter)…' : 'キー・値を絞り込み...';
    filterInput.title = isVirtualJson ? 'ファイル全体からキー・値・行番号を検索 (Enterで実行)' : 'キー名・値・JSONPath（$.〜）でツリーを絞り込み';
    const filterClearBtn = document.createElement('button');
    filterClearBtn.type = 'button';
    filterClearBtn.className = 'json-filter-clear';
    filterClearBtn.textContent = '✕';
    filterClearBtn.title = '絞り込みをクリア';
    filterClearBtn.setAttribute('aria-label', '絞り込みをクリア');
    filterWrap.append(filterInput, filterClearBtn);

    let fullSearchRunBtn = null;
    let fullSearchCancelBtn = null;
    if (isVirtualJson) {
      fullSearchRunBtn = document.createElement('button');
      fullSearchRunBtn.type = 'button';
      fullSearchRunBtn.textContent = '🔍 絞込';
      fullSearchRunBtn.title = 'ファイル全体から絞り込み (Enter)';
      fullSearchCancelBtn = document.createElement('button');
      fullSearchCancelBtn.type = 'button';
      fullSearchCancelBtn.textContent = '✕ 解除';
      fullSearchCancelBtn.style.display = 'none';
    }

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
      const pretty = JSON.stringify(vs ? winData : data, null, 2);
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

    leftGroup.append(filterWrap);
    if (fullSearchRunBtn) leftGroup.append(fullSearchRunBtn, fullSearchCancelBtn);
    leftGroup.append(filterCountEl, expandAllBtn, collapseAllBtn, depthGroup, copyPrettyBtn, clearSortBtn);

    const statsGroup = document.createElement('div');
    statsGroup.className = 'json-stats-group';
    const statsEl = document.createElement('span');
    statsEl.className = 'json-stats';
    if (isJsonl && Array.isArray(data)) {
      statsEl.textContent = options.virtualSession ? 'JSONL' : `JSONL (${data.length.toLocaleString()} 行)`;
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

    const vs = options.virtualSession || null;
    let winData = data;
    let vsFetchSeq = 0;
    let vsIsFetching = false;
    let vsSeekTimer = null;
    const MAX_VIRTUAL_H = 400000;

    let fullJsonSearch = null;
    let fullJsonSearchSignal = null;
    let rootNode = null;
    let savedCollapseMap = null;
    let lastTreeWindowKey = '';
    const getTreeWindowKey = () => {
      if (vs && fullJsonSearch) return `search:${fullJsonSearch.query}:${fullJsonSearch.items.length}`;
      return vs ? `${vs.state.startByte}:${vs.state.endByte}` : 'static';
    };
    function rebuildTreeFromWindow(force = false) {
      const winKey = getTreeWindowKey();
      if (!force && lastTreeWindowKey === winKey && rootNode) return;
      lastTreeWindowKey = winKey;
      savedCollapseMap = null;
      const inSearch = !!(vs && fullJsonSearch);
      const treeData = inSearch ? fullJsonSearch.items.map(e => e.item) : (vs ? winData : data);
      const jsonlBase = (!inSearch && isJsonl) ? (vs ? vs.state.startLine : 1) : null;
      const jsonlLineNums = (inSearch && isJsonl) ? fullJsonSearch.items.map(e => e.origIdx + 1) : null;
      rootNode = buildJsonNode(null, treeData, 0, {
        parentPath: '$',
        isArrayItem: false,
        jsonlLineBase: jsonlBase,
        jsonlLineNums,
        onHoverPath: (p) => {
          pathVal.dataset.path = p;
          pathVal.textContent = p;
        }
      });
      treeBody.replaceChildren(rootNode);
    }
    rebuildTreeFromWindow(true);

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

    function syncVirtualBanner() {
      if (!vs) return;
      const curInfo = vs.getLineCountInfo();
      updateFileMeta(vs.file.size, null, null, curInfo);
      if (options.partialBannerEl && options.partialBannerEl._updateStatus) {
        options.partialBannerEl._updateStatus(vs.state.startLine, vs.state.endLine, curInfo, vs.state.startLineExact);
      }
    }

    function refreshVirtualWindow() {
      if (!vs) return;
      winData = parseJsonlChunkLines(vs.getLoadedText());
      const baseIdx = vs.state.startLine - 1;
      tableFilteredRows = winData.map((item, idx) => ({ item, origIdx: baseIdx + idx }));
      lastTableStart = -1;
      lastTableEnd = -1;
      syncVirtualBanner();
    }

    function triggerVsFetch(fn) {
      if (!vs || vsIsFetching) return;
      vsIsFetching = true;
      const mySeq = vsFetchSeq;
      fn().then((changed) => {
        vsIsFetching = false;
        if (changed && mySeq === vsFetchSeq) {
          refreshVirtualWindow();
          renderVisibleTableRows();
        }
      }).catch(() => { vsIsFetching = false; });
    }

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

    function buildJsonTableRowHtml(entry, rowPos, rawQ, activeFind = null) {
      const { item, origIdx } = entry;
      const dispNum = isJsonl ? (origIdx + 1) : origIdx;
      const idxText = String(dispNum);
      const hasDocFind = !!(state.findEnabled && state.findQuery);
      const isRnCur = !!(activeFind && activeFind.origIdx === origIdx && activeFind.colKey === '__rn__');
      const idxHtml = hasDocFind
        ? highlightFindMatchHtml(idxText, state.findQuery, state.findCase, isRnCur)
        : (rawQ ? highlightPlainTextToHtml(idxText, rawQ) : escapeHtml(idxText));
      const rnTitle = isJsonl
        ? `行番号: ${dispNum}&#10;ダブルクリックで行の詳細を表示`
        : `元のインデックス: $[${origIdx}]&#10;ダブルクリックで行の詳細を表示`;
      const cells = [`<td class="csv-rn${isRnCur ? ' csv-find-current' : ''}" title="${rnTitle}">${idxHtml}</td>`];
      for (const col of tableColumns) {
        const val = getRowCellValue(item, col);
        if (val === undefined) {
          cells.push('<td class="json-table-undef" title="未定義"></td>');
          continue;
        }
        const rawText = formatTableCellSearchText(val);
        const isCur = !!(activeFind && activeFind.origIdx === origIdx && activeFind.colKey === col.key);
        const hlText = hasDocFind
          ? highlightFindMatchHtml(rawText, state.findQuery, state.findCase, isCur)
          : (rawQ ? highlightPlainTextToHtml(rawText, rawQ) : escapeHtml(rawText));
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
        if (isCur) cls = `${cls} csv-find-current`.trim();
        const titleText = (typeof val === 'object' && val !== null)
          ? (rawText.length > 200 ? `${rawText.slice(0, 200)}…` : rawText)
          : rawText;
        cells.push(`<td class="${cls}" title="${escapeHtml(titleText)}&#10;ダブルクリックで詳細を表示">${hlText}</td>`);
      }
      return `<tr data-row-pos="${rowPos}">${cells.join('')}</tr>`;
    }

    function renderVisibleTableRows() {
      if (!tableWrap || !tableTbody) return;
      const colSpan = tableColumns.length + 1;
      const rawQ = (filterInput.value || '').trim();
      const viewH = tableWrap.clientHeight > 80 ? tableWrap.clientHeight : Math.max(500, window.innerHeight - 230);
      const scrollTop = tableWrap.scrollTop;

      if (vs && !fullJsonSearch && tableSortCol === null) {
        const curInfo = vs.getLineCountInfo();
        const total = Math.max(1, curInfo.count);
        const layout = computeVirtualWindowLayout(scrollTop, viewH, total, TABLE_ROW_H, TABLE_OVERSCAN, MAX_VIRTUAL_H);

        const winStartIdx = vs.state.startLine - 1;
        const winLen = tableFilteredRows.length;
        const winEndIdx = winStartIdx + Math.max(0, winLen - 1);

        if (layout.targetEnd > winEndIdx && layout.targetEnd <= winEndIdx + 400 && vs.state.endByte < vs.file.size) {
          triggerVsFetch(() => vs.shiftDown());
        } else if (layout.targetStart < winStartIdx && layout.targetStart >= winStartIdx - 400 && vs.state.startByte > 0) {
          triggerVsFetch(() => vs.shiftUp());
        } else if (layout.targetStart > winEndIdx || layout.targetEnd < winStartIdx) {
          if (vsSeekTimer) clearTimeout(vsSeekTimer);
          vsSeekTimer = setTimeout(() => {
            const mySeq = ++vsFetchSeq;
            vs.seekByRatio(layout.ratio).then((changed) => {
              if (changed && mySeq === vsFetchSeq) {
                refreshVirtualWindow();
                renderVisibleTableRows();
              }
            });
          }, 70);
        } else {
          if (winEndIdx - layout.targetEnd < 200 && vs.state.endByte < vs.file.size) {
            triggerVsFetch(() => vs.shiftDown());
          } else if (layout.targetStart - winStartIdx < 200 && vs.state.startByte > 0) {
            triggerVsFetch(() => vs.shiftUp());
          }
        }

        const shownStart = Math.min(total, layout.firstVis + 1);
        const shownEnd = Math.min(total, layout.firstVis + layout.visCount);
        const prefix = curInfo.isExact ? '' : '約 ';
        visibleRangeEl.textContent = `${shownStart.toLocaleString()}–${shownEnd.toLocaleString()} / ${prefix}${total.toLocaleString()} 行`;

        const drawStart = Math.max(layout.targetStart, winStartIdx);
        const drawEnd = Math.min(layout.targetEnd, winEndIdx);
        const { topPad, bottomPad } = computeVirtualPads(scrollTop, layout, drawStart, drawEnd, TABLE_ROW_H);

        if (drawStart === lastTableStart && drawEnd === lastTableEnd) {
          const topDiv = tableTbody.querySelector('tr.csv-vspacer.is-top div');
          const botDiv = tableTbody.querySelector('tr.csv-vspacer.is-bot div');
          if (topDiv) topDiv.style.height = `${topPad}px`;
          if (botDiv) botDiv.style.height = `${bottomPad}px`;
          return;
        }
        lastTableStart = drawStart;
        lastTableEnd = drawEnd;

        const activeFind = (state.findEnabled && state.findQuery && state.findMatches[state.findIndex]) ? state.findMatches[state.findIndex] : null;
        const parts = [];
        parts.push(`<tr class="csv-vspacer is-top"><td colspan="${colSpan}"><div style="height:${topPad}px;"></div></td></tr>`);
        if (drawStart <= drawEnd && winLen > 0) {
          for (let g = drawStart; g <= drawEnd; g++) {
            const localIdx = g - winStartIdx;
            parts.push(buildJsonTableRowHtml(tableFilteredRows[localIdx], localIdx, rawQ, activeFind));
          }
        }
        parts.push(`<tr class="csv-vspacer is-bot"><td colspan="${colSpan}"><div style="height:${bottomPad}px;"></div></td></tr>`);
        tableTbody.innerHTML = parts.join('');
        return;
      }

      const total = tableFilteredRows.length;
      if (!total) {
        visibleRangeEl.textContent = '0 行';
        tableTbody.innerHTML = `<tr><td colspan="${colSpan}" class="json-table-empty">「${escapeHtml(rawQ)}」に一致する行はありません</td></tr>`;
        lastTableStart = -1;
        lastTableEnd = -1;
        return;
      }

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
      const activeFind = (state.findEnabled && state.findQuery && state.findMatches[state.findIndex]) ? state.findMatches[state.findIndex] : null;
      const parts = [];
      if (topPad > 0) parts.push(`<tr class="csv-vspacer"><td colspan="${colSpan}"><div style="height:${topPad}px;"></div></td></tr>`);
      for (let r = startIdx; r < endIdx; r++) {
        parts.push(buildJsonTableRowHtml(tableFilteredRows[r], r, rawQ, activeFind));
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
      rnTh.title = isJsonl ? '行番号 (1〜)' : '配列インデックス ($[i])';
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
          const modalTitle = isJsonl
            ? `📋 行 ${entry.origIdx + 1} の詳細（全${tableColumns.length}列）`
            : `📋 インデックス $[${entry.origIdx}] の詳細（全${tableColumns.length}列）`;
          openRowModal(modalTitle, headers, rowArr);
          return;
        }
        const colIdx = td.cellIndex - 1;
        const col = tableColumns[colIdx];
        if (!col) return;
        const val = getRowCellValue(entry.item, col);
        if (val === undefined) return;
        const titlePath = isJsonl
          ? (col.isRawValue ? `行 ${entry.origIdx + 1}` : `行 ${entry.origIdx + 1} / ${col.label}`)
          : (col.isRawValue ? `$[${entry.origIdx}]` : formatJsonChildPath(`$[${entry.origIdx}]`, col.key, false));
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
        let prevW = tableWrap.clientWidth;
        let prevH = tableWrap.clientHeight;
        new ResizeObserver(() => {
          if (viewMode !== 'table') return;
          if (tableWrap.clientWidth === prevW && tableWrap.clientHeight === prevH) return;
          prevW = tableWrap.clientWidth;
          prevH = tableWrap.clientHeight;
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

    function renderJsonTableBody(targetOrigIdx = null) {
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

      const baseIdx = vs ? (vs.state.startLine - 1) : 0;
      let list;
      if (vs && fullJsonSearch) {
        list = fullJsonSearch.items;
      } else {
        list = winData.map((item, localIdx) => ({ item, origIdx: baseIdx + localIdx }));
        if (!vs && needle) {
          list = list.filter(({ item, origIdx }) => {
            const dispNum = isJsonl ? (origIdx + 1) : origIdx;
            if (`[${origIdx}]`.includes(needle) || `$[${origIdx}]`.includes(needle) || String(dispNum).includes(needle)) {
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
      }

      if (tableSortCol !== null && tableColumns[tableSortCol]) {
        const sortCol = tableColumns[tableSortCol];
        const asc = tableSortAsc ? 1 : -1;
        list = [...list].sort((a, b) => compareTableCellValues(getRowCellValue(a.item, sortCol), getRowCellValue(b.item, sortCol), asc));
      }

      tableFilteredRows = list;
      if (vs && fullJsonSearch) {
        const limText = fullJsonSearch.truncated ? ' (上限5,000件)' : (fullJsonSearch.aborted ? ' (中断)' : '');
        filterCountEl.textContent = list.length > 0
          ? `絞込結果: ${list.length.toLocaleString()} 件${limText}`
          : '該当なし';
      } else if (!vs && rawQ) {
        filterCountEl.textContent = list.length > 0
          ? `${list.length.toLocaleString()} / ${data.length.toLocaleString()} 行`
          : '該当なし';
      } else {
        filterCountEl.textContent = '';
      }

      let nextScrollTop = 0;
      if (targetOrigIdx !== null && targetOrigIdx >= 0) {
        if (vs && !fullJsonSearch && tableSortCol === null) {
          const curInfo = vs.getLineCountInfo();
          const total = Math.max(1, curInfo.count);
          const vh = tableWrap.clientHeight > 80 ? tableWrap.clientHeight : Math.max(500, window.innerHeight - 230);
          nextScrollTop = calcVirtualJumpScrollTop(targetOrigIdx, vh, total, TABLE_ROW_H, MAX_VIRTUAL_H);
        } else if (tableFilteredRows.length > 0) {
          let pos = tableFilteredRows.findIndex(r => r.origIdx === targetOrigIdx);
          if (pos < 0) pos = tableFilteredRows.findIndex(r => r.origIdx >= targetOrigIdx);
          if (pos < 0) pos = 0;
          nextScrollTop = pos * TABLE_ROW_H;
        }
      }
      tableWrap.scrollTop = nextScrollTop;
      lastTableStart = -1;
      lastTableEnd = -1;
      renderVisibleTableRows();
      requestAnimationFrame(() => {
        if (nextScrollTop > 0 && Math.abs(tableWrap.scrollTop - nextScrollTop) > 2) {
          tableWrap.scrollTop = nextScrollTop;
        }
        lastTableStart = -1;
        renderVisibleTableRows();
      });
    }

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

    function getCurrentTableTopOrigIdx() {
      if (!tableWrap) return 0;
      const rawQ = (filterInput.value || '').trim();
      if (vs && !rawQ && tableSortCol === null) {
        const viewH = tableWrap.clientHeight > 80 ? tableWrap.clientHeight : Math.max(500, window.innerHeight - 230);
        const total = Math.max(1, vs.getLineCountInfo().count);
        const layout = computeVirtualWindowLayout(tableWrap.scrollTop, viewH, total, TABLE_ROW_H, TABLE_OVERSCAN, MAX_VIRTUAL_H);
        return layout.firstVis;
      }
      if (!tableFilteredRows.length) return 0;
      const firstVis = Math.max(0, Math.min(tableFilteredRows.length - 1, Math.floor(tableWrap.scrollTop / TABLE_ROW_H)));
      return tableFilteredRows[firstVis]?.origIdx ?? 0;
    }

    function getCurrentTreeTopOrigIdx() {
      const fallback = vs ? Math.max(0, vs.state.startLine - 1) : 0;
      const childrenWrap = rootNode ? rootNode.querySelector(':scope > .json-children') : null;
      if (!childrenWrap) return fallback;
      const treeTop = treeBody.getBoundingClientRect().top + 2;
      const nodes = Array.from(childrenWrap.children).filter(el => el.classList.contains('json-node') && el.style.display !== 'none');
      if (!nodes.length) return fallback;
      let lo = 0;
      let hi = nodes.length - 1;
      let ans = 0;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (nodes[mid].getBoundingClientRect().bottom > treeTop) {
          ans = mid;
          hi = mid - 1;
        } else {
          lo = mid + 1;
        }
      }
      return nodes[ans]._origIdx != null ? nodes[ans]._origIdx : fallback;
    }

    function scrollTreeToOrigIdx(targetOrigIdx) {
      if (targetOrigIdx === null || targetOrigIdx < 0) return;
      const baseIdx = vs ? (vs.state.startLine - 1) : 0;
      const winLen = vs ? winData.length : (Array.isArray(data) ? data.length : 1);
      const localIdx = Math.max(0, Math.min(Math.max(0, winLen - 1), targetOrigIdx - baseIdx));
      if (rootNode && typeof rootNode._ensureCount === 'function') rootNode._ensureCount(localIdx + 1);
      requestAnimationFrame(() => {
        const childrenWrap = rootNode ? rootNode.querySelector(':scope > .json-children') : null;
        const targetNode = childrenWrap ? childrenWrap.children[localIdx] : null;
        if (targetNode && targetNode.classList.contains('json-node')) {
          treeBody.scrollTop = Math.max(0, treeBody.scrollTop + targetNode.getBoundingClientRect().top - treeBody.getBoundingClientRect().top - 8);
        }
      });
    }

    function applyJsonFilter(rawQuery, syncOrigIdx = null) {
      const q = (rawQuery || '').trim();
      filterClearBtn.style.display = q ? 'inline-flex' : 'none';
      if (viewMode === 'table') {
        if (!q && savedCollapseMap) applyTreeFilter('');
        renderJsonTableBody(syncOrigIdx);
      } else if (!vs) {
        applyTreeFilter(rawQuery);
      } else if (fullJsonSearch) {
        const limText = fullJsonSearch.truncated ? ' (上限5,000件)' : (fullJsonSearch.aborted ? ' (中断)' : '');
        filterCountEl.textContent = fullJsonSearch.items.length > 0
          ? `絞込結果: ${fullJsonSearch.items.length.toLocaleString()} 件${limText}`
          : '該当なし';
      } else {
        filterCountEl.textContent = '';
      }
    }

    function setJsonViewMode(nextMode) {
      if (!canTable || nextMode === viewMode) return;
      const prevMode = viewMode;
      const syncOrigIdx = container.isConnected
        ? (prevMode === 'table' ? getCurrentTableTopOrigIdx() : getCurrentTreeTopOrigIdx())
        : null;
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
        applyJsonFilter(filterInput.value, syncOrigIdx);
      } else {
        if (tableWrap) tableWrap.style.display = 'none';
        clearSortBtn.style.display = 'none';
        if (!options.isRightPane) state.csvPrintApi = null;
        if (vs) rebuildTreeFromWindow();
        applyJsonFilter(filterInput.value);
        if (!filterInput.value.trim() && syncOrigIdx !== null) scrollTreeToOrigIdx(syncOrigIdx);
      }
    }

    if (canTable) {
      treeViewBtn.onclick = () => setJsonViewMode('tree');
      tableViewBtn.onclick = () => setJsonViewMode('table');
    }

    const updateJsonFullSearchUi = () => {
      if (!vs) return;
      const isSearching = !!(fullJsonSearchSignal && !fullJsonSearchSignal.aborted);
      if (fullSearchRunBtn && !isSearching) fullSearchRunBtn.textContent = '🔍 絞込';
      if (fullSearchCancelBtn) {
        fullSearchCancelBtn.style.display = (fullJsonSearch || isSearching) ? '' : 'none';
        fullSearchCancelBtn.textContent = isSearching ? '✕ 中止' : '✕ 解除';
      }
    };

    const clearFullJsonlSearch = () => {
      if (!vs) return;
      if (fullJsonSearchSignal) { fullJsonSearchSignal.aborted = true; fullJsonSearchSignal = null; }
      fullJsonSearch = null;
      filterInput.value = '';
      filterClearBtn.style.display = 'none';
      updateJsonFullSearchUi();
      refreshVirtualWindow();
      if (viewMode === 'table') {
        renderJsonTableBody();
      } else {
        rebuildTreeFromWindow(true);
        filterCountEl.textContent = '';
      }
    };

    const runFullJsonlSearch = async (queryStr) => {
      if (!vs) return;
      if (fullJsonSearchSignal) fullJsonSearchSignal.aborted = true;
      const q = String(queryStr || '').trim();
      if (!q) { clearFullJsonlSearch(); return; }
      const needle = q.toLowerCase();
      const sig = { aborted: false };
      fullJsonSearchSignal = sig;
      if (fullSearchRunBtn) fullSearchRunBtn.textContent = '検索中… 0%';
      updateJsonFullSearchUi();
      try {
        const res = await vs.searchLines({
          query: q,
          rawPreFilter: false,
          maxResults: 5000,
          signal: sig,
          onProgress: (done, total, hitCount) => {
            if (sig.aborted) return;
            const pct = total > 0 ? Math.min(99, Math.round((done / total) * 100)) : 0;
            if (fullSearchRunBtn) fullSearchRunBtn.textContent = `検索中… ${pct}% (${hitCount.toLocaleString()})`;
          },
          lineMatcher: (lineText, physLineNo) => {
            const t = lineText.trim();
            if (!t) return null;
            if (!t.toLowerCase().includes(needle) && !String(physLineNo).includes(needle)) return null;
            let obj;
            try { obj = JSON.parse(t); } catch (e) { obj = { _parseError: e.message, _raw: t }; }
            return { item: obj, origIdx: physLineNo - 1 };
          }
        });
        if (fullJsonSearchSignal !== sig) return;
        fullJsonSearchSignal = null;
        fullJsonSearch = { query: q, items: res.matches, truncated: res.truncated, aborted: res.aborted };
        updateJsonFullSearchUi();
        syncVirtualBanner();
        if (viewMode === 'table') {
          renderJsonTableBody();
        } else {
          rebuildTreeFromWindow(true);
          applyJsonFilter(filterInput.value);
        }
      } catch (err) {
        if (fullJsonSearchSignal === sig) fullJsonSearchSignal = null;
        updateJsonFullSearchUi();
      }
    };

    let filterComposing = false;
    filterInput.addEventListener('compositionstart', () => { filterComposing = true; });
    filterInput.addEventListener('compositionend', (e) => {
      filterComposing = false;
      if (vs) filterClearBtn.style.display = e.target.value.trim() ? 'inline-flex' : 'none';
      else applyJsonFilter(e.target.value);
    });
    filterInput.addEventListener('input', (e) => {
      if (filterComposing || e.isComposing) return;
      if (vs) filterClearBtn.style.display = e.target.value.trim() ? 'inline-flex' : 'none';
      else applyJsonFilter(e.target.value);
    });
    filterInput.addEventListener('keydown', (e) => {
      if (vs && e.key === 'Enter' && !filterComposing && !e.isComposing) {
        e.preventDefault();
        runFullJsonlSearch(filterInput.value);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        if (filterInput.value || fullJsonSearch) {
          if (vs) clearFullJsonlSearch();
          else { filterInput.value = ''; applyJsonFilter(''); }
        } else {
          filterInput.blur();
        }
      }
    });
    filterClearBtn.onclick = () => {
      if (vs) clearFullJsonlSearch();
      else { filterInput.value = ''; applyJsonFilter(''); }
      filterInput.focus();
    };
    if (fullSearchRunBtn) fullSearchRunBtn.onclick = () => runFullJsonlSearch(filterInput.value);
    if (fullSearchCancelBtn) fullSearchCancelBtn.onclick = () => clearFullJsonlSearch();

    container.append(toolbar);
    if (options.partialBannerEl) {
      container.append(options.partialBannerEl);
    }
    container.append(pathBar, treeBody);
    if (vs) {
      container._virtualNav = {
        async jumpHead() {
          if (vsSeekTimer) { clearTimeout(vsSeekTimer); vsSeekTimer = null; }
          if (fullJsonSearchSignal) { fullJsonSearchSignal.aborted = true; fullJsonSearchSignal = null; }
          fullJsonSearch = null;
          filterInput.value = '';
          filterClearBtn.style.display = 'none';
          updateJsonFullSearchUi();
          vsFetchSeq++;
          await vs.init();
          if (viewMode === 'table') {
            refreshVirtualWindow();
            tableWrap.scrollTop = 0;
            renderVisibleTableRows();
          } else {
            refreshVirtualWindow();
            rebuildTreeFromWindow(true);
            if (filterInput.value) applyTreeFilter(filterInput.value);
            treeBody.scrollTop = 0;
          }
        },
        async jumpLine(lineNum, onProgress) {
          if (vsSeekTimer) { clearTimeout(vsSeekTimer); vsSeekTimer = null; }
          if (fullJsonSearchSignal) { fullJsonSearchSignal.aborted = true; fullJsonSearchSignal = null; }
          fullJsonSearch = null;
          filterInput.value = '';
          filterClearBtn.style.display = 'none';
          updateJsonFullSearchUi();
          const mySeq = ++vsFetchSeq;
          const res = await vs.jumpToLine(lineNum, onProgress);
          if (mySeq !== vsFetchSeq) return;
          if (viewMode === 'table') {
            tableSortCol = null;
            refreshVirtualWindow();
            const curInfo = vs.getLineCountInfo();
            const total = Math.max(1, curInfo.count);
            const vh = tableWrap.clientHeight > 80 ? tableWrap.clientHeight : Math.max(500, window.innerHeight - 230);
            tableWrap.scrollTop = calcVirtualJumpScrollTop(res.actualLine - 1, vh, total, TABLE_ROW_H, MAX_VIRTUAL_H);
            renderVisibleTableRows();
          } else {
            refreshVirtualWindow();
            rebuildTreeFromWindow(true);
            const localIdx = Math.max(0, res.actualLine - vs.state.startLine);
            if (rootNode && typeof rootNode._ensureCount === 'function') rootNode._ensureCount(localIdx + 1);
            const childrenWrap = rootNode ? rootNode.querySelector(':scope > .json-children') : null;
            const targetNode = childrenWrap ? childrenWrap.children[localIdx] : null;
            if (targetNode && targetNode.classList.contains('json-node')) {
              treeBody.scrollTop = Math.max(0, treeBody.scrollTop + targetNode.getBoundingClientRect().top - treeBody.getBoundingClientRect().top - Math.max(24, treeBody.clientHeight / 3));
            } else {
              treeBody.scrollTop = 0;
            }
          }
        },
        async jumpTail(onProgress) {
          if (vsSeekTimer) { clearTimeout(vsSeekTimer); vsSeekTimer = null; }
          if (fullJsonSearchSignal) { fullJsonSearchSignal.aborted = true; fullJsonSearchSignal = null; }
          fullJsonSearch = null;
          filterInput.value = '';
          filterClearBtn.style.display = 'none';
          updateJsonFullSearchUi();
          vsFetchSeq++;
          await vs.jumpToTail(onProgress);
          if (viewMode === 'table') {
            refreshVirtualWindow();
            const curInfo = vs.getLineCountInfo();
            const total = Math.max(1, curInfo.count);
            const vh = tableWrap.clientHeight > 80 ? tableWrap.clientHeight : Math.max(500, window.innerHeight - 230);
            tableWrap.scrollTop = calcVirtualJumpScrollTop(total, vh, total, TABLE_ROW_H, MAX_VIRTUAL_H);
            renderVisibleTableRows();
            tableWrap.scrollTop = Math.max(0, tableWrap.scrollHeight - tableWrap.clientHeight);
          } else {
            refreshVirtualWindow();
            rebuildTreeFromWindow(true);
            if (filterInput.value) applyTreeFilter(filterInput.value);
            if (rootNode && typeof rootNode._ensureChildren === 'function') rootNode._ensureChildren(true);
            treeBody.scrollTop = treeBody.scrollHeight;
          }
        }
      };
      if (!options.isRightPane) {
        const clearTreeDocFindMarks = () => {
          treeBody.querySelectorAll('mark.find-hl').forEach(m => {
            const p = m.parentNode;
            if (p) {
              m.replaceWith(document.createTextNode(m.textContent));
              try { p.normalize(); } catch (_) {}
            }
          });
        };
        const applyTreeDocFindMarks = (focusOrigIdx = null) => {
          clearTreeDocFindMarks();
          if (!state.findEnabled || !state.findQuery) return;
          const flags = state.findCase ? 'g' : 'gi';
          const re = new RegExp(state.findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags);
          const childrenWrap = rootNode ? rootNode.querySelector(':scope > .json-children') : null;
          const walker = document.createTreeWalker(treeBody, NodeFilter.SHOW_TEXT, {
            acceptNode(node) {
              if (!node.nodeValue) return NodeFilter.FILTER_REJECT;
              const p = node.parentElement;
              if (!p || p.closest('button, input, textarea')) return NodeFilter.FILTER_REJECT;
              return NodeFilter.FILTER_ACCEPT;
            }
          });
          const textNodes = [];
          let n;
          while ((n = walker.nextNode()) !== null) textNodes.push(n);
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
              mk.className = 'find-hl';
              mk.textContent = m[0];
              frag.appendChild(mk);
              last = m.index + m[0].length;
              if (!m[0].length) break;
            }
            if (last < str.length) frag.appendChild(document.createTextNode(str.slice(last)));
            tNode.parentNode.replaceChild(frag, tNode);
          }
          if (focusOrigIdx !== null && childrenWrap) {
            const localIdx = fullJsonSearch
              ? fullJsonSearch.items.findIndex(x => x.origIdx === focusOrigIdx)
              : Math.max(0, focusOrigIdx - (vs.state.startLine - 1));
            const targetNode = childrenWrap.children[localIdx];
            if (targetNode) {
              const firstMark = targetNode.querySelector('mark.find-hl');
              if (firstMark) {
                firstMark.classList.add('current');
                firstMark.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
              } else {
                targetNode.scrollIntoView({ block: 'center', inline: 'nearest' });
              }
            }
          }
        };
        state.virtualFindApi = {
          async findMatches(q, caseSensitive, opts = {}) {
            const needle = caseSensitive ? q : q.toLowerCase();
            if (fullJsonSearch && fullJsonSearch.items) {
              const matches = [];
              let truncated = false;
              for (let pos = 0; pos < fullJsonSearch.items.length; pos++) {
                const { item, origIdx } = fullJsonSearch.items[pos];
                const dispStr = String(isJsonl ? (origIdx + 1) : origIdx);
                let rowHit = false;
                if ((caseSensitive ? dispStr : dispStr.toLowerCase()).includes(needle)) {
                  matches.push({ origIdx, colKey: '__rn__', localPos: pos });
                  rowHit = true;
                  if (matches.length >= 5000) { truncated = true; break; }
                }
                for (const col of tableColumns) {
                  const val = getRowCellValue(item, col);
                  if (val === undefined) continue;
                  const txt = formatTableCellSearchText(val);
                  if ((caseSensitive ? txt : txt.toLowerCase()).includes(needle)) {
                    matches.push({ origIdx, colKey: col.key, localPos: pos });
                    rowHit = true;
                    if (matches.length >= 5000) { truncated = true; break; }
                  }
                }
                if (truncated) break;
                if (!rowHit) {
                  const raw = JSON.stringify(item);
                  if ((caseSensitive ? raw : raw.toLowerCase()).includes(needle)) {
                    matches.push({ origIdx, colKey: null, localPos: pos });
                    if (matches.length >= 5000) { truncated = true; break; }
                  }
                }
              }
              return { matches, truncated };
            }
            return await vs.searchLines({
              query: q,
              rawPreFilter: true,
              expandArrays: true,
              maxResults: 5000,
              signal: opts.signal,
              onProgress: opts.onProgress,
              lineMatcher: (lineText, physLineNo) => {
                const t = lineText.trim();
                if (!t) return null;
                const origIdx = physLineNo - 1;
                const hits = [];
                if (String(physLineNo).includes(needle)) {
                  hits.push({ origIdx, colKey: '__rn__' });
                }
                let obj;
                try { obj = JSON.parse(t); } catch (e) { obj = { _parseError: e.message, _raw: t }; }
                for (const col of tableColumns) {
                  const val = getRowCellValue(obj, col);
                  if (val === undefined) continue;
                  const txt = formatTableCellSearchText(val);
                  if ((caseSensitive ? txt : txt.toLowerCase()).includes(needle)) {
                    hits.push({ origIdx, colKey: col.key });
                  }
                }
                if (!hits.length) {
                  const lineHay = caseSensitive ? t : t.toLowerCase();
                  if (lineHay.includes(needle)) hits.push({ origIdx, colKey: null });
                }
                return hits.length ? hits : null;
              }
            });
          },
          async jumpToMatch(match) {
            if (!match) return;
            if (viewMode === 'table') {
              const viewH = tableWrap.clientHeight > 80 ? tableWrap.clientHeight : Math.max(500, window.innerHeight - 230);
              if (fullJsonSearch) {
                let pos = (match.localPos !== undefined && tableFilteredRows[match.localPos]?.origIdx === match.origIdx)
                  ? match.localPos
                  : tableFilteredRows.findIndex(r => r.origIdx === match.origIdx);
                if (pos < 0) pos = 0;
                tableWrap.scrollTop = Math.max(0, pos * TABLE_ROW_H - viewH / 2 + TABLE_ROW_H / 2);
              } else {
                const winStart = vs.state.startLine - 1;
                const winEnd = winStart + winData.length - 1;
                if (match.origIdx < winStart || match.origIdx > winEnd) {
                  await vs.jumpToLine(match.origIdx + 1);
                  tableSortCol = null;
                  refreshVirtualWindow();
                }
                const curInfo = vs.getLineCountInfo();
                const total = Math.max(1, curInfo.count);
                tableWrap.scrollTop = calcVirtualJumpScrollTop(match.origIdx, viewH, total, TABLE_ROW_H, MAX_VIRTUAL_H);
              }
              lastTableStart = -1;
              lastTableEnd = -1;
              renderVisibleTableRows();
              requestAnimationFrame(() => {
                const curTd = tableTbody.querySelector('td.csv-find-current');
                if (curTd) curTd.scrollIntoView({ block: 'nearest', inline: 'center' });
              });
            } else {
              if (!fullJsonSearch) {
                const winStart = vs.state.startLine - 1;
                const winEnd = winStart + winData.length - 1;
                if (match.origIdx < winStart || match.origIdx > winEnd) {
                  await vs.jumpToLine(match.origIdx + 1);
                  refreshVirtualWindow();
                  rebuildTreeFromWindow(true);
                }
              }
              const localIdx = fullJsonSearch
                ? fullJsonSearch.items.findIndex(x => x.origIdx === match.origIdx)
                : Math.max(0, match.origIdx - (vs.state.startLine - 1));
              if (localIdx >= 0 && rootNode && typeof rootNode._ensureCount === 'function') {
                rootNode._ensureCount(localIdx + 1);
                const childrenWrap = rootNode.querySelector(':scope > .json-children');
                const targetNode = childrenWrap ? childrenWrap.children[localIdx] : null;
                if (targetNode) {
                  if (typeof targetNode._ensureChildren === 'function') targetNode._ensureChildren(true);
                  if (typeof targetNode._setCollapsed === 'function') targetNode._setCollapsed(false);
                }
              }
              applyTreeDocFindMarks(match.origIdx);
            }
          },
          redraw() {
            if (viewMode === 'table') {
              lastTableStart = -1;
              lastTableEnd = -1;
              renderVisibleTableRows();
            } else {
              applyTreeDocFindMarks(null);
            }
          }
        };
      }
    }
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
          el.currentTypeBadge.textContent = isJsonl ? 'JSONL' : 'JSON';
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
        if (options.partialBannerEl && el.contentArea.firstElementChild) {
          el.contentArea.firstElementChild.prepend(options.partialBannerEl);
        }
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
        const data = options.parsedData || (isJsonl
          ? text.split(/\r?\n/).filter(l => l.trim()).map(l => JSON.parse(l))
          : JSON.parse(text));
        const wrap = buildJsonContainer(data, { isJsonl, partialBannerEl: options.partialBannerEl, virtualSession: options.virtualSession, onRedraw: options.onRedraw });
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
    const dispArrayKey = (ctx.isArrayItem && ctx.jsonlLineNum != null) ? ctx.jsonlLineNum : key;
    node.className = 'json-node';
    node._depth = depth;
    node._origIdx = ctx.isArrayItem ? (ctx.jsonlLineNum != null ? (ctx.jsonlLineNum - 1) : (typeof key === 'number' ? key : null)) : null;
    node._searchKey = key !== null ? (ctx.isArrayItem ? `[${dispArrayKey}]` : String(key)) : '';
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
      ? `<span class="json-index">[${escapeHtml(String(dispArrayKey))}]</span>: `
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
          jsonlLineNum: (depth === 0 && isArrItem) ? (ctx.jsonlLineNums ? ctx.jsonlLineNums[k] : (ctx.jsonlLineBase != null ? (ctx.jsonlLineBase + k) : null)) : null,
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
    node._ensureCount = (targetCount) => {
      if (!childrenBuilt) {
        childrenBuilt = true;
        appendChunk(Math.max(CHUNK_SIZE, targetCount));
      } else if (renderedCount < targetCount) {
        appendChunk(targetCount - renderedCount);
      }
    };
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

  // --- Config File Viewer (INI / TOML) ---
  function parseIniWithComments(text) {
    const lines = text.split(/\r?\n/);
    const sections = [];
    const data = {};
    const errors = [];
    let currentSection = null;
    let pendingComments = [];

    function ensureSection(name, comment, lineNum) {
      const sec = {
        name,
        displayName: name ? `[${name}]` : '(Global)',
        isArrayTable: false,
        arrayPath: '',
        arrayIndex: 0,
        comment: comment || '',
        line: lineNum,
        entries: []
      };
      sections.push(sec);
      if (name) {
        if (!data[name] || typeof data[name] !== 'object' || Array.isArray(data[name])) {
          data[name] = {};
        }
      }
      return sec;
    }

    function splitIniValueAndComment(raw) {
      let quote = '';
      let escaped = false;
      for (let i = 0; i < raw.length; i++) {
        const ch = raw[i];
        if (escaped) {
          escaped = false;
          continue;
        }
        if (quote) {
          if (ch === '\\' && quote === '"') {
            escaped = true;
          } else if (ch === quote) {
            quote = '';
          }
          continue;
        }
        if (ch === '"' || ch === "'") {
          quote = ch;
        } else if (ch === ';' || ch === '#') {
          return {
            valPart: raw.slice(0, i).trim(),
            inlineComment: raw.slice(i + 1).trim()
          };
        }
      }
      return { valPart: raw.trim(), inlineComment: '' };
    }

    function parseIniTypedValue(valPart) {
      if (valPart === '') return { value: '', type: 'str' };
      if ((valPart.startsWith('"') && valPart.endsWith('"') && valPart.length >= 2) ||
          (valPart.startsWith("'") && valPart.endsWith("'") && valPart.length >= 2)) {
        const q = valPart[0];
        let inner = valPart.slice(1, -1);
        if (q === '"') {
          inner = inner.replace(/\\(["\\ntr])/g, (_, c) => ({ '"': '"', '\\': '\\', n: '\n', t: '\t', r: '\r' }[c] || c));
        }
        return { value: inner, type: 'str' };
      }
      const lower = valPart.toLowerCase();
      if (lower === 'true') return { value: true, type: 'bool' };
      if (lower === 'false') return { value: false, type: 'bool' };
      if (/^-?(?:0|[1-9]\d*)$/.test(valPart)) {
        const num = Number(valPart);
        if (Number.isSafeInteger(num)) return { value: num, type: 'int' };
      }
      if (/^-?(?:0|[1-9]\d*)\.\d+$/.test(valPart)) {
        const num = Number(valPart);
        if (Number.isFinite(num)) return { value: num, type: 'float' };
      }
      return { value: valPart, type: 'str' };
    }

    function findIniSeparator(line) {
      let quote = '';
      let escaped = false;
      let colonIdx = -1;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (escaped) { escaped = false; continue; }
        if (quote) {
          if (ch === '\\' && quote === '"') escaped = true;
          else if (ch === quote) quote = '';
          continue;
        }
        if (ch === '"' || ch === "'") quote = ch;
        else if (ch === '=') return i;
        else if (ch === ':' && colonIdx === -1) colonIdx = i;
      }
      return colonIdx;
    }

    for (let i = 0; i < lines.length; i++) {
      const lineNum = i + 1;
      const rawLine = lines[i];
      const trimmed = rawLine.trim();
      if (!trimmed) {
        pendingComments = [];
        continue;
      }
      if (trimmed[0] === ';' || trimmed[0] === '#') {
        pendingComments.push(trimmed.slice(1).trim());
        continue;
      }
      const secMatch = trimmed.match(/^\[([^\]]+)\]\s*(?:[;#](.*))?$/);
      if (secMatch) {
        const secName = secMatch[1].trim();
        const inlineComment = secMatch[2] ? secMatch[2].trim() : '';
        const commentParts = [...pendingComments];
        if (inlineComment) commentParts.push(inlineComment);
        pendingComments = [];
        currentSection = ensureSection(secName, commentParts.join('\n'), lineNum);
        continue;
      }
      const sepIdx = findIniSeparator(rawLine);
      if (sepIdx === -1) {
        errors.push({ line: lineNum, message: `キーと値の区切り (= または :) が見つかりません: ${trimmed.slice(0, 60)}` });
        pendingComments = [];
        continue;
      }
      const key = rawLine.slice(0, sepIdx).trim();
      if (!key) {
        errors.push({ line: lineNum, message: 'キー名が空です' });
        pendingComments = [];
        continue;
      }
      if (!currentSection) {
        currentSection = ensureSection('', '', lineNum);
      }
      const afterSep = rawLine.slice(sepIdx + 1);
      const { valPart, inlineComment } = splitIniValueAndComment(afterSep);
      const { value, type } = parseIniTypedValue(valPart);
      const commentParts = [...pendingComments];
      if (inlineComment) commentParts.push(inlineComment);
      pendingComments = [];

      const fullKey = currentSection.name ? `${currentSection.name}.${key}` : key;
      currentSection.entries.push({
        key,
        fullKey,
        rawValue: valPart,
        value,
        type,
        comment: commentParts.join('\n'),
        line: lineNum
      });
      if (currentSection.name) {
        data[currentSection.name][key] = value;
      } else {
        data[key] = value;
      }
    }

    return { format: 'ini', sections, data, errors };
  }

  function parseTomlWithComments(text) {
    const src = text.replace(/^\uFEFF/, '');
    const len = src.length;
    let pos = 0;
    let line = 1;
    const sections = [];
    const data = {};
    const errors = [];
    let currentSection = null;
    let currentTargetObj = data;
    let pendingComments = [];
    const arrayTableCounts = new Map();

    function next() {
      const ch = src[pos++] || '';
      if (ch === '\n') line++;
      return ch;
    }
    function skipWs() {
      while (pos < len && (src[pos] === ' ' || src[pos] === '\t')) pos++;
    }
    function skipToLineEnd() {
      while (pos < len && src[pos] !== '\n' && src[pos] !== '\r') pos++;
      if (src[pos] === '\r') pos++;
      if (src[pos] === '\n') { pos++; line++; }
    }
    function readInlineComment() {
      skipWs();
      if (src[pos] === '#') {
        pos++;
        const start = pos;
        while (pos < len && src[pos] !== '\n' && src[pos] !== '\r') pos++;
        return src.slice(start, pos).trim();
      }
      return '';
    }
    function consumeNewline() {
      if (src[pos] === '\r') pos++;
      if (src[pos] === '\n') { pos++; line++; return true; }
      return false;
    }
    function unescapeBasicChar(ch) {
      switch (ch) {
        case 'b': return '\b';
        case 't': return '\t';
        case 'n': return '\n';
        case 'f': return '\f';
        case 'r': return '\r';
        case '"': return '"';
        case '\\': return '\\';
        default: return ch;
      }
    }
    function readBasicString(multiline) {
      if (multiline) {
        pos += 3;
        if (src[pos] === '\r') pos++;
        if (src[pos] === '\n') { pos++; line++; }
        let out = '';
        while (pos < len) {
          if (src.startsWith('"""', pos)) {
            let quotes = 0;
            while (src[pos] === '"' && quotes < 5) { pos++; quotes++; }
            if (quotes > 3) out += '"'.repeat(quotes - 3);
            return out;
          }
          const ch = next();
          if (ch === '\\') {
            if (src[pos] === ' ' || src[pos] === '\t' || src[pos] === '\r' || src[pos] === '\n') {
              let hasNl = false;
              while (pos < len && (src[pos] === ' ' || src[pos] === '\t' || src[pos] === '\r' || src[pos] === '\n')) {
                if (src[pos] === '\n') hasNl = true;
                next();
              }
              if (!hasNl) out += '\\';
              continue;
            }
            const esc = next();
            if (esc === 'u' || esc === 'U') {
              const hexLen = esc === 'u' ? 4 : 8;
              const hex = src.slice(pos, pos + hexLen);
              if (/^[0-9a-fA-F]+$/.test(hex) && hex.length === hexLen) {
                pos += hexLen;
                out += String.fromCodePoint(parseInt(hex, 16));
              } else {
                out += '\\' + esc;
              }
            } else {
              out += unescapeBasicChar(esc);
            }
          } else {
            out += ch;
          }
        }
        throw new Error('複数行基本文字列 """ が閉じられていません');
      } else {
        pos++;
        let out = '';
        while (pos < len) {
          const ch = src[pos];
          if (ch === '\n' || ch === '\r') throw new Error('文字列が改行前に閉じられていません');
          pos++;
          if (ch === '"') return out;
          if (ch === '\\') {
            const esc = next();
            if (esc === 'u' || esc === 'U') {
              const hexLen = esc === 'u' ? 4 : 8;
              const hex = src.slice(pos, pos + hexLen);
              if (/^[0-9a-fA-F]+$/.test(hex) && hex.length === hexLen) {
                pos += hexLen;
                out += String.fromCodePoint(parseInt(hex, 16));
              } else {
                out += '\\' + esc;
              }
            } else {
              out += unescapeBasicChar(esc);
            }
          } else {
            out += ch;
          }
        }
        throw new Error('基本文字列 " が閉じられていません');
      }
    }
    function readLiteralString(multiline) {
      if (multiline) {
        pos += 3;
        if (src[pos] === '\r') pos++;
        if (src[pos] === '\n') { pos++; line++; }
        let out = '';
        while (pos < len) {
          if (src.startsWith("'''", pos)) {
            let quotes = 0;
            while (src[pos] === "'" && quotes < 5) { pos++; quotes++; }
            if (quotes > 3) out += "'".repeat(quotes - 3);
            return out;
          }
          out += next();
        }
        throw new Error("複数行リテラル文字列 ''' が閉じられていません");
      } else {
        pos++;
        let out = '';
        while (pos < len) {
          const ch = src[pos];
          if (ch === '\n' || ch === '\r') throw new Error('リテラル文字列が改行前に閉じられていません');
          pos++;
          if (ch === "'") return out;
          out += ch;
        }
        throw new Error("リテラル文字列 ' が閉じられていません");
      }
    }
    function readKeySegment() {
      skipWs();
      if (src[pos] === '"') return readBasicString(false);
      if (src[pos] === "'") return readLiteralString(false);
      const start = pos;
      while (pos < len && /[A-Za-z0-9_-]/.test(src[pos])) pos++;
      if (pos === start) throw new Error(`無効なキー名です (${src[pos] || 'EOF'})`);
      return src.slice(start, pos);
    }
    function readKeyPath() {
      const parts = [readKeySegment()];
      while (true) {
        skipWs();
        if (src[pos] === '.') {
          pos++;
          parts.push(readKeySegment());
        } else {
          break;
        }
      }
      return parts;
    }
    function formatKeySegment(k) {
      return /^[A-Za-z0-9_-]+$/.test(k) ? k : `"${k.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
    }
    function skipArrayWsAndComments() {
      while (pos < len) {
        const ch = src[pos];
        if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
          next();
        } else if (ch === '#') {
          while (pos < len && src[pos] !== '\n' && src[pos] !== '\r') pos++;
        } else {
          break;
        }
      }
    }
    function readArray() {
      pos++;
      const arr = [];
      while (pos < len) {
        skipArrayWsAndComments();
        if (src[pos] === ']') {
          pos++;
          return { value: arr, type: 'array' };
        }
        const item = readValue();
        arr.push(item.value);
        const beforeWsPos = pos;
        const beforeWsLine = line;
        skipArrayWsAndComments();
        if (src[pos] === ',') {
          pos++;
          continue;
        }
        if (src[pos] === ']') {
          pos++;
          return { value: arr, type: 'array' };
        }
        pos = beforeWsPos;
        line = beforeWsLine;
        throw new Error('配列内の区切り文字 , または ] が必要です');
      }
      throw new Error('配列 [ が閉じられていません');
    }
    function readInlineTable() {
      pos++;
      const obj = {};
      skipWs();
      if (src[pos] === '}') {
        pos++;
        return { value: obj, type: 'table' };
      }
      while (pos < len) {
        skipWs();
        const keyParts = readKeyPath();
        skipWs();
        if (src[pos] !== '=') throw new Error('インラインテーブル内に = が必要です');
        pos++;
        skipWs();
        const valRes = readValue();
        setNestedValue(obj, keyParts, valRes.value);
        skipWs();
        if (src[pos] === ',') {
          pos++;
          skipWs();
          if (src[pos] === '}') { pos++; return { value: obj, type: 'table' }; }
          continue;
        }
        if (src[pos] === '}') {
          pos++;
          return { value: obj, type: 'table' };
        }
        throw new Error('インラインテーブル内の区切り文字 , または } が必要です');
      }
      throw new Error('インラインテーブル { が閉じられていません');
    }
    function classifyBareValue(tok) {
      if (tok === 'true') return { value: true, type: 'bool' };
      if (tok === 'false') return { value: false, type: 'bool' };
      if (/^[+-]?(?:inf|nan)$/.test(tok)) return { value: tok, type: 'float' };
      if (/^\d{4}-\d{2}-\d{2}(?:[Tt ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[Zz]|[+-]\d{2}:\d{2})?)?$/.test(tok) ||
          /^\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(tok)) {
        return { value: tok, type: 'date' };
      }
      const cleanNum = tok.replace(/_/g, '');
      if (/^0x[0-9a-fA-F]+$/.test(cleanNum)) return { value: parseInt(cleanNum.slice(2), 16), type: 'int' };
      if (/^0o[0-7]+$/.test(cleanNum)) return { value: parseInt(cleanNum.slice(2), 8), type: 'int' };
      if (/^0b[01]+$/.test(cleanNum)) return { value: parseInt(cleanNum.slice(2), 2), type: 'int' };
      if (/^[+-]?(?:0|[1-9]\d*)$/.test(cleanNum)) {
        const n = Number(cleanNum);
        return { value: Number.isSafeInteger(n) ? n : tok, type: 'int' };
      }
      if (/^[+-]?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(cleanNum)) {
        const n = Number(cleanNum);
        if (Number.isFinite(n)) return { value: n, type: 'float' };
      }
      throw new Error(`解釈できない値です: ${tok}`);
    }
    function readValue() {
      skipWs();
      if (pos >= len) throw new Error('値がありません');
      const ch = src[pos];
      if (src.startsWith('"""', pos)) return { value: readBasicString(true), type: 'str' };
      if (ch === '"') return { value: readBasicString(false), type: 'str' };
      if (src.startsWith("'''", pos)) return { value: readLiteralString(true), type: 'str' };
      if (ch === "'") return { value: readLiteralString(false), type: 'str' };
      if (ch === '[') return readArray();
      if (ch === '{') return readInlineTable();
      const start = pos;
      while (pos < len && !/[\s,\]\}#]/.test(src[pos])) pos++;
      const tok = src.slice(start, pos);
      if (!tok) throw new Error('値がありません');
      if (/^\d{4}-\d{2}-\d{2}$/.test(tok) && src[pos] === ' ' && /^\d{2}:\d{2}:\d{2}/.test(src.slice(pos + 1))) {
        pos++;
        while (pos < len && !/[\s,\]\}#]/.test(src[pos])) pos++;
        return classifyBareValue(src.slice(start, pos));
      }
      return classifyBareValue(tok);
    }
    function setNestedValue(rootObj, keyParts, val) {
      let cur = rootObj;
      for (let i = 0; i < keyParts.length - 1; i++) {
        const k = keyParts[i];
        if (!cur[k] || typeof cur[k] !== 'object' || Array.isArray(cur[k])) {
          cur[k] = {};
        }
        cur = cur[k];
      }
      cur[keyParts[keyParts.length - 1]] = val;
    }
    function resolveTableTarget(keyParts, isArrayTable) {
      let cur = data;
      for (let i = 0; i < keyParts.length - 1; i++) {
        const k = keyParts[i];
        if (Array.isArray(cur[k])) {
          if (!cur[k].length) cur[k].push({});
          cur = cur[k][cur[k].length - 1];
        } else {
          if (!cur[k] || typeof cur[k] !== 'object') cur[k] = {};
          cur = cur[k];
        }
      }
      const last = keyParts[keyParts.length - 1];
      if (isArrayTable) {
        if (!Array.isArray(cur[last])) cur[last] = [];
        const obj = {};
        cur[last].push(obj);
        return obj;
      }
      if (!cur[last] || typeof cur[last] !== 'object' || Array.isArray(cur[last])) {
        cur[last] = {};
      }
      return cur[last];
    }

    while (pos < len) {
      skipWs();
      if (pos >= len) break;
      const ch = src[pos];
      if (ch === '\r' || ch === '\n') {
        consumeNewline();
        pendingComments = [];
        continue;
      }
      if (ch === '#') {
        pos++;
        const cStart = pos;
        while (pos < len && src[pos] !== '\n' && src[pos] !== '\r') pos++;
        pendingComments.push(src.slice(cStart, pos).trim());
        consumeNewline();
        continue;
      }
      const stmtLine = line;
      try {
        if (ch === '[') {
          const isArrayTable = src[pos + 1] === '[';
          pos += isArrayTable ? 2 : 1;
          const keyParts = readKeyPath();
          skipWs();
          if (isArrayTable) {
            if (!src.startsWith(']]', pos)) throw new Error('[[...]] ヘッダが閉じられていません');
            pos += 2;
          } else {
            if (src[pos] !== ']') throw new Error('[...] ヘッダが閉じられていません');
            pos += 1;
          }
          const inlineComment = readInlineComment();
          skipWs();
          if (pos < len && src[pos] !== '\n' && src[pos] !== '\r') {
            throw new Error('ヘッダ行の末尾に不正な文字があります');
          }
          consumeNewline();

          const secPath = keyParts.map(formatKeySegment).join('.');
          const commentParts = [...pendingComments];
          if (inlineComment) commentParts.push(inlineComment);
          pendingComments = [];

          let arrIdx = 0;
          if (isArrayTable) {
            arrIdx = arrayTableCounts.get(secPath) || 0;
            arrayTableCounts.set(secPath, arrIdx + 1);
          }
          currentTargetObj = resolveTableTarget(keyParts, isArrayTable);
          currentSection = {
            name: secPath,
            displayName: isArrayTable ? `[[${secPath}]]` : `[${secPath}]`,
            isArrayTable,
            arrayPath: isArrayTable ? secPath : '',
            arrayIndex: arrIdx,
            comment: commentParts.join('\n'),
            line: stmtLine,
            entries: []
          };
          sections.push(currentSection);
          continue;
        }

        const keyParts = readKeyPath();
        skipWs();
        if (src[pos] !== '=') throw new Error('キーの後に = が必要です');
        pos++;
        const valStart = pos;
        const valRes = readValue();
        const rawVal = src.slice(valStart, pos).trim();
        const inlineComment = readInlineComment();
        skipWs();
        if (pos < len && src[pos] !== '\n' && src[pos] !== '\r') {
          throw new Error('値の後に不正な文字があります');
        }
        consumeNewline();

        if (!currentSection) {
          currentSection = {
            name: '',
            displayName: '(Global)',
            isArrayTable: false,
            arrayPath: '',
            arrayIndex: 0,
            comment: '',
            line: stmtLine,
            entries: []
          };
          sections.push(currentSection);
          currentTargetObj = data;
        }
        const keyStr = keyParts.map(formatKeySegment).join('.');
        const fullKey = currentSection.name ? `${currentSection.name}.${keyStr}` : keyStr;
        const commentParts = [...pendingComments];
        if (inlineComment) commentParts.push(inlineComment);
        pendingComments = [];

        setNestedValue(currentTargetObj, keyParts, valRes.value);
        currentSection.entries.push({
          key: keyStr,
          fullKey,
          rawValue: rawVal,
          value: valRes.value,
          type: valRes.type,
          comment: commentParts.join('\n'),
          line: stmtLine
        });
      } catch (err) {
        errors.push({ line: stmtLine, message: err.message });
        pendingComments = [];
        skipToLineEnd();
      }
    }

    return { format: 'toml', sections, data, errors };
  }

  function parseYamlWithComments(text) {
    const rawLines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
    const totalLines = rawLines.length;
    const errors = [];
    const anchors = new Map();

    function getIndent(lineStr) {
      let i = 0;
      while (i < lineStr.length && lineStr[i] === ' ') i++;
      return i;
    }

    function splitInlineCommentYaml(s) {
      let quote = '';
      let escaped = false;
      let flowDepth = 0;
      for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (escaped) { escaped = false; continue; }
        if (quote === '"') {
          if (ch === '\\') escaped = true;
          else if (ch === '"') quote = '';
          continue;
        }
        if (quote === "'") {
          if (ch === "'") {
            if (s[i + 1] === "'") { i++; continue; }
            quote = '';
          }
          continue;
        }
        if (ch === '"' || ch === "'") { quote = ch; continue; }
        if (ch === '[' || ch === '{') { flowDepth++; continue; }
        if (ch === ']' || ch === '}') { if (flowDepth > 0) flowDepth--; continue; }
        if (ch === '#' && flowDepth === 0 && (i === 0 || s[i - 1] === ' ' || s[i - 1] === '\t')) {
          return {
            valPart: s.slice(0, i).trimEnd(),
            inlineComment: s.slice(i + 1).trim()
          };
        }
      }
      return { valPart: s.trimEnd(), inlineComment: '' };
    }

    function findMappingColon(s) {
      let quote = '';
      let escaped = false;
      let flowDepth = 0;
      for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (escaped) { escaped = false; continue; }
        if (quote === '"') {
          if (ch === '\\') escaped = true;
          else if (ch === '"') quote = '';
          continue;
        }
        if (quote === "'") {
          if (ch === "'") {
            if (s[i + 1] === "'") { i++; continue; }
            quote = '';
          }
          continue;
        }
        if (ch === '"' || ch === "'") { quote = ch; continue; }
        if (ch === '[' || ch === '{') { flowDepth++; continue; }
        if (ch === ']' || ch === '}') { if (flowDepth > 0) flowDepth--; continue; }
        if (ch === ':' && flowDepth === 0) {
          const nxt = s[i + 1];
          if (nxt === undefined || nxt === ' ' || nxt === '\t') return i;
        }
      }
      return -1;
    }

    function foldDoubleQuotedInner(inner) {
      let out = '';
      let safeLen = 0;
      let i = 0;
      const n = inner.length;
      while (i < n) {
        const ch = inner[i];
        if (ch === '\\') {
          if (i + 1 >= n) { out += '\\'; break; }
          const esc = inner[i + 1];
          if (esc === '\r' || esc === '\n') {
            i += 2;
            if (esc === '\r' && inner[i] === '\n') i++;
            let emptyLines = 0;
            while (i < n) {
              let j = i;
              while (j < n && (inner[j] === ' ' || inner[j] === '\t')) j++;
              if (j < n && (inner[j] === '\r' || inner[j] === '\n')) {
                emptyLines++;
                i = j + 1;
                if (inner[j] === '\r' && inner[i] === '\n') i++;
              } else {
                i = j;
                break;
              }
            }
            if (emptyLines > 0) out += '\n'.repeat(emptyLines);
            safeLen = out.length;
            continue;
          }
          i += 2;
          switch (esc) {
            case '"': out += '"'; break;
            case '\\': out += '\\'; break;
            case '/': out += '/'; break;
            case 'b': out += '\b'; break;
            case 'f': out += '\f'; break;
            case 'n': out += '\n'; break;
            case 'r': out += '\r'; break;
            case 't': out += '\t'; break;
            case '0': out += '\0'; break;
            case ' ': out += ' '; break;
            case 'x': {
              const hex = inner.slice(i, i + 2);
              if (/^[0-9a-fA-F]{2}$/.test(hex)) { out += String.fromCodePoint(parseInt(hex, 16)); i += 2; }
              else out += '\\x';
              break;
            }
            case 'u': {
              const hex = inner.slice(i, i + 4);
              if (/^[0-9a-fA-F]{4}$/.test(hex)) { out += String.fromCodePoint(parseInt(hex, 16)); i += 4; }
              else out += '\\u';
              break;
            }
            case 'U': {
              const hex = inner.slice(i, i + 8);
              if (/^[0-9a-fA-F]{8}$/.test(hex)) { out += String.fromCodePoint(parseInt(hex, 16)); i += 8; }
              else out += '\\U';
              break;
            }
            default: out += esc;
          }
          safeLen = out.length;
          continue;
        }
        if (ch === '\r' || ch === '\n') {
          let trimEnd = out.length;
          while (trimEnd > safeLen && (out[trimEnd - 1] === ' ' || out[trimEnd - 1] === '\t')) trimEnd--;
          if (trimEnd < out.length) out = out.slice(0, trimEnd);
          i++;
          if (ch === '\r' && inner[i] === '\n') i++;
          let emptyLines = 0;
          while (i < n) {
            let j = i;
            while (j < n && (inner[j] === ' ' || inner[j] === '\t')) j++;
            if (j < n && (inner[j] === '\r' || inner[j] === '\n')) {
              emptyLines++;
              i = j + 1;
              if (inner[j] === '\r' && inner[i] === '\n') i++;
            } else {
              i = j;
              break;
            }
          }
          out += emptyLines > 0 ? '\n'.repeat(emptyLines) : ' ';
          safeLen = out.length;
          continue;
        }
        out += ch;
        i++;
      }
      return out;
    }

    function foldSingleQuotedInner(inner) {
      if (!inner.includes('\n') && !inner.includes('\r')) {
        return inner.replace(/''/g, "'");
      }
      let out = '';
      let i = 0;
      const n = inner.length;
      while (i < n) {
        const ch = inner[i];
        if (ch === "'" && inner[i + 1] === "'") {
          out += "'";
          i += 2;
          continue;
        }
        if (ch === '\r' || ch === '\n') {
          out = out.replace(/[ \t]+$/, '');
          i++;
          if (ch === '\r' && inner[i] === '\n') i++;
          let emptyLines = 0;
          while (i < n) {
            let j = i;
            while (j < n && (inner[j] === ' ' || inner[j] === '\t')) j++;
            if (j < n && (inner[j] === '\r' || inner[j] === '\n')) {
              emptyLines++;
              i = j + 1;
              if (inner[j] === '\r' && inner[i] === '\n') i++;
            } else {
              i = j;
              break;
            }
          }
          out += emptyLines > 0 ? '\n'.repeat(emptyLines) : ' ';
          continue;
        }
        out += ch;
        i++;
      }
      return out;
    }

    function unquoteYamlString(s) {
      const t = s.trim();
      if (t.length >= 2 && t[0] === '"' && t[t.length - 1] === '"') {
        return foldDoubleQuotedInner(t.slice(1, -1));
      }
      if (t.length >= 2 && t[0] === "'" && t[t.length - 1] === "'") {
        return foldSingleQuotedInner(t.slice(1, -1));
      }
      return t;
    }

    function normalizeYamlTag(tag) {
      if (!tag) return '';
      if (tag === '!' || tag === '!!str' || tag === '!<tag:yaml.org,2002:str>') return 'str';
      if (tag === '!!int' || tag === '!<tag:yaml.org,2002:int>') return 'int';
      if (tag === '!!float' || tag === '!<tag:yaml.org,2002:float>') return 'float';
      if (tag === '!!bool' || tag === '!<tag:yaml.org,2002:bool>') return 'bool';
      if (tag === '!!null' || tag === '!<tag:yaml.org,2002:null>') return 'null';
      if (tag === '!!map' || tag === '!<tag:yaml.org,2002:map>') return 'map';
      if (tag === '!!seq' || tag === '!<tag:yaml.org,2002:seq>') return 'seq';
      return 'custom';
    }

    function applyTagToNode(node, tag) {
      if (!node || !tag) return node;
      const norm = normalizeYamlTag(tag);
      if (norm === 'str' && node.kind === 'scalar' && node.type !== 'str') {
        node.value = node.value === null ? '' : String(node.value);
        node.type = 'str';
      } else if (norm === 'null' && node.kind === 'scalar') {
        node.value = null;
        node.type = 'null';
      }
      node.tag = tag;
      return node;
    }

    function parseScalarValue(rawVal, tag = '') {
      const t = rawVal.trim();
      const normTag = normalizeYamlTag(tag);
      const isQuoted = (t.startsWith('"') && t.endsWith('"') && t.length >= 2) ||
          (t.startsWith("'") && t.endsWith("'") && t.length >= 2);
      const tagProps = tag ? { tag } : {};

      if (normTag === 'str') {
        return { kind: 'scalar', value: isQuoted ? unquoteYamlString(t) : t, type: 'str', ...tagProps };
      }
      if (normTag === 'null') {
        return { kind: 'scalar', value: null, type: 'null', ...tagProps };
      }
      if (normTag === 'bool') {
        const bStr = (isQuoted ? unquoteYamlString(t) : t).toLowerCase();
        if (bStr === 'true') return { kind: 'scalar', value: true, type: 'bool', ...tagProps };
        if (bStr === 'false') return { kind: 'scalar', value: false, type: 'bool', ...tagProps };
      }
      if (normTag === 'int') {
        const iStr = isQuoted ? unquoteYamlString(t) : t;
        if (/^0x[0-9a-fA-F]+$/.test(iStr)) return { kind: 'scalar', value: parseInt(iStr.slice(2), 16), type: 'int', ...tagProps };
        if (/^0o[0-7]+$/.test(iStr)) return { kind: 'scalar', value: parseInt(iStr.slice(2), 8), type: 'int', ...tagProps };
        if (/^[+-]?[0-9]+$/.test(iStr)) {
          const n = Number(iStr);
          if (Number.isSafeInteger(n)) return { kind: 'scalar', value: n, type: 'int', ...tagProps };
        }
      }
      if (normTag === 'float') {
        const fStr = isQuoted ? unquoteYamlString(t) : t;
        if (/^[+-]?(?:\.inf|\.Inf|\.INF|\.nan|\.NaN|\.NAN)$/.test(fStr)) return { kind: 'scalar', value: fStr, type: 'float', ...tagProps };
        if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(fStr)) {
          const n = Number(fStr);
          if (Number.isFinite(n)) return { kind: 'scalar', value: n, type: 'float', ...tagProps };
        }
      }

      if (t === '' || t === 'null' || t === 'Null' || t === 'NULL' || t === '~') {
        return { kind: 'scalar', value: null, type: 'null', ...tagProps };
      }
      if (isQuoted) {
        return { kind: 'scalar', value: unquoteYamlString(t), type: 'str', ...tagProps };
      }
      if (t === 'true' || t === 'True' || t === 'TRUE') return { kind: 'scalar', value: true, type: 'bool', ...tagProps };
      if (t === 'false' || t === 'False' || t === 'FALSE') return { kind: 'scalar', value: false, type: 'bool', ...tagProps };
      if (/^[+-]?(?:\.inf|\.Inf|\.INF|\.nan|\.NaN|\.NAN)$/.test(t)) return { kind: 'scalar', value: t, type: 'float', ...tagProps };
      if (/^\d{4}-\d{2}-\d{2}(?:[Tt ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[Zz]|[+-]\d{2}:\d{2})?)?$/.test(t)) {
        return { kind: 'scalar', value: t, type: 'date', ...tagProps };
      }
      if (/^0x[0-9a-fA-F]+$/.test(t)) return { kind: 'scalar', value: parseInt(t.slice(2), 16), type: 'int', ...tagProps };
      if (/^0o[0-7]+$/.test(t)) return { kind: 'scalar', value: parseInt(t.slice(2), 8), type: 'int', ...tagProps };
      if (/^[+-]?(?:0|[1-9]\d*)$/.test(t)) {
        const n = Number(t);
        if (Number.isSafeInteger(n)) return { kind: 'scalar', value: n, type: 'int', ...tagProps };
      }
      if (/^[+-]?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(t) && (t.includes('.') || /[eE]/.test(t))) {
        const n = Number(t);
        if (Number.isFinite(n)) return { kind: 'scalar', value: n, type: 'float', ...tagProps };
      }
      return { kind: 'scalar', value: t, type: 'str', ...tagProps };
    }

    function parseFlowCollection(str, lineNum) {
      let p = 0;
      const n = str.length;
      function skipFlowWs() {
        while (p < n && (str[p] === ' ' || str[p] === '\t' || str[p] === '\r' || str[p] === '\n')) p++;
      }
      function readFlowString(q) {
        const start = p;
        p++;
        while (p < n) {
          if (q === '"' && str[p] === '\\') { p += 2; continue; }
          if (q === "'" && str[p] === "'" && str[p + 1] === "'") { p += 2; continue; }
          if (str[p] === q) { p++; break; }
          p++;
        }
        return unquoteYamlString(str.slice(start, p));
      }
      function readFlowProps() {
        let anchorName = '';
        let tag = '';
        while (p < n) {
          skipFlowWs();
          if (str[p] === '&') {
            p++;
            const s = p;
            while (p < n && !/[\s,\]\}\[\{]/.test(str[p])) p++;
            anchorName = str.slice(s, p);
          } else if (str[p] === '!') {
            const s = p;
            if (str[p + 1] === '<') {
              p += 2;
              while (p < n && str[p] !== '>') p++;
              if (str[p] === '>') p++;
            } else {
              p++;
              while (p < n && !/[\s,\]\}\[\{]/.test(str[p])) p++;
            }
            tag = str.slice(s, p);
          } else {
            break;
          }
        }
        return { anchorName, tag };
      }
      function readFlowValue() {
        skipFlowWs();
        if (p >= n) return { kind: 'scalar', value: null, type: 'null', line: lineNum };
        const { anchorName, tag } = readFlowProps();
        skipFlowWs();
        let node;
        if (p >= n) {
          node = { kind: 'scalar', value: normalizeYamlTag(tag) === 'str' ? '' : null, type: normalizeYamlTag(tag) === 'str' ? 'str' : 'null', line: lineNum };
        } else {
          const ch = str[p];
          if (ch === '[') {
            p++;
            const items = [];
            while (p < n) {
              skipFlowWs();
              if (str[p] === ']') { p++; node = { kind: 'seq', items, type: 'array', line: lineNum }; break; }
              const valNode = readFlowValue();
              items.push({ valNode, comment: '', line: lineNum });
              skipFlowWs();
              if (str[p] === ',') { p++; continue; }
              if (str[p] === ']') { p++; node = { kind: 'seq', items, type: 'array', line: lineNum }; break; }
              throw new Error('フロー配列内の区切り文字 , または ] が必要です');
            }
            if (!node) throw new Error('フロー配列 [ が閉じられていません');
          } else if (ch === '{') {
            p++;
            const entries = [];
            while (p < n) {
              skipFlowWs();
              if (str[p] === '}') { p++; node = { kind: 'map', entries, type: 'table', line: lineNum }; break; }
              let k;
              if (str[p] === '"' || str[p] === "'") k = readFlowString(str[p]);
              else {
                const ks = p;
                while (p < n && str[p] !== ':' && str[p] !== ',' && str[p] !== '}') p++;
                k = str.slice(ks, p).trim();
              }
              skipFlowWs();
              let valNode;
              if (str[p] === ':') {
                p++;
                valNode = readFlowValue();
              } else {
                valNode = { kind: 'scalar', value: null, type: 'null', line: lineNum };
              }
              entries.push({ key: k, valNode, comment: '', line: lineNum });
              skipFlowWs();
              if (str[p] === ',') { p++; continue; }
              if (str[p] === '}') { p++; node = { kind: 'map', entries, type: 'table', line: lineNum }; break; }
              throw new Error('フローマップ内の区切り文字 , または } が必要です');
            }
            if (!node) throw new Error('フローマップ { が閉じられていません');
          } else if (ch === '"' || ch === "'") {
            node = { kind: 'scalar', value: readFlowString(ch), type: 'str', line: lineNum };
          } else {
            const vs = p;
            while (p < n && str[p] !== ',' && str[p] !== ']' && str[p] !== '}' && str[p] !== '\n') p++;
            const tok = str.slice(vs, p).trim();
            if (tok.startsWith('*')) {
              const aliasName = tok.slice(1).trim();
              node = anchors.has(aliasName) ? cloneYamlNode(anchors.get(aliasName)) : { kind: 'scalar', value: tok, type: 'str', line: lineNum };
            } else {
              node = { ...parseScalarValue(tok, tag), line: lineNum };
            }
          }
        }
        if (tag && !node.tag) applyTagToNode(node, tag);
        if (anchorName) anchors.set(anchorName, cloneYamlNode(node));
        return node;
      }
      return readFlowValue();
    }

    function cloneYamlNode(node) {
      if (!node) return node;
      if (node.kind === 'scalar') return { ...node };
      if (node.kind === 'seq') {
        return { ...node, items: node.items.map(it => ({ ...it, valNode: cloneYamlNode(it.valNode) })) };
      }
      if (node.kind === 'map') {
        return { ...node, entries: node.entries.map(e => ({ ...e, valNode: cloneYamlNode(e.valNode) })) };
      }
      return node;
    }

    function nodeToPlain(node) {
      if (!node) return null;
      if (node.kind === 'scalar') return node.value;
      if (node.kind === 'seq') return node.items.map(it => nodeToPlain(it.valNode));
      if (node.kind === 'map') {
        const obj = {};
        for (const ent of node.entries) {
          obj[ent.key] = nodeToPlain(ent.valNode);
        }
        return obj;
      }
      return null;
    }

    function stripAnchorTag(valStr) {
      let s = valStr.trim();
      let anchorName = '';
      let tag = '';
      while (s.startsWith('&') || s.startsWith('!')) {
        const m = s.match(/^(&[^\s]+|!<[^>]+>|![^\s]*)\s*(.*)$/);
        if (!m) break;
        if (m[1].startsWith('&')) anchorName = m[1].slice(1);
        else tag = m[1];
        s = m[2].trim();
      }
      return { rest: s, anchorName, tag };
    }

    function collectFlowLines(startIdx, initialStr) {
      let buf = initialStr;
      let idx = startIdx;
      let balance = 0;
      let quote = '';
      let escaped = false;
      function scan(s) {
        for (let i = 0; i < s.length; i++) {
          const ch = s[i];
          if (escaped) { escaped = false; continue; }
          if (quote === '"') {
            if (ch === '\\') escaped = true;
            else if (ch === '"') quote = '';
            continue;
          }
          if (quote === "'") {
            if (ch === "'") {
              if (s[i + 1] === "'") { i++; continue; }
              quote = '';
            }
            continue;
          }
          if (ch === '"' || ch === "'") { quote = ch; continue; }
          if (ch === '#') {
            if (i === 0 || s[i - 1] === ' ' || s[i - 1] === '\t') break;
          }
          if (ch === '[' || ch === '{') balance++;
          else if (ch === ']' || ch === '}') balance--;
        }
      }
      scan(initialStr);
      while (balance > 0 && idx + 1 < totalLines) {
        idx++;
        const nextLine = rawLines[idx];
        const { valPart } = splitInlineCommentYaml(nextLine);
        buf += '\n' + valPart;
        scan(valPart);
      }
      return { text: buf, endIdx: idx };
    }

    function parseBlockScalar(startIdx, parentIndent, header) {
      const isFolded = header[0] === '>';
      let chomp = 'clip';
      let explicitIndent = 0;
      for (let i = 1; i < header.length; i++) {
        if (header[i] === '-') chomp = 'strip';
        else if (header[i] === '+') chomp = 'keep';
        else if (/[1-9]/.test(header[i])) explicitIndent = Number(header[i]);
      }
      let idx = startIdx + 1;
      let blockIndent = explicitIndent ? parentIndent + explicitIndent : -1;
      const collected = [];
      while (idx < totalLines) {
        const lineStr = rawLines[idx];
        if (!lineStr.trim()) {
          collected.push('');
          idx++;
          continue;
        }
        const ind = getIndent(lineStr);
        if (blockIndent === -1) {
          if (ind <= parentIndent) break;
          blockIndent = ind;
        } else if (ind < blockIndent) {
          break;
        }
        collected.push(lineStr.slice(blockIndent));
        idx++;
      }
      while (collected.length && collected[collected.length - 1] === '' && chomp !== 'keep') {
        collected.pop();
      }
      let result;
      if (isFolded) {
        result = collected.reduce((acc, cur, i) => {
          if (i === 0) return cur;
          if (cur === '' || collected[i - 1] === '') return acc + '\n' + cur;
          return acc + ' ' + cur;
        }, '');
      } else {
        result = collected.join('\n');
      }
      if (chomp === 'keep' && collected.length) result += '\n';
      return { value: result, nextIdx: idx };
    }

    // Split into documents on --- at indent 0
    const docs = [];
    let curDocStart = 0;
    for (let i = 0; i < totalLines; i++) {
      const t = rawLines[i].trim();
      if (getIndent(rawLines[i]) === 0 && (t === '---' || t.startsWith('--- '))) {
        if (i > curDocStart) {
          docs.push({ start: curDocStart, end: i });
        }
        curDocStart = i + 1;
      } else if (getIndent(rawLines[i]) === 0 && t === '...') {
        docs.push({ start: curDocStart, end: i });
        curDocStart = i + 1;
      }
    }
    if (curDocStart < totalLines) {
      docs.push({ start: curDocStart, end: totalLines });
    }
    if (!docs.length) docs.push({ start: 0, end: totalLines });

    function parseDocumentRange(docStart, docEnd) {
      let idx = docStart;
      let pendingComments = [];

      function peekNextMeaningful(fromIdx) {
        for (let i = fromIdx; i < docEnd; i++) {
          const t = rawLines[i].trim();
          if (!t || t[0] === '#') continue;
          return { idx: i, indent: getIndent(rawLines[i]), trimmed: t, raw: rawLines[i] };
        }
        return null;
      }

      function collectQuotedScalarLines(startIdx, initialStr) {
        const q = initialStr[0];
        let buf = initialStr;
        let cIdx = startIdx;
        let scanPos = 1;
        while (true) {
          while (scanPos < buf.length) {
            const ch = buf[scanPos];
            if (q === '"') {
              if (ch === '\\') {
                if (scanPos + 1 >= buf.length) break;
                scanPos += 2;
                continue;
              }
              if (ch === '"') {
                const rawQuoted = buf.slice(0, scanPos + 1);
                const trailing = buf.slice(scanPos + 1);
                const { inlineComment } = splitInlineCommentYaml(trailing);
                return { rawQuoted, inlineComment, endIdx: cIdx };
              }
            } else {
              if (ch === "'") {
                if (scanPos + 1 < buf.length && buf[scanPos + 1] === "'") { scanPos += 2; continue; }
                const rawQuoted = buf.slice(0, scanPos + 1);
                const trailing = buf.slice(scanPos + 1);
                const { inlineComment } = splitInlineCommentYaml(trailing);
                return { rawQuoted, inlineComment, endIdx: cIdx };
              }
            }
            scanPos++;
          }
          if (cIdx + 1 >= docEnd) {
            errors.push({ line: startIdx + 1, message: `クォート文字列 (${q}) が閉じられていません` });
            return { rawQuoted: buf, inlineComment: '', endIdx: cIdx };
          }
          cIdx++;
          buf += '\n' + rawLines[cIdx];
        }
      }

      function collectPlainScalarLines(startIdx, parentIndent, initialStr) {
        const lines = [initialStr];
        let endIdx = startIdx;
        let j = startIdx + 1;
        let emptyCount = 0;
        while (j < docEnd) {
          const rawL = rawLines[j];
          const t = rawL.trim();
          if (!t) { emptyCount++; j++; continue; }
          if (t[0] === '#') break;
          const ind = getIndent(rawL);
          if (ind <= parentIndent) break;
          if (ind === 0 && (t === '---' || t === '...')) break;
          if (t === '-' || t.startsWith('- ')) break;
          const { valPart } = splitInlineCommentYaml(t);
          if (!valPart || findMappingColon(valPart) !== -1) break;
          for (let e = 0; e < emptyCount; e++) lines.push('');
          emptyCount = 0;
          lines.push(valPart.trim());
          endIdx = j;
          j++;
        }
        if (lines.length === 1) return { text: initialStr, endIdx };
        let out = '';
        let k = 0;
        while (k < lines.length) {
          if (lines[k] === '') {
            let empties = 0;
            while (k < lines.length && lines[k] === '') { empties++; k++; }
            if (k < lines.length) out += '\n'.repeat(empties);
          } else {
            if (out && !out.endsWith('\n')) out += ' ';
            out += lines[k];
            k++;
          }
        }
        return { text: out, endIdx };
      }

      function parseValueFromInline(valStr, lineIdx, parentIndent) {
        const lineNum = lineIdx + 1;
        const { rest, anchorName, tag } = stripAnchorTag(valStr);
        let node;
        if (rest === '|' || rest === '>' || /^[|>][+-]?\d*$/.test(rest) || /^[|>]\d+[+-]?$/.test(rest)) {
          const blk = parseBlockScalar(lineIdx, parentIndent, rest);
          idx = blk.nextIdx;
          node = { kind: 'scalar', value: blk.value, type: 'str', line: lineNum };
        } else if (rest.startsWith('[') || rest.startsWith('{')) {
          const col = collectFlowLines(lineIdx, rest);
          idx = col.endIdx + 1;
          try {
            node = parseFlowCollection(col.text, lineNum);
          } catch (err) {
            errors.push({ line: lineNum, message: err.message });
            node = { kind: 'scalar', value: col.text, type: 'str', line: lineNum };
          }
        } else if (rest.startsWith('*')) {
          const aliasName = rest.slice(1).trim();
          idx = lineIdx + 1;
          if (anchors.has(aliasName)) {
            node = cloneYamlNode(anchors.get(aliasName));
          } else {
            node = { kind: 'scalar', value: rest, type: 'str', line: lineNum };
          }
        } else if (rest.startsWith('"') || rest.startsWith("'")) {
          const qRes = collectQuotedScalarLines(lineIdx, rest);
          idx = qRes.endIdx + 1;
          node = { ...parseScalarValue(qRes.rawQuoted, tag), line: lineNum };
          if (qRes.inlineComment) node._trailingComment = qRes.inlineComment;
        } else {
          const pRes = collectPlainScalarLines(lineIdx, parentIndent, rest);
          idx = pRes.endIdx + 1;
          node = { ...parseScalarValue(pRes.text, tag), line: lineNum };
        }
        if (tag && !node.tag) applyTagToNode(node, tag);
        if (anchorName) anchors.set(anchorName, cloneYamlNode(node));
        return node;
      }

      function parseBlock(minIndent, allowSameIndentSeq = false) {
        const first = peekNextMeaningful(idx);
        if (!first) return null;
        const isSeqStart = first.trimmed === '-' || first.trimmed.startsWith('- ');
        if (isSeqStart) {
          if (first.indent < minIndent && !(allowSameIndentSeq && first.indent === minIndent)) return null;
          return parseSequence(first.indent);
        }
        if (first.indent < minIndent) return null;
        const { valPart } = splitInlineCommentYaml(first.trimmed);
        if (findMappingColon(valPart) === -1) return null;
        return parseMapping(first.indent);
      }

      function parseNextLineValue(parentIndent, lineNum, inheritedAnchor = '', inheritedTag = '') {
        const nxt = peekNextMeaningful(idx);
        let valNode = null;
        if (nxt && (nxt.indent > parentIndent || (nxt.indent === parentIndent && (nxt.trimmed === '-' || nxt.trimmed.startsWith('- '))))) {
          const isSeq = nxt.trimmed === '-' || nxt.trimmed.startsWith('- ');
          const { valPart: nxtVal, inlineComment: nxtCmt } = splitInlineCommentYaml(nxt.raw.slice(nxt.indent));
          if (isSeq || findMappingColon(nxtVal) !== -1) {
            valNode = parseBlock(parentIndent, true);
          } else if (nxt.indent > parentIndent) {
            valNode = parseValueFromInline(nxtVal, nxt.idx, parentIndent);
            if (nxtCmt && !valNode._trailingComment) valNode._trailingComment = nxtCmt;
          }
        }
        if (!valNode) {
          valNode = normalizeYamlTag(inheritedTag) === 'str'
            ? { kind: 'scalar', value: '', type: 'str', line: lineNum }
            : { kind: 'scalar', value: null, type: 'null', line: lineNum };
        }
        if (inheritedTag) applyTagToNode(valNode, inheritedTag);
        if (inheritedAnchor) anchors.set(inheritedAnchor, cloneYamlNode(valNode));
        return valNode;
      }

      function parseSequence(seqIndent) {
        const items = [];
        while (idx < docEnd) {
          const lineStr = rawLines[idx];
          const trimmed = lineStr.trim();
          if (!trimmed) { pendingComments = []; idx++; continue; }
          if (trimmed[0] === '#') { pendingComments.push(trimmed.slice(1).trim()); idx++; continue; }
          const ind = getIndent(lineStr);
          if (ind < seqIndent) break;
          if (ind > seqIndent) break;
          if (!(trimmed === '-' || trimmed.startsWith('- '))) break;

          const itemLine = idx + 1;
          const afterDashRaw = lineStr.slice(ind + 1);
          const { valPart, inlineComment } = splitInlineCommentYaml(afterDashRaw);
          const cmtParts = [...pendingComments];
          if (inlineComment) cmtParts.push(inlineComment);
          pendingComments = [];
          const valTrim = valPart.trim();

          let valNode = null;
          if (!valTrim) {
            idx++;
            valNode = parseNextLineValue(seqIndent, itemLine);
            if (valNode._trailingComment) cmtParts.push(valNode._trailingComment);
          } else {
            const { rest, anchorName, tag } = stripAnchorTag(valTrim);
            if (!rest) {
              idx++;
              valNode = parseNextLineValue(seqIndent, itemLine, anchorName, tag);
              if (valNode._trailingComment) cmtParts.push(valNode._trailingComment);
            } else {
              const colonIdx = findMappingColon(rest);
              if (colonIdx !== -1) {
                // Inline mapping inside sequence item: `- key: val`
                const itemMapIndent = ind + 2;
                const k = unquoteYamlString(rest.slice(0, colonIdx).trim());
                const vRest = rest.slice(colonIdx + 1).trim();
                const entries = [];
                let firstValNode;
                const vStripped = stripAnchorTag(vRest);
                if (!vRest || !vStripped.rest) {
                  idx++;
                  firstValNode = parseNextLineValue(itemMapIndent, itemLine, vStripped.anchorName, vStripped.tag);
                } else {
                  firstValNode = parseValueFromInline(vRest, idx, itemMapIndent);
                }
                const firstCmt = [inlineComment, firstValNode._trailingComment].filter(Boolean).join('\n');
                entries.push({ key: k, valNode: firstValNode, comment: firstCmt, line: itemLine });
                const restMap = parseMapping(itemMapIndent, true);
                if (restMap && restMap.entries.length) {
                  entries.push(...restMap.entries);
                }
                valNode = { kind: 'map', entries, type: 'table', line: itemLine };
                if (tag) applyTagToNode(valNode, tag);
                if (anchorName) anchors.set(anchorName, cloneYamlNode(valNode));
              } else {
                valNode = parseValueFromInline(valTrim, idx, seqIndent);
                if (valNode._trailingComment) cmtParts.push(valNode._trailingComment);
              }
            }
          }
          items.push({ valNode, comment: cmtParts.join('\n'), line: itemLine });
        }
        return { kind: 'seq', items, type: 'array' };
      }

      function parseMapping(mapIndent, stopOnDash = false) {
        const entries = [];
        while (idx < docEnd) {
          const lineStr = rawLines[idx];
          const trimmed = lineStr.trim();
          if (!trimmed) { pendingComments = []; idx++; continue; }
          if (trimmed[0] === '#') { pendingComments.push(trimmed.slice(1).trim()); idx++; continue; }
          const ind = getIndent(lineStr);
          if (ind < mapIndent) break;
          if (ind > mapIndent) {
            errors.push({ line: idx + 1, message: `予期しないインデントです (${ind} spaces)` });
            pendingComments = [];
            idx++;
            continue;
          }
          if (stopOnDash && (trimmed === '-' || trimmed.startsWith('- '))) break;

          const { valPart, inlineComment } = splitInlineCommentYaml(lineStr.slice(ind));
          const colonIdx = findMappingColon(valPart);
          if (colonIdx === -1) {
            errors.push({ line: idx + 1, message: `キーと値の区切り : が見つかりません: ${trimmed.slice(0, 60)}` });
            pendingComments = [];
            idx++;
            continue;
          }

          const keyLine = idx + 1;
          const key = unquoteYamlString(valPart.slice(0, colonIdx).trim());
          const afterColon = valPart.slice(colonIdx + 1).trim();
          const cmtParts = [...pendingComments];
          if (inlineComment) cmtParts.push(inlineComment);
          pendingComments = [];

          let valNode = null;
          const stripped = stripAnchorTag(afterColon);
          if (!afterColon || !stripped.rest) {
            idx++;
            valNode = parseNextLineValue(mapIndent, keyLine, stripped.anchorName, stripped.tag);
          } else {
            valNode = parseValueFromInline(afterColon, idx, mapIndent);
          }
          if (valNode._trailingComment) cmtParts.push(valNode._trailingComment);

          if (key === '<<') {
            const mergeSources = valNode.kind === 'seq'
              ? valNode.items.map(it => it.valNode)
              : [valNode];
            for (const srcNode of mergeSources) {
              if (srcNode && srcNode.kind === 'map') {
                for (const mEnt of srcNode.entries) {
                  if (!entries.some(e => e.key === mEnt.key)) {
                    entries.push({ ...mEnt, valNode: cloneYamlNode(mEnt.valNode), _fromMerge: true });
                  }
                }
              }
            }
            continue;
          }

          const nextEntry = { key, valNode, comment: cmtParts.join('\n'), line: keyLine };
          const mergeIdx = entries.findIndex(e => e.key === key && e._fromMerge);
          if (mergeIdx !== -1) entries[mergeIdx] = nextEntry;
          else entries.push(nextEntry);
        }
        return { kind: 'map', entries, type: 'table' };
      }

      const first = peekNextMeaningful(idx);
      if (!first) return null;
      return parseBlock(first.indent, true);
    }

    const sections = [];
    const dataDocs = [];

    function flattenMapEntries(mapNode, prefix, outEntries) {
      for (const ent of mapNode.entries) {
        const keyName = prefix ? `${prefix}.${ent.key}` : ent.key;
        const vn = ent.valNode;
        if (vn.kind === 'map' && vn.entries.length > 0 && !vn.tag) {
          flattenMapEntries(vn, keyName, outEntries);
        } else {
          const plainVal = nodeToPlain(vn);
          const type = vn.kind === 'seq' ? 'array' : (vn.kind === 'map' ? 'table' : vn.type);
          outEntries.push({
            key: keyName,
            fullKey: keyName,
            rawValue: String(plainVal),
            value: plainVal,
            type,
            tag: vn.tag || '',
            comment: ent.comment || '',
            line: ent.line
          });
        }
      }
    }

    function addRootNodeAsSections(rootNode, docPrefix) {
      if (!rootNode) return;
      if (rootNode.kind === 'map') {
        let globalSec = null;
        function ensureGlobal(lineNum) {
          if (!globalSec) {
            globalSec = {
              name: docPrefix ? `${docPrefix}.(Global)` : '',
              displayName: docPrefix ? `${docPrefix} / (Global)` : '(Global)',
              isArrayTable: false,
              arrayPath: '',
              arrayIndex: 0,
              comment: '',
              line: lineNum,
              entries: []
            };
            sections.push(globalSec);
          }
          return globalSec;
        }
        for (const ent of rootNode.entries) {
          const vn = ent.valNode;
          const secKey = docPrefix ? `${docPrefix}.${ent.key}` : ent.key;
          if (vn.kind === 'seq' && !vn.tag && vn.items.length > 0 && vn.items.every(it => it.valNode.kind === 'map')) {
            vn.items.forEach((it, arrIdx) => {
              const rowEntries = [];
              flattenMapEntries(it.valNode, '', rowEntries);
              rowEntries.forEach(re => { re.fullKey = `${secKey}[${arrIdx}].${re.key}`; });
              sections.push({
                name: secKey,
                displayName: `[[${secKey}]]`,
                isArrayTable: true,
                arrayPath: secKey,
                arrayIndex: arrIdx,
                comment: arrIdx === 0 ? [ent.comment, it.comment].filter(Boolean).join('\n') : (it.comment || ''),
                line: it.line,
                entries: rowEntries
              });
            });
          } else if (vn.kind === 'map' && !vn.tag && vn.entries.length > 0) {
            const subEntries = [];
            flattenMapEntries(vn, '', subEntries);
            subEntries.forEach(se => { se.fullKey = `${secKey}.${se.key}`; });
            sections.push({
              name: secKey,
              displayName: secKey,
              isArrayTable: false,
              arrayPath: '',
              arrayIndex: 0,
              comment: ent.comment || '',
              line: ent.line,
              entries: subEntries
            });
          } else {
            const gSec = ensureGlobal(ent.line);
            const plainVal = nodeToPlain(vn);
            const type = vn.kind === 'seq' ? 'array' : (vn.kind === 'map' ? 'table' : vn.type);
            gSec.entries.push({
              key: ent.key,
              fullKey: secKey,
              rawValue: String(plainVal),
              value: plainVal,
              type,
              tag: vn.tag || '',
              comment: ent.comment || '',
              line: ent.line
            });
          }
        }
      } else if (rootNode.kind === 'seq') {
        const arrPath = docPrefix || 'items';
        if (rootNode.items.length > 0 && rootNode.items.every(it => it.valNode.kind === 'map')) {
          rootNode.items.forEach((it, arrIdx) => {
            const rowEntries = [];
            flattenMapEntries(it.valNode, '', rowEntries);
            rowEntries.forEach(re => { re.fullKey = `${arrPath}[${arrIdx}].${re.key}`; });
            sections.push({
              name: arrPath,
              displayName: `[[${arrPath}]]`,
              isArrayTable: true,
              arrayPath: arrPath,
              arrayIndex: arrIdx,
              comment: it.comment || '',
              line: it.line,
              entries: rowEntries
            });
          });
        } else {
          const plainArr = nodeToPlain(rootNode);
          sections.push({
            name: docPrefix || '',
            displayName: docPrefix ? `${docPrefix} / (Root)` : '(Root)',
            isArrayTable: false,
            arrayPath: '',
            arrayIndex: 0,
            comment: '',
            line: 1,
            entries: [{
              key: '(items)',
              fullKey: arrPath,
              rawValue: JSON.stringify(plainArr),
              value: plainArr,
              type: 'array',
              tag: rootNode.tag || '',
              comment: '',
              line: 1
            }]
          });
        }
      }
    }

    const parsedDocs = docs.map(d => parseDocumentRange(d.start, d.end)).filter(Boolean);
    parsedDocs.forEach((rootNode, dIdx) => {
      const docPrefix = parsedDocs.length > 1 ? `Doc#${dIdx + 1}` : '';
      addRootNodeAsSections(rootNode, docPrefix);
      dataDocs.push(nodeToPlain(rootNode));
    });

    const data = dataDocs.length === 1 ? dataDocs[0] : (dataDocs.length === 0 ? {} : dataDocs);
    return { format: 'yaml', sections, data, errors };
  }

  function parseEnvWithComments(text) {
    const src = String(text || '').replace(/^\uFEFF/, '');
    const len = src.length;
    let pos = 0;
    let line = 1;
    const entries = [];
    const data = {};
    const errors = [];
    let pendingComments = [];

    function skipWsInLine() {
      while (pos < len && (src[pos] === ' ' || src[pos] === '\t')) pos++;
    }
    function consumeNewline() {
      if (src[pos] === '\r') pos++;
      if (src[pos] === '\n') { pos++; line++; return true; }
      return false;
    }
    function skipToLineEnd() {
      while (pos < len && src[pos] !== '\n' && src[pos] !== '\r') pos++;
      consumeNewline();
    }
    function readInlineComment() {
      skipWsInLine();
      if (src[pos] === '#') {
        pos++;
        const start = pos;
        while (pos < len && src[pos] !== '\n' && src[pos] !== '\r') pos++;
        return src.slice(start, pos).trim();
      }
      return '';
    }
    function inferEnvValue(rawVal, quoted) {
      if (quoted) return { value: rawVal, type: 'str' };
      if (rawVal === '') return { value: '', type: 'str' };
      if (rawVal === 'true') return { value: true, type: 'bool' };
      if (rawVal === 'false') return { value: false, type: 'bool' };
      if (/^(?:0|-?[1-9]\d*)$/.test(rawVal)) {
        const num = Number(rawVal);
        if (Number.isSafeInteger(num)) return { value: num, type: 'int' };
      }
      if (/^-?(?:0|[1-9]\d*)\.\d+$/.test(rawVal)) {
        const num = Number(rawVal);
        if (Number.isFinite(num)) return { value: num, type: 'float' };
      }
      return { value: rawVal, type: 'str' };
    }

    while (pos < len) {
      skipWsInLine();
      if (pos >= len) break;
      if (consumeNewline()) continue;
      if (src[pos] === '#') {
        pos++;
        const start = pos;
        while (pos < len && src[pos] !== '\n' && src[pos] !== '\r') pos++;
        pendingComments.push(src.slice(start, pos).trim());
        consumeNewline();
        continue;
      }

      const stmtLine = line;
      if (/^export(?=[ \t]+)/.test(src.slice(pos))) {
        pos += 6;
        skipWsInLine();
      }

      const keyStart = pos;
      while (pos < len && src[pos] !== '=' && src[pos] !== '\n' && src[pos] !== '\r') pos++;
      if (pos >= len || src[pos] !== '=') {
        const badLine = src.slice(keyStart, pos).trim();
        if (badLine) {
          errors.push({ line: stmtLine, message: `= が見つかりません: ${badLine.slice(0, 40)}` });
        }
        pendingComments = [];
        consumeNewline();
        continue;
      }

      const key = src.slice(keyStart, pos).trim();
      pos++;
      if (!key) {
        errors.push({ line: stmtLine, message: '空のキーは無効です' });
        pendingComments = [];
        skipToLineEnd();
        continue;
      }

      skipWsInLine();
      let valStr = '';
      let quoted = false;
      let inlineComment = '';
      const rawStart = pos;

      if (src[pos] === '"' || src[pos] === "'" || src[pos] === '`') {
        quoted = true;
        const q = src[pos++];
        let closed = false;
        while (pos < len) {
          const ch = src[pos++];
          if (ch === '\n') line++;
          if (q === '"' && ch === '\\' && pos < len) {
            const esc = src[pos++];
            if (esc === 'n') valStr += '\n';
            else if (esc === 'r') valStr += '\r';
            else if (esc === 't') valStr += '\t';
            else if (esc === '"') valStr += '"';
            else if (esc === '\\') valStr += '\\';
            else if (esc === '$') valStr += '$';
            else if (esc === '\n') { line++; valStr += '\n'; }
            else valStr += '\\' + esc;
            continue;
          }
          if (ch === q) {
            closed = true;
            break;
          }
          valStr += ch;
        }
        if (!closed) {
          errors.push({ line: stmtLine, message: `閉じクォート (${q}) がありません: ${key}` });
        } else {
          inlineComment = readInlineComment();
          skipWsInLine();
          if (pos < len && src[pos] !== '\n' && src[pos] !== '\r') {
            errors.push({ line: stmtLine, message: `クォート終了後に不正な文字があります: ${key}` });
            skipToLineEnd();
          } else {
            consumeNewline();
          }
        }
      } else {
        let valEnd = pos;
        while (pos < len && src[pos] !== '\n' && src[pos] !== '\r') {
          if (src[pos] === '#' && pos > rawStart && (src[pos - 1] === ' ' || src[pos - 1] === '\t')) {
            pos++;
            const cStart = pos;
            while (pos < len && src[pos] !== '\n' && src[pos] !== '\r') pos++;
            inlineComment = src.slice(cStart, pos).trim();
            break;
          }
          pos++;
          valEnd = pos;
        }
        valStr = src.slice(rawStart, valEnd).trim();
        consumeNewline();
      }

      const rawVal = src.slice(rawStart, pos).trim();
      const inferred = inferEnvValue(valStr, quoted);
      const commentParts = [...pendingComments];
      if (inlineComment) commentParts.push(inlineComment);
      pendingComments = [];

      data[key] = inferred.value;
      entries.push({
        key,
        fullKey: key,
        rawValue: rawVal,
        value: inferred.value,
        type: inferred.type,
        comment: commentParts.join('\n'),
        line: stmtLine
      });
    }

    const sections = entries.length ? [{
      name: '',
      displayName: '(Global)',
      isArrayTable: false,
      arrayPath: '',
      arrayIndex: 0,
      comment: '',
      line: entries[0].line,
      entries
    }] : [];
    return { format: 'env', sections, data, errors };
  }

  function parsePropertiesWithComments(text) {
    const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/);
    const entries = [];
    const data = {};
    const errors = [];
    let pendingComments = [];

    function hasOddTrailingBackslashes(s) {
      let count = 0;
      for (let i = s.length - 1; i >= 0 && s[i] === '\\'; i--) count++;
      return (count % 2) === 1;
    }
    function unescapeProps(s) {
      let out = '';
      for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (ch !== '\\' || i + 1 >= s.length) {
          out += ch;
          continue;
        }
        const next = s[++i];
        if (next === 'n') out += '\n';
        else if (next === 'r') out += '\r';
        else if (next === 't') out += '\t';
        else if (next === 'f') out += '\f';
        else if (next === 'u') {
          const hex = s.slice(i + 1, i + 5);
          if (/^[0-9a-fA-F]{4}$/.test(hex)) {
            out += String.fromCharCode(parseInt(hex, 16));
            i += 4;
          } else {
            out += 'u';
          }
        } else {
          out += next;
        }
      }
      return out;
    }
    function inferPropValue(val) {
      if (val === 'true') return { value: true, type: 'bool' };
      if (val === 'false') return { value: false, type: 'bool' };
      if (/^(?:0|-?[1-9]\d*)$/.test(val)) {
        const num = Number(val);
        if (Number.isSafeInteger(num)) return { value: num, type: 'int' };
      }
      if (/^-?(?:0|[1-9]\d*)\.\d+$/.test(val)) {
        const num = Number(val);
        if (Number.isFinite(num)) return { value: num, type: 'float' };
      }
      return { value: val, type: 'str' };
    }

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const trimmedLeading = raw.replace(/^[ \t\f]+/, '');
      if (!trimmedLeading) continue;
      if (trimmedLeading[0] === '#' || trimmedLeading[0] === '!') {
        pendingComments.push(trimmedLeading.slice(1).trim());
        continue;
      }

      const stmtLine = i + 1;
      let logical = trimmedLeading;
      while (hasOddTrailingBackslashes(logical) && i + 1 < lines.length) {
        logical = logical.slice(0, -1) + lines[++i].replace(/^[ \t\f]+/, '');
      }

      let pos = 0;
      let escaped = false;
      let keyEnd = logical.length;
      let sepType = 'none';
      while (pos < logical.length) {
        const ch = logical[pos];
        if (escaped) { escaped = false; pos++; continue; }
        if (ch === '\\') { escaped = true; pos++; continue; }
        if (ch === '=' || ch === ':') {
          keyEnd = pos;
          sepType = ch;
          pos++;
          break;
        }
        if (ch === ' ' || ch === '\t' || ch === '\f') {
          keyEnd = pos;
          sepType = 'ws';
          while (pos < logical.length && (logical[pos] === ' ' || logical[pos] === '\t' || logical[pos] === '\f')) pos++;
          if (pos < logical.length && (logical[pos] === '=' || logical[pos] === ':')) {
            pos++;
          }
          break;
        }
        pos++;
      }
      if (sepType !== 'none') {
        while (pos < logical.length && (logical[pos] === ' ' || logical[pos] === '\t' || logical[pos] === '\f')) pos++;
      }

      const key = unescapeProps(logical.slice(0, keyEnd));
      const rawVal = logical.slice(pos);
      const valStr = unescapeProps(rawVal);
      if (!key) {
        errors.push({ line: stmtLine, message: '空のキーは無効です' });
        pendingComments = [];
        continue;
      }

      const inferred = inferPropValue(valStr);
      const comment = pendingComments.join('\n');
      pendingComments = [];

      data[key] = inferred.value;
      entries.push({
        key,
        fullKey: key,
        rawValue: rawVal,
        value: inferred.value,
        type: inferred.type,
        comment,
        line: stmtLine
      });
    }

    const sections = entries.length ? [{
      name: '',
      displayName: '(Global)',
      isArrayTable: false,
      arrayPath: '',
      arrayIndex: 0,
      comment: '',
      line: entries[0].line,
      entries
    }] : [];
    return { format: 'properties', sections, data, errors };
  }

  const CONFIG_SENSITIVE_KEY_RE = /(?:^|[_.-])(SECRET|TOKEN|PASSWORD|PASSWD|PWD|API[_-]?KEY|PRIVATE[_-]?KEY|ACCESS[_-]?KEY|AUTH[_-]?KEY|SECRET[_-]?KEY|SIGNING[_-]?KEY|ENCRYPTION[_-]?KEY|MASTER[_-]?KEY|CLIENT[_-]?SECRET|CREDENTIALS?|AUTH[_-]?TOKEN|BEARER|JWT|OAUTH[_-]?(?:SECRET|TOKEN)|SALT|PASSPHRASE|PIN|DSN|CONNECTION[_-]?STRING|DATABASE[_-]?URL|REDIS[_-]?URL|MONGO(?:DB)?[_-]?URI|WEBHOOK[_-]?URL)(?:$|[_.-])/i;
  const CONFIG_NON_SECRET_SUFFIX_RE = /(?:^|[_.-])(PUBLIC[_-]?KEY|USERNAME|USER|TTL|EXPIRY|EXPIRES|TIMEOUT|MIN[_-]?LENGTH|MAX[_-]?LENGTH|ENABLED|REQUIRED|HEADER|NAME|PATH|FILE|DIR|FORMAT|TYPE|ALGO|ALGORITHM)$/i;

  function isSensitiveConfigEntry(ent) {
    if (!ent || ent.type !== 'str') return false;
    if (String(ent.value || '').trim() === '') return false;
    const key = String(ent.fullKey || ent.key || '');
    if (!key || CONFIG_NON_SECRET_SUFFIX_RE.test(key)) return false;
    return CONFIG_SENSITIVE_KEY_RE.test(key);
  }

  function buildConfigContainer(parsed, options = {}) {
    const container = document.createElement('div');
    container.className = 'config-container';

    let showComments = true;
    let showTypes = true;
    let maskSecrets = true;
    const maskUpdaters = [];
    const sensitiveKeySet = new Set();
    const revealedKeySet = new Set();

    const toolbar = document.createElement('div');
    toolbar.className = 'config-toolbar';
    const leftGroup = document.createElement('div');
    leftGroup.className = 'config-toolbar-group';

    const filterWrap = document.createElement('div');
    filterWrap.className = 'json-filter-wrap';
    const filterInput = document.createElement('input');
    filterInput.type = 'text';
    filterInput.className = 'search-input json-filter-input';
    filterInput.placeholder = 'キー・値・コメントを絞り込み...';
    const filterClearBtn = document.createElement('button');
    filterClearBtn.type = 'button';
    filterClearBtn.className = 'json-filter-clear';
    filterClearBtn.textContent = '✕';
    filterClearBtn.title = '絞り込みをクリア';
    filterWrap.append(filterInput, filterClearBtn);

    const filterCountEl = document.createElement('span');
    filterCountEl.className = 'json-filter-count';

    const expandAllBtn = document.createElement('button');
    expandAllBtn.type = 'button';
    expandAllBtn.textContent = 'すべて展開';

    const collapseAllBtn = document.createElement('button');
    collapseAllBtn.type = 'button';
    collapseAllBtn.textContent = 'すべて折りたたむ';

    const commentBtn = document.createElement('button');
    commentBtn.type = 'button';
    commentBtn.className = 'active';
    commentBtn.textContent = '💬 コメント';
    commentBtn.title = 'コメント列の表示/非表示';
    commentBtn.onclick = () => {
      showComments = !showComments;
      commentBtn.classList.toggle('active', showComments);
      container.classList.toggle('hide-comments', !showComments);
    };

    const typeBtn = document.createElement('button');
    typeBtn.type = 'button';
    typeBtn.className = 'active';
    typeBtn.textContent = '🏷️ 型';
    typeBtn.title = '型バッジ列の表示/非表示';
    typeBtn.onclick = () => {
      showTypes = !showTypes;
      typeBtn.classList.toggle('active', showTypes);
      container.classList.toggle('hide-types', !showTypes);
    };

    const hasSensitive = parsed.sections.some(s => s.entries.some(isSensitiveConfigEntry));
    const secretBtn = document.createElement('button');
    secretBtn.type = 'button';
    secretBtn.className = 'active';
    secretBtn.textContent = '🔒 機密マスク';
    secretBtn.title = '機密と推定される値をマスク中（クリックで表示切替）';
    if (!hasSensitive) secretBtn.style.display = 'none';
    secretBtn.onclick = () => {
      maskSecrets = !maskSecrets;
      secretBtn.classList.toggle('active', maskSecrets);
      secretBtn.textContent = maskSecrets ? '🔒 機密マスク' : '🔓 マスク解除';
      secretBtn.title = maskSecrets ? '機密と推定される値をマスク中（クリックで表示切替）' : '機密値を表示中（クリックでマスク）';
      maskUpdaters.forEach(fn => fn());
      if (filterInput.value) applyConfigFilter(filterInput.value);
    };

    const copyJsonBtn = document.createElement('button');
    copyJsonBtn.type = 'button';
    copyJsonBtn.textContent = '📋 JSONコピー';
    copyJsonBtn.title = 'パース結果をJSON形式でクリップボードにコピー';
    copyJsonBtn.onclick = () => {
      let exportData = parsed.data;
      if (maskSecrets && sensitiveKeySet.size > 0) {
        const redactClone = (node, prefix = '') => {
          if (Array.isArray(node)) return node.map((item, idx) => redactClone(item, `${prefix}[${idx}]`));
          if (node && typeof node === 'object') {
            const out = {};
            for (const [k, v] of Object.entries(node)) {
              const fk = prefix ? `${prefix}.${k}` : k;
              if ((sensitiveKeySet.has(fk) || sensitiveKeySet.has(k)) && !revealedKeySet.has(fk)) {
                out[k] = '••••••••';
              } else {
                out[k] = redactClone(v, fk);
              }
            }
            return out;
          }
          return node;
        };
        exportData = redactClone(parsed.data);
      }
      copyTextWithBtnFeedback(JSON.stringify(exportData, null, 2), copyJsonBtn, '✅ コピー済み');
    };

    leftGroup.append(filterWrap, filterCountEl, expandAllBtn, collapseAllBtn, commentBtn, typeBtn, secretBtn, copyJsonBtn);

    const totalItems = parsed.sections.reduce((acc, s) => acc + s.entries.length, 0);
    const statsEl = document.createElement('span');
    statsEl.className = 'config-stats';
    statsEl.textContent = `${parsed.sections.length} セクション / ${totalItems} 項目`
      + (parsed.errors.length ? ` / ⚠️ ${parsed.errors.length} エラー` : '');
    toolbar.append(leftGroup, statsEl);

    container.appendChild(toolbar);

    if (parsed.errors.length) {
      const errBanner = document.createElement('div');
      errBanner.className = 'config-error-banner';
      const errTitle = document.createElement('div');
      errTitle.className = 'config-error-title';
      errTitle.textContent = `⚠️ パースエラー (${parsed.errors.length}件) — 該当行をスキップして残りを表示しています`;
      const errList = document.createElement('ul');
      errList.className = 'config-error-list';
      parsed.errors.slice(0, 10).forEach(e => {
        const li = document.createElement('li');
        li.textContent = `行 ${e.line}: ${e.message}`;
        errList.appendChild(li);
      });
      if (parsed.errors.length > 10) {
        const li = document.createElement('li');
        li.textContent = `…ほか ${parsed.errors.length - 10} 件`;
        errList.appendChild(li);
      }
      errBanner.append(errTitle, errList);
      container.appendChild(errBanner);
    }

    const body = document.createElement('div');
    body.className = 'config-body';

    function formatValueText(val) {
      if (val === null) return 'null';
      if (typeof val === 'object') {
        try { return JSON.stringify(val); } catch (_) { return String(val); }
      }
      return String(val);
    }

    function createValueCellContent(val, type) {
      const wrap = document.createElement('div');
      wrap.className = 'config-val-wrap';
      const str = formatValueText(val);

      if (type === 'null') {
        const span = document.createElement('span');
        span.className = 'json-null';
        span.textContent = 'null';
        wrap.appendChild(span);
        return wrap;
      }
      if (type === 'bool') {
        const span = document.createElement('span');
        span.className = `json-bool config-val-bool-${val ? 'true' : 'false'}`;
        span.textContent = String(val);
        wrap.appendChild(span);
        return wrap;
      }
      if (type === 'int' || type === 'float') {
        const span = document.createElement('span');
        span.className = 'json-num';
        span.textContent = String(val);
        wrap.appendChild(span);
        return wrap;
      }
      if (type === 'date') {
        const span = document.createElement('span');
        span.className = 'config-date';
        span.textContent = str;
        wrap.appendChild(span);
        return wrap;
      }
      if (type === 'array' || type === 'table') {
        const isLong = str.length > 120;
        const code = document.createElement('span');
        code.className = `config-complex${isLong ? ' config-str-clamped' : ''}`;
        code.textContent = str;
        wrap.appendChild(code);
        if (isLong) {
          const tBtn = document.createElement('button');
          tBtn.type = 'button';
          tBtn.className = 'config-str-toggle';
          tBtn.textContent = '全文';
          tBtn.onclick = (e) => {
            e.stopPropagation();
            const clamped = code.classList.toggle('config-str-clamped');
            tBtn.textContent = clamped ? '全文' : '折りたたむ';
          };
          wrap.appendChild(tBtn);
        }
        return wrap;
      }

      const trimmed = str.trim();
      const isUrl = /^https?:\/\/\S+$/i.test(trimmed);
      const isLong = str.length > 120 || str.includes('\n');
      const span = document.createElement('span');
      span.className = `json-str${isLong ? ' config-str-clamped' : ''}`;
      if (isUrl) {
        const a = document.createElement('a');
        a.className = 'json-link';
        a.href = trimmed;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = str;
        span.appendChild(a);
      } else {
        span.textContent = str;
      }
      wrap.appendChild(span);
      if (isLong) {
        const tBtn = document.createElement('button');
        tBtn.type = 'button';
        tBtn.className = 'config-str-toggle';
        tBtn.textContent = '全文';
        tBtn.onclick = (e) => {
          e.stopPropagation();
          const clamped = span.classList.toggle('config-str-clamped');
          tBtn.textContent = clamped ? '全文' : '折りたたむ';
        };
        wrap.appendChild(tBtn);
      }
      return wrap;
    }

    const renderBlocks = [];
    const arrayGroupMap = new Map();
    for (const sec of parsed.sections) {
      if (sec.isArrayTable) {
        let grp = arrayGroupMap.get(sec.arrayPath);
        if (!grp) {
          grp = { kind: 'arrayGroup', arrayPath: sec.arrayPath, items: [] };
          arrayGroupMap.set(sec.arrayPath, grp);
          renderBlocks.push(grp);
        }
        grp.items.push(sec);
      } else {
        renderBlocks.push({ kind: 'section', section: sec });
      }
    }

    const sectionNodes = [];

    function makeCollapsibleSection(titleText, countText, commentText, lineNum) {
      const secEl = document.createElement('div');
      secEl.className = 'config-section';
      const header = document.createElement('div');
      header.className = 'config-section-header';
      const chevron = document.createElement('span');
      chevron.className = 'config-chevron';
      chevron.textContent = '▼';
      const title = document.createElement('span');
      title.className = 'config-section-title';
      title.textContent = titleText;
      const badge = document.createElement('span');
      badge.className = 'config-section-count';
      badge.textContent = countText;
      header.append(chevron, title, badge);
      if (commentText) {
        const cmt = document.createElement('span');
        cmt.className = 'config-section-comment';
        cmt.textContent = commentText;
        cmt.title = commentText;
        header.appendChild(cmt);
      }
      if (lineNum) {
        const ln = document.createElement('span');
        ln.className = 'config-section-line';
        ln.textContent = `L${lineNum}`;
        header.appendChild(ln);
      }
      const secBody = document.createElement('div');
      secBody.className = 'config-section-body';

      const setCollapsed = (next) => {
        const c = !!next;
        secEl.classList.toggle('collapsed', c);
        chevron.textContent = c ? '▶' : '▼';
        secBody.style.display = c ? 'none' : '';
      };
      secEl._setCollapsed = setCollapsed;
      secEl._isCollapsed = () => secEl.classList.contains('collapsed');
      header.onclick = () => setCollapsed(!secEl._isCollapsed());

      secEl.append(header, secBody);
      sectionNodes.push(secEl);
      return { secEl, secBody };
    }

    for (const block of renderBlocks) {
      if (block.kind === 'section') {
        const sec = block.section;
        const { secEl, secBody } = makeCollapsibleSection(
          sec.displayName,
          `${sec.entries.length} 項目`,
          sec.comment,
          sec.line
        );
        secEl._searchHeader = `${sec.displayName} ${sec.comment}`.toLowerCase();

        const table = document.createElement('table');
        table.className = 'config-table';
        const thead = document.createElement('thead');
        thead.innerHTML = '<tr><th class="config-col-key">Key</th><th class="config-col-val">Value</th><th class="config-col-type">Type</th><th class="config-col-cmt">Comment</th></tr>';
        const tbody = document.createElement('tbody');

        const rowEntries = [];
        for (const ent of sec.entries) {
          const tr = document.createElement('tr');
          const tdKey = document.createElement('td');
          tdKey.className = 'config-col-key';
          const keyInner = document.createElement('div');
          keyInner.className = 'config-key-cell';
          const keySpan = document.createElement('span');
          keySpan.className = 'config-key';
          keySpan.textContent = ent.key;
          keySpan.title = `${ent.fullKey} (L${ent.line})`;

          const actions = document.createElement('span');
          actions.className = 'config-row-actions';
          const copyPathBtn = document.createElement('button');
          copyPathBtn.type = 'button';
          copyPathBtn.className = 'json-act-btn';
          copyPathBtn.textContent = 'パス';
          copyPathBtn.title = `キーパスをコピー (${ent.fullKey})`;
          copyPathBtn.onclick = (e) => { e.stopPropagation(); copyTextWithBtnFeedback(ent.fullKey, copyPathBtn); };
          const copyValBtn = document.createElement('button');
          copyValBtn.type = 'button';
          copyValBtn.className = 'json-act-btn';
          copyValBtn.textContent = '値';
          copyValBtn.title = '値をコピー';
          copyValBtn.onclick = (e) => {
            e.stopPropagation();
            const out = typeof ent.value === 'object' ? JSON.stringify(ent.value, null, 2) : String(ent.value);
            copyTextWithBtnFeedback(out, copyValBtn);
          };
          actions.append(copyPathBtn, copyValBtn);
          keyInner.append(keySpan, actions);
          tdKey.appendChild(keyInner);

          const isSensitive = isSensitiveConfigEntry(ent);
          let rowRevealed = false;
          if (isSensitive) sensitiveKeySet.add(ent.fullKey);
          const isCurrentlyMasked = () => isSensitive && maskSecrets && !rowRevealed;

          const tdVal = document.createElement('td');
          tdVal.className = 'config-col-val';
          const realValNode = createValueCellContent(ent.value, ent.type);
          if (isSensitive) {
            const maskWrap = document.createElement('div');
            maskWrap.className = 'config-val-wrap';
            const maskSpan = document.createElement('span');
            maskSpan.className = 'config-secret-mask';
            maskSpan.textContent = '••••••••';
            maskSpan.title = '機密値をマスク中';
            const eyeBtn = document.createElement('button');
            eyeBtn.type = 'button';
            eyeBtn.className = 'config-secret-eye';
            eyeBtn.textContent = '👁️';
            eyeBtn.title = 'この値だけ表示/マスク切替';
            const realEyeBtn = document.createElement('button');
            realEyeBtn.type = 'button';
            realEyeBtn.className = 'config-secret-eye revealed';
            realEyeBtn.textContent = '🙈';
            realEyeBtn.title = 'この値を再マスク';

            const toggleRowReveal = (e) => {
              e.stopPropagation();
              rowRevealed = !rowRevealed;
              if (rowRevealed) revealedKeySet.add(ent.fullKey);
              else revealedKeySet.delete(ent.fullKey);
              syncRowMaskUI();
              if (filterInput.value) applyConfigFilter(filterInput.value);
            };
            eyeBtn.onclick = toggleRowReveal;
            realEyeBtn.onclick = toggleRowReveal;
            maskWrap.append(maskSpan, eyeBtn);
            realValNode.appendChild(realEyeBtn);

            const syncRowMaskUI = () => {
              const masked = isCurrentlyMasked();
              maskWrap.style.display = masked ? '' : 'none';
              realValNode.style.display = masked ? 'none' : '';
              realEyeBtn.style.display = maskSecrets ? '' : 'none';
              tr._searchText = (masked
                ? `${ent.key}\n${ent.fullKey}\n${ent.tag || ''}\n${ent.comment}`
                : `${ent.key}\n${ent.fullKey}\n${formatValueText(ent.value)}\n${ent.tag || ''}\n${ent.comment}`).toLowerCase();
            };
            tdVal.append(maskWrap, realValNode);
            maskUpdaters.push(syncRowMaskUI);
            syncRowMaskUI();
          } else {
            tdVal.appendChild(realValNode);
            tr._searchText = `${ent.key}\n${ent.fullKey}\n${formatValueText(ent.value)}\n${ent.tag || ''}\n${ent.comment}`.toLowerCase();
          }

          const tdType = document.createElement('td');
          tdType.className = 'config-col-type';
          if (ent.tag) {
            const tagBadge = document.createElement('span');
            tagBadge.className = 'config-tag-badge';
            tagBadge.textContent = ent.tag;
            tagBadge.title = `YAMLタグ: ${ent.tag}`;
            tdType.appendChild(tagBadge);
          }
          const typeBadge = document.createElement('span');
          typeBadge.className = `config-type-badge type-${ent.type}`;
          typeBadge.textContent = ent.type;
          tdType.appendChild(typeBadge);

          const tdCmt = document.createElement('td');
          tdCmt.className = 'config-col-cmt';
          if (ent.comment) {
            const cmtSpan = document.createElement('span');
            cmtSpan.className = 'config-comment';
            cmtSpan.textContent = ent.comment;
            tdCmt.appendChild(cmtSpan);
          }

          tr.addEventListener('dblclick', (e) => {
            const cell = e.target.closest('td');
            const maskedNow = isCurrentlyMasked();
            const rawDetail = typeof ent.value === 'object' ? JSON.stringify(ent.value, null, 2) : String(ent.value);
            const displayDetail = maskedNow ? '•••••••• (🔒 機密マスク中)' : rawDetail;
            if (cell && cell.classList.contains('config-col-val')) {
              openCellModal(`⚙️ ${ent.fullKey}`, displayDetail);
            } else {
              const headers = ent.tag ? ['Key', 'Full Path', 'Value', 'Tag', 'Type', 'Comment', 'Line'] : ['Key', 'Full Path', 'Value', 'Type', 'Comment', 'Line'];
              const rowVals = ent.tag
                ? [ent.key, ent.fullKey, displayDetail, ent.tag, ent.type, ent.comment || '', `L${ent.line}`]
                : [ent.key, ent.fullKey, displayDetail, ent.type, ent.comment || '', `L${ent.line}`];
              openRowModal(`⚙️ ${ent.fullKey}`, headers, rowVals);
            }
          });

          tr.append(tdKey, tdVal, tdType, tdCmt);
          tbody.appendChild(tr);
          rowEntries.push(tr);
        }

        if (!sec.entries.length) {
          const emptyTr = document.createElement('tr');
          emptyTr.innerHTML = '<td colspan="4" class="config-empty-row">(空のセクション)</td>';
          tbody.appendChild(emptyTr);
        }

        table.append(thead, tbody);
        secBody.appendChild(table);
        secEl._rows = rowEntries;
        body.appendChild(secEl);
      } else {
        const items = block.items;
        const firstComment = items[0]?.comment || '';
        const { secEl, secBody } = makeCollapsibleSection(
          `[[${block.arrayPath}]]`,
          `${items.length} 件`,
          firstComment,
          items[0]?.line
        );
        secEl._searchHeader = `[[${block.arrayPath}]] ${items.map(it => it.comment).join(' ')}`.toLowerCase();

        const colKeys = [];
        const colSeen = new Set();
        for (const it of items) {
          for (const ent of it.entries) {
            if (!colSeen.has(ent.key)) {
              colSeen.add(ent.key);
              colKeys.push(ent.key);
            }
          }
        }

        const wrap = document.createElement('div');
        wrap.className = 'config-array-table-wrap';
        const table = document.createElement('table');
        table.className = 'config-table config-array-table';
        const thead = document.createElement('thead');
        const headTr = document.createElement('tr');
        const idxTh = document.createElement('th');
        idxTh.className = 'config-col-idx';
        idxTh.textContent = '#';
        headTr.appendChild(idxTh);
        for (const k of colKeys) {
          const th = document.createElement('th');
          th.textContent = k;
          headTr.appendChild(th);
        }
        const cmtTh = document.createElement('th');
        cmtTh.className = 'config-col-cmt';
        cmtTh.textContent = 'Comment';
        headTr.appendChild(cmtTh);
        thead.appendChild(headTr);

        const tbody = document.createElement('tbody');
        const rowEntries = [];
        items.forEach((it, idx) => {
          const tr = document.createElement('tr');
          const entryMap = new Map(it.entries.map(e => [e.key, e]));
          const idxTd = document.createElement('td');
          idxTd.className = 'config-col-idx';
          idxTd.textContent = String(idx);
          idxTd.title = `L${it.line}`;
          tr.appendChild(idxTd);

          const cmtParts = [];
          if (it.comment && idx > 0) cmtParts.push(it.comment);
          const searchTokens = [String(idx), it.comment || ''];

          for (const k of colKeys) {
            const td = document.createElement('td');
            const ent = entryMap.get(k);
            if (!ent) {
              td.className = 'config-cell-undef';
              td.textContent = '—';
            } else {
              td.appendChild(createValueCellContent(ent.value, ent.type));
              if (ent.comment) cmtParts.push(`${k}: ${ent.comment}`);
              searchTokens.push(`${k}=${formatValueText(ent.value)}`);
              td.addEventListener('dblclick', (e) => {
                e.stopPropagation();
                const detail = typeof ent.value === 'object' ? JSON.stringify(ent.value, null, 2) : String(ent.value);
                openCellModal(`⚙️ ${block.arrayPath}[${idx}].${k}`, detail);
              });
            }
            tr.appendChild(td);
          }

          const tdCmt = document.createElement('td');
          tdCmt.className = 'config-col-cmt';
          const rowCmt = cmtParts.join('\n');
          if (rowCmt) {
            const span = document.createElement('span');
            span.className = 'config-comment';
            span.textContent = rowCmt;
            tdCmt.appendChild(span);
            searchTokens.push(rowCmt);
          }
          tr.appendChild(tdCmt);

          tr.addEventListener('dblclick', () => {
            const headers = ['#', ...colKeys, 'Comment', 'Line'];
            const rowArr = [
              String(idx),
              ...colKeys.map(k => {
                const e = entryMap.get(k);
                if (!e) return '';
                return typeof e.value === 'object' ? JSON.stringify(e.value) : String(e.value);
              }),
              rowCmt,
              `L${it.line}`
            ];
            openRowModal(`⚙️ ${block.arrayPath}[${idx}]`, headers, rowArr);
          });

          tr._searchText = searchTokens.join('\n').toLowerCase();
          tbody.appendChild(tr);
          rowEntries.push(tr);
        });

        table.append(thead, tbody);
        wrap.appendChild(table);
        secBody.appendChild(wrap);
        secEl._rows = rowEntries;
        body.appendChild(secEl);
      }
    }

    if (!parsed.sections.length && !parsed.errors.length) {
      const empty = document.createElement('div');
      empty.className = 'config-empty';
      empty.textContent = '設定項目がありません';
      body.appendChild(empty);
    }

    expandAllBtn.onclick = () => {
      sectionNodes.forEach(s => s._setCollapsed(false));
    };
    collapseAllBtn.onclick = () => {
      sectionNodes.forEach(s => s._setCollapsed(true));
    };

    function applyConfigFilter(rawQuery) {
      const q = (rawQuery || '').trim();
      filterClearBtn.style.display = q ? 'inline-flex' : 'none';
      const emptyEl = body.querySelector('.config-filter-empty');
      if (emptyEl) emptyEl.remove();

      if (!q) {
        filterCountEl.textContent = '';
        sectionNodes.forEach(secEl => {
          secEl.style.display = '';
          (secEl._rows || []).forEach(tr => { tr.style.display = ''; });
        });
        return;
      }

      const needle = q.toLowerCase();
      let matchedRows = 0;
      let visibleSections = 0;

      sectionNodes.forEach(secEl => {
        const headerMatch = (secEl._searchHeader || '').includes(needle);
        const rows = secEl._rows || [];
        let anyRow = false;
        rows.forEach(tr => {
          const hit = headerMatch || (tr._searchText || '').includes(needle);
          tr.style.display = hit ? '' : 'none';
          if (hit) {
            anyRow = true;
            matchedRows++;
          }
        });
        const showSec = headerMatch || anyRow;
        secEl.style.display = showSec ? '' : 'none';
        if (showSec) {
          visibleSections++;
          secEl._setCollapsed(false);
        }
      });

      filterCountEl.textContent = visibleSections > 0
        ? `${matchedRows.toLocaleString()} 件一致`
        : '該当なし';
      if (!visibleSections) {
        const empty = document.createElement('div');
        empty.className = 'json-filter-empty config-filter-empty';
        empty.textContent = `「${q}」に一致する設定項目はありません`;
        body.appendChild(empty);
      }
    }

    let filterComposing = false;
    filterInput.addEventListener('compositionstart', () => { filterComposing = true; });
    filterInput.addEventListener('compositionend', (e) => {
      filterComposing = false;
      applyConfigFilter(e.target.value);
    });
    filterInput.addEventListener('input', (e) => {
      if (filterComposing || e.isComposing) return;
      applyConfigFilter(e.target.value);
    });
    filterInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (filterInput.value) {
          filterInput.value = '';
          applyConfigFilter('');
        } else {
          filterInput.blur();
        }
      }
    });
    filterClearBtn.onclick = () => {
      filterInput.value = '';
      applyConfigFilter('');
      filterInput.focus();
    };

    container.appendChild(body);
    return container;
  }

  function renderConfigView(text, ext, options = {}) {
    const label = ext.toUpperCase();
    const draw = () => {
      resetSubbarAll();
      state.csvPrintApi = null;
      addCompareAndRawMenuItems({
        isRaw: state.configRaw,
        onRedraw: options.onRedraw || (() => renderConfigView(text, ext, options))
      });

      if (state.configRaw) {
        el.currentTypeBadge.textContent = label;
        renderCodeView(text, ext, false);
        restoreOrMountCompareRightPane();
        return;
      }

      el.currentTypeBadge.textContent = label;
      const parsed = ext === 'ini'
        ? parseIniWithComments(text)
        : (ext === 'toml'
          ? parseTomlWithComments(text)
          : (ext === 'env'
            ? parseEnvWithComments(text)
            : (ext === 'properties' ? parsePropertiesWithComments(text) : parseYamlWithComments(text))));
      const wrap = buildConfigContainer(parsed);
      el.contentArea.innerHTML = '';
      el.contentArea.appendChild(wrap);
      if (state.splitCompare) wrapCompareWithRaw(text, ext);
      restoreOrMountCompareRightPane();
    };
    draw();
  }

  // --- DOM Viewer (HTML / XML) ---
  const HTML_VOID_ELEMENTS = new Set([
    'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
    'link', 'meta', 'param', 'source', 'track', 'wbr'
  ]);

  function escapeCssIdent(str) {
    if (window.CSS && typeof window.CSS.escape === 'function') {
      return window.CSS.escape(str);
    }
    return String(str).replace(/([^\w-])/g, '\\$1');
  }

  function escapeXmlAttrVal(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function escapeXmlTextVal(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function parseDomDocument(text, ext) {
    const isXml = ext === 'xml' || ext === 'xhtml' || ext === 'xsl' || ext === 'xslt';
    const src = String(text || '').replace(/^\uFEFF/, '');
    const parser = new DOMParser();

    let xmlDecl = '';
    if (isXml) {
      const m = src.match(/^\s*(<\?xml\b[\s\S]*?\?>)/i);
      if (m) xmlDecl = m[1];
    }

    let doc;
    let isFragment = false;
    let rootChildNodes;
    let queryRoot;
    let error = null;

    if (isXml) {
      doc = parser.parseFromString(src, 'application/xml');
      const errNode = doc.getElementsByTagName('parsererror')[0] || doc.querySelector('parsererror');
      if (errNode) {
        error = (errNode.textContent || 'XML パースエラー').replace(/\s+/g, ' ').trim();
      }
      rootChildNodes = Array.from(doc.childNodes);
      queryRoot = doc;
    } else {
      const hasDocShell = /^\s*(?:<!doctype\b|<html\b|<head\b|<body\b)/i.test(src);
      if (hasDocShell) {
        doc = parser.parseFromString(src, 'text/html');
        rootChildNodes = Array.from(doc.childNodes);
        queryRoot = doc;
      } else {
        isFragment = true;
        doc = document.implementation.createHTMLDocument('');
        const tpl = doc.createElement('template');
        tpl.innerHTML = src;
        rootChildNodes = Array.from(tpl.content.childNodes);
        queryRoot = tpl.content;
      }
    }

    const namespaces = new Map();
    const domNodeToItem = new Map();
    const stats = {
      elements: 0,
      attrs: 0,
      textNodes: 0,
      comments: 0,
      cdata: 0,
      maxDepth: 0,
      totalNodes: 0
    };
    let nextId = 1;

    function shouldKeepWhitespaceText(parentEl) {
      if (!parentEl) return false;
      const tag = (parentEl.localName || parentEl.tagName || '').toLowerCase();
      if (tag === 'pre' || tag === 'code' || tag === 'textarea' || tag === 'script' || tag === 'style') return true;
      if (parentEl.getAttribute && parentEl.getAttribute('xml:space') === 'preserve') return true;
      return false;
    }

    function getNodeTagName(node) {
      return isXml ? node.nodeName : node.nodeName.toLowerCase();
    }

    function buildChildPathSegments(rawChildren) {
      const elTotals = new Map();
      let commentTotal = 0;
      let textTotal = 0;
      const piTotals = new Map();

      for (let i = 0; i < rawChildren.length; i++) {
        const c = rawChildren[i];
        const nt = c.nodeType;
        if (nt === Node.ELEMENT_NODE) {
          const name = getNodeTagName(c);
          elTotals.set(name, (elTotals.get(name) || 0) + 1);
        } else if (nt === Node.COMMENT_NODE) {
          commentTotal++;
        } else if (nt === Node.TEXT_NODE || nt === Node.CDATA_SECTION_NODE) {
          textTotal++;
        } else if (nt === Node.PROCESSING_INSTRUCTION_NODE) {
          const target = c.target || '';
          piTotals.set(target, (piTotals.get(target) || 0) + 1);
        }
      }

      const elSeen = new Map();
      let commentSeen = 0;
      let textSeen = 0;
      const piSeen = new Map();
      const segMap = new Map();

      for (let i = 0; i < rawChildren.length; i++) {
        const c = rawChildren[i];
        const nt = c.nodeType;
        if (nt === Node.ELEMENT_NODE) {
          const name = getNodeTagName(c);
          const idx = (elSeen.get(name) || 0) + 1;
          elSeen.set(name, idx);
          const total = elTotals.get(name) || 1;
          const xpathSeg = total > 1 ? `${name}[${idx}]` : name;
          const escTag = escapeCssIdent(name);
          const idVal = c.getAttribute && c.getAttribute('id');
          let cssSeg;
          if (idVal && !/\s/.test(idVal)) {
            cssSeg = `${escTag}#${escapeCssIdent(idVal)}`;
          } else if (total > 1) {
            cssSeg = `${escTag}:nth-of-type(${idx})`;
          } else {
            cssSeg = escTag;
          }
          segMap.set(c, { cssSeg, xpathSeg });
        } else if (nt === Node.COMMENT_NODE) {
          commentSeen++;
          segMap.set(c, {
            cssSeg: '',
            xpathSeg: commentTotal > 1 ? `comment()[${commentSeen}]` : 'comment()'
          });
        } else if (nt === Node.TEXT_NODE || nt === Node.CDATA_SECTION_NODE) {
          textSeen++;
          segMap.set(c, {
            cssSeg: '',
            xpathSeg: textTotal > 1 ? `text()[${textSeen}]` : 'text()'
          });
        } else if (nt === Node.PROCESSING_INSTRUCTION_NODE) {
          const target = c.target || '';
          const idx = (piSeen.get(target) || 0) + 1;
          piSeen.set(target, idx);
          const total = piTotals.get(target) || 1;
          segMap.set(c, {
            cssSeg: '',
            xpathSeg: total > 1
              ? `processing-instruction('${target}')[${idx}]`
              : `processing-instruction('${target}')`
          });
        }
      }
      return segMap;
    }

    function convertNode(node, depth, parentCss, parentXPath, parentEl, segInfo) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        if (isXml && node.localName === 'parsererror' && error) return null;
        stats.elements++;
        stats.totalNodes++;
        if (depth > stats.maxDepth) stats.maxDepth = depth;

        const tagName = getNodeTagName(node);
        const colonIdx = tagName.indexOf(':');
        const prefix = colonIdx !== -1 ? tagName.slice(0, colonIdx) : (node.prefix || '');
        const localName = colonIdx !== -1 ? tagName.slice(colonIdx + 1) : (node.localName || tagName);

        const attrs = [];
        for (const a of Array.from(node.attributes || [])) {
          stats.attrs++;
          attrs.push({ name: a.name, value: a.value });
          if (a.name === 'xmlns' && !namespaces.has('')) {
            namespaces.set('', a.value);
          } else if (a.name.startsWith('xmlns:')) {
            const nsPrefix = a.name.slice(6);
            if (!namespaces.has(nsPrefix)) namespaces.set(nsPrefix, a.value);
          }
        }
        if (node.prefix && node.namespaceURI && !namespaces.has(node.prefix)) {
          namespaces.set(node.prefix, node.namespaceURI);
        }

        const segCss = segInfo ? segInfo.cssSeg : escapeCssIdent(tagName);
        const cssPath = parentCss ? `${parentCss} > ${segCss}` : segCss;
        const segXPath = segInfo ? segInfo.xpathSeg : tagName;
        const xpath = `${parentXPath}/${segXPath}`;

        const rawChildren = Array.from(node.childNodes || []);
        const childSegMap = rawChildren.length > 0 ? buildChildPathSegments(rawChildren) : null;
        const keepWs = shouldKeepWhitespaceText(node);
        const meaningfulRaw = rawChildren.filter(ch => {
          if (ch.nodeType === Node.TEXT_NODE) {
            return keepWs ? ch.nodeValue.length > 0 : ch.nodeValue.trim().length > 0;
          }
          return ch.nodeType === Node.ELEMENT_NODE
            || ch.nodeType === Node.COMMENT_NODE
            || ch.nodeType === Node.CDATA_SECTION_NODE
            || ch.nodeType === Node.PROCESSING_INSTRUCTION_NODE;
        });

        let inlineText = null;
        const children = [];
        if (meaningfulRaw.length === 1 && meaningfulRaw[0].nodeType === Node.TEXT_NODE) {
          const tVal = keepWs ? meaningfulRaw[0].nodeValue : meaningfulRaw[0].nodeValue.replace(/\s+/g, ' ').trim();
          if (tVal.length <= 140 && !tVal.includes('\n')) {
            inlineText = tVal;
            stats.textNodes++;
          } else {
            const childItem = convertNode(meaningfulRaw[0], depth + 1, cssPath, xpath, node, childSegMap ? childSegMap.get(meaningfulRaw[0]) : null);
            if (childItem) children.push(childItem);
          }
        } else {
          for (const ch of meaningfulRaw) {
            const childItem = convertNode(ch, depth + 1, cssPath, xpath, node, childSegMap ? childSegMap.get(ch) : null);
            if (childItem) children.push(childItem);
          }
        }

        const attrSearch = attrs.map(a => `${a.name}="${a.value.length > 200 ? a.value.slice(0, 200) : a.value}"`).join(' ');
        const item = {
          id: nextId++,
          kind: 'element',
          domNode: node,
          tagName,
          prefix,
          localName,
          namespaceURI: node.namespaceURI || '',
          attrs,
          inlineText,
          text: inlineText !== null ? inlineText : null,
          children,
          depth,
          cssPath,
          xpath,
          isVoid: !isXml && HTML_VOID_ELEMENTS.has(tagName.toLowerCase()),
          searchText: `${tagName} ${attrSearch} ${inlineText || ''} ${cssPath} ${xpath}`.toLowerCase()
        };
        domNodeToItem.set(node, item);
        if (inlineText !== null && meaningfulRaw[0]) {
          domNodeToItem.set(meaningfulRaw[0], item);
        }
        return item;
      }

      if (node.nodeType === Node.TEXT_NODE) {
        const keepWs = shouldKeepWhitespaceText(parentEl);
        const val = keepWs ? node.nodeValue : node.nodeValue.trim();
        if (!val) return null;
        stats.textNodes++;
        stats.totalNodes++;
        if (depth > stats.maxDepth) stats.maxDepth = depth;
        const xpath = `${parentXPath}/${segInfo ? segInfo.xpathSeg : 'text()'}`;
        const item = {
          id: nextId++,
          kind: 'text',
          domNode: node,
          text: val,
          children: [],
          depth,
          cssPath: parentCss || '',
          xpath,
          searchText: `${val} ${xpath}`.toLowerCase()
        };
        domNodeToItem.set(node, item);
        return item;
      }

      if (node.nodeType === Node.COMMENT_NODE) {
        stats.comments++;
        stats.totalNodes++;
        if (depth > stats.maxDepth) stats.maxDepth = depth;
        const val = node.nodeValue || '';
        const xpath = `${parentXPath}/${segInfo ? segInfo.xpathSeg : 'comment()'}`;
        const item = {
          id: nextId++,
          kind: 'comment',
          domNode: node,
          text: val,
          children: [],
          depth,
          cssPath: parentCss || '',
          xpath,
          searchText: `${val} ${xpath}`.toLowerCase()
        };
        domNodeToItem.set(node, item);
        return item;
      }

      if (node.nodeType === Node.CDATA_SECTION_NODE) {
        stats.cdata++;
        stats.totalNodes++;
        if (depth > stats.maxDepth) stats.maxDepth = depth;
        const val = node.nodeValue || '';
        const xpath = `${parentXPath}/${segInfo ? segInfo.xpathSeg : 'text()'}`;
        const item = {
          id: nextId++,
          kind: 'cdata',
          domNode: node,
          text: val,
          children: [],
          depth,
          cssPath: parentCss || '',
          xpath,
          searchText: `${val} ${xpath}`.toLowerCase()
        };
        domNodeToItem.set(node, item);
        return item;
      }

      if (node.nodeType === Node.PROCESSING_INSTRUCTION_NODE) {
        stats.totalNodes++;
        if (depth > stats.maxDepth) stats.maxDepth = depth;
        const target = node.target || '';
        const data = node.data || '';
        const xpath = `${parentXPath}/${segInfo ? segInfo.xpathSeg : `processing-instruction('${target}')`}`;
        const item = {
          id: nextId++,
          kind: 'pi',
          domNode: node,
          target,
          text: data,
          children: [],
          depth,
          cssPath: parentCss || '',
          xpath,
          searchText: `${target} ${data} ${xpath}`.toLowerCase()
        };
        domNodeToItem.set(node, item);
        return item;
      }

      if (node.nodeType === Node.DOCUMENT_TYPE_NODE) {
        stats.totalNodes++;
        const parts = [node.name || 'html'];
        if (node.publicId) parts.push(`PUBLIC "${node.publicId}"`);
        if (node.systemId) parts.push(`${node.publicId ? '' : 'SYSTEM '}"${node.systemId}"`);
        const textVal = `<!DOCTYPE ${parts.join(' ')}>`;
        const item = {
          id: nextId++,
          kind: 'doctype',
          domNode: node,
          text: textVal,
          children: [],
          depth,
          cssPath: '',
          xpath: '/',
          searchText: textVal.toLowerCase()
        };
        domNodeToItem.set(node, item);
        return item;
      }

      return null;
    }

    const roots = [];
    if (xmlDecl) {
      stats.totalNodes++;
      roots.push({
        id: nextId++,
        kind: 'xmldecl',
        domNode: null,
        text: xmlDecl,
        children: [],
        depth: 0,
        cssPath: '',
        xpath: '/',
        searchText: xmlDecl.toLowerCase()
      });
    }

    const rootParentEl = isFragment ? queryRoot : doc;
    const rootSegMap = rootChildNodes.length > 0 ? buildChildPathSegments(rootChildNodes) : null;
    for (const ch of rootChildNodes) {
      const converted = convertNode(ch, 0, '', '', rootParentEl, rootSegMap ? rootSegMap.get(ch) : null);
      if (converted) roots.push(converted);
    }

    const nsResolver = (prefix) => {
      if (namespaces.has(prefix)) return namespaces.get(prefix);
      if (prefix === 'xml') return 'http://www.w3.org/XML/1998/namespace';
      if (prefix === 'xmlns') return 'http://www.w3.org/2000/xmlns/';
      return null;
    };

    return {
      isXml,
      ext,
      isFragment,
      doc,
      queryRoot,
      roots,
      namespaces,
      nsResolver,
      domNodeToItem,
      stats,
      error
    };
  }

  function getDomItemText(item) {
    if (!item) return '';
    if (item.kind !== 'element') return item.text || '';
    if (item.inlineText !== null) return item.inlineText;
    if (item.text !== null && item.text !== undefined) return item.text;
    return (item.domNode && item.domNode.textContent) || '';
  }

  function formatDomItemPretty(item, isXml, indent = 0, limits = null) {
    const pad = '  '.repeat(indent);
    if (!item) return '';
    if (limits) {
      if (limits.truncated || limits.nodes >= limits.maxNodes || limits.chars >= limits.maxChars) {
        limits.truncated = true;
        return '';
      }
      limits.nodes++;
    }
    const emit = (s) => {
      if (limits) {
        if (limits.chars + s.length > limits.maxChars) {
          const remain = Math.max(0, limits.maxChars - limits.chars);
          limits.chars = limits.maxChars;
          limits.truncated = true;
          return s.slice(0, remain);
        }
        limits.chars += s.length;
      }
      return s;
    };
    if (item.kind === 'xmldecl' || item.kind === 'doctype') return emit(`${pad}${item.text}`);
    if (item.kind === 'pi') return emit(`${pad}<?${item.target}${item.text ? ' ' + item.text : ''}?>`);
    if (item.kind === 'comment') return emit(`${pad}<!--${item.text}-->`);
    if (item.kind === 'cdata') return emit(`${pad}<![CDATA[${item.text}]]>`);
    if (item.kind === 'text') return emit(`${pad}${isXml ? escapeXmlTextVal(item.text) : item.text}`);
    if (item.kind === 'element') {
      const attrStr = item.attrs.length
        ? ' ' + item.attrs.map(a => `${a.name}="${escapeXmlAttrVal(a.value)}"`).join(' ')
        : '';
      if (item.isVoid) return emit(`${pad}<${item.tagName}${attrStr}>`);
      if (item.inlineText !== null) {
        const bodyTxt = isXml ? escapeXmlTextVal(item.inlineText) : item.inlineText;
        return emit(`${pad}<${item.tagName}${attrStr}>${bodyTxt}</${item.tagName}>`);
      }
      if (!item.children.length) {
        return emit(isXml
          ? `${pad}<${item.tagName}${attrStr} />`
          : `${pad}<${item.tagName}${attrStr}></${item.tagName}>`);
      }
      const openLine = emit(`${pad}<${item.tagName}${attrStr}>`);
      if (limits && limits.truncated) return openLine;
      const childLines = [];
      for (let i = 0; i < item.children.length; i++) {
        const part = formatDomItemPretty(item.children[i], isXml, indent + 1, limits);
        if (part) childLines.push(part);
        if (limits && limits.truncated) break;
      }
      if (limits && limits.truncated) {
        return childLines.length ? `${openLine}\n${childLines.join('\n')}` : openLine;
      }
      const inner = childLines.join('\n');
      return `${openLine}\n${inner}\n${emit(`${pad}</${item.tagName}>`)}`;
    }
    return '';
  }

  function formatDomItemPrettyPreview(item, isXml, maxChars = 40000, maxNodes = 600) {
    const limits = { maxChars, maxNodes, chars: 0, nodes: 0, truncated: false };
    const text = formatDomItemPretty(item, isXml, 0, limits);
    return { text, truncated: limits.truncated };
  }

  function buildDomContainer(parsed, options = {}) {
    const isRightPane = !!options.isRightPane;
    const container = document.createElement('div');
    container.className = 'dom-container';

    let searchMode = 'text'; // 'text' | 'css' | 'xpath'
    let showComments = true;
    let compactAttrs = false;
    let inspectorOpen = !isRightPane && !options.initialInspectorClosed;
    let selectedItem = null;
    let selectedRowEl = null;

    if (!inspectorOpen) container.classList.add('hide-inspector');

    const toolbar = document.createElement('div');
    toolbar.className = 'dom-toolbar';
    const leftGroup = document.createElement('div');
    leftGroup.className = 'dom-toolbar-group';

    const modeToggle = document.createElement('div');
    modeToggle.className = 'json-view-toggle dom-search-mode';
    const modeBtns = {};
    [
      { id: 'text', label: 'テキスト', placeholder: 'タグ・属性・テキストを検索...' },
      { id: 'css', label: 'CSS', placeholder: 'CSSセレクタ (例: .card > p, [id])' },
      { id: 'xpath', label: 'XPath', placeholder: 'XPath (例: //format[@editableByAI="true"])' }
    ].forEach(m => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = m.label;
      b.title = `${m.label}モードで検索`;
      if (m.id === searchMode) b.classList.add('active');
      b.onclick = () => {
        if (searchMode === m.id) return;
        searchMode = m.id;
        Object.entries(modeBtns).forEach(([k, btn]) => btn.classList.toggle('active', k === searchMode));
        filterInput.placeholder = m.placeholder;
        applyDomFilter(filterInput.value);
      };
      modeBtns[m.id] = b;
      modeToggle.appendChild(b);
    });

    const filterWrap = document.createElement('div');
    filterWrap.className = 'json-filter-wrap';
    const filterInput = document.createElement('input');
    filterInput.type = 'text';
    filterInput.className = 'search-input json-filter-input dom-filter-input';
    filterInput.placeholder = 'タグ・属性・テキストを検索...';
    const filterClearBtn = document.createElement('button');
    filterClearBtn.type = 'button';
    filterClearBtn.className = 'json-filter-clear';
    filterClearBtn.textContent = '✕';
    filterClearBtn.title = '検索をクリア';
    filterWrap.append(filterInput, filterClearBtn);

    const filterCountEl = document.createElement('span');
    filterCountEl.className = 'json-filter-count';

    const expandAllBtn = document.createElement('button');
    expandAllBtn.type = 'button';
    expandAllBtn.textContent = 'すべて展開';
    expandAllBtn.title = 'すべてのノードを展開';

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
    [1, 2, 3, 4].forEach(d => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = String(d);
      b.title = `深さ ${d} まで展開`;
      b.onclick = () => setTreeDepth(d);
      depthGroup.appendChild(b);
    });

    const commentBtn = document.createElement('button');
    commentBtn.type = 'button';
    commentBtn.className = 'active';
    commentBtn.textContent = '💬 コメント';
    commentBtn.title = 'コメントノードの表示/非表示';
    commentBtn.onclick = () => {
      showComments = !showComments;
      commentBtn.classList.toggle('active', showComments);
      container.classList.toggle('hide-comments', !showComments);
    };

    const attrBtn = document.createElement('button');
    attrBtn.type = 'button';
    attrBtn.textContent = '🏷️ 属性省略';
    attrBtn.title = 'ツリー上の属性を件数バッジに折りたたむ';
    attrBtn.onclick = () => {
      compactAttrs = !compactAttrs;
      attrBtn.classList.toggle('active', compactAttrs);
      container.classList.toggle('compact-attrs', compactAttrs);
    };

    let inspectorBtn = null;
    if (!isRightPane) {
      inspectorBtn = document.createElement('button');
      inspectorBtn.type = 'button';
      inspectorBtn.className = inspectorOpen ? 'active' : '';
      inspectorBtn.textContent = '🔍 詳細パネル';
      inspectorBtn.title = '右側のノード詳細パネルを開閉';
      inspectorBtn.onclick = () => {
        setInspectorOpen(!inspectorOpen);
      };
    }

    function setInspectorOpen(next) {
      inspectorOpen = !isRightPane && !!next;
      if (inspectorBtn) inspectorBtn.classList.toggle('active', inspectorOpen);
      container.classList.toggle('hide-inspector', !inspectorOpen);
    }
    container._setInspectorOpen = setInspectorOpen;

    const copyPrettyBtn = document.createElement('button');
    copyPrettyBtn.type = 'button';
    copyPrettyBtn.textContent = '📋 整形コピー';
    copyPrettyBtn.title = `整形済み${parsed.isXml ? 'XML' : 'HTML'}をクリップボードにコピー`;
    copyPrettyBtn.onclick = () => {
      const pretty = parsed.roots.map(r => formatDomItemPretty(r, parsed.isXml, 0)).join('\n');
      copyTextWithBtnFeedback(pretty, copyPrettyBtn, '✅ コピー済み');
    };

    leftGroup.append(modeToggle, filterWrap, filterCountEl, expandAllBtn, collapseAllBtn, depthGroup, commentBtn, attrBtn);
    if (inspectorBtn) leftGroup.appendChild(inspectorBtn);
    leftGroup.appendChild(copyPrettyBtn);

    const statsParts = [
      `${parsed.stats.elements.toLocaleString()} 要素`,
      `${parsed.stats.attrs.toLocaleString()} 属性`
    ];
    if (parsed.stats.comments > 0) statsParts.push(`${parsed.stats.comments.toLocaleString()} コメント`);
    if (parsed.stats.cdata > 0) statsParts.push(`${parsed.stats.cdata.toLocaleString()} CDATA`);
    if (parsed.error) statsParts.push('⚠️ パースエラー');
    const statsEl = document.createElement('span');
    statsEl.className = 'dom-stats';
    statsEl.textContent = statsParts.join(' / ');
    toolbar.append(leftGroup, statsEl);
    container.appendChild(toolbar);

    if (parsed.error) {
      const errBanner = document.createElement('div');
      errBanner.className = 'config-error-banner';
      const errTitle = document.createElement('div');
      errTitle.className = 'config-error-title';
      errTitle.textContent = '⚠️ XMLパースエラーが検出されました（パースできた部分までを表示しています）';
      const errMsg = document.createElement('div');
      errMsg.style.fontFamily = 'Consolas, "Cascadia Code", monospace';
      errMsg.style.fontSize = '12px';
      errMsg.textContent = parsed.error;
      errBanner.append(errTitle, errMsg);
      container.appendChild(errBanner);
    }

    // Path bar (CSS Selector + XPath)
    const pathBar = document.createElement('div');
    pathBar.className = 'dom-path-bar';
    const cssPathWrap = document.createElement('div');
    cssPathWrap.className = 'dom-path-item';
    const cssLbl = document.createElement('span');
    cssLbl.className = 'json-path-label';
    cssLbl.textContent = 'CSS:';
    const cssVal = document.createElement('span');
    cssVal.className = 'json-path-val';
    cssVal.textContent = '—';
    cssVal.title = 'クリックでCSSセレクタをコピー';
    cssVal.onclick = () => {
      const p = cssVal.dataset.path;
      if (!p || !navigator.clipboard) return;
      navigator.clipboard.writeText(p).then(() => {
        cssVal.textContent = `${p}  (コピー済み)`;
        setTimeout(() => { if (cssVal.isConnected) cssVal.textContent = cssVal.dataset.path || '—'; }, 1200);
      }).catch(() => {});
    };
    cssPathWrap.append(cssLbl, cssVal);

    const xpathWrap = document.createElement('div');
    xpathWrap.className = 'dom-path-item';
    const xpathLbl = document.createElement('span');
    xpathLbl.className = 'json-path-label';
    xpathLbl.textContent = 'XPath:';
    const xpathVal = document.createElement('span');
    xpathVal.className = 'json-path-val';
    xpathVal.textContent = '—';
    xpathVal.title = 'クリックでXPathをコピー';
    xpathVal.onclick = () => {
      const p = xpathVal.dataset.path;
      if (!p || !navigator.clipboard) return;
      navigator.clipboard.writeText(p).then(() => {
        xpathVal.textContent = `${p}  (コピー済み)`;
        setTimeout(() => { if (xpathVal.isConnected) xpathVal.textContent = xpathVal.dataset.path || '—'; }, 1200);
      }).catch(() => {});
    };
    xpathWrap.append(xpathLbl, xpathVal);
    pathBar.append(cssPathWrap, xpathWrap);
    container.appendChild(pathBar);

    function updatePathBar(item) {
      const cssStr = item && item.cssPath ? item.cssPath : '';
      const xpStr = item && item.xpath ? item.xpath : '';
      cssVal.dataset.path = cssStr;
      cssVal.textContent = cssStr || '—';
      xpathVal.dataset.path = xpStr;
      xpathVal.textContent = xpStr || '—';
    }

    // Workspace (Tree Pane + Resizer + Toggleable Inspector Panel)
    const workspace = document.createElement('div');
    workspace.className = 'dom-workspace';

    const treePane = document.createElement('div');
    treePane.className = 'dom-tree-pane';

    const inspectorResizer = document.createElement('div');
    inspectorResizer.className = 'dom-inspector-resizer';
    inspectorResizer.title = 'ドラッグして詳細パネルの幅を調整';

    const inspector = document.createElement('div');
    inspector.className = 'dom-inspector';
    const savedInspW = storage.getNum('mv_dom_inspector_width');
    if (savedInspW && savedInspW >= 220 && savedInspW <= 680) {
      inspector.style.width = `${savedInspW}px`;
    }

    const inspHeader = document.createElement('div');
    inspHeader.className = 'dom-inspector-header';
    const inspTitle = document.createElement('div');
    inspTitle.className = 'dom-inspector-title';
    const inspKindBadge = document.createElement('span');
    inspKindBadge.className = 'dom-kind-badge';
    inspKindBadge.textContent = 'DOM';
    const inspName = document.createElement('span');
    inspName.className = 'dom-inspector-name';
    inspName.textContent = 'ノード詳細';
    inspTitle.append(inspKindBadge, inspName);
    const inspCloseBtn = document.createElement('button');
    inspCloseBtn.type = 'button';
    inspCloseBtn.className = 'dom-inspector-close';
    inspCloseBtn.textContent = '✕';
    inspCloseBtn.title = '詳細パネルを閉じる';
    inspCloseBtn.onclick = () => {
      inspectorOpen = false;
      if (inspectorBtn) inspectorBtn.classList.remove('active');
      container.classList.add('hide-inspector');
    };
    inspHeader.append(inspTitle, inspCloseBtn);

    const inspBody = document.createElement('div');
    inspBody.className = 'dom-inspector-body';
    inspBody.innerHTML = '<div class="dom-inspector-empty">ツリー内のノードをクリックすると詳細が表示されます</div>';
    inspector.append(inspHeader, inspBody);

    // Inspector width drag resize
    let inspDragging = false;
    inspectorResizer.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      inspDragging = true;
      inspectorResizer.classList.add('dragging');
      document.body.style.cursor = 'col-resize';
      inspectorResizer.setPointerCapture(e.pointerId);
    });
    inspectorResizer.addEventListener('pointermove', (e) => {
      if (!inspDragging) return;
      const rect = workspace.getBoundingClientRect();
      const maxW = Math.min(680, Math.max(240, rect.width - 240));
      const nextW = Math.max(220, Math.min(maxW, Math.round(rect.right - e.clientX)));
      inspector.style.width = `${nextW}px`;
    });
    const endInspResize = (e) => {
      if (!inspDragging) return;
      inspDragging = false;
      inspectorResizer.classList.remove('dragging');
      document.body.style.cursor = '';
      try { inspectorResizer.releasePointerCapture(e.pointerId); } catch (_) {}
      const curW = Math.round(inspector.getBoundingClientRect().width);
      if (curW >= 220 && curW <= 680) storage.set('mv_dom_inspector_width', curW);
    };
    inspectorResizer.addEventListener('pointerup', endInspResize);
    inspectorResizer.addEventListener('pointercancel', endInspResize);

    const KIND_LABELS = {
      element: 'ELEMENT',
      text: 'TEXT',
      comment: 'COMMENT',
      cdata: 'CDATA',
      pi: 'PI',
      doctype: 'DOCTYPE',
      xmldecl: 'XML'
    };

    function renderInspector(item) {
      if (!item) {
        inspKindBadge.className = 'dom-kind-badge';
        inspKindBadge.textContent = 'DOM';
        inspName.textContent = 'ノード詳細';
        inspBody.innerHTML = '<div class="dom-inspector-empty">ツリー内のノードをクリックすると詳細が表示されます</div>';
        return;
      }

      inspKindBadge.className = `dom-kind-badge kind-${item.kind}`;
      inspKindBadge.textContent = KIND_LABELS[item.kind] || item.kind.toUpperCase();
      inspName.textContent = item.kind === 'element'
        ? `<${item.tagName}>`
        : (item.kind === 'pi' ? `<?${item.target}?>` : (KIND_LABELS[item.kind] || item.kind));
      inspBody.innerHTML = '';

      // 1. Meta section
      const metaSec = document.createElement('div');
      metaSec.className = 'dom-insp-sec';
      const metaHead = document.createElement('div');
      metaHead.className = 'dom-insp-sec-head';
      const metaTitle = document.createElement('span');
      metaTitle.className = 'dom-insp-sec-title';
      metaTitle.textContent = '基本情報';
      metaHead.appendChild(metaTitle);
      const dl = document.createElement('dl');
      dl.className = 'dom-insp-meta';
      const addMeta = (k, v) => {
        const dt = document.createElement('dt');
        dt.textContent = k;
        const dd = document.createElement('dd');
        dd.textContent = v;
        dl.append(dt, dd);
      };
      addMeta('種別', KIND_LABELS[item.kind] || item.kind);
      if (item.kind === 'element') {
        addMeta('タグ名', item.tagName);
        if (item.namespaceURI) addMeta('名前空間', item.namespaceURI);
        const childElCount = item.children.filter(c => c.kind === 'element').length;
        addMeta('子ノード', `${item.children.length} 件（要素 ${childElCount}）`);
        addMeta('属性数', `${item.attrs.length} 件`);
      } else if (item.kind === 'pi') {
        addMeta('ターゲット', item.target);
      }
      addMeta('深さ', `${item.depth}`);
      metaSec.append(metaHead, dl);
      inspBody.appendChild(metaSec);

      // 2. Paths section
      if (item.cssPath || item.xpath) {
        const pathSec = document.createElement('div');
        pathSec.className = 'dom-insp-sec';
        const pathHead = document.createElement('div');
        pathHead.className = 'dom-insp-sec-head';
        const pathTitle = document.createElement('span');
        pathTitle.className = 'dom-insp-sec-title';
        pathTitle.textContent = 'パス';
        pathHead.appendChild(pathTitle);
        pathSec.appendChild(pathHead);

        const addPathRow = (lbl, val) => {
          if (!val) return;
          const row = document.createElement('div');
          row.className = 'dom-insp-path-row';
          const sLbl = document.createElement('span');
          sLbl.className = 'dom-insp-path-lbl';
          sLbl.textContent = lbl;
          const code = document.createElement('code');
          code.className = 'dom-insp-path-code';
          code.textContent = val;
          code.title = val;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'json-act-btn';
          btn.textContent = 'コピー';
          btn.onclick = () => copyTextWithBtnFeedback(val, btn);
          row.append(sLbl, code, btn);
          pathSec.appendChild(row);
        };
        addPathRow('CSS', item.cssPath);
        addPathRow('XPath', item.xpath);
        inspBody.appendChild(pathSec);
      }

      // 3. Attributes section (elements only)
      if (item.kind === 'element') {
        const attrSec = document.createElement('div');
        attrSec.className = 'dom-insp-sec';
        const attrHead = document.createElement('div');
        attrHead.className = 'dom-insp-sec-head';
        const attrTitle = document.createElement('span');
        attrTitle.className = 'dom-insp-sec-title';
        attrTitle.textContent = `属性 (${item.attrs.length})`;
        attrHead.appendChild(attrTitle);
        attrSec.appendChild(attrHead);

        if (!item.attrs.length) {
          const empty = document.createElement('div');
          empty.className = 'dom-inspector-empty-sm';
          empty.textContent = '属性はありません';
          attrSec.appendChild(empty);
        } else {
          const tbl = document.createElement('table');
          tbl.className = 'dom-insp-attr-table';
          const tb = document.createElement('tbody');
          for (const a of item.attrs) {
            const tr = document.createElement('tr');
            const tdK = document.createElement('td');
            tdK.className = 'dom-insp-attr-k';
            tdK.textContent = a.name;
            const tdV = document.createElement('td');
            tdV.className = 'dom-insp-attr-v';
            tdV.textContent = a.value;
            const tdAct = document.createElement('td');
            tdAct.className = 'dom-insp-attr-act';
            const cBtn = document.createElement('button');
            cBtn.type = 'button';
            cBtn.className = 'json-act-btn';
            cBtn.textContent = '値';
            cBtn.title = `属性値 "${a.name}" をコピー`;
            cBtn.onclick = () => copyTextWithBtnFeedback(a.value, cBtn);
            tdAct.appendChild(cBtn);
            tr.append(tdK, tdV, tdAct);
            tb.appendChild(tr);
          }
          tbl.appendChild(tb);
          attrSec.appendChild(tbl);
        }
        inspBody.appendChild(attrSec);
      }

      // 4. Text / Value content
      const rawItemText = getDomItemText(item);
      const textVal = rawItemText.trim();
      if (textVal && item.kind !== 'doctype' && item.kind !== 'xmldecl') {
        const TEXT_PREVIEW_LIMIT = 30000;
        const isTextLong = rawItemText.length > TEXT_PREVIEW_LIMIT;
        const txtSec = document.createElement('div');
        txtSec.className = 'dom-insp-sec';
        const txtHead = document.createElement('div');
        txtHead.className = 'dom-insp-sec-head';
        const txtTitle = document.createElement('span');
        txtTitle.className = 'dom-insp-sec-title';
        txtTitle.textContent = item.kind === 'element' ? 'テキスト内容' : '内容';
        const txtCopy = document.createElement('button');
        txtCopy.type = 'button';
        txtCopy.className = 'json-act-btn';
        txtCopy.textContent = 'コピー';
        txtCopy.onclick = () => copyTextWithBtnFeedback(rawItemText, txtCopy);
        txtHead.append(txtTitle, txtCopy);
        const pre = document.createElement('pre');
        pre.className = 'dom-insp-pre';
        if (isTextLong) {
          pre.textContent = `${rawItemText.slice(0, TEXT_PREVIEW_LIMIT)}\n\n… (省略: 全 ${rawItemText.length.toLocaleString()} 文字中 先頭 ${TEXT_PREVIEW_LIMIT.toLocaleString()} 文字を表示)`;
          const showAllBtn = document.createElement('button');
          showAllBtn.type = 'button';
          showAllBtn.className = 'json-act-btn';
          showAllBtn.textContent = '全文表示';
          showAllBtn.onclick = () => {
            pre.textContent = rawItemText;
            showAllBtn.remove();
          };
          txtHead.insertBefore(showAllBtn, txtCopy);
        } else {
          pre.textContent = rawItemText;
        }
        txtSec.append(txtHead, pre);
        inspBody.appendChild(txtSec);
      }

      // 5. Formatted Source (outerHTML / outerXML)
      const srcPreview = formatDomItemPrettyPreview(item, parsed.isXml, 40000, 600);
      if (srcPreview.text) {
        const srcSec = document.createElement('div');
        srcSec.className = 'dom-insp-sec';
        const srcHead = document.createElement('div');
        srcHead.className = 'dom-insp-sec-head';
        const srcTitle = document.createElement('span');
        srcTitle.className = 'dom-insp-sec-title';
        srcTitle.textContent = parsed.isXml ? 'outerXML' : 'outerHTML';
        const srcCopy = document.createElement('button');
        srcCopy.type = 'button';
        srcCopy.className = 'json-act-btn';
        srcCopy.textContent = 'コピー';
        srcCopy.onclick = () => copyTextWithBtnFeedback(formatDomItemPretty(item, parsed.isXml, 0), srcCopy);
        srcHead.append(srcTitle, srcCopy);
        const pre = document.createElement('pre');
        pre.className = 'dom-insp-pre dom-insp-src';
        if (srcPreview.truncated) {
          pre.textContent = `${srcPreview.text}\n<!-- … (サイズが大きいため先頭部分のみ表示しています。全文は右上の「コピー」から取得できます) -->`;
        } else {
          pre.textContent = srcPreview.text;
        }
        srcSec.append(srcHead, pre);
        inspBody.appendChild(srcSec);
      }
    }

    function selectDomItem(item, rowEl) {
      if (selectedRowEl && selectedRowEl !== rowEl) {
        selectedRowEl.classList.remove('selected');
      }
      selectedItem = item;
      selectedRowEl = rowEl || null;
      if (selectedRowEl) selectedRowEl.classList.add('selected');
      updatePathBar(item);
      if (!isRightPane) renderInspector(item);
    }

    const itemToNodeEl = new Map();

    function buildAttrInlineHtml(attrs) {
      if (!attrs.length) return '';
      const fullHtml = attrs.map(a => {
        let valCls = 'dom-attr-val';
        if (a.name === 'id') valCls = 'dom-attr-id';
        else if (a.name === 'class') valCls = 'dom-attr-class';
        const displayVal = a.value.length > 80 ? `${a.value.slice(0, 80)}…` : a.value;
        return ` <span class="dom-attr-name">${escapeHtml(a.name)}</span><span class="dom-punct">=</span><span class="${valCls}">"${escapeHtml(displayVal)}"</span>`;
      }).join('');
      const titleSummary = attrs.slice(0, 20).map(a => `${a.name}="${a.value.length > 120 ? a.value.slice(0, 120) + '…' : a.value}"`).join(' ');
      const compactHtml = `<span class="dom-attrs-compact" title="${escapeHtml(titleSummary)}">${attrs.length}属性</span>`;
      return `<span class="dom-attrs-full">${fullHtml}</span>${compactHtml}`;
    }

    function formatTagNameHtml(item) {
      if (item.prefix) {
        return `<span class="dom-ns">${escapeHtml(item.prefix)}</span><span class="dom-punct">:</span><span class="dom-tag">${escapeHtml(item.localName)}</span>`;
      }
      return `<span class="dom-tag">${escapeHtml(item.tagName)}</span>`;
    }

    function createRowActions(item) {
      const actions = document.createElement('span');
      actions.className = 'json-row-actions dom-row-actions';
      if (item.cssPath) {
        const cssBtn = document.createElement('button');
        cssBtn.type = 'button';
        cssBtn.className = 'json-act-btn';
        cssBtn.textContent = 'CSS';
        cssBtn.title = `CSSセレクタをコピー (${item.cssPath})`;
        cssBtn.onclick = (e) => { e.stopPropagation(); copyTextWithBtnFeedback(item.cssPath, cssBtn); };
        actions.appendChild(cssBtn);
      }
      if (item.xpath) {
        const xpBtn = document.createElement('button');
        xpBtn.type = 'button';
        xpBtn.className = 'json-act-btn';
        xpBtn.textContent = 'XPath';
        xpBtn.title = `XPathをコピー (${item.xpath})`;
        xpBtn.onclick = (e) => { e.stopPropagation(); copyTextWithBtnFeedback(item.xpath, xpBtn); };
        actions.appendChild(xpBtn);
      }
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'json-act-btn';
      copyBtn.textContent = 'コピー';
      copyBtn.title = 'このノードのソースをコピー';
      copyBtn.onclick = (e) => {
        e.stopPropagation();
        copyTextWithBtnFeedback(formatDomItemPretty(item, parsed.isXml, 0), copyBtn);
      };
      actions.appendChild(copyBtn);
      return actions;
    }

    function attachClampedText(mainEl, text, clsName, prefixHtml = '', suffixHtml = '') {
      const PREVIEW_LIMIT = 1500;
      const isLong = text.length > 160 || text.includes('\n');
      const isHuge = text.length > PREVIEW_LIMIT;
      const initialText = isHuge ? `${text.slice(0, PREVIEW_LIMIT)}… (全 ${text.length.toLocaleString()} 文字)` : text;
      mainEl.innerHTML = `${prefixHtml}<span class="${clsName}${isLong ? ' dom-str-clamped' : ''}">${escapeHtml(initialText)}</span>${suffixHtml}`;
      if (isLong) {
        const target = mainEl.querySelector(`.${clsName}`);
        const moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'json-str-toggle';
        moreBtn.textContent = '全文';
        let fullLoaded = !isHuge;
        moreBtn.onclick = (e) => {
          e.stopPropagation();
          if (!fullLoaded) {
            target.textContent = text;
            fullLoaded = true;
          }
          const clamped = target.classList.toggle('dom-str-clamped');
          moreBtn.textContent = clamped ? '全文' : '折りたたむ';
        };
        mainEl.appendChild(moreBtn);
      }
    }

    function buildDomNodeEl(item) {
      const nodeEl = document.createElement('div');
      nodeEl.className = `dom-node dom-node-${item.kind}`;
      nodeEl._item = item;
      nodeEl._depth = item.depth;
      itemToNodeEl.set(item, nodeEl);

      const row = document.createElement('div');
      row.className = 'dom-row';
      row.addEventListener('mouseenter', (e) => {
        e.stopPropagation();
        updatePathBar(item);
      });
      row.addEventListener('click', (e) => {
        e.stopPropagation();
        selectDomItem(item, row);
      });

      const actions = createRowActions(item);
      const isExpandable = item.kind === 'element' && item.children.length > 0;

      if (!isExpandable) {
        const spacer = document.createElement('span');
        spacer.className = 'json-leaf-spacer';
        const main = document.createElement('span');
        main.className = 'json-row-main';

        if (item.kind === 'element') {
          const tagHtml = formatTagNameHtml(item);
          const attrHtml = buildAttrInlineHtml(item.attrs);
          if (item.isVoid) {
            main.innerHTML = `<span class="dom-punct">&lt;</span>${tagHtml}${attrHtml}<span class="dom-punct">&gt;</span>`;
          } else if (item.inlineText !== null) {
            main.innerHTML = `<span class="dom-punct">&lt;</span>${tagHtml}${attrHtml}<span class="dom-punct">&gt;</span><span class="dom-text-inline">${escapeHtml(item.inlineText)}</span><span class="dom-punct">&lt;/</span>${tagHtml}<span class="dom-punct">&gt;</span>`;
          } else if (parsed.isXml) {
            main.innerHTML = `<span class="dom-punct">&lt;</span>${tagHtml}${attrHtml}<span class="dom-punct"> /&gt;</span>`;
          } else {
            main.innerHTML = `<span class="dom-punct">&lt;</span>${tagHtml}${attrHtml}<span class="dom-punct">&gt;&lt;/</span>${tagHtml}<span class="dom-punct">&gt;</span>`;
          }
        } else if (item.kind === 'text') {
          attachClampedText(main, item.text, 'dom-text');
        } else if (item.kind === 'comment') {
          attachClampedText(main, `<!--${item.text}-->`, 'dom-comment');
        } else if (item.kind === 'cdata') {
          attachClampedText(main, item.text, 'dom-cdata', '<span class="dom-cdata-badge">CDATA</span> ');
        } else if (item.kind === 'pi') {
          main.innerHTML = `<span class="dom-pi">&lt;?${escapeHtml(item.target)}${item.text ? ' ' + escapeHtml(item.text) : ''}?&gt;</span>`;
        } else {
          main.innerHTML = `<span class="dom-doctype">${escapeHtml(item.text)}</span>`;
        }

        row.addEventListener('dblclick', (e) => {
          e.stopPropagation();
          if (isRightPane || !inspectorOpen) {
            const title = item.kind === 'element' ? `🧩 <${item.tagName}>` : `🧩 ${KIND_LABELS[item.kind] || item.kind}`;
            openCellModal(title, formatDomItemPretty(item, parsed.isXml, 0));
          }
        });

        row.append(spacer, main, actions);
        nodeEl.appendChild(row);
        return nodeEl;
      }

      // Expandable element node
      let collapsed = item.depth >= 3;
      const CHUNK_SIZE = 200;
      let renderedCount = 0;
      let childrenBuilt = false;
      let moreRow = null;

      const toggle = document.createElement('span');
      toggle.className = 'json-toggle';
      toggle.textContent = collapsed ? '▶' : '▼';

      const tagHtml = formatTagNameHtml(item);
      const attrHtml = buildAttrInlineHtml(item.attrs);
      const main = document.createElement('span');
      main.className = 'json-row-main';
      main.innerHTML = `<span class="dom-punct">&lt;</span>${tagHtml}${attrHtml}<span class="dom-punct">&gt;</span><span class="dom-summary"></span>`;
      const summaryEl = main.querySelector('.dom-summary');

      const updateSummary = () => {
        if (collapsed) {
          summaryEl.innerHTML = ` … <span class="dom-child-count">(${item.children.length}件)</span> <span class="dom-punct">&lt;/</span>${tagHtml}<span class="dom-punct">&gt;</span>`;
        } else {
          summaryEl.textContent = '';
        }
      };
      updateSummary();

      const childrenWrap = document.createElement('div');
      childrenWrap.className = 'json-children dom-children';
      childrenWrap.style.display = collapsed ? 'none' : 'block';

      const footer = document.createElement('div');
      footer.className = 'json-footer';
      footer.innerHTML = `<span class="dom-punct">&lt;/</span>${tagHtml}<span class="dom-punct">&gt;</span>`;
      footer.style.display = collapsed ? 'none' : 'block';

      function appendChunk(limit = CHUNK_SIZE) {
        if (moreRow && moreRow.parentNode === childrenWrap) {
          moreRow.remove();
          moreRow = null;
        }
        const nextEnd = Math.min(item.children.length, renderedCount + limit);
        const frag = document.createDocumentFragment();
        for (let i = renderedCount; i < nextEnd; i++) {
          frag.appendChild(buildDomNodeEl(item.children[i]));
        }
        renderedCount = nextEnd;
        childrenWrap.appendChild(frag);
        if (renderedCount < item.children.length) {
          const remain = item.children.length - renderedCount;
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
            appendChunk(item.children.length - renderedCount);
          };
          moreRow.append(infoSpan, nextBtn, allBtn);
          childrenWrap.appendChild(moreRow);
        }
      }

      function ensureChildren(renderAll = false) {
        if (!childrenBuilt) {
          childrenBuilt = true;
          appendChunk(renderAll ? item.children.length : CHUNK_SIZE);
        } else if (renderAll && renderedCount < item.children.length) {
          appendChunk(item.children.length - renderedCount);
        }
      }

      if (!collapsed) ensureChildren(false);

      const setCollapsed = (next) => {
        collapsed = !!next;
        if (!collapsed) ensureChildren(false);
        toggle.textContent = collapsed ? '▶' : '▼';
        updateSummary();
        childrenWrap.style.display = collapsed ? 'none' : 'block';
        footer.style.display = collapsed ? 'none' : 'block';
      };

      nodeEl._setCollapsed = setCollapsed;
      nodeEl._isCollapsed = () => collapsed;
      nodeEl._ensureChildren = ensureChildren;

      let downX = 0;
      let downY = 0;
      row.addEventListener('mousedown', (e) => {
        downX = e.clientX;
        downY = e.clientY;
        if (e.detail > 1) e.preventDefault();
      });
      row.addEventListener('click', (e) => {
        if (e.target.closest('button, a')) return;
        if (Math.hypot(e.clientX - downX, e.clientY - downY) > 4) return;
        const beforeTop = row.getBoundingClientRect().top;
        setCollapsed(!collapsed);
        const delta = row.getBoundingClientRect().top - beforeTop;
        if (Math.abs(delta) >= 0.5) {
          treePane.scrollTop += delta;
        }
      });
      if (isRightPane) {
        row.addEventListener('dblclick', (e) => {
          e.stopPropagation();
          openCellModal(`🧩 <${item.tagName}>`, formatDomItemPretty(item, parsed.isXml, 0));
        });
      }

      row.append(toggle, main, actions);
      nodeEl.append(row, childrenWrap, footer);
      return nodeEl;
    }

    const rootEls = [];
    for (const r of parsed.roots) {
      const rEl = buildDomNodeEl(r);
      rootEls.push(rEl);
      treePane.appendChild(rEl);
    }

    if (!rootEls.length) {
      const empty = document.createElement('div');
      empty.className = 'json-filter-empty';
      empty.textContent = '表示できるDOMノードがありません';
      treePane.appendChild(empty);
    }

    treePane.addEventListener('mouseleave', () => {
      updatePathBar(selectedItem);
    });

    function setTreeDepth(maxDepth) {
      function walk(nodeEl) {
        if (typeof nodeEl._setCollapsed !== 'function') return;
        const shouldCollapse = nodeEl._depth >= maxDepth;
        if (!shouldCollapse && typeof nodeEl._ensureChildren === 'function') {
          nodeEl._ensureChildren(maxDepth === Infinity);
        }
        nodeEl._setCollapsed(shouldCollapse);
        if (!shouldCollapse) {
          const cw = nodeEl.querySelector(':scope > .dom-children');
          if (cw) {
            for (const ch of Array.from(cw.children)) {
              if (ch.classList.contains('dom-node')) walk(ch);
            }
          }
        }
      }
      rootEls.forEach(walk);
    }

    expandAllBtn.onclick = () => setTreeDepth(Infinity);
    collapseAllBtn.onclick = () => setTreeDepth(1);

    // Filtering & CSS / XPath Querying
    let savedCollapseMap = null;

    function clearDomFilterVisuals() {
      treePane.querySelectorAll('mark.json-filter-hl').forEach(m => {
        const p = m.parentNode;
        if (p) {
          m.replaceWith(document.createTextNode(m.textContent));
          try { p.normalize(); } catch (_) {}
        }
      });
      treePane.querySelectorAll('.dom-row.dom-query-hit').forEach(r => r.classList.remove('dom-query-hit'));
      const emptyEl = treePane.querySelector('.dom-filter-empty');
      if (emptyEl) emptyEl.remove();
      filterCountEl.classList.remove('dom-filter-err');
    }

    function highlightDomRow(rowMain, re) {
      if (!rowMain) return;
      const targets = rowMain.querySelectorAll('.dom-tag, .dom-ns, .dom-attr-name, .dom-attr-val, .dom-attr-id, .dom-attr-class, .dom-text, .dom-text-inline, .dom-comment, .dom-cdata, .dom-pi, .dom-doctype');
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

    function itemSubtreeMatchesNeedle(item, needle) {
      if (item.searchText.includes(needle)) return true;
      for (const ch of item.children) {
        if (itemSubtreeMatchesNeedle(ch, needle)) return true;
      }
      return false;
    }

    function itemSubtreeHasMatchedItem(item, matchedSet) {
      if (matchedSet.has(item)) return true;
      for (const ch of item.children) {
        if (itemSubtreeHasMatchedItem(ch, matchedSet)) return true;
      }
      return false;
    }

    function applyDomFilter(rawQuery) {
      clearDomFilterVisuals();
      const q = (rawQuery || '').trim();
      if (!q) {
        filterClearBtn.style.display = 'none';
        filterCountEl.textContent = '';
        treePane.querySelectorAll('.dom-node, .json-more-row').forEach(elItem => {
          elItem.style.display = '';
        });
        if (savedCollapseMap) {
          savedCollapseMap.forEach((wasCollapsed, nodeEl) => {
            if (nodeEl.isConnected && typeof nodeEl._setCollapsed === 'function') {
              nodeEl._setCollapsed(wasCollapsed);
            }
          });
          savedCollapseMap = null;
        }
        return;
      }

      if (!savedCollapseMap) {
        savedCollapseMap = new Map();
        treePane.querySelectorAll('.dom-node').forEach(nodeEl => {
          if (typeof nodeEl._isCollapsed === 'function') {
            savedCollapseMap.set(nodeEl, nodeEl._isCollapsed());
          }
        });
      }
      filterClearBtn.style.display = 'inline-flex';

      if (searchMode === 'css' || searchMode === 'xpath') {
        const matchedItems = new Set();
        let scalarLabel = null;
        try {
          if (searchMode === 'css') {
            const list = (parsed.queryRoot || parsed.doc).querySelectorAll(q);
            for (const domN of list) {
              const it = parsed.domNodeToItem.get(domN);
              if (it) matchedItems.add(it);
            }
          } else {
            const res = parsed.doc.evaluate(q, parsed.queryRoot || parsed.doc, parsed.nsResolver, XPathResult.ANY_TYPE, null);
            if (res.resultType === XPathResult.NUMBER_TYPE) {
              scalarLabel = `結果: ${res.numberValue}`;
            } else if (res.resultType === XPathResult.STRING_TYPE) {
              scalarLabel = `結果: "${res.stringValue}"`;
            } else if (res.resultType === XPathResult.BOOLEAN_TYPE) {
              scalarLabel = `結果: ${res.booleanValue}`;
            } else {
              let domN;
              while ((domN = res.iterateNext()) !== null) {
                const it = parsed.domNodeToItem.get(domN) || (domN.ownerElement ? parsed.domNodeToItem.get(domN.ownerElement) : null);
                if (it) matchedItems.add(it);
              }
            }
          }
        } catch (err) {
          treePane.querySelectorAll('.dom-node, .json-more-row').forEach(elItem => { elItem.style.display = ''; });
          filterCountEl.textContent = `構文エラー: ${err.message}`;
          filterCountEl.classList.add('dom-filter-err');
          return;
        }

        if (scalarLabel !== null) {
          treePane.querySelectorAll('.dom-node, .json-more-row').forEach(elItem => { elItem.style.display = ''; });
          filterCountEl.textContent = scalarLabel;
          return;
        }

        let firstHitRow = null;
        function walkQuery(nodeEl) {
          const item = nodeEl._item;
          const selfHit = matchedItems.has(item);
          const cw = nodeEl.querySelector(':scope > .dom-children');
          if (cw) {
            if (!selfHit && !itemSubtreeHasMatchedItem(item, matchedItems)) {
              nodeEl.style.display = 'none';
              return false;
            }
            if (typeof nodeEl._ensureChildren === 'function') nodeEl._ensureChildren(true);
            let anyChildHit = false;
            for (const ch of Array.from(cw.children)) {
              if (ch.classList.contains('json-more-row')) {
                ch.style.display = 'none';
                continue;
              }
              if (walkQuery(ch)) anyChildHit = true;
            }
            const visible = selfHit || anyChildHit;
            nodeEl.style.display = visible ? '' : 'none';
            if (anyChildHit && typeof nodeEl._setCollapsed === 'function') {
              nodeEl._setCollapsed(false);
            }
            if (selfHit) {
              const row = nodeEl.querySelector(':scope > .dom-row');
              if (row) {
                row.classList.add('dom-query-hit');
                if (!firstHitRow) firstHitRow = row;
              }
            }
            return visible;
          }
          nodeEl.style.display = selfHit ? '' : 'none';
          if (selfHit) {
            const row = nodeEl.querySelector(':scope > .dom-row');
            if (row) {
              row.classList.add('dom-query-hit');
              if (!firstHitRow) firstHitRow = row;
            }
          }
          return selfHit;
        }

        let anyVisible = false;
        rootEls.forEach(rEl => { if (walkQuery(rEl)) anyVisible = true; });
        filterCountEl.textContent = matchedItems.size > 0
          ? `${matchedItems.size.toLocaleString()} 件一致`
          : '該当なし';
        if (firstHitRow) {
          firstHitRow.scrollIntoView({ block: 'nearest' });
        } else if (!anyVisible) {
          const empty = document.createElement('div');
          empty.className = 'json-filter-empty dom-filter-empty';
          empty.textContent = `「${q}」に一致するノードはありません`;
          treePane.appendChild(empty);
        }
        return;
      }

      // Text search mode
      const needle = q.toLowerCase();
      const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      let matchCount = 0;

      function walkText(nodeEl, ancestorMatched) {
        const item = nodeEl._item;
        const selfMatch = item.searchText.includes(needle);
        if (selfMatch) matchCount++;

        const cw = nodeEl.querySelector(':scope > .dom-children');
        if (cw) {
          if (!ancestorMatched && !selfMatch && !itemSubtreeMatchesNeedle(item, needle)) {
            nodeEl.style.display = 'none';
            return false;
          }
          if (typeof nodeEl._ensureChildren === 'function') nodeEl._ensureChildren(true);
          let anyChildVisible = false;
          for (const ch of Array.from(cw.children)) {
            if (ch.classList.contains('json-more-row')) {
              ch.style.display = 'none';
              continue;
            }
            if (walkText(ch, ancestorMatched || selfMatch)) anyChildVisible = true;
          }
          const visible = ancestorMatched || selfMatch || anyChildVisible;
          nodeEl.style.display = visible ? '' : 'none';
          if ((anyChildVisible || selfMatch) && typeof nodeEl._setCollapsed === 'function') {
            nodeEl._setCollapsed(false);
          }
          if (selfMatch) {
            highlightDomRow(nodeEl.querySelector(':scope > .dom-row > .json-row-main'), re);
          }
          return visible;
        }

        const visible = ancestorMatched || selfMatch;
        nodeEl.style.display = visible ? '' : 'none';
        if (selfMatch) {
          const rowMain = nodeEl.querySelector(':scope > .dom-row > .json-row-main');
          highlightDomRow(rowMain, re);
          if (rowMain) {
            const clampedEl = rowMain.querySelector('.dom-str-clamped');
            if (clampedEl) {
              clampedEl.classList.remove('dom-str-clamped');
              const tBtn = rowMain.querySelector('.json-str-toggle');
              if (tBtn) tBtn.textContent = '折りたたむ';
            }
          }
        }
        return visible;
      }

      let anyVisible = false;
      rootEls.forEach(rEl => { if (walkText(rEl, false)) anyVisible = true; });
      filterCountEl.textContent = matchCount > 0 ? `${matchCount.toLocaleString()} 件一致` : '該当なし';
      if (!anyVisible) {
        const empty = document.createElement('div');
        empty.className = 'json-filter-empty dom-filter-empty';
        empty.textContent = `「${q}」に一致するノードはありません`;
        treePane.appendChild(empty);
      }
    }

    let filterComposing = false;
    filterInput.addEventListener('compositionstart', () => { filterComposing = true; });
    filterInput.addEventListener('compositionend', (e) => {
      filterComposing = false;
      applyDomFilter(e.target.value);
    });
    filterInput.addEventListener('input', (e) => {
      if (filterComposing || e.isComposing) return;
      applyDomFilter(e.target.value);
    });
    filterInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (filterInput.value) {
          filterInput.value = '';
          applyDomFilter('');
        } else {
          filterInput.blur();
        }
      }
    });
    filterClearBtn.onclick = () => {
      filterInput.value = '';
      applyDomFilter('');
      filterInput.focus();
    };

    workspace.append(treePane, inspectorResizer, inspector);
    container.appendChild(workspace);

    // Auto-select first root element so Inspector & Path bar are ready immediately
    const initialItem = parsed.roots.find(r => r.kind === 'element') || parsed.roots[0];
    if (initialItem) {
      const initialNodeEl = itemToNodeEl.get(initialItem);
      const initialRow = initialNodeEl ? initialNodeEl.querySelector(':scope > .dom-row') : null;
      selectDomItem(initialItem, initialRow);
    }

    return container;
  }

  function renderDomView(text, ext, options = {}) {
    const label = (ext === 'xml' || ext === 'xsl' || ext === 'xslt') ? 'XML' : (ext === 'xhtml' ? 'XHTML' : 'HTML');
    const draw = () => {
      resetSubbarAll();
      state.csvPrintApi = null;
      addCompareAndRawMenuItems({
        isRaw: state.domRaw,
        onRedraw: options.onRedraw || (() => renderDomView(text, ext, options))
      });

      if (state.domRaw) {
        el.currentTypeBadge.textContent = label;
        renderCodeView(text, ext, false);
        restoreOrMountCompareRightPane();
        return;
      }

      el.currentTypeBadge.textContent = `${label} DOM`;
      const parsed = parseDomDocument(text, ext);
      const isCompareActive = !!(state.splitCompare || state.compareRightPath);
      const wrap = buildDomContainer(parsed, { initialInspectorClosed: isCompareActive });
      el.contentArea.innerHTML = '';
      el.contentArea.appendChild(wrap);
      if (state.splitCompare) wrapCompareWithRaw(text, ext, { domScroll: true });
      restoreOrMountCompareRightPane();
    };
    draw();
  }

  // --- Stylesheet Viewer (CSS / SCSS / LESS) ---
  const CSS_NAMED_COLORS = new Set([
    'aliceblue', 'antiquewhite', 'aqua', 'aquamarine', 'azure', 'beige', 'bisque', 'black',
    'blanchedalmond', 'blue', 'blueviolet', 'brown', 'burlywood', 'cadetblue', 'chartreuse',
    'chocolate', 'coral', 'cornflowerblue', 'cornsilk', 'crimson', 'cyan', 'darkblue', 'darkcyan',
    'darkgoldenrod', 'darkgray', 'darkgreen', 'darkgrey', 'darkkhaki', 'darkmagenta',
    'darkolivegreen', 'darkorange', 'darkorchid', 'darkred', 'darksalmon', 'darkseagreen',
    'darkslateblue', 'darkslategray', 'darkslategrey', 'darkturquoise', 'darkviolet', 'deeppink',
    'deepskyblue', 'dimgray', 'dimgrey', 'dodgerblue', 'firebrick', 'floralwhite', 'forestgreen',
    'fuchsia', 'gainsboro', 'ghostwhite', 'gold', 'goldenrod', 'gray', 'green', 'greenyellow',
    'grey', 'honeydew', 'hotpink', 'indianred', 'indigo', 'ivory', 'khaki', 'lavender',
    'lavenderblush', 'lawngreen', 'lemonchiffon', 'lightblue', 'lightcoral', 'lightcyan',
    'lightgoldenrodyellow', 'lightgray', 'lightgreen', 'lightgrey', 'lightpink', 'lightsalmon',
    'lightseagreen', 'lightskyblue', 'lightslategray', 'lightslategrey', 'lightsteelblue',
    'lightyellow', 'lime', 'limegreen', 'linen', 'magenta', 'maroon', 'mediumaquamarine',
    'mediumblue', 'mediumorchid', 'mediumpurple', 'mediumseagreen', 'mediumslateblue',
    'mediumspringgreen', 'mediumturquoise', 'mediumvioletred', 'midnightblue', 'mintcream',
    'mistyrose', 'moccasin', 'navajowhite', 'navy', 'oldlace', 'olive', 'olivedrab', 'orange',
    'orangered', 'orchid', 'palegoldenrod', 'palegreen', 'paleturquoise', 'palevioletred',
    'papayawhip', 'peachpuff', 'peru', 'pink', 'plum', 'powderblue', 'purple', 'rebeccapurple',
    'red', 'rosybrown', 'royalblue', 'saddlebrown', 'salmon', 'sandybrown', 'seagreen',
    'seashell', 'sienna', 'silver', 'skyblue', 'slateblue', 'slategray', 'slategrey', 'snow',
    'springgreen', 'steelblue', 'tan', 'teal', 'thistle', 'tomato', 'transparent', 'turquoise',
    'violet', 'wheat', 'white', 'whitesmoke', 'yellow', 'yellowgreen'
  ]);

  const STYLE_COLOR_FN_RE = /\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(/gi;

  function extractColorsFromStyleValue(val) {
    if (!val || typeof val !== 'string') return [];
    const results = [];
    const len = val.length;
    const occupied = [];

    const isOccupied = (start, end) => occupied.some(([s, e]) => start < e && end > s);

    // 1. Functional colors (balanced parens)
    STYLE_COLOR_FN_RE.lastIndex = 0;
    let m;
    while ((m = STYLE_COLOR_FN_RE.exec(val)) !== null) {
      const start = m.index;
      if (start > 0 && /[a-zA-Z0-9_$-]/.test(val[start - 1])) continue;
      let depth = 0;
      let i = start + m[0].length - 1;
      let quote = '';
      for (; i < len; i++) {
        const ch = val[i];
        if (quote) {
          if (ch === '\\') { i++; continue; }
          if (ch === quote) quote = '';
          continue;
        }
        if (ch === '"' || ch === "'") { quote = ch; continue; }
        if (ch === '(') depth++;
        else if (ch === ')') {
          depth--;
          if (depth === 0) { i++; break; }
        }
      }
      if (depth === 0) {
        const token = val.slice(start, i);
        results.push(token);
        occupied.push([start, i]);
      }
    }

    // 2. Hex colors (#rgb, #rgba, #rrggbb, #rrggbbaa)
    const hexRe = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})(?![0-9a-fA-F_-])/g;
    while ((m = hexRe.exec(val)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (start > 0 && /[a-zA-Z0-9_-]/.test(val[start - 1])) continue;
      if (!isOccupied(start, end)) {
        results.push(m[0]);
        occupied.push([start, end]);
      }
    }

    // 3. Standard CSS named colors (word-boundary safe)
    const wordRe = /\b[a-zA-Z]+\b/g;
    while ((m = wordRe.exec(val)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (isOccupied(start, end)) continue;
      const prevCh = start > 0 ? val[start - 1] : '';
      const nextCh = end < len ? val[end] : '';
      if (prevCh === '-' || prevCh === '_' || prevCh === '$' || prevCh === '@' || prevCh === '#' || prevCh === '.') continue;
      if (nextCh === '-' || nextCh === '_' || nextCh === '(') continue;
      const lower = m[0].toLowerCase();
      if (CSS_NAMED_COLORS.has(lower)) {
        results.push(m[0]);
        occupied.push([start, end]);
      }
    }

    return results;
  }

  function resolveStyleValue(rawVal, varMap, visited = new Set(), depth = 0) {
    if (!rawVal || typeof rawVal !== 'string' || depth > 12) {
      return { resolved: rawVal || '', changed: false };
    }
    let out = rawVal;
    let changed = false;

    // Resolve var(--name[, fallback]) with balanced parens
    let safety = 0;
    while (out.includes('var(') && safety++ < 20) {
      const idx = out.indexOf('var(');
      if (idx === -1) break;
      let pDepth = 0;
      let quote = '';
      let endIdx = -1;
      for (let i = idx + 3; i < out.length; i++) {
        const ch = out[i];
        if (quote) {
          if (ch === '\\') { i++; continue; }
          if (ch === quote) quote = '';
          continue;
        }
        if (ch === '"' || ch === "'") { quote = ch; continue; }
        if (ch === '(') pDepth++;
        else if (ch === ')') {
          pDepth--;
          if (pDepth === 0) { endIdx = i; break; }
        }
      }
      if (endIdx === -1) break;
      const inner = out.slice(idx + 4, endIdx);
      let commaIdx = -1;
      let innerDepth = 0;
      let innerQuote = '';
      for (let j = 0; j < inner.length; j++) {
        const ch = inner[j];
        if (innerQuote) {
          if (ch === '\\') { j++; continue; }
          if (ch === innerQuote) innerQuote = '';
          continue;
        }
        if (ch === '"' || ch === "'") { innerQuote = ch; continue; }
        if (ch === '(') innerDepth++;
        else if (ch === ')') innerDepth--;
        else if (ch === ',' && innerDepth === 0) { commaIdx = j; break; }
      }
      const varName = (commaIdx === -1 ? inner : inner.slice(0, commaIdx)).trim();
      const fallback = commaIdx === -1 ? '' : inner.slice(commaIdx + 1).trim();

      let replacement = null;
      if (varMap.has(varName) && !visited.has(varName)) {
        const nextVisited = new Set(visited);
        nextVisited.add(varName);
        const sub = resolveStyleValue(varMap.get(varName), varMap, nextVisited, depth + 1);
        replacement = sub.resolved;
      } else if (fallback) {
        const sub = resolveStyleValue(fallback, varMap, visited, depth + 1);
        replacement = sub.resolved;
      }
      if (replacement === null) break;
      out = out.slice(0, idx) + replacement + out.slice(endIdx + 1);
      changed = true;
    }

    // Resolve SCSS $var and LESS @var references
    out = out.replace(/(\$[a-zA-Z_-][a-zA-Z0-9_-]*|@[a-zA-Z_-][a-zA-Z0-9_-]*)/g, (match) => {
      if (!varMap.has(match) || visited.has(match)) return match;
      const nextVisited = new Set(visited);
      nextVisited.add(match);
      const sub = resolveStyleValue(varMap.get(match), varMap, nextVisited, depth + 1);
      changed = true;
      return sub.resolved;
    });

    return { resolved: out, changed };
  }

  const CSS_NAMED_COLOR_RGBA = {
    transparent: [0, 0, 0, 0],
    black: [0, 0, 0, 1],
    white: [255, 255, 255, 1],
    red: [255, 0, 0, 1],
    green: [0, 128, 0, 1],
    blue: [0, 0, 255, 1],
    yellow: [255, 255, 0, 1],
    cyan: [0, 255, 255, 1],
    aqua: [0, 255, 255, 1],
    magenta: [255, 0, 255, 1],
    fuchsia: [255, 0, 255, 1],
    gray: [128, 128, 128, 1],
    grey: [128, 128, 128, 1],
    silver: [192, 192, 192, 1],
    maroon: [128, 0, 0, 1],
    olive: [128, 128, 0, 1],
    lime: [0, 255, 0, 1],
    teal: [0, 128, 128, 1],
    navy: [0, 0, 128, 1],
    purple: [128, 0, 128, 1],
    orange: [255, 165, 0, 1],
    pink: [255, 192, 203, 1],
    gold: [255, 215, 0, 1],
    coral: [255, 127, 80, 1],
    tomato: [255, 99, 71, 1],
    crimson: [220, 20, 60, 1],
    indigo: [75, 0, 130, 1],
    violet: [238, 130, 238, 1],
    rebeccapurple: [102, 51, 153, 1],
    slategray: [112, 128, 144, 1],
    slategrey: [112, 128, 144, 1],
    lightgray: [211, 211, 211, 1],
    lightgrey: [211, 211, 211, 1],
    darkgray: [169, 169, 169, 1],
    darkgrey: [169, 169, 169, 1],
    whitesmoke: [245, 245, 245, 1],
    beige: [245, 245, 220, 1],
    ivory: [255, 255, 240, 1],
    khaki: [240, 230, 140, 1],
    salmon: [250, 128, 114, 1],
    turquoise: [64, 224, 208, 1],
    skyblue: [135, 206, 235, 1],
    royalblue: [65, 105, 225, 1],
    steelblue: [70, 130, 180, 1],
    forestgreen: [34, 139, 34, 1],
    seagreen: [46, 139, 87, 1],
    darkred: [139, 0, 0, 1],
    darkblue: [0, 0, 139, 1],
    darkgreen: [0, 100, 0, 1]
  };
  let _styleColorCtx = null;

  function parseCssColorToRgba(raw) {
    const s = String(raw || '').trim().toLowerCase();
    if (!s) return null;

    if (s.startsWith('#')) {
      const hex = s.slice(1);
      if (/^[0-9a-f]{3}$/.test(hex)) {
        return {
          r: parseInt(hex[0] + hex[0], 16),
          g: parseInt(hex[1] + hex[1], 16),
          b: parseInt(hex[2] + hex[2], 16),
          a: 1
        };
      }
      if (/^[0-9a-f]{4}$/.test(hex)) {
        return {
          r: parseInt(hex[0] + hex[0], 16),
          g: parseInt(hex[1] + hex[1], 16),
          b: parseInt(hex[2] + hex[2], 16),
          a: Math.round((parseInt(hex[3] + hex[3], 16) / 255) * 1000) / 1000
        };
      }
      if (/^[0-9a-f]{6}$/.test(hex)) {
        return {
          r: parseInt(hex.slice(0, 2), 16),
          g: parseInt(hex.slice(2, 4), 16),
          b: parseInt(hex.slice(4, 6), 16),
          a: 1
        };
      }
      if (/^[0-9a-f]{8}$/.test(hex)) {
        return {
          r: parseInt(hex.slice(0, 2), 16),
          g: parseInt(hex.slice(2, 4), 16),
          b: parseInt(hex.slice(4, 6), 16),
          a: Math.round((parseInt(hex.slice(6, 8), 16) / 255) * 1000) / 1000
        };
      }
      return null;
    }

    const rgbMatch = s.match(/^rgba?\(\s*([^)]+)\s*\)$/);
    if (rgbMatch) {
      const inner = rgbMatch[1].trim();
      let parts;
      let alphaPart = null;
      if (inner.includes(',')) {
        const commaParts = inner.split(',').map(p => p.trim());
        parts = commaParts.slice(0, 3);
        alphaPart = commaParts[3] !== undefined ? commaParts[3] : null;
      } else {
        const slashParts = inner.split('/');
        parts = slashParts[0].trim().split(/\s+/);
        alphaPart = slashParts[1] !== undefined ? slashParts[1].trim() : null;
      }
      if (parts.length < 3) return null;
      const parseChannel = (token) => {
        if (token.endsWith('%')) {
          const pct = parseFloat(token.slice(0, -1));
          return Number.isFinite(pct) ? Math.max(0, Math.min(255, Math.round((pct / 100) * 255))) : NaN;
        }
        const n = parseFloat(token);
        return Number.isFinite(n) ? Math.max(0, Math.min(255, Math.round(n))) : NaN;
      };
      const r = parseChannel(parts[0]);
      const g = parseChannel(parts[1]);
      const b = parseChannel(parts[2]);
      if ([r, g, b].some(Number.isNaN)) return null;
      let a = 1;
      if (alphaPart !== null && alphaPart !== '') {
        a = alphaPart.endsWith('%') ? parseFloat(alphaPart.slice(0, -1)) / 100 : parseFloat(alphaPart);
        if (!Number.isFinite(a)) a = 1;
        a = Math.max(0, Math.min(1, Math.round(a * 1000) / 1000));
      }
      return { r, g, b, a };
    }

    const hslMatch = s.match(/^hsla?\(\s*([^)]+)\s*\)$/);
    if (hslMatch) {
      const inner = hslMatch[1].trim();
      let parts;
      let alphaPart = null;
      if (inner.includes(',')) {
        const commaParts = inner.split(',').map(p => p.trim());
        parts = commaParts.slice(0, 3);
        alphaPart = commaParts[3] !== undefined ? commaParts[3] : null;
      } else {
        const slashParts = inner.split('/');
        parts = slashParts[0].trim().split(/\s+/);
        alphaPart = slashParts[1] !== undefined ? slashParts[1].trim() : null;
      }
      if (parts.length < 3) return null;
      let h = parseFloat(parts[0]);
      if (parts[0].endsWith('turn')) h *= 360;
      else if (parts[0].endsWith('rad')) h = (h * 180) / Math.PI;
      const sat = parseFloat(parts[1]);
      const lig = parseFloat(parts[2]);
      if ([h, sat, lig].some(Number.isNaN)) return null;
      const hNorm = ((h % 360) + 360) % 360;
      const sNorm = Math.max(0, Math.min(100, sat)) / 100;
      const lNorm = Math.max(0, Math.min(100, lig)) / 100;
      const c = (1 - Math.abs(2 * lNorm - 1)) * sNorm;
      const x = c * (1 - Math.abs(((hNorm / 60) % 2) - 1));
      const m = lNorm - c / 2;
      let r1 = 0, g1 = 0, b1 = 0;
      if (hNorm < 60) { r1 = c; g1 = x; }
      else if (hNorm < 120) { r1 = x; g1 = c; }
      else if (hNorm < 180) { g1 = c; b1 = x; }
      else if (hNorm < 240) { g1 = x; b1 = c; }
      else if (hNorm < 300) { r1 = x; b1 = c; }
      else { r1 = c; b1 = x; }
      let a = 1;
      if (alphaPart !== null && alphaPart !== '') {
        a = alphaPart.endsWith('%') ? parseFloat(alphaPart.slice(0, -1)) / 100 : parseFloat(alphaPart);
        if (!Number.isFinite(a)) a = 1;
        a = Math.max(0, Math.min(1, Math.round(a * 1000) / 1000));
      }
      return {
        r: Math.round((r1 + m) * 255),
        g: Math.round((g1 + m) * 255),
        b: Math.round((b1 + m) * 255),
        a
      };
    }

    if (Object.prototype.hasOwnProperty.call(CSS_NAMED_COLOR_RGBA, s)) {
      const [r, g, b, a] = CSS_NAMED_COLOR_RGBA[s];
      return { r, g, b, a };
    }

    if (typeof document !== 'undefined') {
      if (!_styleColorCtx) {
        const canvas = document.createElement('canvas');
        canvas.width = 1;
        canvas.height = 1;
        _styleColorCtx = canvas.getContext('2d');
      }
      if (_styleColorCtx) {
        _styleColorCtx.fillStyle = '#000000';
        _styleColorCtx.fillStyle = s;
        const norm = _styleColorCtx.fillStyle;
        if (norm && (norm !== '#000000' || s === 'black')) {
          return parseCssColorToRgba(norm);
        }
      }
    }

    return null;
  }

  function rgbaToHsl(rgba) {
    if (!rgba) return null;
    const r = rgba.r / 255;
    const g = rgba.g / 255;
    const b = rgba.b / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    let h = 0;
    const l = (max + min) / 2;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    if (d !== 0) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    return {
      h: Math.round(h) % 360,
      s: Math.round(s * 100),
      l: Math.round(l * 100),
      a: rgba.a
    };
  }

  function formatCssColor(rgba, fmt, rawOriginal) {
    if (!rgba || fmt === 'raw') return rawOriginal;
    const toHex2 = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
    if (fmt === 'hex') {
      const base = `#${toHex2(rgba.r)}${toHex2(rgba.g)}${toHex2(rgba.b)}`;
      return rgba.a < 1 ? `${base}${toHex2(rgba.a * 255)}` : base;
    }
    if (fmt === 'rgb') {
      return rgba.a < 1
        ? `rgba(${rgba.r}, ${rgba.g}, ${rgba.b}, ${rgba.a})`
        : `rgb(${rgba.r}, ${rgba.g}, ${rgba.b})`;
    }
    if (fmt === 'hsl') {
      const hsl = rgbaToHsl(rgba);
      return rgba.a < 1
        ? `hsla(${hsl.h}, ${hsl.s}%, ${hsl.l}%, ${rgba.a})`
        : `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`;
    }
    return rawOriginal;
  }

  function calcWcagContrast(fgRgba, bgRgba) {
    if (!fgRgba || !bgRgba) return null;
    const a = fgRgba.a;
    const r = fgRgba.r * a + bgRgba.r * (1 - a);
    const g = fgRgba.g * a + bgRgba.g * (1 - a);
    const b = fgRgba.b * a + bgRgba.b * (1 - a);
    const relLum = (cr, cg, cb) => {
      const chan = (v) => {
        const s = v / 255;
        return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * chan(cr) + 0.7152 * chan(cg) + 0.0722 * chan(cb);
    };
    const l1 = relLum(r, g, b);
    const l2 = relLum(bgRgba.r, bgRgba.g, bgRgba.b);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    let grade = 'Low';
    if (ratio >= 7) grade = 'AAA';
    else if (ratio >= 4.5) grade = 'AA';
    else if (ratio >= 3) grade = 'AA+';
    return {
      ratio: Math.round(ratio * 10) / 10,
      grade
    };
  }

  function splitTopLevelSelectorCommas(str) {
    const out = [];
    let cur = '';
    let depthParen = 0;
    let depthBracket = 0;
    let quote = null;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (quote) {
        cur += ch;
        if (ch === '\\' && i + 1 < str.length) {
          cur += str[++i];
        } else if (ch === quote) {
          quote = null;
        }
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        cur += ch;
      } else if (ch === '(') {
        depthParen++;
        cur += ch;
      } else if (ch === ')') {
        if (depthParen > 0) depthParen--;
        cur += ch;
      } else if (ch === '[') {
        depthBracket++;
        cur += ch;
      } else if (ch === ']') {
        if (depthBracket > 0) depthBracket--;
        cur += ch;
      } else if (ch === ',' && depthParen === 0 && depthBracket === 0) {
        if (cur.trim()) out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }

  function calcSelectorSpecificity(selector) {
    let a = 0;
    let b = 0;
    let c = 0;
    const src = String(selector || '').trim();
    const len = src.length;
    let i = 0;

    const readBalancedParens = () => {
      let depth = 1;
      let inner = '';
      let q = null;
      while (i < len && depth > 0) {
        const ch = src[i++];
        if (q) {
          inner += ch;
          if (ch === '\\' && i < len) inner += src[i++];
          else if (ch === q) q = null;
          continue;
        }
        if (ch === '"' || ch === "'") {
          q = ch;
          inner += ch;
        } else if (ch === '(') {
          depth++;
          inner += ch;
        } else if (ch === ')') {
          depth--;
          if (depth > 0) inner += ch;
        } else {
          inner += ch;
        }
      }
      return inner;
    };

    const maxSpecificity = (listStr) => {
      let best = { a: 0, b: 0, c: 0 };
      for (const part of splitTopLevelSelectorCommas(listStr)) {
        const sp = calcSelectorSpecificity(part);
        if (sp.a > best.a || (sp.a === best.a && (sp.b > best.b || (sp.b === best.b && sp.c > best.c)))) {
          best = sp;
        }
      }
      return best;
    };

    while (i < len) {
      const ch = src[i];
      if (/\s|>|\+|~|&|\*/.test(ch)) {
        i++;
        continue;
      }
      if (ch === '#') {
        i++;
        while (i < len && /[A-Za-z0-9_-]|[^\x00-\x7F]/.test(src[i])) i++;
        a++;
        continue;
      }
      if (ch === '.') {
        i++;
        while (i < len && /[A-Za-z0-9_-]|[^\x00-\x7F]/.test(src[i])) i++;
        b++;
        continue;
      }
      if (ch === '[') {
        i++;
        let q = null;
        while (i < len) {
          const c2 = src[i++];
          if (q) {
            if (c2 === '\\' && i < len) i++;
            else if (c2 === q) q = null;
          } else if (c2 === '"' || c2 === "'") {
            q = c2;
          } else if (c2 === ']') {
            break;
          }
        }
        b++;
        continue;
      }
      if (ch === ':') {
        const isDouble = src[i + 1] === ':';
        i += isDouble ? 2 : 1;
        const start = i;
        while (i < len && /[A-Za-z0-9_-]/.test(src[i])) i++;
        const name = src.slice(start, i).toLowerCase();
        let arg = null;
        if (src[i] === '(') {
          i++;
          arg = readBalancedParens();
        }
        if (isDouble) {
          c++;
        } else if (name === 'where') {
          // :where() has zero specificity
        } else if (name === 'is' || name === 'not' || name === 'has' || name === 'matches') {
          if (arg) {
            const best = maxSpecificity(arg);
            a += best.a;
            b += best.b;
            c += best.c;
          }
        } else if ((name === 'nth-child' || name === 'nth-last-child') && arg && /\bof\s+/i.test(arg)) {
          b++;
          const ofIdx = arg.search(/\bof\s+/i);
          const subSel = arg.slice(ofIdx).replace(/^of\s+/i, '');
          const best = maxSpecificity(subSel);
          a += best.a;
          b += best.b;
          c += best.c;
        } else {
          b++;
        }
        continue;
      }
      if (/[A-Za-z_-]|[^\x00-\x7F]/.test(ch)) {
        while (i < len && /[A-Za-z0-9_|-]|[^\x00-\x7F]/.test(src[i])) i++;
        c++;
        continue;
      }
      i++;
    }
    return { a, b, c, label: `(${a},${b},${c})` };
  }

  function resolveNestedSelectorList(rawSelectors, parentSelectors) {
    if (!Array.isArray(parentSelectors) || !parentSelectors.length) {
      return rawSelectors.slice();
    }
    const out = [];
    for (const p of parentSelectors) {
      for (const child of rawSelectors) {
        if (child.includes('&')) {
          out.push(child.replace(/&/g, p));
        } else {
          out.push(`${p} ${child}`);
        }
        if (out.length >= 32) return out;
      }
    }
    return out;
  }

  function extractStyleImportRefs(atName, params) {
    const dir = String(atName || '').toLowerCase();
    if (dir !== '@import' && dir !== '@use' && dir !== '@forward') return [];
    const p = String(params || '').trim();
    if (!p) return [];
    const refs = [];
    const seen = new Set();
    const pushRef = (raw) => {
      const clean = (raw || '').trim();
      if (!clean || seen.has(clean)) return;
      seen.add(clean);
      refs.push({
        directive: dir,
        rawRef: clean,
        isBuiltin: /^sass:/i.test(clean),
        isExternal: /^(https?:|\/\/|data:)/i.test(clean)
      });
    };
    if (dir === '@use' || dir === '@forward') {
      const m = p.match(/^(?:url\(\s*)?(['"])([^'"]+)\1(?:\s*\))?/i);
      if (m) pushRef(m[2]);
      return refs;
    }
    const re = /url\(\s*(['"]?)([^'")]+)\1\s*\)|(['"])([^'"]+)\3/gi;
    let m;
    while ((m = re.exec(p)) !== null) {
      pushRef(m[2] !== undefined ? m[2] : m[4]);
    }
    return refs;
  }

  function resolveStyleImportTarget(rawRef, baseFilePath) {
    if (!rawRef || !baseFilePath || typeof state === 'undefined' || !state.files) return null;
    if (/^(sass:|https?:|\/\/|data:)/i.test(rawRef)) return null;
    const cleanRef = rawRef.split(/[?#]/)[0].trim();
    if (!cleanRef) return null;
    const baseResolved = resolveRelativeFilePath(cleanRef, baseFilePath);
    const candidates = [baseResolved];
    const hasExt = /\.[a-z0-9]+$/i.test(baseResolved);
    const slashIdx = baseResolved.lastIndexOf('/');
    const dirPart = slashIdx >= 0 ? baseResolved.slice(0, slashIdx + 1) : '';
    const filePart = slashIdx >= 0 ? baseResolved.slice(slashIdx + 1) : baseResolved;
    if (!hasExt) {
      for (const ext of ['.scss', '.css', '.less']) {
        candidates.push(`${baseResolved}${ext}`);
      }
      if (!filePart.startsWith('_')) {
        candidates.push(`${dirPart}_${filePart}`);
        for (const ext of ['.scss', '.css', '.less']) {
          candidates.push(`${dirPart}_${filePart}${ext}`);
        }
      }
    } else if (!filePart.startsWith('_')) {
      candidates.push(`${dirPart}_${filePart}`);
    }
    for (const cand of candidates) {
      if (state.files.has(cand)) return cand;
    }
    return null;
  }

  function parseStylesheet(text, ext = 'css') {
    const src = String(text || '').replace(/^\uFEFF/, '');
    const len = src.length;
    const isScssOrLess = ext === 'scss' || ext === 'less';
    const isScss = ext === 'scss';
    const isLess = ext === 'less';
    const warnings = [];
    const variables = [];
    const imports = [];
    const stats = {
      rules: 0,
      declarations: 0,
      atRules: 0,
      variables: 0,
      unusedVariables: 0,
      duplicateDecls: 0,
      imports: 0,
      comments: 0
    };

    let pos = 0;
    let line = 1;

    function advance(count = 1) {
      for (let i = 0; i < count && pos < len; i++) {
        if (src[pos] === '\n') line++;
        pos++;
      }
    }

    function skipWsAndCollectComments() {
      const comments = [];
      while (pos < len) {
        const ch = src[pos];
        if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
          advance(1);
          continue;
        }
        if (ch === '/' && src[pos + 1] === '*') {
          const cLine = line;
          advance(2);
          const start = pos;
          let closed = false;
          while (pos < len) {
            if (src[pos] === '*' && src[pos + 1] === '/') {
              const body = src.slice(start, pos).trim();
              if (body) comments.push(body);
              stats.comments++;
              advance(2);
              closed = true;
              break;
            }
            advance(1);
          }
          if (!closed) {
            warnings.push({ line: cLine, message: 'ブロックコメント /* ... */ が閉じられていません' });
          }
          continue;
        }
        if (isScssOrLess && ch === '/' && src[pos + 1] === '/') {
          advance(2);
          const start = pos;
          while (pos < len && src[pos] !== '\n' && src[pos] !== '\r') advance(1);
          const body = src.slice(start, pos).trim();
          if (body) comments.push(body);
          stats.comments++;
          continue;
        }
        break;
      }
      return comments;
    }

    function splitTopLevelSelectors(selStr) {
      const list = [];
      let cur = '';
      let pDepth = 0;
      let bDepth = 0;
      let quote = '';
      for (let i = 0; i < selStr.length; i++) {
        const ch = selStr[i];
        if (quote) {
          cur += ch;
          if (ch === '\\' && i + 1 < selStr.length) { cur += selStr[++i]; continue; }
          if (ch === quote) quote = '';
          continue;
        }
        if (ch === '"' || ch === "'") { quote = ch; cur += ch; continue; }
        if (ch === '(') { pDepth++; cur += ch; continue; }
        if (ch === ')') { if (pDepth > 0) pDepth--; cur += ch; continue; }
        if (ch === '[') { bDepth++; cur += ch; continue; }
        if (ch === ']') { if (bDepth > 0) bDepth--; cur += ch; continue; }
        if (ch === ',' && pDepth === 0 && bDepth === 0) {
          const t = cur.trim();
          if (t) list.push(t);
          cur = '';
          continue;
        }
        cur += ch;
      }
      const last = cur.trim();
      if (last) list.push(last);
      return list;
    }

    // Read a single statement header up to ';', '{', or '}' (respecting strings, comments, parens, brackets)
    function readStatementUntilDelimiter() {
      let buf = '';
      let pDepth = 0;
      let bDepth = 0;
      let quote = '';
      while (pos < len) {
        const ch = src[pos];
        if (quote) {
          buf += ch;
          if (ch === '\\' && pos + 1 < len) {
            advance(1);
            buf += src[pos];
            advance(1);
            continue;
          }
          if (ch === quote) quote = '';
          advance(1);
          continue;
        }
        if (ch === '"' || ch === "'") {
          quote = ch;
          buf += ch;
          advance(1);
          continue;
        }
        if (ch === '/' && src[pos + 1] === '*') {
          const cLine = line;
          advance(2);
          let closed = false;
          while (pos < len) {
            if (src[pos] === '*' && src[pos + 1] === '/') {
              advance(2);
              closed = true;
              break;
            }
            advance(1);
          }
          if (!closed) warnings.push({ line: cLine, message: 'ブロックコメント /* ... */ が閉じられていません' });
          buf += ' ';
          continue;
        }
        if (isScssOrLess && ch === '/' && src[pos + 1] === '/' && pDepth === 0) {
          advance(2);
          while (pos < len && src[pos] !== '\n' && src[pos] !== '\r') advance(1);
          continue;
        }
        if (ch === '(') { pDepth++; buf += ch; advance(1); continue; }
        if (ch === ')') { if (pDepth > 0) pDepth--; buf += ch; advance(1); continue; }
        if (ch === '[') { bDepth++; buf += ch; advance(1); continue; }
        if (ch === ']') { if (bDepth > 0) bDepth--; buf += ch; advance(1); continue; }
        if (pDepth === 0 && bDepth === 0 && (ch === ';' || ch === '{' || ch === '}')) {
          return { text: buf.trim(), delim: ch };
        }
        buf += ch;
        advance(1);
      }
      if (quote) warnings.push({ line, message: `文字列 (${quote}) が閉じられていません` });
      return { text: buf.trim(), delim: '' };
    }

    function splitColonDeclaration(stmtText) {
      let pDepth = 0;
      let bDepth = 0;
      let quote = '';
      for (let i = 0; i < stmtText.length; i++) {
        const ch = stmtText[i];
        if (quote) {
          if (ch === '\\') { i++; continue; }
          if (ch === quote) quote = '';
          continue;
        }
        if (ch === '"' || ch === "'") { quote = ch; continue; }
        if (ch === '(') { pDepth++; continue; }
        if (ch === ')') { if (pDepth > 0) pDepth--; continue; }
        if (ch === '[') { bDepth++; continue; }
        if (ch === ']') { if (bDepth > 0) bDepth--; continue; }
        if (ch === ':' && pDepth === 0 && bDepth === 0) {
          return {
            prop: stmtText.slice(0, i).trim().replace(/\s+/g, ' '),
            rawVal: stmtText.slice(i + 1).trim().replace(/\s+/g, ' ')
          };
        }
      }
      return null;
    }

    function parseBlock(scopeName, isTopLevel = false) {
      const nodes = [];
      const declarations = [];
      while (pos < len) {
        const leadingComments = skipWsAndCollectComments();
        if (pos >= len) break;
        if (src[pos] === '}') {
          if (isTopLevel) {
            warnings.push({ line, message: '対応する { がない余分な } があります' });
            advance(1);
            continue;
          }
          advance(1);
          break;
        }

        const stmtLine = line;
        const { text: stmtText, delim } = readStatementUntilDelimiter();
        if (delim === ';') advance(1);

        if (!stmtText) {
          if (delim === '{') {
            const inner = parseBlock(scopeName, false);
            nodes.push(...inner.nodes);
          } else if (delim === '}') {
            if (isTopLevel) {
              warnings.push({ line: stmtLine, message: '対応する { がない余分な } があります' });
              advance(1);
            } else {
              advance(1);
              break;
            }
          }
          continue;
        }

        const isAt = stmtText.startsWith('@');
        const isLessVar = isLess && /^@[a-zA-Z_-][a-zA-Z0-9_-]*\s*:/.test(stmtText) && delim !== '{';
        const isScssVar = isScss && /^\$[a-zA-Z_-][a-zA-Z0-9_-]*\s*:/.test(stmtText) && delim !== '{';

        if (delim === '{') {
          const openLine = stmtLine;
          advance(1); // consume '{'
          if (isAt) {
            stats.atRules++;
            const mAt = stmtText.match(/^(@[a-zA-Z_-][a-zA-Z0-9_-]*)(?:\s+([\s\S]*))?$/);
            const name = mAt ? mAt[1] : stmtText;
            const params = mAt && mAt[2] ? mAt[2].replace(/\s+/g, ' ').trim() : '';
            const childScope = `${name}${params ? ' ' + params : ''}`;
            const inner = parseBlock(childScope, false);
            nodes.push({
              kind: 'atrule',
              name,
              params,
              line: openLine,
              comment: leadingComments.join('\n'),
              declarations: inner.declarations,
              children: inner.nodes
            });
          } else {
            stats.rules++;
            const cleanSel = stmtText.replace(/\s+/g, ' ').trim();
            const selectors = splitTopLevelSelectors(cleanSel);
            const inner = parseBlock(cleanSel, false);
            nodes.push({
              kind: 'rule',
              selector: cleanSel,
              selectors,
              line: openLine,
              comment: leadingComments.join('\n'),
              declarations: inner.declarations,
              children: inner.nodes
            });
          }
          if (src[pos - 1] !== '}' && pos >= len) {
            warnings.push({ line: openLine, message: `ブロック "${stmtText.slice(0, 40)}" の閉じ括弧 } がありません` });
          }
          continue;
        }

        // Leaf statement (ended by ';', '}', or EOF)
        if (isAt && !isLessVar) {
          stats.atRules++;
          const mAt = stmtText.match(/^(@[a-zA-Z_-][a-zA-Z0-9_-]*)(?:\s+([\s\S]*))?$/);
          nodes.push({
            kind: 'atrule',
            name: mAt ? mAt[1] : stmtText,
            params: mAt && mAt[2] ? mAt[2].replace(/\s+/g, ' ').trim() : '',
            line: stmtLine,
            comment: leadingComments.join('\n'),
            declarations: [],
            children: []
          });
        } else {
          const split = splitColonDeclaration(stmtText);
          if (split && split.prop) {
            let value = split.rawVal;
            let important = false;
            const impMatch = value.match(/^(.*?)\s*!important\s*$/i);
            if (impMatch) {
              important = true;
              value = impMatch[1].trim();
            }
            const decl = {
              prop: split.prop,
              value,
              important,
              line: stmtLine,
              comment: leadingComments.join('\n'),
              colors: extractColorsFromStyleValue(value),
              resolvedValue: null,
              resolvedColors: []
            };
            if (isScssVar || isLessVar || split.prop.startsWith('--')) {
              const kind = isScssVar ? 'scss' : (isLessVar ? 'less' : 'css');
              stats.variables++;
              variables.push({
                name: split.prop,
                kind,
                rawValue: value,
                scope: scopeName || '(root)',
                line: stmtLine,
                important,
                colors: decl.colors,
                resolvedValue: null,
                resolvedColors: []
              });
            }
            if (isTopLevel) {
              nodes.push({ kind: 'declaration', ...decl });
            } else {
              declarations.push(decl);
            }
            stats.declarations++;
          } else if (stmtText) {
            warnings.push({ line: stmtLine, message: `解釈できないステートメント: ${stmtText.slice(0, 60)}` });
          }
        }

        if (delim === '}') {
          if (isTopLevel) {
            warnings.push({ line: stmtLine, message: '対応する { がない余分な } があります' });
            advance(1);
          } else {
            advance(1);
            break;
          }
        }
      }
      return { nodes, declarations };
    }

    const rootParsed = parseBlock('(root)', true);

    // Build variable map (prefer :root / (root) / html / * definitions)
    const varMap = new Map();
    const isRootScope = (sc) => sc === '(root)' || /(?:^|[\s,])(:root|html|\*)(?:$|[\s,])/.test(sc);
    for (const v of variables) {
      if (!varMap.has(v.name) || isRootScope(v.scope)) {
        varMap.set(v.name, v.rawValue);
      }
    }

    const paletteMap = new Map();
    function registerColors(colorList, lineNum) {
      for (const c of colorList) {
        const key = c.trim().toLowerCase();
        if (!key) continue;
        const existing = paletteMap.get(key);
        if (existing) {
          existing.count++;
          if (existing.lines.length < 10 && !existing.lines.includes(lineNum)) {
            existing.lines.push(lineNum);
          }
        } else {
          paletteMap.set(key, {
            color: c.trim(),
            key,
            count: 1,
            lines: [lineNum]
          });
        }
      }
    }

    const varNamesSet = new Set(variables.map(v => v.name));
    const varUsageCount = new Map();
    function collectStyleVarRefs(str, excludeSelfName = null) {
      if (!str || !varNamesSet.size) return;
      const cssRe = /var\(\s*(--[A-Za-z0-9_-]+)/g;
      let m;
      while ((m = cssRe.exec(str)) !== null) {
        const name = m[1];
        if (name !== excludeSelfName && varNamesSet.has(name)) {
          varUsageCount.set(name, (varUsageCount.get(name) || 0) + 1);
        }
      }
      const scssRe = /#\{\s*(\$[A-Za-z0-9_-]+)\s*\}|(\$[A-Za-z0-9_-]+)/g;
      while ((m = scssRe.exec(str)) !== null) {
        const name = m[1] || m[2];
        if (name !== excludeSelfName && varNamesSet.has(name)) {
          varUsageCount.set(name, (varUsageCount.get(name) || 0) + 1);
        }
      }
      const lessRe = /@\{\s*([A-Za-z0-9_-]+)\s*\}|(@[A-Za-z0-9_-]+)/g;
      while ((m = lessRe.exec(str)) !== null) {
        const name = m[1] ? `@${m[1]}` : m[2];
        if (name !== excludeSelfName && varNamesSet.has(name)) {
          varUsageCount.set(name, (varUsageCount.get(name) || 0) + 1);
        }
      }
    }

    for (const v of variables) {
      const res = resolveStyleValue(v.rawValue, varMap);
      if (res.changed && res.resolved !== v.rawValue) {
        v.resolvedValue = res.resolved;
        v.resolvedColors = extractColorsFromStyleValue(res.resolved);
      }
      registerColors(v.colors, v.line);
      collectStyleVarRefs(v.rawValue, v.name);
    }

    function markDuplicateDeclarations(decls) {
      if (!Array.isArray(decls) || decls.length < 2) return;
      const byProp = new Map();
      for (const d of decls) {
        const key = (d.prop || '').toLowerCase();
        if (!key) continue;
        let list = byProp.get(key);
        if (!list) {
          list = [];
          byProp.set(key, list);
        }
        list.push(d);
      }
      for (const list of byProp.values()) {
        if (list.length < 2) continue;
        const last = list[list.length - 1];
        for (let i = 0; i < list.length; i++) {
          const d = list[i];
          d.duplicateCount = list.length;
          if (i < list.length - 1) {
            d.duplicateState = 'overridden';
            d.overriddenByLine = last.line;
            stats.duplicateDecls++;
          } else {
            d.duplicateState = 'override';
          }
        }
      }
    }

    function enrichNodes(nodeList, parentSelectors = []) {
      for (const node of nodeList) {
        if (node.kind === 'declaration') {
          const res = resolveStyleValue(node.value, varMap);
          if (res.changed && res.resolved !== node.value) {
            node.resolvedValue = res.resolved;
            node.resolvedColors = extractColorsFromStyleValue(res.resolved);
          }
          registerColors(node.colors, node.line);
          collectStyleVarRefs(node.value);
        } else {
          if (node.kind === 'atrule') {
            if (node.params) collectStyleVarRefs(node.params);
            const refs = extractStyleImportRefs(node.name, node.params);
            if (refs.length) {
              node.importRefs = refs;
              for (const r of refs) {
                imports.push({ ...r, line: node.line });
                stats.imports++;
              }
            }
          }
          if (node.kind === 'rule') {
            if (node.selector) collectStyleVarRefs(node.selector);
            node.resolvedSelectors = resolveNestedSelectorList(node.selectors, parentSelectors);
            node.specificities = node.resolvedSelectors.map(s => calcSelectorSpecificity(s));
          }
          if (Array.isArray(node.declarations)) {
            markDuplicateDeclarations(node.declarations);
            for (const d of node.declarations) {
              const res = resolveStyleValue(d.value, varMap);
              if (res.changed && res.resolved !== d.value) {
                d.resolvedValue = res.resolved;
                d.resolvedColors = extractColorsFromStyleValue(res.resolved);
              }
              registerColors(d.colors, d.line);
              collectStyleVarRefs(d.value);
            }
          }
          if (Array.isArray(node.children) && node.children.length) {
            const nextParents = node.kind === 'rule'
              ? (node.resolvedSelectors || node.selectors)
              : parentSelectors;
            enrichNodes(node.children, nextParents);
          }
        }
      }
    }
    enrichNodes(rootParsed.nodes, []);

    for (const v of variables) {
      v.usageCount = varUsageCount.get(v.name) || 0;
      v.isUnused = v.usageCount === 0;
      if (v.isUnused) stats.unusedVariables++;
    }

    const bgLight = { r: 255, g: 255, b: 255, a: 1 };
    const bgDark = { r: 15, g: 23, b: 42, a: 1 };
    const palette = Array.from(paletteMap.values()).map(item => {
      const rgba = parseCssColorToRgba(item.color);
      return {
        ...item,
        rgba,
        hsl: rgba ? rgbaToHsl(rgba) : null,
        firstLine: item.lines[0] || 0,
        contrastLight: rgba ? calcWcagContrast(rgba, bgLight) : null,
        contrastDark: rgba ? calcWcagContrast(rgba, bgDark) : null
      };
    }).sort((a, b) => b.count - a.count);

    return {
      ext,
      nodes: rootParsed.nodes,
      variables,
      palette,
      imports,
      warnings,
      stats
    };
  }

  function createStyleSwatchEl(colorStr, size = 'sm') {
    const outer = document.createElement('span');
    outer.className = `style-swatch-checker ${size}`;
    outer.title = colorStr;
    const fill = document.createElement('span');
    fill.className = 'style-swatch-fill';
    fill.style.background = colorStr;
    outer.appendChild(fill);
    return outer;
  }

  function formatStyleCommentLines(rawComment) {
    if (!rawComment || typeof rawComment !== 'string') return [];
    const rawLines = rawComment.split(/\r?\n/);
    const out = [];
    for (const raw of rawLines) {
      let line = raw.replace(/^\s*\*[ \t]?/, '').trimEnd();
      if (/^\s*[=\-*~_#]{4,}\s*$/.test(line)) {
        line = '';
      }
      if (line === '') {
        if (out.length > 0 && out[out.length - 1] !== '') out.push('');
      } else {
        out.push(line);
      }
    }
    while (out.length && out[0] === '') out.shift();
    while (out.length && out[out.length - 1] === '') out.pop();
    return out;
  }

  function formatStyleNodeText(node, indent = 0) {
    const pad = '  '.repeat(indent);
    if (node.kind === 'declaration') {
      return `${pad}${node.prop}: ${node.value}${node.important ? ' !important' : ''};`;
    }
    if (node.kind === 'atrule') {
      const head = `${pad}${node.name}${node.params ? ' ' + node.params : ''}`;
      if (!node.declarations.length && !node.children.length) return `${head};`;
      const inner = [
        ...node.declarations.map(d => `${pad}  ${d.prop}: ${d.value}${d.important ? ' !important' : ''};`),
        ...node.children.map(ch => formatStyleNodeText(ch, indent + 1))
      ].join('\n');
      return `${head} {\n${inner}\n${pad}}`;
    }
    if (node.kind === 'rule') {
      const inner = [
        ...node.declarations.map(d => `${pad}  ${d.prop}: ${d.value}${d.important ? ' !important' : ''};`),
        ...node.children.map(ch => formatStyleNodeText(ch, indent + 1))
      ].join('\n');
      return `${pad}${node.selector} {\n${inner}\n${pad}}`;
    }
    return '';
  }

  function buildStyleContainer(parsed, options = {}) {
    const container = document.createElement('div');
    container.className = 'style-container';
    const baseFilePath = options.filePath || (typeof state !== 'undefined' ? state.activePath : '') || '';
    let activeTab = 'palette'; // 'palette' | 'rules'
    let onlyUnusedVars = false;

    const toolbar = document.createElement('div');
    toolbar.className = 'style-toolbar';
    const leftGroup = document.createElement('div');
    leftGroup.className = 'style-toolbar-group';

    const tabToggle = document.createElement('div');
    tabToggle.className = 'json-view-toggle';
    const paletteTabBtn = document.createElement('button');
    paletteTabBtn.type = 'button';
    paletteTabBtn.className = 'active';
    paletteTabBtn.textContent = '🎨 パレット & 変数';
    const rulesTabBtn = document.createElement('button');
    rulesTabBtn.type = 'button';
    rulesTabBtn.textContent = '🌳 ルール一覧';
    tabToggle.append(paletteTabBtn, rulesTabBtn);

    const filterWrap = document.createElement('div');
    filterWrap.className = 'json-filter-wrap';
    const filterInput = document.createElement('input');
    filterInput.type = 'text';
    filterInput.className = 'search-input json-filter-input';
    filterInput.placeholder = 'セレクタ・プロパティ・色・変数を絞り込み...';
    const filterClearBtn = document.createElement('button');
    filterClearBtn.type = 'button';
    filterClearBtn.className = 'json-filter-clear';
    filterClearBtn.textContent = '✕';
    filterClearBtn.title = '絞り込みをクリア';
    filterWrap.append(filterInput, filterClearBtn);

    const filterCountEl = document.createElement('span');
    filterCountEl.className = 'json-filter-count';

    const expandAllBtn = document.createElement('button');
    expandAllBtn.type = 'button';
    expandAllBtn.textContent = 'すべて展開';
    expandAllBtn.style.display = 'none';

    const collapseAllBtn = document.createElement('button');
    collapseAllBtn.type = 'button';
    collapseAllBtn.textContent = 'すべて折りたたむ';
    collapseAllBtn.style.display = 'none';

    leftGroup.append(tabToggle, filterWrap, filterCountEl, expandAllBtn, collapseAllBtn);

    const statsParts = [
      `${parsed.stats.rules.toLocaleString()} ルール`,
      `${parsed.stats.declarations.toLocaleString()} 宣言`,
      `${parsed.variables.length.toLocaleString()} 変数`,
      `${parsed.palette.length.toLocaleString()} 色`
    ];
    if (parsed.stats.atRules > 0) statsParts.push(`${parsed.stats.atRules.toLocaleString()} @ルール`);
    if (parsed.stats.unusedVariables > 0) statsParts.push(`未使用変数 ${parsed.stats.unusedVariables}`);
    if (parsed.stats.duplicateDecls > 0) statsParts.push(`重複宣言 ${parsed.stats.duplicateDecls}`);
    if (parsed.warnings.length > 0) statsParts.push(`⚠️ ${parsed.warnings.length} 警告`);
    const statsEl = document.createElement('span');
    statsEl.className = 'style-stats';
    statsEl.textContent = statsParts.join(' / ');
    toolbar.append(leftGroup, statsEl);
    container.appendChild(toolbar);

    if (parsed.warnings.length > 0) {
      const warnBanner = document.createElement('div');
      warnBanner.className = 'config-error-banner';
      const warnTitle = document.createElement('div');
      warnTitle.className = 'config-error-title';
      warnTitle.textContent = `⚠️ パース警告 (${parsed.warnings.length}件) — 該当箇所をスキップして表示しています`;
      const warnList = document.createElement('ul');
      warnList.className = 'config-error-list';
      parsed.warnings.slice(0, 10).forEach(w => {
        const li = document.createElement('li');
        li.textContent = `行 ${w.line}: ${w.message}`;
        warnList.appendChild(li);
      });
      if (parsed.warnings.length > 10) {
        const li = document.createElement('li');
        li.textContent = `…ほか ${parsed.warnings.length - 10} 件`;
        warnList.appendChild(li);
      }
      warnBanner.append(warnTitle, warnList);
      container.appendChild(warnBanner);
    }

    const body = document.createElement('div');
    body.className = 'style-body';

    // --- Tab 1: Palette & Variables ---
    const palettePanel = document.createElement('div');
    palettePanel.className = 'style-tab-panel';
    palettePanel.dataset.tab = 'palette';

    const colorSec = document.createElement('div');
    colorSec.className = 'style-section';
    const colorHead = document.createElement('div');
    colorHead.className = 'style-section-header';
    const colorHeadLeft = document.createElement('div');
    colorHeadLeft.className = 'style-head-left';
    colorHeadLeft.innerHTML = `<span>🎨 カラーパレット</span><span class="style-section-count">${parsed.palette.length} 色</span>`;
    colorHead.appendChild(colorHeadLeft);

    const colorCardEls = [];
    if (!parsed.palette.length) {
      colorSec.appendChild(colorHead);
      const empty = document.createElement('div');
      empty.className = 'style-empty';
      empty.textContent = '色リテラルは見つかりませんでした';
      colorSec.appendChild(empty);
    } else {
      let colorFmt = 'raw';
      let customBgRgba = null;
      let customBgLabel = '';
      const controls = document.createElement('div');
      controls.className = 'style-palette-controls';

      const bgSimWrap = document.createElement('div');
      bgSimWrap.className = 'style-bg-sim';
      bgSimWrap.title = '任意の背景色を指定して WCAG コントラスト比を試算';
      const bgLabel = document.createElement('span');
      bgLabel.className = 'style-bg-sim-label';
      bgLabel.textContent = '背景試算:';
      const bgPicker = document.createElement('input');
      bgPicker.type = 'color';
      bgPicker.className = 'style-bg-picker';
      bgPicker.value = '#f8fafc';
      bgPicker.title = 'カラーピッカーで背景色を選択';
      const bgInput = document.createElement('input');
      bgInput.type = 'text';
      bgInput.className = 'style-bg-input';
      bgInput.placeholder = '#hex / rgb() / 色名';
      bgInput.title = '背景色を入力 (例: #1e293b, rgb(241,245,249), slategray)';
      const bgClearBtn = document.createElement('button');
      bgClearBtn.type = 'button';
      bgClearBtn.className = 'json-act-btn style-bg-clear';
      bgClearBtn.textContent = '解除';
      bgClearBtn.style.display = 'none';
      bgSimWrap.append(bgLabel, bgPicker, bgInput, bgClearBtn);

      const fmtSelect = document.createElement('select');
      fmtSelect.className = 'style-mini-select';
      fmtSelect.title = 'カラー表記フォーマット';
      fmtSelect.innerHTML = '<option value="raw">元の表記</option><option value="hex">HEX</option><option value="rgb">RGB</option><option value="hsl">HSL</option>';

      const sortSelect = document.createElement('select');
      sortSelect.className = 'style-mini-select';
      sortSelect.title = 'カラー並び順';
      sortSelect.innerHTML = '<option value="count">使用回数順</option><option value="line">出現行順</option><option value="hue">色相順</option>';

      controls.append(bgSimWrap, fmtSelect, sortSelect);
      colorHead.appendChild(controls);
      colorSec.appendChild(colorHead);

      const grid = document.createElement('div');
      grid.className = 'style-palette-grid';

      const makeContrastPill = (bgText, cRes, titleText, bgSwatchColor = '') => {
        const pill = document.createElement('span');
        pill.className = `style-contrast-pill grade-${cRes.grade.toLowerCase().replace('+', 'plus')}`;
        if (bgSwatchColor) {
          pill.classList.add('is-custom');
          const dot = document.createElement('span');
          dot.className = 'style-contrast-dot';
          dot.style.background = bgSwatchColor;
          pill.appendChild(dot);
        }
        const txt = document.createElement('span');
        txt.textContent = `${bgText} ${cRes.ratio}:1 ${cRes.grade}`;
        pill.appendChild(txt);
        pill.title = titleText;
        return pill;
      };

      for (const item of parsed.palette) {
        const card = document.createElement('div');
        card.className = 'style-color-card';
        card.title = `クリックで "${item.color}" をコピー`;
        card.appendChild(createStyleSwatchEl(item.color, 'lg'));

        const info = document.createElement('div');
        info.className = 'style-color-info';

        const valRow = document.createElement('div');
        valRow.className = 'style-color-val-row';
        const valEl = document.createElement('div');
        valEl.className = 'style-color-val';
        valEl.textContent = item.color;

        const jumpBtn = document.createElement('button');
        jumpBtn.type = 'button';
        jumpBtn.className = 'style-color-jump';
        jumpBtn.textContent = '🔍';
        jumpBtn.title = 'ルール一覧でこの色を絞り込む';
        jumpBtn.onclick = (e) => {
          e.stopPropagation();
          filterInput.value = item.color;
          setTab('rules');
        };
        valRow.append(valEl, jumpBtn);

        const metaEl = document.createElement('div');
        metaEl.className = 'style-color-meta';
        metaEl.textContent = `${item.count}回使用 ・ L${item.lines.join(', L')}`;
        info.append(valRow, metaEl);

        let wcagRow = null;
        if (item.contrastLight && item.contrastDark) {
          wcagRow = document.createElement('div');
          wcagRow.className = 'style-wcag-row';
          wcagRow.append(
            makeContrastPill('白', item.contrastLight, `白背景 (#ffffff) に対する WCAG コントラスト比: ${item.contrastLight.ratio}:1 (${item.contrastLight.grade})`),
            makeContrastPill('暗', item.contrastDark, `暗背景 (#0f172a) に対する WCAG コントラスト比: ${item.contrastDark.ratio}:1 (${item.contrastDark.grade})`)
          );
          info.appendChild(wcagRow);
        }

        card.appendChild(info);
        card._item = item;
        card._updateCustomContrast = () => {
          if (!wcagRow || !item.rgba) return;
          const prevCustom = wcagRow.querySelector('.style-contrast-pill.is-custom');
          if (prevCustom) prevCustom.remove();
          if (customBgRgba) {
            const cRes = calcWcagContrast(item.rgba, customBgRgba);
            const pill = makeContrastPill(
              '指定',
              cRes,
              `指定背景 (${customBgLabel}) に対する WCAG コントラスト比: ${cRes.ratio}:1 (${cRes.grade})`,
              customBgLabel
            );
            wcagRow.appendChild(pill);
          }
        };
        card._getDisplayVal = () => formatCssColor(item.rgba, colorFmt, item.color);
        card._updateDisplay = () => {
          const formatted = card._getDisplayVal();
          valEl.textContent = formatted;
          card.title = `クリックで "${formatted}" をコピー`;
          card._searchText = `${item.color} ${formatted} L${item.lines.join(' ')}`.toLowerCase();
        };
        card._updateDisplay();

        card.onclick = () => {
          if (!navigator.clipboard) return;
          const copyVal = card._getDisplayVal();
          navigator.clipboard.writeText(copyVal).then(() => {
            valEl.textContent = '✅ コピー済み';
            setTimeout(() => { if (valEl.isConnected) valEl.textContent = card._getDisplayVal(); }, 1100);
          }).catch(() => {});
        };
        grid.appendChild(card);
        colorCardEls.push(card);
      }

      const applyCustomBg = (rawStr, syncPicker = true) => {
        const trimmed = (rawStr || '').trim();
        if (!trimmed) {
          customBgRgba = null;
          customBgLabel = '';
          bgInput.classList.remove('is-invalid');
          bgClearBtn.style.display = 'none';
          colorCardEls.forEach(c => c._updateCustomContrast());
          return;
        }
        const rgba = parseCssColorToRgba(trimmed);
        if (!rgba) {
          bgInput.classList.add('is-invalid');
          bgClearBtn.style.display = 'inline-flex';
          return;
        }
        bgInput.classList.remove('is-invalid');
        bgClearBtn.style.display = 'inline-flex';
        customBgRgba = rgba;
        customBgLabel = trimmed;
        if (syncPicker && rgba.a >= 0.999) {
          const hex = formatCssColor(rgba, 'hex', '');
          if (/^#[0-9a-f]{6}$/i.test(hex)) bgPicker.value = hex;
        }
        colorCardEls.forEach(c => c._updateCustomContrast());
      };

      bgPicker.addEventListener('input', () => {
        bgInput.value = bgPicker.value;
        applyCustomBg(bgPicker.value, false);
      });
      bgInput.addEventListener('input', () => {
        applyCustomBg(bgInput.value, true);
      });
      bgClearBtn.onclick = () => {
        bgInput.value = '';
        applyCustomBg('', false);
      };

      fmtSelect.onchange = () => {
        colorFmt = fmtSelect.value;
        colorCardEls.forEach(c => c._updateDisplay());
        if (activeTab === 'palette' && filterInput.value.trim()) applyStyleFilter(filterInput.value);
      };

      sortSelect.onchange = () => {
        const mode = sortSelect.value;
        colorCardEls.sort((ca, cb) => {
          const a = ca._item;
          const b = cb._item;
          if (mode === 'line') return a.firstLine - b.firstLine || b.count - a.count;
          if (mode === 'hue') {
            const ha = a.hsl ? (a.hsl.s < 8 ? 1000 + a.hsl.l : a.hsl.h) : 2000;
            const hb = b.hsl ? (b.hsl.s < 8 ? 1000 + b.hsl.l : b.hsl.h) : 2000;
            return ha - hb || b.count - a.count;
          }
          return b.count - a.count || a.firstLine - b.firstLine;
        });
        colorCardEls.forEach(c => grid.appendChild(c));
      };

      colorSec.appendChild(grid);
    }
    palettePanel.appendChild(colorSec);

    const varSec = document.createElement('div');
    varSec.className = 'style-section';
    const varHead = document.createElement('div');
    varHead.className = 'style-section-header';
    const varHeadLeft = document.createElement('div');
    varHeadLeft.className = 'style-head-left';
    varHeadLeft.innerHTML = `<span>🧩 変数・カスタムプロパティ</span><span class="style-section-count">${parsed.variables.length} 件</span>`;
    varHead.appendChild(varHeadLeft);
    if (parsed.stats.unusedVariables > 0) {
      const varControls = document.createElement('div');
      varControls.className = 'style-palette-controls';
      const unusedToggleBtn = document.createElement('button');
      unusedToggleBtn.type = 'button';
      unusedToggleBtn.className = 'style-qfilter-btn';
      unusedToggleBtn.textContent = `⚠ 未使用のみ (${parsed.stats.unusedVariables})`;
      unusedToggleBtn.title = 'このファイル内で参照が見つからない変数のみを表示';
      unusedToggleBtn.onclick = () => {
        onlyUnusedVars = !onlyUnusedVars;
        unusedToggleBtn.classList.toggle('active', onlyUnusedVars);
        applyStyleFilter(filterInput.value);
      };
      varControls.appendChild(unusedToggleBtn);
      varHead.appendChild(varControls);
    }
    varSec.appendChild(varHead);

    const varRowEls = [];
    if (!parsed.variables.length) {
      const empty = document.createElement('div');
      empty.className = 'style-empty';
      empty.textContent = '変数定義は見つかりませんでした';
      varSec.appendChild(empty);
    } else {
      const wrap = document.createElement('div');
      wrap.className = 'style-var-table-wrap';
      const table = document.createElement('table');
      table.className = 'style-var-table';
      table.innerHTML = '<thead><tr><th>変数名</th><th>定義値</th><th>解決値</th><th>スコープ</th><th>行</th></tr></thead>';
      const tbody = document.createElement('tbody');
      for (const v of parsed.variables) {
        const tr = document.createElement('tr');
        if (v.isUnused) tr.classList.add('is-unused-var');
        const tdName = document.createElement('td');
        const nameSpan = document.createElement('span');
        nameSpan.className = 'style-var-name';
        nameSpan.textContent = v.name;
        nameSpan.title = `クリックで "${v.name}" をコピー`;
        nameSpan.onclick = () => copyTextWithBtnFeedback(v.name, nameSpan, '✅ コピー済み');
        const kindBadge = document.createElement('span');
        kindBadge.className = 'style-var-kind';
        kindBadge.textContent = v.kind;
        tdName.append(nameSpan, kindBadge);
        if (v.isUnused) {
          const unusedBadge = document.createElement('span');
          unusedBadge.className = 'style-unused-badge';
          unusedBadge.textContent = '未使用';
          unusedBadge.title = 'このファイル内で参照が見つかりませんでした（別ファイルから参照される場合は除きます）';
          tdName.appendChild(unusedBadge);
        }

        const tdRaw = document.createElement('td');
        const rawWrap = document.createElement('span');
        rawWrap.className = 'style-val-cell';
        v.colors.forEach(c => rawWrap.appendChild(createStyleSwatchEl(c, 'sm')));
        const rawTxt = document.createElement('span');
        rawTxt.textContent = v.rawValue;
        rawWrap.appendChild(rawTxt);
        tdRaw.appendChild(rawWrap);

        const tdRes = document.createElement('td');
        if (v.resolvedValue !== null) {
          const resWrap = document.createElement('span');
          resWrap.className = 'style-val-cell';
          v.resolvedColors.forEach(c => resWrap.appendChild(createStyleSwatchEl(c, 'sm')));
          const resTxt = document.createElement('span');
          resTxt.textContent = v.resolvedValue;
          resWrap.appendChild(resTxt);
          tdRes.appendChild(resWrap);
        } else {
          tdRes.innerHTML = '<span style="color:var(--text-muted);">—</span>';
        }

        const tdScope = document.createElement('td');
        tdScope.className = 'style-scope-cell';
        tdScope.textContent = v.scope;
        tdScope.title = v.scope;

        const tdLine = document.createElement('td');
        tdLine.className = 'style-line-cell';
        tdLine.textContent = `L${v.line}`;

        tr._isUnused = !!v.isUnused;
        tr._searchText = `${v.name} ${v.rawValue} ${v.resolvedValue || ''} ${v.scope}${v.isUnused ? ' 未使用 unused' : ''}`.toLowerCase();
        tr.append(tdName, tdRaw, tdRes, tdScope, tdLine);
        tbody.appendChild(tr);
        varRowEls.push(tr);
      }
      table.appendChild(tbody);
      wrap.appendChild(table);
      varSec.appendChild(wrap);
    }
    palettePanel.appendChild(varSec);

    // --- Tab 2: Rules Tree ---
    const rulesPanel = document.createElement('div');
    rulesPanel.className = 'style-tab-panel';
    rulesPanel.dataset.tab = 'rules';
    rulesPanel.style.display = 'none';

    const rulesList = document.createElement('div');
    rulesList.className = 'style-rules-list';
    const collapsibleBlocks = [];

    function buildDeclRow(decl) {
      const row = document.createElement('div');
      row.className = 'style-decl-row';
      const main = document.createElement('div');
      main.className = 'style-decl-main';

      const propEl = document.createElement('span');
      propEl.className = 'style-decl-prop';
      propEl.textContent = decl.prop;
      const colonEl = document.createElement('span');
      colonEl.className = 'style-decl-colon';
      colonEl.textContent = ':';
      main.append(propEl, colonEl);

      const effectiveVal = (decl.resolvedValue !== null && decl.resolvedValue !== undefined) ? decl.resolvedValue : decl.value;
      const propLower = (decl.prop || '').toLowerCase();
      const valLower = (effectiveVal || '').toLowerCase().trim();

      if (valLower.includes('gradient(')) {
        const gradSw = document.createElement('span');
        gradSw.className = 'style-swatch is-sm';
        gradSw.title = `グラデーションプレビュー: ${effectiveVal}`;
        gradSw.style.background = effectiveVal;
        main.appendChild(gradSw);
      } else if (propLower === 'box-shadow' && !/^(none|inherit|initial|unset|revert)$/i.test(valLower)) {
        const shPrev = document.createElement('span');
        shPrev.className = 'style-shadow-preview';
        shPrev.title = `シャドウプレビュー: ${effectiveVal}`;
        shPrev.style.boxShadow = effectiveVal;
        main.appendChild(shPrev);
      } else if (propLower === 'border-radius' && !/^(0|0px|none|inherit|initial|unset|revert)$/i.test(valLower)) {
        const radPrev = document.createElement('span');
        radPrev.className = 'style-radius-preview';
        radPrev.title = `角丸プレビュー: ${effectiveVal}`;
        radPrev.style.borderRadius = effectiveVal;
        main.appendChild(radPrev);
      }

      decl.colors.forEach(c => main.appendChild(createStyleSwatchEl(c, 'sm')));
      const valEl = document.createElement('span');
      valEl.className = 'style-decl-val';
      valEl.textContent = decl.value;
      main.appendChild(valEl);

      if (decl.resolvedValue !== null) {
        const resChip = document.createElement('span');
        resChip.className = 'style-decl-resolved';
        resChip.title = '変数の解決値';
        decl.resolvedColors.forEach(c => resChip.appendChild(createStyleSwatchEl(c, 'sm')));
        const resSpan = document.createElement('span');
        resSpan.textContent = `= ${decl.resolvedValue}`;
        resChip.appendChild(resSpan);
        main.appendChild(resChip);
      }
      if (decl.important) {
        const imp = document.createElement('span');
        imp.className = 'style-imp-badge';
        imp.textContent = '!important';
        main.appendChild(imp);
      }
      if (decl.duplicateState === 'overridden') {
        row.classList.add('is-dup-overridden');
        const dup = document.createElement('span');
        dup.className = 'style-dup-badge is-overridden';
        dup.textContent = `⚠ L${decl.overriddenByLine}で上書き`;
        dup.title = `同一ルール内の L${decl.overriddenByLine} で同じプロパティが再宣言されています`;
        main.appendChild(dup);
      } else if (decl.duplicateState === 'override') {
        row.classList.add('is-dup-override');
        const dup = document.createElement('span');
        dup.className = 'style-dup-badge is-override';
        dup.textContent = `重複 (${decl.duplicateCount})`;
        dup.title = `同一ルール内で ${decl.duplicateCount} 回宣言されているプロパティの最終定義です`;
        main.appendChild(dup);
      }

      const actions = document.createElement('div');
      actions.className = 'style-decl-actions';
      const ln = document.createElement('span');
      ln.className = 'style-line-cell';
      ln.textContent = `L${decl.line}`;
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'json-act-btn';
      copyBtn.textContent = 'コピー';
      copyBtn.onclick = (e) => {
        e.stopPropagation();
        copyTextWithBtnFeedback(`${decl.prop}: ${decl.value}${decl.important ? ' !important' : ''};`, copyBtn);
      };
      actions.append(ln, copyBtn);

      row._hasColor = decl.colors.length > 0 || (decl.resolvedColors && decl.resolvedColors.length > 0) || valLower.includes('gradient(');
      row._hasVar = /var\(--|\$[A-Za-z0-9_-]|@[A-Za-z0-9_-]/.test(decl.value);
      row._hasImportant = !!decl.important;
      row._hasDuplicate = !!decl.duplicateState;
      row._searchText = `${decl.prop}: ${decl.value} ${decl.resolvedValue || ''} ${decl.comment || ''}${decl.duplicateState ? ' 重複 duplicate' : ''}`.toLowerCase();
      row.append(main, actions);
      return row;
    }

    function createImportActionEl(ref) {
      const wrap = document.createElement('span');
      wrap.className = 'style-import-actions';
      if (ref.isBuiltin) {
        const b = document.createElement('span');
        b.className = 'style-import-badge is-builtin';
        b.textContent = '📦 Sass組込';
        b.title = `Sass 組み込みモジュール: ${ref.rawRef}`;
        wrap.appendChild(b);
        return wrap;
      }
      if (ref.isExternal) {
        const a = document.createElement('a');
        a.className = 'json-act-btn style-import-btn';
        a.href = ref.rawRef;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = '🔗 外部';
        a.title = `外部URLを開く: ${ref.rawRef}`;
        a.onclick = (e) => e.stopPropagation();
        wrap.appendChild(a);
        return wrap;
      }
      const resolved = resolveStyleImportTarget(ref.rawRef, baseFilePath);
      if (resolved) {
        const prevBtn = document.createElement('button');
        prevBtn.type = 'button';
        prevBtn.className = 'json-act-btn style-import-btn';
        prevBtn.textContent = '👁️ プレビュー';
        prevBtn.title = `簡易プレビュー: ${resolved}`;
        prevBtn.onclick = (e) => {
          e.stopPropagation();
          if (typeof openPresPreviewModal === 'function') {
            openPresPreviewModal(resolved, '', prevBtn);
          } else if (typeof openFile === 'function') {
            openFile(resolved);
          }
        };
        const jumpBtn = document.createElement('button');
        jumpBtn.type = 'button';
        jumpBtn.className = 'json-act-btn style-import-btn';
        jumpBtn.textContent = '↗ 開く';
        jumpBtn.title = `ファイルを開く: ${resolved}`;
        jumpBtn.onclick = (e) => {
          e.stopPropagation();
          if (typeof openFile === 'function') openFile(resolved);
        };
        wrap.append(prevBtn, jumpBtn);
      } else {
        const miss = document.createElement('span');
        miss.className = 'style-import-badge is-missing';
        miss.textContent = '❓ 未解決';
        miss.title = baseFilePath
          ? `フォルダ内に "${ref.rawRef}" が見つかりません`
          : 'フォルダを開くと相対パス参照を解決できます';
        wrap.appendChild(miss);
      }
      return wrap;
    }

    function buildStyleNodeEl(node) {
      if (node.kind === 'declaration') {
        const card = document.createElement('div');
        card.className = 'style-rule';
        const row = buildDeclRow(node);
        card.appendChild(row);
        card._searchText = row._searchText;
        card._declRows = [row];
        card._childBlocks = [];
        return card;
      }

      const isAt = node.kind === 'atrule';
      const block = document.createElement('div');
      block.className = isAt ? 'style-at-block' : 'style-rule';

      const header = document.createElement('div');
      header.className = isAt ? 'style-at-header' : 'style-rule-header';
      const left = document.createElement('div');
      left.className = 'style-head-left';
      const chevron = document.createElement('span');
      chevron.className = 'style-chevron';
      chevron.textContent = '▼';
      left.appendChild(chevron);

      if (isAt) {
        const badge = document.createElement('span');
        badge.className = 'style-at-badge';
        badge.textContent = node.name;
        left.appendChild(badge);
        if (node.params) {
          const params = document.createElement('span');
          params.className = 'style-at-params';
          params.textContent = node.params;
          left.appendChild(params);
        }
      } else {
        const selWrap = document.createElement('div');
        selWrap.className = 'style-sel-list';
        node.selectors.forEach((s, idx) => {
          const chip = document.createElement('span');
          chip.className = 'style-sel-chip';
          const selText = document.createElement('span');
          selText.textContent = s;
          chip.appendChild(selText);
          const sp = node.specificities && node.specificities[idx];
          const resolvedSel = node.resolvedSelectors && node.resolvedSelectors[idx];
          if (sp) {
            const spBadge = document.createElement('span');
            spBadge.className = 'style-spec-badge';
            if (sp.a > 0) spBadge.classList.add('is-id');
            else if (sp.b >= 3) spBadge.classList.add('is-high');
            spBadge.textContent = sp.label;
            const tip = [`詳細度: ${sp.label} [ID:${sp.a} / Class・属性・擬似クラス:${sp.b} / 要素・擬似要素:${sp.c}]`];
            if (resolvedSel && resolvedSel !== s) tip.push(`展開セレクタ: ${resolvedSel}`);
            chip.title = tip.join('\n');
            chip.appendChild(spBadge);
          }
          selWrap.appendChild(chip);
        });
        left.appendChild(selWrap);
      }

      const right = document.createElement('div');
      right.className = 'style-head-right';
      if (isAt && Array.isArray(node.importRefs) && node.importRefs.length) {
        node.importRefs.forEach(ref => right.appendChild(createImportActionEl(ref)));
      }
      const countBadge = document.createElement('span');
      countBadge.className = 'style-section-count';
      const totalInner = node.declarations.length + node.children.length;
      countBadge.textContent = `${totalInner} 項目`;
      const ln = document.createElement('span');
      ln.className = 'style-line-cell';
      ln.textContent = `L${node.line}`;
      const copyBlockBtn = document.createElement('button');
      copyBlockBtn.type = 'button';
      copyBlockBtn.className = 'json-act-btn';
      copyBlockBtn.textContent = 'コピー';
      copyBlockBtn.title = 'このブロックをコピー';
      copyBlockBtn.onclick = (e) => {
        e.stopPropagation();
        copyTextWithBtnFeedback(formatStyleNodeText(node, 0), copyBlockBtn);
      };
      right.append(countBadge, ln, copyBlockBtn);
      header.append(left, right);

      const hasBody = node.declarations.length > 0 || node.children.length > 0 || !!node.comment;
      const bodyEl = document.createElement('div');
      bodyEl.className = isAt ? 'style-at-body' : 'style-rule-body';

      if (node.comment) {
        const cmtLines = formatStyleCommentLines(node.comment);
        if (cmtLines.length) {
          const cmtEl = document.createElement('div');
          cmtEl.className = 'style-comment-note';
          const isLong = cmtLines.length > 6;
          if (isLong) {
            cmtEl.classList.add('is-multiline');
            const bar = document.createElement('div');
            bar.className = 'style-comment-bar';
            const label = document.createElement('span');
            label.className = 'style-comment-label';
            label.textContent = `💬 コメント (${cmtLines.length}行)`;
            const toggleBtn = document.createElement('button');
            toggleBtn.type = 'button';
            toggleBtn.className = 'json-act-btn';
            toggleBtn.textContent = '折りたたむ';
            bar.append(label, toggleBtn);
            const pre = document.createElement('div');
            pre.className = 'style-comment-text';
            pre.textContent = cmtLines.join('\n');
            toggleBtn.onclick = (e) => {
              e.stopPropagation();
              const collapsed = cmtEl.classList.toggle('is-collapsed');
              toggleBtn.textContent = collapsed ? `全文を表示 (${cmtLines.length}行)` : '折りたたむ';
            };
            cmtEl.append(bar, pre);
          } else {
            cmtEl.classList.add('is-compact');
            const icon = document.createElement('span');
            icon.className = 'style-comment-icon';
            icon.textContent = '💬';
            const pre = document.createElement('div');
            pre.className = 'style-comment-text';
            pre.textContent = cmtLines.join('\n');
            cmtEl.append(icon, pre);
          }
          bodyEl.appendChild(cmtEl);
        }
      }

      const declRows = [];
      for (const d of node.declarations) {
        const rEl = buildDeclRow(d);
        declRows.push(rEl);
        bodyEl.appendChild(rEl);
      }

      const childBlocks = [];
      if (node.children.length) {
        const nestedWrap = isAt ? bodyEl : document.createElement('div');
        if (!isAt) nestedWrap.className = 'style-nested-wrap';
        for (const ch of node.children) {
          const chEl = buildStyleNodeEl(ch);
          childBlocks.push(chEl);
          nestedWrap.appendChild(chEl);
        }
        if (!isAt) bodyEl.appendChild(nestedWrap);
      }

      if (!hasBody) {
        chevron.style.visibility = 'hidden';
        bodyEl.style.display = 'none';
      } else {
        const setCollapsed = (next) => {
          const c = !!next;
          block.classList.toggle('collapsed', c);
          chevron.textContent = c ? '▶' : '▼';
          bodyEl.style.display = c ? 'none' : '';
        };
        block._setCollapsed = setCollapsed;
        block._isCollapsed = () => block.classList.contains('collapsed');
        header.onclick = () => setCollapsed(!block._isCollapsed());
        collapsibleBlocks.push(block);
      }

      block._isAtRule = isAt;
      block._searchHeader = isAt
        ? `${node.name} ${node.params} ${node.comment || ''}`.toLowerCase()
        : `${node.selector} ${(node.resolvedSelectors || []).join(' ')} ${node.comment || ''}`.toLowerCase();
      block._declRows = declRows;
      block._childBlocks = childBlocks;

      block.append(header, bodyEl);
      return block;
    }

    if (Array.isArray(parsed.imports) && parsed.imports.length > 0) {
      const impBar = document.createElement('div');
      impBar.className = 'style-import-bar';
      const impTitle = document.createElement('span');
      impTitle.className = 'style-import-bar-title';
      impTitle.textContent = `🔗 参照 (${parsed.imports.length})`;
      impBar.appendChild(impTitle);
      const impList = document.createElement('div');
      impList.className = 'style-import-bar-list';
      for (const ref of parsed.imports) {
        const chip = document.createElement('div');
        chip.className = 'style-import-chip';
        const dirSpan = document.createElement('span');
        dirSpan.className = 'style-import-dir';
        dirSpan.textContent = ref.directive;
        const pathSpan = document.createElement('span');
        pathSpan.className = 'style-import-ref';
        pathSpan.textContent = ref.rawRef;
        const lineSpan = document.createElement('span');
        lineSpan.className = 'style-line-cell';
        lineSpan.textContent = `L${ref.line}`;
        chip.append(dirSpan, pathSpan, lineSpan, createImportActionEl(ref));
        impList.appendChild(chip);
      }
      impBar.appendChild(impList);
      rulesPanel.appendChild(impBar);
    }

    let activeQuickFilter = 'all';
    const quickFilterBar = document.createElement('div');
    quickFilterBar.className = 'style-quick-filters';
    const qFilterDefs = [
      { id: 'all', label: 'すべて' },
      { id: 'color', label: '🎨 色あり' },
      { id: 'var', label: '🧩 変数あり' },
      { id: 'important', label: '⚡ !important' },
      { id: 'duplicate', label: parsed.stats.duplicateDecls > 0 ? `⚠ 重複宣言 (${parsed.stats.duplicateDecls})` : '⚠ 重複宣言' },
      { id: 'atrule', label: '@ ルール' }
    ];
    qFilterDefs.forEach(def => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'style-qfilter-btn' + (def.id === 'all' ? ' active' : '');
      btn.textContent = def.label;
      btn.onclick = () => {
        activeQuickFilter = def.id;
        quickFilterBar.querySelectorAll('.style-qfilter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        applyStyleFilter(filterInput.value);
      };
      quickFilterBar.appendChild(btn);
    });
    rulesPanel.appendChild(quickFilterBar);

    const rootNodeEls = [];
    if (!parsed.nodes.length) {
      const empty = document.createElement('div');
      empty.className = 'style-empty';
      empty.textContent = 'スタイルルールが見つかりませんでした';
      rulesList.appendChild(empty);
    } else {
      for (const n of parsed.nodes) {
        const elNode = buildStyleNodeEl(n);
        rootNodeEls.push(elNode);
        rulesList.appendChild(elNode);
      }
    }
    rulesPanel.appendChild(rulesList);

    body.append(palettePanel, rulesPanel);
    container.appendChild(body);

    function setTab(nextTab) {
      if (nextTab !== 'palette' && nextTab !== 'rules') return;
      activeTab = nextTab;
      const isPalette = activeTab === 'palette';
      paletteTabBtn.classList.toggle('active', isPalette);
      rulesTabBtn.classList.toggle('active', !isPalette);
      palettePanel.style.display = isPalette ? '' : 'none';
      rulesPanel.style.display = isPalette ? 'none' : '';
      expandAllBtn.style.display = isPalette ? 'none' : '';
      collapseAllBtn.style.display = isPalette ? 'none' : '';
      applyStyleFilter(filterInput.value);
    }
    container._setTab = setTab;
    paletteTabBtn.onclick = () => setTab('palette');
    rulesTabBtn.onclick = () => setTab('rules');

    expandAllBtn.onclick = () => collapsibleBlocks.forEach(b => b._setCollapsed && b._setCollapsed(false));
    collapseAllBtn.onclick = () => collapsibleBlocks.forEach(b => b._setCollapsed && b._setCollapsed(true));

    function rowMatchesQuickFilter(row, qf) {
      if (qf === 'all' || qf === 'atrule') return true;
      if (qf === 'color') return !!row._hasColor;
      if (qf === 'var') return !!row._hasVar;
      if (qf === 'important') return !!row._hasImportant;
      if (qf === 'duplicate') return !!row._hasDuplicate;
      return true;
    }

    function filterRuleBlock(blockEl, needle, qf = 'all') {
      if (blockEl._searchText !== undefined && !blockEl._searchHeader) {
        const hit = (!needle || blockEl._searchText.includes(needle))
          && (qf === 'all' || (qf !== 'atrule' && rowMatchesQuickFilter(blockEl._declRows[0], qf)));
        blockEl.style.display = hit ? '' : 'none';
        return hit ? 1 : 0;
      }
      const isAtMatch = qf !== 'atrule' || !!blockEl._isAtRule;
      const headerHit = !!needle && (blockEl._searchHeader || '').includes(needle);
      let hitCount = 0;
      for (const r of (blockEl._declRows || [])) {
        const textOk = !needle || headerHit || (r._searchText || '').includes(needle);
        const qfOk = isAtMatch && rowMatchesQuickFilter(r, qf);
        const rHit = textOk && qfOk;
        r.style.display = rHit ? '' : 'none';
        if (rHit) hitCount++;
      }
      for (const ch of (blockEl._childBlocks || [])) {
        const chNeedle = headerHit ? '' : needle;
        const chQf = (qf === 'atrule' && blockEl._isAtRule) ? 'all' : qf;
        hitCount += filterRuleBlock(ch, chNeedle, chQf);
      }
      if (qf === 'atrule' && blockEl._isAtRule && (!needle || headerHit || hitCount > 0)) {
        if (hitCount === 0) hitCount = 1;
      } else if (qf === 'all' && headerHit && hitCount === 0) {
        hitCount = 1;
      }
      const visible = hitCount > 0;
      blockEl.style.display = visible ? '' : 'none';
      if (visible && (needle || qf !== 'all') && typeof blockEl._setCollapsed === 'function') {
        blockEl._setCollapsed(false);
      }
      return hitCount;
    }

    function applyStyleFilter(rawQuery) {
      const q = (rawQuery || '').trim();
      filterClearBtn.style.display = q ? 'inline-flex' : 'none';
      const needle = q.toLowerCase();

      if (activeTab === 'palette') {
        if (!needle && !onlyUnusedVars) {
          colorCardEls.forEach(c => { c.style.display = ''; });
          varRowEls.forEach(r => { r.style.display = ''; });
          filterCountEl.textContent = '';
          return;
        }
        let hits = 0;
        colorCardEls.forEach(c => {
          const hit = !needle || c._searchText.includes(needle);
          c.style.display = hit ? '' : 'none';
          if (needle && hit) hits++;
        });
        varRowEls.forEach(r => {
          const textHit = !needle || r._searchText.includes(needle);
          const unusedOk = !onlyUnusedVars || !!r._isUnused;
          const hit = textHit && unusedOk;
          r.style.display = hit ? '' : 'none';
          if ((needle || onlyUnusedVars) && hit) hits++;
        });
        filterCountEl.textContent = hits > 0 ? `${hits.toLocaleString()} 件一致` : '該当なし';
      } else {
        if (!needle && activeQuickFilter === 'all') {
          rootNodeEls.forEach(b => filterRuleBlock(b, '', 'all'));
          filterCountEl.textContent = '';
          return;
        }
        let hits = 0;
        rootNodeEls.forEach(b => { hits += filterRuleBlock(b, needle, activeQuickFilter); });
        filterCountEl.textContent = hits > 0 ? `${hits.toLocaleString()} 件一致` : '該当なし';
      }
    }

    let filterComposing = false;
    filterInput.addEventListener('compositionstart', () => { filterComposing = true; });
    filterInput.addEventListener('compositionend', (e) => {
      filterComposing = false;
      applyStyleFilter(e.target.value);
    });
    filterInput.addEventListener('input', (e) => {
      if (filterComposing || e.isComposing) return;
      applyStyleFilter(e.target.value);
    });
    filterInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (filterInput.value) {
          filterInput.value = '';
          applyStyleFilter('');
        } else {
          filterInput.blur();
        }
      }
    });
    filterClearBtn.onclick = () => {
      filterInput.value = '';
      applyStyleFilter('');
      filterInput.focus();
    };

    return container;
  }

  function renderStyleView(text, ext, options = {}) {
    const label = ext.toUpperCase();
    const draw = () => {
      resetSubbarAll();
      state.csvPrintApi = null;
      addCompareAndRawMenuItems({
        isRaw: state.styleRaw,
        onRedraw: options.onRedraw || (() => renderStyleView(text, ext, options))
      });

      if (state.styleRaw) {
        el.currentTypeBadge.textContent = label;
        renderCodeView(text, ext, false);
        restoreOrMountCompareRightPane();
        return;
      }

      el.currentTypeBadge.textContent = label;
      const parsed = parseStylesheet(text, ext);
      const wrap = buildStyleContainer(parsed, { filePath: options.filePath || state.activePath });
      el.contentArea.innerHTML = '';
      el.contentArea.appendChild(wrap);
      if (state.splitCompare) wrapCompareWithRaw(text, ext);
      restoreOrMountCompareRightPane();
    };
    draw();
  }

  // --- Diff / Patch Viewer ---
  function stripDiffPrefix(p) {
    if (!p) return '';
    const s = p.trim().replace(/^"|"$/g, '');
    if (s === '/dev/null') return '/dev/null';
    return s.replace(/^[ab]\//, '');
  }

  function parsePatchDiff(text) {
    const lines = String(text || '').split(/\r?\n/);
    const files = [];
    const patchHeaderLines = [];
    let curFile = null;
    let curHunk = null;
    let oldRem = 0;
    let newRem = 0;
    let oldLineNo = 0;
    let newLineNo = 0;
    let seenAnyDiff = false;

    const ensureFile = (fallbackOld = '', fallbackNew = '') => {
      if (!curFile) {
        curFile = {
          oldPath: fallbackOld,
          newPath: fallbackNew,
          displayPath: fallbackNew || fallbackOld || '(diff)',
          status: 'modified',
          metaLines: [],
          hunks: [],
          addedCount: 0,
          deletedCount: 0
        };
        files.push(curFile);
      }
      return curFile;
    };

    const finalizeFile = (f) => {
      if (!f) return;
      const oldClean = stripDiffPrefix(f.oldPath);
      const newClean = stripDiffPrefix(f.newPath);
      if (f.status === 'modified') {
        if (oldClean === '/dev/null' && newClean && newClean !== '/dev/null') f.status = 'added';
        else if (newClean === '/dev/null' && oldClean && oldClean !== '/dev/null') f.status = 'deleted';
      }
      if (f.status === 'renamed' && oldClean && newClean && oldClean !== newClean) {
        f.displayPath = `${oldClean} → ${newClean}`;
      } else if (f.status === 'deleted') {
        f.displayPath = oldClean || newClean || f.displayPath;
      } else {
        f.displayPath = (newClean && newClean !== '/dev/null') ? newClean : (oldClean || f.displayPath);
      }
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const inHunk = !!(curHunk && (oldRem > 0 || newRem > 0));

      if (!inHunk) {
        const gitMatch = line.match(/^diff --git\s+(.+?)\s+(.+)$/);
        if (gitMatch) {
          seenAnyDiff = true;
          curHunk = null;
          if (curFile) finalizeFile(curFile);
          curFile = {
            oldPath: gitMatch[1],
            newPath: gitMatch[2],
            displayPath: stripDiffPrefix(gitMatch[2]) || stripDiffPrefix(gitMatch[1]),
            status: 'modified',
            metaLines: [],
            hunks: [],
            addedCount: 0,
            deletedCount: 0
          };
          files.push(curFile);
          continue;
        }

        const indexMatch = line.match(/^Index:\s+(.+)$/);
        if (indexMatch && i + 1 < lines.length && /^=+$/.test(lines[i + 1])) {
          seenAnyDiff = true;
          curHunk = null;
          if (curFile) finalizeFile(curFile);
          curFile = {
            oldPath: indexMatch[1],
            newPath: indexMatch[1],
            displayPath: indexMatch[1].trim(),
            status: 'modified',
            metaLines: [],
            hunks: [],
            addedCount: 0,
            deletedCount: 0
          };
          files.push(curFile);
          i++;
          continue;
        }

        if (line.startsWith('--- ') && i + 1 < lines.length && lines[i + 1].startsWith('+++ ')) {
          seenAnyDiff = true;
          const oldRaw = line.slice(4).split(/\t/)[0].trim();
          const newRaw = lines[i + 1].slice(4).split(/\t/)[0].trim();
          if (!curFile || curFile.hunks.length > 0) {
            if (curFile) finalizeFile(curFile);
            curFile = null;
            ensureFile(oldRaw, newRaw);
          } else {
            curFile.oldPath = oldRaw;
            curFile.newPath = newRaw;
          }
          curHunk = null;
          i++;
          continue;
        }
      }

      if (curFile && !inHunk) {
        if (/^new file mode\b/.test(line)) { curFile.status = 'added'; curFile.metaLines.push(line); continue; }
        if (/^deleted file mode\b/.test(line)) { curFile.status = 'deleted'; curFile.metaLines.push(line); continue; }
        if (/^rename from\s+(.+)/.test(line)) { curFile.status = 'renamed'; curFile.oldPath = line.replace(/^rename from\s+/, ''); curFile.metaLines.push(line); continue; }
        if (/^rename to\s+(.+)/.test(line)) { curFile.status = 'renamed'; curFile.newPath = line.replace(/^rename to\s+/, ''); curFile.metaLines.push(line); continue; }
        if (/^copy from\s+/.test(line) || /^copy to\s+/.test(line)) { curFile.metaLines.push(line); continue; }
        if (/^(index|old mode|new mode|similarity index|dissimilarity index)\b/.test(line)) { curFile.metaLines.push(line); continue; }
        if (/^Binary files\b.*differ$/.test(line) || /^GIT binary patch$/.test(line)) {
          curFile.status = 'binary';
          curFile.metaLines.push(line);
          continue;
        }
      }

      const hunkMatch = line.match(/^@@\s+-(\d+)(?:,(\d+))?\s+\+(\d+)(?:,(\d+))?\s+@@(.*)$/);
      if (hunkMatch) {
        seenAnyDiff = true;
        const f = ensureFile();
        oldLineNo = parseInt(hunkMatch[1], 10);
        oldRem = hunkMatch[2] !== undefined ? parseInt(hunkMatch[2], 10) : 1;
        newLineNo = parseInt(hunkMatch[3], 10);
        newRem = hunkMatch[4] !== undefined ? parseInt(hunkMatch[4], 10) : 1;
        curHunk = {
          header: line,
          oldStart: oldLineNo,
          newStart: newLineNo,
          context: (hunkMatch[5] || '').trim(),
          lines: []
        };
        f.hunks.push(curHunk);
        continue;
      }

      if (curHunk && (oldRem > 0 || newRem > 0 || line.startsWith('\\'))) {
        if (line.startsWith('+')) {
          curHunk.lines.push({ type: 'add', oldLine: null, newLine: newLineNo++, text: line.slice(1) });
          curFile.addedCount++;
          if (newRem > 0) newRem--;
        } else if (line.startsWith('-')) {
          curHunk.lines.push({ type: 'del', oldLine: oldLineNo++, newLine: null, text: line.slice(1) });
          curFile.deletedCount++;
          if (oldRem > 0) oldRem--;
        } else if (line.startsWith('\\')) {
          curHunk.lines.push({ type: 'noeol', oldLine: null, newLine: null, text: line });
        } else {
          const txt = line.startsWith(' ') ? line.slice(1) : line;
          curHunk.lines.push({ type: 'ctx', oldLine: oldLineNo++, newLine: newLineNo++, text: txt });
          if (oldRem > 0) oldRem--;
          if (newRem > 0) newRem--;
        }
        continue;
      }

      if (!seenAnyDiff && line.length > 0) {
        patchHeaderLines.push(line);
      }
    }

    if (curFile) finalizeFile(curFile);
    const totalAdded = files.reduce((s, f) => s + f.addedCount, 0);
    const totalDeleted = files.reduce((s, f) => s + f.deletedCount, 0);
    return { files, patchHeaderLines, totalAdded, totalDeleted };
  }

  function renderDiffSplitSideRowsHtml(hunk, side) {
    const isLeft = side === 'left';
    const headerHtml = isLeft
      ? `<span class="diff-hunk-text" title="${escapeHtml(hunk.header)}">${escapeHtml(hunk.header)}</span>`
      : '<span class="diff-hunk-text">&nbsp;</span>';
    let html = `<tr class="diff-hunk-row"><td colspan="2">${headerHtml}</td></tr>`;
    const lines = hunk.lines;
    let i = 0;
    while (i < lines.length) {
      const ln = lines[i];
      if (ln.type === 'ctx') {
        const lnNum = isLeft ? ln.oldLine : ln.newLine;
        html += `<tr><td class="vcs-diff-ln">${lnNum ?? ''}</td><td>${escapeHtml(ln.text)}</td></tr>`;
        i++;
      } else if (ln.type === 'noeol') {
        html += `<tr class="diff-noeol-row"><td class="vcs-diff-ln"></td><td>${escapeHtml(ln.text)}</td></tr>`;
        i++;
      } else {
        const dels = [];
        const adds = [];
        while (i < lines.length && lines[i].type === 'del') { dels.push(lines[i]); i++; }
        while (i < lines.length && lines[i].type === 'add') { adds.push(lines[i]); i++; }
        const maxLen = Math.max(dels.length, adds.length);
        for (let k = 0; k < maxLen; k++) {
          if (isLeft) {
            const d = dels[k];
            if (d) html += `<tr><td class="vcs-diff-ln vcs-diff-del">${d.oldLine ?? ''}</td><td class="vcs-diff-del">${escapeHtml(d.text)}</td></tr>`;
            else html += '<tr><td class="vcs-diff-ln vcs-diff-empty"></td><td class="vcs-diff-empty"></td></tr>';
          } else {
            const a = adds[k];
            if (a) html += `<tr><td class="vcs-diff-ln vcs-diff-add">${a.newLine ?? ''}</td><td class="vcs-diff-add">${escapeHtml(a.text)}</td></tr>`;
            else html += '<tr><td class="vcs-diff-ln vcs-diff-empty"></td><td class="vcs-diff-empty"></td></tr>';
          }
        }
      }
    }
    return html;
  }

  function renderDiffHunkRowsHtml(hunk, mode) {
    const colSpan = mode === 'split' ? 4 : 3;
    let html = `<tr class="diff-hunk-row"><td colspan="${colSpan}"><span class="diff-hunk-text" title="${escapeHtml(hunk.header)}">${escapeHtml(hunk.header)}</span></td></tr>`;
    const lines = hunk.lines;
    if (mode === 'unified') {
      for (const ln of lines) {
        if (ln.type === 'noeol') {
          html += `<tr class="diff-noeol-row"><td class="vcs-diff-ln"></td><td class="vcs-diff-ln"></td><td>${escapeHtml(ln.text)}</td></tr>`;
          continue;
        }
        const cls = ln.type === 'add' ? 'vcs-diff-add' : (ln.type === 'del' ? 'vcs-diff-del' : '');
        const prefix = ln.type === 'add' ? '+' : (ln.type === 'del' ? '-' : ' ');
        html += `<tr class="${cls}"><td class="vcs-diff-ln">${ln.oldLine ?? ''}</td><td class="vcs-diff-ln">${ln.newLine ?? ''}</td><td>${escapeHtml(prefix + ln.text)}</td></tr>`;
      }
      return html;
    }
    let i = 0;
    while (i < lines.length) {
      const ln = lines[i];
      if (ln.type === 'ctx') {
        html += `<tr><td class="vcs-diff-ln">${ln.oldLine ?? ''}</td><td>${escapeHtml(ln.text)}</td><td class="vcs-diff-ln">${ln.newLine ?? ''}</td><td>${escapeHtml(ln.text)}</td></tr>`;
        i++;
      } else if (ln.type === 'noeol') {
        html += `<tr class="diff-noeol-row"><td class="vcs-diff-ln"></td><td>${escapeHtml(ln.text)}</td><td class="vcs-diff-ln"></td><td>${escapeHtml(ln.text)}</td></tr>`;
        i++;
      } else {
        const dels = [];
        const adds = [];
        while (i < lines.length && lines[i].type === 'del') { dels.push(lines[i]); i++; }
        while (i < lines.length && lines[i].type === 'add') { adds.push(lines[i]); i++; }
        const maxLen = Math.max(dels.length, adds.length);
        for (let k = 0; k < maxLen; k++) {
          const d = dels[k];
          const a = adds[k];
          html += '<tr>';
          if (d) html += `<td class="vcs-diff-ln vcs-diff-del">${d.oldLine ?? ''}</td><td class="vcs-diff-del">${escapeHtml(d.text)}</td>`;
          else html += `<td class="vcs-diff-ln vcs-diff-empty"></td><td class="vcs-diff-empty"></td>`;
          if (a) html += `<td class="vcs-diff-ln vcs-diff-add">${a.newLine ?? ''}</td><td class="vcs-diff-add">${escapeHtml(a.text)}</td>`;
          else html += `<td class="vcs-diff-ln vcs-diff-empty"></td><td class="vcs-diff-empty"></td>`;
          html += '</tr>';
        }
      }
    }
    return html;
  }

  function buildDiffContainer(parsed, options = {}) {
    const container = document.createElement('div');
    container.className = 'diff-container' + (options.isRightPane ? ' is-right-pane' : '');
    let diffMode = options.isRightPane ? 'unified' : 'split';
    let wrapLines = !!state.codeWrapLines;

    const toolbar = document.createElement('div');
    toolbar.className = 'diff-toolbar';

    const summary = document.createElement('div');
    summary.className = 'diff-summary';
    summary.innerHTML = `<span class="diff-file-count">📄 ${parsed.files.length} ファイル</span><span class="vcs-diff-stats"><span class="vcs-stat-add">+${parsed.totalAdded}</span><span class="vcs-stat-del">-${parsed.totalDeleted}</span></span>`;

    const actions = document.createElement('div');
    actions.className = 'diff-toolbar-actions';

    let jumpSelect = null;
    if (parsed.files.length > 1) {
      jumpSelect = document.createElement('select');
      jumpSelect.className = 'diff-jump-select';
      jumpSelect.setAttribute('aria-label', 'ファイルへ移動');
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = 'ファイルへ移動...';
      jumpSelect.appendChild(placeholder);
      parsed.files.forEach((f, idx) => {
        const opt = document.createElement('option');
        opt.value = String(idx);
        opt.textContent = `${f.displayPath} (+${f.addedCount} / -${f.deletedCount})`;
        jumpSelect.appendChild(opt);
      });
      actions.appendChild(jumpSelect);
    }

    const splitBtn = document.createElement('button');
    splitBtn.type = 'button';
    splitBtn.className = 'diff-tool-btn';
    splitBtn.textContent = 'Split';
    const unifiedBtn = document.createElement('button');
    unifiedBtn.type = 'button';
    unifiedBtn.className = 'diff-tool-btn';
    unifiedBtn.textContent = 'Unified';

    const wrapBtn = document.createElement('button');
    wrapBtn.type = 'button';
    wrapBtn.className = 'diff-tool-btn';
    wrapBtn.textContent = '↩️ 折り返し';

    actions.append(splitBtn, unifiedBtn, wrapBtn);

    let expandAllBtn = null;
    let collapseAllBtn = null;
    if (parsed.files.length > 1) {
      expandAllBtn = document.createElement('button');
      expandAllBtn.type = 'button';
      expandAllBtn.className = 'diff-tool-btn';
      expandAllBtn.textContent = 'すべて展開';
      collapseAllBtn = document.createElement('button');
      collapseAllBtn.type = 'button';
      collapseAllBtn.className = 'diff-tool-btn';
      collapseAllBtn.textContent = 'すべて折りたたむ';
      actions.append(expandAllBtn, collapseAllBtn);
    }

    toolbar.append(summary, actions);

    const body = document.createElement('div');
    body.className = 'diff-body';

    const renderBody = () => {
      splitBtn.classList.toggle('active', diffMode === 'split');
      unifiedBtn.classList.toggle('active', diffMode === 'unified');
      wrapBtn.classList.toggle('active', wrapLines);
      container.classList.toggle('wrap-lines', wrapLines);
      container.classList.toggle('is-split', diffMode === 'split');
      body.innerHTML = '';

      if (parsed.patchHeaderLines.length > 0) {
        const details = document.createElement('details');
        details.className = 'diff-patch-header';
        const subj = parsed.patchHeaderLines.find(l => /^Subject:/i.test(l));
        const sumEl = document.createElement('summary');
        sumEl.textContent = subj ? `📧 ${subj}` : `📧 パッチメタ情報 (${parsed.patchHeaderLines.length} 行)`;
        const pre = document.createElement('pre');
        pre.textContent = parsed.patchHeaderLines.join('\n');
        details.append(sumEl, pre);
        body.appendChild(details);
      }

      if (!parsed.files.length) {
        const empty = document.createElement('div');
        empty.className = 'diff-empty-notice';
        empty.textContent = '有効な差分ハンクが見つかりませんでした。Raw表示で元のテキストを確認できます。';
        body.appendChild(empty);
        return;
      }

      const autoCollapse = parsed.files.length > 15;
      const statusLabelMap = {
        added: 'ADDED',
        deleted: 'DELETED',
        renamed: 'RENAMED',
        binary: 'BINARY',
        modified: 'MODIFIED'
      };

      parsed.files.forEach((f, idx) => {
        const card = document.createElement('section');
        card.className = 'diff-file-card';
        card.dataset.fileIndex = String(idx);

        const hdr = document.createElement('div');
        hdr.className = 'diff-file-header';
        const chev = document.createElement('span');
        chev.className = 'diff-file-chev';
        const badge = document.createElement('span');
        badge.className = `diff-status-badge is-${f.status}`;
        badge.textContent = statusLabelMap[f.status] || 'MODIFIED';
        const pathSpan = document.createElement('span');
        pathSpan.className = 'diff-file-path';
        pathSpan.textContent = f.displayPath;
        pathSpan.title = f.displayPath;
        const statsSpan = document.createElement('span');
        statsSpan.className = 'diff-file-stats';
        statsSpan.innerHTML = `<span class="vcs-stat-add">+${f.addedCount}</span> <span class="vcs-stat-del">-${f.deletedCount}</span>`;
        hdr.append(chev, badge, pathSpan, statsSpan);

        const content = document.createElement('div');
        content.className = 'diff-file-content';

        const setCollapsed = (collapsed) => {
          card.classList.toggle('collapsed', collapsed);
          chev.textContent = collapsed ? '▸' : '▾';
          content.style.display = collapsed ? 'none' : '';
        };
        card._setCollapsed = setCollapsed;
        hdr.addEventListener('click', () => setCollapsed(!card.classList.contains('collapsed')));

        if (f.status === 'binary') {
          const binDiv = document.createElement('div');
          binDiv.className = 'diff-binary-note';
          binDiv.textContent = f.metaLines.find(l => /Binary|GIT binary/i.test(l)) || 'バイナリファイルの変更';
          content.appendChild(binDiv);
        } else if (!f.hunks.length) {
          const metaDiv = document.createElement('div');
          metaDiv.className = 'diff-binary-note';
          metaDiv.textContent = f.metaLines.length ? f.metaLines.join(' / ') : '内容の変更はありません（モード変更など）';
          content.appendChild(metaDiv);
        } else if (diffMode === 'split' && !wrapLines) {
          const panes = document.createElement('div');
          panes.className = 'diff-split-panes';
          const colgroup = '<colgroup><col style="width:44px;"><col></colgroup>';
          const leftPane = document.createElement('div');
          leftPane.className = 'diff-split-pane is-left';
          const leftRows = f.hunks.map(h => renderDiffSplitSideRowsHtml(h, 'left')).join('');
          leftPane.innerHTML = `<table class="vcs-diff-table diff-file-table diff-split-side-table">${colgroup}<tbody>${leftRows}</tbody></table>`;
          const rightPane = document.createElement('div');
          rightPane.className = 'diff-split-pane is-right';
          const rightRows = f.hunks.map(h => renderDiffSplitSideRowsHtml(h, 'right')).join('');
          rightPane.innerHTML = `<table class="vcs-diff-table diff-file-table diff-split-side-table">${colgroup}<tbody>${rightRows}</tbody></table>`;
          panes.append(leftPane, rightPane);
          content.appendChild(panes);
        } else {
          const tableWrap = document.createElement('div');
          tableWrap.className = 'diff-table-wrap';
          const colgroup = diffMode === 'split'
            ? '<colgroup><col style="width:44px;"><col><col style="width:44px;"><col></colgroup>'
            : '<colgroup><col style="width:44px;"><col style="width:44px;"><col></colgroup>';
          const rowsHtml = f.hunks.map(h => renderDiffHunkRowsHtml(h, diffMode)).join('');
          tableWrap.innerHTML = `<table class="vcs-diff-table diff-file-table">${colgroup}<tbody>${rowsHtml}</tbody></table>`;
          content.appendChild(tableWrap);
        }

        setCollapsed(autoCollapse && idx >= 5);
        card.append(hdr, content);
        body.appendChild(card);
      });
    };

    splitBtn.onclick = () => { diffMode = 'split'; renderBody(); };
    unifiedBtn.onclick = () => { diffMode = 'unified'; renderBody(); };
    wrapBtn.onclick = () => { wrapLines = !wrapLines; renderBody(); };
    if (expandAllBtn) {
      expandAllBtn.onclick = () => body.querySelectorAll('.diff-file-card').forEach(c => c._setCollapsed && c._setCollapsed(false));
    }
    if (collapseAllBtn) {
      collapseAllBtn.onclick = () => body.querySelectorAll('.diff-file-card').forEach(c => c._setCollapsed && c._setCollapsed(true));
    }
    if (jumpSelect) {
      jumpSelect.onchange = () => {
        const idx = jumpSelect.value;
        if (!idx) return;
        const card = body.querySelector(`.diff-file-card[data-file-index="${idx}"]`);
        if (card) {
          if (card._setCollapsed) card._setCollapsed(false);
          card.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        jumpSelect.value = '';
      };
    }

    renderBody();
    container.append(toolbar, body);
    return container;
  }

  function renderDiffView(text, ext, options = {}) {
    const label = ext.toUpperCase();
    const draw = () => {
      resetSubbarAll();
      state.csvPrintApi = null;
      addCompareAndRawMenuItems({
        isRaw: state.diffRaw,
        onRedraw: options.onRedraw || (() => renderDiffView(text, ext, options))
      });

      if (state.diffRaw) {
        el.currentTypeBadge.textContent = label;
        renderCodeView(text, ext, false);
        restoreOrMountCompareRightPane();
        return;
      }

      el.currentTypeBadge.textContent = label;
      const parsed = parsePatchDiff(text);
      const wrap = buildDiffContainer(parsed, { filePath: options.filePath || state.activePath });
      el.contentArea.innerHTML = '';
      el.contentArea.appendChild(wrap);
      if (state.splitCompare) wrapCompareWithRaw(text, ext);
      restoreOrMountCompareRightPane();
    };
    draw();
  }

  // --- Log Viewer ---
  const LOG_TS_REGEX = /^(?:\[?\d{4}[-/]\d{2}[-/]\d{2}[T\s]\d{2}:\d{2}:\d{2}(?:[.,]\d+)?(?:Z|[+-]\d{2}:?\d{2})?\]?|\[?(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2}\s+\d{2}:\d{2}:\d{2}(?:\.\d+)?\]?|\[\d{2}:\d{2}:\d{2}(?:[.,]\d+)?\])/;

  function normalizeLogLevelToken(tok) {
    const u = String(tok || '').toUpperCase();
    if (/^(FATAL|CRITICAL|CRIT|ERROR|ERR|SEVERE|ALERT|EMERG|EXCEPTION)$/.test(u)) return 'error';
    if (/^(WARN|WARNING)$/.test(u)) return 'warn';
    if (/^(INFO|NOTICE)$/.test(u)) return 'info';
    if (/^(DEBUG|TRACE|VERBOSE|FINE|FINER|FINEST)$/.test(u)) return 'debug';
    return 'other';
  }

  function parseLogLines(text, acc = null) {
    const rawLines = String(text || '').split(/\r?\n/);
    if (acc && rawLines.length && rawLines[rawLines.length - 1] === '') {
      rawLines.pop();
    }
    const entries = acc ? acc.entries : [];
    const counts = acc ? acc.counts : { all: 0, error: 0, warn: 0, info: 0, debug: 0, other: 0 };
    let currentGroupId = acc ? acc.currentGroupId : 0;
    let lastParentEntry = acc ? acc.lastParentEntry : null;
    let stackGroupCount = acc ? acc.stackGroupCount : 0;
    const startLineNo = acc ? acc.nextLineNo : 1;

    for (let i = 0; i < rawLines.length; i++) {
      const raw = rawLines[i];
      const lineNo = startLineNo + i;
      let level = 'other';
      let tsLen = 0;
      let isContinuation = false;
      const trimmed = raw.trim();

      if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
        try {
          const obj = JSON.parse(trimmed);
          if (obj && typeof obj === 'object') {
            const lvlVal = obj.level ?? obj.severity ?? obj.lvl ?? obj.log_level ?? obj.status;
            if (typeof lvlVal === 'string') level = normalizeLogLevelToken(lvlVal);
            else if (typeof lvlVal === 'number') {
              if (lvlVal >= 50) level = 'error';
              else if (lvlVal >= 40) level = 'warn';
              else if (lvlVal >= 30) level = 'info';
              else if (lvlVal >= 10) level = 'debug';
            }
          }
        } catch (_) {}
      }

      if (level === 'other') {
        const tsMatch = raw.match(LOG_TS_REGEX);
        if (tsMatch) tsLen = tsMatch[0].length;
        const afterTs = raw.slice(tsLen, tsLen + 60);
        const lvlMatch = afterTs.match(/(?:^|[\s\[\(|])(FATAL|CRITICAL|CRIT|ERROR|ERR|SEVERE|ALERT|EMERG|WARNING|WARN|NOTICE|INFO|DEBUG|TRACE|VERBOSE)(?=[\s\]\)|:\-]|$)/i);
        if (lvlMatch) {
          level = normalizeLogLevelToken(lvlMatch[1]);
        }
      }

      if (tsLen === 0 && level === 'other' && lastParentEntry) {
        if (/^(?:\s+(?:at\s|File\s+"|in\s|\.{3}|\^+|---)|Caused by:|Traceback \(most recent call last\):|\t+)/.test(raw) || (lastParentEntry.level === 'error' && /^\s{2,}\S/.test(raw))) {
          isContinuation = true;
        }
      }

      if (isContinuation && lastParentEntry) {
        level = lastParentEntry.level;
        lastParentEntry.childCount++;
        if (lastParentEntry.childCount === 1) stackGroupCount++;
        entries.push({
          lineNo,
          raw,
          level,
          tsLen: 0,
          isContinuation: true,
          groupId: lastParentEntry.groupId
        });
      } else {
        currentGroupId++;
        const entry = {
          lineNo,
          raw,
          level,
          tsLen,
          isContinuation: false,
          groupId: currentGroupId,
          childCount: 0
        };
        entries.push(entry);
        lastParentEntry = trimmed ? entry : null;
      }

      counts.all++;
      counts[level]++;
    }

    return {
      entries,
      counts,
      stackGroupCount,
      currentGroupId,
      lastParentEntry,
      nextLineNo: startLineNo + rawLines.length
    };
  }

  function buildLogContainer(parsed, options = {}) {
    const container = document.createElement('div');
    container.className = 'log-container' + (options.isRightPane ? ' is-right-pane' : '');
    let activeLevel = 'all';
    let filterText = '';
    let wrapLines = !!state.codeWrapLines;
    let foldStacks = parsed.stackGroupCount > 0;
    let displayLimit = 1000;
    const expandedGroups = new Set();

    const toolbar = document.createElement('div');
    toolbar.className = 'log-toolbar';

    const pillsWrap = document.createElement('div');
    pillsWrap.className = 'log-level-pills';
    const pillDefs = [
      { key: 'all', label: 'ALL' },
      { key: 'error', label: 'ERROR' },
      { key: 'warn', label: 'WARN' },
      { key: 'info', label: 'INFO' },
      { key: 'debug', label: 'DEBUG' },
      { key: 'other', label: 'OTHER' }
    ];
    const pillBtns = new Map();
    for (const def of pillDefs) {
      const cnt = parsed.counts[def.key] || 0;
      if (def.key === 'other' && cnt === 0) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `log-level-pill is-${def.key}`;
      btn.innerHTML = `<span>${def.label}</span><span class="log-pill-count">${cnt.toLocaleString()}</span>`;
      btn.onclick = () => {
        activeLevel = (activeLevel === def.key && def.key !== 'all') ? 'all' : def.key;
        displayLimit = 1000;
        renderRows();
      };
      pillBtns.set(def.key, btn);
      pillsWrap.appendChild(btn);
    }

    const rightControls = document.createElement('div');
    rightControls.className = 'log-toolbar-controls';

    const filterWrap = document.createElement('div');
    filterWrap.className = 'log-filter-wrap';
    const filterInput = document.createElement('input');
    filterInput.type = 'text';
    filterInput.className = 'log-filter-input';
    filterInput.placeholder = 'ログを絞り込み...';
    const filterClear = document.createElement('button');
    filterClear.type = 'button';
    filterClear.className = 'log-filter-clear hidden';
    filterClear.textContent = '✕';
    filterClear.title = 'クリア';
    filterWrap.append(filterInput, filterClear);

    let stackToggleBtn = null;
    if (parsed.stackGroupCount > 0) {
      stackToggleBtn = document.createElement('button');
      stackToggleBtn.type = 'button';
      stackToggleBtn.className = 'diff-tool-btn';
      stackToggleBtn.onclick = () => {
        foldStacks = !foldStacks;
        expandedGroups.clear();
        renderRows();
      };
      rightControls.appendChild(stackToggleBtn);
    }

    const wrapBtn = document.createElement('button');
    wrapBtn.type = 'button';
    wrapBtn.className = 'diff-tool-btn';
    wrapBtn.textContent = '↩️ 折り返し';
    wrapBtn.onclick = () => { wrapLines = !wrapLines; renderRows(); };

    const countLabel = document.createElement('span');
    countLabel.className = 'log-visible-count';

    rightControls.prepend(filterWrap);
    rightControls.append(wrapBtn, countLabel);
    toolbar.append(pillsWrap, rightControls);

    const body = document.createElement('div');
    body.className = 'log-body';

    function getGroupText(gid) {
      const lines = [];
      for (let i = 0; i < parsed.entries.length; i++) {
        const ent = parsed.entries[i];
        if (ent.groupId === gid) lines.push(ent.raw);
      }
      return lines.join('\n');
    }

    const levelBadgeLabel = { error: 'ERR', warn: 'WRN', info: 'INF', debug: 'DBG', other: '---' };

    const renderRows = () => {
      for (const [key, btn] of pillBtns.entries()) {
        btn.classList.toggle('active', activeLevel === key);
      }
      if (stackToggleBtn) {
        stackToggleBtn.textContent = foldStacks ? '📚 トレース展開' : '📚 トレース折畳';
        stackToggleBtn.classList.toggle('active', foldStacks);
      }
      wrapBtn.classList.toggle('active', wrapLines);
      container.classList.toggle('wrap-lines', wrapLines);
      filterClear.classList.toggle('hidden', !filterText);

      const q = filterText.trim().toLowerCase();
      const filtered = parsed.entries.filter(ent => {
        if (activeLevel !== 'all' && ent.level !== activeLevel) return false;
        if (q && !ent.raw.toLowerCase().includes(q)) return false;
        return true;
      });

      countLabel.textContent = `${filtered.length.toLocaleString()} / ${parsed.entries.length.toLocaleString()} 行`;

      if (!filtered.length) {
        body.innerHTML = '<div class="diff-empty-notice">条件に一致するログ行はありません。</div>';
        return;
      }

      const shown = filtered.slice(0, displayLimit);
      const rowsHtml = shown.map(ent => {
        const lvlCls = `is-${ent.level}`;
        const isCollapsedChild = !q && ent.isContinuation && foldStacks && !expandedGroups.has(String(ent.groupId));
        const contCls = ent.isContinuation ? ' log-row-cont' : '';
        const hidCls = isCollapsedChild ? ' log-row-hidden' : '';
        const badge = ent.isContinuation
          ? '<span class="log-cont-mark">↳</span>'
          : `<span class="log-lvl-badge ${lvlCls}">${levelBadgeLabel[ent.level] || '---'}</span>`;
        let msgHtml = '';
        if (ent.tsLen > 0) {
          const tsPart = ent.raw.slice(0, ent.tsLen);
          const restPart = ent.raw.slice(ent.tsLen);
          msgHtml = `<span class="log-ts">${highlightMatchHtml(tsPart, q)}</span>${highlightMatchHtml(restPart, q)}`;
        } else {
          msgHtml = highlightMatchHtml(ent.raw, q) || ' ';
        }
        let toggleHtml = '';
        if (!q && !ent.isContinuation && ent.childCount > 0 && foldStacks) {
          const isExp = expandedGroups.has(String(ent.groupId));
          toggleHtml = ` <button type="button" class="log-stack-btn" data-group-id="${ent.groupId}">${isExp ? '▲ トレースを閉じる' : `▸ +${ent.childCount} 行のトレース`}</button>`;
        }
        return `<tr class="log-row ${lvlCls}${contCls}${hidCls}" data-line="${ent.lineNo}" data-group-id="${ent.groupId}"><td class="log-ln">${ent.lineNo}</td><td class="log-lvl-cell">${badge}</td><td class="log-msg">${msgHtml}${toggleHtml}</td></tr>`;
      }).join('');

      let moreHtml = '';
      if (filtered.length > shown.length) {
        const rem = filtered.length - shown.length;
        moreHtml = `<div class="log-more-bar"><span>残り ${rem.toLocaleString()} 行</span><button type="button" class="diff-tool-btn" id="logMoreNextBtn">さらに 1,000 行表示</button><button type="button" class="diff-tool-btn" id="logMoreAllBtn">すべて表示</button></div>`;
      }

      body.innerHTML = `<table class="log-table"><tbody>${rowsHtml}</tbody></table>${moreHtml}`;

      body.querySelectorAll('.log-stack-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const gid = btn.dataset.groupId;
          if (expandedGroups.has(gid)) expandedGroups.delete(gid);
          else expandedGroups.add(gid);
          renderRows();
        });
      });

      body.querySelectorAll('tr.log-row').forEach(tr => {
        tr.addEventListener('dblclick', () => {
          const gid = Number(tr.dataset.groupId);
          const ln = tr.dataset.line;
          const fullText = getGroupText(gid);
          openCellModal(`ログ詳細 (行 ${ln})`, fullText);
        });
      });

      const moreNext = body.querySelector('#logMoreNextBtn');
      if (moreNext) moreNext.onclick = () => { displayLimit += 1000; renderRows(); };
      const moreAll = body.querySelector('#logMoreAllBtn');
      if (moreAll) moreAll.onclick = () => { displayLimit = filtered.length; renderRows(); };
    };

    container._expandStackGroup = (gid) => {
      if (!gid) return;
      expandedGroups.add(String(gid));
      body.querySelectorAll(`tr.log-row-cont[data-group-id="${gid}"]`).forEach(r => r.classList.remove('log-row-hidden'));
    };

    let filterTimer = null;
    filterInput.addEventListener('input', () => {
      filterText = filterInput.value;
      if (filterTimer) clearTimeout(filterTimer);
      filterTimer = setTimeout(() => { displayLimit = 1000; renderRows(); }, 100);
    });
    filterClear.addEventListener('click', () => {
      filterText = '';
      filterInput.value = '';
      displayLimit = 1000;
      renderRows();
      filterInput.focus();
    });

    renderRows();
    container.appendChild(toolbar);
    if (options.partialBannerEl) {
      container.appendChild(options.partialBannerEl);
    }
    container.appendChild(body);
    return container;
  }

  const LOG_FULL_LOAD_LIMIT = 2 * 1024 * 1024;
  const LOG_CHUNK_BYTES = 1024 * 1024;
  const VIRTUAL_CHUNK_BYTES = 512 * 1024;
  const VIRTUAL_MAX_WINDOW_BYTES = 1536 * 1024;
  const VIRTUAL_SCAN_BYTES = 4 * 1024 * 1024;

  function computeVirtualWindowLayout(scrollTop, viewH, totalRows, rowH, overscan, maxVirtualH = 400000) {
    const safeTotal = Math.max(1, totalRows);
    const safeViewH = Math.max(80, viewH);
    const totalVirtualH = Math.min(safeTotal * rowH, maxVirtualH);
    const visCount = Math.max(1, Math.ceil(safeViewH / rowH));
    const maxScroll = Math.max(1, totalVirtualH - safeViewH);
    const ratio = totalVirtualH <= safeViewH ? 0 : Math.max(0, Math.min(1, scrollTop / maxScroll));
    const maxFirstVis = Math.max(0, safeTotal - visCount);
    const firstVis = Math.min(maxFirstVis, Math.round(ratio * maxFirstVis));
    const targetStart = Math.max(0, firstVis - overscan);
    const targetEnd = Math.min(safeTotal - 1, firstVis + visCount + overscan);
    return { totalVirtualH, visCount, maxFirstVis, firstVis, targetStart, targetEnd, ratio };
  }

  function computeVirtualPads(scrollTop, layout, drawStart, drawEnd, rowH) {
    const renderedCount = drawStart <= drawEnd ? (drawEnd - drawStart + 1) : 0;
    const renderedH = renderedCount * rowH;
    const remPad = Math.max(0, layout.totalVirtualH - renderedH);
    let topPad = 0;
    if (renderedCount > 0) {
      const offsetBefore = (layout.firstVis - drawStart) * rowH;
      topPad = Math.max(0, Math.min(remPad, Math.round(scrollTop - offsetBefore)));
    } else {
      topPad = Math.max(0, Math.min(remPad, Math.round(scrollTop)));
    }
    const bottomPad = Math.max(0, remPad - topPad);
    return { topPad, bottomPad };
  }

  function calcVirtualJumpScrollTop(targetIdx, viewH, totalRows, rowH, maxVirtualH = 400000) {
    const safeTotal = Math.max(1, totalRows);
    const safeViewH = Math.max(80, viewH);
    const totalVirtualH = Math.min(safeTotal * rowH, maxVirtualH);
    const visCount = Math.max(1, Math.ceil(safeViewH / rowH));
    const maxFirstVis = Math.max(0, safeTotal - visCount);
    const clampedIdx = Math.max(0, Math.min(maxFirstVis, targetIdx));
    if (maxFirstVis <= 0 || totalVirtualH <= safeViewH) return 0;
    return Math.round((clampedIdx / maxFirstVis) * (totalVirtualH - safeViewH));
  }

  function createVirtualFileSession(file, options = {}) {
    const utf8Decoder = new TextDecoder('utf-8');
    const decodeBytes = typeof options.decodeBytes === 'function'
      ? options.decodeBytes
      : (u8) => utf8Decoder.decode(u8);

    const findLastNewlineByte = (u8) => {
      for (let i = u8.length - 1; i >= 0; i--) {
        if (u8[i] === 0x0A) return i;
      }
      return -1;
    };
    const findFirstNewlineByte = (u8) => {
      for (let i = 0; i < u8.length; i++) {
        if (u8[i] === 0x0A) return i;
      }
      return -1;
    };
    const countNewlines = (u8) => {
      let c = 0;
      for (let i = 0; i < u8.length; i++) {
        if (u8[i] === 0x0A) c++;
      }
      return c;
    };
    const splitLinesClean = (text, isEof) => {
      if (!text) return [];
      let s = text;
      if (s.endsWith('\r\n')) s = s.slice(0, -2);
      else if (s.endsWith('\n')) s = s.slice(0, -1);
      else if (!isEof && s.endsWith('\r')) s = s.slice(0, -1);
      return s.split(/\r?\n/);
    };

    const session = {
      file,
      chunks: [],
      flatLines: [],
      startByte: 0,
      endByte: 0,
      startLine: 1,
      endLine: 1,
      startLineExact: true,
      checkpoints: [{ byte: 0, line: 1 }],
      scannedByte: 0,
      scannedLine: 1,
      exactTotalLines: null,
      avgBytesPerLine: 128,
      headerLineText: ''
    };

    const updateAvgFromScan = () => {
      if (session.scannedByte > 0 && session.scannedLine > 1) {
        session.avgBytesPerLine = Math.max(4, session.scannedByte / (session.scannedLine - 1));
      }
    };

    const recordSequentialScan = (fromByte, u8) => {
      if (fromByte !== session.scannedByte || !u8.length) return;
      const nls = countNewlines(u8);
      session.scannedByte += u8.length;
      session.scannedLine += nls;
      session.checkpoints.push({ byte: session.scannedByte, line: session.scannedLine });
      if (session.scannedByte >= file.size) {
        const endsWithNl = u8[u8.length - 1] === 0x0A;
        session.exactTotalLines = endsWithNl ? Math.max(1, session.scannedLine - 1) : session.scannedLine;
      }
      updateAvgFromScan();
    };

    const rebuildFlat = () => {
      if (!session.chunks.length) {
        session.flatLines = [];
        session.startByte = 0;
        session.endByte = 0;
        session.startLine = 1;
        session.endLine = 1;
        return;
      }
      const merged = [];
      for (let i = 0; i < session.chunks.length; i++) {
        const arr = session.chunks[i].lines;
        for (let j = 0; j < arr.length; j++) merged.push(arr[j]);
      }
      session.flatLines = merged;
      session.startByte = session.chunks[0].startByte;
      session.endByte = session.chunks[session.chunks.length - 1].endByte;
      session.startLine = session.chunks[0].startLine;
      session.endLine = session.startLine + Math.max(0, merged.length - 1);
    };

    const totalWindowBytes = () => {
      let s = 0;
      for (let i = 0; i < session.chunks.length; i++) s += session.chunks[i].byteLen;
      return s;
    };

    const readAlignedForward = async (fromByte, targetBytes) => {
      if (fromByte >= file.size) return null;
      let span = targetBytes;
      let u8 = null;
      let rawEnd = 0;
      while (true) {
        rawEnd = Math.min(file.size, fromByte + span);
        const buf = await file.slice(fromByte, rawEnd).arrayBuffer();
        u8 = new Uint8Array(buf);
        if (rawEnd >= file.size) break;
        const lastNl = findLastNewlineByte(u8);
        if (lastNl !== -1) {
          u8 = u8.subarray(0, lastNl + 1);
          break;
        }
        if (span >= 8 * 1024 * 1024) break;
        span *= 2;
      }
      if (!u8.length) return null;
      recordSequentialScan(fromByte, u8);
      const endByte = fromByte + u8.length;
      const text = decodeBytes(u8);
      const lines = splitLinesClean(text, endByte >= file.size);
      return { startByte: fromByte, endByte, byteLen: u8.length, lines };
    };

    const readAlignedBackward = async (toByte, targetBytes) => {
      if (toByte <= 0) return null;
      let span = targetBytes;
      let u8 = null;
      let actualStart = 0;
      while (true) {
        const rawStart = Math.max(0, toByte - span);
        const buf = await file.slice(rawStart, toByte).arrayBuffer();
        u8 = new Uint8Array(buf);
        if (rawStart === 0) {
          actualStart = 0;
          break;
        }
        const firstNl = findFirstNewlineByte(u8);
        if (firstNl !== -1 && firstNl + 1 < u8.length) {
          u8 = u8.subarray(firstNl + 1);
          actualStart = rawStart + firstNl + 1;
          break;
        }
        if (span >= 8 * 1024 * 1024) {
          actualStart = rawStart;
          break;
        }
        span *= 2;
      }
      if (!u8.length) return null;
      const text = decodeBytes(u8);
      const lines = splitLinesClean(text, toByte >= file.size);
      return { startByte: actualStart, endByte: toByte, byteLen: u8.length, lines };
    };

    const ensureHeaderLine = async () => {
      if (session.headerLineText) return session.headerLineText;
      const buf = await file.slice(0, Math.min(file.size, 65536)).arrayBuffer();
      const u8 = new Uint8Array(buf);
      const nl = findFirstNewlineByte(u8);
      const headU8 = nl !== -1 ? u8.subarray(0, nl + 1) : u8;
      session.headerLineText = decodeBytes(headU8);
      return session.headerLineText;
    };

    const computeExactLineAtByte = async (targetByte) => {
      if (targetByte <= 0) return { line: 1, exact: true };
      if (targetByte > session.scannedByte) {
        return { line: Math.max(1, Math.round(targetByte / session.avgBytesPerLine) + 1), exact: false };
      }
      const cps = session.checkpoints;
      let lo = 0;
      let hi = cps.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (cps[mid].byte <= targetByte) lo = mid;
        else hi = mid - 1;
      }
      const cp = cps[lo];
      if (cp.byte === targetByte) return { line: cp.line, exact: true };
      const buf = await file.slice(cp.byte, targetByte).arrayBuffer();
      const nls = countNewlines(new Uint8Array(buf));
      return { line: cp.line + nls, exact: true };
    };

    const init = async () => {
      session.chunks = [];
      session.startLineExact = true;
      const c1 = await readAlignedForward(0, VIRTUAL_CHUNK_BYTES);
      if (c1) {
        c1.startLine = 1;
        session.chunks.push(c1);
        if (c1.endByte < file.size) {
          const c2 = await readAlignedForward(c1.endByte, VIRTUAL_CHUNK_BYTES);
          if (c2) {
            c2.startLine = 1 + c1.lines.length;
            session.chunks.push(c2);
          }
        }
      }
      rebuildFlat();
      if (session.flatLines.length > 0 && !session.headerLineText) {
        session.headerLineText = session.flatLines[0] + '\n';
      }
    };

    const shiftDown = async () => {
      if (session.endByte >= file.size) return false;
      const next = await readAlignedForward(session.endByte, VIRTUAL_CHUNK_BYTES);
      if (!next || !next.lines.length) return false;
      next.startLine = session.startLine + session.flatLines.length;
      session.chunks.push(next);
      while (session.chunks.length > 1 && totalWindowBytes() > VIRTUAL_MAX_WINDOW_BYTES) {
        session.chunks.shift();
      }
      rebuildFlat();
      return true;
    };

    const shiftUp = async () => {
      if (session.startByte <= 0) return false;
      const prev = await readAlignedBackward(session.startByte, VIRTUAL_CHUNK_BYTES);
      if (!prev || !prev.lines.length) return false;
      prev.startLine = Math.max(1, session.startLine - prev.lines.length);
      session.chunks.unshift(prev);
      while (session.chunks.length > 1 && totalWindowBytes() > VIRTUAL_MAX_WINDOW_BYTES) {
        session.chunks.pop();
      }
      rebuildFlat();
      return true;
    };

    const loadWindowAroundByte = async (centerByte, knownLine = null, isExact = false) => {
      const clamped = Math.max(0, Math.min(file.size, Math.floor(centerByte)));
      if (clamped <= VIRTUAL_CHUNK_BYTES) {
        await init();
        return;
      }
      const rawBefore = Math.max(0, clamped - Math.floor(VIRTUAL_CHUNK_BYTES / 2));
      let winStart = rawBefore;
      if (rawBefore > 0) {
        const probeEnd = Math.min(file.size, rawBefore + 65536);
        const probeBuf = await file.slice(rawBefore, probeEnd).arrayBuffer();
        const probeU8 = new Uint8Array(probeBuf);
        const firstNl = findFirstNewlineByte(probeU8);
        if (firstNl !== -1 && rawBefore + firstNl + 1 < file.size) {
          winStart = rawBefore + firstNl + 1;
        }
      }

      const newChunks = [];
      const c1 = await readAlignedForward(winStart, VIRTUAL_CHUNK_BYTES);
      if (c1) {
        newChunks.push(c1);
        if (c1.endByte < file.size) {
          const c2 = await readAlignedForward(c1.endByte, VIRTUAL_CHUNK_BYTES);
          if (c2) newChunks.push(c2);
        }
      }
      if (!newChunks.length) return;

      let startLineVal = 1;
      let exactFlag = isExact;
      if (isExact && typeof knownLine === 'number' && clamped >= winStart) {
        const prefixBuf = await file.slice(winStart, clamped).arrayBuffer();
        const beforeLines = countNewlines(new Uint8Array(prefixBuf));
        startLineVal = Math.max(1, knownLine - beforeLines);
      } else {
        const info = await computeExactLineAtByte(winStart);
        startLineVal = info.line;
        exactFlag = info.exact;
      }

      newChunks[0].startLine = startLineVal;
      if (newChunks.length > 1) {
        newChunks[1].startLine = startLineVal + newChunks[0].lines.length;
      }
      session.chunks = newChunks;
      session.startLineExact = exactFlag;
      rebuildFlat();
    };

    const seekByRatio = async (ratio) => {
      const r = Math.max(0, Math.min(1, Number(ratio) || 0));
      const approxByte = Math.floor(file.size * r);
      if (approxByte >= session.startByte && approxByte <= session.endByte) return false;
      if (r >= 0.98) {
        await jumpToTail();
        return true;
      }
      if (r <= 0.01) {
        await init();
        return true;
      }
      await loadWindowAroundByte(approxByte, null, false);
      return true;
    };

    const jumpToLine = async (targetLineInput, onProgress) => {
      let targetLine = Math.max(1, Math.floor(Number(targetLineInput) || 1));
      if (targetLine === 1) {
        await init();
        return { targetLocalIdx: 0, actualLine: 1 };
      }

      let iter = 0;
      while (session.scannedLine <= targetLine && session.scannedByte < file.size) {
        const nextEnd = Math.min(file.size, session.scannedByte + VIRTUAL_SCAN_BYTES);
        const buf = await file.slice(session.scannedByte, nextEnd).arrayBuffer();
        recordSequentialScan(session.scannedByte, new Uint8Array(buf));
        iter++;
        if (onProgress) onProgress(session.scannedByte, file.size);
        if (iter % 2 === 0) await new Promise(res => setTimeout(res, 0));
      }

      if (session.exactTotalLines !== null && targetLine > session.exactTotalLines) {
        targetLine = session.exactTotalLines;
      }

      const cps = session.checkpoints;
      let lo = 0;
      let hi = cps.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (cps[mid].line <= targetLine) lo = mid;
        else hi = mid - 1;
      }
      const cp = cps[lo];
      let targetByte = cp.byte;
      if (cp.line < targetLine) {
        const nextCpByte = (lo + 1 < cps.length) ? cps[lo + 1].byte : file.size;
        const buf = await file.slice(cp.byte, nextCpByte).arrayBuffer();
        const u8 = new Uint8Array(buf);
        let curLine = cp.line;
        for (let i = 0; i < u8.length; i++) {
          if (u8[i] === 0x0A) {
            curLine++;
            if (curLine === targetLine) {
              targetByte = cp.byte + i + 1;
              break;
            }
          }
        }
      }

      await loadWindowAroundByte(targetByte, targetLine, true);
      const localIdx = Math.max(0, Math.min(session.flatLines.length - 1, targetLine - session.startLine));
      return { targetLocalIdx: localIdx, actualLine: targetLine };
    };

    const jumpToTail = async (onProgress) => {
      let iter = 0;
      while (session.scannedByte < file.size) {
        const nextEnd = Math.min(file.size, session.scannedByte + VIRTUAL_SCAN_BYTES);
        const buf = await file.slice(session.scannedByte, nextEnd).arrayBuffer();
        recordSequentialScan(session.scannedByte, new Uint8Array(buf));
        iter++;
        if (onProgress) onProgress(session.scannedByte, file.size);
        if (iter % 2 === 0) await new Promise(res => setTimeout(res, 0));
      }
      const c2 = await readAlignedBackward(file.size, VIRTUAL_CHUNK_BYTES);
      if (!c2) return;
      const chunks = [c2];
      if (c2.startByte > 0) {
        const c1 = await readAlignedBackward(c2.startByte, VIRTUAL_CHUNK_BYTES);
        if (c1) chunks.unshift(c1);
      }
      const firstStartByte = chunks[0].startByte;
      const info = await computeExactLineAtByte(firstStartByte);
      let startLineVal = info.line;
      let exactFlag = info.exact;
      if (!exactFlag) {
        const totalEst = getLineCountInfo().count;
        const totalInWin = chunks.reduce((acc, c) => acc + c.lines.length, 0);
        startLineVal = Math.max(1, totalEst - totalInWin + 1);
      }
      chunks[0].startLine = startLineVal;
      if (chunks.length > 1) chunks[1].startLine = startLineVal + chunks[0].lines.length;
      session.chunks = chunks;
      session.startLineExact = exactFlag;
      rebuildFlat();
    };

    const getLineCountInfo = () => {
      if (session.exactTotalLines !== null) {
        return { count: session.exactTotalLines, isExact: true };
      }
      const est = Math.max(session.endLine, Math.round(file.size / session.avgBytesPerLine));
      return { count: est, isExact: false };
    };

    const getLoadedText = () => session.flatLines.join('\n');

    const searchLines = async (opts = {}) => {
      const needle = String(opts.query || '').trim().toLowerCase();
      const rawPreFilter = opts.rawPreFilter !== false;
      const maxResults = opts.maxResults || 5000;
      const skipFirstLine = !!opts.skipFirstLine;
      const lineMatcher = opts.lineMatcher || null;
      const onProgress = opts.onProgress || null;
      const signal = opts.signal || null;

      let offset = 0;
      let lineNo = 1;
      let carryU8 = new Uint8Array(0);
      const matches = [];
      let truncated = false;
      let aborted = false;
      let iter = 0;

      while (offset < file.size) {
        if (signal && signal.aborted) { aborted = true; break; }
        const nextEnd = Math.min(file.size, offset + VIRTUAL_SCAN_BYTES);
        const buf = await file.slice(offset, nextEnd).arrayBuffer();
        const u8 = new Uint8Array(buf);
        if (offset === session.scannedByte) {
          recordSequentialScan(offset, u8);
        }
        const isEof = nextEnd >= file.size;

        let combined;
        if (carryU8.length > 0) {
          combined = new Uint8Array(carryU8.length + u8.length);
          combined.set(carryU8, 0);
          combined.set(u8, carryU8.length);
        } else {
          combined = u8;
        }

        let processU8;
        if (isEof) {
          processU8 = combined;
          carryU8 = new Uint8Array(0);
        } else {
          let lastNl = -1;
          for (let i = combined.length - 1; i >= 0; i--) {
            if (combined[i] === 0x0A) { lastNl = i; break; }
          }
          if (lastNl === -1) {
            carryU8 = combined;
            offset = nextEnd;
            iter++;
            if (onProgress) onProgress(offset, file.size, matches.length);
            if (iter % 2 === 0) await new Promise(res => setTimeout(res, 0));
            continue;
          }
          processU8 = combined.subarray(0, lastNl + 1);
          carryU8 = combined.slice(lastNl + 1);
        }

        const text = decodeBytes(processU8);
        const lines = splitLinesClean(text, isEof);
        for (let i = 0; i < lines.length; i++) {
          const curLineNo = lineNo++;
          if (skipFirstLine && curLineNo === 1) continue;
          const lineText = lines[i];
          if (!lineText) continue;
          if (rawPreFilter && needle && !lineText.toLowerCase().includes(needle)) continue;
          const hit = lineMatcher ? lineMatcher(lineText, curLineNo) : lineText;
          if (hit !== null && hit !== false && hit !== undefined) {
            if (opts.expandArrays && Array.isArray(hit)) {
              for (let h = 0; h < hit.length; h++) {
                matches.push(hit[h]);
                if (matches.length >= maxResults) { truncated = true; break; }
              }
              if (truncated) break;
            } else {
              matches.push(hit);
              if (matches.length >= maxResults) {
                truncated = true;
                break;
              }
            }
          }
        }

        offset = nextEnd;
        iter++;
        if (onProgress) onProgress(offset, file.size, matches.length);
        if (truncated) break;
        if (iter % 2 === 0) await new Promise(res => setTimeout(res, 0));
      }

      return { matches, truncated, aborted, scannedBytes: offset, totalBytes: file.size };
    };

    return {
      file,
      state: session,
      init,
      shiftDown,
      shiftUp,
      seekByRatio,
      jumpToLine,
      jumpToTail,
      ensureHeaderLine,
      getLineCountInfo,
      getLoadedText,
      searchLines
    };
  }

  function createVirtualNavBanner(options) {
    const banner = document.createElement('div');
    banner.className = 'log-partial-banner';

    const msg = document.createElement('span');
    const updateStatus = (startLine, endLine, lineCountInfo, isExactPos) => {
      const totalStr = lineCountInfo.isExact
        ? `${lineCountInfo.count.toLocaleString()} 行`
        : `約 ${lineCountInfo.count.toLocaleString()} 行`;
      const rangeStr = isExactPos
        ? `${startLine.toLocaleString()}〜${endLine.toLocaleString()} 行目`
        : `約 ${startLine.toLocaleString()}〜${endLine.toLocaleString()} 行目`;
      msg.textContent = `表示中: ${rangeStr} / 全体 ${totalStr}`;
    };
    updateStatus(options.startLine || 1, options.endLine || 1, options.lineCountInfo || { count: 1, isExact: false }, options.isExactPos !== false);

    const actions = document.createElement('div');
    actions.className = 'log-partial-actions';

    const headBtn = document.createElement('button');
    headBtn.type = 'button';
    headBtn.className = 'diff-tool-btn';
    headBtn.textContent = '⏮ 先頭へ';
    headBtn.onclick = () => options.onJumpHead && options.onJumpHead();

    const jumpForm = document.createElement('form');
    jumpForm.className = 'vnav-jump-form';
    const jumpInput = document.createElement('input');
    jumpInput.type = 'number';
    jumpInput.min = '1';
    jumpInput.className = 'vnav-jump-input';
    jumpInput.placeholder = '行番号';
    jumpInput.title = '指定した行番号へ移動';
    const jumpBtn = document.createElement('button');
    jumpBtn.type = 'submit';
    jumpBtn.className = 'diff-tool-btn';
    jumpBtn.textContent = '移動';
    const statusSpan = document.createElement('span');
    statusSpan.className = 'vnav-status';

    jumpForm.onsubmit = async (e) => {
      e.preventDefault();
      const val = parseInt(jumpInput.value, 10);
      if (!val || val < 1 || !options.onJumpLine) return;
      jumpBtn.disabled = true;
      try {
        await options.onJumpLine(val, (done, total) => {
          const pct = total > 0 ? Math.min(99, Math.round((done / total) * 100)) : 0;
          statusSpan.textContent = `検索中… ${pct}%`;
        });
      } finally {
        statusSpan.textContent = '';
        jumpBtn.disabled = false;
      }
    };
    jumpForm.append(jumpInput, jumpBtn);

    const tailBtn = document.createElement('button');
    tailBtn.type = 'button';
    tailBtn.className = 'diff-tool-btn';
    tailBtn.textContent = '⏭ 末尾へ';
    tailBtn.onclick = async () => {
      if (!options.onJumpTail) return;
      tailBtn.disabled = true;
      try {
        await options.onJumpTail((done, total) => {
          const pct = total > 0 ? Math.min(99, Math.round((done / total) * 100)) : 0;
          statusSpan.textContent = `計算中… ${pct}%`;
        });
      } finally {
        statusSpan.textContent = '';
        tailBtn.disabled = false;
      }
    };

    actions.append(headBtn, jumpForm, tailBtn, statusSpan);
    banner.append(msg, actions);
    banner._updateStatus = updateStatus;
    return banner;
  }

  async function renderLogFile(file, ext, filePath) {
    if (file.size <= LOG_FULL_LOAD_LIMIT) {
      const text = await file.text();
      updateFileMeta(file.size, text);
      renderLogView(text, ext, { filePath });
      return;
    }

    const session = createVirtualFileSession(file);
    await session.init();

    const draw = () => {
      resetSubbarAll();
      state.csvPrintApi = null;
      addCompareAndRawMenuItems({
        isRaw: state.logRaw,
        onRedraw: draw
      });
      el.currentTypeBadge.textContent = ext.toUpperCase();

      if (state.logRaw) {
        renderVirtualCodeView(session, ext, { resetControls: false });
        return;
      }

      const wrap = buildVirtualLogContainer(session, { filePath });
      el.contentArea.innerHTML = '';
      el.contentArea.appendChild(wrap);
      restoreOrMountCompareRightPane();
    };
    draw();
  }

  function buildVirtualLogContainer(session, options = {}) {
    const container = document.createElement('div');
    container.className = 'log-container is-virtual';
    let activeLevel = 'all';
    let filterText = '';
    let wrapLines = !!state.codeWrapLines;

    const ROW_H = 24;
    const MAX_VIRTUAL_H = 400000;
    const levelBadgeLabel = { error: 'ERR', warn: 'WRN', info: 'INF', debug: 'DBG', other: '---' };

    let parsed = null;
    let filtered = [];
    let fullLogSearch = null;
    let fullLogSearchSignal = null;
    let fetchSeq = 0;
    let isFetching = false;
    let seekTimer = null;

    const toolbar = document.createElement('div');
    toolbar.className = 'log-toolbar';

    const pillsWrap = document.createElement('div');
    pillsWrap.className = 'log-level-pills';
    const pillDefs = [
      { key: 'all', label: 'ALL' },
      { key: 'error', label: 'ERROR' },
      { key: 'warn', label: 'WARN' },
      { key: 'info', label: 'INFO' },
      { key: 'debug', label: 'DEBUG' },
      { key: 'other', label: 'OTHER' }
    ];
    const pillBtns = new Map();
    for (const def of pillDefs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `log-level-pill is-${def.key}`;
      btn.innerHTML = `<span>${def.label}</span><span class="log-pill-count">0</span>`;
      btn.onclick = () => {
        activeLevel = (activeLevel === def.key && def.key !== 'all') ? 'all' : def.key;
        if (activeLevel === 'all' && !filterInput.value.trim()) {
          clearFullLogSearch();
        } else {
          runFullLogSearch();
        }
      };
      pillBtns.set(def.key, btn);
      pillsWrap.appendChild(btn);
    }

    const rightControls = document.createElement('div');
    rightControls.className = 'log-toolbar-controls';
    const filterWrap = document.createElement('div');
    filterWrap.className = 'log-filter-wrap';
    const filterInput = document.createElement('input');
    filterInput.type = 'text';
    filterInput.className = 'log-filter-input';
    filterInput.placeholder = '全行から絞り込み (Enter)…';
    filterInput.title = 'ファイル全体からログを検索 (Enterで実行)';
    const filterClear = document.createElement('button');
    filterClear.type = 'button';
    filterClear.className = 'log-filter-clear hidden';
    filterClear.textContent = '✕';
    filterWrap.append(filterInput, filterClear);

    const searchRunBtn = document.createElement('button');
    searchRunBtn.type = 'button';
    searchRunBtn.className = 'diff-tool-btn';
    searchRunBtn.textContent = '🔍 絞込';
    searchRunBtn.title = 'ファイル全体から絞り込み (Enter)';

    const searchClearBtn = document.createElement('button');
    searchClearBtn.type = 'button';
    searchClearBtn.className = 'diff-tool-btn';
    searchClearBtn.textContent = '✕ 解除';
    searchClearBtn.style.display = 'none';

    const wrapBtn = document.createElement('button');
    wrapBtn.type = 'button';
    wrapBtn.className = 'diff-tool-btn';
    wrapBtn.textContent = '↩️ 折り返し';
    wrapBtn.onclick = () => { wrapLines = !wrapLines; renderVisible(); };

    const countLabel = document.createElement('span');
    countLabel.className = 'log-visible-count';
    rightControls.append(filterWrap, searchRunBtn, searchClearBtn, wrapBtn, countLabel);
    toolbar.append(pillsWrap, rightControls);

    const body = document.createElement('div');
    body.className = 'log-body';
    const table = document.createElement('table');
    table.className = 'log-table';
    const tbody = document.createElement('tbody');
    table.appendChild(tbody);
    body.appendChild(table);

    const updateLogFullSearchUi = () => {
      const isSearching = !!(fullLogSearchSignal && !fullLogSearchSignal.aborted);
      if (!isSearching) searchRunBtn.textContent = '🔍 絞込';
      searchClearBtn.style.display = (fullLogSearch || isSearching) ? '' : 'none';
      searchClearBtn.textContent = isSearching ? '✕ 中止' : '✕ 解除';
    };

    const recomputeFiltered = () => {
      if (fullLogSearch) {
        filtered = fullLogSearch.entries;
        const limText = fullLogSearch.truncated ? ' (上限5,000件)' : (fullLogSearch.aborted ? ' (中断)' : '');
        countLabel.textContent = `絞込結果: ${filtered.length.toLocaleString()} 件${limText}`;
      } else {
        filtered = parsed.entries;
        countLabel.textContent = `表示範囲: ${parsed.entries.length.toLocaleString()} 行`;
      }
    };

    const rebuildParsed = () => {
      parsed = parseLogLines(session.getLoadedText());
      const baseLine = session.state.startLine;
      for (let i = 0; i < parsed.entries.length; i++) {
        parsed.entries[i].lineNo = baseLine + i;
      }
      for (const [key, btn] of pillBtns.entries()) {
        const cnt = parsed.counts[key] || 0;
        const cntEl = btn.querySelector('.log-pill-count');
        if (cntEl) cntEl.textContent = cnt.toLocaleString();
      }
      recomputeFiltered();
    };

    const clearFullLogSearch = () => {
      if (fullLogSearchSignal) { fullLogSearchSignal.aborted = true; fullLogSearchSignal = null; }
      fullLogSearch = null;
      activeLevel = 'all';
      filterText = '';
      filterInput.value = '';
      updateLogFullSearchUi();
      recomputeFiltered();
      body.scrollTop = 0;
      renderVisible();
    };

    const runFullLogSearch = async () => {
      if (fullLogSearchSignal) fullLogSearchSignal.aborted = true;
      const q = filterInput.value.trim();
      filterText = filterInput.value;
      if (!q && activeLevel === 'all') {
        clearFullLogSearch();
        return;
      }
      const targetLevel = activeLevel;
      const sig = { aborted: false };
      fullLogSearchSignal = sig;
      searchRunBtn.textContent = '検索中… 0%';
      updateLogFullSearchUi();
      try {
        const res = await session.searchLines({
          query: q,
          rawPreFilter: !!q,
          maxResults: 5000,
          signal: sig,
          onProgress: (done, total, hitCount) => {
            if (sig.aborted) return;
            const pct = total > 0 ? Math.min(99, Math.round((done / total) * 100)) : 0;
            searchRunBtn.textContent = `検索中… ${pct}% (${hitCount.toLocaleString()})`;
          },
          lineMatcher: (lineText, physLineNo) => {
            const p = parseLogLines(lineText);
            const ent = p.entries[0];
            if (!ent) return null;
            if (targetLevel !== 'all' && ent.level !== targetLevel) return null;
            ent.lineNo = physLineNo;
            return ent;
          }
        });
        if (fullLogSearchSignal !== sig) return;
        fullLogSearchSignal = null;
        fullLogSearch = { query: q, level: targetLevel, entries: res.matches, truncated: res.truncated, aborted: res.aborted };
        updateLogFullSearchUi();
        recomputeFiltered();
        body.scrollTop = 0;
        renderVisible();
      } catch (err) {
        if (fullLogSearchSignal === sig) fullLogSearchSignal = null;
        updateLogFullSearchUi();
      }
    };

    const banner = createVirtualNavBanner({
      startLine: session.state.startLine,
      endLine: session.state.endLine,
      lineCountInfo: session.getLineCountInfo(),
      isExactPos: session.state.startLineExact,
      onJumpHead: async () => {
        if (seekTimer) { clearTimeout(seekTimer); seekTimer = null; }
        if (fullLogSearchSignal) { fullLogSearchSignal.aborted = true; fullLogSearchSignal = null; }
        fullLogSearch = null;
        activeLevel = 'all';
        filterText = '';
        filterInput.value = '';
        updateLogFullSearchUi();
        fetchSeq++;
        await session.init();
        rebuildParsed();
        body.scrollTop = 0;
        renderVisible();
      },
      onJumpLine: async (lineNum, onProgress) => {
        if (seekTimer) { clearTimeout(seekTimer); seekTimer = null; }
        if (fullLogSearchSignal) { fullLogSearchSignal.aborted = true; fullLogSearchSignal = null; }
        fullLogSearch = null;
        activeLevel = 'all';
        filterText = '';
        filterInput.value = '';
        updateLogFullSearchUi();
        const mySeq = ++fetchSeq;
        const res = await session.jumpToLine(lineNum, onProgress);
        if (mySeq !== fetchSeq) return;
        rebuildParsed();
        const curInfo = session.getLineCountInfo();
        const vh = body.clientHeight > 80 ? body.clientHeight : 500;
        body.scrollTop = calcVirtualJumpScrollTop(res.actualLine - 1, vh, curInfo.count, ROW_H, MAX_VIRTUAL_H);
        renderVisible();
      },
      onJumpTail: async (onProgress) => {
        if (seekTimer) { clearTimeout(seekTimer); seekTimer = null; }
        if (fullLogSearchSignal) { fullLogSearchSignal.aborted = true; fullLogSearchSignal = null; }
        fullLogSearch = null;
        activeLevel = 'all';
        filterText = '';
        filterInput.value = '';
        updateLogFullSearchUi();
        fetchSeq++;
        await session.jumpToTail(onProgress);
        rebuildParsed();
        const curInfo = session.getLineCountInfo();
        const vh = body.clientHeight > 80 ? body.clientHeight : 500;
        body.scrollTop = calcVirtualJumpScrollTop(curInfo.count, vh, curInfo.count, ROW_H, MAX_VIRTUAL_H);
        renderVisible();
        body.scrollTop = Math.max(0, body.scrollHeight - body.clientHeight);
      }
    });

    const triggerAsyncFetch = (fn) => {
      if (isFetching) return;
      isFetching = true;
      const mySeq = fetchSeq;
      fn().then((changed) => {
        isFetching = false;
        if (changed && mySeq === fetchSeq) {
          rebuildParsed();
          renderVisible();
        }
      }).catch(() => { isFetching = false; });
    };

    const renderVisible = () => {
      for (const [key, btn] of pillBtns.entries()) {
        btn.classList.toggle('active', activeLevel === key);
      }
      wrapBtn.classList.toggle('active', wrapLines);
      container.classList.toggle('wrap-lines', wrapLines);
      filterClear.classList.toggle('hidden', !filterText);

      const curInfo = session.getLineCountInfo();
      updateFileMeta(session.file.size, null, null, curInfo);
      banner._updateStatus(session.state.startLine, session.state.endLine, curInfo, session.state.startLineExact);

      if (fullLogSearch) {
        const q = (fullLogSearch.query || '').toLowerCase();
        if (!filtered.length) {
          tbody.innerHTML = '<tr><td colspan="3" style="padding:20px;text-align:center;color:var(--text-muted);">条件一致するログ行はありません。</td></tr>';
          return;
        }
        const activeFind = (state.findEnabled && state.findQuery && state.findMatches[state.findIndex]) ? state.findMatches[state.findIndex] : null;
        const hasDocFind = !!(state.findEnabled && state.findQuery);
        tbody.innerHTML = filtered.map((ent, idx) => {
          const lvlCls = `is-${ent.level}`;
          const badge = `<span class="log-lvl-badge ${lvlCls}">${levelBadgeLabel[ent.level] || '---'}</span>`;
          const isCur = !!(activeFind && activeFind.lineNo === ent.lineNo);
          const msgHtml = hasDocFind
            ? (ent.tsLen > 0
                ? `<span class="log-ts">${highlightFindMatchHtml(ent.raw.slice(0, ent.tsLen), state.findQuery, state.findCase, isCur)}</span>${highlightFindMatchHtml(ent.raw.slice(ent.tsLen), state.findQuery, state.findCase, isCur)}`
                : (highlightFindMatchHtml(ent.raw, state.findQuery, state.findCase, isCur) || ' '))
            : (ent.tsLen > 0
                ? `<span class="log-ts">${highlightMatchHtml(ent.raw.slice(0, ent.tsLen), q)}</span>${highlightMatchHtml(ent.raw.slice(ent.tsLen), q)}`
                : (highlightMatchHtml(ent.raw, q) || ' '));
          return `<tr class="log-row ${lvlCls}" data-line="${ent.lineNo}" data-filtered-idx="${idx}"><td class="log-ln">${ent.lineNo}</td><td class="log-lvl-cell">${badge}</td><td class="log-msg">${msgHtml}</td></tr>`;
        }).join('');
        return;
      }

      const totalLines = Math.max(1, curInfo.count);
      const viewH = body.clientHeight > 80 ? body.clientHeight : 500;
      const scrollTop = body.scrollTop;
      const layout = computeVirtualWindowLayout(scrollTop, viewH, totalLines, ROW_H, 25, MAX_VIRTUAL_H);

      const winStartIdx = session.state.startLine - 1;
      const winLen = parsed.entries.length;
      const winEndIdx = winStartIdx + Math.max(0, winLen - 1);

      if (layout.targetEnd > winEndIdx && layout.targetEnd <= winEndIdx + 400 && session.state.endByte < session.file.size) {
        triggerAsyncFetch(() => session.shiftDown());
      } else if (layout.targetStart < winStartIdx && layout.targetStart >= winStartIdx - 400 && session.state.startByte > 0) {
        triggerAsyncFetch(() => session.shiftUp());
      } else if (layout.targetStart > winEndIdx || layout.targetEnd < winStartIdx) {
        if (seekTimer) clearTimeout(seekTimer);
        seekTimer = setTimeout(() => {
          const mySeq = ++fetchSeq;
          session.seekByRatio(layout.ratio).then((changed) => {
            if (changed && mySeq === fetchSeq) {
              rebuildParsed();
              renderVisible();
            }
          });
        }, 70);
      } else {
        if (winEndIdx - layout.targetEnd < 200 && session.state.endByte < session.file.size) {
          triggerAsyncFetch(() => session.shiftDown());
        } else if (layout.targetStart - winStartIdx < 200 && session.state.startByte > 0) {
          triggerAsyncFetch(() => session.shiftUp());
        }
      }

      const drawStart = Math.max(layout.targetStart, winStartIdx);
      const drawEnd = Math.min(layout.targetEnd, winEndIdx);
      const { topPad: topH, bottomPad: bottomH } = computeVirtualPads(scrollTop, layout, drawStart, drawEnd, ROW_H);

      const parts = [];
      parts.push(`<tr class="log-vspacer is-top"><td colspan="3" style="height:${topH}px"></td></tr>`);
      const activeFind = (state.findEnabled && state.findQuery && state.findMatches[state.findIndex]) ? state.findMatches[state.findIndex] : null;
      const hasDocFind = !!(state.findEnabled && state.findQuery);
      if (drawStart <= drawEnd && winLen > 0) {
        for (let g = drawStart; g <= drawEnd; g++) {
          const ent = parsed.entries[g - winStartIdx];
          if (!ent) continue;
          const lvlCls = `is-${ent.level}`;
          const badge = `<span class="log-lvl-badge ${lvlCls}">${levelBadgeLabel[ent.level] || '---'}</span>`;
          const isCur = !!(activeFind && activeFind.lineNo === ent.lineNo);
          const msgHtml = hasDocFind
            ? (ent.tsLen > 0
                ? `<span class="log-ts">${highlightFindMatchHtml(ent.raw.slice(0, ent.tsLen), state.findQuery, state.findCase, isCur)}</span>${highlightFindMatchHtml(ent.raw.slice(ent.tsLen), state.findQuery, state.findCase, isCur)}`
                : (highlightFindMatchHtml(ent.raw, state.findQuery, state.findCase, isCur) || ' '))
            : (ent.tsLen > 0
                ? `<span class="log-ts">${escapeHtml(ent.raw.slice(0, ent.tsLen))}</span>${escapeHtml(ent.raw.slice(ent.tsLen))}`
                : (escapeHtml(ent.raw) || ' '));
          parts.push(`<tr class="log-row ${lvlCls}" data-line="${ent.lineNo}" data-local-idx="${g - winStartIdx}"><td class="log-ln">${ent.lineNo}</td><td class="log-lvl-cell">${badge}</td><td class="log-msg">${msgHtml}</td></tr>`);
        }
      }
      parts.push(`<tr class="log-vspacer is-bot"><td colspan="3" style="height:${bottomH}px"></td></tr>`);
      tbody.innerHTML = parts.join('');
    };

    tbody.addEventListener('dblclick', (e) => {
      const tr = e.target.closest('tr.log-row');
      if (!tr) return;
      const fIdx = tr.dataset.filteredIdx;
      const ent = fIdx !== undefined ? filtered[Number(fIdx)] : parsed.entries[Number(tr.dataset.localIdx)];
      if (ent) openCellModal(`ログ詳細 (行 ${ent.lineNo})`, ent.raw);
    });

    let rafPending = false;
    body.addEventListener('scroll', () => {
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(() => {
        rafPending = false;
        renderVisible();
      });
    });

    let isLogComposing = false;
    filterInput.addEventListener('compositionstart', () => { isLogComposing = true; });
    filterInput.addEventListener('compositionend', () => {
      isLogComposing = false;
      filterText = filterInput.value;
      filterClear.classList.toggle('hidden', !filterText);
    });
    filterInput.addEventListener('input', (e) => {
      if (isLogComposing || e.isComposing) return;
      filterText = filterInput.value;
      filterClear.classList.toggle('hidden', !filterText);
    });
    filterInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !isLogComposing && !e.isComposing) {
        e.preventDefault();
        runFullLogSearch();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (filterInput.value || fullLogSearch) clearFullLogSearch();
      }
    });
    filterClear.addEventListener('click', () => {
      filterText = '';
      filterInput.value = '';
      filterClear.classList.add('hidden');
      if (activeLevel !== 'all') runFullLogSearch();
      else clearFullLogSearch();
      filterInput.focus();
    });
    searchRunBtn.addEventListener('click', () => runFullLogSearch());
    searchClearBtn.addEventListener('click', () => clearFullLogSearch());

    if (!options.isRightPane) {
      state.virtualFindApi = {
        async findMatches(q, caseSensitive, opts = {}) {
          const needle = caseSensitive ? q : q.toLowerCase();
          if (fullLogSearch && fullLogSearch.entries) {
            const matches = [];
            let truncated = false;
            for (let idx = 0; idx < fullLogSearch.entries.length; idx++) {
              const ent = fullLogSearch.entries[idx];
              const hay = caseSensitive ? ent.raw : ent.raw.toLowerCase();
              if (hay.includes(needle)) {
                matches.push({ lineNo: ent.lineNo, localPos: idx });
                if (matches.length >= 5000) { truncated = true; break; }
              }
            }
            return { matches, truncated };
          }
          return await session.searchLines({
            query: q,
            rawPreFilter: true,
            maxResults: 5000,
            signal: opts.signal,
            onProgress: opts.onProgress,
            lineMatcher: (lineText, physLineNo) => {
              const hay = caseSensitive ? lineText : lineText.toLowerCase();
              return hay.includes(needle) ? { lineNo: physLineNo } : null;
            }
          });
        },
        async jumpToMatch(match) {
          if (!match) return;
          const vh = body.clientHeight > 80 ? body.clientHeight : 500;
          if (fullLogSearch) {
            const pos = (match.localPos !== undefined && filtered[match.localPos]?.lineNo === match.lineNo)
              ? match.localPos
              : filtered.findIndex(e => e.lineNo === match.lineNo);
            if (pos >= 0) body.scrollTop = Math.max(0, pos * ROW_H - vh / 2 + ROW_H / 2);
          } else {
            if (match.lineNo < session.state.startLine || match.lineNo > session.state.endLine) {
              await session.jumpToLine(match.lineNo);
              rebuildParsed();
            }
            const curInfo = session.getLineCountInfo();
            body.scrollTop = calcVirtualJumpScrollTop(match.lineNo - 1, vh, Math.max(1, curInfo.count), ROW_H, MAX_VIRTUAL_H);
          }
          renderVisible();
          requestAnimationFrame(() => {
            const curMark = tbody.querySelector('mark.find-hl.current');
            if (curMark) curMark.scrollIntoView({ block: 'nearest', inline: 'center' });
          });
        },
        redraw() {
          renderVisible();
        }
      };
    }
    rebuildParsed();
    renderVisible();
    container.append(toolbar, banner, body);
    return container;
  }

  function parseJsonlChunkLines(chunkText) {
    const out = [];
    const lines = String(chunkText || '').split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i].trim();
      if (!t) continue;
      try {
        out.push(JSON.parse(t));
      } catch (e) {
        out.push({ _parseError: e.message, _raw: t });
      }
    }
    return out;
  }

  async function renderJsonlFile(file, filePath) {
    if (file.size <= LOG_FULL_LOAD_LIMIT) {
      const text = await file.text();
      updateFileMeta(file.size, text);
      renderJsonView(text, true, { filePath });
      return;
    }

    const session = createVirtualFileSession(file);
    await session.init();

    const draw = () => {
      const st = session.state;
      updateFileMeta(file.size, null, null, session.getLineCountInfo());

      if (state.jsonRaw) {
        resetSubbarAll();
        state.csvPrintApi = null;
        addCompareAndRawMenuItems({ isRaw: state.jsonRaw, onRedraw: draw });
        el.currentTypeBadge.textContent = 'JSONL';
        renderVirtualCodeView(session, 'json', { resetControls: false });
        return;
      }

      const parsedRecords = parseJsonlChunkLines(session.getLoadedText());
      let navRef = null;
      const banner = createVirtualNavBanner({
        startLine: st.startLine,
        endLine: st.endLine,
        lineCountInfo: session.getLineCountInfo(),
        isExactPos: st.startLineExact,
        onJumpHead: async () => { if (navRef) await navRef.jumpHead(); },
        onJumpLine: async (lineNum, onProgress) => { if (navRef) await navRef.jumpLine(lineNum, onProgress); },
        onJumpTail: async (onProgress) => { if (navRef) await navRef.jumpTail(onProgress); }
      });
      renderJsonView(session.getLoadedText(), true, {
        filePath,
        parsedData: parsedRecords,
        partialBannerEl: banner,
        virtualSession: session,
        onRedraw: draw
      });
      const containerEl = el.contentArea.querySelector('.json-container');
      if (containerEl && containerEl._virtualNav) navRef = containerEl._virtualNav;
    };

    draw();
  }

  async function renderCodeFile(file, ext, filePath) {
    if (file.size <= LOG_FULL_LOAD_LIMIT) {
      const text = await file.text();
      updateFileMeta(file.size, text);
      renderCodeView(text, ext, true);
      return;
    }

    const session = createVirtualFileSession(file);
    await session.init();
    renderVirtualCodeView(session, ext, { resetControls: true });
  }

  function renderVirtualCodeView(session, ext, options = {}) {
    const resetControls = options.resetControls !== false;
    let wrapLines = !!state.codeWrapLines;
    const ROW_H = 21;
    const MAX_VIRTUAL_H = 400000;
    const MAX_LINE_DISPLAY = 4000;
    let fetchSeq = 0;
    let isFetching = false;
    let seekTimer = null;

    const setupControls = () => {
      if (resetControls) resetSubbarAll();
      if (options.beforeMenu) options.beforeMenu();

      const copyBtn = document.createElement('button');
      copyBtn.textContent = '📋 表示範囲をコピー';
      copyBtn.onclick = async (e) => {
        e.stopPropagation();
        try {
          await navigator.clipboard.writeText(session.getLoadedText());
          copyBtn.textContent = '✅ コピー済み';
          setTimeout(() => { copyBtn.textContent = '📋 表示範囲をコピー'; }, 1500);
        } catch (_) {}
      };

      const wrapBtn = document.createElement('button');
      setMenuCheckBtnState(wrapBtn, '↩️ 折り返し', wrapLines);
      wrapBtn.onclick = (e) => {
        e.stopPropagation();
        setCodeWrap(!wrapLines);
        wrapLines = state.codeWrapLines;
        drawAll();
      };

      if (!resetControls && el.subbarMoreMenu) {
        el.subbarMoreMenu.querySelectorAll('.code-sub-btn').forEach(b => b.remove());
      }
      copyBtn.classList.add('code-sub-btn');
      wrapBtn.classList.add('code-sub-btn');
      addSubbarMenuBtn(copyBtn);
      addSubbarMenuBtn(wrapBtn);
      if (options.afterMenu) options.afterMenu();
    };

    const drawAll = () => {
      setupControls();
      const lineInfo = session.getLineCountInfo();
      updateFileMeta(session.file.size, null, null, lineInfo);

      el.contentArea.innerHTML = `
        <div class="code-viewer${wrapLines ? ' wrap' : ''}">
          <div class="code-viewer-wrap">
            <table class="code-table"><tbody></tbody></table>
          </div>
        </div>
      `;
      const viewerEl = el.contentArea.querySelector('.code-viewer');
      const wrapEl = el.contentArea.querySelector('.code-viewer-wrap');
      const tbodyEl = el.contentArea.querySelector('.code-table tbody');

      const banner = createVirtualNavBanner({
        startLine: session.state.startLine,
        endLine: session.state.endLine,
        lineCountInfo: lineInfo,
        isExactPos: session.state.startLineExact,
        onJumpHead: async () => {
          if (seekTimer) { clearTimeout(seekTimer); seekTimer = null; }
          fetchSeq++;
          await session.init();
          wrapEl.scrollTop = 0;
          renderVisible();
        },
        onJumpLine: async (lineNum, onProgress) => {
          if (seekTimer) { clearTimeout(seekTimer); seekTimer = null; }
          const mySeq = ++fetchSeq;
          const res = await session.jumpToLine(lineNum, onProgress);
          if (mySeq !== fetchSeq) return;
          const curInfo = session.getLineCountInfo();
          const vh = wrapEl.clientHeight > 80 ? wrapEl.clientHeight : 500;
          wrapEl.scrollTop = calcVirtualJumpScrollTop(res.actualLine - 1, vh, curInfo.count, ROW_H, MAX_VIRTUAL_H);
          renderVisible();
        },
        onJumpTail: async (onProgress) => {
          if (seekTimer) { clearTimeout(seekTimer); seekTimer = null; }
          fetchSeq++;
          await session.jumpToTail(onProgress);
          const curInfo = session.getLineCountInfo();
          const vh = wrapEl.clientHeight > 80 ? wrapEl.clientHeight : 500;
          wrapEl.scrollTop = calcVirtualJumpScrollTop(curInfo.count, vh, curInfo.count, ROW_H, MAX_VIRTUAL_H);
          renderVisible();
          wrapEl.scrollTop = Math.max(0, wrapEl.scrollHeight - wrapEl.clientHeight);
        }
      });
      viewerEl.prepend(banner);

      const triggerAsyncFetch = (fn) => {
        if (isFetching) return;
        isFetching = true;
        const mySeq = fetchSeq;
        fn().then((changed) => {
          isFetching = false;
          if (changed && mySeq === fetchSeq) renderVisible();
        }).catch(() => { isFetching = false; });
      };

      const renderVisible = () => {
        const curInfo = session.getLineCountInfo();
        updateFileMeta(session.file.size, null, null, curInfo);
        banner._updateStatus(session.state.startLine, session.state.endLine, curInfo, session.state.startLineExact);

        const totalLines = Math.max(1, curInfo.count);
        const viewH = wrapEl.clientHeight > 80 ? wrapEl.clientHeight : 500;
        const scrollTop = wrapEl.scrollTop;
        const layout = computeVirtualWindowLayout(scrollTop, viewH, totalLines, ROW_H, 25, MAX_VIRTUAL_H);

        const winStartIdx = session.state.startLine - 1;
        const winLen = session.state.flatLines.length;
        const winEndIdx = winStartIdx + Math.max(0, winLen - 1);

        if (layout.targetEnd > winEndIdx && layout.targetEnd <= winEndIdx + 400 && session.state.endByte < session.file.size) {
          triggerAsyncFetch(() => session.shiftDown());
        } else if (layout.targetStart < winStartIdx && layout.targetStart >= winStartIdx - 400 && session.state.startByte > 0) {
          triggerAsyncFetch(() => session.shiftUp());
        } else if (layout.targetStart > winEndIdx || layout.targetEnd < winStartIdx) {
          if (seekTimer) clearTimeout(seekTimer);
          seekTimer = setTimeout(() => {
            const mySeq = ++fetchSeq;
            session.seekByRatio(layout.ratio).then((changed) => {
              if (changed && mySeq === fetchSeq) renderVisible();
            });
          }, 70);
        } else {
          if (winEndIdx - layout.targetEnd < 200 && session.state.endByte < session.file.size) {
            triggerAsyncFetch(() => session.shiftDown());
          } else if (layout.targetStart - winStartIdx < 200 && session.state.startByte > 0) {
            triggerAsyncFetch(() => session.shiftUp());
          }
        }

        const drawStart = Math.max(layout.targetStart, winStartIdx);
        const drawEnd = Math.min(layout.targetEnd, winEndIdx);
        const { topPad: topH, bottomPad: bottomH } = computeVirtualPads(scrollTop, layout, drawStart, drawEnd, ROW_H);

        const parts = [];
        parts.push(`<tr class="code-vspacer is-top"><td colspan="2" style="height:${topH}px"></td></tr>`);
        const activeFind = (state.findEnabled && state.findQuery && state.findMatches[state.findIndex]) ? state.findMatches[state.findIndex] : null;
        const hasDocFind = !!(state.findEnabled && state.findQuery);
        if (drawStart <= drawEnd && winLen > 0) {
          for (let g = drawStart; g <= drawEnd; g++) {
            const localIdx = g - winStartIdx;
            const lineVal = session.state.flatLines[localIdx] ?? '';
            const ln = session.state.startLine + localIdx;
            const isCur = !!(activeFind && activeFind.lineNo === ln);
            if (lineVal.length > MAX_LINE_DISPLAY) {
              const preview = hasDocFind
                ? highlightFindMatchHtml(lineVal.slice(0, 2000), state.findQuery, state.findCase, isCur)
                : escapeHtml(lineVal.slice(0, 2000));
              parts.push(`<tr><td class="ln">${ln}</td><td class="lc">${preview}… <button type="button" class="json-str-toggle code-long-line-btn" data-local-idx="${localIdx}">全文 (${lineVal.length.toLocaleString()}文字)</button></td></tr>`);
            } else {
              const lineHtml = hasDocFind
                ? (highlightFindMatchHtml(lineVal, state.findQuery, state.findCase, isCur) || ' ')
                : (escapeHtml(lineVal) || ' ');
              parts.push(`<tr><td class="ln">${ln}</td><td class="lc">${lineHtml}</td></tr>`);
            }
          }
        }
        parts.push(`<tr class="code-vspacer is-bot"><td colspan="2" style="height:${bottomH}px"></td></tr>`);
        tbodyEl.innerHTML = parts.join('');
        tbodyEl.querySelectorAll('.code-long-line-btn').forEach(btn => {
          btn.onclick = () => {
            const idx = Number(btn.dataset.localIdx);
            const td = btn.closest('td');
            if (td && session.state.flatLines[idx] !== undefined) {
              td.textContent = session.state.flatLines[idx];
            }
          };
        });
      };

      let rafPending = false;
      wrapEl.addEventListener('scroll', () => {
        if (rafPending) return;
        rafPending = true;
        requestAnimationFrame(() => {
          rafPending = false;
          renderVisible();
        });
      });

      if (!options.isRightPane) {
        state.virtualFindApi = {
          async findMatches(q, caseSensitive, opts = {}) {
            const needle = caseSensitive ? q : q.toLowerCase();
            return await session.searchLines({
              query: q,
              rawPreFilter: true,
              maxResults: 5000,
              signal: opts.signal,
              onProgress: opts.onProgress,
              lineMatcher: (lineText, physLineNo) => {
                const hay = caseSensitive ? lineText : lineText.toLowerCase();
                return hay.includes(needle) ? { lineNo: physLineNo } : null;
              }
            });
          },
          async jumpToMatch(match) {
            if (!match) return;
            const vh = wrapEl.clientHeight > 80 ? wrapEl.clientHeight : 500;
            if (match.lineNo < session.state.startLine || match.lineNo > session.state.endLine) {
              await session.jumpToLine(match.lineNo);
            }
            const curInfo = session.getLineCountInfo();
            wrapEl.scrollTop = calcVirtualJumpScrollTop(match.lineNo - 1, vh, Math.max(1, curInfo.count), ROW_H, MAX_VIRTUAL_H);
            renderVisible();
            requestAnimationFrame(() => {
              const curMark = tbodyEl.querySelector('mark.find-hl.current');
              if (curMark) curMark.scrollIntoView({ block: 'nearest', inline: 'center' });
            });
          },
          redraw() {
            renderVisible();
          }
        };
      }
      renderVisible();
      restoreOrMountCompareRightPane();
      if (typeof updateScrollTopBtn === 'function') updateScrollTopBtn();
    };
    drawAll();
  }

  function renderLogView(text, ext, options = {}) {
    const label = ext.toUpperCase();
    const draw = () => {
      resetSubbarAll();
      state.csvPrintApi = null;
      addCompareAndRawMenuItems({
        isRaw: state.logRaw,
        onRedraw: options.onRedraw || (() => renderLogView(text, ext, options))
      });

      if (state.logRaw) {
        el.currentTypeBadge.textContent = label;
        renderCodeView(text, ext, false);
        if (options.partialBannerEl && el.contentArea.firstElementChild) {
          el.contentArea.firstElementChild.prepend(options.partialBannerEl);
        }
        restoreOrMountCompareRightPane();
        return;
      }

      el.currentTypeBadge.textContent = label;
      const parsed = options.parsed || parseLogLines(text);
      const wrap = buildLogContainer(parsed, {
        filePath: options.filePath || state.activePath,
        partialBannerEl: options.partialBannerEl
      });
      el.contentArea.innerHTML = '';
      el.contentArea.appendChild(wrap);
      if (state.splitCompare) wrapCompareWithRaw(text, ext);
      restoreOrMountCompareRightPane();
    };
    draw();
  }

  // --- Code & Raw Text Viewer ---
  const HLJS_AUTO_LANGUAGES = [
    'bash', 'c', 'cpp', 'csharp', 'css', 'diff', 'go', 'ini',
    'java', 'javascript', 'json', 'kotlin', 'markdown', 'php',
    'python', 'ruby', 'rust', 'sql', 'typescript', 'xml', 'yaml'
  ];

  function registerExtraHljsLanguages() {
    if (!window.hljs) return;
    if (!hljs.getLanguage('powershell')) {
      hljs.registerLanguage('powershell', (h) => ({
        name: 'PowerShell',
        aliases: ['ps', 'ps1'],
        case_insensitive: true,
        keywords: {
          keyword: 'begin break catch class continue data do dynamicparam else elseif end enum exit filter finally for foreach from function if in param process return switch throw trap try until using var while workflow',
          literal: '$true $false $null',
          built_in: 'Write-Host Write-Output Write-Error Write-Warning Write-Verbose Get-Item Set-Item New-Item Remove-Item Get-ChildItem Get-Content Set-Content Add-Content Test-Path Join-Path Split-Path Select-Object Where-Object ForEach-Object Sort-Object Group-Object Measure-Object Format-Table Format-List Out-File Out-Null Invoke-Expression Invoke-WebRequest Invoke-RestMethod Import-Module Export-ModuleMember ConvertTo-Json ConvertFrom-Json Start-Process Stop-Process Get-Process Get-Service Start-Service Stop-Service'
        },
        contains: [
          h.COMMENT('<#', '#>'),
          h.HASH_COMMENT_MODE,
          { className: 'variable', begin: /\$(?:\{[^}]+\}|[a-zA-Z_][a-zA-Z0-9_:]*)/ },
          { className: 'string', begin: /@"[\r\n]/, end: /^"@/ },
          { className: 'string', begin: /@'[\r\n]/, end: /^'@/ },
          h.QUOTE_STRING_MODE,
          h.APOS_STRING_MODE,
          { className: 'operator', begin: /-(?:eq|ne|gt|ge|lt|le|like|notlike|match|notmatch|contains|notcontains|in|notin|replace|split|join|and|or|xor|not|is|isnot|as|f)\b/ },
          { className: 'type', begin: /\[[a-zA-Z_][a-zA-Z0-9_.\[\]]*\]/ },
          h.C_NUMBER_MODE
        ]
      }));
    }
    if (!hljs.getLanguage('dos')) {
      hljs.registerLanguage('dos', (h) => ({
        name: 'Batch file (DOS)',
        aliases: ['bat', 'cmd'],
        case_insensitive: true,
        keywords: {
          keyword: 'if else not exist defined equ neq lss leq gtr geq for in do goto call exit setlocal endlocal enabledelayedexpansion disabledelayedexpansion',
          built_in: 'echo off on set cls cd chdir dir copy xcopy robocopy move del erase rd rmdir md mkdir ren rename type more find findstr sort start pause choice shift pushd popd assoc ftype path prompt title color ver vol date time'
        },
        contains: [
          { className: 'comment', begin: /(?:^|\s)(?:rem\b|::).*$/ },
          { className: 'variable', begin: /%%?[a-zA-Z0-9_~]+%?|\![a-zA-Z0-9_]+\!/ },
          { className: 'symbol', begin: /^\s*:[a-zA-Z0-9_-]+/ },
          h.QUOTE_STRING_MODE,
          h.NUMBER_MODE
        ]
      }));
    }
    if (!hljs.getLanguage('scala')) {
      hljs.registerLanguage('scala', (h) => ({
        name: 'Scala',
        keywords: {
          keyword: 'abstract case catch class def do else extends final finally for forSome given if implicit import lazy match new object override package private protected return sealed super this throw trait try type using val var while with yield',
          literal: 'true false null',
          type: 'Any AnyRef AnyVal Boolean Byte Char Double Float Int Long Nothing Null Short String Unit Option Some None Either Left Right Try Success Failure Future Seq List Vector Set Map'
        },
        contains: [
          h.C_LINE_COMMENT_MODE,
          h.C_BLOCK_COMMENT_MODE,
          { className: 'string', begin: '"""', end: '"""' },
          { className: 'string', begin: /[sfraw]?"/, end: /"/, contains: [h.BACKSLASH_ESCAPE, { className: 'subst', begin: /\$\{/, end: /\}/ }, { className: 'variable', begin: /\$[a-zA-Z_]\w*/ }] },
          h.APOS_STRING_MODE,
          { className: 'meta', begin: /@[A-Za-z_]\w*/ },
          { className: 'symbol', begin: /'[a-zA-Z_]\w*/ },
          h.C_NUMBER_MODE
        ]
      }));
    }
    if (!hljs.getLanguage('hcl')) {
      hljs.registerLanguage('hcl', (h) => ({
        name: 'HCL / Terraform',
        aliases: ['terraform', 'tf'],
        keywords: {
          keyword: 'resource data variable output locals module provider terraform backend required_providers required_version for_each count depends_on lifecycle dynamic content for in if',
          literal: 'true false null',
          built_in: 'abspath basename coalesce concat contains distinct element file flatten format join keys length lookup lower map merge min max replace reverse setintersection setunion slice sort split substr sum tolist tomap toset tostring trim upper zipmap'
        },
        contains: [
          h.HASH_COMMENT_MODE,
          h.C_LINE_COMMENT_MODE,
          h.C_BLOCK_COMMENT_MODE,
          { className: 'string', begin: /<<-?[A-Za-z_]\w*/, end: /^\s*[A-Za-z_]\w*\s*$/ },
          { className: 'string', begin: /"/, end: /"/, contains: [h.BACKSLASH_ESCAPE, { className: 'subst', begin: /\$\{/, end: /\}/ }] },
          { className: 'attr', begin: /[a-zA-Z_][a-zA-Z0-9_-]*(?=\s*=)/ },
          { className: 'type', begin: /\b(?:string|number|bool|list|set|map|object|tuple|any)\b/ },
          h.C_NUMBER_MODE
        ]
      }));
    }
    if (!hljs.getLanguage('latex')) {
      hljs.registerLanguage('latex', (h) => ({
        name: 'LaTeX',
        aliases: ['tex'],
        contains: [
          { className: 'comment', begin: /%/, end: /$/ },
          { className: 'tag', begin: /\\(?:begin|end)\{[^}]+\}/ },
          { className: 'keyword', begin: /\\(?:documentclass|usepackage|title|author|date|maketitle|section|subsection|subsubsection|paragraph|chapter|part|label|ref|cite|bibliography|bibliographystyle|newcommand|renewcommand|input|include)\b/ },
          { className: 'built_in', begin: /\\(?:[a-zA-Z@]+|[^a-zA-Z\s])/ },
          { className: 'formula', begin: /\$\$/, end: /\$\$/ },
          { className: 'formula', begin: /\$/, end: /\$/ },
          { className: 'params', begin: /\[/, end: /\]/ }
        ]
      }));
    }
    if (!hljs.getLanguage('properties')) {
      hljs.registerLanguage('properties', (h) => ({
        name: '.properties',
        contains: [
          { className: 'comment', begin: /^\s*[#!]/, end: /$/ },
          { className: 'attr', begin: /^\s*[^:=#\s][^:=]*/ },
          { className: 'string', begin: /[:=]/, end: /$/, contains: [{ className: 'subst', begin: /\$\{[^}]+\}/ }] }
        ]
      }));
    }
    if (!hljs.getLanguage('nginx')) {
      hljs.registerLanguage('nginx', (h) => ({
        name: 'Nginx config',
        aliases: ['nginxconf'],
        contains: [
          h.HASH_COMMENT_MODE,
          { className: 'section', begin: /\b(?:http|server|location|events|upstream|stream|mail|if|map|geo|types|limit_except)\b/ },
          { className: 'attribute', begin: /^\s*[a-z_][a-z0-9_]*(?=\s)/ },
          { className: 'variable', begin: /\$(?:\{[^}]+\}|[a-zA-Z_][a-zA-Z0-9_]*)/ },
          { className: 'literal', begin: /\b(?:on|off|true|false)\b/ },
          h.QUOTE_STRING_MODE,
          h.APOS_STRING_MODE,
          { className: 'number', begin: /\b\d+(?:[kKmMgGsSmMhHdD]|ms)?\b/ }
        ]
      }));
    }
    if (!hljs.getLanguage('dart')) {
      hljs.registerLanguage('dart', (h) => ({
        name: 'Dart',
        keywords: {
          keyword: 'abstract as assert async await base break case catch class const continue covariant default deferred do dynamic else enum export extends extension external factory false final finally for Function get hide if implements import in interface is late library mixin new null on operator part required rethrow return sealed set show static super switch sync this throw true try typedef var void when while with yield',
          type: 'int double num String bool List Set Map Iterable Future Stream Object Never dynamic void'
        },
        contains: [
          h.C_LINE_COMMENT_MODE,
          h.C_BLOCK_COMMENT_MODE,
          { className: 'string', begin: /r?'''/, end: /'''/ },
          { className: 'string', begin: /r?"""/, end: /"""/ },
          { className: 'string', begin: /r?'/, end: /'/, contains: [h.BACKSLASH_ESCAPE, { className: 'subst', begin: /\$\{/, end: /\}/ }, { className: 'variable', begin: /\$[A-Za-z_]\w*/ }] },
          { className: 'string', begin: /r?"/, end: /"/, contains: [h.BACKSLASH_ESCAPE, { className: 'subst', begin: /\$\{/, end: /\}/ }, { className: 'variable', begin: /\$[A-Za-z_]\w*/ }] },
          { className: 'meta', begin: /@[A-Za-z_]\w*/ },
          h.C_NUMBER_MODE
        ]
      }));
    }
    if (!hljs.getLanguage('protobuf')) {
      hljs.registerLanguage('protobuf', (h) => ({
        name: 'Protocol Buffers',
        aliases: ['proto'],
        keywords: {
          keyword: 'syntax edition package import public weak option message enum oneof map reserved extensions extend to max service rpc returns stream repeated optional required',
          literal: 'true false',
          type: 'double float int32 int64 uint32 uint64 sint32 sint64 fixed32 fixed64 sfixed32 sfixed64 bool string bytes'
        },
        contains: [h.C_LINE_COMMENT_MODE, h.C_BLOCK_COMMENT_MODE, h.QUOTE_STRING_MODE, h.APOS_STRING_MODE, h.C_NUMBER_MODE]
      }));
    }
    if (!hljs.getLanguage('groovy')) {
      hljs.registerLanguage('groovy', (h) => ({
        name: 'Groovy',
        aliases: ['gradle'],
        keywords: {
          keyword: 'as assert break case catch class const continue def default do else enum extends final finally for goto if implements import in instanceof interface native new package private protected public return static strictfp super switch synchronized this throw throws trait transient try void volatile while',
          literal: 'true false null',
          built_in: 'pipeline agent stages stage steps post environment tools options parameters triggers when script sh bat echo println'
        },
        contains: [
          h.C_LINE_COMMENT_MODE,
          h.C_BLOCK_COMMENT_MODE,
          { className: 'string', begin: /'''/, end: /'''/ },
          { className: 'string', begin: /"""/, end: /"""/, contains: [{ className: 'subst', begin: /\$\{/, end: /\}/ }] },
          { className: 'string', begin: /"/, end: /"/, contains: [h.BACKSLASH_ESCAPE, { className: 'subst', begin: /\$\{/, end: /\}/ }, { className: 'variable', begin: /\$[A-Za-z_]\w*/ }] },
          h.APOS_STRING_MODE,
          { className: 'meta', begin: /@[A-Za-z_]\w*/ },
          h.C_NUMBER_MODE
        ]
      }));
    }
    if (!hljs.getLanguage('cmake')) {
      hljs.registerLanguage('cmake', (h) => ({
        name: 'CMake',
        case_insensitive: true,
        keywords: {
          keyword: 'if elseif else endif foreach endforeach while endwhile function endfunction macro endmacro break continue return',
          built_in: 'cmake_minimum_required project set unset option list string math file message include find_package find_library find_path add_executable add_library add_subdirectory target_link_libraries target_include_directories target_compile_options target_compile_definitions install enable_testing add_test',
          literal: 'ON OFF TRUE FALSE YES NO'
        },
        contains: [
          h.HASH_COMMENT_MODE,
          { className: 'variable', begin: /\$\{/, end: /\}/ },
          h.QUOTE_STRING_MODE,
          h.NUMBER_MODE
        ]
      }));
    }
    if (!hljs.getLanguage('elixir')) {
      hljs.registerLanguage('elixir', (h) => ({
        name: 'Elixir',
        keywords: {
          keyword: 'after alias and case catch cond def defdelegate defexception defimpl defmacro defmacrop defmodule defoverridable defp defprotocol defstruct do else end fn for if import in not or quote raise receive require rescue super throw try unless unquote use when with',
          literal: 'true false nil'
        },
        contains: [
          h.HASH_COMMENT_MODE,
          { className: 'string', begin: /"""/, end: /"""/, contains: [{ className: 'subst', begin: /#\{/, end: /\}/ }] },
          { className: 'string', begin: /"/, end: /"/, contains: [h.BACKSLASH_ESCAPE, { className: 'subst', begin: /#\{/, end: /\}/ }] },
          h.APOS_STRING_MODE,
          { className: 'symbol', begin: /:[a-zA-Z_]\w*[!?]?/ },
          { className: 'meta', begin: /@[a-zA-Z_]\w*/ },
          h.C_NUMBER_MODE
        ]
      }));
    }
    if (!hljs.getLanguage('haskell')) {
      hljs.registerLanguage('haskell', (h) => ({
        name: 'Haskell',
        keywords: {
          keyword: 'as case class data default deriving do else forall hiding if import in infix infixl infixr instance let module newtype of qualified then type where',
          literal: 'True False Nothing Just Left Right EQ LT GT'
        },
        contains: [
          { className: 'comment', begin: /--/, end: /$/ },
          h.COMMENT(/\{-/, /-\}/),
          h.QUOTE_STRING_MODE,
          h.APOS_STRING_MODE,
          { className: 'type', begin: /\b[A-Z][A-Za-z0-9_']*/ },
          h.C_NUMBER_MODE
        ]
      }));
    }
    if (!hljs.getLanguage('clojure')) {
      hljs.registerLanguage('clojure', (h) => ({
        name: 'Clojure',
        aliases: ['edn'],
        keywords: {
          keyword: 'def defn defn- defmacro defmulti defmethod defprotocol defrecord deftype defstruct fn let loop recur if do when cond case throw try catch finally ns require import use',
          literal: 'true false nil'
        },
        contains: [
          { className: 'comment', begin: /;/, end: /$/ },
          h.QUOTE_STRING_MODE,
          { className: 'symbol', begin: /::?[a-zA-Z0-9_.*+!?\-\/]+/ },
          h.C_NUMBER_MODE
        ]
      }));
    }
    if (!hljs.getLanguage('nix')) {
      hljs.registerLanguage('nix', (h) => ({
        name: 'Nix',
        keywords: {
          keyword: 'assert else if in inherit let or rec then with',
          literal: 'true false null',
          built_in: 'import builtins map filter foldl\' concatStringsSep attrNames attrValues fetchurl fetchFromGitHub mkDerivation'
        },
        contains: [
          h.HASH_COMMENT_MODE,
          h.C_BLOCK_COMMENT_MODE,
          { className: 'string', begin: /''/, end: /''/, contains: [{ className: 'subst', begin: /\$\{/, end: /\}/ }] },
          { className: 'string', begin: /"/, end: /"/, contains: [h.BACKSLASH_ESCAPE, { className: 'subst', begin: /\$\{/, end: /\}/ }] },
          { className: 'attr', begin: /[a-zA-Z_][a-zA-Z0-9_'-]*(?=\s*=)/ },
          h.C_NUMBER_MODE
        ]
      }));
    }
    if (!hljs.getLanguage('asciidoc')) {
      hljs.registerLanguage('asciidoc', (h) => ({
        name: 'AsciiDoc',
        contains: [
          { className: 'comment', begin: /^\/\/\/\/$/, end: /^\/\/\/\/$/ },
          { className: 'comment', begin: /^\/\/.*$/ },
          { className: 'section', begin: /^={1,6}\s+.*$/ },
          { className: 'code', begin: /^----$/, end: /^----$/ },
          { className: 'code', begin: /`[^`\n]+`/ },
          { className: 'strong', begin: /\*[^*\n]+\*/ },
          { className: 'meta', begin: /^:[a-zA-Z0-9_-]+:/ },
          { className: 'bullet', begin: /^\s*(?:[*.-]+|\d+\.)\s+/ }
        ]
      }));
    }
    if (!hljs.getLanguage('rst')) {
      hljs.registerLanguage('rst', (h) => ({
        name: 'reStructuredText',
        contains: [
          { className: 'section', begin: /^.+\r?\n[=\-~^"`#*+_]{3,}\s*$/ },
          { className: 'meta', begin: /^\.\.\s+[a-zA-Z0-9_:-]+::/ },
          { className: 'comment', begin: /^\.\.\s+.*$/ },
          { className: 'code', begin: /``[^`\n]+``/ },
          { className: 'strong', begin: /\*\*[^*\n]+\*\*/ },
          { className: 'emphasis', begin: /\*[^*\n]+\*/ },
          { className: 'bullet', begin: /^\s*(?:[*+-]|\d+\.)\s+/ }
        ]
      }));
    }
    if (!hljs.getLanguage('julia')) {
      hljs.registerLanguage('julia', (h) => ({
        name: 'Julia',
        keywords: {
          keyword: 'abstract baremodule begin break catch const continue do else elseif end export finally for function global if import let local macro module mutable primitive quote return struct try using where while',
          literal: 'true false nothing missing Inf NaN'
        },
        contains: [
          h.COMMENT('#=', '=#'),
          h.HASH_COMMENT_MODE,
          { className: 'string', begin: /"""/, end: /"""/, contains: [h.BACKSLASH_ESCAPE, { className: 'subst', begin: /\$\(/, end: /\)/ }, { className: 'variable', begin: /\$[a-zA-Z_]\w*/ }] },
          { className: 'string', begin: /"/, end: /"/, contains: [h.BACKSLASH_ESCAPE, { className: 'subst', begin: /\$\(/, end: /\)/ }, { className: 'variable', begin: /\$[a-zA-Z_]\w*/ }] },
          { className: 'symbol', begin: /:[a-zA-Z_]\w*/ },
          { className: 'meta', begin: /@[a-zA-Z_]\w*/ },
          h.C_NUMBER_MODE
        ]
      }));
    }
    if (!hljs.getLanguage('zig')) {
      hljs.registerLanguage('zig', (h) => ({
        name: 'Zig',
        keywords: {
          keyword: 'addrspace align allowzero and anyframe anytype asm async await break callconv catch comptime const continue defer else enum errdefer error export extern fn for if inline linksection noalias noinline nosuspend or orelse packed pub resume return struct suspend switch test threadlocal try union unreachable usingnamespace var volatile while',
          literal: 'true false null undefined',
          type: 'bool void noreturn type anyerror i8 u8 i16 u16 i32 u32 i64 u64 i128 u128 isize usize f16 f32 f64 f80 f128 comptime_int comptime_float'
        },
        contains: [
          h.C_LINE_COMMENT_MODE,
          { className: 'string', begin: /\\\\.*$/ },
          h.QUOTE_STRING_MODE,
          h.APOS_STRING_MODE,
          { className: 'built_in', begin: /@[a-zA-Z_]\w*/ },
          h.C_NUMBER_MODE
        ]
      }));
    }
    if (!hljs.getLanguage('ocaml')) {
      hljs.registerLanguage('ocaml', (h) => ({
        name: 'OCaml',
        keywords: {
          keyword: 'and as assert asr begin class constraint do done downto else end exception external for fun function functor if in include inherit initializer land lazy let lor lsl lsr lxor match method mod module mutable new nonrec object of open or private rec sig struct then to try type val virtual when while with',
          literal: 'true false',
          type: 'int float bool char string bytes unit list array option result'
        },
        contains: [h.COMMENT(/\(\*/, /\*\)/), h.QUOTE_STRING_MODE, h.APOS_STRING_MODE, h.C_NUMBER_MODE]
      }));
    }
    if (!hljs.getLanguage('fsharp')) {
      hljs.registerLanguage('fsharp', (h) => ({
        name: 'F#',
        keywords: {
          keyword: 'abstract and as assert base begin class default delegate do done downcast downto elif else end exception extern false finally fixed for fun function global if in inherit inline interface internal lazy let match member module mutable namespace new not null of open or override private public rec return select static struct then to true try type upcast use val void when while with yield async',
          literal: 'true false null'
        },
        contains: [h.C_LINE_COMMENT_MODE, h.COMMENT(/\(\*/, /\*\)/), h.QUOTE_STRING_MODE, h.APOS_STRING_MODE, h.C_NUMBER_MODE]
      }));
    }
    if (!hljs.getLanguage('erlang')) {
      hljs.registerLanguage('erlang', (h) => ({
        name: 'Erlang',
        keywords: {
          keyword: 'after and andalso band begin bnot bor bsl bsr bxor case catch cond div end fun if let not of or orelse receive rem try when xor',
          literal: 'true false ok error undefined'
        },
        contains: [
          { className: 'comment', begin: /%/, end: /$/ },
          { className: 'meta', begin: /^-[a-z_]+\b/ },
          h.QUOTE_STRING_MODE,
          h.C_NUMBER_MODE
        ]
      }));
    }
    if (!hljs.getLanguage('solidity')) {
      hljs.registerLanguage('solidity', (h) => ({
        name: 'Solidity',
        aliases: ['sol'],
        keywords: {
          keyword: 'abstract after anonymous as assembly break catch constant constructor continue contract do else emit enum event external fallback final for function if immutable import indexed interface internal is library mapping memory modifier new override payable pragma private public pure receive return returns revert storage struct super try type unchecked using virtual while',
          literal: 'true false wei gwei ether seconds minutes hours days weeks',
          type: 'address bool string bytes int uint int8 int16 int32 int64 int128 int256 uint8 uint16 uint32 uint64 uint128 uint256 bytes1 bytes4 bytes32'
        },
        contains: [h.C_LINE_COMMENT_MODE, h.C_BLOCK_COMMENT_MODE, h.QUOTE_STRING_MODE, h.APOS_STRING_MODE, h.C_NUMBER_MODE]
      }));
    }
    if (!hljs.getLanguage('prisma')) {
      hljs.registerLanguage('prisma', (h) => ({
        name: 'Prisma',
        keywords: {
          keyword: 'datasource generator model enum type view',
          type: 'String Boolean Int BigInt Float Decimal DateTime Json Bytes'
        },
        contains: [
          h.C_LINE_COMMENT_MODE,
          h.C_BLOCK_COMMENT_MODE,
          h.QUOTE_STRING_MODE,
          { className: 'meta', begin: /@@?[A-Za-z_]\w*/ },
          h.C_NUMBER_MODE
        ]
      }));
    }
    if (!hljs.getLanguage('thrift')) {
      hljs.registerLanguage('thrift', (h) => ({
        name: 'Thrift',
        keywords: {
          keyword: 'namespace include cpp_include const typedef enum senum struct union exception service extends throws required optional oneway void async',
          type: 'bool byte i8 i16 i32 i64 double string binary list set map'
        },
        contains: [h.HASH_COMMENT_MODE, h.C_LINE_COMMENT_MODE, h.C_BLOCK_COMMENT_MODE, h.QUOTE_STRING_MODE, h.APOS_STRING_MODE, h.C_NUMBER_MODE]
      }));
    }
    if (!hljs.getLanguage('vbscript')) {
      hljs.registerLanguage('vbscript', (h) => ({
        name: 'VBScript / VBA',
        aliases: ['vbs', 'vba'],
        case_insensitive: true,
        keywords: {
          keyword: 'and as byref byval call case class const dim do each else elseif empty end enum eqv error exit false for function get goto if imp in is let loop mod next not nothing null on option or preserve private property public redim rem resume select set step sub then to true until wend while with xor',
          built_in: 'CreateObject GetObject MsgBox InputBox WScript CStr CInt CLng CDbl CBool CDate IsArray IsEmpty IsNull IsNumeric IsObject LBound UBound Split Join Trim LTrim RTrim Left Right Mid Len InStr Replace'
        },
        contains: [
          { className: 'comment', begin: /'/, end: /$/ },
          { className: 'comment', begin: /^\s*rem\b/i, end: /$/ },
          h.QUOTE_STRING_MODE,
          h.C_NUMBER_MODE
        ]
      }));
    }
    if (!hljs.getLanguage('delphi')) {
      hljs.registerLanguage('delphi', (h) => ({
        name: 'Delphi / Pascal',
        aliases: ['pas', 'dpr'],
        case_insensitive: true,
        keywords: {
          keyword: 'and array as asm begin case class const constructor destructor div do downto else end except exports file finalization finally for function goto if implementation in inherited initialization inline interface is label library mod nil not object of or packed procedure program property raise record repeat resourcestring set shl shr string then threadvar to try type unit until uses var while with xor',
          literal: 'true false nil',
          type: 'Integer Cardinal Int64 Double Extended Boolean Char String AnsiString WideString Pointer TObject'
        },
        contains: [
          h.C_LINE_COMMENT_MODE,
          h.COMMENT(/\{/, /\}/),
          h.COMMENT(/\(\*/, /\*\)/),
          h.APOS_STRING_MODE,
          h.NUMBER_MODE
        ]
      }));
    }
    if (!hljs.getLanguage('ada')) {
      hljs.registerLanguage('ada', (h) => ({
        name: 'Ada',
        case_insensitive: true,
        keywords: {
          keyword: 'abort abs abstract accept access aliased all and array at begin body case constant declare delay delta digits do else elsif end entry exception exit for function generic goto if in interface is limited loop mod new not null of or others out overriding package pragma private procedure protected raise range record rem renames requeue return reverse select separate some subtype synchronized tagged task terminate then type until use when while with xor',
          literal: 'True False null',
          type: 'Integer Natural Positive Float Boolean Character String Duration'
        },
        contains: [
          { className: 'comment', begin: /--/, end: /$/ },
          h.QUOTE_STRING_MODE,
          h.APOS_STRING_MODE,
          h.NUMBER_MODE
        ]
      }));
    }
    if (!hljs.getLanguage('apache')) {
      hljs.registerLanguage('apache', (h) => ({
        name: 'Apache config',
        aliases: ['apacheconf'],
        case_insensitive: true,
        contains: [
          h.HASH_COMMENT_MODE,
          { className: 'section', begin: /<\/?[A-Za-z0-9_]+/, end: />/ },
          { className: 'attribute', begin: /^\s*[A-Za-z][A-Za-z0-9_]*(?=\s)/ },
          { className: 'literal', begin: /\b(?:on|off|true|false)\b/ },
          h.QUOTE_STRING_MODE,
          h.NUMBER_MODE
        ]
      }));
    }
    if (!hljs.getLanguage('tcl')) {
      hljs.registerLanguage('tcl', (h) => ({
        name: 'Tcl',
        keywords: {
          keyword: 'after append apply array break catch cd close concat continue dict else elseif eof error eval exec exit expr fconfigure file for foreach format gets glob global if incr info join lappend lindex linsert list llength lrange lreplace lsearch lset lsort namespace open package proc puts pwd read regexp regsub rename return scan set source split string subst switch tell time trace unset uplevel upvar variable vwait while'
        },
        contains: [
          h.HASH_COMMENT_MODE,
          { className: 'variable', begin: /\$(?:\{[^}]+\}|[a-zA-Z0-9_:]+)/ },
          h.QUOTE_STRING_MODE,
          h.C_NUMBER_MODE
        ]
      }));
    }
    if (!hljs.getLanguage('awk')) {
      hljs.registerLanguage('awk', (h) => ({
        name: 'Awk',
        keywords: {
          keyword: 'BEGIN END break continue delete do else exit for function getline if in next nextfile print printf return while',
          built_in: 'ARGC ARGV FILENAME FNR FS NF NR OFMT OFS ORS RLENGTH RS RSTART SUBSEP gsub index length match split sprintf sub substr tolower toupper'
        },
        contains: [
          h.HASH_COMMENT_MODE,
          { className: 'variable', begin: /\$\d+|\$[A-Za-z_]\w*/ },
          h.QUOTE_STRING_MODE,
          h.C_NUMBER_MODE
        ]
      }));
    }
    hljs.configure({ languages: HLJS_AUTO_LANGUAGES });
  }
  registerExtraHljsLanguages();

  const extToLang = {
    md: 'markdown', markdown: 'markdown', mmd: 'mermaid', mermaid: 'mermaid', csv: 'csv', tsv: 'tsv', json: 'json', jsonl: 'json', txt: 'plaintext', log: 'plaintext', env: 'ini', conf: 'ini', cfg: 'ini', ini: 'ini', properties: 'properties',
    adoc: 'asciidoc', asciidoc: 'asciidoc', rst: 'rst',
    html: 'xml', htm: 'xml', xhtml: 'xml', xml: 'xml', xsl: 'xml', xslt: 'xml', svg: 'xml', vue: 'xml', svelte: 'xml', astro: 'xml',
    css: 'css', scss: 'scss', less: 'less',
    js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'javascript',
    ts: 'typescript', tsx: 'typescript',
    py: 'python', pyi: 'python', rb: 'ruby', go: 'go', rs: 'rust',
    java: 'java', kt: 'kotlin', kts: 'kotlin', scala: 'scala', sc: 'scala', sbt: 'scala', groovy: 'groovy', gradle: 'groovy',
    c: 'c', cpp: 'cpp', cc: 'cpp', cxx: 'cpp', h: 'c', hpp: 'cpp', hh: 'cpp', hxx: 'cpp', cs: 'csharp', php: 'php',
    swift: 'swift', dart: 'dart', r: 'r', jl: 'julia', lua: 'lua', pl: 'perl', pm: 'perl',
    ex: 'elixir', exs: 'elixir', erl: 'erlang', hrl: 'erlang', hs: 'haskell', lhs: 'haskell',
    clj: 'clojure', cljs: 'clojure', cljc: 'clojure', edn: 'clojure', ml: 'ocaml', mli: 'ocaml', fs: 'fsharp', fsx: 'fsharp', fsi: 'fsharp',
    zig: 'zig', sol: 'solidity', pas: 'delphi', dpr: 'delphi', adb: 'ada', ads: 'ada',
    graphql: 'graphql', gql: 'graphql', proto: 'protobuf', thrift: 'thrift', prisma: 'prisma',
    m: 'objectivec', mm: 'objectivec', vb: 'vbnet', vbs: 'vbscript', vba: 'vbscript', bas: 'vbscript',
    wat: 'wasm', wast: 'wasm',
    sh: 'bash', bash: 'bash', zsh: 'bash', ps1: 'powershell', psm1: 'powershell', psd1: 'powershell', bat: 'dos', cmd: 'dos', tcl: 'tcl', exp: 'tcl', awk: 'awk',
    sql: 'sql', pls: 'sql', pkb: 'sql', pks: 'sql', yaml: 'yaml', yml: 'yaml', toml: 'ini', diff: 'diff', patch: 'diff',
    tf: 'hcl', tfvars: 'hcl', hcl: 'hcl', tex: 'latex', sty: 'latex', cls: 'latex', ltx: 'latex',
    nginx: 'nginx', apache: 'apache', nix: 'nix', cmake: 'cmake',
    dockerfile: 'dockerfile', makefile: 'makefile', mk: 'makefile'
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
    if (typeof applyProportionalPaneWidths === 'function') {
      applyProportionalPaneWidths({ compareClosing: true });
    }
    state.compareClosingTimer = setTimeout(() => {
      state.compareClosingTimer = null;
      onDone();
      if (typeof applyProportionalPaneWidths === 'function') {
        applyProportionalPaneWidths();
      }
    }, 220);
  }

  function attachCompareSplitResizer(split, leftPane, resizer, rightPane) {
    if (typeof applyProportionalPaneWidths === 'function') {
      applyProportionalPaneWidths();
    }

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
      if (state.paneWeights) {
        const pair = state.paneWeights.mainLeft + state.paneWeights.compareRight;
        state.paneWeights.mainLeft = Number((pair * (pct / 100)).toFixed(2));
        state.paneWeights.compareRight = Number((pair * ((100 - pct) / 100)).toFixed(2));
      }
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
        if (state.paneWeights) {
          const pair = state.paneWeights.mainLeft + state.paneWeights.compareRight;
          state.paneWeights.mainLeft = Number((pair * (pct / 100)).toFixed(2));
          state.paneWeights.compareRight = Number((pair * ((100 - pct) / 100)).toFixed(2));
          if (typeof savePaneWeights === 'function') savePaneWeights();
        } else {
          try { localStorage.setItem('mv_compare_ratio', pct.toFixed(1)); } catch (_) {}
        }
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
      saveTabSessionMeta({ lastCompare: path || '' });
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
      const savedLeftScroll = captureContentScrollState();
      split = document.createElement('div');
      split.className = 'compare-split';

      const leftPane = document.createElement('div');
      leftPane.className = 'compare-pane compare-pane-left';
      while (el.contentArea.firstChild) {
        leftPane.appendChild(el.contentArea.firstChild);
      }
      const leftDom = leftPane.querySelector(':scope > .dom-container');
      if (leftDom && typeof leftDom._setInspectorOpen === 'function') {
        leftDom._setInspectorOpen(false);
      }

      const resizer = document.createElement('div');
      resizer.className = 'compare-resizer';
      resizer.title = 'ドラッグして左右の幅を調整';

      if (options.preserveExisting && state.compareRightPaneEl && state.compareRightPaneEl.dataset.comparePath === rightPath) {
        rightPane = state.compareRightPaneEl;
        split.append(leftPane, resizer, rightPane);
        el.contentArea.appendChild(split);
        attachCompareSplitResizer(split, leftPane, resizer, rightPane);
        restoreContentScrollState(savedLeftScroll);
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
      restoreContentScrollState(savedLeftScroll);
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
    if (!info.supported) {
      headerEl.innerHTML = '';
      const titleDiv = document.createElement('div');
      titleDiv.className = 'compare-right-title';
      titleDiv.title = rightPath;
      titleDiv.innerHTML = `<span style="flex-shrink:0;">📎</span><span class="compare-right-name">${escapeHtml(fname)}</span>`;
      const actionsDiv = document.createElement('div');
      actionsDiv.className = 'compare-right-actions';
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.textContent = '✕';
      closeBtn.title = '右ペインを閉じる';
      closeBtn.onclick = () => closeCompareRightPane();
      actionsDiv.appendChild(closeBtn);
      headerEl.append(titleDiv, actionsDiv);
      bodyEl.innerHTML = `<div class="unsupported-wrap"><div class="empty-state unsupported-state"><div class="unsupported-icon" aria-hidden="true">📎</div><h2>このファイル形式には対応していません</h2><p class="unsupported-name">${escapeHtml(fname)}</p><p>未対応のファイル形式、またはバイナリファイルのため表示できません。</p></div></div>`;
      return;
    }
    const icon = getFileIcon(info.ext, info.isMarp, fname.toLowerCase() === 'datapackage.json', info.supported);
    const canToggleRaw = ['md', 'markdown', 'mmd', 'mermaid', 'csv', 'tsv', 'json', 'jsonl', 'ini', 'toml', 'yaml', 'yml', 'env', 'properties', 'html', 'htm', 'xhtml', 'xml', 'xsl', 'xslt', 'svg', 'css', 'scss', 'less', 'diff', 'patch', 'log'].includes(info.ext);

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

    const isSliceableRight = info.ext === 'log' || info.ext === 'jsonl' || info.ext === 'csv' || info.ext === 'tsv' || (state.compareRightShowRaw && canToggleRaw) || !['md', 'markdown', 'mmd', 'mermaid', 'json', 'ini', 'toml', 'yaml', 'yml', 'env', 'properties', 'html', 'htm', 'xhtml', 'xml', 'xsl', 'xslt', 'svg', 'css', 'scss', 'less', 'diff', 'patch'].includes(info.ext);
    const text = (isSliceableRight && info.file.size > LOG_FULL_LOAD_LIMIT)
      ? await info.file.slice(0, LOG_CHUNK_BYTES).text().then(t => {
          const nl = t.lastIndexOf('\n');
          return nl > 0 ? t.slice(0, nl + 1) : t;
        })
      : await info.file.text();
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

    if (info.ext === 'ini' || info.ext === 'toml' || info.ext === 'yaml' || info.ext === 'yml' || info.ext === 'env' || info.ext === 'properties') {
      const parsed = info.ext === 'ini'
        ? parseIniWithComments(text)
        : (info.ext === 'toml'
          ? parseTomlWithComments(text)
          : (info.ext === 'env'
            ? parseEnvWithComments(text)
            : (info.ext === 'properties' ? parsePropertiesWithComments(text) : parseYamlWithComments(text))));
      bodyEl.replaceChildren(buildConfigContainer(parsed, { isRightPane: true }));
      return;
    }

    if (info.ext === 'html' || info.ext === 'htm' || info.ext === 'xhtml' || info.ext === 'xml' || info.ext === 'xsl' || info.ext === 'xslt') {
      const parsed = parseDomDocument(text, info.ext);
      bodyEl.replaceChildren(buildDomContainer(parsed, { isRightPane: true }));
      return;
    }
    if (info.ext === 'css' || info.ext === 'scss' || info.ext === 'less') {
      const parsed = parseStylesheet(text, info.ext);
      bodyEl.replaceChildren(buildStyleContainer(parsed, { isRightPane: true, filePath: rightPath }));
      return;
    }
    if (info.ext === 'diff' || info.ext === 'patch') {
      const parsed = parsePatchDiff(text);
      bodyEl.replaceChildren(buildDiffContainer(parsed, { isRightPane: true, filePath: rightPath }));
      return;
    }
    if (info.ext === 'log') {
      const parsed = parseLogLines(text);
      bodyEl.replaceChildren(buildLogContainer(parsed, { isRightPane: true, filePath: rightPath }));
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
              styleEl.textContent = scopeDocumentCss(themeCss, '#compareRightBody .marp-slide');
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
      const leftScrollEl = options.csvScroll
        ? leftPane.querySelector('#csvTableWrap')
        : (options.domScroll ? leftPane.querySelector('.dom-tree-pane') : leftPane);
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

  function highlightDockerfileText(text) {
    const instrRe = /^(\s*)(FROM|RUN|CMD|LABEL|MAINTAINER|EXPOSE|ENV|ADD|COPY|ENTRYPOINT|VOLUME|USER|WORKDIR|ARG|ONBUILD|STOPSIGNAL|HEALTHCHECK|SHELL)\b/i;
    const tokenRe = /("(?:\\.|[^"])*"|'(?:\\.|[^'])*')|(\$\{[A-Za-z_][A-Za-z0-9_]*(?:[:?+-][^}]*)?\}|\$[A-Za-z_][A-Za-z0-9_]*)|((?:^|\s)--[a-zA-Z0-9_-]+=?)|(#.*$)|(\b\d+(?:\.\d+)?\b)|(\\$)/g;
    let inContinuation = false;
    return String(text || '').split(/\r?\n/).map(line => {
      if (/^\s*#\s*(?:syntax|escape)\s*=/i.test(line)) {
        return `<span class="hljs-meta">${escapeHtml(line)}</span>`;
      }
      if (/^\s*#/.test(line)) {
        return `<span class="hljs-comment">${escapeHtml(line)}</span>`;
      }
      let out = '';
      let cursor = 0;
      let isFromLine = false;
      if (!inContinuation) {
        const mInstr = line.match(instrRe);
        if (mInstr) {
          out += escapeHtml(mInstr[1]) + `<span class="hljs-keyword">${escapeHtml(mInstr[2])}</span>`;
          cursor = mInstr[0].length;
          const kwUpper = mInstr[2].toUpperCase();
          if (kwUpper === 'FROM') isFromLine = true;
          if (kwUpper === 'ONBUILD') {
            const rest = line.slice(cursor);
            const mSub = rest.match(instrRe);
            if (mSub) {
              out += escapeHtml(mSub[1]) + `<span class="hljs-keyword">${escapeHtml(mSub[2])}</span>`;
              cursor += mSub[0].length;
            }
          }
        }
      }
      const restLine = line.slice(cursor);
      let last = 0;
      tokenRe.lastIndex = 0;
      let m;
      while ((m = tokenRe.exec(restLine)) !== null) {
        if (m.index > last) {
          let plain = escapeHtml(restLine.slice(last, m.index));
          if (isFromLine) plain = plain.replace(/\b(AS)\b/gi, '<span class="hljs-keyword">$1</span>');
          out += plain;
        }
        if (m[1]) {
          out += `<span class="hljs-string">${escapeHtml(m[1])}</span>`;
        } else if (m[2]) {
          out += `<span class="hljs-variable">${escapeHtml(m[2])}</span>`;
        } else if (m[3]) {
          const leadWs = m[3].match(/^\s*/)[0];
          out += escapeHtml(leadWs) + `<span class="hljs-attr">${escapeHtml(m[3].slice(leadWs.length))}</span>`;
        } else if (m[4]) {
          out += `<span class="hljs-comment">${escapeHtml(m[4])}</span>`;
        } else if (m[5]) {
          out += `<span class="hljs-number">${escapeHtml(m[5])}</span>`;
        } else if (m[6]) {
          out += `<span class="hljs-operator">${escapeHtml(m[6])}</span>`;
        }
        last = m.index + m[0].length;
      }
      if (last < restLine.length) {
        let plain = escapeHtml(restLine.slice(last));
        if (isFromLine) plain = plain.replace(/\b(AS)\b/gi, '<span class="hljs-keyword">$1</span>');
        out += plain;
      }
      inContinuation = /\\\s*$/.test(line) && !/^\s*#/.test(line);
      return out;
    });
  }

  function highlightCodeLines(text, lang) {
    if (text.length > 512 * 1024) {
      return escapeHtml(text).split(/\r?\n/);
    }
    if (lang === 'markdown') return highlightMarkdownText(text);
    if (lang === 'mermaid') return highlightMermaidText(text);
    if (lang === 'csv' || lang === 'tsv') return highlightCsvText(text, lang === 'tsv');
    if (lang === 'dockerfile') return highlightDockerfileText(text);
    if (window.hljs && lang !== 'plaintext' && hljs.getLanguage(lang)) {
      return splitHighlightedLines(hljs.highlight(text, { language: lang }).value);
    }
    return escapeHtml(text).split(/\r?\n/);
  }

  function renderCodeView(text, ext, resetControls = true, targetEl = el.contentArea, options = {}) {
    let wrapLines = !!state.codeWrapLines;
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

      const isPlainLarge = text.length > 512 * 1024;
      const rawLines = isPlainLarge ? text.split(/\r?\n/) : null;
      const lines = isPlainLarge ? rawLines : highlightCodeLines(text, lang);
      const CHUNK_SIZE = 2000;
      const MAX_LINE_DISPLAY = 4000;
      let renderedCount = 0;

      targetEl.innerHTML = `
        <div class="code-viewer${wrapLines ? ' wrap' : ''}">
          <div class="code-viewer-wrap">
            <table class="code-table"><tbody></tbody></table>
          </div>
        </div>
      `;
      const viewerEl = targetEl.querySelector('.code-viewer');
      if (options.partialBannerEl && viewerEl) {
        viewerEl.prepend(options.partialBannerEl);
      }
      const wrapEl = targetEl.querySelector('.code-viewer-wrap');
      const tbodyEl = targetEl.querySelector('.code-table tbody');
      let moreRowEl = null;

      const appendLinesChunk = (limit = CHUNK_SIZE) => {
        if (moreRowEl) {
          moreRowEl.remove();
          moreRowEl = null;
        }
        const nextEnd = Math.min(lines.length, renderedCount + limit);
        const parts = [];
        for (let i = renderedCount; i < nextEnd; i++) {
          const lineVal = lines[i];
          if (isPlainLarge) {
            if (lineVal.length > MAX_LINE_DISPLAY) {
              const preview = escapeHtml(lineVal.slice(0, 2000));
              parts.push(`<tr><td class="ln">${i + 1}</td><td class="lc">${preview}… <button type="button" class="json-str-toggle code-long-line-btn" data-line-idx="${i}">全文 (${lineVal.length.toLocaleString()}文字)</button></td></tr>`);
            } else {
              parts.push(`<tr><td class="ln">${i + 1}</td><td class="lc">${escapeHtml(lineVal) || ' '}</td></tr>`);
            }
          } else {
            parts.push(`<tr><td class="ln">${i + 1}</td><td class="lc">${lineVal || ' '}</td></tr>`);
          }
        }
        renderedCount = nextEnd;
        tbodyEl.insertAdjacentHTML('beforeend', parts.join(''));

        if (isPlainLarge) {
          tbodyEl.querySelectorAll('.code-long-line-btn').forEach(btn => {
            if (btn._bound) return;
            btn._bound = true;
            btn.onclick = () => {
              const idx = Number(btn.dataset.lineIdx);
              const td = btn.closest('td');
              if (td && rawLines[idx] !== undefined) td.textContent = rawLines[idx];
            };
          });
        }

        if (renderedCount < lines.length) {
          const remain = lines.length - renderedCount;
          moreRowEl = document.createElement('div');
          moreRowEl.className = 'json-more-row';
          const infoSpan = document.createElement('span');
          infoSpan.textContent = `残り ${remain.toLocaleString()} 行（全 ${lines.length.toLocaleString()} 行）`;
          const nextBtn = document.createElement('button');
          nextBtn.type = 'button';
          nextBtn.className = 'json-more-btn';
          nextBtn.textContent = `+${Math.min(CHUNK_SIZE, remain).toLocaleString()} 行を表示`;
          nextBtn.onclick = () => appendLinesChunk(CHUNK_SIZE);
          const allBtn = document.createElement('button');
          allBtn.type = 'button';
          allBtn.className = 'json-more-btn';
          allBtn.textContent = 'すべて表示';
          allBtn.onclick = () => appendLinesChunk(lines.length - renderedCount);
          moreRowEl.append(infoSpan, nextBtn, allBtn);
          wrapEl.appendChild(moreRowEl);
        }
      };

      appendLinesChunk(CHUNK_SIZE);
      if (targetEl === el.contentArea) {
        restoreOrMountCompareRightPane();
        if (typeof updateScrollTopBtn === 'function') updateScrollTopBtn();
      }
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

  async function openRestoreFolderPicker(conflictDirName, lastDirHandle, preferFile) {
    if (!el.restorePickModal || !el.restorePickList) return false;
    const favs = getFavItems().filter(x => x && x.type === 'folder');
    const recents = getRecentItems().filter(x => x && x.type === 'folder');
    const rawCandidates = [];
    for (const f of favs) {
      rawCandidates.push({ key: f.key, name: f.name, isFav: true, handle: null, isLastDir: false });
    }
    for (const r of recents) {
      rawCandidates.push({ key: r.key, name: r.name, isFav: false, handle: null, isLastDir: false });
    }
    if (lastDirHandle) {
      rawCandidates.push({
        key: `dir:${lastDirHandle.name}`,
        name: lastDirHandle.name,
        isFav: false,
        handle: lastDirHandle,
        isLastDir: true
      });
    }

    const activeOthers = await getActiveOtherDirHandles();
    const deduped = [];
    for (const cand of rawCandidates) {
      if (!cand.handle) {
        cand.handle = await loadHandleByKey(cand.key);
      }
      if (!cand.handle) continue;
      let existing = null;
      for (const d of deduped) {
        if (await isSameDirHandleOrName(cand.handle, cand.name, d.handle, d.name)) {
          existing = d;
          break;
        }
      }
      if (existing) {
        if (cand.isFav) existing.isFav = true;
        if (cand.isLastDir) existing.isLastDir = true;
        continue;
      }
      let isOpen = false;
      for (const other of activeOthers) {
        if (await isSameDirHandleOrName(cand.handle, cand.name, other.handle, other.dirName)) {
          isOpen = true;
          break;
        }
      }
      cand.isOpenInOtherTab = isOpen;
      deduped.push(cand);
    }

    if (!deduped.length) return false;
    deduped.sort((a, b) => {
      if (a.isOpenInOtherTab !== b.isOpenInOtherTab) return a.isOpenInOtherTab ? 1 : -1;
      if (a.isFav !== b.isFav) return a.isFav ? -1 : 1;
      return 0;
    });

    if (el.restorePickDesc) {
      el.restorePickDesc.textContent = `前回のフォルダ「${conflictDirName}」はすでに別タブで開かれています。開くフォルダを選択してください。`;
    }
    el.restorePickList.innerHTML = '';
    for (const cand of deduped) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'restore-pick-item' + (cand.isOpenInOtherTab ? ' is-open' : '');
      const icon = cand.isFav ? '⭐' : '📁';
      const badgeHtml = cand.isOpenInOtherTab
        ? '<span class="restore-pick-badge is-open">別タブで表示中</span>'
        : '<span class="restore-pick-badge is-unopened">未オープン</span>';
      btn.innerHTML = `<span style="flex-shrink:0;">${icon}</span><span class="restore-pick-name" title="${escapeHtml(cand.name)}">${escapeHtml(cand.name)}</span>${badgeHtml}`;
      btn.onclick = async () => {
        el.restorePickModal.classList.remove('visible');
        try {
          let perm = await cand.handle.queryPermission({ mode: 'read' });
          if (perm !== 'granted') perm = await cand.handle.requestPermission({ mode: 'read' });
          if (perm === 'granted') {
            await saveDirHandle(cand.handle);
            await recordRecentItem({ key: cand.key, type: 'folder', name: cand.name, path: cand.name }, cand.handle);
            await loadFromDirHandle(cand.handle, cand.isLastDir ? preferFile : null);
          }
        } catch (err) {
          console.warn('Failed to open selected folder:', err);
        }
      };
      el.restorePickList.appendChild(btn);
    }
    el.restorePickModal.classList.add('visible');
    return true;
  }

  // --- Restore last folder or files on load ---
  (async () => {
    try {
      let sessionMode = '';
      try { sessionMode = localStorage.getItem('mv_last_session_mode') || ''; } catch (_) {}
      let lastFile = null;
      try { lastFile = localStorage.getItem('mv_last_file'); } catch (_) {}
      const tabMeta = getTabSessionMeta();
      const hashTarget = parseViewerHash(window.location.hash);
      const preferFile = (hashTarget.file && hashTarget.file) || (tabMeta && tabMeta.lastFile) || lastFile;

      const tabDirHandle = await loadTabDirHandle();
      if (tabDirHandle) {
        const perm = await tabDirHandle.queryPermission({ mode: 'read' });
        if (perm === 'granted') {
          await saveDirHandle(tabDirHandle);
          await loadFromDirHandle(tabDirHandle, preferFile);
          return;
        }
        if (el.restoreBanner) {
          el.restoreBanner.style.display = 'block';
          el.restoreBanner.innerHTML = `
            <div style="margin-bottom:8px;font-weight:600;">このタブのフォルダ「${escapeHtml(tabDirHandle.name)}」が記憶されています</div>
            <button class="primary" id="restoreFolderBtn">🔄 フォルダを再開</button>
          `;
          document.getElementById('restoreFolderBtn').onclick = async () => {
            const res = await tabDirHandle.requestPermission({ mode: 'read' });
            if (res === 'granted') {
              const curHash = parseViewerHash(window.location.hash);
              await saveDirHandle(tabDirHandle);
              await loadFromDirHandle(tabDirHandle, curHash.file || preferFile);
            }
          };
        }
        return;
      }

      if (sessionMode === 'files') {
        const savedFiles = await loadLastFilesSession();
        if (savedFiles && Array.isArray(savedFiles.items) && savedFiles.items.length > 0) {
          const restoredEntries = [];
          let needsPerm = false;
          for (const item of savedFiles.items) {
            if (!item || !item.rel) continue;
            let file = item.file || null;
            const handle = item.handle || null;
            if (handle && typeof handle.getFile === 'function') {
              try {
                const perm = await handle.queryPermission({ mode: 'read' });
                if (perm === 'granted') {
                  file = await handle.getFile();
                } else {
                  needsPerm = true;
                }
              } catch (_) {}
            }
            if (file) {
              restoredEntries.push({ rel: item.rel, file, handle });
            }
          }
          if (restoredEntries.length > 0) {
            state.rootFolderName = savedFiles.rootFolderName || '';
            if (state.rootFolderName) el.sidebar.classList.remove('collapsed');
            else el.sidebar.classList.add('collapsed');
            await loadFileEntries(restoredEntries, false, preferFile, {
              allowUnsupportedFallback: !!savedFiles.allowUnsupportedFallback,
              skipSessionSave: true
            });
            if (needsPerm && state.fileHandles.size > 0) {
              setPermRegrantVisible(true);
            }
            return;
          }
        }
      }

      const savedHandle = await loadDirHandle();
      if (!savedHandle) return;
      const conflict = await findOtherTabWithSameDir(savedHandle, savedHandle.name);
      if (conflict) {
        if (el.restoreBanner) {
          el.restoreBanner.style.display = 'block';
          el.restoreBanner.innerHTML = `
            <div style="margin-bottom:8px;font-weight:600;">前回のフォルダ「${escapeHtml(savedHandle.name)}」は別タブで開かれています</div>
            <button class="primary" id="restorePickReopenBtn">🔄 開くフォルダを選択</button>
          `;
          document.getElementById('restorePickReopenBtn').onclick = () => {
            openRestoreFolderPicker(savedHandle.name, savedHandle, preferFile);
          };
        }
        await openRestoreFolderPicker(savedHandle.name, savedHandle, preferFile);
        return;
      }

      const perm = await savedHandle.queryPermission({ mode: 'read' });
      if (perm === 'granted') {
        await saveDirHandle(savedHandle);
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
            await saveDirHandle(savedHandle);
            await loadFromDirHandle(savedHandle, curHash.file || preferFile);
          }
        };
      }
    } catch (err) {
      console.warn('Restore check failed:', err);
    } finally {
      document.documentElement.classList.remove('mv-restoring', 'mv-restoring-file-view', 'mv-restoring-sidebar-collapsed');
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
  function initPaneResizer({ resizer, target, cssVar, storageKey, defaultW, minW, maxSavedW, resizingClassTarget = null, computeWidth, onResize = null, onResizeEnd = null }) {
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
      if (onResize) onResize(newW);
    });
    window.addEventListener('mouseup', () => {
      if (!isResizing) return;
      isResizing = false;
      if (resizingClassTarget) resizingClassTarget.classList.remove('resizing');
      resizer.classList.remove('dragging');
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      storage.set(storageKey, currentW);
      if (onResizeEnd) onResizeEnd(currentW);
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
    },
    onResize: () => { if (typeof applyProportionalPaneWidths === 'function') applyProportionalPaneWidths(); },
    onResizeEnd: () => { if (typeof applyProportionalPaneWidths === 'function') applyProportionalPaneWidths(); }
  });

  initPaneResizer({
    resizer: el.outlineResizer,
    target: el.outlineDock,
    cssVar: '--outline-w',
    storageKey: 'mv_outline_width',
    defaultW: 280,
    minW: 150,
    maxSavedW: 560,
    resizingClassTarget: el.outlineDock,
    computeWidth: (e, dock) => {
      const dockLeft = dock.getBoundingClientRect().left;
      const maxW = Math.max(200, Math.min(560, window.innerWidth - dockLeft - 240));
      return Math.max(150, Math.min(maxW, e.clientX - dockLeft));
    },
    onResize: (newW) => { if (typeof updatePaneWeightFromDrag === 'function') updatePaneWeightFromDrag('outline', newW); },
    onResizeEnd: () => {
      if (typeof savePaneWeights === 'function') savePaneWeights();
      if (typeof applyProportionalPaneWidths === 'function') applyProportionalPaneWidths();
    }
  });

  const MV_META_PAYLOAD = 'TUYgVklFV0VSCkJlaGluZCB0aGUgU2luZ2xlIEhUTUwKLS0tCuesrDHluZXjgIDjga/jgZjjgb7jgorjga7pgZXlkozmhJ8KCkFJIOOBqOS4gOe3kuOBq+izh+aWmeOCkuS9nOOCi+aZguS7o+OBjOadpeOBn+OAggrjgZHjgozjganjgIFXb3JkIOOChCBQb3dlclBvaW50IOOBruODleOCoeOCpOODq+OBr+OAgQroo4Xpo77jgoTluqfmqJnjga4gWE1MIOOBpyBBSSDjga7mgJ3ogIPjgrnjg5rjg7zjgrnjgpLln4vjgoHlsL3jgY/jgZfjgabjgZfjgb7jgYbjgIIKCuOAjOizh+aWmeOBruato+acrOOBr+OAgee0lOeyi+OBquODhuOCreOCueODiOOBp+aMgeOBpOOBueOBjeOBoOOAjQoKTWFya2Rvd27jgIFNYXJw44CBTWVybWFpZOOAgUNTVuOAgUpTT07jgIIK6aO+44KK5rCX44Gu44Gq44GE5paH5a2X44Gg44GL44KJ44GT44Gd44CBQUkg44GvIDEwMCUg5pys6LOq44Gr5ZCR44GN5ZCI44GI44KL44CCCi0tLQrnrKwy5bmV44CA44Gh44KH44GG44Gp6Imv44GE6YGT5YW344GM44Gq44GL44Gj44GfCgrjg4bjgq3jgrnjg4jjgafmm7jjgY/jgZPjgajjga/msbrjgb7jgaPjgZ/jgIIK44GR44KM44Gp44CB44Gd44KM44KS44CM6Kqw44Gn44KC44CB44GZ44GQ57a66bqX44Gr6ZaL44GR44KL6YGT5YW344CN44GM44Gq44GL44Gj44Gf44CCCgrlvpPmnaXjga7jg6Hjg6LluLPjgafjga/lm7PjgoLjgrnjg6njgqTjg4njgoLopovjgonjgozjgarjgYTjgIIK6ZaL55m66ICF5ZCR44GR44Ko44OH44Kj44K/44Gv6YeN44GP44CB5ouh5by15qmf6IO944Gu6Kit5a6a44KC6Zuj44GX44GE44CCCuOCquODs+ODqeOCpOODs+OBruWkieaPm+OCteODvOODk+OCueOBq+OAgeekvuWkluenmOOBruS8geeUu+abuOOCkumgkOOBkeOCi+OCj+OBkeOBq+OBr+OBhOOBi+OBquOBhOOAggoK44Gq44KJ44CB5L2c44KN44GG44CCCuOCpOODs+OCueODiOODvOODq+S4jeimgeOAguODluODqeOCpuOCtuOBp+mWi+OBj+OBoOOBkeOAggrlpJbpg6jjgbjkuIDliIfjg4fjg7zjgr/jgpLpgIHjgonjgarjgYTjgIHjgZ/jgaPjgZ8x44Gk44GuIEhUTUwg44OV44Kh44Kk44Or44KS44CCCi0tLQrnrKwz5bmV44CA5a6I44KL44Gf44KB44Gu5aKD55WM57eaCgrnpL7lpJbnp5jjgoLjgIHlgIvkurrmg4XloLHjgoLjgIFBSSDjgajjga7oqabooYzpjK/oqqTjgoLjgIEK5LiA5YiH44Gu5LiN5a6J44Gq44GP6ZaL44GR44KL44GT44Go44CCCgpDU1Ag44Gr44KI44KL5aSW6YOo6YCa5L+h44Gu5by35Yi26YGu5pat44CCCuOCueOCr+ODquODl+ODiOOCkuWun+ihjOOBl+OBquOBhCBET00g6Kej5p6Q44GoIEBzY29wZSDpmpTpm6LjgIIK44Gd44GX44Gm44CB44GC44GI44Gm44CM57eo6ZuG5qmf6IO944CN44KC44CM5aSJ5o+b5qmf6IO944CN44KC44Gk44GR44Gq44GE5rG65pat44CCCgrnt6jpm4bjgajlpInmj5vjga/jgIFBSSDjgavku7vjgZvjgovjgIIK44OT44Ol44O844Ki44Gv44CM6KaL44KL44O75o6i44GZ44O755m66KGo44GZ44KL44O756K644GL44KB44KL44CN44GT44Go44Gr5b6544GZ44KL44CCCuW9ueWJsuOCkuWJsuOCiuWIh+OCi+OBk+OBqOOBp+OAgemBk+WFt+OBr+OBhOOBpOOBvuOBp+OCgui7veOBj+OAgeWjiuOCjOOBmuOBq+OBhOOCieOCjOOCi+OAggotLS0K56ysNOW5leOAgOWFseWJteOBruODhuODs+ODneOCkuatouOCgeOBquOBhOOBn+OCgeOBqwoKQUkg44GM5L+d5a2Y44GZ44KM44Gw44CBMi4156eS5Lul5YaF44Gr55S76Z2i44GM6Ieq5YuV44Gn5YiH44KK5pu/44KP44KL44CCCuW0qeOCjOOBjOOBoeOBquaXpeacrOiqnuOBruW8t+iqv+iomOWPt+OCguOAgeiqreOCgOS6uuOBruOBn+OCgeOBq+mdmeOBi+OBq+aVkeOBhOS4iuOBkuOCi+OAggpqaiDjgoQgR2l0IOOBruWxpeattOOCkuOBn+OBqeOCiuOAgeOAjOOBquOBnOWkieOBiOOBn+OBruOBi+OAjeOBruWvvuipseOBvuOBp+aYoOOBl+WHuuOBmeOAggoK44OG44Kt44K544OI44Gn5pu444GE44Gm44CBQUkg44Go56Oo44GN44CB44OT44Ol44O844Ki44Gn6a2F44Gb44KL44CCCuWkieabtOOCkuaBkOOCjOOBmuOAgeS9leW6puOBp+OCguippuihjOmMr+iqpOOBp+OBjeOCi+ODr+ODvOOCr+ODleODreODvOOCkuOAgQrjgZPjga7lsI/jgZXjgaogdmlld2VyLmh0bWwg44GL44KJ44CCCi0tLQpTUEVDSUFMIFRIQU5LUwoK44OG44Kt44K544OI44Go44GE44GG5bCP44GV44Gq6LOH55Sj44KS5L+h44GY44KL44GZ44G544Gm44Gu5Lq644Go44CBCuaXpeOAheOBruippuihjOmMr+iqpOOCkuWFseOBq+OBmeOCiyBBSSDjg5Hjg7zjg4jjg4rjg7zjgbjjgIIKLS0tClNUQUZGCgrkvIHnlLvvvJpoaW5hc3RvcnkK5Yi25L2c77yaaGluYXN0b3J5CuODhuOCueODiO+8mmhpbmFzdG9yeQrplovnmbrmlK/mj7TvvJpnZW1pbmkKCmFuZCB5b3UuLi4KClRoYW5rIHlvdSBmb3IgcmVhZGluZyB0aGUgZW5kLg==';

  function decodeMetaBlock(raw) {
    try {
      const bin = atob(raw);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder('utf-8').decode(bytes);
    } catch (_) {
      return '';
    }
  }

  function renderReleaseSummaryLayer() {
    if (document.getElementById('mvMetaOverlay')) return;
    const text = decodeMetaBlock(MV_META_PAYLOAD);
    if (!text) return;

    const overlay = document.createElement('div');
    overlay.id = 'mvMetaOverlay';
    overlay.className = 'mv-meta-backdrop';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'mv-meta-close';
    closeBtn.textContent = '✕';
    closeBtn.setAttribute('aria-label', '閉じる');

    const stage = document.createElement('div');
    stage.className = 'mv-meta-stage';

    const track = document.createElement('div');
    track.className = 'mv-meta-track';

    const blocks = [];
    let heroTitleText = '';
    let heroSubText = '';
    let finaleHero = null;
    const sections = text.split('\n---\n');
    sections.forEach((sec, idx) => {
      const lines = sec.split('\n');
      const isLastSection = idx === sections.length - 1;
      if (idx === 0) {
        heroTitleText = lines[0] || '';
        heroSubText = lines[1] || '';
        const block = document.createElement('section');
        block.className = 'mv-meta-block is-hero';
        const title = document.createElement('div');
        title.className = 'mv-meta-title';
        title.textContent = heroTitleText;
        const sub = document.createElement('div');
        sub.className = 'mv-meta-sub';
        sub.textContent = heroSubText;
        block.append(title, sub);
        blocks.push(block);
        return;
      }

      const headingText = (lines[0] || '').trim();
      const rest = lines.slice(1).join('\n').trim();
      const paras = rest ? rest.split(/\n{2,}/) : [];
      const chunks = [];
      if (isLastSection || paras.length <= 2) {
        chunks.push(paras);
      } else {
        for (let i = 0; i < paras.length; i += 2) {
          chunks.push(paras.slice(i, i + 2));
        }
      }

      chunks.forEach((chunkParas, chunkIdx) => {
        const block = document.createElement('section');
        block.className = isLastSection ? 'mv-meta-block is-finale' : 'mv-meta-block';
        if (isLastSection && chunkIdx === 0 && heroTitleText) {
          finaleHero = document.createElement('div');
          finaleHero.className = 'mv-meta-finale-hero';
          const fTitle = document.createElement('div');
          fTitle.className = 'mv-meta-title';
          fTitle.textContent = heroTitleText;
          const fSub = document.createElement('div');
          fSub.className = 'mv-meta-sub';
          fSub.textContent = heroSubText;
          finaleHero.append(fTitle, fSub);
          block.appendChild(finaleHero);
        }
        if (chunkIdx === 0 && headingText) {
          const h = document.createElement('h3');
          h.className = 'mv-meta-h';
          h.textContent = headingText;
          block.appendChild(h);
        }
        chunkParas.forEach((para) => {
          const p = document.createElement('p');
          p.className = 'mv-meta-p';
          const paraLines = para.split('\n');
          paraLines.forEach((ln, li) => {
            if (li > 0) p.appendChild(document.createElement('br'));
            p.appendChild(document.createTextNode(ln));
          });
          if (para === 'and you...' || para === 'Thank you for reading to the end.') {
            p.classList.add('is-closing');
          }
          block.appendChild(p);
        });
        blocks.push(block);
      });
    });

    const exitWrap = document.createElement('div');
    exitWrap.className = 'mv-meta-exit-wrap';
    const replayBtn = document.createElement('button');
    replayBtn.type = 'button';
    replayBtn.className = 'mv-meta-exit-btn';
    replayBtn.textContent = 'Replay';
    const exitBtn = document.createElement('button');
    exitBtn.type = 'button';
    exitBtn.className = 'mv-meta-exit-btn';
    exitBtn.textContent = 'Exit';
    exitWrap.append(replayBtn, exitBtn);

    const finaleBlock = blocks[blocks.length - 1];
    if (finaleBlock) finaleBlock.appendChild(exitWrap);

    blocks.forEach((block, bi) => {
      block.style.setProperty('--mv-idx', String(bi));
      track.appendChild(block);
    });

    const ambient = document.createElement('canvas');
    ambient.className = 'mv-meta-ambient';
    const sprite = document.createElement('canvas');
    sprite.width = 32;
    sprite.height = 32;
    const sCtx = sprite.getContext('2d');
    if (sCtx) {
      const grad = sCtx.createRadialGradient(16, 16, 0, 16, 16, 16);
      grad.addColorStop(0, 'rgba(248, 250, 252, 0.96)');
      grad.addColorStop(0.45, 'rgba(226, 232, 240, 0.48)');
      grad.addColorStop(0.75, 'rgba(186, 230, 253, 0.14)');
      grad.addColorStop(1, 'rgba(186, 230, 253, 0)');
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, 32, 32);
    }
    const particles = [];
    const tiers = [
      { id: 1, count: 10, minSize: 5.0, maxSize: 9.2, minDur: 10.5, maxDur: 16.5, swayMin: 14, swayMax: 30 },
      { id: 2, count: 12, minSize: 5.4, maxSize: 10.6, minDur: 7.5, maxDur: 12.5, swayMin: 16, swayMax: 34 },
      { id: 3, count: 16, minSize: 5.8, maxSize: 11.8, minDur: 5.2, maxDur: 9.0, swayMin: 20, swayMax: 42 }
    ];
    tiers.forEach((tier) => {
      for (let i = 0; i < tier.count; i++) {
        particles.push({
          tier: tier.id,
          xRatio: (i + Math.random()) / tier.count,
          phase: Math.random(),
          dur: tier.minDur + Math.random() * (tier.maxDur - tier.minDur),
          size: tier.minSize + Math.random() * (tier.maxSize - tier.minSize),
          sway: (Math.random() < 0.5 ? -1 : 1) * (tier.swayMin + Math.random() * (tier.swayMax - tier.swayMin)),
          alpha: 0.42 + Math.random() * 0.46
        });
      }
    });

    stage.appendChild(track);
    overlay.append(ambient, stage, closeBtn);
    document.body.appendChild(overlay);

    let closed = false;
    let paused = false;
    let confirmOpen = false;
    let confirmBackdrop = null;
    let cursorTimer = null;
    let rafId = 0;
    let viewW = window.innerWidth;
    let viewH = window.innerHeight;
    const aCtx = ambient.getContext('2d');
    const totalSec = parseFloat(getComputedStyle(overlay).getPropertyValue('--mv-total')) || 64.5;

    const resizeAmbient = () => {
      viewW = window.innerWidth;
      viewH = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      ambient.width = Math.round(viewW * dpr);
      ambient.height = Math.round(viewH * dpr);
      if (aCtx) aCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resizeAmbient();
    window.addEventListener('resize', resizeAmbient);

    const tierAlpha = (tierId, pr) => {
      if (tierId === 1) {
        if (pr < 0.03) return pr / 0.03;
        if (pr <= 0.89) return 1;
        return Math.max(0, 1 - (pr - 0.89) / 0.11);
      }
      if (tierId === 2) {
        if (pr < 0.12 || pr >= 0.88) return 0;
        if (pr < 0.28) return (pr - 0.12) / 0.16;
        if (pr <= 0.72) return 1;
        return (0.88 - pr) / 0.16;
      }
      if (pr < 0.28 || pr >= 0.74) return 0;
      if (pr < 0.46) return (pr - 0.28) / 0.18;
      if (pr <= 0.56) return 1;
      return (0.74 - pr) / 0.18;
    };

    let elapsedSec = 0;
    let lastTs = 0;
    const tickAmbient = (ts) => {
      if (closed) return;
      if (!lastTs) lastTs = ts;
      const dt = Math.min((ts - lastTs) / 1000, 0.1);
      lastTs = ts;
      const isPausedNow = paused || overlay.classList.contains('is-paused');
      if (!isPausedNow) {
        elapsedSec += dt;
        const pr = Math.min(1, elapsedSec / totalSec);
        if (aCtx) {
          aCtx.clearRect(0, 0, viewW, viewH);
          if (pr < 1) {
            const tAlphas = [0, tierAlpha(1, pr), tierAlpha(2, pr), tierAlpha(3, pr)];
            for (let i = 0; i < particles.length; i++) {
              const pt = particles[i];
              const ta = tAlphas[pt.tier];
              if (ta <= 0.005) continue;
              const p = (pt.phase + elapsedSec / pt.dur) % 1;
              let a = pt.alpha;
              let s = 1;
              if (p < 0.1) {
                a *= p / 0.1;
                s = 0.92 + 0.08 * (p / 0.1);
              } else if (p > 0.76) {
                const t = (p - 0.76) / 0.24;
                a *= Math.max(0, 1 - t);
                s = 1 + t;
              }
              const alpha = a * ta;
              if (alpha <= 0.005) continue;
              const y = (-0.06 + p * 1.03) * viewH;
              const x = pt.xRatio * viewW + Math.sin(p * Math.PI * 3) * pt.sway;
              const drawSize = pt.size * s * 1.4;
              aCtx.globalAlpha = alpha;
              aCtx.drawImage(sprite, x - drawSize * 0.5, y - drawSize * 0.5, drawSize, drawSize);
            }
            aCtx.globalAlpha = 1;
          }
        }
        if (pr >= 1) {
          rafId = 0;
          return;
        }
      }
      rafId = requestAnimationFrame(tickAmbient);
    };
    rafId = requestAnimationFrame(tickAmbient);

    const stopAmbient = () => {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      window.removeEventListener('resize', resizeAmbient);
    };

    const showCursorAndArm = () => {
      overlay.classList.remove('is-cursor-hidden');
      if (cursorTimer) { clearTimeout(cursorTimer); cursorTimer = null; }
      if (closed || confirmOpen) return;
      cursorTimer = setTimeout(() => {
        if (!closed && !confirmOpen) overlay.classList.add('is-cursor-hidden');
      }, 2500);
    };

    const cleanup = (slow = false) => {
      if (closed) return;
      closed = true;
      stopAmbient();
      if (cursorTimer) { clearTimeout(cursorTimer); cursorTimer = null; }
      window.removeEventListener('keydown', onKey, true);
      if (confirmBackdrop && confirmBackdrop.parentNode) {
        confirmBackdrop.parentNode.removeChild(confirmBackdrop);
      }
      overlay.classList.add(slow ? 'is-slow-fading' : 'is-fading');
      setTimeout(() => {
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      }, slow ? 1550 : 320);
    };

    const replay = () => {
      if (closed) return;
      closed = true;
      stopAmbient();
      if (cursorTimer) { clearTimeout(cursorTimer); cursorTimer = null; }
      window.removeEventListener('keydown', onKey, true);
      if (confirmBackdrop && confirmBackdrop.parentNode) {
        confirmBackdrop.parentNode.removeChild(confirmBackdrop);
      }
      stage.style.transition = 'opacity 0.28s ease';
      stage.style.opacity = '0';
      ambient.style.transition = 'opacity 0.28s ease';
      ambient.style.opacity = '0';
      setTimeout(() => {
        overlay.id = '';
        renderReleaseSummaryLayer();
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      }, 290);
    };

    const closeConfirm = () => {
      if (!confirmOpen) return;
      confirmOpen = false;
      if (confirmBackdrop && confirmBackdrop.parentNode) {
        confirmBackdrop.parentNode.removeChild(confirmBackdrop);
      }
      confirmBackdrop = null;
      paused = false;
      track.classList.remove('is-paused');
      overlay.classList.remove('is-paused');
      showCursorAndArm();
    };

    const openConfirm = () => {
      if (confirmOpen || closed) return;
      confirmOpen = true;
      paused = true;
      if (cursorTimer) { clearTimeout(cursorTimer); cursorTimer = null; }
      overlay.classList.remove('is-cursor-hidden');
      track.classList.add('is-paused');
      overlay.classList.add('is-paused');

      confirmBackdrop = document.createElement('div');
      confirmBackdrop.className = 'mv-meta-confirm-backdrop';

      const card = document.createElement('div');
      card.className = 'mv-meta-confirm-card';

      const msg = document.createElement('div');
      msg.className = 'mv-meta-confirm-msg';
      msg.textContent = '終了しますか？';

      const actions = document.createElement('div');
      actions.className = 'mv-meta-confirm-actions';

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'mv-meta-confirm-btn';
      cancelBtn.textContent = 'キャンセル';

      const okBtn = document.createElement('button');
      okBtn.type = 'button';
      okBtn.className = 'mv-meta-confirm-btn is-primary';
      okBtn.textContent = '終了';

      cancelBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        closeConfirm();
      });
      okBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        confirmOpen = false;
        cleanup(true);
      });
      confirmBackdrop.addEventListener('click', (e) => {
        if (e.target === confirmBackdrop) closeConfirm();
      });

      actions.append(cancelBtn, okBtn);
      card.append(msg, actions);
      confirmBackdrop.appendChild(card);
      overlay.appendChild(confirmBackdrop);
      cancelBtn.focus();
    };

    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (confirmOpen) closeConfirm();
        else cleanup(false);
      } else if (e.key === ' ') {
        if (confirmOpen) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        openConfirm();
      }
    };

    window.addEventListener('keydown', onKey, true);
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      cleanup(false);
    });
    replayBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      replay();
    });
    exitBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      cleanup(true);
    });
    overlay.addEventListener('pointermove', showCursorAndArm);
    showCursorAndArm();

    let holdTimer = null;
    overlay.addEventListener('pointerdown', (e) => {
      showCursorAndArm();
      if (confirmOpen || e.target === closeBtn || e.target === exitBtn || e.target === replayBtn) return;
      holdTimer = setTimeout(() => {
        track.classList.add('is-paused');
        overlay.classList.add('is-paused');
      }, 140);
    });
    overlay.addEventListener('pointerup', () => {
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
      if (!paused) {
        track.classList.remove('is-paused');
        overlay.classList.remove('is-paused');
      }
    });
    overlay.addEventListener('pointercancel', () => {
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
      if (!paused) {
        track.classList.remove('is-paused');
        overlay.classList.remove('is-paused');
      }
    });
    if (finaleBlock) {
      finaleBlock.addEventListener('animationend', (e) => {
        if (e.target === finaleBlock) {
          exitWrap.classList.add('is-visible');
          if (finaleHero) finaleHero.classList.add('is-visible');
        }
      });
    }
  }

  function resetLicenseModalScroll(bodyEl) {
    if (!bodyEl) return;
    const atBottom = bodyEl.scrollTop > 0 && (bodyEl.scrollTop + bodyEl.clientHeight >= bodyEl.scrollHeight - 24);
    if (atBottom) {
      requestAnimationFrame(renderReleaseSummaryLayer);
    }
  }

