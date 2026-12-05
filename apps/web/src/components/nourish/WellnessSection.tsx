/**
 * Food wellness: off until the person switches it on, and then shown as two visibly separate layers. Layer 1
 * (nutrition science) is only a pointer back to the targets; layer 2 (food tradition) is cultural content: the
 * solar-term calendar and how tradition describes everyday foods. Every statement carries its evidence class,
 * nothing here feeds a number or a plan target, and nothing from a birth chart appears.
 */
import { useMemo, useState } from 'react';
import {
  FOOD_MEDICINE_CATALOGUE,
  NATURE_LABELS,
  PACKS,
  TRADITIONAL,
  WELLNESS_CAUTIONS,
  WELLNESS_DISCLAIMER,
  ageOf,
  cautionsForFoods,
  foodWellness,
  getFood,
  localName,
  seasonalFoods,
  seasonalFrame,
  wellnessEligibility,
  type Climate,
  type DayPlan,
  type Food,
  type Hemisphere,
  type Nature,
  type NourishProfile,
  type SeasonalFrame,
} from '@ziwei/nutrition';
import { updateProfile } from '../../lib/nourish-store.js';
import { Choice, EvidenceBadge, Notices, Remark, SourceLink, Switch, useT } from './common.js';
import { SEASON_LABELS, dayLabel } from './labels.js';
import type { ProfileFocus } from './PlanSection.js';

interface Props {
  profile: NourishProfile;
  /** today's planned day, when there is one */
  plan: DayPlan | null;
  onProfile: (focus: ProfileFocus) => void;
}

const NATURES: readonly Nature[] = ['cold', 'cool', 'neutral', 'warm', 'hot'];

export function WellnessSection({ profile, plan, onProfile }: Props) {
  const t = useT();
  const available = PACKS[profile.residence].features.foodWellness;
  const person = useMemo(() => ({ ageYears: ageOf(profile), lifeStage: profile.lifeStage, conditions: profile.conditions, medications: profile.medications }), [profile]);
  const eligibility = useMemo(() => wellnessEligibility(person), [person]);

  if (!available) {
    return (
      <section className="panel">
        <h2>{t.t('Food wellness', '食养')}</h2>
        <p className="settings-text">{t.t('Food wellness is not available for your country pack yet.', '你所在国家的内容包暂未提供食养。')}</p>
      </section>
    );
  }

  return (
    <>
      <section className="panel" aria-labelledby="nz-wellness-title">
        <h2 id="nz-wellness-title">{t.t('Food wellness', '食养')}</h2>
        <p className="settings-text">{t.tx(WELLNESS_DISCLAIMER)}</p>
        <p className="settings-text">
          {t.t(
            'When it is on, ZiXi shows how Chinese food culture describes everyday foods and marks the solar terms of the traditional calendar. It is shown for cultural interest, apart from the nutrition science, and it never changes a target, a score or a requirement.',
            '开启后,紫析会展示中国饮食文化如何描述日常食物,并标出传统历法中的节气。这些内容仅作文化参考,与营养科学分开呈现,不会改变任何目标、评分或饮食要求。',
          )}
        </p>
        <Switch checked={profile.foodWellness} onChange={(foodWellness) => updateProfile({ foodWellness })}>
          {t.t('Show food tradition', '显示传统食养')}
        </Switch>
      </section>

      {profile.foodWellness && (
        <>
          <Notices items={eligibility.notices} />

          <section className="panel nz-layer science" aria-labelledby="nz-science-title">
            <p className="nz-layer-tag">{t.t('Layer 1 · health information', '第一层 · 健康信息')}</p>
            <h2 id="nz-science-title">{t.t('Nutrition science', '营养科学')}</h2>
            <p className="settings-text">
              <EvidenceBadge kind="official_guideline" />{' '}
              {t.t(
                'Your energy range, nutrient references and limits come from cited dietary guidelines. They are the only thing ZiXi uses to plan meals and check safety.',
                '你的能量区间、营养素参考量与限量来自附有出处的膳食指南。紫析只用它们来安排餐食和核对安全。',
              )}
            </p>
            <button type="button" className="btn ghost" onClick={() => onProfile('targets')}>
              {t.t('See my targets and their sources', '查看我的目标与来源')}
            </button>
          </section>

          {eligibility.tradition && (
            <section className="panel nz-layer tradition" aria-labelledby="nz-tradition-title">
              <p className="nz-layer-tag">{t.t('Layer 2 · cultural content, not health advice', '第二层 · 文化内容,不是健康建议')}</p>
              <h2 id="nz-tradition-title">{t.t('Food tradition', '饮食传统')}</h2>
              <SolarTerm profile={profile} person={person} />
              {plan && <PlanCautions plan={plan} person={person} />}
              <FoodBrowser person={person} />
            </section>
          )}
        </>
      )}
    </>
  );
}

