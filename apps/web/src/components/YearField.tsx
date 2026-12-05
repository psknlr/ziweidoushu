/**
 * 年份输入:输入过程中不把半截数字(如「20」)当成年份提交,
 * 只有落在合法区间的完整年份才生效;失焦时回到当前有效值。
 */
import { useEffect, useState } from 'react';

interface Props {
  value: number;
  onChange: (year: number) => void;
  min?: number;
  max?: number;
  className?: string;
  ariaLabel?: string;
}

export function YearField({ value, onChange, min = 1900, max = 2100, className, ariaLabel = '年份' }: Props) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <input
      type="number"
      inputMode="numeric"
      className={className}
      aria-label={ariaLabel}
      value={text}
      min={min}
      max={max}
      onChange={(e) => {
        setText(e.target.value);
        const y = Number(e.target.value);
        if (Number.isInteger(y) && y >= min && y <= max) onChange(y);
      }}
      onBlur={() => setText(String(value))}
    />
  );
}
