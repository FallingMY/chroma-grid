import React, { useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Wand2,
  RotateCcw,
  CopyCheck,
  Save,
  FolderOpen,
  Star,
  Info,
} from 'lucide-react';
import { hexToOklab, oklabToHex } from '@/core/color';
import { useProjectStore } from '@/store/useProjectStore';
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

export const InspectorPanel: React.FC = () => {
  const presetInputRef = useRef<HTMLInputElement>(null);

  const images = useProjectStore((s) => s.images);
  const selectedImageId = useProjectStore((s) => s.selectedImageId);
  const referenceMode = useProjectStore((s) => s.referenceMode);
  const referenceImageId = useProjectStore((s) => s.referenceImageId);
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
    referenceMode === 'single-image' ? getActiveReferencePalette() : [];
  const effectiveMappings = selected ? getEffectiveMappingsForImage(selected.id) : [];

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
                REF
              </span>
            )}
            <span className="text-[12px] font-medium text-[#f0f0f0] truncate">
              {selected ? selected.name : '未选择图片'}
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
          refLabel={referenceMode === 'consensus' ? '共性均值' : '参考图'}
          reanalyzing={selected !== null && reanalyzingImageId === selected.id}
        />

        {/* 3-Stage Pipeline Tabs */}
        <SegmentedControl
          layoutId="inspector-stage-tab"
          ariaLabel="调色阶段切换"
          fullWidth
          size="sm"
          value={inspectorTab}
          onChange={setInspectorTab}
          options={[
            { value: 'stage1', label: '① 预处理' },
            { value: 'stage2', label: '② 色彩统一' },
            { value: 'stage3', label: '③ 全局定调' },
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
                  导入并在画布点击选中任意图片后，即可进行单图预处理。
                </p>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[#dcdcdc]">
                      单图基准校正（作用于当前选中图）
                    </span>
                    <button
                      type="button"
                      onClick={resetSelectedStage1}
                      className="inline-flex items-center gap-1 px-1.5 py-1 rounded text-[10px] text-[#a3a3a3] hover:text-white hover:bg-white/[0.06] transition-colors"
                    >
                      <RotateCcw className="w-3 h-3" />
                      重置
                    </button>
                  </div>

                  <ToggleRow
                    label="自动预拉齐"
                    description="轻度自动纠正严重偏色与过暗/过灰曝光，保留主体氛围"
                    checked={selected.stage1.autoPreNormalize}
                    onChange={(v) => {
                      commitHistory();
                      updateSelectedStage1({ autoPreNormalize: v });
                    }}
                  />

                  <div className="p-3 rounded-lg bg-[#181818] border border-white/[0.06] space-y-1">
                    <PrecisionSlider
                      label="曝光补偿"
                      tooltip="线性光圈曝光调整（EV）"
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
                      label="暗部黑位"
                      tooltip="平滑调整画面最暗部端点"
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
                      label="亮部白位"
                      tooltip="平滑调整画面高光端点"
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
                      label="白平衡 · 色温"
                      tooltip="基于线性 LMS 光谱缩放，校正偏蓝/偏黄同时保护高光纯白"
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
                      label="白平衡 · 色调"
                      tooltip="校正荧光灯偏绿或偏品红"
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
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#202020] hover:bg-[#2a2a2a] border border-white/[0.09] text-[11px] font-medium text-[#e4e4e4] transition-colors"
                  >
                    <CopyCheck className="w-3.5 h-3.5" />
                    将当前单图预处理应用到全部图片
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
                  先导入多张图片或载入测试集，再调节色彩统一参数。
                </p>
              ) : (
                <>
                  {isSelectedRef && (
                    <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-[#1f1c14] border border-[#e5a93c]/35 text-[11px] text-[#ecd097] leading-relaxed">
                      <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#e5a93c]" />
                      <span>
                        当前选中图是参考基准（REF），它本身保持原色，调整下方参数将驱动其余目标图向它对齐。
                      </span>
                    </div>
                  )}

                  {matchMode === 'tonal' ? (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-[#dcdcdc]">
                          影调三区自然对齐
                        </span>
                        <button
                          type="button"
                          onClick={resetTonalParams}
                          className="inline-flex items-center gap-1 px-1.5 py-1 rounded text-[10px] text-[#a3a3a3] hover:text-white hover:bg-white/[0.06] transition-colors"
                        >
                          <RotateCcw className="w-3 h-3" />
                          重置
                        </button>
                      </div>

                      <div className="p-3 rounded-lg bg-[#181818] border border-white/[0.06] space-y-1">
                        <PrecisionSlider
                          label="明度与反差对齐"
                          tooltip="单调平滑曲线（PCHIP）对齐暗/中/亮位，带防过曝护栏"
                          value={tonalParams.lumaStrength}
                          min={0}
                          max={1}
                          step={0.01}
                          defaultValue={0.55}
                          onChange={(lumaStrength) => updateTonalParams({ lumaStrength })}
                          onInteractionStart={commitHistory}
                        />
                        <PrecisionSlider
                          label="暗部环境色对齐"
                          tooltip="将阴影区的冷暖色偏拉向参考基准，纯黑文字自动保护"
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
                          label="中间调色偏对齐"
                          tooltip="温和统一主体肤色与中性区域的色温基调"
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
                          label="亮部高光色对齐"
                          tooltip="统一高光氛围色，纯白背景自动保护不染脏"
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
                          label="高饱和度上限压齐"
                          tooltip="只柔和压缩过艳的荧光色，不强行拉爆低饱和照片"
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
                          label="色相主轴收束"
                          tooltip="将杂乱撞色轻度旋向参考图主色轴（Soft OKLab MKL）"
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
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-[#dcdcdc]">
                          主色板定向重构
                        </span>
                        <button
                          type="button"
                          onClick={resetPaletteConfig}
                          className="inline-flex items-center gap-1 px-1.5 py-1 rounded text-[10px] text-[#a3a3a3] hover:text-white hover:bg-white/[0.06] transition-colors"
                        >
                          <RotateCcw className="w-3 h-3" />
                          重置
                        </button>
                      </div>

                      <div className="p-3 rounded-lg bg-[#181818] border border-white/[0.06] space-y-1">
                        <PrecisionSlider
                          label="提取主色数量"
                          tooltip="加权聚类提取的代表色块数量（3–8 色）"
                          value={paletteConfig.kCount}
                          min={3}
                          max={8}
                          step={1}
                          defaultValue={5}
                          formatValue={(v) => `${Math.round(v)} 色`}
                          onChange={(kCount) => updatePaletteConfig({ kCount: Math.round(kCount) })}
                          onInteractionStart={commitHistory}
                        />
                        <PrecisionSlider
                          label="色系重构强度"
                          tooltip="控制向目标色板靠拢的整体幅度"
                          value={paletteConfig.strength}
                          min={0}
                          max={1}
                          step={0.01}
                          defaultValue={0.8}
                          onChange={(strength) => updatePaletteConfig({ strength })}
                          onInteractionStart={commitHistory}
                        />
                        <PrecisionSlider
                          label="前置明度对齐"
                          tooltip="在重映射色系前先对齐明暗结构"
                          value={paletteConfig.preLumaStrength}
                          min={0}
                          max={1}
                          step={0.01}
                          defaultValue={0.5}
                          onChange={(preLumaStrength) => updatePaletteConfig({ preLumaStrength })}
                          onInteractionStart={commitHistory}
                        />
                        <PrecisionSlider
                          label="色彩过渡平滑度"
                          tooltip="值越大过渡越柔和自然，值越小越精准贴近目标色块（3D TPS 正则项 λ）"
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
                          label="锁定黑/白/中性灰轴"
                          description="防止灰卡、纯白纸底与中性文字出现偏色"
                          checked={paletteConfig.preserveNeutralAxis}
                          onChange={(v) => {
                            commitHistory();
                            updatePaletteConfig({ preserveNeutralAxis: v });
                          }}
                        />
                        <ToggleRow
                          label="仅迁移色相与饱和度"
                          description="完全保持原图明暗层次不变"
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
                          isSelectedRef
                            ? '当前选中的是参考图（REF）。点击画布中任意其他目标图，即可单独编辑或锁定其肤色/品牌色块映射。'
                            : undefined
                        }
                      />
                    </>
                  )}

                  {/* Per-Image Match Strength Override */}
                  {selected && !isSelectedRef && (
                    <div className="p-3 rounded-lg bg-[#171717] border border-white/[0.07] space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-[#c4c4c4]">
                          单图对齐强度覆盖
                        </span>
                        {selected.matchStrengthOverride !== null && (
                          <button
                            type="button"
                            onClick={() => {
                              commitHistory();
                              setSelectedMatchStrengthOverride(null);
                            }}
                            className="text-[10px] text-[#a3a3a3] hover:text-white"
                          >
                            恢复跟随全局
                          </button>
                        )}
                      </div>
                      <PrecisionSlider
                        label={
                          selected.matchStrengthOverride === null
                            ? '跟随全局强度'
                            : '当前单图自定义倍率'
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
                  先导入图片后，在此叠加统一的全局海报风格定调。
                </p>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[#dcdcdc]">
                      全局风格定调（同步作用于全部图片）
                    </span>
                    <button
                      type="button"
                      onClick={resetGlobalGrade}
                      className="inline-flex items-center gap-1 px-1.5 py-1 rounded text-[10px] text-[#a3a3a3] hover:text-white hover:bg-white/[0.06] transition-colors"
                    >
                      <RotateCcw className="w-3 h-3" />
                      重置全局
                    </button>
                  </div>

                  <div className="p-3 rounded-lg bg-[#181818] border border-white/[0.06] space-y-1">
                    <PrecisionSlider
                      label="全局色温（冷 / 暖）"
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
                      label="全局色调（绿 / 品红）"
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
                      label="全局对比度"
                      tooltip="围绕中灰的平滑 S 曲线反差调节"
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
                      label="全局饱和度"
                      tooltip="保明度感知色度缩放"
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
                      label="暗部雾感抬升（Matte / Fade）"
                      tooltip="柔和抬高黑位底色，快速统一不同材质照片的暗部质感"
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
                      双色调氛围（Split Toning）
                    </div>
                    <HueToneControl
                      label="暗部倾向色"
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
                      label="亮部倾向色"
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
          载入预设
        </button>
        <button
          type="button"
          onClick={() => void exportPresetJson()}
          className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 min-h-[30px] rounded-md bg-[#1b1b1b] hover:bg-[#262626] border border-white/[0.08] text-[11px] text-[#cccccc] hover:text-white transition-colors"
        >
          <Save className="w-3.5 h-3.5" />
          保存预设
        </button>
      </div>
    </aside>
  );
};
