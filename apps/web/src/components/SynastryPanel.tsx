/**
 * 合盘面板:确定性比较结果(命宫/年支关系、四化互飞、夫妻宫互参),全部在本机计算。
 * AI 深度解读交给智能体的群盘对话(可多轮追问、可后台生成、自动存入历史)。
 */
import { useMemo } from 'react';
import { zh, type Astrolabe } from '@ziwei/core';
import { compareCharts } from '@ziwei/knowledge';

interface Props {
  nameA: string;
  nameB: string;
  chartA: Astrolabe;
  chartB: Astrolabe;
  onClose: () => void;
  /** 以这两人组成群盘,到智能体页继续 */
  onAskAgent: () => void;
}

export function SynastryPanel({ nameA, nameB, chartA, chartB, onClose, onAskAgent }: Props) {
  const syn = useMemo(() => compareCharts(chartA, chartB), [chartA, chartB]);

  return (
    <div className="panel synastry-panel">
      <div className="synastry-head">
        <h2>
          合盘比较:{nameA} × {nameB}
        </h2>
        <button type="button" className="chip-btn" onClick={onClose}>
          关闭 ✕
        </button>
      </div>

      <div className="synastry-notes">
        {syn.notes.map((n, i) => (
          <div key={i} className="synastry-note">
            {n}
          </div>
        ))}
      </div>

      <div className="synastry-grid">
        <div>
          <h3>{nameA} 夫妻宫</h3>
          <p>
            {syn.spouseStars.a.length > 0
              ? syn.spouseStars.a.map((s) => zh(s.key)).join('、') + (syn.spouseStars.aBorrowed ? '(借对宫)' : '')
              : '无主星'}
          </p>
        </div>
        <div>
          <h3>{nameB} 夫妻宫</h3>
          <p>
            {syn.spouseStars.b.length > 0
              ? syn.spouseStars.b.map((s) => zh(s.key)).join('、') + (syn.spouseStars.bBorrowed ? '(借对宫)' : '')
              : '无主星'}
          </p>
        </div>
      </div>

      <details>
        <summary>四化互飞明细(8 条)</summary>
        <ul className="flight-list">
          {syn.flights.map((f, i) => (
            <li key={i}>
              {f.from === 'a' ? nameA : nameB} {zh(f.star)}化{zh(f.mutagen)} →{' '}
              {f.palaceInOther ? `对方${zh(f.palaceInOther)}` : '对方盘无此星'}
            </li>
          ))}
        </ul>
      </details>

      <div className="btn-row">
        <button type="button" className="btn primary" onClick={onAskAgent}>
          到智能体做 AI 合盘解读
        </button>
      </div>
      <p className="hint">将以「{nameA} × {nameB}」组成群盘进入智能体:可选「伴侣合盘」等技法、多轮追问,切换页面后台继续生成。</p>
      <p className="hint">合盘解读仅供参考,不构成婚恋决策建议。</p>
    </div>
  );
}
