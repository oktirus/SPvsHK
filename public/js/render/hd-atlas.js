// Спільний 1080p direct-draw завантажувач і рендерер для HD WebP-атласів (432×432, 1:1 під SCALE=6).
// Працює безпосередньо на головному 1920×1080 полотні з високим згладжуванням і per-pose опорними точками.

const scratch = typeof document !== 'undefined' ? document.createElement('canvas') : null;
const scratchCtx = scratch ? scratch.getContext('2d') : null;

function ensureScratch(w, h) {
  if (!scratch) return null;
  if (scratch.width !== w || scratch.height !== h) {
    scratch.width = w;
    scratch.height = h;
  }
  scratchCtx.globalCompositeOperation = 'source-over';
  scratchCtx.clearRect(0, 0, w, h);
  return scratchCtx;
}

export async function loadImage(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

// P-2/P-3: ледачий on-demand P2-реколор економить ~209 МБ RAM і прибирає 3 довгі паузи по 300–485 мс на старті.
function buildAltCanvas(img, recolorFn) {
  if (!recolorFn || typeof document === 'undefined') return img;
  const cv = document.createElement('canvas');
  cv.width = img.naturalWidth || img.width;
  cv.height = img.naturalHeight || img.height;
  const cx = cv.getContext('2d');
  cx.drawImage(img, 0, 0);
  const id = cx.getImageData(0, 0, cv.width, cv.height);
  recolorFn(id.data);
  cx.putImageData(id, 0, 0);
  return cv;
}

export function ensureAltSrc(atlas, page = null) {
  if (!atlas) return null;
  if (page) {
    if (!page.altImg) page.altImg = buildAltCanvas(page.img, atlas.recolorFn);
    return page.altImg;
  }
  if (!atlas.altImg) atlas.altImg = buildAltCanvas(atlas.img, atlas.recolorFn);
  return atlas.altImg;
}

export async function loadHdAtlas(webpUrl, jsonUrl, recolorFn) {
  const [img, meta] = await Promise.all([
    loadImage(webpUrl),
    fetch(jsonUrl).then((r) => {
      if (!r.ok) throw new Error(`Failed to load ${jsonUrl}`);
      return r.json();
    }),
  ]);
  const [cellW, cellH] = meta.cell;
  const cols = meta.cols;
  const rows = meta.rows;
  const anchors = [];
  for (const info of Object.values(meta.poses)) {
    anchors[info.index] = info.anchor || meta.anchor;
  }
  return { img, altImg: null, recolorFn: recolorFn || null, meta, cellW, cellH, cols, rows, anchors, defaultAnchor: meta.anchor };
}

export async function loadMultiHdAtlas(pageUrls, jsonUrl, recolorFn) {
  const [imgs, meta] = await Promise.all([
    Promise.all(pageUrls.map((u) => loadImage(u))),
    fetch(jsonUrl).then((r) => {
      if (!r.ok) throw new Error(`Failed to load ${jsonUrl}`);
      return r.json();
    }),
  ]);
  const [cellW, cellH] = meta.cell;
  const cols = meta.cols;
  const anchors = [];
  for (const info of Object.values(meta.poses)) {
    anchors[info.index] = info.anchor || meta.anchor;
  }
  const pages = meta.pages.map((p, i) => ({ img: imgs[i], altImg: null, start: p.start, count: p.count }));
  return { img: imgs[0], altImg: null, recolorFn: recolorFn || null, pages, meta, cellW, cellH, cols, rows: meta.pages[0].rows, anchors, defaultAnchor: meta.anchor };
}

export function drawHdFighter(ctx, atlas, id, xPx, yPx, face = 1, scale = 1, alt = false, post = null, sxScale = 1, syScale = 1) {
  const { cellW, cellH, cols } = atlas;
  const [apx, apy] = atlas.anchors[id] || atlas.defaultAnchor;
  const page = atlas.pages ? atlas.pages.find((p) => id >= p.start && id < p.start + p.count) : null;
  const localId = page ? id - page.start : id;
  const col = localId % cols;
  const row = Math.floor(localId / cols);
  const sx = col * cellW;
  const sy = row * cellH;
  const src = alt ? ensureAltSrc(atlas, page) : (page ? page.img : atlas.img);

  let drawSrc = src;
  let drawSx = sx;
  let drawSy = sy;

  const hasTint = !!(post && post.tint);
  const hasSil = !!(post && post.sil);
  const hasDissolve = !!(post && post.dissolve > 0.001);
  if ((hasTint || hasSil || hasDissolve) && scratchCtx) {
    const sc = ensureScratch(cellW, cellH);
    if (sc) {
      sc.drawImage(src, sx, sy, cellW, cellH, 0, 0, cellW, cellH);
      if (hasSil) {
        const [r, g, b] = post.sil;
        sc.globalCompositeOperation = 'source-atop';
        sc.fillStyle = `rgb(${r},${g},${b})`;
        sc.fillRect(0, 0, cellW, cellH);
      } else if (hasTint) {
        const [[r, g, b], a] = post.tint;
        sc.globalCompositeOperation = 'source-atop';
        sc.fillStyle = `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
        sc.fillRect(0, 0, cellW, cellH);
      }
      if (hasDissolve) {
        const d = Math.max(0, Math.min(1, post.dissolve));
        const band = Math.round(cellH * d);
        const edgeY = post.fromTop ? band : cellH - band;
        // F-2: сяючий рваний кант матеріалу на межі розчинення (вогонь / лід / камінь)
        if (d > 0.04 && d < 0.96) {
          sc.globalAlpha = 0.85;
          sc.globalCompositeOperation = 'source-atop';
          const edgeCol = post.mat === 'ice' ? '#c8f6ff' : post.mat === 'stone' ? '#b8a998' : '#ff9840';
          sc.fillStyle = edgeCol;
          for (let k = 0; k < 22; k++) {
            const xk = (k * 43 + edgeY * 7) % cellW;
            const yk = edgeY + Math.round(Math.sin(k * 1.9 + edgeY * 0.25) * 14);
            if (yk >= 0 && yk < cellH) sc.fillRect(xk, yk, 16 + (k % 3) * 8, 5);
          }
        }
        // Скидаємо alpha/fillStyle після tint, інакше destination-out лишає напівпрозорий «привид»!
        sc.globalAlpha = 1;
        sc.fillStyle = '#000000';
        sc.globalCompositeOperation = 'destination-out';
        if (post.fromTop) {
          sc.fillRect(0, 0, cellW, band);
        } else {
          sc.fillRect(0, cellH - band, cellW, band);
        }
        // Шумові рвані вирізи на межі розчинення замість рівної прямої смуги
        for (let y = -22; y < 22; y += 5) {
          const yy = edgeY + y;
          if (yy >= 0 && yy < cellH) {
            const cut = Math.round((Math.sin(yy * 0.55) * 0.35 + Math.cos(yy * 1.3) * 0.25 + 0.5) * cellW * 0.38);
            const rx = Math.max(0, Math.min(cellW - cut, (yy * 29 + 13) % cellW));
            sc.fillRect(rx, yy, cut, 4);
          }
        }
      }
      sc.globalAlpha = 1;
      sc.fillStyle = '#000000';
      sc.globalCompositeOperation = 'source-over';
      drawSrc = scratch;
      drawSx = 0;
      drawSy = 0;
    }
  }

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(xPx, yPx);
  ctx.scale((face < 0 ? -scale : scale) * sxScale, scale * syScale);
  ctx.drawImage(drawSrc, drawSx, drawSy, cellW, cellH, -apx, -apy, cellW, cellH);
  ctx.restore();
}
