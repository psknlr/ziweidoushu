import { useMemo, useState, type FormEvent } from 'react';
import { cityLabel, lookupCity, searchCities, type BirthInput, type Gender } from '@ziwei/core';

interface Props {
  onSubmit: (input: BirthInput) => void;
  /** 今日剩余排盘次数;null 表示已解锁不限 */
  remaining?: number | null;
}

const MIN_DATE = '1900-01-31';
const MAX_DATE = '2100-12-31';

export function ChartForm({ onSubmit, remaining }: Props) {
  const [date, setDate] = useState('1990-01-15');
  const [time, setTime] = useState('08:30');
  const [gender, setGender] = useState<Gender>('male');
  const [city, setCity] = useState('北京');
  const [useTst, setUseTst] = useState(true);
  const [error, setError] = useState('');
  const citySuggestions = useMemo(() => searchCities(city, 12), [city]);
  const cityName = city.trim();
  /** 真太阳时需要能定位到经度的城市;匹配不到时明确告知,而不是悄悄不校正 */
  const matched = useMemo(() => (cityName ? lookupCity(cityName) : undefined), [cityName]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const [y, m, d] = date.split('-').map(Number);
    const [hh, mm] = time.split(':').map(Number);
    if (!y || !m || !d || hh === undefined || Number.isNaN(hh)) {
      setError('请填写完整的出生日期与时间');
      return;
    }
    if (date < MIN_DATE || date > MAX_DATE) {
      setError('出生日期需在 1900 ~ 2100 年之间');
      return;
    }
    setError('');
    const tst = useTst && !!matched;
    onSubmit({
      year: y,
      month: m,
      day: d,
      hour: hh,
      minute: mm ?? 0,
      gender,
      city: tst ? cityName : undefined,
      useTrueSolarTime: tst,
    });
  };

  return (
    <form className="panel chart-form" onSubmit={handleSubmit} noValidate>
      <h2>出生信息</h2>
      <div className="form-grid">
        <label>
          公历日期
          <input type="date" value={date} min={MIN_DATE} max={MAX_DATE} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <label>
          出生时间
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} required />
        </label>
        <div className="field">
          <span id="gender-label">性别</span>
          <div className="seg choice" role="radiogroup" aria-labelledby="gender-label">
            {(['male', 'female'] as const).map((g) => (
              <button
                key={g}
                type="button"
                role="radio"
                aria-checked={gender === g}
                className={gender === g ? 'seg-btn active' : 'seg-btn'}
                onClick={() => setGender(g)}
              >
                {g === 'male' ? '男' : '女'}
              </button>
            ))}
          </div>
        </div>
        <label>
          出生城市(全国区县)
          <input
            list="cities"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="输入城市/区县名"
            autoComplete="off"
            enterKeyHint="done"
          />
          <datalist id="cities">
            {citySuggestions.map((c, i) => (
              <option key={`${c.province}-${c.city}-${c.name}-${i}`} value={c.name} label={cityLabel(c)} />
            ))}
          </datalist>
        </label>
      </div>
      <label className="checkbox">
        <input type="checkbox" checked={useTst} onChange={(e) => setUseTst(e.target.checked)} />
        按真太阳时校正时辰
      </label>
      {useTst && (
        <p className={matched ? 'field-note' : 'field-note warn'}>
          {matched
            ? `按 ${cityLabel(matched)}(东经 ${matched.longitude.toFixed(2)}°)校正`
            : cityName
              ? `未找到「${cityName}」,本次将不做真太阳时校正;请从下拉建议中选择城市或区县`
              : '未填写出生城市,本次将不做真太阳时校正'}
        </p>
      )}
      {error && <p className="field-note warn" role="alert">{error}</p>}
      <button type="submit" className="btn primary lg block">
        排盘
      </button>
      {remaining !== undefined && (
        <p className="usage-note">
          {remaining === null ? '研究权限已解锁 · 排盘不限次' : `防沉迷:今日剩余 ${remaining} 次(密钥在「设置」页输入)`}
        </p>
      )}
    </form>
  );
}
