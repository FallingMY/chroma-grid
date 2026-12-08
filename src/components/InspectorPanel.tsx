import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Wand2,
  RotateCcw,
  CopyCheck,
  Save,
  FolderOpen,
  Star,
  Info,
  ImagePlus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { hexToOklab, oklabToHex } from '@/core/color';
import { useI18n } from '@/i18n/useI18n';
import { useProjectStore } from '@/store/useProjectStore';
import type { ExternalReferenceItem } from '@/types/project';
import { PrecisionSlider } from './ui/PrecisionSlider';
import { SegmentedControl } from './ui/SegmentedControl';
import { DiagnosticStrip } from './ui/DiagnosticStrip';
import { HueToneControl } from './ui/HueToneControl';
import { SwatchMapper } from './SwatchMapper';

const TEMP_GRADIENT =
  'linear-gradient(90deg, #3c5d8c 0%, #2b2b2b 50%, #9b7038 100%)';
const TINT_GRADIENT =
  'linear-gradient(90deg, #3d7a58 0%, #2b2b2b 50%, #8f477d 100%)';

interface ToggleRowProps {
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  label,
  description,
  checked,
  disabled = false,
  onChange,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-[#191919] hover:bg-[#202020] border border-white/[0.07] text-left transition-colors disabled:opacity-40 disabled:pointer-events-none"
  >
    <div className="min-w-0">
      <div className="text-[11px] font-medium text-[#e6e6e6]">{label}</div>
      {description && (
        <div className="text-[10px] text-[#9a9a9a] mt-0.5 leading-snug">{description}</div>
      )}
    </div>
    <div
      className={`relative w-8 h-[18px] rounded-full shrink-0 transition-colors ${
        checked ? 'bg-[#efefef]' : 'bg-[#333333]'
      }`}
    >
      <motion.span
        layout
        transition={{ type: 'spring', stiffness: 520, damping: 35 }}
        className={`absolute top-[2px] w-3.5 h-3.5 rounded-full shadow ${
          checked ? 'left-[16px] bg-[#111]' : 'left-[2px] bg-[#a0a0a0]'
        }`}
      />
    </div>
  </button>
);

const ExternalRefThumbnail: React.FC<{ bitmap: ImageBitmap }> = ({ bitmap }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const maxSide = 96;
    const scale = Math.min(
      maxSide / Math.max(1, bitmap.width),
      maxSide / Math.max(1, bitmap.height),
      1
    );
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    canvas.width = w;
    canvas.height = h;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);
  }, [bitmap]);

  return (
    <canvas
      ref={canvasRef}
      className="w-12 h-12 rounded-md object-cover bg-[#0e0e0e] border border-white/15 shrink-0"
    />
  );
};

interface ExternalReferenceCardProps {
  externalReference: ExternalReferenceItem | null;
  onSelectFile: (file: File) => Promise<void>;
  onClear: () => void;
}

