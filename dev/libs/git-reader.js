/*!
 * MF Viewer - Lightweight Read-Only Git Reader (Zero-Dependency)
 * MF Viewer core module (MIT License). Copyright (c) 2026 hinastory.
 * Supports loose objects and packfile v2 (including OFS_DELTA / REF_DELTA)
 * using browser-native DecompressionStream('deflate').
 * Designed to be swappable with isomorphic-git or another backend.
 */
(function (global) {
  'use strict';

  const textDecoder = new TextDecoder('utf-8', { fatal: false });
  const textEncoder = new TextEncoder();

  function toHex(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length; i++) {
      out += bytes[i].toString(16).padStart(2, '0');
    }
    return out;
  }

  function hexToBytes(hex) {
    const len = hex.length >> 1;
    const out = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      out[i] = parseInt(hex.substr(i * 2, 2), 16);
    }
    return out;
  }

  function compareBytes(a, b) {
    const len = Math.min(a.length, b.length);
    for (let i = 0; i < len; i++) {
      if (a[i] !== b[i]) return a[i] - b[i];
    }
    return a.length - b.length;
  }

  function readUint32BE(buf, offset) {
    return (
      ((buf[offset] << 24) >>> 0) +
      (buf[offset + 1] << 16) +
      (buf[offset + 2] << 8) +
      buf[offset + 3]
    );
  }

  function readUint64BE(buf, offset) {
    const hi = readUint32BE(buf, offset);
    const lo = readUint32BE(buf, offset + 4);
    return hi * 0x100000000 + lo;
  }

  async function inflateZlib(compressedBytes) {
    if (typeof DecompressionStream === 'function') {
      // Feed in small chunks and catch trailing-garbage errors after deflate stream ends
      const ds = new DecompressionStream('deflate');
      const writer = ds.writable.getWriter();
      const reader = ds.readable.getReader();
      const chunks = [];
      let total = 0;

      const readPromise = (async () => {
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            chunks.push(value);
            total += value.length;
          }
        } catch (_) {
          // Ignore trailing bytes error if we already got decompressed output
        }
      })();

      const writePromise = (async () => {
        try {
          // Write in 16KB chunks so trailing pack bytes don't abort before reading
          const CHUNK = 16384;
          for (let off = 0; off < compressedBytes.length; off += CHUNK) {
            await writer.write(compressedBytes.subarray(off, Math.min(off + CHUNK, compressedBytes.length)));
          }
          await writer.close();
        } catch (_) {}
      })();

      await Promise.all([readPromise, writePromise]);
      const out = new Uint8Array(total);
      let pos = 0;
      for (const c of chunks) {
        out.set(c, pos);
        pos += c.length;
      }
      return out;
    }
    throw new Error('DecompressionStream is not supported in this browser.');
  }

  function applyGitDelta(baseBytes, deltaBytes) {
    let pos = 0;
    const readVarInt = () => {
      let val = 0;
      let shift = 0;
      while (pos < deltaBytes.length) {
        const b = deltaBytes[pos++];
        val |= (b & 0x7f) << shift;
        if ((b & 0x80) === 0) break;
        shift += 7;
      }
      return val >>> 0;
    };

    const srcSize = readVarInt();
    if (srcSize !== baseBytes.length) {
      throw new Error(`Delta base size mismatch: expected ${srcSize}, got ${baseBytes.length}`);
    }
    const dstSize = readVarInt();
    const out = new Uint8Array(dstSize);
    let outPos = 0;

    while (pos < deltaBytes.length) {
      const cmd = deltaBytes[pos++];
      if (cmd & 0x80) {
        let cpOff = 0;
        let cpSize = 0;
        if (cmd & 0x01) cpOff |= deltaBytes[pos++];
        if (cmd & 0x02) cpOff |= deltaBytes[pos++] << 8;
        if (cmd & 0x04) cpOff |= deltaBytes[pos++] << 16;
        if (cmd & 0x08) cpOff |= (deltaBytes[pos++] << 24) >>> 0;
        if (cmd & 0x10) cpSize |= deltaBytes[pos++];
        if (cmd & 0x20) cpSize |= deltaBytes[pos++] << 8;
        if (cmd & 0x40) cpSize |= deltaBytes[pos++] << 16;
        if (cpSize === 0) cpSize = 0x10000;
        out.set(baseBytes.subarray(cpOff, cpOff + cpSize), outPos);
        outPos += cpSize;
      } else if (cmd > 0) {
        out.set(deltaBytes.subarray(pos, pos + cmd), outPos);
        pos += cmd;
        outPos += cmd;
      } else {
        throw new Error('Invalid delta opcode 0');
      }
    }
    return out;
  }

  function createFsaGitFs(rootDirHandle) {
    const dirCache = new Map();
    dirCache.set('', rootDirHandle);

    async function resolveDir(parts) {
      let cur = rootDirHandle;
      let key = '';
      for (const p of parts) {
        if (!p || p === '.') continue;
        key = key ? `${key}/${p}` : p;
        if (dirCache.has(key)) {
          cur = dirCache.get(key);
        } else {
          cur = await cur.getDirectoryHandle(p);
          dirCache.set(key, cur);
        }
      }
      return cur;
    }

    async function getFileHandle(relPath) {
      const clean = String(relPath).replace(/^\/+/, '').replace(/\/+$/, '');
      const parts = clean.split('/').filter(Boolean);
      const fname = parts.pop();
      if (!fname) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
      const dir = await resolveDir(parts);
      return await dir.getFileHandle(fname);
    }

    async function readBytes(relPath) {
      try {
        const fh = await getFileHandle(relPath);
        const f = await fh.getFile();
        return new Uint8Array(await f.arrayBuffer());
      } catch (err) {
        if (err && (err.name === 'NotFoundError' || err.name === 'TypeMismatchError')) {
          return null;
        }
        throw err;
      }
    }

    async function readText(relPath) {
      const bytes = await readBytes(relPath);
      return bytes ? textDecoder.decode(bytes) : null;
    }

    async function readdir(relPath) {
      try {
        const clean = String(relPath).replace(/^\/+/, '').replace(/\/+$/, '');
        const parts = clean ? clean.split('/').filter(Boolean) : [];
        const dir = await resolveDir(parts);
        const names = [];
        for await (const entry of dir.values()) {
          names.push(entry.name);
        }
        return names;
      } catch (_) {
        return [];
      }
    }

    async function readdirEntries(relPath) {
      try {
        const clean = String(relPath).replace(/^\/+/, '').replace(/\/+$/, '');
        const parts = clean ? clean.split('/').filter(Boolean) : [];
        const dir = await resolveDir(parts);
        const entries = [];
        for await (const entry of dir.values()) {
          entries.push({ name: entry.name, kind: entry.kind });
        }
        return entries;
      } catch (_) {
        return [];
      }
    }

    async function statFile(relPath) {
      try {
        const fh = await getFileHandle(relPath);
        const f = await fh.getFile();
        return { size: f.size, lastModified: f.lastModified };
      } catch (_) {
        return null;
      }
    }

    async function hasDir(name) {
      try {
        await rootDirHandle.getDirectoryHandle(name);
        return true;
      } catch (_) {
        return false;
      }
    }

    return { readBytes, readText, readdir, readdirEntries, statFile, hasDir, clearDirCache: () => { dirCache.clear(); dirCache.set('', rootDirHandle); } };
  }

  const OBJ_TYPE_NAMES = { 1: 'commit', 2: 'tree', 3: 'blob', 4: 'tag' };

  function parseCommitBytes(bytes) {
    const raw = textDecoder.decode(bytes);
    const sep = raw.indexOf('\n\n');
    const headerPart = sep >= 0 ? raw.slice(0, sep) : raw;
    const message = sep >= 0 ? raw.slice(sep + 2).replace(/\n+$/, '') : '';
    let tree = '';
    const parents = [];
    let authorName = '';
    let authorEmail = '';
    let timestamp = 0;

    for (const line of headerPart.split('\n')) {
      if (line.startsWith('tree ')) {
        tree = line.slice(5).trim();
      } else if (line.startsWith('parent ')) {
        parents.push(line.slice(7).trim());
      } else if (line.startsWith('author ')) {
        const m = line.slice(7).match(/^(.*?)\s+<([^>]*)>\s+(\d+)\s+([+-]\d{4})/);
        if (m) {
          authorName = m[1].trim();
          authorEmail = m[2].trim();
          timestamp = Number(m[3]) * 1000;
        }
      }
    }
    return { tree, parents, author: authorName, email: authorEmail, timestamp, message };
  }

  function parseTreeBytes(bytes) {
    const entries = [];
    let pos = 0;
    while (pos < bytes.length) {
      let spacePos = pos;
      while (spacePos < bytes.length && bytes[spacePos] !== 0x20) spacePos++;
      const mode = textDecoder.decode(bytes.subarray(pos, spacePos));
      let nullPos = spacePos + 1;
      while (nullPos < bytes.length && bytes[nullPos] !== 0x00) nullPos++;
      const name = textDecoder.decode(bytes.subarray(spacePos + 1, nullPos));
      const oidBytes = bytes.subarray(nullPos + 1, nullPos + 21);
      const oid = toHex(oidBytes);
      entries.push({ mode, name, oid, isTree: mode === '40000' || mode === '040000' });
      pos = nullPos + 21;
    }
    return entries;
  }

  function createGitRepoReader(fs) {
    const objCache = new Map();
    const commitCache = new Map();
    const treeCache = new Map();
    let packsCache = null;

    async function loadPacks() {
      if (packsCache) return packsCache;
      const names = await fs.readdir('.git/objects/pack');
      const idxNames = names.filter(n => n.endsWith('.idx'));
      const packs = [];
      for (const idxName of idxNames) {
        const base = idxName.slice(0, -4);
        if (!names.includes(base + '.pack')) continue;
        const idxBytes = await fs.readBytes(`.git/objects/pack/${idxName}`);
        if (!idxBytes || idxBytes.length < 1032) continue;
        // Check v2 magic: ff 74 4f 63, version 2
        if (idxBytes[0] !== 0xff || idxBytes[1] !== 0x74 || idxBytes[2] !== 0x4f || idxBytes[3] !== 0x63) continue;
        const ver = readUint32BE(idxBytes, 4);
        if (ver !== 2) continue;
        const fanout = new Uint32Array(256);
        for (let i = 0; i < 256; i++) {
          fanout[i] = readUint32BE(idxBytes, 8 + i * 4);
        }
        const total = fanout[255];
        packs.push({
          idxName,
          packPath: `.git/objects/pack/${base}.pack`,
          idxBytes,
          fanout,
          total,
          packBytes: null
        });
      }
      packsCache = packs;
      return packs;
    }

    function findOffsetInIdx(pack, oidBytes) {
      const first = oidBytes[0];
      const lo = first === 0 ? 0 : pack.fanout[first - 1];
      const hi = pack.fanout[first] - 1;
      if (lo > hi) return -1;
      const shaTableStart = 8 + 1024;
      let left = lo;
      let right = hi;
      while (left <= right) {
        const mid = (left + right) >>> 1;
        const off = shaTableStart + mid * 20;
        const cmp = compareBytes(pack.idxBytes.subarray(off, off + 20), oidBytes);
        if (cmp === 0) {
          const offsetTableStart = shaTableStart + pack.total * 20 + pack.total * 4;
          const rawOff = readUint32BE(pack.idxBytes, offsetTableStart + mid * 4);
          if (rawOff & 0x80000000) {
            const idx64 = rawOff & 0x7fffffff;
            const table64Start = offsetTableStart + pack.total * 4;
            return readUint64BE(pack.idxBytes, table64Start + idx64 * 8);
          }
          return rawOff;
        }
        if (cmp < 0) left = mid + 1;
        else right = mid - 1;
      }
      return -1;
    }

    async function readPackObjectAt(pack, offset) {
      if (!pack.packBytes) {
        pack.packBytes = await fs.readBytes(pack.packPath);
      }
      const buf = pack.packBytes;
      if (!buf || offset < 12 || offset >= buf.length) {
        throw new Error(`Invalid pack offset ${offset}`);
      }
      let pos = offset;
      let b = buf[pos++];
      const typeId = (b >> 4) & 0x07;
      let size = b & 0x0f;
      let shift = 4;
      while (b & 0x80) {
        b = buf[pos++];
        size |= (b & 0x7f) << shift;
        shift += 7;
      }

      if (typeId === 6) {
        // OFS_DELTA
        let c = buf[pos++];
        let relOff = c & 0x7f;
        while (c & 0x80) {
          c = buf[pos++];
          relOff = ((relOff + 1) << 7) | (c & 0x7f);
        }
        const baseObj = await readPackObjectAt(pack, offset - relOff);
        // Slice enough bytes for zlib stream
        const maxSlice = Math.min(buf.length - pos, Math.max(size * 2 + 128, 65536));
        const deltaBytes = await inflateZlib(buf.subarray(pos, pos + maxSlice));
        const resultBytes = applyGitDelta(baseObj.bytes, deltaBytes.subarray(0, size));
        return { type: baseObj.type, bytes: resultBytes };
      }
      if (typeId === 7) {
        // REF_DELTA
        const baseOid = toHex(buf.subarray(pos, pos + 20));
        pos += 20;
        const baseObj = await readObject(baseOid);
        const maxSlice = Math.min(buf.length - pos, Math.max(size * 2 + 128, 65536));
        const deltaBytes = await inflateZlib(buf.subarray(pos, pos + maxSlice));
        const resultBytes = applyGitDelta(baseObj.bytes, deltaBytes.subarray(0, size));
        return { type: baseObj.type, bytes: resultBytes };
      }

      const typeName = OBJ_TYPE_NAMES[typeId];
      if (!typeName) throw new Error(`Unsupported pack object type ${typeId}`);
      const maxSlice = Math.min(buf.length - pos, Math.max(size * 2 + 128, 65536));
      const raw = await inflateZlib(buf.subarray(pos, pos + maxSlice));
      return { type: typeName, bytes: raw.subarray(0, size) };
    }

    async function readObject(oid) {
      if (!oid || oid.length !== 40) throw new Error(`Invalid OID: ${oid}`);
      if (objCache.has(oid)) return objCache.get(oid);

      // 1. Try loose object
      const loosePath = `.git/objects/${oid.slice(0, 2)}/${oid.slice(2)}`;
      const compressed = await fs.readBytes(loosePath);
      if (compressed) {
        const raw = await inflateZlib(compressed);
        let nullPos = 0;
        while (nullPos < raw.length && raw[nullPos] !== 0x00) nullPos++;
        const hdr = textDecoder.decode(raw.subarray(0, nullPos));
        const spaceIdx = hdr.indexOf(' ');
        const type = hdr.slice(0, spaceIdx);
        const bytes = raw.subarray(nullPos + 1);
        const res = { type, bytes };
        objCache.set(oid, res);
        return res;
      }

      // 2. Try packfiles
      const packs = await loadPacks();
      const oidBytes = hexToBytes(oid);
      for (const pack of packs) {
        const offset = findOffsetInIdx(pack, oidBytes);
        if (offset >= 0) {
          const res = await readPackObjectAt(pack, offset);
          objCache.set(oid, res);
          return res;
        }
      }

      throw new Error(`Git object not found: ${oid}`);
    }

    async function resolveRef(refName) {
      const clean = refName.trim();
      const direct = await fs.readText(`.git/${clean}`);
      if (direct) {
        const val = direct.trim();
        if (val.startsWith('ref: ')) return await resolveRef(val.slice(5));
        if (/^[0-9a-f]{40}$/i.test(val)) return val.toLowerCase();
      }
      const packed = await fs.readText('.git/packed-refs');
      if (packed) {
        for (const line of packed.split(/\r?\n/)) {
          if (!line || line.startsWith('#') || line.startsWith('^')) continue;
          const sp = line.indexOf(' ');
          if (sp === 40 && line.slice(41).trim() === clean) {
            return line.slice(0, 40).toLowerCase();
          }
        }
      }
      return null;
    }

    async function getHeadInfo() {
      const headRaw = await fs.readText('.git/HEAD');
      if (!headRaw) return { branch: '', oid: null, isDetached: false, refPath: null };
      const val = headRaw.trim();
      if (val.startsWith('ref: ')) {
        const refPath = val.slice(5).trim();
        const branch = refPath.startsWith('refs/heads/') ? refPath.slice('refs/heads/'.length) : refPath;
        const oid = await resolveRef(refPath);
        return { branch, oid, isDetached: false, refPath: `.git/${refPath}` };
      }
      if (/^[0-9a-f]{40}$/i.test(val)) {
        const oid = val.toLowerCase();
        // Check if any local branch points to this OID (common in jj colocate mode)
        let matchedBranch = '';
        try {
          const heads = await fs.readdir('.git/refs/heads');
          for (const h of heads) {
            const rOid = await resolveRef(`refs/heads/${h}`);
            if (rOid === oid) {
              matchedBranch = h;
              break;
            }
          }
        } catch (_) {}
        return { branch: matchedBranch || oid.slice(0, 7), oid, isDetached: true, refPath: null };
      }
      return { branch: '', oid: null, isDetached: false, refPath: null };
    }

    async function peelToCommitOid(oid, depth = 0) {
      if (!oid || depth > 4) return oid;
      try {
        const obj = await readObject(oid);
        if (obj.type === 'commit') return oid;
        if (obj.type === 'tag') {
          const text = textDecoder.decode(obj.bytes);
          const m = text.match(/^object ([0-9a-f]{40})/m);
          if (m) return await peelToCommitOid(m[1].toLowerCase(), depth + 1);
        }
      } catch (_) {}
      return oid;
    }

    async function listRefs() {
      const branchMap = new Map();
      const tagMap = new Map();

      const packed = await fs.readText('.git/packed-refs');
      if (packed) {
        let lastTagName = null;
        for (const line of packed.split(/\r?\n/)) {
          if (!line || line.startsWith('#')) continue;
          if (line.startsWith('^') && lastTagName && /^[0-9a-f]{40}$/i.test(line.slice(1, 41))) {
            const existing = tagMap.get(lastTagName);
            if (existing) existing.targetOid = line.slice(1, 41).toLowerCase();
            lastTagName = null;
            continue;
          }
          lastTagName = null;
          const sp = line.indexOf(' ');
          if (sp === 40) {
            const oid = line.slice(0, 40).toLowerCase();
            const fullRef = line.slice(41).trim();
            if (fullRef.startsWith('refs/heads/')) {
              const name = fullRef.slice('refs/heads/'.length);
              branchMap.set(name, { name, refPath: fullRef, oid, targetOid: oid });
            } else if (fullRef.startsWith('refs/tags/')) {
              const name = fullRef.slice('refs/tags/'.length);
              tagMap.set(name, { name, refPath: fullRef, oid, targetOid: oid });
              lastTagName = name;
            }
          }
        }
      }

      async function walkRefDir(dirRel, prefix, targetMap, fullPrefix) {
        const entries = await fs.readdirEntries(dirRel);
        for (const ent of entries) {
          const name = prefix ? `${prefix}/${ent.name}` : ent.name;
          const childRel = `${dirRel}/${ent.name}`;
          if (ent.kind === 'directory') {
            await walkRefDir(childRel, name, targetMap, fullPrefix);
          } else {
            const oid = await resolveRef(`${fullPrefix}${name}`);
            if (oid) {
              targetMap.set(name, { name, refPath: `${fullPrefix}${name}`, oid, targetOid: null });
            }
          }
        }
      }

      await walkRefDir('.git/refs/heads', '', branchMap, 'refs/heads/');
      await walkRefDir('.git/refs/tags', '', tagMap, 'refs/tags/');

      const branches = Array.from(branchMap.values()).sort((a, b) => a.name.localeCompare(b.name));
      const tags = Array.from(tagMap.values()).sort((a, b) => a.name.localeCompare(b.name));
      for (const t of tags) {
        if (!t.targetOid) t.targetOid = await peelToCommitOid(t.oid);
      }

      const oidToRefs = new Map();
      const addRef = (oid, item) => {
        if (!oid) return;
        if (!oidToRefs.has(oid)) oidToRefs.set(oid, []);
        oidToRefs.get(oid).push(item);
      };
      for (const b of branches) addRef(b.oid, { type: 'branch', name: b.name });
      for (const t of tags) addRef(t.targetOid || t.oid, { type: 'tag', name: t.name });

      return { branches, tags, oidToRefs };
    }

    async function readCommit(oid) {
      if (commitCache.has(oid)) return commitCache.get(oid);
      const obj = await readObject(oid);
      if (obj.type !== 'commit') throw new Error(`Object ${oid} is not a commit`);
      const parsed = { oid, shortOid: oid.slice(0, 7), ...parseCommitBytes(obj.bytes) };
      commitCache.set(oid, parsed);
      return parsed;
    }

    async function readTree(treeOid) {
      if (treeCache.has(treeOid)) return treeCache.get(treeOid);
      const obj = await readObject(treeOid);
      if (obj.type !== 'tree') throw new Error(`Object ${treeOid} is not a tree`);
      const entries = parseTreeBytes(obj.bytes);
      treeCache.set(treeOid, entries);
      return entries;
    }

    async function findPathInTree(treeOid, relPath) {
      const parts = String(relPath).replace(/^\/+/, '').split('/').filter(Boolean);
      let curTree = treeOid;
      for (let i = 0; i < parts.length; i++) {
        const entries = await readTree(curTree);
        const hit = entries.find(e => e.name === parts[i]);
        if (!hit) return null;
        if (i === parts.length - 1) {
          return hit.isTree ? null : { oid: hit.oid, mode: hit.mode };
        }
        if (!hit.isTree) return null;
        curTree = hit.oid;
      }
      return null;
    }

    async function readFileAtCommit(commitOid, relPath) {
      const commit = await readCommit(commitOid);
      const hit = await findPathInTree(commit.tree, relPath);
      if (!hit) return null;
      const obj = await readObject(hit.oid);
      return {
        oid: hit.oid,
        bytes: obj.bytes,
        text: () => textDecoder.decode(obj.bytes)
      };
    }

    async function flattenTree(treeOid, prefix = '', out = new Map()) {
      const entries = await readTree(treeOid);
      for (const e of entries) {
        const p = prefix ? `${prefix}/${e.name}` : e.name;
        if (e.isTree) {
          await flattenTree(e.oid, p, out);
        } else {
          out.set(p, e.oid);
        }
      }
      return out;
    }

    async function getCommitChangedFiles(commitOid, parentOid = null) {
      const commit = await readCommit(commitOid);
      const pOid = parentOid !== undefined ? parentOid : (commit.parents[0] || null);
      const curMap = await flattenTree(commit.tree);
      const prevMap = pOid ? await flattenTree((await readCommit(pOid)).tree) : new Map();
      const changes = [];
      for (const [p, oid] of curMap.entries()) {
        if (!prevMap.has(p)) changes.push({ path: p, status: 'A' });
        else if (prevMap.get(p) !== oid) changes.push({ path: p, status: 'M' });
      }
      for (const p of prevMap.keys()) {
        if (!curMap.has(p)) changes.push({ path: p, status: 'D' });
      }
      changes.sort((a, b) => a.path.localeCompare(b.path));
      return changes;
    }

    async function getLog({ limit = 50, path = null, maxScan = 300, startOid = null } = {}) {
      let rootOid = startOid;
      if (!rootOid) {
        const head = await getHeadInfo();
        rootOid = head.oid;
      }
      if (!rootOid) return [];
      const visited = new Set();
      const queue = [rootOid];
      const commits = [];

      // Breadth/timestamp priority walk along first-parent primarily for speed
      while (queue.length && commits.length < limit && visited.size < maxScan) {
        // Pick newest timestamp among queue
        let bestIdx = 0;
        if (queue.length > 1) {
          let bestTs = -1;
          for (let i = 0; i < queue.length; i++) {
            try {
              const c = await readCommit(queue[i]);
              if (c.timestamp > bestTs) {
                bestTs = c.timestamp;
                bestIdx = i;
              }
            } catch (_) {}
          }
        }
        const oid = queue.splice(bestIdx, 1)[0];
        if (visited.has(oid)) continue;
        visited.add(oid);

        let commit;
        try {
          commit = await readCommit(oid);
        } catch (_) {
          continue;
        }
        for (const p of commit.parents) {
          if (!visited.has(p)) queue.push(p);
        }

        if (!path) {
          commits.push(commit);
          continue;
        }

        // Check if path changed vs first parent
        const curEntry = await findPathInTree(commit.tree, path);
        const parentOid = commit.parents[0] || null;
        let parentEntry = null;
        if (parentOid) {
          try {
            const pCommit = await readCommit(parentOid);
            parentEntry = await findPathInTree(pCommit.tree, path);
          } catch (_) {}
        }
        const curBlob = curEntry ? curEntry.oid : null;
        const prevBlob = parentEntry ? parentEntry.oid : null;
        if (curBlob !== prevBlob) {
          let status = 'M';
          if (!prevBlob && curBlob) status = 'A';
          else if (prevBlob && !curBlob) status = 'D';
          commits.push({ ...commit, fileStatus: status, fileBlobOid: curBlob });
        }
      }
      return commits;
    }

    async function getLogPage({ limit = 30, path = null, maxScan = 300, startOid = null, cursor = null } = {}) {
      let rootOid = startOid;
      if (!rootOid && !cursor) {
        const head = await getHeadInfo();
        rootOid = head.oid;
      }
      if (!rootOid && !cursor) return { commits: [], nextCursor: null, hasMore: false };

      const visited = cursor ? cursor.visited : new Set();
      const queue = cursor ? cursor.queue : [rootOid];
      const commits = [];
      let scanned = 0;

      while (queue.length && commits.length < limit && scanned < maxScan) {
        let bestIdx = 0;
        if (queue.length > 1) {
          let bestTs = -1;
          for (let i = 0; i < queue.length; i++) {
            try {
              const c = await readCommit(queue[i]);
              if (c.timestamp > bestTs) {
                bestTs = c.timestamp;
                bestIdx = i;
              }
            } catch (_) {}
          }
        }
        const oid = queue.splice(bestIdx, 1)[0];
        if (visited.has(oid)) continue;
        visited.add(oid);
        scanned++;

        let commit;
        try {
          commit = await readCommit(oid);
        } catch (_) {
          continue;
        }
        for (const p of commit.parents) {
          if (!visited.has(p)) queue.push(p);
        }

        if (!path) {
          commits.push(commit);
          continue;
        }

        const curEntry = await findPathInTree(commit.tree, path);
        const parentOid = commit.parents[0] || null;
        let parentEntry = null;
        if (parentOid) {
          try {
            const pCommit = await readCommit(parentOid);
            parentEntry = await findPathInTree(pCommit.tree, path);
          } catch (_) {}
        }
        const curBlob = curEntry ? curEntry.oid : null;
        const prevBlob = parentEntry ? parentEntry.oid : null;
        if (curBlob !== prevBlob) {
          let status = 'M';
          if (!prevBlob && curBlob) status = 'A';
          else if (prevBlob && !curBlob) status = 'D';
          commits.push({ ...commit, fileStatus: status, fileBlobOid: curBlob });
        }
      }

      const hasMore = queue.length > 0;
      const nextCursor = hasMore ? { visited, queue } : null;
      return { commits, nextCursor, hasMore };
    }

    function invalidateCache() {
      packsCache = null;
      fs.clearDirCache();
    }

    return {
      getHeadInfo,
      listRefs,
      getLog,
      getLogPage,
      readCommit,
      readFileAtCommit,
      getCommitChangedFiles,
      invalidateCache
    };
  }

  async function openRepo(rootDirHandle) {
    const fs = createFsaGitFs(rootDirHandle);
    const [hasGit, hasJj] = await Promise.all([fs.hasDir('.git'), fs.hasDir('.jj')]);
    if (!hasGit) {
      return { hasGit: false, hasJj, reader: null, fs };
    }
    const reader = createGitRepoReader(fs);
    return { hasGit: true, hasJj, reader, fs };
  }

  // Lightweight line-based Myers/LCS diff for text comparison
  function computeLineDiff(oldText, newText) {
    const a = String(oldText ?? '').split(/\r?\n/);
    const b = String(newText ?? '').split(/\r?\n/);
    const n = a.length;
    const m = b.length;

    // Trim common prefix and suffix for speed
    let prefix = 0;
    while (prefix < n && prefix < m && a[prefix] === b[prefix]) prefix++;
    let suffix = 0;
    while (suffix < n - prefix && suffix < m - prefix && a[n - 1 - suffix] === b[m - 1 - suffix]) suffix++;

    const midA = a.slice(prefix, n - suffix);
    const midB = b.slice(prefix, m - suffix);
    const ma = midA.length;
    const mb = midB.length;

    const ops = [];
    for (let i = 0; i < prefix; i++) {
      ops.push({ type: 'eq', oldLine: i + 1, newLine: i + 1, text: a[i] });
    }

    if (ma * mb <= 250000) {
      // Standard DP LCS on middle slice
      const dp = Array.from({ length: ma + 1 }, () => new Int32Array(mb + 1));
      for (let i = ma - 1; i >= 0; i--) {
        for (let j = mb - 1; j >= 0; j--) {
          dp[i][j] = midA[i] === midB[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
      let i = 0, j = 0;
      while (i < ma && j < mb) {
        if (midA[i] === midB[j]) {
          ops.push({ type: 'eq', oldLine: prefix + i + 1, newLine: prefix + j + 1, text: midA[i] });
          i++; j++;
        } else if (dp[i + 1][j] >= dp[i][j + 1]) {
          ops.push({ type: 'del', oldLine: prefix + i + 1, newLine: null, text: midA[i] });
          i++;
        } else {
          ops.push({ type: 'add', oldLine: null, newLine: prefix + j + 1, text: midB[j] });
          j++;
        }
      }
      while (i < ma) {
        ops.push({ type: 'del', oldLine: prefix + i + 1, newLine: null, text: midA[i] });
        i++;
      }
      while (j < mb) {
        ops.push({ type: 'add', oldLine: null, newLine: prefix + j + 1, text: midB[j] });
        j++;
      }
    } else {
      // Fallback for huge diffs
      for (let i = 0; i < ma; i++) ops.push({ type: 'del', oldLine: prefix + i + 1, newLine: null, text: midA[i] });
      for (let j = 0; j < mb; j++) ops.push({ type: 'add', oldLine: null, newLine: prefix + j + 1, text: midB[j] });
    }

    for (let k = 0; k < suffix; k++) {
      ops.push({ type: 'eq', oldLine: n - suffix + k + 1, newLine: m - suffix + k + 1, text: a[n - suffix + k] });
    }
    return ops;
  }

  // Parse commit message (supports jj / commit-with-log structured format)
  function parseCommitMessage(rawMsg) {
    const lines = String(rawMsg || '').split(/\r?\n/);
    const title = (lines[0] || '').trim();
    const rest = lines.slice(1).join('\n').trim();
    const logSections = [];
    const otherLines = [];
    let inSummary = false;

    for (const line of lines.slice(1)) {
      const trimmed = line.trim();
      if (/^##\s*会話ログ要約/.test(trimmed)) {
        inSummary = true;
        continue;
      }
      if (inSummary) {
        const m = line.match(/^-\s*([^:：\n]{1,24})[:：]\s*(.*)$/);
        if (m) {
          logSections.push({ label: m[1].trim(), text: m[2].trim() });
          continue;
        }
        if (/^##\s+/.test(trimmed)) {
          inSummary = false;
          otherLines.push(line);
          continue;
        }
        if (trimmed) {
          if (logSections.length) {
            const cur = logSections[logSections.length - 1];
            cur.text = cur.text ? `${cur.text}\n${trimmed}` : trimmed;
          } else {
            otherLines.push(line);
          }
        }
      } else if (trimmed) {
        otherLines.push(line);
      }
    }

    return {
      title,
      logSections,
      otherBody: otherLines.join('\n').trim(),
      raw: rest
    };
  }

  global.MfGitReader = {
    openRepo,
    computeLineDiff,
    parseCommitMessage
  };
})(typeof window !== 'undefined' ? window : globalThis);
