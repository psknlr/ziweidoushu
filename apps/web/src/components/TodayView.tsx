/**
 * Today: the Daily ZiXi briefing. Everything on it comes from the person's own plan and records, from cited
 * guideline messages, or (clearly set apart) from the cultural calendar. It never scolds, counts streaks or
 * invents urgency, and a task can always be skipped without consequence.
 */
import { useEffect, useMemo, useState } from 'react';
import { PACKS, buildBriefing, type BriefingCard } from '@ziwei/nutrition';
import { tr, useLang, type Text } from '../lib/i18n.js';
import type { DiscoverSection, NourishSection, View } from '../lib/nav.js';
import { logStore, planFor, plansStore, profileStore, targetsFor, totalsOn } from '../lib/nourish-store.js';
import { dueTasks, localDate, markDone, type ProactiveTask } from '../lib/tasks.js';
import { tasksStore } from '../lib/zixi-stores.js';
import { NewYearCard } from './newyear/NewYearCard.js';
import { IconBowl, IconCard, IconChart, IconChat, IconCup, IconLog, IconSpark } from './Icons.js';

export interface NavigateTarget {
  view: View;
  nourish?: NourishSection;
  discover?: DiscoverSection;
  /** Open the optional game over the current screen until the user goes to their report. */
  castle?: boolean;
  chartReading?: boolean;
  /** a part of the view to bring into sight once it is open (its element id) */
  anchor?: 'invite' | 'ny-shop';
}

export interface TodayViewProps {
  chartLoaded: boolean;
  onNavigate: (target: NavigateTarget) => void;
  onAsk: (question: string) => void;
}

const T = {
  title: { en: 'Today', zh: '今日' },
  setupTitle: { en: 'Set up Nourish', zh: '设置「滋养」' },
  setupBody: {
    en: 'A few questions (allergies first) let ZiXi suggest meals and show nutrition against the guidelines of the country you live in. Everything stays on this device.',
    zh: '回答几个问题(先问过敏),紫析就能给出餐食建议,并按你居住国的指南显示营养情况。所有内容只保存在本设备。',
  },
  setupAction: { en: 'Start', zh: '开始' },
  openPlan: { en: 'Open plan', zh: '查看计划' },
  planToday: { en: "Plan today's meals", zh: '规划今日餐食' },
  logFood: { en: 'Log what I ate', zh: '记录吃了什么' },
  fromLog: { en: 'From your log', zh: '来自你的记录' },
  guideline: { en: 'Guideline', zh: '指南' },
  cultural: { en: 'Cultural calendar · not health advice', zh: '文化节令 · 非健康建议' },
  reflect: { en: 'Reflect with ZiXi', zh: '和紫析聊聊' },
  tasks: { en: 'Your reminders', zh: '你的提醒' },
  tasksNote: { en: 'You set these up under You. Skipping one changes nothing: it simply comes round again.', zh: '这些是你在「我」里设置的。跳过不会有任何影响,下次到期会再出现。' },
  open: { en: 'Open', zh: '去做' },
  done: { en: 'Done', zh: '完成' },
  skip: { en: 'Not today', zh: '今天不做' },
  daily: { en: 'Daily', zh: '每天' },
  weekly: { en: 'Weekly', zh: '每周' },
  checkIn: { en: 'Check-in', zh: '回看' },
  quick: { en: 'Quick actions', zh: '快捷操作' },
  source: { en: 'Source', zh: '来源' },
} satisfies Record<string, Text>;

const REFLECT_PROMPT: Text = { en: 'I would like to reflect on this question: ', zh: '我想聊聊这个问题:' };

