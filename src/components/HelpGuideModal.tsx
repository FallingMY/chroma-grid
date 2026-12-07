import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X, Play, Keyboard, Layers, ShieldCheck } from 'lucide-react';

interface HelpGuideModalProps {
  open: boolean;
  onClose: () => void;
  onRestartTour: () => void;
}

const SHORTCUTS = [
  { keys: 'Space / \\', desc: '按住 0ms 硬切对比原图' },
  { keys: '1 / 2', desc: '快速切换「影调三区」/「色板重构」' },
  { keys: '← / →', desc: '在画布图片或聚焦视图中切换图片' },
  { keys: '双击图片', desc: '进入单图聚焦卷帘 & 参考图并排对照' },
  { keys: '双击滑块', desc: '瞬时将当前参数重置为默认值' },
  { keys: 'Shift + 拖动', desc: '开启 0.25x 精细微调阻尼' },
  { keys: 'Ctrl / ⌘ + Z', desc: '撤销（加 Shift 重做，支持 50 步）' },
  { keys: 'Shift + ?', desc: '随时打开本使用说明与快捷键速查' },
];

export const HelpGuideModal: React.FC<HelpGuideModalProps> = ({
  open,
  onClose,
  onRestartTour,
}) => {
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
          aria-labelledby="help-modal-title"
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
            className="w-full max-w-[540px] rounded-2xl bg-[#151515] border border-white/[0.11] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.07]">
              <div>
                <h2 id="help-modal-title" className="text-[14px] font-semibold text-[#f2f2f2]">
                  使用指南与快捷键速查
                </h2>
                <p className="text-[11px] text-[#9e9e9e] mt-0.5">
                  ChromaGrid · 纯数学 Float32 OKLab 无损色彩统一工作台
                </p>
              </div>
              <button
                type="button"
                aria-label="关闭帮助窗口"
                onClick={onClose}
                className="p-1.5 rounded-lg text-[#9a9a9a] hover:text-white hover:bg-white/[0.07]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* Quick Restart Tour Banner */}
              <div className="p-3.5 rounded-xl bg-[#1b1b1b] border border-white/[0.08] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[12px] font-semibold text-[#f0f0f0]">
                    交互式分步引导（60 秒上手）
                  </div>
                  <p className="text-[11px] text-[#a0a0a0] mt-0.5">
                    聚光灯高亮实操演示参考基准、双模式切换、肤色锁定与无损导出。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRestartTour();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#f0f0f0] hover:bg-white text-[#111] text-[11px] font-semibold shrink-0 transition-colors"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  重新开始引导
                </button>
              </div>

              {/* 4-Stage Workflow Summary */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#d4d4d4]">
                  <Layers className="w-3.5 h-3.5 text-[#a0a0a0]" />
                  推荐调色工作流
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <div className="p-2.5 rounded-lg bg-[#191919] border border-white/[0.06]">
                    <div className="font-semibold text-[#ececec]">① 选基准 &amp; 单图预处理</div>
                    <p className="text-[#9e9e9e] mt-1 leading-relaxed">
                      星标指定最理想的图作为 <span className="text-[#e5a93c]">REF</span>，或切「共性均值」；对极端偏色/欠曝单图先开「自动预拉齐」。
                    </p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#191919] border border-white/[0.06]">
                    <div className="font-semibold text-[#ececec]">② 选模式做色彩统一</div>
                    <p className="text-[#9e9e9e] mt-1 leading-relaxed">
                      自然融入用「影调三区」；需统一主色系或锁肤色时切「色板重构」点击锁图标（Pin）。
                    </p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#191919] border border-white/[0.06]">
                    <div className="font-semibold text-[#ececec]">③ 全局定调统一氛围</div>
                    <p className="text-[#9e9e9e] mt-1 leading-relaxed">
                      在「③ 全局定调」微调冷暖、黑位抬升与双色调，所有图片 60fps 实时同步。
                    </p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#191919] border border-white/[0.06]">
                    <div className="font-semibold text-[#ececec]">④ 原图直出或 .cube LUT</div>
                    <p className="text-[#9e9e9e] mt-1 leading-relaxed">
                      支持直写本地文件夹、打包 ZIP 或导出标准 33 点 3D LUT 进 PS / DaVinci。
                    </p>
                  </div>
                </div>
              </div>

              {/* Shortcuts Grid */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#d4d4d4]">
                  <Keyboard className="w-3.5 h-3.5 text-[#a0a0a0]" />
                  常用快捷键
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {SHORTCUTS.map((s) => (
                    <div
                      key={s.keys}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#181818] border border-white/[0.05] text-[11px]"
                    >
                      <span className="text-[#b8b8b8]">{s.desc}</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-[#252525] border border-white/[0.08] font-mono text-[10px] text-[#ededed] whitespace-nowrap shrink-0">
                        {s.keys}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#121212] border border-white/[0.06] text-[11px] text-[#9c9c9c]">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-[#b0b0b0]" />
                <span>
                  100% 本地离线运算，零图片上传；所有变换为确定性色彩空间映射，无 AI 重绘模糊。
                </span>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
