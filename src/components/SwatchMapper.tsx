import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Lock, Unlock, Eye, EyeOff, RotateCcw, ArrowRight, Pipette } from 'lucide-react';
import { useI18n } from '@/i18n/useI18n';
import type { SwatchCluster, SwatchMapping, Vec3 } from '@/types/color';

interface SwatchMapperProps {
  mappings: SwatchMapping[];
  refPalette: SwatchCluster[];
  labToHex: (lab: Vec3) => string;
  hexToLab: (hex: string) => Vec3;
  onUpdateMapping: (id: string, patch: Partial<SwatchMapping>) => void;
  onResetMappings: () => void;
  disabled?: boolean;
  disabledReason?: string;
}

export const SwatchMapper: React.FC<SwatchMapperProps> = ({
  mappings,
  refPalette,
  labToHex,
  hexToLab,
  onUpdateMapping,
  onResetMappings,
  disabled = false,
  disabledReason,
}) => {
  const { t } = useI18n();
  const [editingId, setEditingId] = useState<string | null>(null);

  if (disabled && disabledReason) {
    return (
      <div className="p-3 rounded-lg bg-[#161616] border border-white/[0.07] text-[11px] text-[#a3a3a3] leading-relaxed">
        {disabledReason}
      </div>
    );
  }

  if (mappings.length === 0) {
    return (
      <div className="p-3 rounded-lg bg-[#161616] border border-white/[0.07] text-[11px] text-[#9e9e9e] leading-relaxed">
        {t.swatchMapper.empty}
      </div>
    );
  }

  return (
    <div className={`space-y-2 ${disabled ? 'opacity-45 pointer-events-none' : ''}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-[#c8c8c8] truncate">
          {t.swatchMapper.title}
        </span>
        <button
          type="button"
          onClick={onResetMappings}
          className="inline-flex items-center gap-1 px-2 py-1 min-h-[24px] rounded text-[10px] text-[#a3a3a3] hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
          title={t.swatchMapper.resetPairingTitle}
        >
          <RotateCcw className="w-3 h-3" />
          {t.swatchMapper.resetPairing}
        </button>
      </div>

      <div className="space-y-1.5">
        {mappings.map((m, rowIdx) => {
          const srcHex = labToHex(m.sourceLab);
          const tgtHex = m.pinned ? srcHex : labToHex(m.targetLab);
          const isEditing = editingId === m.id;

          return (
            <div
              key={m.id}
              className={`rounded-lg border transition-colors ${
                !m.enabled
                  ? 'bg-[#131313] border-white/[0.05] opacity-50'
                  : m.pinned
                    ? 'bg-[#1b1a16] border-[#e5a93c]/40'
                    : 'bg-[#181818] border-white/[0.07] hover:border-white/[0.14]'
              }`}
            >
              <div className="flex items-center gap-1.5 px-2.5 py-1.5">
                {/* Source Swatch */}
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-6 h-6 rounded-md border border-white/15 shrink-0 shadow-inner"
                    style={{ backgroundColor: srcHex }}
                    title={t.swatchMapper.sourceTip(srcHex)}
                  />
                  <span className="font-mono text-[10px] text-[#a6a6a6] uppercase w-[52px]">
                    {srcHex}
                  </span>
                </div>

                {/* Connector */}
                <div className="flex-1 flex items-center justify-center relative">
                  <div
                    className={`h-[1px] flex-1 ${
                      m.pinned ? 'bg-[#e5a93c]/60' : 'bg-white/18'
                    }`}
                  />
                  <ArrowRight
                    className={`w-3 h-3 mx-0.5 shrink-0 ${
                      m.pinned ? 'text-[#e5a93c]' : 'text-[#9a9a9a]'
                    }`}
                  />
                  <div
                    className={`h-[1px] flex-1 ${
                      m.pinned ? 'bg-[#e5a93c]/60' : 'bg-white/18'
                    }`}
                  />
                </div>

                {/* Target Swatch */}
                <button
                  type="button"
                  disabled={m.pinned || !m.enabled}
                  aria-label={`${t.swatchMapper.targetPickTip} (#${rowIdx + 1})`}
                  onClick={() => setEditingId(isEditing ? null : m.id)}
                  className={`flex items-center gap-1.5 px-1.5 py-0.5 min-h-[28px] rounded-md border transition-colors ${
                    isEditing
                      ? 'border-white/40 bg-white/[0.07]'
                      : 'border-transparent hover:border-white/18 hover:bg-white/[0.04]'
                  } ${m.pinned ? 'cursor-default' : 'cursor-pointer'}`}
                  title={m.pinned ? t.swatchMapper.targetLockedTip : t.swatchMapper.targetPickTip}
                >
                  <span
                    className="w-6 h-6 rounded-md border border-white/20 shrink-0"
                    style={{ backgroundColor: tgtHex }}
                  />
                  <span className="font-mono text-[10px] text-[#dcdcdc] uppercase w-[52px] text-left truncate">
                    {m.pinned ? t.common.locked : tgtHex}
                  </span>
                </button>

                {/* Pin Button — keeps original targetLab intact so unpinning restores it cleanly */}
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.88 }}
                  aria-label={`${m.pinned ? t.swatchMapper.unpinTip : t.swatchMapper.pinTip} (#${rowIdx + 1})`}
                  aria-pressed={m.pinned}
                  onClick={() => {
                    const nextPinned = !m.pinned;
                    onUpdateMapping(m.id, { pinned: nextPinned });
                    if (nextPinned && isEditing) setEditingId(null);
                  }}
                  title={m.pinned ? t.swatchMapper.unpinTip : t.swatchMapper.pinTip}
                  className={`p-1.5 min-w-[28px] min-h-[28px] flex items-center justify-center rounded-md transition-colors ${
                    m.pinned
                      ? 'bg-[#e5a93c]/20 text-[#e5a93c]'
                      : 'text-[#9e9e9e] hover:text-white hover:bg-white/[0.07]'
                  }`}
                >
                  {m.pinned ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                </motion.button>

                {/* Enable / Mute Toggle */}
                <button
                  type="button"
                  aria-label={`${m.enabled ? t.swatchMapper.muteTip : t.swatchMapper.unmuteTip} (#${rowIdx + 1})`}
                  aria-pressed={m.enabled}
                  onClick={() => onUpdateMapping(m.id, { enabled: !m.enabled })}
                  title={m.enabled ? t.swatchMapper.muteTip : t.swatchMapper.unmuteTip}
                  className={`p-1.5 min-w-[28px] min-h-[28px] flex items-center justify-center rounded-md transition-colors ${
                    m.enabled
                      ? 'text-[#9e9e9e] hover:text-white hover:bg-white/[0.07]'
                      : 'text-[#737373] hover:text-[#d0d0d0]'
                  }`}
                >
                  {m.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>
              </div>

              {/* Pop-down target selector */}
              <AnimatePresence initial={false}>
                {isEditing && !m.pinned && m.enabled && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="overflow-hidden border-t border-white/[0.07]"
                  >
                    <div className="px-2.5 py-2 bg-[#141414] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] text-[#9c9c9c] mr-0.5">
                          {t.swatchMapper.refColors}
                        </span>
                        {refPalette.map((refSwatch, idx) => {
                          const selected = m.refSwatchIndex === idx;
                          return (
                            <button
                              key={idx}
                              type="button"
                              aria-label={t.swatchMapper.mapToRefTip(refSwatch.srgbHex)}
                              onClick={() => {
                                onUpdateMapping(m.id, {
                                  targetLab: refSwatch.lab,
                                  refSwatchIndex: idx,
                                  pinned: false,
                                });
                                setEditingId(null);
                              }}
                              className={`w-6 h-6 rounded border transition-transform hover:scale-110 ${
                                selected
                                  ? 'border-white ring-1 ring-white/60'
                                  : 'border-white/25'
                              }`}
                              style={{ backgroundColor: refSwatch.srgbHex }}
                              title={t.swatchMapper.mapToRefTip(refSwatch.srgbHex)}
                            />
                          );
                        })}
                      </div>

                      <label
                        className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[26px] rounded bg-[#242424] hover:bg-[#2d2d2d] text-[10px] text-[#e0e0e0] cursor-pointer shrink-0 border border-white/[0.1]"
                        title={t.swatchMapper.customColorTitle}
                      >
                        <Pipette className="w-3 h-3" />
                        {t.common.custom}
                        <input
                          type="color"
                          aria-label={t.swatchMapper.customColorTitle}
                          value={tgtHex}
                          onChange={(e) => {
                            onUpdateMapping(m.id, {
                              targetLab: hexToLab(e.target.value),
                              refSwatchIndex: null,
                              pinned: false,
                            });
                          }}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </div>
  );
};