export function TodayView({ chartLoaded, onNavigate, onAsk }: TodayViewProps) {
  const lang = useLang();
  const t = (text: Text) => tr(lang, text);
  const profile = profileStore.use();
  const plans = plansStore.use();
  const log = logStore.use();
  const tasks = tasksStore.use();

  // the page can stay open across midnight: look at the clock again whenever it comes back into view
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') setNow(new Date());
    };
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);

  const today = localDate(now);
  const cards = useMemo(() => {
    const yesterday = localDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    return buildBriefing({ now, profile, targets: targetsFor(profile, now), plan: planFor(plans, today)?.day ?? null, yesterday: totalsOn(log, yesterday) });
  }, [now, profile, plans, log, today]);
  const greeting = cards.find((c) => c.kind === 'greeting');
  const rest = cards.filter((c) => c.kind !== 'greeting');
  const due = dueTasks(tasks, now);
  const hasPlan = planFor(plans, today) !== null;
  const hawker = profile ? PACKS[profile.residence].features.hawker : false;

  const dateText = new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : 'en-GB', { weekday: 'long', month: 'long', day: 'numeric' }).format(now);

  const openTask = (task: ProactiveTask) => {
    if (task.action === 'plan_week' || task.action === 'plan_day') onNavigate({ view: 'nourish', nourish: 'plan' });
    else if (task.action === 'log_weight') onNavigate({ view: 'nourish', nourish: 'profile' });
    else if (task.action === 'reflect') onAsk(lang === 'zh' ? '我想做一次每周回顾:这周过得怎么样,下周想有什么不同。请一步一步问我。' : 'I would like to do a weekly review: how this week went and what I would like to be different next week. Ask me one step at a time.');
  };
  const finish = (task: ProactiveTask) => tasksStore.set((list) => markDone(list, task.id, new Date()));

  const card = (c: BriefingCard, key: number) => {
    const fromLog = c.kind === 'focus';
    return (
      <article key={key} className={`brief-card ${c.kind}${c.kind === 'meals' ? ' wide' : ''}`}>
        <h3>
          {t(c.title)}
          {c.kind === 'cultural' && <span className="z-pill gold">{t(T.cultural)}</span>}
          {fromLog && <span className="z-pill jade">{t(T.fromLog)}</span>}
          {c.kind === 'tip' && <span className="z-pill jade">{t(T.guideline)}</span>}
        </h3>
        <p>{t(c.body)}</p>
        {c.source && (
          <span className="brief-source">
            {t(T.source)}:{' '}
            <a className="link" href={c.source.url} target="_blank" rel="noreferrer noopener">
              {c.source.label}
            </a>
          </span>
        )}
        {c.kind === 'meals' && (
          <div className="z-row">
            <button type="button" className="btn primary" onClick={() => onNavigate({ view: 'nourish', nourish: 'plan' })}>
              {hasPlan ? t(T.openPlan) : t(T.planToday)}
            </button>
            <button type="button" className="btn ghost" onClick={() => onNavigate({ view: 'nourish', nourish: 'log' })}>
              {t(T.logFood)}
            </button>
          </div>
        )}
        {c.kind === 'reflection' && (
          <div className="z-row">
            <button type="button" className="btn ghost" onClick={() => onAsk(`${t(REFLECT_PROMPT)}${t(c.body)}`)}>
              {t(T.reflect)}
            </button>
          </div>
        )}
      </article>
    );
  };

  const quick: { label: Text; desc: Text; icon: typeof IconBowl; run: () => void }[] = [
    { label: { en: 'Plan my meals', zh: '规划餐食' }, desc: { en: 'A day that fits your needs', zh: '符合你需要的一天' }, icon: IconBowl, run: () => onNavigate({ view: 'nourish', nourish: 'plan' }) },
    { label: { en: 'Personal plan', zh: '个人方案' }, desc: { en: 'Food, teas and movement, with reasons', zh: '饮食、茶饮与运动，附理由' }, icon: IconSpark, run: () => onNavigate({ view: 'nourish', nourish: 'personal' }) },
    hawker
      ? { label: { en: 'Hawker order', zh: '小贩中心点餐' }, desc: { en: 'What "siew dai" changes', zh: '看看"少甜"差多少' }, icon: IconCup, run: () => onNavigate({ view: 'nourish', nourish: 'hawker' }) }
      : { label: { en: 'Log food', zh: '记录饮食' }, desc: { en: 'See the day add up', zh: '看看这一天的累计' }, icon: IconLog, run: () => onNavigate({ view: 'nourish', nourish: 'log' }) },
    chartLoaded
      ? { label: { en: 'Read my chart', zh: '解读命盘' }, desc: { en: 'Zi Wei, BaZi, astrology', zh: '紫微 · 八字 · 星座' }, icon: IconChart, run: () => onNavigate({ view: 'chat', chartReading: true }) }
      : { label: { en: 'My birth chart', zh: '我的命盘' }, desc: { en: 'Cast it under Discover', zh: '到「探索」排盘' }, icon: IconChart, run: () => onNavigate({ view: 'discover' }) },
    { label: { en: 'Card of the day', zh: '今日一牌' }, desc: { en: 'A tarot theme to reflect on', zh: '一个供思考的塔罗主题' }, icon: IconCard, run: () => onNavigate({ view: 'discover', discover: 'tarot' }) },
    { label: { en: 'Ask ZiXi', zh: '问紫析' }, desc: { en: 'Anything on your mind', zh: '想到什么都可以问' }, icon: IconChat, run: () => onNavigate({ view: 'chat' }) },
  ];

  return (
    <div className="view-stack z-page">
      <NewYearCard place="today" onNavigate={onNavigate} />
      <header className="z-head">
        <h2>{greeting ? t(greeting.title) : t(T.title)}</h2>
        <span>{dateText}</span>
      </header>
      {greeting && profile && <p className="z-sub">{t(greeting.body)}</p>}

      {!profile && (
        <article className="brief-card meals">
          <h3>{t(T.setupTitle)}</h3>
          <p>{t(T.setupBody)}</p>
          <div className="z-row">
            <button type="button" className="btn primary" onClick={() => onNavigate({ view: 'nourish', nourish: 'profile' })}>
              {t(T.setupAction)}
            </button>
          </div>
        </article>
      )}

      {due.length > 0 && (
        <section className="panel">
          <h2>{t(T.tasks)}</h2>
          <ul className="z-list">
            {due.map((task) => (
              <li key={task.id} className="task-row">
                <span className="task-title">
                  {task.title}
                  <small>{task.cadence === 'daily' ? t(T.daily) : task.cadence === 'once' ? `${t(T.checkIn)} · ${task.on ?? ''}` : t(T.weekly)}</small>
                </span>
                {task.action !== 'custom' && (
                  <button type="button" className="chip-btn accent" onClick={() => openTask(task)}>
                    {t(T.open)}
                  </button>
                )}
                <button type="button" className="chip-btn" onClick={() => finish(task)}>
                  {t(T.done)}
                </button>
                {task.cadence !== 'once' && (
                  <button type="button" className="chip-btn" onClick={() => finish(task)}>
                    {t(T.skip)}
                  </button>
                )}
              </li>
            ))}
          </ul>
          <p className="z-note">{t(T.tasksNote)}</p>
        </section>
      )}

      <div className="brief-grid">{rest.map(card)}</div>

      <section aria-label={t(T.quick)} className="quick-grid">
        {quick.map((q) => (
          <button key={q.label.en} type="button" className="quick" onClick={q.run}>
            <i className="quick-icon" aria-hidden="true">
              <q.icon size={19} />
            </i>
            <b>{t(q.label)}</b>
            <span>{t(q.desc)}</span>
          </button>
        ))}
      </section>
    </div>
  );
}
