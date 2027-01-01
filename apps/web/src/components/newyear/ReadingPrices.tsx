import type { ReportLang } from '@ziwei/core';
import { appKind } from '../../lib/app-enter.js';
import { isNativeApp } from '../../lib/sw-lifecycle.js';
import './reading-prices.css';

// Display only. These prices never decide access, and are unrelated to TaoChronos questions.
export const READING_PRICES = [
  { readings: 1, price: '9.9' },
  { readings: 3, price: '19.9' },
  { readings: 5, price: '29.9' },
  { readings: 20, price: '99.9' },
] as const;

export function ReadingPrices({ lang }: { lang: ReportLang }) {
  if (appKind() !== 'web' || isNativeApp()) return null;
  const zh = lang === 'zh';
  const title = zh ? '2027 新年运势 · 深度解读' : '2027 New Year · In-depth readings';
  return (
    <section className="ny-prices" aria-label={title}>
      <div className="ny-prices-head">
        <h3>{title}</h3>
        <span>{zh ? '暂未开售' : 'Not yet on sale'}</span>
      </div>
      <p>{zh ? '每个账号可免费领取一份年度报告。每次深度解读聚焦一个主题、一个月份或报告中的一段话。重读不扣次数。'
        : 'Each account gets one free annual report. Each in-depth reading explores one theme, month or passage. Rereading is free.'}</p>
      <dl aria-label={zh ? '解读次数与总价' : 'Number of readings and total price'}>
        {READING_PRICES.map(({ readings, price }) => (
          <div key={readings}>
            <dt>{zh ? `${readings} 次` : readings === 1 ? '1 reading' : `${readings} readings`}</dt>
            <dd>¥{price}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
