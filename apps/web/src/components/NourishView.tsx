/**
 * Nourish: plan meals, analyse what you ate, read a hawker menu and browse food tradition, on top of the
 * deterministic nutrition engine (@ziwei/nutrition). The engine is the only source of numbers, safety decisions
 * and citations; this view asks, shows and stores. Everything it stores stays on the device.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { PACKS, PACK_LIST, emptyProfile, type NourishProfile, type PackId, type QuestionId } from '@ziwei/nutrition';
import type { NourishSection, SectionRequest } from '../lib/nav.js';
import { answeredStore, guessPack, guidanceFor, planFor, plansStore, profileStore } from '../lib/nourish-store.js';
import { localDate } from '../lib/tasks.js';
import { Choice, Remark, useT } from './nourish/common.js';
import { HawkerSection } from './nourish/HawkerSection.js';
import { SECTION_LABELS } from './nourish/labels.js';
import { LogSection } from './nourish/LogSection.js';
import { PersonalSection } from './nourish/PersonalSection.js';
import { PlanSection, type ProfileFocus } from './nourish/PlanSection.js';
import { ProfileSection } from './nourish/ProfileSection.js';
import { SetupFlow, pendingQuestions } from './nourish/questions.js';
import { WellnessSection } from './nourish/WellnessSection.js';
import '../nourish.css';

export interface NourishViewProps {
  /** the tab is on screen */
  active: boolean;
  /** open this section (from a home chip, a task or a shortcut) */
  request: SectionRequest<NourishSection> | null;
  /** hand a question to the ZiXi chat, which answers with the nutrition engine's results as context */
  onAsk: (question: string) => void;
  /** open the Tarot screen (the personal plan can carry the card of the day as a theme) */
  onTarot: () => void;
}

const SECTIONS: readonly NourishSection[] = ['plan', 'personal', 'log', 'hawker', 'wellness', 'profile'];

export function NourishView({ active, request, onAsk, onTarot }: NourishViewProps) {
  const profile = profileStore.use();
  const answered = answeredStore.use();
  const [section, setSection] = useState<NourishSection>(request?.section ?? 'plan');
  const [today, setToday] = useState(() => localDate(new Date()));

  // open the section a chip, a task or a shortcut asked for
  const nonce = request?.nonce;
  useEffect(() => {
    if (request) setSection(request.section);
    // only a new request (a new nonce) switches the section, so the request object itself is not a dependency
  }, [nonce]);

  // the date can change while the tab sits in the background
  useEffect(() => {
    if (active) setToday(localDate(new Date()));
  }, [active]);

  return (
    <div className="view-stack nz-root">
      {profile ? <Workspace profile={profile} answered={answered} section={section} onSection={setSection} today={today} onAsk={onAsk} onTarot={onTarot} requestNonce={nonce ?? null} /> : <Welcome />}
    </div>
  );
}

// -------------------------------------------------------------------------------------------------------- welcome

function Welcome() {
  const t = useT();
  const [pack, setPack] = useState<PackId>(() => {
    try {
      return guessPack(navigator.languages ?? [navigator.language], Intl.DateTimeFormat().resolvedOptions().timeZone ?? '');
    } catch {
      return 'SG';
    }
  });
  return (
    <section className="panel nz-welcome" aria-labelledby="nz-welcome-title">
      <h2 id="nz-welcome-title">{t.t('Nourish', '滋养')}</h2>
      <p className="nz-lead">{t.t('Eat well where you live, in a way that fits you.', '在你生活的地方,用适合你的方式吃好。')}</p>
      <ul className="nz-points">
        <li>{t.t('Plans a day or a week of meals that respect your allergies, diet and budget, and tells you why each plan was chosen.', '按你的过敏情况、饮食要求和预算安排一天或一周的餐食,并说明每个方案的理由。')}</li>
        <li>{t.t('Adds up what you ate beside references from cited dietary guidelines. Every number is an estimate and says so.', '把你吃过的食物汇总,与附有出处的膳食指南参考量对照。每个数字都是估算,并且会明说。')}</li>
        <li>{t.t('Works from deterministic rules, not guesses: safety checks are never left to a language model.', '依据确定性的规则而不是猜测:安全核对绝不交给语言模型。')}</li>
        <li>{t.t('Everything you enter stays on this device. ZiXi gives general wellness information for adults; it does not diagnose or treat.', '你填写的一切都只保存在这台设备上。紫析面向成年人提供一般性的健康信息,不作诊断或治疗。')}</li>
      </ul>
      <fieldset className="nz-field">
        <legend>{t.t('Where do you live?', '你住在哪里?')}</legend>
        <p className="field-note">
          {t.t(
            'This picks the dietary guidelines and local features, such as hawker dishes in Singapore. It is preselected from your device region; change it if it is wrong. It says nothing about your culture or what you like to eat: you choose those yourself.',
            '这决定采用哪一套膳食指南和本地功能(例如新加坡的小贩中心菜品)。已按设备所在地区预选,不对可以改。它不代表你的文化背景或口味:那些由你自己选择。',
          )}
        </p>
        <Choice<PackId> label={t.t('Country of residence', '居住地')} options={PACK_LIST.map((p) => ({ value: p.id, label: t.tx(p.name) }))} value={pack} onChange={setPack} />
      </fieldset>
      <button type="button" className="btn primary block" onClick={() => profileStore.set(emptyProfile(pack))}>
        {t.t('Start', '开始')}
      </button>
      <p className="field-note">
        {t.t(
          'Nourish is for adults (18 and over). Next: two short safety questions, then a few optional ones. You can stop at any point.',
          '"滋养"面向成年人(18 岁及以上)。接下来:两个简短的安全问题,然后是几个可选问题。随时可以停下。',
        )}
      </p>
    </section>
  );
}

