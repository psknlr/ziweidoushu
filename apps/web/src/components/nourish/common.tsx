/**
 * Small pieces shared by the Nourish sections: text helpers, engine notices, choice controls, the evidence badge
 * and the nutrient rows that set an intake beside its reference.
 */
import { useId, useState, type ReactNode } from 'react';
import { EVIDENCE_LABELS, REFERENCE_LABELS, type DashboardRow, type EvidenceClass, type Notice, type ReferenceType } from '@ziwei/nutrition';
import { tr, useLang, type Lang } from '../../lib/i18n.js';
import { JURISDICTION_LABELS, fmtAuto, unitText } from './labels.js';

export interface T {
  lang: Lang;
  /** pick the text for the interface language */
  t: (en: string, zh: string) => string;
  /** the same for a text object of the engine */
  tx: (text: { en: string; zh?: string | undefined }) => string;
}

export function useT(): T {
  const lang = useLang();
  return { lang, t: (en, zh) => tr(lang, { en, zh }), tx: (text) => tr(lang, text) };
}

// ------------------------------------------------------------------------------------------------------- notices

export function NoticeBox({ notice, children }: { notice: Pick<Notice, 'severity' | 'en' | 'zh'>; children?: ReactNode }) {
  const { tx } = useT();
  return (
    <div className={`nz-notice ${notice.severity}`} role="note">
      <p>{tx(notice)}</p>
      {children}
    </div>
  );
}

export function Notices({ items }: { items: readonly Notice[] }) {
  if (!items.length) return null;
  return (
    <div className="nz-notices">
      {items.map((n) => (
        <NoticeBox key={n.code} notice={n} />
      ))}
    </div>
  );
}

/** A plain remark of the interface itself (not an engine notice). */
export function Remark({ tone = 'info', children }: { tone?: 'info' | 'caution' | 'violation'; children: ReactNode }) {
  return (
    <div className={`nz-notice ${tone}`} role="note">
      {children}
    </div>
  );
}

// ------------------------------------------------------------------------------------------------------- controls

export interface Option<V extends string | number> {
  value: V;
  label: string;
  hint?: string;
}

