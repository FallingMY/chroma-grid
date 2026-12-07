import { LUT_SIZE, type Lut3D } from '@/types/color';

export interface RenderOptions {
  bypass?: boolean;
  maxDisplayWidth?: number;
  maxDisplayHeight?: number;
}

interface ImageGpuEntry {
  bitmap: ImageBitmap;
  imageTex: WebGLTexture | null;
  lut: Lut3D | null;
  lutTex: WebGLTexture | null;
  lutSize: number;
}

const VERTEX_SHADER_SOURCE = `#version 300 es
precision highp float;

in vec2 aPos;
out vec2 vUv;

void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SOURCE = `#version 300 es
precision highp float;
precision highp sampler3D;

in vec2 vUv;

uniform sampler2D uImage;
uniform sampler3D uImageLut;
uniform sampler3D uGlobalLut;
uniform float uImageLutSize;
uniform float uGlobalLutSize;
uniform float uBypass;

out vec4 fragColor;

vec3 sampleLut3D(sampler3D lutTex, float lutSize, vec3 rgb) {
  vec3 coord = (clamp(rgb, 0.0, 1.0) * (lutSize - 1.0) + 0.5) / lutSize;
  return texture(lutTex, coord).rgb;
}

void main() {
  vec4 tex = texture(uImage, vUv);
  vec3 graded;
  if (uBypass > 0.5) {
    graded = tex.rgb;
  } else {
    vec3 c1 = sampleLut3D(uImageLut, uImageLutSize, tex.rgb);
    graded = sampleLut3D(uGlobalLut, uGlobalLutSize, c1);
  }
  fragColor = vec4(clamp(graded, 0.0, 1.0) * tex.a, tex.a);
}
`;

function createIdentityLut(size = LUT_SIZE): Lut3D {
  const total = size * size * size;
  const data = new Float32Array(total * 3);
  const inv = 1 / (size - 1);
  let ptr = 0;
  for (let b = 0; b < size; b++) {
    const bf = b * inv;
    for (let g = 0; g < size; g++) {
      const gf = g * inv;
      for (let r = 0; r < size; r++) {
        data[ptr++] = r * inv;
        data[ptr++] = gf;
        data[ptr++] = bf;
      }
    }
  }
  return { size, data };
}

function sampleLutCpuTrilinear(
  lut: Lut3D,
  rIn: number,
  gIn: number,
  bIn: number,
  out: [number, number, number]
): void {
  const N = lut.size;
  const maxIdx = N - 1;
  const data = lut.data;

  const rScaled = (rIn <= 0 ? 0 : rIn >= 1 ? 1 : rIn) * maxIdx;
  const gScaled = (gIn <= 0 ? 0 : gIn >= 1 ? 1 : gIn) * maxIdx;
  const bScaled = (bIn <= 0 ? 0 : bIn >= 1 ? 1 : bIn) * maxIdx;

  const r0 = rScaled | 0;
  const g0 = gScaled | 0;
  const b0 = bScaled | 0;
  const r1 = r0 < maxIdx ? r0 + 1 : maxIdx;
  const g1 = g0 < maxIdx ? g0 + 1 : maxIdx;
  const b1 = b0 < maxIdx ? b0 + 1 : maxIdx;

  const fr = rScaled - r0;
  const fg = gScaled - g0;
  const fb = bScaled - b0;
  const omr = 1 - fr;
  const omg = 1 - fg;
  const omb = 1 - fb;

  const strideG = N * 3;
  const strideB = N * N * 3;

  const i000 = b0 * strideB + g0 * strideG + r0 * 3;
  const i100 = b0 * strideB + g0 * strideG + r1 * 3;
  const i010 = b0 * strideB + g1 * strideG + r0 * 3;
  const i110 = b0 * strideB + g1 * strideG + r1 * 3;
  const i001 = b1 * strideB + g0 * strideG + r0 * 3;
  const i101 = b1 * strideB + g0 * strideG + r1 * 3;
  const i011 = b1 * strideB + g1 * strideG + r0 * 3;
  const i111 = b1 * strideB + g1 * strideG + r1 * 3;

  const w000 = omb * omg * omr;
  const w100 = omb * omg * fr;
  const w010 = omb * fg * omr;
  const w110 = omb * fg * fr;
  const w001 = fb * omg * omr;
  const w101 = fb * omg * fr;
  const w011 = fb * fg * omr;
  const w111 = fb * fg * fr;

  out[0] =
    data[i000] * w000 +
    data[i100] * w100 +
    data[i010] * w010 +
    data[i110] * w110 +
    data[i001] * w001 +
    data[i101] * w101 +
    data[i011] * w011 +
    data[i111] * w111;
  out[1] =
    data[i000 + 1] * w000 +
    data[i100 + 1] * w100 +
    data[i010 + 1] * w010 +
    data[i110 + 1] * w110 +
    data[i001 + 1] * w001 +
    data[i101 + 1] * w101 +
    data[i011 + 1] * w011 +
    data[i111 + 1] * w111;
  out[2] =
    data[i000 + 2] * w000 +
    data[i100 + 2] * w100 +
    data[i010 + 2] * w010 +
    data[i110 + 2] * w110 +
    data[i001 + 2] * w001 +
    data[i101 + 2] * w101 +
    data[i011 + 2] * w011 +
    data[i111 + 2] * w111;
}

/**
 * Single shared offscreen WebGL2 renderer with Dual 3D LUT hardware chaining
 * (per-image Stage 1+2 LUT -> shared global Stage 3+4 LUT) and straight-alpha
 * zero-fringe premultiplication on output. Automatically falls back to RGBA8 LUTs
 * if float 3D texture upload fails, and to CPU 2D Canvas if WebGL2 is unavailable.
 */
export class ChromaWebGLRenderer {
  private static instance: ChromaWebGLRenderer | null = null;

  private glCanvas: HTMLCanvasElement | null = null;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private vbo: WebGLBuffer | null = null;

  private uImageLoc: WebGLUniformLocation | null = null;
  private uImageLutLoc: WebGLUniformLocation | null = null;
  private uGlobalLutLoc: WebGLUniformLocation | null = null;
  private uImageLutSizeLoc: WebGLUniformLocation | null = null;
  private uGlobalLutSizeLoc: WebGLUniformLocation | null = null;
  private uBypassLoc: WebGLUniformLocation | null = null;

  private identityLut: Lut3D = createIdentityLut(LUT_SIZE);
  private identityLutTex: WebGLTexture | null = null;
  private globalLut: Lut3D | null = null;
  private globalLutTex: WebGLTexture | null = null;
  private globalLutSize = LUT_SIZE;

  private images = new Map<string, ImageGpuEntry>();
  private useFloatLut = true;
  private contextLost = false;
  private disposed = false;

  // Reusable scratch buffers for zero-GC 3D LUT uploads
  private rgbaFloatScratch: Float32Array | null = null;
  private rgbaByteScratch: Uint8Array | null = null;
  // Reusable offscreen 2D canvas for CPU fallback
  private cpuCanvas: HTMLCanvasElement | null = null;

  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextLost = true;
    this.clearGpuHandlesOnly();
  };

  private readonly handleContextRestored = (): void => {
    if (this.disposed) return;
    this.contextLost = false;
    this.initGlPipeline();
    this.reuploadAllCachedResources();
  };

  static getInstance(): ChromaWebGLRenderer {
    if (!ChromaWebGLRenderer.instance || ChromaWebGLRenderer.instance.disposed) {
      ChromaWebGLRenderer.instance = new ChromaWebGLRenderer();
    }
    return ChromaWebGLRenderer.instance;
  }

  constructor() {
    if (typeof document !== 'undefined') {
      this.initGlContext();
    }
  }

  get isWebGL2(): boolean {
    return this.gl !== null && !this.contextLost;
  }

  private initGlContext(): void {
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 2;
    this.glCanvas = canvas;

    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    const gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });

    if (!gl) {
      this.gl = null;
      return;
    }

    this.gl = gl;
    if (!this.initGlPipeline()) {
      this.gl = null;
    }
  }

  private compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error('[ChromaWebGLRenderer] Shader compile error:', gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  private initGlPipeline(): boolean {
    const gl = this.gl;
    if (!gl) return false;

    const vs = this.compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SOURCE);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return false;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return false;
    }

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('[ChromaWebGLRenderer] Program link error:', gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      return false;
    }

    this.program = program;
    this.uImageLoc = gl.getUniformLocation(program, 'uImage');
    this.uImageLutLoc = gl.getUniformLocation(program, 'uImageLut');
    this.uGlobalLutLoc = gl.getUniformLocation(program, 'uGlobalLut');
    this.uImageLutSizeLoc = gl.getUniformLocation(program, 'uImageLutSize');
    this.uGlobalLutSizeLoc = gl.getUniformLocation(program, 'uGlobalLutSize');
    this.uBypassLoc = gl.getUniformLocation(program, 'uBypass');

    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    if (!vao || !vbo) return false;

    this.vao = vao;
    this.vbo = vbo;

    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );

    const aPosLoc = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(aPosLoc);
    gl.vertexAttribPointer(aPosLoc, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);

    // Upload default identity 3D LUT
    this.identityLutTex = this.createOrUpdateLutTexture(null, this.identityLut);
    return true;
  }

  private clearGpuHandlesOnly(): void {
    this.program = null;
    this.vao = null;
    this.vbo = null;
    this.identityLutTex = null;
    this.globalLutTex = null;
    for (const entry of this.images.values()) {
      entry.imageTex = null;
      entry.lutTex = null;
    }
  }

  private reuploadAllCachedResources(): void {
    if (!this.gl || this.contextLost) return;
    if (this.globalLut) {
      this.globalLutTex = this.createOrUpdateLutTexture(null, this.globalLut);
      this.globalLutSize = this.globalLut.size;
    }
    for (const entry of this.images.values()) {
      entry.imageTex = this.createOrUpdateImageTexture(null, entry.bitmap);
      if (entry.lut) {
        entry.lutTex = this.createOrUpdateLutTexture(null, entry.lut);
        entry.lutSize = entry.lut.size;
      }
    }
  }

  private createOrUpdateImageTexture(
    existing: WebGLTexture | null,
    bitmap: ImageBitmap
  ): WebGLTexture | null {
    const gl = this.gl;
    if (!gl || this.contextLost) return null;

    const tex = existing ?? gl.createTexture();
    if (!tex) return null;

    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return tex;
  }

  private getFloatScratch(texelCount: number): Float32Array {
    const needed = texelCount * 4;
    if (!this.rgbaFloatScratch || this.rgbaFloatScratch.length !== needed) {
      this.rgbaFloatScratch = new Float32Array(needed);
    }
    return this.rgbaFloatScratch;
  }

  private getByteScratch(texelCount: number): Uint8Array {
    const needed = texelCount * 4;
    if (!this.rgbaByteScratch || this.rgbaByteScratch.length !== needed) {
      this.rgbaByteScratch = new Uint8Array(needed);
    }
    return this.rgbaByteScratch;
  }

  private createOrUpdateLutTexture(
    existing: WebGLTexture | null,
    lut: Lut3D
  ): WebGLTexture | null {
    const gl = this.gl;
    if (!gl || this.contextLost) return null;

    const N = lut.size;
    const texelCount = N * N * N;
    const src = lut.data;

    const tex = existing ?? gl.createTexture();
    if (!tex) return null;

    gl.bindTexture(gl.TEXTURE_3D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    if (this.useFloatLut) {
      const buf = this.getFloatScratch(texelCount);
      for (let i = 0, j = 0; i < texelCount * 3; i += 3, j += 4) {
        buf[j] = src[i];
        buf[j + 1] = src[i + 1];
        buf[j + 2] = src[i + 2];
        buf[j + 3] = 1.0;
      }

      // Clear prior GL errors before probing float 3D texture upload
      while (gl.getError() !== gl.NO_ERROR) {
        // drain
      }
      gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA16F, N, N, N, 0, gl.RGBA, gl.FLOAT, buf);
      if (gl.getError() !== gl.NO_ERROR) {
        this.useFloatLut = false;
      }
    }

    if (!this.useFloatLut) {
      const buf = this.getByteScratch(texelCount);
      for (let i = 0, j = 0; i < texelCount * 3; i += 3, j += 4) {
        const r = src[i];
        const g = src[i + 1];
        const b = src[i + 2];
        buf[j] = r <= 0 ? 0 : r >= 1 ? 255 : (r * 255 + 0.5) | 0;
        buf[j + 1] = g <= 0 ? 0 : g >= 1 ? 255 : (g * 255 + 0.5) | 0;
        buf[j + 2] = b <= 0 ? 0 : b >= 1 ? 255 : (b * 255 + 0.5) | 0;
        buf[j + 3] = 255;
      }
      gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, N, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    }

    gl.bindTexture(gl.TEXTURE_3D, null);
    return tex;
  }

  setImageSource(id: string, bitmap: ImageBitmap): void {
    if (this.disposed) return;
    const existing = this.images.get(id);
    if (existing) {
      existing.bitmap = bitmap;
      existing.imageTex = this.createOrUpdateImageTexture(existing.imageTex, bitmap);
      return;
    }

    const imageTex = this.createOrUpdateImageTexture(null, bitmap);
    this.images.set(id, {
      bitmap,
      imageTex,
      lut: null,
      lutTex: null,
      lutSize: LUT_SIZE,
    });
  }

  setImageLut(id: string, lut: Lut3D): void {
    if (this.disposed) return;
    const existing = this.images.get(id);
    if (!existing) return;
    existing.lut = lut;
    existing.lutSize = lut.size;
    existing.lutTex = this.createOrUpdateLutTexture(existing.lutTex, lut);
  }

  setGlobalLut(lut: Lut3D): void {
    if (this.disposed) return;
    this.globalLut = lut;
    this.globalLutSize = lut.size;
    this.globalLutTex = this.createOrUpdateLutTexture(this.globalLutTex, lut);
  }

  removeImage(id: string): void {
    const entry = this.images.get(id);
    if (!entry) return;
    const gl = this.gl;
    if (gl && !this.contextLost) {
      if (entry.imageTex) gl.deleteTexture(entry.imageTex);
      if (entry.lutTex) gl.deleteTexture(entry.lutTex);
    }
    this.images.delete(id);
  }

  private resolveRenderSize(
    bitmap: ImageBitmap,
    targetCanvas: HTMLCanvasElement,
    options?: RenderOptions
  ): { drawW: number; drawH: number } {
    const maxW = options?.maxDisplayWidth;
    const maxH = options?.maxDisplayHeight;

    if ((maxW && maxW > 0) || (maxH && maxH > 0)) {
      let scale = 1;
      if (maxW && maxW > 0) {
        scale = Math.min(scale, maxW / bitmap.width);
      }
      if (maxH && maxH > 0) {
        scale = Math.min(scale, maxH / bitmap.height);
      }
      const w = Math.max(1, Math.round(bitmap.width * scale));
      const h = Math.max(1, Math.round(bitmap.height * scale));
      if (targetCanvas.width !== w || targetCanvas.height !== h) {
        targetCanvas.width = w;
        targetCanvas.height = h;
      }
      return { drawW: w, drawH: h };
    }

    const targetW = targetCanvas.width > 0 ? targetCanvas.width : bitmap.width;
    const targetH = targetCanvas.height > 0 ? targetCanvas.height : bitmap.height;
    if (targetCanvas.width !== targetW || targetCanvas.height !== targetH) {
      targetCanvas.width = targetW;
      targetCanvas.height = targetH;
    }

    const drawW = Math.max(1, Math.min(bitmap.width, targetW));
    const drawH = Math.max(1, Math.min(bitmap.height, targetH));
    return { drawW, drawH };
  }

  renderToCanvas(
    id: string,
    targetCanvas: HTMLCanvasElement,
    options?: RenderOptions
  ): void {
    if (this.disposed) return;
    const entry = this.images.get(id);
    if (!entry) return;

    const { drawW, drawH } = this.resolveRenderSize(entry.bitmap, targetCanvas, options);
    const targetCtx = targetCanvas.getContext('2d');
    if (!targetCtx) return;

    const bypass = Boolean(options?.bypass);
    const gl = this.gl;
    const glCanvas = this.glCanvas;

    if (!gl || !glCanvas || !this.program || !this.vao || this.contextLost) {
      this.renderCpuFallback(entry, targetCanvas, targetCtx, drawW, drawH, bypass);
      return;
    }

    if (!entry.imageTex) {
      entry.imageTex = this.createOrUpdateImageTexture(null, entry.bitmap);
      if (!entry.imageTex) return;
    }

    // Grow shared offscreen WebGL canvas only when needed to eliminate buffer reallocation churn
    if (glCanvas.width < drawW || glCanvas.height < drawH) {
      glCanvas.width = Math.max(glCanvas.width, drawW);
      glCanvas.height = Math.max(glCanvas.height, drawH);
    }

    // Place viewport at top-left in Canvas 2D space (y = glCanvas.height - drawH in WebGL space)
    const viewportY = glCanvas.height - drawH;
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, viewportY, drawW, drawH);
    gl.viewport(0, viewportY, drawW, drawH);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, entry.imageTex);
    gl.uniform1i(this.uImageLoc, 0);

    const imageLutTex = entry.lutTex ?? this.identityLutTex;
    const globalLutTex = this.globalLutTex ?? this.identityLutTex;

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_3D, imageLutTex);
    gl.uniform1i(this.uImageLutLoc, 1);
    gl.uniform1f(this.uImageLutSizeLoc, entry.lutTex ? entry.lutSize : this.identityLut.size);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_3D, globalLutTex);
    gl.uniform1i(this.uGlobalLutLoc, 2);
    gl.uniform1f(
      this.uGlobalLutSizeLoc,
      this.globalLutTex ? this.globalLutSize : this.identityLut.size
    );

    gl.uniform1f(this.uBypassLoc, bypass ? 1.0 : 0.0);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.bindVertexArray(null);
    gl.disable(gl.SCISSOR_TEST);

    targetCtx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
    targetCtx.drawImage(
      glCanvas,
      0,
      0,
      drawW,
      drawH,
      0,
      0,
      targetCanvas.width,
      targetCanvas.height
    );
  }

  private renderCpuFallback(
    entry: ImageGpuEntry,
    targetCanvas: HTMLCanvasElement,
    targetCtx: CanvasRenderingContext2D,
    drawW: number,
    drawH: number,
    bypass: boolean
  ): void {
    if (bypass || (!entry.lut && !this.globalLut)) {
      targetCtx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
      targetCtx.drawImage(entry.bitmap, 0, 0, targetCanvas.width, targetCanvas.height);
      return;
    }

    if (!this.cpuCanvas) {
      this.cpuCanvas = document.createElement('canvas');
    }
    const cpuCanvas = this.cpuCanvas;
    if (cpuCanvas.width !== drawW || cpuCanvas.height !== drawH) {
      cpuCanvas.width = drawW;
      cpuCanvas.height = drawH;
    }

    const cpuCtx = cpuCanvas.getContext('2d', { willReadFrequently: true });
    if (!cpuCtx) return;

    cpuCtx.clearRect(0, 0, drawW, drawH);
    cpuCtx.drawImage(entry.bitmap, 0, 0, drawW, drawH);

    const imageData = cpuCtx.getImageData(0, 0, drawW, drawH);
    const data = imageData.data;
    const inv255 = 1 / 255;
    const tmp1: [number, number, number] = [0, 0, 0];
    const tmp2: [number, number, number] = [0, 0, 0];
    const imageLut = entry.lut;
    const globalLut = this.globalLut;

    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      let r = data[i] * inv255;
      let g = data[i + 1] * inv255;
      let b = data[i + 2] * inv255;

      if (imageLut) {
        sampleLutCpuTrilinear(imageLut, r, g, b, tmp1);
        r = tmp1[0];
        g = tmp1[1];
        b = tmp1[2];
      }
      if (globalLut) {
        sampleLutCpuTrilinear(globalLut, r, g, b, tmp2);
        r = tmp2[0];
        g = tmp2[1];
        b = tmp2[2];
      }

      data[i] = r <= 0 ? 0 : r >= 1 ? 255 : (r * 255 + 0.5) | 0;
      data[i + 1] = g <= 0 ? 0 : g >= 1 ? 255 : (g * 255 + 0.5) | 0;
      data[i + 2] = b <= 0 ? 0 : b >= 1 ? 255 : (b * 255 + 0.5) | 0;
    }

    cpuCtx.putImageData(imageData, 0, 0);
    targetCtx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
    targetCtx.drawImage(
      cpuCanvas,
      0,
      0,
      drawW,
      drawH,
      0,
      0,
      targetCanvas.width,
      targetCanvas.height
    );
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    const gl = this.gl;
    if (gl && !this.contextLost) {
      for (const entry of this.images.values()) {
        if (entry.imageTex) gl.deleteTexture(entry.imageTex);
        if (entry.lutTex) gl.deleteTexture(entry.lutTex);
      }
      if (this.identityLutTex) gl.deleteTexture(this.identityLutTex);
      if (this.globalLutTex) gl.deleteTexture(this.globalLutTex);
      if (this.vbo) gl.deleteBuffer(this.vbo);
      if (this.vao) gl.deleteVertexArray(this.vao);
      if (this.program) gl.deleteProgram(this.program);
    }

    if (this.glCanvas) {
      this.glCanvas.removeEventListener('webglcontextlost', this.handleContextLost, false);
      this.glCanvas.removeEventListener('webglcontextrestored', this.handleContextRestored, false);
      this.glCanvas.width = 0;
      this.glCanvas.height = 0;
    }
    if (this.cpuCanvas) {
      this.cpuCanvas.width = 0;
      this.cpuCanvas.height = 0;
    }

    this.images.clear();
    this.clearGpuHandlesOnly();
    this.gl = null;
    this.glCanvas = null;
    this.cpuCanvas = null;
    this.globalLut = null;
    this.rgbaFloatScratch = null;
    this.rgbaByteScratch = null;

    if (ChromaWebGLRenderer.instance === this) {
      ChromaWebGLRenderer.instance = null;
    }
  }
}

export function getChromaRenderer(): ChromaWebGLRenderer {
  return ChromaWebGLRenderer.getInstance();
}
