import React, { useLayoutEffect, useRef } from 'react';
import { useIsPresent } from 'motion/react';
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

export const GradedCanvas: React.FC<GradedCanvasProps> = React.memo(
  ({
    imageId,
    naturalWidth,
    naturalHeight,
    bypass = false,
    className = '',
    maxDimension = 960,
  }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const isPresent = useIsPresent();
    const globalTick = useProjectStore((s) => s.renderTick);
    const imageTick = useProjectStore((s) => s.imageRenderTicks[imageId] ?? 0);
    const globalHold = useProjectStore((s) => s.canvasSettings.showOriginalHold);

    const effectiveBypass = bypass || globalHold;

    // useLayoutEffect paints synchronously before frame commit (zero 1-frame blank flash).
    // Skipping when !isPresent keeps exiting cards' painted pixels intact during 160ms dissolve.
    useLayoutEffect(() => {
      if (!isPresent) return;
      const canvas = canvasRef.current;
      if (!canvas) return;

      const renderer = getChromaRenderer();
      renderer.renderToCanvas(imageId, canvas, {
        bypass: effectiveBypass,
        maxDisplayWidth: maxDimension,
        maxDisplayHeight: maxDimension,
      });
    }, [
      isPresent,
      imageId,
      naturalWidth,
      naturalHeight,
      maxDimension,
      globalTick,
      imageTick,
      effectiveBypass,
    ]);

    return (
      <canvas
        ref={canvasRef}
        data-graded-canvas-id={imageId}
        draggable={false}
        className={className}
        style={{
          display: 'block',
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          pointerEvents: 'none',
        }}
      />
    );
  }
);

GradedCanvas.displayName = 'GradedCanvas';
