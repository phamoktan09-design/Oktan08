import React from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Play, X, XCircle } from 'lucide-react';
import { SuiteSummary } from '../engine/selfTests';

interface TestRunnerModalProps {
  summary: SuiteSummary | null;
  running: boolean;
  onRerun: () => void;
  onClose: () => void;
}

export const TestRunnerModal: React.FC<TestRunnerModalProps> = ({
  summary,
  running,
  onRerun,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Hệ thống tự kiểm thử"
    >
      <motion.div
        initial={{ scale: 0.92, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="flex max-h-[88dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/20 bg-[#071f1b] text-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Kiểm thử tự động UNO Arena Pro</h2>
            <p className="text-xs text-white/70 mt-0.5">
              17 nhóm unit test luật chơi + mô phỏng fuzz 50 ván Bot vs Bot
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRerun}
              disabled={running}
              className="flex items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{running ? 'Đang chạy...' : 'Chạy lại'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/5 hover:bg-white/15"
              aria-label="Đóng bảng kiểm thử"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        {summary && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-black/30 px-5 py-3 text-sm tabular-nums">
            <div className="flex items-center gap-4">
              <span className="font-bold text-emerald-400">
                PASS: {summary.passedCount}/{summary.results.length}
              </span>
              <span className={`font-bold ${summary.failedCount > 0 ? 'text-red-400' : 'text-white/50'}`}>
                FAIL: {summary.failedCount}
              </span>
              <span className="text-white/70">Fuzz: {summary.fuzzGamesRun} ván · {summary.fuzzTotalMoves.toLocaleString('vi-VN')} nước</span>
            </div>
            <span className="text-xs text-white/60">Tổng thời gian: {summary.totalDurationMs} ms</span>
          </div>
        )}

        {/* Test List */}
        <div className="thin-scroll flex-1 overflow-y-auto px-5 py-3 space-y-2">
          {!summary && running && (
            <div className="py-16 text-center text-sm text-white/70">Đang chạy 17 nhóm kiểm thử &amp; 50 ván fuzz...</div>
          )}
          {summary?.results.map((r) => (
            <div
              key={r.id}
              className={`flex items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
                r.passed
                  ? 'border-emerald-500/25 bg-emerald-950/25'
                  : 'border-red-500/40 bg-red-950/35'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                {r.passed ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
                ) : (
                  <XCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-semibold text-white">
                    {r.id}. {r.name}
                  </div>
                  <div className="text-[11px] text-white/70 mt-0.5 break-words">{r.details}</div>
                </div>
              </div>
              <div className="flex flex-col items-end shrink-0 text-[11px] tabular-nums">
                <span className={`font-bold ${r.passed ? 'text-emerald-300' : 'text-red-300'}`}>
                  {r.passed ? 'PASS' : 'FAIL'}
                </span>
                <span className="text-white/45">{r.durationMs}ms</span>
              </div>
            </div>
          ))}
        </div>
      </motion.div>
    </div>
  );
};
