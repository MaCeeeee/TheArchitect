/**
 * Shared UI primitives + types for reviewing requirement candidates.
 * Extracted from RequirementsGeneratorModal (THE-848) so the Requirements
 * stage view can reuse them.
 */
import { useRef, useLayoutEffect } from 'react';
import type { RequirementCandidate } from '../../services/api';

export type Priority = 'must' | 'should' | 'may';

export interface EditableRequirement extends RequirementCandidate {
  _localId: string;   // stable React-key beim Re-Order/Delete
  _selected: boolean; // checkbox — only selected requirements get persisted
}

export const PRIORITY_BADGE: Record<Priority, { label: string; bg: string; fg: string }> = {
  must:   { label: 'MUST',   bg: '#dc2626', fg: '#fff' },
  should: { label: 'SHOULD', bg: '#eab308', fg: '#0a0a0a' },
  may:    { label: 'MAY',    bg: '#3b82f6', fg: '#fff' },
};

function scoreColor(v: number): string {
  return v >= 0.9 ? '#22c55e' : v >= 0.7 ? '#eab308' : v >= 0.5 ? '#f97316' : '#ef4444';
}

/** Labeled confidence pill — one of the two explainability axes. */
export function ScorePill({ label, value, tip }: { label: string; value: number; tip: string }) {
  const color = scoreColor(value);
  return (
    <span
      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 bg-[rgba(255,255,255,0.04)] cursor-help"
      title={tip}
    >
      <span className="text-[10px] uppercase tracking-wider text-[var(--text-tertiary)]">{label}</span>
      <span className="text-[11px] font-mono font-semibold" style={{ color }}>{value.toFixed(2)}</span>
    </span>
  );
}

/** Auto-growing textarea — height tracks content so long text is never clipped. */
export function AutoTextarea({
  value,
  onChange,
  placeholder,
  className,
  minRows = 2,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  minRows?: number;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <textarea
      ref={ref}
      value={value}
      rows={minRows}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={className}
      style={{ resize: 'none', overflow: 'hidden' }}
    />
  );
}

/** Editable rationale row with an icon + label. The audit "why". */
export function RationaleField({
  icon,
  label,
  value,
  onChange,
  placeholder,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <div className="flex items-start gap-1.5">
      <span className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[var(--text-tertiary)] shrink-0 mt-1 w-[92px]">
        {icon}
        {label}
      </span>
      <AutoTextarea
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        minRows={1}
        className="flex-1 rounded border border-transparent hover:border-[var(--border-subtle)] focus:border-[#7c3aed] bg-transparent px-1 py-0.5 text-[12px] text-[var(--text-secondary)] outline-none leading-snug italic"
      />
    </div>
  );
}
