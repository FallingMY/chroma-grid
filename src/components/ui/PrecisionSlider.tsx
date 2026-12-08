import React, { useCallback, useRef, useState } from 'react';
import { useI18n } from '@/i18n/useI18n';

interface PrecisionSliderProps {
  label: string;
  tooltip?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue?: number;
  bipolar?: boolean;
  disabled?: boolean;
  trackGradient?: string;
  formatValue?: (val: number) => string;
  onChange: (value: number) => void;
  /** Called right BEFORE value changes on pointer-down / keyboard / double-click reset (for exact Undo snapshots) */
  onInteractionStart?: () => void;
  compact?: boolean;
}

export const PrecisionSlider: React.FC<PrecisionSliderProps> = ({
  label,
  tooltip,
  value,
  min,
  max,
  step = 0.01,
  defaultValue = 0,
  bipolar = false,
  disabled = false,
  trackGradient,
  formatValue,
  onChange,
  onInteractionStart,
  compact = false,
}) => {
  const { locale } = useI18n();
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const resetHint = locale === 'zh-CN' ? '双击重置为默认值' : 'Double-click to reset';
  const resetShort = locale === 'zh-CN' ? '双击重置' : 'Double-click to reset';

  const clampAndStep = useCallback(
    (raw: number, fine: boolean) => {
      const clamped = Math.min(max, Math.max(min, raw));
      const effectiveStep = fine ? step * 0.25 : step;
      const snapped = Math.round(clamped / effectiveStep) * effectiveStep;
      const fixed = Number(snapped.toFixed(4));
      return Math.min(max, Math.max(min, fixed));
    },
    [min, max, step]
  );

  const updateFromClientX = useCallback(
    (clientX: number, fine: boolean) => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      const raw = min + ratio * (max - min);
      onChange(clampAndStep(raw, fine));
    },
    [min, max, clampAndStep, onChange]
  );

  const resetToDefault = useCallback(() => {
    if (disabled) return;
    if (Math.abs(value - defaultValue) <= 1e-6) return;
    onInteractionStart?.();
    onChange(defaultValue);
  }, [disabled, value, defaultValue, onInteractionStart, onChange]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.detail === 2) {
      resetToDefault();
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    onInteractionStart?.();
    setDragging(true);
    updateFromClientX(e.clientX, e.shiftKey);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || disabled) return;
    updateFromClientX(e.clientX, e.shiftKey);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const pct = ((value - min) / (max - min)) * 100;
  const zeroPct = bipolar ? ((0 - min) / (max - min)) * 100 : 0;
  const fillLeft = bipolar ? Math.min(pct, zeroPct) : 0;
  const fillWidth = bipolar ? Math.abs(pct - zeroPct) : pct;
  const isModified = Math.abs(value - defaultValue) > step * 0.4;

  const formatted = formatValue
    ? formatValue(value)
    : bipolar
      ? `${value > 0 ? '+' : ''}${value.toFixed(2)}`
      : `${Math.round(value * 100)}%`;

  return (
    <div
      className={`select-none ${compact ? 'py-0.5' : 'py-1'} ${
        disabled ? 'opacity-40 pointer-events-none' : ''
      }`}
    >
      <div className="flex items-center justify-between mb-0.5 gap-2">
        <button
          type="button"
          title={tooltip ? `${tooltip} (${resetShort})` : resetHint}
          onDoubleClick={resetToDefault}
          className="inline-flex items-center min-h-[24px] text-[11px] font-medium tracking-wide text-[#bcbcbc] hover:text-white transition-colors text-left truncate py-0.5"
        >
          {label}
        </button>
        <button
          type="button"
          title={resetHint}
          onDoubleClick={resetToDefault}
          className={`inline-flex items-center min-h-[24px] font-mono text-[11px] tabular-nums shrink-0 py-0.5 transition-colors ${
            dragging
              ? 'text-white'
              : isModified
                ? 'text-[#f0f0f0]'
                : 'text-[#9a9a9a] hover:text-[#e5e5e5]'
          }`}
        >
          {formatted}
        </button>
      </div>

      <div
        ref={trackRef}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={formatted}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={(e) => {
          if (disabled) return;
          const delta = e.shiftKey ? step * 5 : step;
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
            e.preventDefault();
            e.stopPropagation();
            if (!e.repeat) onInteractionStart?.();
            onChange(clampAndStep(value + delta, false));
          } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
            e.preventDefault();
            e.stopPropagation();
            if (!e.repeat) onInteractionStart?.();
            onChange(clampAndStep(value - delta, false));
          } else if (e.key === 'Backspace' || e.key === '0') {
            e.preventDefault();
            e.stopPropagation();
            resetToDefault();
          }
        }}
        className="relative h-6 flex items-center cursor-ew-resize group rounded"
      >
        {/* Rail */}
        <div
          className="relative w-full h-[3px] rounded-full overflow-hidden bg-[#2d2d2d]"
          style={trackGradient ? { background: trackGradient } : undefined}
        >
          {!trackGradient && (
            <div
              className="absolute top-0 bottom-0 rounded-full bg-[#dcdcdc] group-hover:bg-white"
              style={{
                left: `${fillLeft}%`,
                width: `${fillWidth}%`,
              }}
            />
          )}
          {bipolar && (
            <div
              className="absolute top-0 bottom-0 w-[1px] bg-white/40"
              style={{ left: `${zeroPct}%` }}
            />
          )}
        </div>

        {/* Thumb */}
        <div
          className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full border transition-transform duration-100 ${
            dragging
              ? 'scale-125 bg-white border-white shadow-[0_0_0_4px_rgba(255,255,255,0.14)]'
              : 'bg-[#ededed] border-[#0e0e0e] group-hover:scale-110 group-hover:bg-white shadow-[0_1px_3px_rgba(0,0,0,0.65)]'
          }`}
          style={{ left: `${pct}%` }}
        />
      </div>
    </div>
  );
};
