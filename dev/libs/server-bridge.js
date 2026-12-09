/*!
 * MF Viewer - Read-Only Server Bridge
 * MF Viewer proprietary code (not third-party OSS). Copyright (c) hinastory.
 */
(() => {
  'use strict';

  const scriptEl = document.currentScript;
  const scriptUrl = scriptEl ? new URL(scriptEl.src, window.location.href) : new URL(window.location.href);
  const token = scriptUrl.searchParams.get('token') || new URLSearchParams(window.location.search).get('token') || '';
  const apiHeaders = token ? { 'X-MF-Token': token } : {};

  const IMG_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp', 'ico', 'svg']);
  const textDecoder = new TextDecoder('utf-8', { fatal: false });

  async function apiJson(url) {
    const res = await fetch(url, { headers: apiHeaders, cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.json();
  }

  async function apiBytes(url) {
    const res = await fetch(url, { headers: apiHeaders, cache: 'no-store' });
    if (!res.ok) {
      if (res.status === 404) {
        throw Object.assign(new Error('NotFound'), { name: 'NotFoundError' });
      }
      throw new Error(`HTTP ${res.status} for ${url}`);
    }
    return new Uint8Array(await res.arrayBuffer());
  }

  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // Cache for workspace tree & file contents keyed by path + size:mtime
  const treeCacheBySub = new Map(); // sub -> { fetchedAt, data }
  const fileBufferCache = new Map(); // fullRelPath -> { stamp, bytes }
  const vcsCache = new Map(); // relPath -> { stamp, bytes }

  async function fetchTree(sub = '', force = false) {
    const key = sub || '';
    const prev = treeCacheBySub.get(key);
    const now = Date.now();
    if (!force && prev && (now - prev.fetchedAt) < 1200) {
      return prev.data;
    }
    const qs = key ? `?sub=${encodeURIComponent(key)}` : '';
    const data = await apiJson(`/api/tree${qs}`);
    treeCacheBySub.set(key, { fetchedAt: Date.now(), data });
    return data;
  }

  function makeLazyWorkspaceFile(fullRelPath, size, lastModified) {
    const name = fullRelPath.split('/').pop() || fullRelPath;
    const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
    const stamp = `${size}:${lastModified}`;

    const loadFull = async () => {
      const cached = fileBufferCache.get(fullRelPath);
      if (cached && cached.stamp === stamp) return cached.bytes;
      const bytes = await apiBytes(`/api/file?path=${encodeURIComponent(fullRelPath)}`);
      fileBufferCache.set(fullRelPath, { stamp, bytes });
      return bytes;
    };

    const loadHead = async (endByte) => {
      const cached = fileBufferCache.get(fullRelPath);
      if (cached && cached.stamp === stamp) return cached.bytes.subarray(0, endByte);
      return await apiBytes(`/api/file?path=${encodeURIComponent(fullRelPath)}&head=${endByte}`);
    };

    return {
      name,
      size,
      lastModified,
      async arrayBuffer() {
        const b = await loadFull();
        return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
      },
      async text() {
        return textDecoder.decode(await loadFull());
      },
      slice(start = 0, end = size) {
        if (start === 0 && end > 0 && end <= 8192 && size > end) {
          return {
            async arrayBuffer() {
              const b = await loadHead(end);
              return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
            },
            async text() {
              return textDecoder.decode(await loadHead(end));
            }
          };
        }
        return {
          async arrayBuffer() {
            const b = await loadFull();
            const s = b.subarray(start, end);
            return s.buffer.slice(s.byteOffset, s.byteOffset + s.byteLength);
          },
          async text() {
            const b = await loadFull();
            return textDecoder.decode(b.subarray(start, end));
          }
        };
      },
      _ext: ext
    };
  }

  async function resolveAsRealOrLazyFile(fullRelPath, size, lastModified) {
    const name = fullRelPath.split('/').pop() || fullRelPath;
    const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
    if (IMG_EXTS.has(ext) || ext === 'pdf') {
      const lazy = makeLazyWorkspaceFile(fullRelPath, size, lastModified);
      const buf = await lazy.arrayBuffer();
      return new File([buf], name, { lastModified });
    }
    return makeLazyWorkspaceFile(fullRelPath, size, lastModified);
  }

  function createVcsDirHandle(relDir) {
    return {
      kind: 'directory',
      name: relDir.split('/').pop() || relDir,
      async getDirectoryHandle(name) {
        const child = `${relDir}/${name}`;
        const info = await apiJson(`/api/vcs/stat?path=${encodeURIComponent(child)}`);
        if (!info.exists || info.kind !== 'directory') {
          throw Object.assign(new Error('NotFound'), { name: 'NotFoundError' });
        }
        return createVcsDirHandle(child);
      },
      async getFileHandle(name) {
        const child = `${relDir}/${name}`;
        const info = await apiJson(`/api/vcs/stat?path=${encodeURIComponent(child)}`);
        if (!info.exists || info.kind !== 'file') {
          throw Object.assign(new Error('NotFound'), { name: 'NotFoundError' });
        }
        const stamp = `${info.size}:${info.lastModified}`;
        return {
          kind: 'file',
          name,
          async getFile() {
            return {
              name,
              size: info.size,
              lastModified: info.lastModified,
              async arrayBuffer() {
                const cached = vcsCache.get(child);
                if (cached && cached.stamp === stamp) {
                  const b = cached.bytes;
                  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
                }
                const bytes = await apiBytes(`/api/vcs/file?path=${encodeURIComponent(child)}`);
                vcsCache.set(child, { stamp, bytes });
                return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
              }
            };
          }
        };
      },
      async *values() {
        const data = await apiJson(`/api/vcs/list?dir=${encodeURIComponent(relDir)}`);
        for (const ent of (data.entries || [])) {
          if (ent.kind === 'directory') {
            yield createVcsDirHandle(`${relDir}/${ent.name}`);
          } else {
            yield { kind: 'file', name: ent.name };
          }
        }
      }
    };
  }

  function buildDirTree(files, subPrefix = '') {
    const root = { dirs: new Map(), files: [] };
    for (const f of files) {
      const parts = f.path.split('/').filter(Boolean);
      const fname = parts.pop();
      if (!fname) continue;
      let node = root;
      for (const d of parts) {
        if (!node.dirs.has(d)) node.dirs.set(d, { dirs: new Map(), files: [] });
        node = node.dirs.get(d);
      }
      const fullRelPath = subPrefix ? `${subPrefix}/${f.path}` : f.path;
      node.files.push({ name: fname, relPath: fullRelPath, size: f.size, lastModified: f.lastModified });
    }
    return root;
  }

  function createWorkspaceDirHandle(dirName, nodePromise, isRoot = false) {
    return {
      kind: 'directory',
      name: dirName,
      async queryPermission() { return 'granted'; },
      async requestPermission() { return 'granted'; },
      async getDirectoryHandle(name) {
        if (isRoot && (name === '.git' || name === '.jj')) {
          const info = await apiJson(`/api/vcs/stat?path=${encodeURIComponent(name)}`);
          if (!info.exists || info.kind !== 'directory') {
            throw Object.assign(new Error('NotFound'), { name: 'NotFoundError' });
          }
          return createVcsDirHandle(name);
        }
        const node = await nodePromise();
        const sub = node.dirs.get(name);
        if (!sub) throw Object.assign(new Error('NotFound'), { name: 'NotFoundError' });
        return createWorkspaceDirHandle(name, async () => sub, false);
      },
      async *values() {
        const node = await nodePromise();
        for (const f of node.files) {
          yield {
            kind: 'file',
            name: f.name,
            async getFile() {
              return await resolveAsRealOrLazyFile(f.relPath, f.size, f.lastModified);
            }
          };
        }
        for (const [subName, subNode] of node.dirs.entries()) {
          yield createWorkspaceDirHandle(subName, async () => subNode, false);
        }
      }
    };
  }

  function injectServerStyles() {
    if (document.getElementById('mfServerBridgeStyles')) return;
    const style = document.createElement('style');
    style.id = 'mfServerBridgeStyles';
    style.textContent = `
      .mf-server-badge {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        margin-left: 6px;
        padding: 2px 8px;
        border-radius: 999px;
        background: var(--accent-soft);
        border: 1px solid var(--accent);
        color: var(--accent);
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.02em;
        white-space: nowrap;
      }
      .mf-srv-picker-card {
        width: min(560px, 92vw);
        max-height: 78vh;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .mf-srv-crumb-bar {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 4px;
        padding: 6px 8px;
        border-radius: 7px;
        background: var(--bg);
        border: 1px solid var(--border);
        font-size: 12px;
      }
      .mf-srv-crumb-btn {
        border: none;
        background: transparent;
        color: var(--accent);
        font-weight: 600;
        cursor: pointer;
        padding: 2px 4px;
        border-radius: 4px;
      }
      .mf-srv-crumb-btn:hover { background: var(--accent-soft); }
      .mf-srv-list {
        flex: 1;
        min-height: 180px;
        max-height: 46vh;
        overflow-y: auto;
        border: 1px solid var(--border);
        border-radius: 8px;
        background: var(--bg);
        padding: 4px;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .mf-srv-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        width: 100%;
        text-align: left;
        padding: 7px 10px;
        border: none;
        border-radius: 6px;
        background: transparent;
        color: var(--text);
        font-size: 12.5px;
        cursor: pointer;
      }
      .mf-srv-row:hover { background: var(--surface); }
      .mf-srv-row.is-file-disabled { opacity: 0.55; cursor: default; }
      .mf-srv-actions {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
      }
    `;
    document.head.appendChild(style);
  }

  function applyServerNameBadge(serverName) {
    if (!serverName) return;
    const baseTitle = `MF Viewer (${serverName})`;
    document.documentElement.dataset.mfBaseTitle = baseTitle;
    window.dispatchEvent(new CustomEvent('mf:set-base-title', { detail: { baseTitle } }));
    if (!document.title.includes(`(${serverName})`)) {
      document.title = baseTitle;
    }
    const brand = document.querySelector('header.topbar .brand');
    if (!brand) return;
    let badge = document.getElementById('mfServerNameBadge');
    if (!badge) {
      badge = document.createElement('span');
      badge.id = 'mfServerNameBadge';
      badge.className = 'mf-server-badge';
      badge.title = 'リモートサーバーモード';
      brand.appendChild(badge);
    }
    badge.textContent = `🌐 ${serverName}`;
  }

  function ensurePickerModal() {
    let backdrop = document.getElementById('mfServerPickerModal');
    if (backdrop) return backdrop;
    backdrop = document.createElement('div');
    backdrop.id = 'mfServerPickerModal';
    backdrop.className = 'modal-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.innerHTML = `
      <div class="modal-card mf-srv-picker-card">
        <h3 id="mfSrvPickerTitle" style="margin:0;font-size:15px;"></h3>
        <div class="mf-srv-crumb-bar" id="mfSrvCrumbBar"></div>
        <div class="mf-srv-list" id="mfSrvList"></div>
        <div class="mf-srv-actions">
          <button type="button" id="mfSrvCancelBtn">キャンセル</button>
          <button type="button" class="primary" id="mfSrvSelectFolderBtn" style="display:none;">📁 このフォルダを開く</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.classList.remove('visible');
    });
    document.getElementById('mfSrvCancelBtn').addEventListener('click', () => {
      backdrop.classList.remove('visible');
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && backdrop.classList.contains('visible')) {
        backdrop.classList.remove('visible');
      }
    });
    return backdrop;
  }

  let activeServerName = '';
  let activeRootName = 'workspace';
  let activeSubPath = '';
  let activeFolderName = 'workspace';
  let hasServerGuide = false;

  function recentStorageKey() {
    return `mv_srv_recent_${activeServerName || 'default'}`;
  }

  function favStorageKey() {
    return `mv_srv_fav_${activeServerName || 'default'}`;
  }

  function getServerFavItems() {
    try {
      const raw = localStorage.getItem(favStorageKey());
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  function saveServerFavItems(list) {
    try { localStorage.setItem(favStorageKey(), JSON.stringify(list)); } catch (_) {}
  }

  function updateServerFavButton() {
    const btn = document.getElementById('favFolderBtn');
    if (!btn) return;
    btn.disabled = false;
    const key = `srv-dir:${activeSubPath}`;
    const isFav = getServerFavItems().some(x => x.key === key);
    btn.classList.toggle('is-fav', isFav);
    btn.title = isFav ? 'お気に入りから解除' : 'このフォルダをお気に入りに追加';
  }

  function removeServerFavItem(key) {
    const list = getServerFavItems().filter(x => x.key !== key);
    saveServerFavItems(list);
    updateServerFavButton();
    renderServerFavMenu();
  }

  function renderServerFavMenu() {
    const container = document.getElementById('favItemsContainer');
    if (!container) return;
    const list = getServerFavItems();
    container.innerHTML = '';
    if (!list.length) {
      container.innerHTML = '<div class="dropdown-empty">お気に入りはまだありません</div>';
      return;
    }
    for (const item of list) {
      const btn = document.createElement('button');
      btn.className = 'dropdown-item';
      btn.title = item.path ? `${activeRootName}/${item.path}` : activeRootName;
      btn.innerHTML = `<span>⭐</span><span class="recent-name">${escapeHtml(item.name)}</span><span class="recent-kind">お気に入り</span><span class="recent-del" title="お気に入りから削除" aria-label="お気に入りから削除">✕</span>`;
      const delBtn = btn.querySelector('.recent-del');
      if (delBtn) {
        delBtn.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          removeServerFavItem(item.key);
        };
      }
      btn.onclick = async () => {
        const menu = document.getElementById('fileDropdownMenu');
        if (menu) menu.classList.remove('visible');
        await openServerFolderSub(item.path, item.name, null, true);
      };
      container.appendChild(btn);
    }
  }

  function getServerRecentItems() {
    try {
      const raw = localStorage.getItem(recentStorageKey());
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  function saveServerRecentItems(list) {
    try { localStorage.setItem(recentStorageKey(), JSON.stringify(list)); } catch (_) {}
  }

  function recordServerRecentItem(item) {
    let list = getServerRecentItems().filter(x => x.key !== item.key);
    list.unshift({
      key: item.key,
      type: item.type,
      name: item.name,
      path: item.path || '',
      ext: item.ext || '',
      size: item.size || 0,
      lastModified: item.lastModified || 0
    });
    list = list.slice(0, 10);
    saveServerRecentItems(list);
    renderServerRecentMenu();
  }

  function removeServerRecentItem(key) {
    const list = getServerRecentItems().filter(x => x.key !== key);
    saveServerRecentItems(list);
    renderServerRecentMenu();
  }

  async function openServerFolderSub(subPath, displayName, preferFile = null, record = true) {
    const sub = (subPath || '').replace(/^\/+|\/+$/g, '');
    const initial = await fetchTree(sub, true);
    const folderName = displayName || initial.rootName || activeRootName;
    activeSubPath = sub;
    activeFolderName = folderName;
    const handle = createWorkspaceDirHandle(
      folderName,
      async () => {
        const t = await fetchTree(sub, false);
        return buildDirTree(t.files || [], sub);
      },
      sub === ''
    );
    if (record) {
      recordServerRecentItem({
        key: `srv-dir:${sub}`,
        type: 'folder',
        name: folderName,
        path: sub
      });
    }
    window.dispatchEvent(new CustomEvent('mf:mount-dir-handle', {
      detail: { dirHandle: handle, preferPath: preferFile }
    }));
    setTimeout(updateServerFavButton, 0);
  }

  async function openServerSingleFile(fpath, size, lastModified, record = true) {
    const fname = fpath.split('/').pop() || fpath;
    const ext = fname.includes('.') ? fname.split('.').pop().toLowerCase() : '';
    const fileObj = await resolveAsRealOrLazyFile(fpath, size, lastModified);
    if (record) {
      recordServerRecentItem({
        key: `srv-file:${fpath}`,
        type: 'file',
        name: fname,
        path: fpath,
        ext,
        size,
        lastModified
      });
    }
    window.dispatchEvent(new CustomEvent('mf:mount-files', {
      detail: { entries: [{ rel: fname, file: fileObj }] }
    }));
  }

  function renderServerRecentMenu() {
    const container = document.getElementById('recentItemsContainer');
    if (!container) return;
    const list = getServerRecentItems();
    container.innerHTML = '';
    if (!list.length) {
      container.innerHTML = '<div class="dropdown-empty">履歴はまだありません</div>';
      return;
    }
    for (const item of list) {
      const btn = document.createElement('button');
      btn.className = 'dropdown-item';
      btn.title = item.path ? `${activeRootName}/${item.path}` : activeRootName;
      const icon = item.type === 'folder' ? '📁' : '📄';
      const kind = item.type === 'folder' ? 'フォルダ' : (item.ext || 'file').toUpperCase();
      btn.innerHTML = `<span>${icon}</span><span class="recent-name">${escapeHtml(item.name)}</span><span class="recent-kind">${escapeHtml(kind)}</span><span class="recent-del" title="履歴から削除" aria-label="履歴から削除">✕</span>`;
      const delBtn = btn.querySelector('.recent-del');
      if (delBtn) {
        delBtn.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          removeServerRecentItem(item.key);
        };
      }
      btn.onclick = async () => {
        const menu = document.getElementById('fileDropdownMenu');
        if (menu) menu.classList.remove('visible');
        try {
          if (item.type === 'folder') {
            await openServerFolderSub(item.path, item.name, null, true);
          } else {
            await openServerSingleFile(item.path, item.size || 0, item.lastModified || 0, true);
          }
        } catch (err) {
          console.warn('Failed to reopen server recent item:', err);
          removeServerRecentItem(item.key);
        }
      };
      container.appendChild(btn);
    }
  }

  async function openServerPicker(mode, rootName) {
    const backdrop = ensurePickerModal();
    const titleEl = document.getElementById('mfSrvPickerTitle');
    const crumbEl = document.getElementById('mfSrvCrumbBar');
    const listEl = document.getElementById('mfSrvList');
    const selectFolderBtn = document.getElementById('mfSrvSelectFolderBtn');

    titleEl.textContent = mode === 'folder'
      ? `📁 サーバー上のフォルダを開く（${rootName} 配下）`
      : `📄 サーバー上のファイルを開く（${rootName} 配下）`;
    selectFolderBtn.style.display = mode === 'folder' ? 'inline-block' : 'none';

    let currentDir = '';
    const loadDir = async (dir) => {
      currentDir = dir || '';
      listEl.innerHTML = '<div style="padding:12px;font-size:12px;color:var(--text-muted);">読み込み中...</div>';
      const data = await apiJson(`/api/browse?dir=${encodeURIComponent(currentDir)}`);

      const parts = currentDir ? currentDir.split('/').filter(Boolean) : [];
      let crumbsHtml = `<button type="button" class="mf-srv-crumb-btn" data-dir="">🏠 ${escapeHtml(data.rootName)}</button>`;
      let acc = '';
      for (const p of parts) {
        acc = acc ? `${acc}/${p}` : p;
        crumbsHtml += `<span>/</span><button type="button" class="mf-srv-crumb-btn" data-dir="${escapeHtml(acc)}">${escapeHtml(p)}</button>`;
      }
      crumbEl.innerHTML = crumbsHtml;
      crumbEl.querySelectorAll('.mf-srv-crumb-btn').forEach(btn => {
        btn.addEventListener('click', () => loadDir(btn.dataset.dir || ''));
      });

      let rowsHtml = '';
      if (currentDir) {
        const parentDir = parts.slice(0, -1).join('/');
        rowsHtml += `<button type="button" class="mf-srv-row" data-nav-dir="${escapeHtml(parentDir)}"><span>⬆️ ..（上のフォルダへ）</span><span></span></button>`;
      }
      for (const d of (data.dirs || [])) {
        rowsHtml += `<button type="button" class="mf-srv-row" data-nav-dir="${escapeHtml(d.path)}"><span>📁 ${escapeHtml(d.name)}</span><span style="font-size:11px;color:var(--text-muted);">フォルダ</span></button>`;
      }
      for (const f of (data.files || [])) {
        if (mode === 'file') {
          rowsHtml += `<button type="button" class="mf-srv-row" data-pick-file="${escapeHtml(f.path)}" data-file-size="${f.size}" data-file-mtime="${f.lastModified}"><span>📄 ${escapeHtml(f.name)}</span><span style="font-size:11px;color:var(--text-muted);">${f.size.toLocaleString()} B</span></button>`;
        } else {
          rowsHtml += `<div class="mf-srv-row is-file-disabled"><span>📄 ${escapeHtml(f.name)}</span><span style="font-size:11px;color:var(--text-muted);">${f.size.toLocaleString()} B</span></div>`;
        }
      }
      if (!rowsHtml) {
        rowsHtml = '<div style="padding:12px;font-size:12px;color:var(--text-muted);">空のフォルダです</div>';
      }
      listEl.innerHTML = rowsHtml;

      listEl.querySelectorAll('[data-nav-dir]').forEach(btn => {
        btn.addEventListener('click', () => loadDir(btn.dataset.navDir || ''));
      });
      listEl.querySelectorAll('[data-pick-file]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const fpath = btn.dataset.pickFile;
          const size = Number(btn.dataset.fileSize || 0);
          const mtime = Number(btn.dataset.fileMtime || 0);
          backdrop.classList.remove('visible');
          await openServerSingleFile(fpath, size, mtime, true);
        });
      });
    };

    selectFolderBtn.onclick = async () => {
      const sub = currentDir;
      const folderName = sub ? (sub.split('/').pop() || sub) : rootName;
      backdrop.classList.remove('visible');
      await openServerFolderSub(sub, folderName, null, true);
    };

    backdrop.classList.add('visible');
    await loadDir('');
  }

  function hookFileMenuPickers(rootName) {
    const closeMenu = () => {
      const menu = document.getElementById('fileDropdownMenu');
      if (menu) menu.classList.remove('visible');
    };
    const fileMenuBtn = document.getElementById('fileMenuBtn');
    if (fileMenuBtn && !fileMenuBtn.dataset.mfSrvHooked) {
      fileMenuBtn.dataset.mfSrvHooked = '1';
      fileMenuBtn.addEventListener('click', () => {
        renderServerFavMenu();
        renderServerRecentMenu();
      });
    }
    const favFolderBtn = document.getElementById('favFolderBtn');
    if (favFolderBtn && !favFolderBtn.dataset.mfSrvHooked) {
      favFolderBtn.dataset.mfSrvHooked = '1';
      favFolderBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        const key = `srv-dir:${activeSubPath}`;
        let list = getServerFavItems();
        if (list.some(x => x.key === key)) {
          list = list.filter(x => x.key !== key);
        } else {
          list.unshift({ key, type: 'folder', name: activeFolderName, path: activeSubPath });
        }
        saveServerFavItems(list);
        updateServerFavButton();
        renderServerFavMenu();
      }, true);
    }
    const openFolderBtn = document.getElementById('openFolderBtn');
    const openFilesBtn = document.getElementById('openFilesBtn');
    if (openFolderBtn && !openFolderBtn.dataset.mfSrvHooked) {
      openFolderBtn.dataset.mfSrvHooked = '1';
      openFolderBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeMenu();
        openServerPicker('folder', rootName);
      }, true);
    }
    if (openFilesBtn && !openFilesBtn.dataset.mfSrvHooked) {
      openFilesBtn.dataset.mfSrvHooked = '1';
      openFilesBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeMenu();
        openServerPicker('file', rootName);
      }, true);
    }
    const openGuideBtn = document.getElementById('openGuideBtn');
    if (openGuideBtn && !openGuideBtn.dataset.mfSrvHooked) {
      openGuideBtn.dataset.mfSrvHooked = '1';
      openGuideBtn.addEventListener('click', async (e) => {
        if (!hasServerGuide) return;
        const hasWorkspaceGuide = !!document.querySelector('#fileList .tree-row[data-path="01_guide.md"], #fileList .tree-row[data-path$="/01_guide.md"]');
        if (hasWorkspaceGuide) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        const moreMenu = document.getElementById('topbarMoreMenu');
        if (moreMenu) moreMenu.classList.remove('visible');
        try {
          const bytes = await apiBytes('/api/guide');
          const guideFile = new File([bytes], '01_guide.md', { type: 'text/markdown' });
          window.dispatchEvent(new CustomEvent('mf:open-virtual-file', {
            detail: { path: '01_guide.md', file: guideFile }
          }));
        } catch (err) {
          console.error('Failed to open server guide:', err);
        }
      }, true);
    }
  }

  async function mountRemoteWorkspace() {
    try {
      injectServerStyles();
      const health = await apiJson('/api/health');
      activeServerName = health.serverName || '';
      activeRootName = health.rootName || 'workspace';
      hasServerGuide = !!health.hasGuide;
      applyServerNameBadge(activeServerName);
      hookFileMenuPickers(activeRootName);
      let preferFile = null;
      try { preferFile = localStorage.getItem('mv_last_file'); } catch (_) {}
      await openServerFolderSub('', activeRootName, preferFile, true);
    } catch (err) {
      console.error('MF Server Bridge error:', err);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountRemoteWorkspace);
  } else {
    mountRemoteWorkspace();
  }
})();
