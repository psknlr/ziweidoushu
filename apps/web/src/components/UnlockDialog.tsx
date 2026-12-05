/**
 * 防沉迷提示与特殊权限解锁弹窗。
 */
import { useState } from 'react';
import { APP_NAME } from '../lib/brand.js';
import { tr, useLang, type Text } from '../lib/i18n.js';
import { DAILY_LIMIT, tryUnlock } from '../lib/usage-limit.js';

const T = {
  invalid: { en: 'That key is not valid. Check the hexadecimal key and try again.', zh: '密钥无效,请核对 16 进制密钥后重试。' },
  title: { en: 'You have reached today’s chart limit', zh: '今日排盘次数已用完' },
  lead: {
    en: `To encourage a healthy, level-headed view of chart reading, ZiXi casts up to ${DAILY_LIMIT} charts a day. A chart does not change by being cast again: come back tomorrow, or spend more time with the charts you cast today.`,
    zh: `为倡导健康理性地看待命理,${APP_NAME}每日限排 ${DAILY_LIMIT} 张盘。 命盘不会因多算而改变——不妨明天再来,或先深读今日之盘。`,
  },
  keyLead: {
    en: 'Research institutions and professional users can enter a special access key (hexadecimal) to lift the limit:',
    zh: '研究机构/专业用户可输入特殊权限密钥(16 进制)解除限制:',
  },
  keyLabel: { en: 'Special access key', zh: '特殊权限密钥' },
  keyPlaceholder: { en: 'Enter the 32-character hexadecimal key', zh: '输入 32 位 16 进制密钥' },
  later: { en: 'Come back tomorrow', zh: '明日再来' },
  checking: { en: 'Checking…', zh: '校验中…' },
  unlock: { en: 'Unlock', zh: '解锁' },
} satisfies Record<string, Text>;

interface Props {
  onClose: () => void;
  onUnlocked: () => void;
}

export function UnlockDialog({ onClose, onUnlocked }: Props) {
  const lang = useLang();
  const t = (text: Text) => tr(lang, text);
  const [key, setKey] = useState('');
  const [error, setError] = useState<Text | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const ok = await tryUnlock(key);
    setBusy(false);
    if (ok) {
      onUnlocked();
    } else {
      setError(T.invalid);
    }
  };

  return (
    <div
      className="modal-mask"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unlock-title"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <div className="modal panel">
        <h2 id="unlock-title">{t(T.title)}</h2>
        <p className="modal-text">{t(T.lead)}</p>
        <p className="modal-text dim">{t(T.keyLead)}</p>
        <input
          className="modal-input"
          type="password"
          aria-label={t(T.keyLabel)}
          autoComplete="off"
          autoFocus
          placeholder={t(T.keyPlaceholder)}
          value={key}
          onChange={(e) => setKey(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !busy && key.trim() && void submit()}
        />
        {error && <p className="modal-error">{t(error)}</p>}
        <div className="btn-row modal-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            {t(T.later)}
          </button>
          <button type="button" className="btn primary" onClick={() => void submit()} disabled={busy || !key.trim()}>
            {busy ? t(T.checking) : t(T.unlock)}
          </button>
        </div>
      </div>
    </div>
  );
}
