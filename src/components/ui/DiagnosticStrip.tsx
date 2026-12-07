import React, { useMemo } from 'react';
import { Loader2 } from 'lucide-react';
import type { SwatchCluster, TonalStats } from '@/types/color';

interface DiagnosticStripProps {
  sourceStats: TonalStats | null;
  refStats: TonalStats | null;
  sourcePalette?: SwatchCluster[];
  refPalette?: SwatchCluster[];
  isReference: boolean;
  refLabel: string;
  reanalyzing?: boolean;
}

function buildPolylinePoints(bins: number[], width: number, height: number): string {
  if (!bins.length) return '';
  const maxVal = Math.max(0.001, ...bins);
  return bins
    .map((v, idx) => {
      const x = (idx / (bins.length - 1)) * width;
      const y = height - (v / maxVal) * (height - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

function buildAreaPath(bins: number[], width: number, height: number): string {
  if (!bins.length) return '';
  const pts = buildPolylinePoints(bins, width, height);
  return `M 0,${height} L ${pts} L ${width},${height} Z`;
}

export const DiagnosticStrip: React.FC<DiagnosticStripProps> = ({
  sourceStats,
  refStats,
  sourcePalette = [],
  refPalette = [],
  isReference,
  refLabel,
  reanalyzing = false,
}) => {
  const srcPts = useMemo(
    () => (sourceStats ? buildPolylinePoints(sourceStats.lumaHistogram, 152, 34) : ''),
    [sourceStats]
  );
  const srcArea = useMemo(
    () => (sourceStats ? buildAreaPath(sourceStats.lumaHistogram, 152, 34) : ''),
    [sourceStats]
  );
  const refPts = useMemo(
    () => (refStats ? buildPolylinePoints(refStats.lumaHistogram, 152, 34) : ''),
    [refStats]
  );

  if (!sourceStats) {
    return (
      <div className="px-3 py-2.5 rounded-lg bg-[#171717] border border-white/[0.06] text-[11px] text-[#969696]">
        导入并选中图片后，在此实时对照参考影调与主色板
      </div>
    );
  }

  return (
    <div className="p-2.5 rounded-lg bg-[#161616] border border-white/[0.07] space-y-2">
      <div className="flex items-center justify-between text-[10px]">
        <div className="flex items-center gap-2 text-[#b0b0b0]">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-[2px] bg-[#ececec] rounded-full" />
            当前
          </span>
          {!isReference && refStats && (
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-[2px] bg-[#e5a93c] rounded-full" />
              {refLabel}
            </span>
          )}
          {reanalyzing && (
            <span className="inline-flex items-center gap-1 text-[#e5a93c]">
              <Loader2 className="w-2.5 h-2.5 animate-spin" />
              重算统计
            </span>
          )}
        </div>
        <span
          className="font-mono tabular-nums text-[#9c9c9c]"
          title="暗/中/亮明度分位 (2%/50%/98%) 与高饱和度分位 (90%)"
        >
          影调 {Math.round(sourceStats.l02 * 100)}·{Math.round(sourceStats.l50 * 100)}·
          {Math.round(sourceStats.l98 * 100)} · 饱和 {(sourceStats.c90 * 100).toFixed(0)}
        </span>
      </div>

      <div className="flex items-center gap-2.5">
        <svg
          viewBox="0 0 152 34"
          aria-label="明度分布对比波形"
          className="w-[152px] h-[34px] shrink-0 rounded bg-[#101010] border border-white/[0.05]"
          preserveAspectRatio="none"
        >
          {srcArea && <path d={srcArea} fill="rgba(255,255,255,0.09)" />}
          {refPts && !isReference && (
            <polyline
              points={refPts}
              fill="none"
              stroke="#e5a93c"
              strokeWidth="1.25"
              strokeDasharray="2.5 2"
              strokeOpacity="0.9"
            />
          )}
          {srcPts && (
            <polyline
              points={srcPts}
              fill="none"
              stroke="#efefef"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          )}
        </svg>

        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-[#a0a0a0] w-6 shrink-0">当前</span>
            <div className="flex-1 flex h-3 rounded overflow-hidden border border-white/[0.1]">
              {sourcePalette.length > 0 ? (
                sourcePalette.map((s, idx) => (
                  <div
                    key={idx}
                    className="flex-1 h-full"
                    style={{ backgroundColor: s.srgbHex }}
                    title={`当前主色 ${s.srgbHex}`}
                  />
                ))
              ) : (
                <div className="flex-1 bg-[#222]" />
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-[#e5a93c] w-6 shrink-0">参考</span>
            <div className="flex-1 flex h-3 rounded overflow-hidden border border-white/[0.1]">
              {refPalette.length > 0 ? (
                refPalette.map((s, idx) => (
                  <div
                    key={idx}
                    className="flex-1 h-full"
                    style={{ backgroundColor: s.srgbHex }}
                    title={`参考主色 ${s.srgbHex}`}
                  />
                ))
              ) : (
                <div className="flex-1 bg-[#1d1d1d] flex items-center justify-center text-[9px] text-[#8a8a8a]">
                  共性均值
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
