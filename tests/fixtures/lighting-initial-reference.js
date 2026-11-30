// Pre-optimization initializer: oracle for final light-buffer parity only.
({
  initChunk(c) {
    const bl = c.blocks,
      sky = c.sky,
      blk = c.blk,
      ox = c.cx * 16,
      oz = c.cz * 16;
    sky.fill(0);
    blk.fill(0);
    // 1. Straight-down sky light per column
    for (let x = 0; x < 16; x++)
      for (let z = 0; z < 16; z++) {
        const base = (x << 11) | (z << 7);
        let l = 15;
        for (let y = CHUNK_H - 1; y >= 0; y--) {
          const def = Blocks.byId[bl[base | y]];
          if (def.opaque) l = 0;
          else if (def.opacity && l > 0) l = Math.max(0, l - def.opacity);
          sky[base | y] = l;
          if (l === 0) {
            for (let yy = y - 1; yy >= 0; yy--) sky[base | yy] = 0;
            break;
          }
        }
      }
    // 2. Seed sky BFS from lit blocks that border a darker non-opaque block (inside chunk) + all border columns
    this.qh = this.qt = 0;
    for (let x = 0; x < 16; x++)
      for (let z = 0; z < 16; z++) {
        const base = (x << 11) | (z << 7),
          border = x === 0 || x === 15 || z === 0 || z === 15;
        for (let y = 0; y < CHUNK_H; y++) {
          const l = sky[base | y];
          if (l === 0) continue;
          if (border) {
            this.push(ox + x, y, oz + z);
            continue;
          }
          if (
            (x > 0 && sky[base - 2048 + y] < l - 1) ||
            (x < 15 && sky[base + 2048 + y] < l - 1) ||
            (z > 0 && sky[base - 128 + y] < l - 1) ||
            (z < 15 && sky[base + 128 + y] < l - 1)
          )
            this.push(ox + x, y, oz + z);
        }
      }
    this.seedFromNeighbors(c, true);
    this.propagate(true);
    // 3. Block light from emitters
    this.qh = this.qt = 0;
    for (let x = 0; x < 16; x++)
      for (let z = 0; z < 16; z++) {
        const base = (x << 11) | (z << 7);
        for (let y = 0; y < CHUNK_H; y++) {
          const e = Blocks.byId[bl[base | y]].light;
          if (e) {
            blk[base | y] = e;
            this.push(ox + x, y, oz + z);
          }
        }
      }
    this.seedFromNeighbors(c, false);
    this.propagate(false);
    c.state = CH_LIT;
    ChunkManager.invalidate(c);
  },
}).initChunk;