const ExternalReferenceCard: React.FC<ExternalReferenceCardProps> = ({
  externalReference,
  onSelectFile,
  onClear,
}) => {
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    void onSelectFile(file);
  };

  return (
    <div
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          e.stopPropagation();
          setDragActive(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setDragActive(false);
        }
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files?.length) {
          e.preventDefault();
          e.stopPropagation();
          setDragActive(false);
          handleFile(e.dataTransfer.files[0]);
        }
      }}
      className={`p-2.5 rounded-lg border transition-colors ${
        dragActive
          ? 'bg-[#221f16] border-[#e5a93c]'
          : externalReference
            ? 'bg-[#1a1814] border-[#e5a93c]/35'
            : 'bg-[#171717] border-dashed border-white/[0.16]'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          handleFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {!externalReference ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#ececec]">
              <ImagePlus className="w-3.5 h-3.5 text-[#e5a93c] shrink-0" />
              {t.inspector.extRefCardTitle}
            </span>
          </div>
          <p className="text-[10px] text-[#a0a0a0] leading-relaxed">
            {t.inspector.extRefEmptyDesc}
          </p>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 min-h-[28px] rounded-md bg-[#242424] hover:bg-[#2f2f2f] border border-white/[0.12] text-[11px] font-medium text-[#f0f0f0] transition-colors"
          >
            <ImagePlus className="w-3.5 h-3.5 text-[#e5a93c]" />
            <span>{t.inspector.extRefUpload}</span>
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2.5">
          <ExternalRefThumbnail bitmap={externalReference.proxyBitmap} />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11px] font-medium text-[#f2f2f2] truncate">
                {externalReference.name}
              </span>
              <span className="font-mono text-[9px] text-[#9e9e9e] shrink-0 tabular-nums">
                {externalReference.naturalWidth}×{externalReference.naturalHeight}
              </span>
            </div>
            <div className="flex items-center justify-between gap-1.5 flex-wrap">
              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#e5a93c]/18 border border-[#e5a93c]/35 text-[9px] font-medium text-[#f1cb7d]">
                {t.inspector.extRefBadgeNote}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  title={t.inspector.extRefReplace}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 min-h-[24px] rounded bg-white/[0.06] hover:bg-white/[0.12] text-[10px] text-[#dedede] hover:text-white transition-colors"
                >
                  <RefreshCw className="w-2.5 h-2.5" />
                  <span>{t.inspector.extRefReplace}</span>
                </button>
                <button
                  type="button"
                  onClick={onClear}
                  title={t.inspector.extRefClear}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 min-h-[24px] rounded bg-white/[0.04] hover:bg-red-500/20 text-[10px] text-[#a8a8a8] hover:text-red-300 transition-colors"
                >
                  <Trash2 className="w-2.5 h-2.5" />
                  <span>{t.inspector.extRefClear}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const InspectorPanel: React.FC = () => {
  const { t } = useI18n();
  const presetInputRef = useRef<HTMLInputElement>(null);

  const images = useProjectStore((s) => s.images);
  const selectedImageId = useProjectStore((s) => s.selectedImageId);
  const referenceMode = useProjectStore((s) => s.referenceMode);
  const referenceImageId = useProjectStore((s) => s.referenceImageId);
  const externalReference = useProjectStore((s) => s.externalReference);
  const matchMode = useProjectStore((s) => s.matchMode);
  const tonalParams = useProjectStore((s) => s.tonalParams);
  const paletteConfig = useProjectStore((s) => s.paletteConfig);
  const globalGrade = useProjectStore((s) => s.globalGrade);
  const inspectorTab = useProjectStore((s) => s.inspectorTab);
  const reanalyzingImageId = useProjectStore((s) => s.reanalyzingImageId);

  const getActiveReferenceTonal = useProjectStore((s) => s.getActiveReferenceTonal);
  const getActiveReferencePalette = useProjectStore((s) => s.getActiveReferencePalette);
  const getEffectiveMappingsForImage = useProjectStore(
    (s) => s.getEffectiveMappingsForImage
  );

  const setInspectorTab = useProjectStore((s) => s.setInspectorTab);
  const commitHistory = useProjectStore((s) => s.commitHistory);
  const setExternalReferenceFromFile = useProjectStore((s) => s.setExternalReferenceFromFile);
  const clearExternalReference = useProjectStore((s) => s.clearExternalReference);

  const updateSelectedStage1 = useProjectStore((s) => s.updateSelectedStage1);
  const resetSelectedStage1 = useProjectStore((s) => s.resetSelectedStage1);
  const applySelectedStage1ToAll = useProjectStore((s) => s.applySelectedStage1ToAll);

  const updateTonalParams = useProjectStore((s) => s.updateTonalParams);
  const resetTonalParams = useProjectStore((s) => s.resetTonalParams);
  const updatePaletteConfig = useProjectStore((s) => s.updatePaletteConfig);
  const resetPaletteConfig = useProjectStore((s) => s.resetPaletteConfig);
  const setSelectedMatchStrengthOverride = useProjectStore(
    (s) => s.setSelectedMatchStrengthOverride
  );
  const updateSelectedSwatchMapping = useProjectStore(
    (s) => s.updateSelectedSwatchMapping
  );
  const resetSelectedSwatchMappings = useProjectStore(
    (s) => s.resetSelectedSwatchMappings
  );

  const updateGlobalGrade = useProjectStore((s) => s.updateGlobalGrade);
  const resetGlobalGrade = useProjectStore((s) => s.resetGlobalGrade);
  const exportPresetJson = useProjectStore((s) => s.exportPresetJson);
  const importPresetJson = useProjectStore((s) => s.importPresetJson);

  const hasImages = images.length > 0;
  const selected = images.find((i) => i.id === selectedImageId) ?? null;
  const isSelectedRef =
    referenceMode === 'single-image' &&
    selected !== null &&
    selected.id === referenceImageId;

  const refTonal = getActiveReferenceTonal();
  const refPalette =
    referenceMode !== 'consensus' ? getActiveReferencePalette() : [];
  const effectiveMappings = selected ? getEffectiveMappingsForImage(selected.id) : [];

  const refLabel =
    referenceMode === 'consensus'
      ? t.common.consensus
      : referenceMode === 'external'
        ? t.common.extRef
        : t.common.reference;

  return (
    <aside
      data-tour="inspector-panel"
      className="w-[340px] shrink-0 h-full flex flex-col bg-[#141414] border-l border-white/[0.08] select-none z-20"
    >
      {/* Top Selected Context + Micro Diagnostics */}
      <div className="p-3 border-b border-white/[0.07] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex items-center gap-1.5">
            {isSelectedRef && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#e5a93c] text-[#111] text-[9px] font-bold shrink-0">
                <Star className="w-2.5 h-2.5 fill-current" />
                {t.common.refBadge}
              </span>
            )}
            <span className="text-[12px] font-medium text-[#f0f0f0] truncate">
              {selected ? selected.name : t.inspector.noSelection}
            </span>
          </div>
          {selected && (
            <span className="font-mono text-[10px] text-[#9a9a9a] shrink-0 tabular-nums">
              {selected.naturalWidth}×{selected.naturalHeight}
            </span>
          )}
        </div>

        <DiagnosticStrip
          sourceStats={selected?.analysis?.tonal ?? null}
          refStats={refTonal}
          sourcePalette={selected?.analysis?.palette ?? []}
          refPalette={refPalette}
          isReference={isSelectedRef}
          refLabel={refLabel}
          reanalyzing={selected !== null && reanalyzingImageId === selected.id}
        />

        {referenceMode === 'external' && (
          <ExternalReferenceCard
            externalReference={externalReference}
            onSelectFile={setExternalReferenceFromFile}
            onClear={clearExternalReference}
          />
        )}

        {/* 3-Stage Pipeline Tabs */}
        <SegmentedControl
          layoutId="inspector-stage-tab"
          ariaLabel={t.inspector.stageTabsAria}
          fullWidth
          size="sm"
          value={inspectorTab}
          onChange={setInspectorTab}
          options={[
            { value: 'stage1', label: t.inspector.tabStage1 },
            { value: 'stage2', label: t.inspector.tabStage2 },
            { value: 'stage3', label: t.inspector.tabStage3 },
          ]}
        />
      </div>

      {/* Scrollable Stage Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        <AnimatePresence mode="wait" initial={false}>
          {inspectorTab === 'stage1' && (
            <motion.div
              key="tab-stage1"
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 6 }}
              transition={{ duration: 0.12 }}
              className="space-y-3"
            >
              {!selected ? (
                <p className="text-[11px] text-[#9a9a9a] py-8 text-center">
                  {t.inspector.stage1Empty}
                </p>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#dcdcdc] truncate">
                      {t.inspector.stage1Title}
                    </span>
                    <button
                      type="button"
                      onClick={resetSelectedStage1}
                      className="inline-flex items-center gap-1 px-2 py-1 min-h-[24px] rounded text-[10px] text-[#a3a3a3] hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" />
                      {t.common.reset}
                    </button>
                  </div>

                  <ToggleRow
                    label={t.inspector.autoPreNorm}
                    description={t.inspector.autoPreNormDesc}
                    checked={selected.stage1.autoPreNormalize}
                    onChange={(v) => {
                      commitHistory();
                      updateSelectedStage1({ autoPreNormalize: v });
                    }}
                  />

                  <div className="p-3 rounded-lg bg-[#181818] border border-white/[0.06] space-y-1">
                    <PrecisionSlider
                      label={t.inspector.exposure}
                      tooltip={t.inspector.exposureTip}
                      value={selected.stage1.exposure}
                      min={-2}
                      max={2}
                      step={0.02}
                      defaultValue={0}
                      bipolar
                      formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(2)} EV`}
                      onChange={(exposure) => updateSelectedStage1({ exposure })}
                      onInteractionStart={commitHistory}
                    />
                    <PrecisionSlider
                      label={t.inspector.blacks}
                      tooltip={t.inspector.blacksTip}
                      value={selected.stage1.blacks}
                      min={-0.5}
                      max={0.5}
                      step={0.01}
                      defaultValue={0}
                      bipolar
                      onChange={(blacks) => updateSelectedStage1({ blacks })}
                      onInteractionStart={commitHistory}
                    />
                    <PrecisionSlider
                      label={t.inspector.whites}
                      tooltip={t.inspector.whitesTip}
                      value={selected.stage1.whites}
                      min={-0.5}
                      max={0.5}
                      step={0.01}
                      defaultValue={0}
                      bipolar
                      onChange={(whites) => updateSelectedStage1({ whites })}
                      onInteractionStart={commitHistory}
                    />
                  </div>

                  <div className="p-3 rounded-lg bg-[#181818] border border-white/[0.06] space-y-1">
                    <PrecisionSlider
                      label={t.inspector.wbTemp}
                      tooltip={t.inspector.wbTempTip}
                      value={selected.stage1.temp}
                      min={-1}
                      max={1}
                      step={0.01}
                      defaultValue={0}
                      bipolar
                      trackGradient={TEMP_GRADIENT}
                      onChange={(temp) => updateSelectedStage1({ temp })}
                      onInteractionStart={commitHistory}
                    />
                    <PrecisionSlider
                      label={t.inspector.wbTint}
                      tooltip={t.inspector.wbTintTip}
                      value={selected.stage1.tint}
                      min={-1}
                      max={1}
                      step={0.01}
                      defaultValue={0}
                      bipolar
                      trackGradient={TINT_GRADIENT}
                      onChange={(tint) => updateSelectedStage1({ tint })}
                      onInteractionStart={commitHistory}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={applySelectedStage1ToAll}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 min-h-[32px] rounded-lg bg-[#202020] hover:bg-[#2a2a2a] border border-white/[0.09] text-[11px] font-medium text-[#e4e4e4] transition-colors"
                  >
                    <CopyCheck className="w-3.5 h-3.5" />
                    {t.inspector.applyStage1All}
                  </button>
                </>
              )}
            </motion.div>
          )}

          {inspectorTab === 'stage2' && (
            <motion.div
              key="tab-stage2"
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 6 }}
              transition={{ duration: 0.12 }}
              className="space-y-3"
            >
              {!hasImages ? (
                <p className="text-[11px] text-[#9a9a9a] py-8 text-center">
                  {t.inspector.stage2Empty}
                </p>
              ) : (
                <>
                  {isSelectedRef && (
                    <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-[#1f1c14] border border-[#e5a93c]/35 text-[11px] text-[#ecd097] leading-relaxed">
                      <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#e5a93c]" />
                      <span>{t.inspector.selectedIsRefHint}</span>
                    </div>
                  )}

                  {matchMode === 'tonal' ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#dcdcdc] truncate">
                          {t.inspector.tonalTitle}
                        </span>
                        <button
                          type="button"
                          onClick={resetTonalParams}
                          className="inline-flex items-center gap-1 px-2 py-1 min-h-[24px] rounded text-[10px] text-[#a3a3a3] hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
                        >
                          <RotateCcw className="w-3 h-3" />
                          {t.common.reset}
                        </button>
                      </div>

                      <div className="p-3 rounded-lg bg-[#181818] border border-white/[0.06] space-y-1">
                        <PrecisionSlider
                          label={t.inspector.lumaAlign}
                          tooltip={t.inspector.lumaAlignTip}
                          value={tonalParams.lumaStrength}
                          min={0}
                          max={1}
                          step={0.01}
                          defaultValue={0.55}
                          onChange={(lumaStrength) => updateTonalParams({ lumaStrength })}
                          onInteractionStart={commitHistory}
                        />
                        <PrecisionSlider
                          label={t.inspector.shadowTint}
                          tooltip={t.inspector.shadowTintTip}
                          value={tonalParams.shadowTintStrength}
                          min={0}
                          max={1}
                          step={0.01}
                          defaultValue={0.6}
                          onChange={(shadowTintStrength) =>
                            updateTonalParams({ shadowTintStrength })
                          }
                          onInteractionStart={commitHistory}
                        />
                        <PrecisionSlider
                          label={t.inspector.midtoneTint}
                          tooltip={t.inspector.midtoneTintTip}
                          value={tonalParams.midtoneTintStrength}
                          min={0}
                          max={1}
                          step={0.01}
                          defaultValue={0.4}
                          onChange={(midtoneTintStrength) =>
                            updateTonalParams({ midtoneTintStrength })
                          }
                          onInteractionStart={commitHistory}
                        />
                        <PrecisionSlider
                          label={t.inspector.highlightTint}
                          tooltip={t.inspector.highlightTintTip}
                          value={tonalParams.highlightTintStrength}
                          min={0}
                          max={1}
                          step={0.01}
                          defaultValue={0.6}
                          onChange={(highlightTintStrength) =>
                            updateTonalParams({ highlightTintStrength })
                          }
                          onInteractionStart={commitHistory}
                        />
                      </div>

                      <div className="p-3 rounded-lg bg-[#181818] border border-white/[0.06] space-y-1">
                        <PrecisionSlider
                          label={t.inspector.chromaCeiling}
                          tooltip={t.inspector.chromaCeilingTip}
                          value={tonalParams.chromaCeilingStrength}
                          min={0}
                          max={1}
                          step={0.01}
                          defaultValue={0.7}
                          onChange={(chromaCeilingStrength) =>
                            updateTonalParams({ chromaCeilingStrength })
                          }
                          onInteractionStart={commitHistory}
                        />
                        <PrecisionSlider
                          label={t.inspector.huePull}
                          tooltip={t.inspector.huePullTip}
                          value={tonalParams.huePullStrength}
                          min={0}
                          max={1}
                          step={0.01}
                          defaultValue={0}
                          onChange={(huePullStrength) => updateTonalParams({ huePullStrength })}
                          onInteractionStart={commitHistory}
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#dcdcdc] truncate">
                          {t.inspector.paletteTitle}
                        </span>
                        <button
                          type="button"
                          onClick={resetPaletteConfig}
                          className="inline-flex items-center gap-1 px-2 py-1 min-h-[24px] rounded text-[10px] text-[#a3a3a3] hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
                        >
                          <RotateCcw className="w-3 h-3" />
                          {t.common.reset}
                        </button>
                      </div>

                      <div className="p-3 rounded-lg bg-[#181818] border border-white/[0.06] space-y-1">
                        <PrecisionSlider
                          label={t.inspector.swatchCount}
                          tooltip={t.inspector.swatchCountTip}
                          value={paletteConfig.kCount}
                          min={3}
                          max={8}
                          step={1}
                          defaultValue={5}
                          formatValue={(v) => t.inspector.swatchCountUnit(Math.round(v))}
                          onChange={(kCount) => updatePaletteConfig({ kCount: Math.round(kCount) })}
                          onInteractionStart={commitHistory}
                        />
                        <PrecisionSlider
                          label={t.inspector.paletteStrength}
                          tooltip={t.inspector.paletteStrengthTip}
                          value={paletteConfig.strength}
                          min={0}
                          max={1}
                          step={0.01}
                          defaultValue={0.8}
                          onChange={(strength) => updatePaletteConfig({ strength })}
                          onInteractionStart={commitHistory}
                        />
                        <PrecisionSlider
                          label={t.inspector.preLuma}
                          tooltip={t.inspector.preLumaTip}
                          value={paletteConfig.preLumaStrength}
                          min={0}
                          max={1}
                          step={0.01}
                          defaultValue={0.5}
                          onChange={(preLumaStrength) => updatePaletteConfig({ preLumaStrength })}
                          onInteractionStart={commitHistory}
                        />
                        <PrecisionSlider
                          label={t.inspector.smoothness}
                          tooltip={t.inspector.smoothnessTip}
                          value={paletteConfig.smoothnessLambda}
                          min={0.005}
                          max={0.5}
                          step={0.005}
                          defaultValue={0.05}
                          formatValue={(v) => `${Math.round(((v - 0.005) / 0.495) * 100)}%`}
                          onChange={(smoothnessLambda) =>
                            updatePaletteConfig({ smoothnessLambda })
                          }
                          onInteractionStart={commitHistory}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <ToggleRow
                          label={t.inspector.lockNeutral}
                          description={t.inspector.lockNeutralDesc}
                          checked={paletteConfig.preserveNeutralAxis}
                          onChange={(v) => {
                            commitHistory();
                            updatePaletteConfig({ preserveNeutralAxis: v });
                          }}
                        />
                        <ToggleRow
                          label={t.inspector.chromaOnly}
                          description={t.inspector.chromaOnlyDesc}
                          checked={paletteConfig.chromaOnly}
                          onChange={(v) => {
                            commitHistory();
                            updatePaletteConfig({ chromaOnly: v });
                          }}
                        />
                      </div>

                      <SwatchMapper
                        mappings={effectiveMappings}
                        refPalette={refPalette}
                        labToHex={oklabToHex}
                        hexToLab={hexToOklab}
                        onUpdateMapping={updateSelectedSwatchMapping}
                        onResetMappings={resetSelectedSwatchMappings}
                        disabled={!selected || isSelectedRef}
                        disabledReason={
                          isSelectedRef ? t.inspector.swatchRefDisabledReason : undefined
                        }
                      />
                    </>
                  )}

                  {/* Per-Image Match Strength Override */}
                  {selected && !isSelectedRef && (
                    <div className="p-3 rounded-lg bg-[#171717] border border-white/[0.07] space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-[#c4c4c4] truncate">
                          {t.inspector.perImageStrengthTitle}
                        </span>
                        {selected.matchStrengthOverride !== null && (
                          <button
                            type="button"
                            onClick={() => {
                              commitHistory();
                              setSelectedMatchStrengthOverride(null);
                            }}
                            className="inline-flex items-center px-2 py-0.5 min-h-[24px] rounded text-[10px] text-[#a3a3a3] hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
                          >
                            {t.inspector.restoreGlobalStrength}
                          </button>
                        )}
                      </div>
                      <PrecisionSlider
                        label={
                          selected.matchStrengthOverride === null
                            ? t.inspector.followGlobalStrength
                            : t.inspector.customImageStrength
                        }
                        value={selected.matchStrengthOverride ?? 1}
                        min={0}
                        max={1.5}
                        step={0.02}
                        defaultValue={1}
                        formatValue={(v) => `${Math.round(v * 100)}%`}
                        onChange={(v) => setSelectedMatchStrengthOverride(v)}
                        onInteractionStart={commitHistory}
                        compact
                      />
                    </div>
                  )}
                </>
              )}
            </motion.div>
          )}

          {inspectorTab === 'stage3' && (
            <motion.div
              key="tab-stage3"
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 6 }}
              transition={{ duration: 0.12 }}
              className="space-y-3"
            >
              {!hasImages ? (
                <p className="text-[11px] text-[#9a9a9a] py-8 text-center">
                  {t.inspector.stage3Empty}
                </p>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#dcdcdc] truncate">
                      {t.inspector.stage3Title}
                    </span>
                    <button
                      type="button"
                      onClick={resetGlobalGrade}
                      className="inline-flex items-center gap-1 px-2 py-1 min-h-[24px] rounded text-[10px] text-[#a3a3a3] hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" />
                      {t.inspector.resetGlobal}
                    </button>
                  </div>

                  <div className="p-3 rounded-lg bg-[#181818] border border-white/[0.06] space-y-1">
                    <PrecisionSlider
                      label={t.inspector.globalTemp}
                      value={globalGrade.temp}
                      min={-1}
                      max={1}
                      step={0.01}
                      defaultValue={0}
                      bipolar
                      trackGradient={TEMP_GRADIENT}
                      onChange={(temp) => updateGlobalGrade({ temp })}
                      onInteractionStart={commitHistory}
                    />
                    <PrecisionSlider
                      label={t.inspector.globalTint}
                      value={globalGrade.tint}
                      min={-1}
                      max={1}
                      step={0.01}
                      defaultValue={0}
                      bipolar
                      trackGradient={TINT_GRADIENT}
                      onChange={(tint) => updateGlobalGrade({ tint })}
                      onInteractionStart={commitHistory}
                    />
                    <PrecisionSlider
                      label={t.inspector.globalContrast}
                      tooltip={t.inspector.globalContrastTip}
                      value={globalGrade.contrast}
                      min={-1}
                      max={1}
                      step={0.01}
                      defaultValue={0}
                      bipolar
                      onChange={(contrast) => updateGlobalGrade({ contrast })}
                      onInteractionStart={commitHistory}
                    />
                    <PrecisionSlider
                      label={t.inspector.globalSaturation}
                      tooltip={t.inspector.globalSaturationTip}
                      value={globalGrade.saturation}
                      min={-1}
                      max={1}
                      step={0.01}
                      defaultValue={0}
                      bipolar
                      onChange={(saturation) => updateGlobalGrade({ saturation })}
                      onInteractionStart={commitHistory}
                    />
                    <PrecisionSlider
                      label={t.inspector.matteFade}
                      tooltip={t.inspector.matteFadeTip}
                      value={globalGrade.matteFade}
                      min={0}
                      max={0.15}
                      step={0.002}
                      defaultValue={0}
                      formatValue={(v) => `+${(v * 100).toFixed(1)}%`}
                      onChange={(matteFade) => updateGlobalGrade({ matteFade })}
                      onInteractionStart={commitHistory}
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#c4c4c4]">
                      <Wand2 className="w-3.5 h-3.5 text-[#9a9a9a]" />
                      {t.inspector.splitToning}
                    </div>
                    <HueToneControl
                      label={t.inspector.splitShadow}
                      hue={globalGrade.splitShadowHue}
                      strength={globalGrade.splitShadowStrength}
                      defaultHue={220}
                      onHueChange={(splitShadowHue) => updateGlobalGrade({ splitShadowHue })}
                      onStrengthChange={(splitShadowStrength) =>
                        updateGlobalGrade({ splitShadowStrength })
                      }
                      onInteractionStart={commitHistory}
                    />
                    <HueToneControl
                      label={t.inspector.splitHighlight}
                      hue={globalGrade.splitHighlightHue}
                      strength={globalGrade.splitHighlightStrength}
                      defaultHue={45}
                      onHueChange={(splitHighlightHue) =>
                        updateGlobalGrade({ splitHighlightHue })
                      }
                      onStrengthChange={(splitHighlightStrength) =>
                        updateGlobalGrade({ splitHighlightStrength })
                      }
                      onInteractionStart={commitHistory}
                    />
                  </div>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom Preset Import/Export Strip */}
      <div className="px-3 py-2.5 border-t border-white/[0.07] bg-[#121212] flex items-center gap-2">
        <input
          ref={presetInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void importPresetJson(f);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => presetInputRef.current?.click()}
          className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 min-h-[30px] rounded-md bg-[#1b1b1b] hover:bg-[#262626] border border-white/[0.08] text-[11px] text-[#cccccc] hover:text-white transition-colors"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          {t.inspector.loadPreset}
        </button>
        <button
          type="button"
          onClick={() => void exportPresetJson()}
          className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 min-h-[30px] rounded-md bg-[#1b1b1b] hover:bg-[#262626] border border-white/[0.08] text-[11px] text-[#cccccc] hover:text-white transition-colors"
        >
          <Save className="w-3.5 h-3.5" />
          {t.inspector.savePreset}
        </button>
      </div>
    </aside>
  );
};