// ------------------------------------------------------------------------------------------------------ solar term

function SolarTerm({ profile, person }: { profile: NourishProfile; person: NonNullable<Person> }) {
  const t = useT();
  const [picked, setPicked] = useState<string | null>(null);
  const frame = useMemo<SeasonalFrame | null>(() => {
    try {
      return seasonalFrame(new Date(), { hemisphere: profile.hemisphere, climate: profile.climate });
    } catch {
      return null;
    }
  }, [profile.hemisphere, profile.climate]);
  const foods = frame?.localSeason ? seasonalFoods(frame.localSeason) : [];
  const pickedFood = picked ? getFood(picked) : undefined;

  return (
    <div className="nz-term">
      {frame ? (
        <>
          <div className="nz-term-head">
            <p className="nz-term-name">
              <span lang="zh-Hans">{frame.term.zh}</span>
              <small>{frame.term.en}</small>
            </p>
            <p className="nz-term-dates">
              {t.t(`since ${dayLabel(frame.since, t.lang)} · next: ${frame.next.term.en} (${frame.next.term.zh}), ${dayLabel(frame.next.date, t.lang)}`, `自 ${dayLabel(frame.since, t.lang)} 起 · 下一个:${frame.next.term.zh},${dayLabel(frame.next.date, t.lang)}`)}
            </p>
          </div>
          <p className="settings-text">
            <EvidenceBadge kind="traditional_use" /> {t.tx(frame.theme)}
          </p>
          {frame.term.custom && frame.relevance !== 'mirrored' && (
            <p className="settings-text">
              <b>{t.t('A custom of the day: ', '当日食俗:')}</b>
              {t.tx(frame.term.custom)}
            </p>
          )}
          <Remark>
            <p>
              <b>
                {frame.relevance === 'calendar_only'
                  ? t.t('Calendar marker only. ', '仅作历法标记。')
                  : frame.relevance === 'mirrored'
                    ? t.t('Mirrored for the southern hemisphere. ', '已按南半球对调。')
                    : t.t('In season where you live. ', '与你所在地的季节相合。')}
              </b>
              {t.tx(frame.note)}
            </p>
          </Remark>
          {frame.localSeason && foods.length > 0 && (
            <div className="nz-block">
              <h3>
                {t.t(`Foods tradition associates with ${t.tx(SEASON_LABELS[frame.localSeason])}`, `传统上与${t.tx(SEASON_LABELS[frame.localSeason])}季相联系的食物`)} <EvidenceBadge kind="traditional_use" />
              </h3>
              <div className="nz-chips">
                {foods.map((id) => {
                  const food = getFood(id);
                  if (!food) return null;
                  return (
                    <button key={id} type="button" className={picked === id ? 'chip-btn active' : 'chip-btn'} aria-pressed={picked === id} onClick={() => setPicked(picked === id ? null : id)}>
                      {localName(food.names, t.lang)}
                    </button>
                  );
                })}
              </div>
              {pickedFood && <FoodCard food={pickedFood} person={person} />}
            </div>
          )}
        </>
      ) : (
        <p className="field-note">{t.t('The solar-term calendar is not available right now.', '节气历法暂时无法显示。')}</p>
      )}

      <div className="nz-form-grid nz-place">
        <fieldset className="nz-field">
          <legend>{t.t('Hemisphere', '所在半球')}</legend>
          <Choice<Hemisphere>
            label={t.t('Hemisphere', '所在半球')}
            options={[
              { value: 'north', label: t.t('Northern', '北半球') },
              { value: 'south', label: t.t('Southern', '南半球') },
            ]}
            value={profile.hemisphere}
            onChange={(hemisphere) => updateProfile({ hemisphere })}
          />
        </fieldset>
        <fieldset className="nz-field">
          <legend>{t.t('Climate', '气候')}</legend>
          <Choice<Climate>
            label={t.t('Climate', '气候')}
            options={[
              { value: 'temperate', label: t.t('Four seasons', '四季分明') },
              { value: 'tropical', label: t.t('Tropical', '热带') },
            ]}
            value={profile.climate}
            onChange={(climate) => updateProfile({ climate })}
          />
        </fieldset>
      </div>
      <p className="field-note">{t.t('The solar terms describe the seasons of temperate northern China. Where you live decides how they are shown: as they are, mirrored by half a year, or as a calendar marker only.', '节气描述的是中国北方温带的四季。你所在的地方决定它如何呈现:照原样、对调半年,或者只作为历法标记。')}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------- food browser

type Person = Parameters<typeof foodWellness>[1];

function PlanCautions({ plan, person }: { plan: DayPlan; person: NonNullable<Person> }) {
  const t = useT();
  const cautions = useMemo(() => cautionsForFoods(plan.meals.flatMap((m) => m.amounts.map((a) => a.food)), person), [plan, person]);
  if (!cautions.length) return null;
  return (
    <div className="nz-block">
      <h3>
        {t.t("Precautions for foods in today's plan", '今日计划中食物的注意事项')} <EvidenceBadge kind="precaution" />
      </h3>
      <ul className="nz-statements">
        {cautions.map((c) => (
          <li key={c.id}>{t.tx(c)}</li>
        ))}
      </ul>
    </div>
  );
}

function FoodBrowser({ person }: { person: NonNullable<Person> }) {
  const t = useT();
  const [nature, setNature] = useState<Nature | 'all'>('all');
  const [query, setQuery] = useState('');
  const foods = useMemo(() => {
    const ids = new Set<string>([...TRADITIONAL.map((x) => x.foodId), ...FOOD_MEDICINE_CATALOGUE.map((x) => x.foodId), ...WELLNESS_CAUTIONS.flatMap((x) => x.foods)]);
    return [...ids].map((id) => getFood(id)).filter((f): f is Food => f !== undefined);
  }, []);
  const q = query.trim().toLowerCase();
  const shown = foods
    // a caution that does not apply to this person leaves nothing to say about the food
    .filter((f) => {
      const info = foodWellness(f.id, person);
      return info.traditional !== null || info.catalogue !== null || info.cautions.length > 0;
    })
    .filter((f) => nature === 'all' || foodWellness(f.id, null).traditional?.nature === nature)
    .filter((f) => !q || Object.values(f.names).some((n) => n?.toLowerCase().includes(q)))
    .sort((a, b) => localName(a.names, t.lang).localeCompare(localName(b.names, t.lang), t.lang === 'zh' ? 'zh-CN' : 'en'));

  return (
    <div className="nz-block">
      <h3>{t.t('Everyday foods in tradition', '传统中的日常食物')}</h3>
      <p className="field-note">{t.t('Traditional descriptions differ between texts and have not been tested as health claims. The catalogue listing is a legal status in China, not proof of an effect.', '传统说法各家记载不尽相同,也未作为健康声称得到验证。目录收录是中国的一种法规身份,并不证明功效。')}</p>
      <div className="nz-filter">
        <div className="nz-chips" role="group" aria-label={t.t('Traditional nature', '传统性味')}>
          <button type="button" className={nature === 'all' ? 'chip-btn active' : 'chip-btn'} aria-pressed={nature === 'all'} onClick={() => setNature('all')}>
            {t.t('All', '全部')}
          </button>
          {NATURES.map((n) => (
            <button key={n} type="button" className={nature === n ? 'chip-btn active' : 'chip-btn'} aria-pressed={nature === n} onClick={() => setNature(n)}>
              {t.tx(NATURE_LABELS[n])}
            </button>
          ))}
        </div>
        <label className="nz-label">
          {t.t('Find a food', '查找食物')}
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
        </label>
      </div>
      {shown.length === 0 ? (
        <p className="nz-empty">{t.t('No food matches.', '没有符合的食物。')}</p>
      ) : (
        <ul className="nz-foods">
          {shown.map((food) => (
            <li key={food.id}>
              <FoodCard food={food} person={person} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FoodCard({ food, person }: { food: Food; person: Person }) {
  const t = useT();
  const info = foodWellness(food.id, person);
  return (
    <div className="nz-food">
      <h4>{localName(food.names, t.lang)}</h4>
      {info.traditional && (
        <p>
          <EvidenceBadge kind={info.traditional.evidence} /> {t.t(`Tradition describes it as ${NATURE_LABELS[info.traditional.nature].en} (${NATURE_LABELS[info.traditional.nature].zh}).`, `传统上认为其性${NATURE_LABELS[info.traditional.nature].zh}。`)}
        </p>
      )}
      {info.catalogue && (
        <p>
          <EvidenceBadge kind={info.catalogue.evidence} />{' '}
          {t.t(`Listed in China's catalogue of substances that are both food and Chinese medicinal material, as ${info.catalogue.zh}.`, `列入中国"既是食品又是中药材的物质"目录,名称为"${info.catalogue.zh}"。`)}
          {info.catalogue.restriction && <> {t.tx(info.catalogue.restriction)}</>}
          {info.catalogue.note && <> {t.tx(info.catalogue.note)}</>}{' '}
          <SourceLink href={info.catalogue.listing.url}>{t.t(`Notice of ${info.catalogue.listing.date} (in Chinese)`, info.catalogue.listing.title)}</SourceLink>
        </p>
      )}
      {info.cautions.map((c) => (
        <p key={c.id}>
          <EvidenceBadge kind={c.evidence} /> {t.tx(c)}
        </p>
      ))}
      {!info.traditional && !info.catalogue && info.cautions.length === 0 && <p className="field-note">{t.t('Nothing is recorded for this food.', '这种食物暂无记录。')}</p>}
    </div>
  );
}
