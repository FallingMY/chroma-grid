import React, { useEffect, useRef } from 'react';

interface BitmapThumbProps {
  bitmap: ImageBitmap;
  maxSide?: number;
  className?: string;
}

/**
 * Lightweight 2D canvas thumbnail renderer for an existing ImageBitmap.
 * Zero ObjectURL allocation and instant pixel-sharp downscale.
 */
export const BitmapThumb: React.FC<BitmapThumbProps> = ({
  bitmap,
  maxSide = 96,
  className = 'w-10 h-10 rounded object-cover bg-[#0e0e0e]',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bw = Math.max(1, bitmap.width);
    const bh = Math.max(1, bitmap.height);
    const scale = Math.min(maxSide / Math.max(bw, bh), 1);
    const w = Math.max(1, Math.round(bw * scale));
    const h = Math.max(1, Math.round(bh * scale));

    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, w, h);
  }, [bitmap, maxSide]);

  return <canvas ref={canvasRef} className={className} />;
};
