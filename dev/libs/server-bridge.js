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

  // Cache for workspace tree & file contents keyed by path + size:mtime
  let treeCache = null;
  let treeFetchedAt = 0;
  const fileBufferCache = new Map(); // path -> { stamp, bytes }
  const vcsCache = new Map(); // relPath -> { stamp, bytes }

  async function fetchTree(force = false) {
    const now = Date.now();
    if (!force && treeCache && (now - treeFetchedAt) < 1200) {
      return treeCache;
    }
    treeCache = await apiJson('/api/tree');
    treeFetchedAt = Date.now();
    return treeCache;
  }

  function makeLazyWorkspaceFile(relPath, size, lastModified) {
    const name = relPath.split('/').pop() || relPath;
    const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
    const stamp = `${size}:${lastModified}`;

    const loadFull = async () => {
      const cached = fileBufferCache.get(relPath);
      if (cached && cached.stamp === stamp) return cached.bytes;
      const bytes = await apiBytes(`/api/file?path=${encodeURIComponent(relPath)}`);
      fileBufferCache.set(relPath, { stamp, bytes });
      return bytes;
    };

    const loadHead = async (endByte) => {
      const cached = fileBufferCache.get(relPath);
      if (cached && cached.stamp === stamp) return cached.bytes.subarray(0, endByte);
      return await apiBytes(`/api/file?path=${encodeURIComponent(relPath)}&head=${endByte}`);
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

  function buildDirTree(files) {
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
      node.files.push({ name: fname, relPath: f.path, size: f.size, lastModified: f.lastModified });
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
          const ext = f.name.includes('.') ? f.name.split('.').pop().toLowerCase() : '';
          yield {
            kind: 'file',
            name: f.name,
            async getFile() {
              if (IMG_EXTS.has(ext)) {
                const lazy = makeLazyWorkspaceFile(f.relPath, f.size, f.lastModified);
                const buf = await lazy.arrayBuffer();
                return new File([buf], f.name, { lastModified: f.lastModified });
              }
              return makeLazyWorkspaceFile(f.relPath, f.size, f.lastModified);
            }
          };
        }
        for (const [subName, subNode] of node.dirs.entries()) {
          yield createWorkspaceDirHandle(subName, async () => subNode, false);
        }
      }
    };
  }

  async function mountRemoteWorkspace() {
    try {
      const initial = await fetchTree(true);
      const rootHandle = createWorkspaceDirHandle(
        initial.rootName || 'workspace',
        async () => {
          const t = await fetchTree(false);
          return buildDirTree(t.files || []);
        },
        true
      );
      let preferFile = null;
      try { preferFile = localStorage.getItem('mv_last_file'); } catch (_) {}
      window.dispatchEvent(new CustomEvent('mf:mount-dir-handle', {
        detail: { dirHandle: rootHandle, preferPath: preferFile }
      }));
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