/** Any number of choices; each is a toggle button. */
export function MultiChips<V extends string>({ label, options, value, onChange }: { label: string; options: readonly Option<V>[]; value: readonly V[]; onChange: (next: V[]) => void }) {
  return (
    <div className="nz-chips" role="group" aria-label={label}>
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button key={o.value} type="button" className={on ? 'chip-btn active' : 'chip-btn'} aria-pressed={on} title={o.hint} onClick={() => onChange(on ? value.filter((v) => v !== o.value) : [...value, o.value])}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Exactly one choice; `value` may be null while nothing is chosen. */
export function Choice<V extends string | number>({ label, options, value, onChange, stacked = false }: { label: string; options: readonly Option<V>[]; value: V | null; onChange: (next: V) => void; stacked?: boolean }) {
  return (
    <div className={stacked ? 'nz-choice stacked' : 'nz-choice'} role="radiogroup" aria-label={label}>
      {options.map((o, i) => {
        const on = value === o.value;
        // one tab stop for the group: the chosen option, or the first while nothing is chosen
        const tabStop = on || (value === null && i === 0);
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={tabStop ? 0 : -1}
            className={on ? 'nz-option on' : 'nz-option'}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => {
              const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
              if (!step) return;
              e.preventDefault();
              const next = options[(i + step + options.length) % options.length];
              if (!next) return;
              onChange(next.value);
              const buttons = e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
              buttons?.[(i + step + options.length) % options.length]?.focus();
            }}
          >
            <span className="nz-option-label">{o.label}</span>
            {o.hint && <span className="nz-option-hint">{o.hint}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function Check({ checked, onChange, children, hint, disabled }: { checked: boolean; onChange: (next: boolean) => void; children: ReactNode; hint?: ReactNode; disabled?: boolean }) {
  return (
    <label className={disabled ? 'nz-check disabled' : 'nz-check'}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {children}
        {hint && <small>{hint}</small>}
      </span>
    </label>
  );
}

/** An on/off switch with its label. */
export function Switch({ checked, onChange, children }: { checked: boolean; onChange: (next: boolean) => void; children: ReactNode }) {
  return (
    <button type="button" role="switch" aria-checked={checked} className={checked ? 'nz-switch on' : 'nz-switch'} onClick={() => onChange(!checked)}>
      <span className="nz-switch-track" aria-hidden="true">
        <span className="nz-switch-thumb" />
      </span>
      <span>{children}</span>
    </button>
  );
}

export function Disclosure({ summary, children, open, className }: { summary: ReactNode; children: ReactNode; open?: boolean; className?: string }) {
  return (
    <details className={className ? `nz-details ${className}` : 'nz-details'} open={open}>
      <summary>{summary}</summary>
      <div className="nz-details-body">{children}</div>
    </details>
  );
}

export function SourceLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="nz-link" href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

export function FallbackLabel({ from }: { from: string | null }) {
  const { t, tx } = useT();
  if (!from) return null;
  const name = from in JURISDICTION_LABELS ? tx(JURISDICTION_LABELS[from as keyof typeof JURISDICTION_LABELS]) : from;
  return <span className="nz-tag fallback">{t(`using the ${name} reference for now`, `暂用${name}的参考值`)}</span>;
}

// ------------------------------------------------------------------------------------------------- evidence badge

/** What kind of statement this is. Tap it for the explanation. */
export function EvidenceBadge({ kind }: { kind: EvidenceClass }) {
  const { t, tx } = useT();
  const [open, setOpen] = useState(false);
  const id = useId();
  const label = EVIDENCE_LABELS[kind];
  return (
    <span className="nz-evidence">
      <button type="button" className={`nz-badge ${kind}`} aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)} title={t('What kind of statement is this?', '这是哪一类说法?')}>
        {tx(label)}
        <span aria-hidden="true"> ⓘ</span>
      </button>
      <span id={id} className="nz-evidence-explain" role="note" hidden={!open}>
        {tx(label.explain)}
      </span>
    </span>
  );
}

// --------------------------------------------------------------------------------------------------- nutrient rows

/** Coverage that rounds to 100.0% counts as complete; anything less means the source lacks a value for part of the food. */
const partial = (coverage: number) => Math.round(coverage * 1000) < 1000;

function referenceName(reference: DashboardRow['reference'], t: T): string | null {
  if (!reference) return null;
  if (reference === 'TARGET') return t.t('Your target (an estimate)', '你的目标(估算)');
  return `${reference === 'GUIDELINE_LIMIT' || reference === 'GUIDELINE_TARGET' ? '' : `${reference} · `}${t.tx(REFERENCE_LABELS[reference as ReferenceType])}`;
}

function statusText(row: DashboardRow, t: T): string {
  switch (row.status) {
    case 'within':
      return row.kind === 'limit' ? t.t('within the limit', '在限量之内') : row.kind === 'range' ? t.t('within the range', '在区间之内') : t.t('reference reached', '已达到参考量');
    case 'below':
      return row.kind === 'range' ? t.t('below the range', '低于区间') : t.t('below the reference', '低于参考量');
    case 'above':
      return row.kind === 'limit' ? t.t('above the guideline level', '高于指南水平') : row.kind === 'range' ? t.t('above the range', '高于区间') : t.t('above the upper limit', '高于最高摄入量');
    case 'unknown':
      return t.t('too much is unknown to compare', '未知部分太多,无法比较');
    case 'no_reference':
      return t.t('no reference to compare with', '没有可比较的参考值');
  }
}

function referenceText(row: DashboardRow, t: T): string | null {
  const unit = unitText(row.unit, t.lang);
  const n = (x: number) => fmtAuto(x, t.lang);
  if (row.kind === 'limit') return row.high !== null ? t.t(`limit ${n(row.high)} ${unit}`, `限量 ${n(row.high)} ${unit}`) : null;
  if (row.kind === 'range') return row.low !== null && row.high !== null ? `${n(row.low)}–${n(row.high)} ${unit}` : null;
  return row.low !== null ? t.t(`aim for ${n(row.low)} ${unit}`, `参考量 ${n(row.low)} ${unit}`) : null;
}

/** Where the intake and the reference sit on a bar. Proportions only: the figures are the engine's. */
function bar(row: DashboardRow): { fill: number; from: number | null; to: number | null; mark: number | null } | null {
  if (row.kind === 'limit') {
    if (row.high === null || row.high <= 0) return null;
    const max = row.high * 1.5;
    return { fill: Math.min(1, row.intake / max), from: null, to: null, mark: row.high / max };
  }
  if (row.kind === 'range') {
    if (row.low === null || row.high === null || row.high <= 0) return null;
    const max = row.high * 1.25;
    return { fill: Math.min(1, row.intake / max), from: row.low / max, to: row.high / max, mark: null };
  }
  if (row.low === null || row.low <= 0) return null;
  const max = row.low * 1.25;
  return { fill: Math.min(1, row.intake / max), from: null, to: null, mark: row.low / max };
}

export function NutrientRows({ rows, label }: { rows: readonly DashboardRow[]; label: string }) {
  const t = useT();
  return (
    <ul className="nz-rows" aria-label={label}>
      {rows.map((row) => {
        const lowerBound = partial(row.coverage);
        const b = bar(row);
        const reference = referenceText(row, t);
        const concept = referenceName(row.reference, t);
        const unit = unitText(row.unit, t.lang);
        return (
          <li key={row.id} className={`nz-row ${row.status}`}>
            <div className="nz-row-head">
              <span className="nz-row-label">{t.tx(row.label)}</span>
              <span className="nz-row-value">
                {lowerBound && <span className="nz-row-atleast">{t.t('at least ', '至少 ')}</span>}
                <b>{fmtAuto(row.intake, t.lang)}</b> {unit}
                {reference && <span className="nz-row-ref"> · {reference}</span>}
              </span>
            </div>
            {b && (
              <div className="nz-bar" aria-hidden="true">
                {b.from !== null && b.to !== null && <span className="nz-bar-band" style={{ left: `${b.from * 100}%`, width: `${(b.to - b.from) * 100}%` }} />}
                <span className="nz-bar-fill" style={{ width: `${b.fill * 100}%` }} />
                {b.mark !== null && <span className="nz-bar-mark" style={{ left: `${b.mark * 100}%` }} />}
              </div>
            )}
            <div className="nz-row-meta">
              {concept && <span>{concept}</span>}
              <span className="nz-row-status">{statusText(row, t)}</span>
              {row.upperLimit !== null && <span>{t.t(`upper limit ${fmtAuto(row.upperLimit, t.lang)} ${unit}`, `最高摄入量 ${fmtAuto(row.upperLimit, t.lang)} ${unit}`)}</span>}
              <FallbackLabel from={row.fallbackFrom} />
            </div>
            {lowerBound && (
              <p className="nz-row-coverage">
                {t.t(
                  `The source has no value for part of this (${Math.floor(row.coverage * 100)}% covered). Unknown is not zero: the real total may be higher.`,
                  `数据源对其中一部分没有数值(已覆盖 ${Math.floor(row.coverage * 100)}%)。未知不等于零:实际总量可能更高。`,
                )}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
