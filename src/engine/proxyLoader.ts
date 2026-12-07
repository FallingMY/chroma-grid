export interface LoadedImageProxy {
  naturalWidth: number;
  naturalHeight: number;
  hasAlpha: boolean;
  proxyBitmap: ImageBitmap;
  proxyPixels: Uint8ClampedArray;
  proxyWidth: number;
  proxyHeight: number;
}

async function decodeImageSource(file: File): Promise<{
  source: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: 'from-image',
        premultiplyAlpha: 'none',
      });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      try {
        const bitmap = await createImageBitmap(file, {
          imageOrientation: 'from-image',
        });
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          cleanup: () => bitmap.close(),
        };
      } catch {
        try {
          const bitmap = await createImageBitmap(file);
          return {
            source: bitmap,
            width: bitmap.width,
            height: bitmap.height,
            cleanup: () => bitmap.close(),
          };
        } catch {
          // Fall through to HTMLImageElement fallback
        }
      }
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.decoding = 'async';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Failed to decode image: ${file.name}`));
      el.src = url;
    });
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(url),
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

async function createStraightBitmapFromCanvas(
  canvas: HTMLCanvasElement | OffscreenCanvas
): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(canvas, { premultiplyAlpha: 'none' });
  } catch {
    return await createImageBitmap(canvas);
  }
}

function detectAlpha(pixels: Uint8ClampedArray): boolean {
  for (let i = 3; i < pixels.length; i += 4) {
    if (pixels[i] < 250) {
      return true;
    }
  }
  return false;
}

/**
 * Decodes an image file respecting EXIF orientation, builds a proxy canvas
 * bounded by `maxEdge`, extracts straight-alpha RGBA proxy pixels & alpha flag,
 * creates a straight-alpha proxy ImageBitmap, and immediately releases full-res memory.
 */
export async function loadImageFile(file: File, maxEdge = 1024): Promise<LoadedImageProxy> {
  const decoded = await decodeImageSource(file);
  try {
    const naturalWidth = Math.max(1, decoded.width);
    const naturalHeight = Math.max(1, decoded.height);
    const longEdge = Math.max(naturalWidth, naturalHeight);
    const scale = longEdge > maxEdge ? maxEdge / longEdge : 1;

    const proxyWidth = Math.max(1, Math.round(naturalWidth * scale));
    const proxyHeight = Math.max(1, Math.round(naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = proxyWidth;
    canvas.height = proxyHeight;

    const ctx =
      canvas.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' }) ??
      canvas.getContext('2d', { willReadFrequently: true });

    if (!ctx) {
      throw new Error('Failed to acquire 2D canvas context for proxy generation.');
    }

    ctx.clearRect(0, 0, proxyWidth, proxyHeight);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(decoded.source, 0, 0, proxyWidth, proxyHeight);

    const imageData = ctx.getImageData(0, 0, proxyWidth, proxyHeight);
    const proxyPixels = imageData.data;
    const hasAlpha = detectAlpha(proxyPixels);
    const proxyBitmap = await createStraightBitmapFromCanvas(canvas);

    // Release temporary canvas backing store promptly
    canvas.width = 0;
    canvas.height = 0;

    return {
      naturalWidth,
      naturalHeight,
      hasAlpha,
      proxyBitmap,
      proxyPixels,
      proxyWidth,
      proxyHeight,
    };
  } finally {
    decoded.cleanup();
  }
}

/* -------------------------------------------------------------------------- */
/* Demo Poster Pack Generator (6 realistic offline test assets)               */
/* -------------------------------------------------------------------------- */

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function addSubtleGrain(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  amount: number,
  seed: number,
  preserveAlpha = false
): void {
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  const rand = createSeededRandom(seed);
  const amp = amount * 2;
  for (let i = 0; i < data.length; i += 4) {
    if (preserveAlpha && data[i + 3] < 8) continue;
    const n = (rand() - 0.5) * amp;
    data[i] = Math.min(255, Math.max(0, data[i] + n));
    data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + n));
    data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + n));
  }
  ctx.putImageData(imageData, 0, 0);
}

function canvasToPngFile(canvas: HTMLCanvasElement, fileName: string): Promise<File> {
  return new Promise<File>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        canvas.width = 0;
        canvas.height = 0;
        if (!blob) {
          reject(new Error(`Failed to encode demo image: ${fileName}`));
          return;
        }
        resolve(new File([blob], fileName, { type: 'image/png', lastModified: Date.now() }));
      },
      'image/png'
    );
  });
}

function createCanvas2D(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { colorSpace: 'srgb' }) ?? canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create 2D canvas context for demo pack.');
  }
  return { canvas, ctx };
}

/** 01: Warm golden-hour editorial reference with architecture, skin-tone disk & crisp type */
async function buildEditorialRef(): Promise<File> {
  const w = 900;
  const h = 600;
  const { canvas, ctx } = createCanvas2D(w, h);

  // Warm golden-hour sky & sunlit plaster gradient
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#f4d9b0');
  bg.addColorStop(0.42, '#dca672');
  bg.addColorStop(0.76, '#9d5f43');
  bg.addColorStop(1, '#31211b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Soft sunlit glow
  const sun = ctx.createRadialGradient(w * 0.28, h * 0.22, 16, w * 0.28, h * 0.22, 420);
  sun.addColorStop(0, 'rgba(255, 246, 224, 0.85)');
  sun.addColorStop(0.5, 'rgba(242, 189, 122, 0.25)');
  sun.addColorStop(1, 'rgba(242, 189, 122, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);

  // Architectural colonnade & shadow geometry
  ctx.fillStyle = '#4a3126';
  ctx.fillRect(0, h * 0.68, w, h * 0.32);

  const floorGrad = ctx.createLinearGradient(0, h * 0.68, w, h);
  floorGrad.addColorStop(0, '#c89b72');
  floorGrad.addColorStop(0.5, '#7e533c');
  floorGrad.addColorStop(1, '#221714');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, h * 0.68, w, h * 0.32);

  // Sunlit arch wall on the left
  const archGrad = ctx.createLinearGradient(60, 70, 440, 480);
  archGrad.addColorStop(0, '#f7e5cc');
  archGrad.addColorStop(0.55, '#d5a87d');
  archGrad.addColorStop(1, '#84573e');
  ctx.fillStyle = archGrad;
  ctx.beginPath();
  ctx.moveTo(64, h * 0.72);
  ctx.lineTo(64, 210);
  ctx.arc(214, 210, 150, Math.PI, 0, false);
  ctx.lineTo(364, h * 0.72);
  ctx.closePath();
  ctx.fill();

  // Deep interior doorway shadow inside arch
  const doorGrad = ctx.createLinearGradient(125, 160, 305, h * 0.72);
  doorGrad.addColorStop(0, '#3a2620');
  doorGrad.addColorStop(1, '#18100d');
  ctx.fillStyle = doorGrad;
  ctx.beginPath();
  ctx.moveTo(132, h * 0.72);
  ctx.lineTo(132, 235);
  ctx.arc(214, 235, 82, Math.PI, 0, false);
  ctx.lineTo(296, h * 0.72);
  ctx.closePath();
  ctx.fill();

  // Warm terracotta column
  const colGrad = ctx.createLinearGradient(420, 0, 505, 0);
  colGrad.addColorStop(0, '#f3d4b2');
  colGrad.addColorStop(0.45, '#c68357');
  colGrad.addColorStop(1, '#5d3423');
  ctx.fillStyle = colGrad;
  ctx.fillRect(422, 62, 84, h * 0.66);

  // Portrait-like warm skin-tone sphere (for testing skin preservation)
  const skinX = 650;
  const skinY = 278;
  const skinR = 118;
  const skinGrad = ctx.createRadialGradient(
    skinX - 38,
    skinY - 42,
    12,
    skinX,
    skinY,
    skinR
  );
  skinGrad.addColorStop(0, '#f9dec8');
  skinGrad.addColorStop(0.32, '#e4b28e');
  skinGrad.addColorStop(0.68, '#b97c59');
  skinGrad.addColorStop(1, '#583324');
  ctx.fillStyle = skinGrad;
  ctx.beginPath();
  ctx.arc(skinX, skinY, skinR, 0, Math.PI * 2);
  ctx.fill();

  // Secondary warm olive accent block
  const oliveGrad = ctx.createLinearGradient(540, 420, 820, 520);
  oliveGrad.addColorStop(0, '#8f875e');
  oliveGrad.addColorStop(1, '#43412b');
  ctx.fillStyle = oliveGrad;
  ctx.fillRect(545, 428, 285, 76);

  // Subtle cast shadow line
  ctx.fillStyle = 'rgba(26, 16, 12, 0.35)';
  ctx.beginPath();
  ctx.moveTo(422, h * 0.68 + 40);
  ctx.lineTo(506, h * 0.68 + 40);
  ctx.lineTo(680, h);
  ctx.lineTo(520, h);
  ctx.closePath();
  ctx.fill();

  addSubtleGrain(ctx, w, h, 7, 101);

  // Crisp editorial typography (drawn AFTER grain to remain razor-sharp)
  ctx.fillStyle = '#fff5e6';
  ctx.font = '700 42px Georgia, "Times New Roman", serif';
  ctx.fillText('SOLSTICE', 542, 112);
  ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = 'rgba(255, 240, 220, 0.9)';
  ctx.fillText('EDITORIAL ARCHIVE  //  ISSUE 04  //  35MM GOLDEN', 542, 138);

  ctx.strokeStyle = 'rgba(255, 244, 228, 0.65)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(542, 152);
  ctx.lineTo(848, 152);
  ctx.stroke();

  ctx.fillStyle = '#f6e7d4';
  ctx.font = '500 14px system-ui, -apple-system, sans-serif';
  ctx.fillText('WARM TRAVERTINE & PORTRAIT TONE REFERENCE', 66, 558);

  return canvasToPngFile(canvas, '01_editorial_ref.png');
}

/** 02: Cool fluorescent green-cyan indoor cast with sharp technical typography */
async function buildCoolFluorescent(): Promise<File> {
  const w = 720;
  const h = 900;
  const { canvas, ctx } = createCanvas2D(w, h);

  // Sickly cool cyan-green indoor gradient
  const bg = ctx.createLinearGradient(0, 0, w * 0.6, h);
  bg.addColorStop(0, '#c2e4df');
  bg.addColorStop(0.35, '#7aaea9');
  bg.addColorStop(0.7, '#2d575b');
  bg.addColorStop(1, '#0e2226');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Overhead fluorescent tube light bloom
  const tube = ctx.createRadialGradient(w * 0.5, 95, 10, w * 0.5, 95, 390);
  tube.addColorStop(0, 'rgba(222, 255, 245, 0.95)');
  tube.addColorStop(0.45, 'rgba(138, 224, 210, 0.35)');
  tube.addColorStop(1, 'rgba(30, 80, 82, 0)');
  ctx.fillStyle = tube;
  ctx.fillRect(0, 0, w, h);

  // Subway/gallery tile grid
  ctx.strokeStyle = 'rgba(12, 38, 42, 0.25)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= w; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += 60) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Fluorescent tube fixture
  ctx.fillStyle = '#e7fff9';
  ctx.fillRect(140, 72, 440, 18);
  ctx.strokeStyle = '#538282';
  ctx.lineWidth = 3;
  ctx.strokeRect(138, 70, 444, 22);

  // Framed gallery poster inside scene
  ctx.fillStyle = '#12282d';
  ctx.fillRect(88, 178, 544, 512);
  const innerGrad = ctx.createLinearGradient(110, 200, 610, 668);
  innerGrad.addColorStop(0, '#d8f1ec');
  innerGrad.addColorStop(0.5, '#689c9a');
  innerGrad.addColorStop(1, '#1a3b42');
  ctx.fillStyle = innerGrad;
  ctx.fillRect(110, 200, 500, 468);

  // Geometric subject inside frame (cool skin/stone sculpture + steel bars)
  const sphere = ctx.createRadialGradient(295, 375, 16, 330, 410, 128);
  sphere.addColorStop(0, '#dff5ee');
  sphere.addColorStop(0.45, '#89b7b0');
  sphere.addColorStop(0.8, '#396166');
  sphere.addColorStop(1, '#112529');
  ctx.fillStyle = sphere;
  ctx.beginPath();
  ctx.arc(330, 410, 125, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#255259';
  ctx.fillRect(420, 250, 145, 360);
  ctx.fillStyle = '#97c9c2';
  ctx.fillRect(442, 272, 100, 120);

  addSubtleGrain(ctx, w, h, 8, 202);

  // High-frequency crisp typography & hairline specs (tests zero blur)
  ctx.fillStyle = '#09181b';
  ctx.font = '800 36px system-ui, -apple-system, sans-serif';
  ctx.fillText('METRO GALLERY', 132, 622);
  ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('EXHIBITION NO. 19  |  FLUORESCENT 5600K +18G  |  FLOOR 2B', 132, 648);

  ctx.fillStyle = '#d8f4ef';
  ctx.font = '500 14px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('SPECIMEN 02 — COOL CAST & CRISP EDGE INTEGRITY CHECK', 88, 742);
  ctx.fillStyle = 'rgba(205, 240, 234, 0.85)';
  ctx.font = '400 12px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('0123456789 ABCDEFGHIJKLMNOPQRSTUVWXYZ  //  1PX HAIRLINE TEST', 88, 768);

  ctx.strokeStyle = '#c4ebe5';
  ctx.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(88, 790 + i * 10);
    ctx.lineTo(632, 790 + i * 10);
    ctx.stroke();
  }

  return canvasToPngFile(canvas, '02_cool_fluorescent.png');
}

/** 03: Hyper-saturated neon magenta/cyan scene (stresses Chroma Ceiling & Hue Pull) */
async function buildNeonOversaturated(): Promise<File> {
  const w = 900;
  const h = 600;
  const { canvas, ctx } = createCanvas2D(w, h);

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#120026');
  bg.addColorStop(0.5, '#2b0047');
  bg.addColorStop(1, '#021a30');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Intense magenta & cyan neon halos
  const magGlow = ctx.createRadialGradient(260, 230, 12, 260, 230, 310);
  magGlow.addColorStop(0, 'rgba(255, 0, 195, 0.95)');
  magGlow.addColorStop(0.45, 'rgba(255, 0, 128, 0.45)');
  magGlow.addColorStop(1, 'rgba(255, 0, 128, 0)');
  ctx.fillStyle = magGlow;
  ctx.fillRect(0, 0, w, h);

  const cyanGlow = ctx.createRadialGradient(650, 260, 12, 650, 260, 320);
  cyanGlow.addColorStop(0, 'rgba(0, 250, 255, 0.95)');
  cyanGlow.addColorStop(0.45, 'rgba(0, 175, 255, 0.42)');
  cyanGlow.addColorStop(1, 'rgba(0, 175, 255, 0)');
  ctx.fillStyle = cyanGlow;
  ctx.fillRect(0, 0, w, h);

  // Dark skyline silhouettes
  ctx.fillStyle = '#090314';
  const buildings = [
    [0, 290, 110, 180],
    [100, 210, 95, 260],
    [185, 310, 125, 160],
    [300, 175, 115, 295],
    [405, 250, 130, 220],
    [525, 190, 105, 280],
    [620, 270, 145, 200],
    [755, 220, 145, 250],
  ];
  for (const [bx, by, bw, bh] of buildings) {
    ctx.fillRect(bx, by, bw, bh);
  }

  // Wet street reflection
  const street = ctx.createLinearGradient(0, 440, 0, h);
  street.addColorStop(0, '#140424');
  street.addColorStop(0.3, '#52005c');
  street.addColorStop(0.65, '#004868');
  street.addColorStop(1, '#080312');
  ctx.fillStyle = street;
  ctx.fillRect(0, 440, w, h - 440);

  // Horizontal reflection streaks
  for (let i = 0; i < 18; i++) {
    const y = 452 + i * 8;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 0, 212, 0.5)' : 'rgba(0, 255, 255, 0.5)';
    ctx.fillRect(90 + (i * 37) % 520, y, 160 + (i * 23) % 180, 3);
  }

  // Neon geometric rings & electric yellow accents
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#ff00cc';
  ctx.beginPath();
  ctx.arc(260, 235, 92, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#00ffff';
  ctx.beginPath();
  ctx.moveTo(525, 145);
  ctx.lineTo(785, 145);
  ctx.lineTo(720, 355);
  ctx.lineTo(460, 355);
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = '#ffe600';
  ctx.fillRect(368, 224, 150, 24);
  ctx.fillStyle = '#00ff66';
  ctx.fillRect(368, 260, 110, 16);

  addSubtleGrain(ctx, w, h, 7, 303);

  // Crisp neon sign typography
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 48px system-ui, -apple-system, sans-serif';
  ctx.fillText('HYPERDRIVE', 72, 116);
  ctx.fillStyle = '#00ffff';
  ctx.font = '700 14px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('SECTOR 09 // CHROMA SATURATION STRESS TEST // 2099', 74, 144);

  return canvasToPngFile(canvas, '03_neon_oversaturated.png');
}

/** 04: Washed-out low-contrast hazy vintage poster (tests PCHIP luma alignment) */
async function buildFlatVintage(): Promise<File> {
  const w = 720;
  const h = 900;
  const { canvas, ctx } = createCanvas2D(w, h);

  // Intentionally compressed tonal range (hazy milky low contrast)
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#c8c3b8');
  bg.addColorStop(0.55, '#b6b4a8');
  bg.addColorStop(1, '#9b9a90');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Soft hazy sun disc
  const haze = ctx.createRadialGradient(360, 290, 20, 360, 290, 240);
  haze.addColorStop(0, '#d7d1c3');
  haze.addColorStop(0.55, '#c4beb1');
  haze.addColorStop(1, 'rgba(182, 180, 168, 0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, w, h);

  // Distant coastal hills in low-contrast muted sage & taupe
  ctx.fillStyle = '#a3a599';
  ctx.beginPath();
  ctx.moveTo(0, 520);
  ctx.bezierCurveTo(180, 420, 380, 430, 720, 500);
  ctx.lineTo(720, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#8b8e84';
  ctx.beginPath();
  ctx.moveTo(0, 610);
  ctx.bezierCurveTo(220, 540, 490, 555, 720, 625);
  ctx.lineTo(720, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#75766f';
  ctx.beginPath();
  ctx.moveTo(0, 710);
  ctx.bezierCurveTo(240, 675, 480, 685, 720, 720);
  ctx.lineTo(720, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Botanical minimalist arch frame
  ctx.strokeStyle = '#7b786e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(116, 770);
  ctx.lineTo(116, 300);
  ctx.arc(360, 300, 244, Math.PI, 0, false);
  ctx.lineTo(604, 770);
  ctx.closePath();
  ctx.stroke();

  // Muted dusty rose sun sphere
  ctx.fillStyle = '#bfa69c';
  ctx.beginPath();
  ctx.arc(360, 310, 88, 0, Math.PI * 2);
  ctx.fill();

  addSubtleGrain(ctx, w, h, 9, 404);

  // Low-contrast vintage print typography
  ctx.fillStyle = '#62615b';
  ctx.font = '700 38px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.fillText('ANALOGUE HAZE', 360, 122);
  ctx.font = '500 13px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('LOW-CONTRAST FILM SCAN  //  LOT 07  //  PCHIP LUMA TEST', 360, 152);
  ctx.fillText('SHADOW FLOOR 0.34  ·  HIGHLIGHT CEILING 0.78', 360, 834);
  ctx.textAlign = 'left';

  return canvasToPngFile(canvas, '04_flat_vintage.png');
}

/** 05: True transparent PNG cutout badge with soft alpha shadow & crisp edges */
async function buildStickerAlphaCutout(): Promise<File> {
  const w = 760;
  const h = 760;
  const { canvas, ctx } = createCanvas2D(w, h);
  // Keep background 100% transparent!
  ctx.clearRect(0, 0, w, h);

  const cx = w / 2;
  const cy = h / 2;

  // Semi-transparent soft drop shadow (tests smooth straight-alpha compositing!)
  const shadow = ctx.createRadialGradient(cx + 12, cy + 28, 175, cx + 12, cy + 28, 315);
  shadow.addColorStop(0, 'rgba(14, 18, 30, 0.48)');
  shadow.addColorStop(0.75, 'rgba(14, 18, 30, 0.20)');
  shadow.addColorStop(1, 'rgba(14, 18, 30, 0)');
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.arc(cx + 12, cy + 28, 315, 0, Math.PI * 2);
  ctx.fill();

  // Scalloped die-cut seal outer shape
  const teeth = 24;
  const outerR = 266;
  const innerR = 244;
  ctx.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const angle = (i * Math.PI) / teeth;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();

  const sealGrad = ctx.createLinearGradient(cx - 240, cy - 240, cx + 240, cy + 240);
  sealGrad.addColorStop(0, '#f9f3e6');
  sealGrad.addColorStop(1, '#dfd2bc');
  ctx.fillStyle = sealGrad;
  ctx.fill();

  // Inner cobalt disc
  const discGrad = ctx.createLinearGradient(cx - 210, cy - 210, cx + 210, cy + 210);
  discGrad.addColorStop(0, '#2a62ff');
  discGrad.addColorStop(0.55, '#1937a8');
  discGrad.addColorStop(1, '#0d1b5c');
  ctx.fillStyle = discGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 214, 0, Math.PI * 2);
  ctx.fill();

  // Vibrant coral ribbon arc & gold ring
  ctx.strokeStyle = '#ff5442';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(cx, cy, 178, -Math.PI * 0.8, Math.PI * 0.25);
  ctx.stroke();

  ctx.strokeStyle = '#ffca3a';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 152, 0, Math.PI * 2);
  ctx.stroke();

  // Central geometric prism diamond
  ctx.fillStyle = '#ff6b4a';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 92);
  ctx.lineTo(cx + 82, cy);
  ctx.lineTo(cx, cy + 92);
  ctx.lineTo(cx - 82, cy);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffe066';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 92);
  ctx.lineTo(cx + 82, cy);
  ctx.lineTo(cx, cy + 12);
  ctx.closePath();
  ctx.fill();

  // Floating translucent pill tag on upper-right (tests partial alpha)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.beginPath();
  ctx.roundRect(cx + 76, cy - 252, 168, 46, 23);
  ctx.fill();
  ctx.fillStyle = '#14235e';
  ctx.font = '800 15px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ALPHA PNG', cx + 160, cy - 224);

  // Subtle grain ONLY on opaque/semi-opaque badge pixels (keeps transparent bg = 0)
  addSubtleGrain(ctx, w, h, 5, 505, true);

  // Crisp emblem typography
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 30px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CHROMA STUDIO', cx, cy + 12);
  ctx.fillStyle = '#ffe599';
  ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('ZERO-FRINGE CUTOUT  //  STRAIGHT ALPHA', cx, cy + 124);
  ctx.textAlign = 'left';

  return canvasToPngFile(canvas, '05_sticker_alpha_cutout.png');
}

/** 06: High-contrast deep navy moody night scene (tests slope guardrails & shadow roll-off) */
async function buildDeepNightMood(): Promise<File> {
  const w = 900;
  const h = 600;
  const { canvas, ctx } = createCanvas2D(w, h);

  // Deep midnight navy sky
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#040814');
  sky.addColorStop(0.55, '#0b1730');
  sky.addColorStop(1, '#060c1a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Subtle cold moon rim glow
  const moonGlow = ctx.createRadialGradient(190, 130, 8, 190, 130, 260);
  moonGlow.addColorStop(0, 'rgba(180, 215, 255, 0.9)');
  moonGlow.addColorStop(0.22, 'rgba(92, 146, 224, 0.35)');
  moonGlow.addColorStop(1, 'rgba(11, 23, 48, 0)');
  ctx.fillStyle = moonGlow;
  ctx.fillRect(0, 0, w, h);

  // Sharp moon disc
  ctx.fillStyle = '#dcecff';
  ctx.beginPath();
  ctx.arc(190, 130, 26, 0, Math.PI * 2);
  ctx.fill();

  // Warm amber streetlight pool on the right
  const lampPool = ctx.createRadialGradient(690, 390, 10, 690, 420, 260);
  lampPool.addColorStop(0, 'rgba(255, 194, 96, 0.92)');
  lampPool.addColorStop(0.35, 'rgba(218, 120, 42, 0.38)');
  lampPool.addColorStop(1, 'rgba(10, 16, 32, 0)');
  ctx.fillStyle = lampPool;
  ctx.fillRect(0, 0, w, h);

  // Architectural monolith in deep shadow with crisp rim light
  const monoGrad = ctx.createLinearGradient(340, 100, 560, 540);
  monoGrad.addColorStop(0, '#16284a');
  monoGrad.addColorStop(0.3, '#0b1428');
  monoGrad.addColorStop(1, '#03060d');
  ctx.fillStyle = monoGrad;
  ctx.fillRect(340, 96, 210, 420);

  // Rim highlight on left edge of monolith
  ctx.fillStyle = 'rgba(154, 198, 255, 0.55)';
  ctx.fillRect(340, 96, 4, 420);

  // Amber bounce light on right edge of monolith
  ctx.fillStyle = 'rgba(255, 180, 90, 0.45)';
  ctx.fillRect(546, 260, 4, 256);

  // Dark foreground plaza
  const ground = ctx.createLinearGradient(0, 485, 0, h);
  ground.addColorStop(0, '#091122');
  ground.addColorStop(1, '#020408');
  ctx.fillStyle = ground;
  ctx.fillRect(0, 485, w, h - 485);

  // Glowing amber streetlamp head
  ctx.fillStyle = '#fff0c7';
  ctx.beginPath();
  ctx.arc(690, 372, 11, 0, Math.PI * 2);
  ctx.fill();

  addSubtleGrain(ctx, w, h, 6, 606);

  // Crisp editorial typography
  ctx.fillStyle = '#dce8ff';
  ctx.font = '700 40px Georgia, "Times New Roman", serif';
  ctx.fillText('NOCTURNE', 66, 456);
  ctx.fillStyle = '#9bb4db';
  ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('MIDNIGHT EDITION  //  DEEP SHADOW GUARDRAIL TEST', 66, 482);

  return canvasToPngFile(canvas, '06_deep_night_mood.png');
}

/**
 * Generates 6 realistic, visually rich offline test images designed to
 * showcase and stress-test ChromaGrid's tonal, chroma, palette, and alpha pipelines.
 */
export async function createDemoPosterPack(): Promise<File[]> {
  return Promise.all([
    buildEditorialRef(),
    buildCoolFluorescent(),
    buildNeonOversaturated(),
    buildFlatVintage(),
    buildStickerAlphaCutout(),
    buildDeepNightMood(),
  ]);
}
