import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X, Sparkles, ShieldCheck, Layers, Maximize2, ExternalLink } from 'lucide-react';
import { isMyGo } from 'mygo-runtime';
import { useI18n } from '@/i18n/useI18n';
import { APP_VERSION } from './BrandHubMenu';

interface AboutModalProps {
  open: boolean;
  onClose: () => void;
}

const GITHUB_URL = 'https://github.com/FallingMY/chroma-grid';

export const AboutModal: React.FC<AboutModalProps> = ({ open, onClose }) => {
  const { t } = useI18n();
  const isDesktop = typeof window !== 'undefined' && isMyGo();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="about-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
            className="w-full max-w-[440px] rounded-2xl bg-[#151515] border border-white/[0.11] shadow-2xl overflow-hidden select-none"
          >
            <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-white/35 to-transparent" />

            <div className="p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-[#efefef] text-[#111] flex items-center justify-center shadow">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 id="about-modal-title" className="text-[16px] font-semibold text-[#f4f4f4]">
                        ChromaGrid
                      </h2>
                      <span className="px-1.5 py-0.5 rounded bg-white/[0.09] font-mono text-[10px] text-[#d4d4d4]">
                        v{APP_VERSION}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#9c9c9c] mt-0.5">{t.aboutModal.tagline}</p>
                  </div>
                </div>

                <button
                  type="button"
                  aria-label={t.common.close}
                  onClick={onClose}
                  className="p-1.5 min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg text-[#9a9a9a] hover:text-white hover:bg-white/[0.07]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="mt-4 text-[12px] text-[#b4b4b4] leading-relaxed">
                {t.aboutModal.description}
              </p>

              <div className="mt-4 grid grid-cols-3 gap-2 text-[10px]">
                <div className="p-2.5 rounded-xl bg-[#1a1a1a] border border-white/[0.06] space-y-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <div className="font-semibold text-[#ececec]">{t.aboutModal.pillar1Title}</div>
                  <div className="text-[#929292] leading-snug">{t.aboutModal.pillar1Sub}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#1a1a1a] border border-white/[0.06] space-y-1">
                  <Maximize2 className="w-3.5 h-3.5 text-[#e5a93c]" />
                  <div className="font-semibold text-[#ececec]">{t.aboutModal.pillar2Title}</div>
                  <div className="text-[#929292] leading-snug">{t.aboutModal.pillar2Sub}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#1a1a1a] border border-white/[0.06] space-y-1">
                  <Layers className="w-3.5 h-3.5 text-[#d4d4d4]" />
                  <div className="font-semibold text-[#ececec]">{t.aboutModal.pillar3Title}</div>
                  <div className="text-[#929292] leading-snug">{t.aboutModal.pillar3Sub}</div>
                </div>
              </div>

              <div className="mt-4 p-3 rounded-xl bg-[#111111] border border-white/[0.06] flex items-center justify-between text-[11px]">
                <div className="text-[#9a9a9a]">
                  <div>{isDesktop ? t.brandHub.runtimeDesktop : t.brandHub.runtimeWeb}</div>
                  <div className="text-[10px] text-[#7c7c7c] mt-0.5">MIT License · Copyright © 2026 FallingMY</div>
                </div>
                <a
                  href={GITHUB_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] text-[#ececec] text-[11px] font-medium transition-colors"
                >
                  <span>GitHub</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
