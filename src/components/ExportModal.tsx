import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { FolderOutput, Archive, X, ShieldCheck, Sparkles } from 'lucide-react';
import type { ExportFormat, ExportOptions } from '@/types/project';
import { getHostBridge } from '@/bridge/hostBridge';
import { PrecisionSlider } from './ui/PrecisionSlider';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  imageCount: number;
  alphaCount: number;
  exporting: boolean;
  initialOptions: ExportOptions;
  onConfirm: (options: ExportOptions) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  imageCount,
  alphaCount,
  exporting,
  initialOptions,
  onConfirm,
}) => {
  const canWriteDir = getHostBridge().capabilities.canWriteDirectoryDirectly;
  const [destination, setDestination] = useState<'directory' | 'zip'>(
    canWriteDir ? initialOptions.destination : 'zip'
  );
  const [format, setFormat] = useState<ExportFormat>(initialOptions.format);
  const [quality, setQuality] = useState(initialOptions.quality);
  const [suffix, setSuffix] = useState(initialOptions.suffix);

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

  const canSubmit = imageCount > 0 && !exporting;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="export-modal-title"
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
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
            className="w-full max-w-[440px] rounded-xl bg-[#161616] border border-white/[0.1] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.07]">
              <div>
                <h2 id="export-modal-title" className="text-[14px] font-semibold text-[#f2f2f2]">
                  批量导出原分辨率图片
                </h2>
                <p className="text-[11px] text-[#a0a0a0] mt-0.5">
                  共 {imageCount} 张参与导出的原图（含 {alphaCount} 张透明 PNG 抠图）
                </p>
              </div>
              <button
                type="button"
                aria-label="关闭导出弹窗"
                onClick={onClose}
                className="p-1.5 rounded-lg text-[#9a9a9a] hover:text-white hover:bg-white/[0.07] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {imageCount === 0 && (
                <div className="px-3 py-2 rounded-lg bg-red-500/12 border border-red-500/30 text-[11px] text-red-300">
                  当前没有勾选参与导出的图片，请先在画布卡片上启用至少 1 张图片。
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-[#b5b5b5]">导出方式</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!canWriteDir}
                    onClick={() => setDestination('directory')}
                    className={`p-3 rounded-lg border text-left transition-all ${
                      destination === 'directory'
                        ? 'bg-[#222] border-white/35 text-white'
                        : 'bg-[#1a1a1a] border-white/[0.07] text-[#b0b0b0] hover:border-white/18'
                    } ${!canWriteDir ? 'opacity-40 cursor-not-allowed' : ''}`}
                  >
                    <div className="flex items-center gap-2 text-[12px] font-medium">
                      <FolderOutput className="w-4 h-4" />
                      直写本地文件夹
                    </div>
                    <p className="text-[10px] text-[#9a9a9a] mt-1 leading-relaxed">
                      {canWriteDir
                        ? '选择目录逐张无损直存，无需解压'
                        : '当前浏览器不支持目录直写，请用 ZIP'}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDestination('zip')}
                    className={`p-3 rounded-lg border text-left transition-all ${
                      destination === 'zip'
                        ? 'bg-[#222] border-white/35 text-white'
                        : 'bg-[#1a1a1a] border-white/[0.07] text-[#b0b0b0] hover:border-white/18'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-[12px] font-medium">
                      <Archive className="w-4 h-4" />
                      打包为 ZIP 下载
                    </div>
                    <p className="text-[10px] text-[#9a9a9a] mt-1 leading-relaxed">
                      零压缩高速归档，全浏览器通用
                    </p>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-[#b5b5b5]">输出格式</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { id: 'auto', label: '智能保持' },
                      { id: 'png', label: 'PNG 无损' },
                      { id: 'jpeg', label: 'JPEG' },
                      { id: 'webp', label: 'WebP' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setFormat(item.id)}
                      className={`py-1.5 min-h-[28px] rounded-md text-[11px] font-medium border transition-colors ${
                        format === item.id
                          ? 'bg-[#efefef] text-[#111] border-transparent'
                          : 'bg-[#1b1b1b] text-[#b0b0b0] border-white/[0.08] hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                {format === 'jpeg' && alphaCount > 0 && (
                  <p className="text-[11px] text-[#e5a93c]">
                    注意：JPEG 不支持透明通道，透明底图片建议选择「智能保持」或「PNG 无损」。
                  </p>
                )}
              </div>

              {(format === 'jpeg' || format === 'webp' || format === 'auto') && (
                <PrecisionSlider
                  label="有损格式编码质量（JPEG / WebP）"
                  value={quality}
                  min={0.7}
                  max={1.0}
                  step={0.01}
                  defaultValue={0.95}
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={setQuality}
                />
              )}

              <div className="space-y-1.5">
                <label htmlFor="export-suffix-input" className="text-[11px] font-medium text-[#b5b5b5]">
                  文件名后缀
                </label>
                <input
                  id="export-suffix-input"
                  type="text"
                  value={suffix}
                  onChange={(e) => setSuffix(e.target.value)}
                  placeholder="_synced"
                  className="w-full px-3 py-1.5 rounded-md bg-[#111] border border-white/[0.1] text-[12px] font-mono text-[#f0f0f0] focus:border-white/40"
                />
              </div>

              <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-[#121212] border border-white/[0.06] text-[11px] text-[#a0a0a0] leading-relaxed">
                <ShieldCheck className="w-3.5 h-3.5 text-[#bdbdbd] shrink-0 mt-0.5" />
                <span>
                  后台独立线程串行解码原始分辨率，使用 Float32 3D LUT 直通变换 RGB，100% 保持原图清晰度与透明 PNG 无损透传。
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-white/[0.07] bg-[#131313]">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 rounded-lg text-[12px] text-[#b5b5b5] hover:text-white hover:bg-white/[0.06] transition-colors"
              >
                取消
              </button>
              <button
                type="button"
                disabled={!canSubmit}
                onClick={() => {
                  if (!canSubmit) return;
                  onClose();
                  onConfirm({ format, quality, suffix: suffix.trim(), destination });
                }}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#f0f0f0] hover:bg-white text-[#111] text-[12px] font-semibold disabled:opacity-35 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {exporting ? '正在导出…' : '开始无损导出'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
