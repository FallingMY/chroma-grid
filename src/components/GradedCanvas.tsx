import React, { useEffect, useRef } from 'react';
import { getChromaRenderer } from '@/engine';
import { useProjectStore } from '@/store/useProjectStore';

interface GradedCanvasProps {
  imageId: string;
  naturalWidth: number;
  naturalHeight: number;
  bypass?: boolean;
  className?: string;
  maxDimension?: number;
}

export const GradedCanvas: React.FC<GradedCanvasProps> = ({
  imageId,
  naturalWidth,
  naturalHeight,
  bypass = false,
  className = '',
  maxDimension = 1024,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const globalTick = useProjectStore((s) => s.renderTick);
  const imageTick = useProjectStore((s) => s.imageRenderTicks[imageId] ?? 0);
  const globalHold = useProjectStore((s) => s.canvasSettings.showOriginalHold);

  const effectiveBypass = bypass || globalHold;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const aspect = naturalWidth / Math.max(1, naturalHeight);
    let targetW = naturalWidth;
    let targetH = naturalHeight;
    if (Math.max(targetW, targetH) > maxDimension) {
      if (targetW >= targetH) {
        targetW = maxDimension;
        targetH = Math.max(1, Math.round(maxDimension / aspect));
      } else {
        targetH = maxDimension;
        targetW = Math.max(1, Math.round(maxDimension * aspect));
      }
    }

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const renderer = getChromaRenderer();
    renderer.renderToCanvas(imageId, canvas, {
      bypass: effectiveBypass,
      maxDisplayWidth: targetW,
      maxDisplayHeight: targetH,
    });
  }, [imageId, naturalWidth, naturalHeight, maxDimension, globalTick, imageTick, effectiveBypass]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{
        display: 'block',
        width: '100%',
        height: '100%',
        objectFit: 'contain',
      }}
    />
  );
};
