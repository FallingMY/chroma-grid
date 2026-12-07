import React from 'react';
import { motion } from 'motion/react';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  badge?: string;
  title?: string;
  disabled?: boolean;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  layoutId: string;
  ariaLabel: string;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  disabled?: boolean;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  ariaLabel,
  size = 'sm',
  fullWidth = false,
  disabled = false,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={`relative inline-flex items-center p-0.5 rounded-lg bg-[#1c1c1c] border border-white/[0.08] ${
        fullWidth ? 'w-full' : ''
      } ${disabled ? 'opacity-45 pointer-events-none' : ''}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        const optDisabled = disabled || opt.disabled;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={optDisabled}
            title={opt.title}
            onClick={() => onChange(opt.value)}
            className={`relative z-10 flex items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors disabled:opacity-40 ${
              fullWidth ? 'flex-1' : ''
            } ${
              size === 'sm' ? 'px-2.5 py-1 text-[11px] min-h-[26px]' : 'px-3 py-1.5 text-[12px] min-h-[30px]'
            } ${active ? 'text-[#0e0e0e]' : 'text-[#a8a8a8] hover:text-[#f0f0f0]'}`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 520, damping: 38, mass: 0.6 }}
                className="absolute inset-0 -z-10 rounded-[6px] bg-[#efefef] shadow-[0_1px_2px_rgba(0,0,0,0.35)]"
              />
            )}
            {opt.icon}
            <span>{opt.label}</span>
            {opt.badge && (
              <span
                className={`text-[9px] px-1 rounded font-mono ${
                  active ? 'bg-black/15 text-[#141414]' : 'bg-white/[0.08] text-[#b0b0b0]'
                }`}
              >
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
