import React from 'react';
import { useI18n } from '@/i18n/useI18n';
import { PrecisionSlider } from './PrecisionSlider';

interface HueToneControlProps {
  label: string;
  hue: number;
  strength: number;
  defaultHue: number;
  disabled?: boolean;
  onHueChange: (hue: number) => void;
  onStrengthChange: (strength: number) => void;
  onInteractionStart?: () => void;
}

const HUE_GRADIENT =
  'linear-gradient(90deg, hsl(0,55%,52%), hsl(60,55%,50%), hsl(120,45%,48%), hsl(180,50%,48%), hsl(240,55%,58%), hsl(300,50%,54%), hsl(360,55%,52%))';

export const HueToneControl: React.FC<HueToneControlProps> = ({
  label,
  hue,
  strength,
  defaultHue,
  disabled = false,
  onHueChange,
  onStrengthChange,
  onInteractionStart,
}) => {
  const { t } = useI18n();
  return (
    <div className="p-2.5 rounded-lg bg-[#181818] border border-white/[0.06] space-y-1">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className="w-2.5 h-2.5 rounded-full border border-white/25"
            style={{
              backgroundColor: `hsl(${hue}, 62%, 56%)`,
              opacity: strength > 0.002 ? 1 : 0.4,
            }}
          />
          <span className="text-[11px] font-medium text-[#d0d0d0]">{label}</span>
        </div>
        <span className="font-mono text-[10px] text-[#9c9c9c] tabular-nums">
          {Math.round(hue)}° · {Math.round((strength / 0.3) * 100)}%
        </span>
      </div>

      <PrecisionSlider
        label={t.inspector.hueLabel}
        value={hue}
        min={0}
        max={360}
        step={1}
        defaultValue={defaultHue}
        disabled={disabled}
        trackGradient={HUE_GRADIENT}
        formatValue={(v) => `${Math.round(v)}°`}
        onChange={onHueChange}
        onInteractionStart={onInteractionStart}
        compact
      />

      <PrecisionSlider
        label={t.inspector.strengthLabel}
        value={strength}
        min={0}
        max={0.3}
        step={0.005}
        defaultValue={0}
        disabled={disabled}
        formatValue={(v) => `${Math.round((v / 0.3) * 100)}%`}
        onChange={onStrengthChange}
        onInteractionStart={onInteractionStart}
        compact
      />
    </div>
  );
};
