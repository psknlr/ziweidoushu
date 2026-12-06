/**
 * How a reason is shown: every line carries a tag for the kind of reason it rests on (science, practical,
 * tradition or symbolic), and a cited guideline shows its page and the sentence as it stands there.
 */
import { BASIS_LABELS, type Reason, type ReasonBasis } from '@ziwei/nutrition';
import { SourceLink, useT } from './common.js';

const ORDER: readonly ReasonBasis[] = ['science', 'practical', 'tradition', 'symbolic'];

export function BasisTag({ basis }: { basis: ReasonBasis }) {
  const { tx } = useT();
  return (
    <span className={`nz-basis-tag ${basis}`} title={tx(BASIS_LABELS[basis].explain)}>
      {tx(BASIS_LABELS[basis])}
    </span>
  );
}

/** The four kinds of reason, each with what it may and may not decide. */
export function BasisLegend() {
  const { tx } = useT();
  return (
    <dl className="nz-legend">
      {ORDER.map((basis) => (
        <div key={basis}>
          <dt>
            <BasisTag basis={basis} />
          </dt>
          <dd>{tx(BASIS_LABELS[basis].explain)}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ReasonLine({ reason }: { reason: Reason }) {
  const { t, tx } = useT();
  return (
    <>
      <BasisTag basis={reason.basis} /> {tx(reason.text)}
      {reason.source && (
        <span className="nz-cite">
          {reason.quote && <q lang="en">{reason.quote}</q>}
          <span>
            {t('Source: ', '出处:')}
            <SourceLink href={reason.source.url}>{reason.source.title}</SourceLink>
          </span>
        </span>
      )}
    </>
  );
}

export function ReasonList({ reasons, label }: { reasons: readonly Reason[]; label?: string }) {
  if (!reasons.length) return null;
  return (
    <ul className="nz-reasons" aria-label={label}>
      {reasons.map((r, i) => (
        <li key={`${r.lens}-${r.basis}-${i}`}>
          <ReasonLine reason={r} />
        </li>
      ))}
    </ul>
  );
}

/** A guideline or public-health sentence with its page: the plain wording, then the quote. */
export function Cited({ items }: { items: readonly { id?: string; text: { en: string; zh: string }; quote: string; source: { title: string; url: string } }[] }) {
  const { t, tx } = useT();
  if (!items.length) return null;
  return (
    <ul className="nz-reasons">
      {items.map((g, i) => (
        <li key={g.id ?? i}>
          <BasisTag basis="science" /> {tx(g.text)}
          <span className="nz-cite">
            <q lang="en">{g.quote}</q>
            <span>
              {t('Source: ', '出处:')}
              <SourceLink href={g.source.url}>{g.source.title}</SourceLink>
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
