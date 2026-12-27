import React from 'react';
import { ArrowLeft, Flame } from 'lucide-react';

interface QuizStageFrameProps {
  /** Progress from 0 to 100 */
  progressPct: number;
  /** Turns progress bar active state (e.g., combo >= 2) */
  progressActive?: boolean;
  /** Live combo count; badge displays when >= 2 */
  combo?: number;
  /** Optional right-side progress text (e.g., "3 / 10" or "42.5秒") */
  rightMeta?: React.ReactNode;
  /** Top prompt instruction (plain & clear) */
  promptTitle: string;
  /** Optional category/mode control or eyebrow above title */
  promptBadge?: React.ReactNode;
  /** Back/close button handler */
  onClose?: () => void;
  closeLabel?: string;
  /** Max width class (defaults to max-w-xl) */
  maxWidthClass?: string;
  /** Main card deck & choices */
  children: React.ReactNode;
  /** Bottom sticky CTA / feedback bar */
  footer?: React.ReactNode;
}

export const QuizStageFrame: React.FC<QuizStageFrameProps> = ({
  progressPct,
  progressActive = false,
  combo = 0,
  rightMeta,
  promptTitle,
  promptBadge,
  onClose,
  closeLabel = '一覧に戻る',
  maxWidthClass = 'max-w-xl',
  children,
  footer,
}) => {
  const clamped = Math.max(0, Math.min(100, progressPct));

  return (
    <div className={`w-full ${maxWidthClass} mx-auto flex flex-col gap-3.5 sm:gap-4`}>
      {/* Calm Cream & Soft Enji Control Bar */}
      <div className="rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface)]/95 px-3 py-2 flex items-center gap-2.5 sm:gap-3 shadow-xs">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            title={closeLabel}
            className="min-h-[34px] px-2.5 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-season-soft)] hover:border-[var(--wa-season-accent)] text-[11px] font-semibold text-[var(--wa-ink)] flex items-center gap-1 shrink-0 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[var(--wa-season-accent)]" />
            <span className="hidden sm:inline">一覧へ</span>
          </button>
        )}

        <div className="flex-1 min-w-0">
          <div className="wa-stage-progress-track">
            <div
              className={`wa-stage-progress-fill ${
                progressActive || combo >= 2 ? 'wa-stage-progress-fill--active' : ''
              }`}
              style={{ width: `${clamped}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {combo >= 2 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--wa-season-soft)] border border-[var(--wa-season-accent)]/35 text-[var(--wa-season-accent-deep)] dark:text-[#EBB5BB] text-[11px] font-bold font-mono tabular-nums animate-wa-ume whitespace-nowrap">
              <Flame className="w-3 h-3 fill-current" />
              <span>{combo}連勝</span>
            </span>
          )}
          {rightMeta && (
            <span className="px-2 py-0.5 rounded-lg bg-[var(--wa-surface-alt)] border border-[var(--wa-border-subtle)] text-[var(--wa-ink-muted)] text-[11px] font-mono font-semibold tabular-nums whitespace-nowrap">
              {rightMeta}
            </span>
          )}
        </div>
      </div>

      {/* Prompt Heading */}
      <div className="space-y-1.5 px-1">
        {promptBadge && <div>{promptBadge}</div>}
        <h2 className="font-mincho text-lg sm:text-xl font-bold text-[var(--wa-ink)] tracking-tight leading-snug">
          {promptTitle}
        </h2>
      </div>

      {/* Main Content */}
      <div className="space-y-3.5 sm:space-y-4">{children}</div>

      {/* Optional Footer Action / Feedback Bar */}
      {footer && <div className="pt-1">{footer}</div>}
    </div>
  );
};
