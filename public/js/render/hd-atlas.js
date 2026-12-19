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
  let altImg = img;
  if (recolorFn && typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = img.naturalWidth;
    cv.height = img.naturalHeight;
    const cx = cv.getContext('2d');
    cx.drawImage(img, 0, 0);
    const id = cx.getImageData(0, 0, cv.width, cv.height);
    recolorFn(id.data);
    cx.putImageData(id, 0, 0);
    altImg = cv;
  }
  return { img, altImg, meta, cellW, cellH, cols, rows, anchors, defaultAnchor: meta.anchor };
}

export function drawHdFighter(ctx, atlas, id, xPx, yPx, face = 1, scale = 1, alt = false, post = null) {
  const { cellW, cellH, cols } = atlas;
  const [apx, apy] = atlas.anchors[id] || atlas.defaultAnchor;
  const col = id % cols;
  const row = Math.floor(id / cols);
  const sx = col * cellW;
  const sy = row * cellH;
  const src = alt ? atlas.altImg : atlas.img;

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
        // Скидаємо alpha/fillStyle після tint, інакше destination-out лишає напівпрозорий «привид»!
        sc.globalAlpha = 1;
        sc.fillStyle = '#000000';
        sc.globalCompositeOperation = 'destination-out';
        const band = Math.round(cellH * d);
        if (post.fromTop) {
          sc.fillRect(0, 0, cellW, band);
        } else {
          sc.fillRect(0, cellH - band, cellW, band);
        }
        // Невеликі рвані смуги на межі розчинення для аркадного ефекту
        const edgeY = post.fromTop ? band : cellH - band;
        for (let y = -18; y < 18; y += 6) {
          const yy = edgeY + y;
          if (yy >= 0 && yy < cellH) {
            const cut = Math.round((Math.sin(yy * 0.7) * 0.5 + 0.5) * cellW * 0.35);
            sc.fillRect((yy * 17) % (cellW - cut), yy, cut, 3);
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
  ctx.scale(face < 0 ? -scale : scale, scale);
  ctx.drawImage(drawSrc, drawSx, drawSy, cellW, cellH, -apx, -apy, cellW, cellH);
  ctx.restore();
}