// ------------------------------------------------------------------------------------------------------ workspace

function Workspace({ profile, answered, section, onSection, today, onAsk, onTarot, requestNonce }: { profile: NourishProfile; answered: readonly QuestionId[]; section: NourishSection; onSection: (section: NourishSection) => void; today: string; onAsk: (question: string) => void; onTarot: () => void; requestNonce: number | null }) {
  const t = useT();
  const plans = plansStore.use();
  const guidance = useMemo(() => guidanceFor(profile, answered), [profile, answered]);
  const pack = PACKS[profile.residence];
  const sections = SECTIONS.filter((s) => s !== 'hawker' || pack.features.hawker);
  const current: NourishSection = sections.includes(section) ? section : 'plan';

  const queue = pendingQuestions(profile, answered, guidance.eligibility?.mode ?? null);
  // the setup cards open by themselves while the two safety questions are unanswered
  const [setupOpen, setSetupOpen] = useState(() => guidance.needs.plan.length > 0);
  const [focus, setFocus] = useState<{ target: ProfileFocus; nonce: number } | null>(null);
  const tabs = useRef<HTMLDivElement>(null);

  // a request from outside goes to its section, not to the setup cards
  useEffect(() => {
    if (requestNonce !== null) setSetupOpen(false);
  }, [requestNonce]);

  const go = (next: NourishSection) => {
    setSetupOpen(false);
    // a section opened from its tab starts at the top, not at the setting some earlier link pointed to
    setFocus(null);
    onSection(next);
  };
  const openProfile = (target: ProfileFocus) => {
    setSetupOpen(false);
    onSection('profile');
    setFocus({ target, nonce: Date.now() });
  };
  const openSetup = () => setSetupOpen(true);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = sections[(sections.indexOf(current) + step + sections.length) % sections.length];
    if (!next) return;
    go(next);
    window.requestAnimationFrame(() => tabs.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus());
  };

  const todayPlan = useMemo(() => planFor(plans, today)?.day ?? null, [plans, today]);
  const showSetup = setupOpen;

  return (
    <>
      <div className="seg nz-nav" role="tablist" aria-label={t.t('Nourish sections', '"滋养"的分区')} ref={tabs} onKeyDown={onKey}>
        {sections.map((s) => {
          const on = !showSetup && s === current;
          return (
            <button key={s} type="button" role="tab" id={`nz-tab-${s}`} aria-selected={on} aria-controls="nz-panel" tabIndex={on || (showSetup && s === current) ? 0 : -1} className={on ? 'seg-btn active' : 'seg-btn'} title={t.tx(SECTION_LABELS[s].full)} onClick={() => go(s)}>
              {t.tx(SECTION_LABELS[s])}
            </button>
          );
        })}
      </div>

      <div id="nz-panel" role="tabpanel" aria-labelledby={showSetup ? undefined : `nz-tab-${current}`} aria-label={showSetup ? t.t('Setup', '设置') : undefined} className="nz-panel">
        {showSetup ? (
          <SetupFlow profile={profile} answered={answered} guidance={guidance} onClose={() => go('plan')} />
        ) : (
          <>
            {current === 'plan' && queue.length > 0 && guidance.needs.plan.length === 0 && (
              <Remark>
                <p>{t.t(`${queue.length} optional ${queue.length === 1 ? 'question' : 'questions'} left. Answering makes plans fit you better; skipping is fine.`, `还有 ${queue.length} 个可选问题。回答后计划会更贴合你;跳过也没关系。`)}</p>
                <button type="button" className="chip-btn accent" onClick={openSetup}>
                  {t.t('Continue setup', '继续设置')}
                </button>
              </Remark>
            )}
            {current === 'plan' && <PlanSection profile={profile} guidance={guidance} today={today} onAsk={onAsk} onSetup={openSetup} onProfile={openProfile} onPersonal={() => go('personal')} />}
            {current === 'personal' && <PersonalSection profile={profile} guidance={guidance} today={today} onAsk={onAsk} onSection={go} onTarot={onTarot} />}
            {current === 'log' && <LogSection profile={profile} guidance={guidance} today={today} onAsk={onAsk} onSetup={openSetup} />}
            {current === 'hawker' && <HawkerSection profile={profile} guidance={guidance} today={today} requirementsKnown={answered.includes('allergies')} onSetup={openSetup} />}
            {current === 'wellness' && <WellnessSection profile={profile} plan={todayPlan} onProfile={openProfile} />}
            {current === 'profile' && <ProfileSection profile={profile} answered={answered} guidance={guidance} today={today} focus={focus} onSetup={openSetup} />}
          </>
        )}
      </div>
    </>
  );
}
