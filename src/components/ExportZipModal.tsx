import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  FileCode2,
  Folder,
  FolderOpen,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  buildAndDownloadProjectZip,
  collectProjectFiles,
  ExportedFileEntry,
  ProjectManifest,
} from '../utils/projectExporter';

interface ExportZipModalProps {
  onClose: () => void;
  onExportedToast: (message: string) => void;
}

export const ExportZipModal: React.FC<ExportZipModalProps> = ({ onClose, onExportedToast }) => {
  const [loading, setLoading] = useState(true);
  const [manifest, setManifest] = useState<ProjectManifest | null>(null);
  const [filesMap, setFilesMap] = useState<Record<string, string>>({});
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>({
    '': true,
    src: true,
    'src/engine': false,
    'src/components': false,
    'src/net': false,
    'src/audio': false,
    'src/utils': false,
  });

  useEffect(() => {
    let active = true;
    collectProjectFiles()
      .then(({ files, manifest: m }) => {
        if (!active) return;
        setFilesMap(files);
        setManifest(m);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'Không thể đọc danh sách file.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Group entries into collapsible folder buckets
  const groupedTree = useMemo(() => {
    const groups = new Map<string, ExportedFileEntry[]>();
    if (!manifest) return [];
    for (const entry of manifest.entries) {
      const idx = entry.path.lastIndexOf('/');
      const folder = idx >= 0 ? entry.path.slice(0, idx) : '';
      if (!groups.has(folder)) groups.set(folder, []);
      groups.get(folder)!.push(entry);
    }
    return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [manifest]);

  const toggleFolder = (folder: string) => {
    setOpenFolders((prev) => ({ ...prev, [folder]: !prev[folder] }));
  };

  const handleDownload = async () => {
    if (!manifest || exporting) return;
    setExporting(true);
    setProgress(0);
    setErrorMsg(null);
    setDoneMsg(null);
    try {
      const { fileName, fileCount } = await buildAndDownloadProjectZip(filesMap, (pct) => {
        setProgress(pct);
      });
      const msg = `Đã tải ${fileName} (${fileCount} file)!`;
      setProgress(100);
      setDoneMsg(msg);
      onExportedToast(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi khi nén file .zip.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Tải mã nguồn dự án .ZIP"
    >
      <motion.div
        initial={{ scale: 0.92, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/20 bg-[#07211d]/95 backdrop-blur-xl text-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
              <Download className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-bold text-white truncate">
                Xuất mã nguồn uno-arena-pro.zip
              </h2>
              <p className="text-xs text-white/70">
                Thu thập trực tiếp file nguồn thật + đính kèm <code className="text-amber-200">DEPLOY_HUONG_DAN.md</code>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/5 hover:bg-white/15"
            aria-label="Đóng cửa sổ tải ZIP"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="thin-scroll flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {loading ? (
            <div className="py-12 text-center text-sm text-white/75">Đang quét mã nguồn dự án...</div>
          ) : manifest ? (
            <>
              {/* Stats Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/35 px-4 py-2.5 text-xs sm:text-sm tabular-nums">
                <div>
                  Tổng số: <strong className="text-amber-300">{manifest.totalFiles} file</strong>
                </div>
                <div>
                  Dung lượng ước tính: <strong className="text-emerald-300">~{manifest.estimatedKB} KB</strong>
                </div>
              </div>

              {/* Security Reminder */}
              <div className="flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-950/35 px-3.5 py-2 text-xs text-emerald-200">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>Không đóng gói <strong>.env</strong> hay API key bí mật.</span>
              </div>

              {/* Warnings if any */}
              {manifest.warnings.length > 0 && (
                <div className="rounded-xl border border-amber-400/35 bg-amber-950/35 px-3.5 py-2.5 text-xs text-amber-100 space-y-1">
                  {manifest.warnings.map((w, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-300 mt-0.5" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Collapsible File Tree */}
              <div className="rounded-xl border border-white/10 bg-black/35 p-3 space-y-1 max-h-60 overflow-y-auto thin-scroll text-xs">
                {groupedTree.map(([folder, entries]) => {
                  const isOpen = Boolean(openFolders[folder]);
                  const label = folder === '' ? 'Thư mục gốc (/)' : folder;
                  return (
                    <div key={folder || '_root'}>
                      <button
                        type="button"
                        onClick={() => toggleFolder(folder)}
                        className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left font-semibold text-white/90 hover:bg-white/10"
                      >
                        {isOpen ? (
                          <ChevronDown className="h-3.5 w-3.5 text-white/60 shrink-0" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 text-white/60 shrink-0" />
                        )}
                        {isOpen ? (
                          <FolderOpen className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                        ) : (
                          <Folder className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                        )}
                        <span className="truncate">{label}</span>
                        <span className="ml-auto text-[11px] text-white/50 tabular-nums">{entries.length}</span>
                      </button>
                      {isOpen && (
                        <div className="ml-6 mt-0.5 space-y-0.5 border-l border-white/10 pl-2.5">
                          {entries.map((entry) => {
                            const name = entry.path.includes('/')
                              ? entry.path.slice(entry.path.lastIndexOf('/') + 1)
                              : entry.path;
                            return (
                              <div
                                key={entry.path}
                                className="flex items-center justify-between gap-2 py-0.5 text-white/75"
                              >
                                <span className="flex items-center gap-1.5 min-w-0 truncate">
                                  <FileCode2 className="h-3 w-3 shrink-0 text-cyan-300/80" />
                                  <span className="truncate">{name}</span>
                                  {entry.isGeneratedGuide && (
                                    <span className="text-[10px] text-amber-300 shrink-0">(tự tạo)</span>
                                  )}
                                </span>
                                <span className="text-[10px] text-white/45 tabular-nums shrink-0">
                                  {(entry.sizeBytes / 1024).toFixed(1)} KB
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {manifest.skippedFiles.length > 0 && (
                <div className="text-[11px] text-white/55">
                  Đã bỏ qua: {manifest.skippedFiles.join(', ')}
                </div>
              )}
            </>
          ) : null}

          {/* Progress bar */}
          {(exporting || progress > 0) && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-white/80 tabular-nums">
                <span>{exporting ? 'Đang nén dự án...' : 'Hoàn tất nén'}</span>
                <span>{progress}%</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-amber-300 transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {doneMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-950/60 px-3.5 py-2.5 text-xs font-semibold text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{doneMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-red-400/50 bg-red-950/60 px-3.5 py-2.5 text-xs text-red-200">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-white/10 bg-black/30 px-5 py-3.5 flex flex-col gap-2">
          <button
            type="button"
            disabled={loading || !manifest || exporting}
            onClick={handleDownload}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 font-display text-base font-bold text-slate-950 shadow-lg transition-all hover:bg-amber-300 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            <span>{exporting ? `Đang nén (${progress}%)...` : 'Tải về uno-arena-pro.zip'}</span>
          </button>
          <p className="text-center text-[11px] text-white/55">
            Mẹo: Nếu muốn bản dự phòng gồm cả file ẩn/ảnh gốc, bạn cũng có thể dùng nút Download ở góc trên phải AI Studio.
          </p>
        </div>
      </motion.div>
    </div>
  );
};
