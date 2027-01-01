/**
 * You: the account, the interface language and region, what ZiXi may remember (consent per domain, every item
 * visible and removable), reminders, the specialist agents, and the existing settings (models, chart school,
 * backup, app).
 */
import { useState, type FormEvent } from 'react';
import { PACKS } from '@ziwei/nutrition';
import { AGENTS, type AgentInfo } from '../lib/agents.js';
import type { Channel } from '../lib/ai-channel.js';
import { setLang, tr, useLang, type Lang, type Text } from '../lib/i18n.js';
import { DOMAIN_LABELS, MEMORY_DOMAINS, addMemory, emptyMemory, removeMemory, setDomainEnabled, type MemoryDomain } from '../lib/memory.js';
import type { DiscoverSection, NourishSection, View } from '../lib/nav.js';
import { profileStore } from '../lib/nourish-store.js';
import { cancelTask, newTask, setStatus, type TaskAction, type TaskCadence } from '../lib/tasks.js';
import { memoryStore, tasksStore } from '../lib/zixi-stores.js';
import { SettingsView } from './SettingsView.js';
import { InviteCard } from './InviteCard.js';
import { ReadingPrices } from './newyear/ReadingPrices.js';
import { CountPack } from './CountPack.js';
import { TaoAccountPanel } from './TaoAccountPanel.js';

interface Props {
  busy: boolean;
  preset: string;
  onPresetChange: (preset: string) => void;
  channel: Channel;
  onChannelChange: (channel: Channel) => void;
  onDataRestored: (fromBackup: boolean) => void;
  onNavigate: (target: { view: View; nourish?: NourishSection; discover?: DiscoverSection }) => void;
}

const T = {
  title: { en: 'You', zh: '我' },
  sub: { en: 'Your account, what ZiXi remembers, and how it works for you.', zh: '你的账户、紫析记住的内容,以及它如何为你工作。' },
  langTitle: { en: 'Language and region', zh: '语言与地区' },
  language: { en: 'Language', zh: '界面语言' },
  langNote: {
    en: 'English and Chinese cover Chat, Today, Nourish and You. The chart boards and chart readings are in Chinese for now. Malay, Tamil and Spanish are planned, not yet available.',
    zh: '对话、今日、滋养与「我」支持中文和英文。命盘盘面与命盘解读目前只有中文。马来语、泰米尔语与西班牙语在计划中,尚未提供。',
  },
  region: { en: 'Region', zh: '地区' },
  regionNone: { en: 'Chosen when you set up Nourish', zh: '在设置「滋养」时选择' },
  regionNote: {
    en: 'The region is the country you live in. It selects the dietary guidelines, units and local features. It is not a statement about your culture or ancestry, and neither of those changes any nutrition figure.',
    zh: '地区指你居住的国家,决定采用哪套膳食指南、单位与本地功能。它不代表你的文化或祖籍,这两者也不会改变任何营养数字。',
  },
  change: { en: 'Change in Nourish', zh: '到「滋养」修改' },
  setUp: { en: 'Set up Nourish', zh: '设置「滋养」' },
  memTitle: { en: 'Memory', zh: '记忆' },
  memLead: {
    en: 'ZiXi remembers only what you switch on here, and only on this device. Each domain is separate: chart readings are interpretations and are never used for nutrition or health, and nutrition notes are never used in chart readings. Switching a domain off deletes what it held.',
    zh: '紫析只记住你在这里开启的内容,并且只保存在本设备。各领域彼此分开:命盘解读只是解读,不会用于营养或健康;营养方面的记录也不会用于命盘解读。关闭某个领域会同时删除其中的内容。',
  },
  memAdd: { en: 'Add something to remember', zh: '添加一条要记住的内容' },
  add: { en: 'Add', zh: '添加' },
  remove: { en: 'Remove', zh: '删除' },
  stated: { en: 'you wrote this', zh: '你写的' },
  confirmed: { en: 'you confirmed this', zh: '经你确认' },
  memEmpty: { en: 'Nothing remembered yet.', zh: '还没有记住任何内容。' },
  eraseAll: { en: 'Delete all memory', zh: '删除全部记忆' },
  eraseConfirm: { en: 'Delete everything ZiXi remembers and switch every domain off?', zh: '删除紫析记住的全部内容,并关闭所有领域?' },
  memExport: { en: 'Memory is included in the backup file (Settings below).', zh: '记忆包含在备份文件中(见下方「设置」)。' },
  switchOffConfirm: { en: 'Switching this off deletes its items. Continue?', zh: '关闭后会删除其中的条目,继续吗?' },
  tasksTitle: { en: 'Reminders', zh: '提醒' },
  tasksLead: {
    en: 'Reminders appear on Today when they are due. They are never pushed to your device, there are no streaks, and you can pause or remove any of them at any time.',
    zh: '提醒到期时出现在「今日」。不会向设备推送,不计连续天数,随时可以暂停或删除。',
  },
  tasksEmpty: { en: 'No reminders yet.', zh: '还没有提醒。' },
  pause: { en: 'Pause', zh: '暂停' },
  resume: { en: 'Resume', zh: '恢复' },
  paused: { en: 'paused', zh: '已暂停' },
  daily: { en: 'Daily', zh: '每天' },
  weekly: { en: 'Weekly', zh: '每周' },
  checkIn: { en: 'Check-in', zh: '回看' },
  taskPlaceholder: { en: 'e.g. Plan next week’s meals', zh: '例如:规划下周的餐食' },
  agentsTitle: { en: 'How ZiXi works', zh: '紫析如何工作' },
  agentsLead: {
    en: 'ZiXi routes each question to specialist agents. Most of them are deterministic engines, not language models: figures, plans, safety checks and charts are computed, and a model only explains the results. Cultural interpretation never decides anything about health, calories or diet.',
    zh: '紫析把每个问题交给相应的专门智能体。其中大多数是确定性的引擎而不是语言模型:数字、计划、安全检查与命盘都由计算得出,模型只负责讲解结果。文化层面的解读不会决定任何关于健康、热量或饮食的事。',
  },
  limited: { en: 'limited', zh: '功能有限' },
  settings: { en: 'Settings', zh: '设置' },
} satisfies Record<string, Text>;

const KIND: Record<AgentInfo['kind'], Text> = {
  router: { en: 'router', zh: '路由' },
  engine: { en: 'engine', zh: '引擎' },
  model: { en: 'model', zh: '模型' },
  guard: { en: 'guard', zh: '守护' },
  store: { en: 'local store', zh: '本地存储' },
};

const WEEKDAYS: Text[] = [
  { en: 'Sunday', zh: '周日' },
  { en: 'Monday', zh: '周一' },
  { en: 'Tuesday', zh: '周二' },
  { en: 'Wednesday', zh: '周三' },
  { en: 'Thursday', zh: '周四' },
  { en: 'Friday', zh: '周五' },
  { en: 'Saturday', zh: '周六' },
];

const TASK_KINDS: { action: TaskAction; label: Text; title: Text; cadence: TaskCadence }[] = [
  { action: 'plan_week', label: { en: 'Plan meals', zh: '规划餐食' }, title: { en: 'Plan next week’s meals', zh: '规划下周的餐食' }, cadence: 'weekly' },
  { action: 'reflect', label: { en: 'Weekly review', zh: '每周回顾' }, title: { en: 'Weekly review', zh: '每周回顾' }, cadence: 'weekly' },
  { action: 'log_weight', label: { en: 'Update weight', zh: '更新体重' }, title: { en: 'Update my weight', zh: '更新体重' }, cadence: 'weekly' },
  { action: 'plan_day', label: { en: 'Plan today', zh: '规划今天' }, title: { en: 'Plan today’s meals', zh: '规划今天的餐食' }, cadence: 'daily' },
  { action: 'custom', label: { en: 'Other', zh: '其他' }, title: { en: '', zh: '' }, cadence: 'weekly' },
];

const LANGS: { id: Lang | 'ms' | 'ta' | 'es'; name: string; ready: boolean }[] = [
  { id: 'en', name: 'English', ready: true },
  { id: 'zh', name: '简体中文', ready: true },
  { id: 'ms', name: 'Bahasa Melayu', ready: false },
  { id: 'ta', name: 'தமிழ்', ready: false },
  { id: 'es', name: 'Español', ready: false },
];

export function YouView({ busy, preset, onPresetChange, channel, onChannelChange, onDataRestored, onNavigate }: Props) {
  const lang = useLang();
  const t = (text: Text) => tr(lang, text);
  const profile = profileStore.use();
  const memory = memoryStore.use();
  const tasks = tasksStore.use();

  const [drafts, setDrafts] = useState<Partial<Record<MemoryDomain, string>>>({});
  const [taskKind, setTaskKind] = useState<TaskAction>('plan_week');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskCadence, setTaskCadence] = useState<TaskCadence>('weekly');
  const [taskWeekday, setTaskWeekday] = useState(0);

  const toggleDomain = (domain: MemoryDomain) => {
    const on = !memory.enabled[domain];
    if (!on && memory.items.some((i) => i.domain === domain) && !window.confirm(t(T.switchOffConfirm))) return;
    memoryStore.set((state) => setDomainEnabled(state, domain, on));
  };

  const remember = (domain: MemoryDomain) => (event: FormEvent) => {
    event.preventDefault();
    const text = (drafts[domain] ?? '').trim();
    if (!text) return;
    memoryStore.set((state) => addMemory(state, domain, text, 'user_stated'));
    setDrafts((d) => ({ ...d, [domain]: '' }));
  };

  const addTask = (event: FormEvent) => {
    event.preventDefault();
    const kind = TASK_KINDS.find((k) => k.action === taskKind);
    const title = taskTitle.trim() || (kind ? t(kind.title) : '');
    if (!title) return;
    tasksStore.set((list) => [...list, newTask(title, taskKind, taskCadence, taskWeekday)]);
    setTaskTitle('');
  };

  const stamp = (iso: string) => new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : 'en-GB', { year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(iso));

  return (
    <div className="view-stack z-page you-view">
      <header className="z-head">
        <h2>{t(T.title)}</h2>
        <span>{t(T.sub)}</span>
      </header>

      <TaoAccountPanel />
      <ReadingPrices lang={lang} shop />
      <InviteCard onNavigate={onNavigate} />
      <CountPack />

      <section className="panel">
        <h2>{t(T.langTitle)}</h2>
        <div className="region-grid">
          <label>
            {t(T.language)}
            <select value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
              {LANGS.map((l) => (
                <option key={l.id} value={l.id} disabled={!l.ready}>
                  {l.name}
                  {l.ready ? '' : lang === 'zh' ? '(计划中)' : ' (planned)'}
                </option>
              ))}
            </select>
          </label>
          <div>
            <label>
              {t(T.region)}
              <input readOnly value={profile ? t(PACKS[profile.residence].name) : t(T.regionNone)} />
            </label>
          </div>
        </div>
        <div className="z-row" style={{ marginTop: 10 }}>
          <button type="button" className="chip-btn" onClick={() => onNavigate({ view: 'nourish', nourish: 'profile' })}>
            {profile ? t(T.change) : t(T.setUp)}
          </button>
        </div>
        <p className="z-note">{t(T.regionNote)}</p>
        <p className="z-note">{t(T.langNote)}</p>
      </section>

      <section className="panel">
        <h2>{t(T.memTitle)}</h2>
        <p className="z-sub">{t(T.memLead)}</p>
        <ul className="z-list" style={{ marginTop: 10 }}>
          {MEMORY_DOMAINS.map((domain) => {
            const label = DOMAIN_LABELS[domain];
            const on = memory.enabled[domain];
            const items = memory.items.filter((i) => i.domain === domain);
            return (
              <li key={domain}>
                <div className="consent-row">
                  <div className="z-grow">
                    <b>{tr(lang, label)}</b>
                    <span>{tr(lang, label.hint)}</span>
                  </div>
                  <button type="button" role="switch" aria-checked={on} aria-label={tr(lang, label)} className="switch" onClick={() => toggleDomain(domain)} />
                </div>
                {on && (
                  <>
                    {items.length > 0 ? (
                      <ul className="memory-items">
                        {items.map((item) => (
                          <li key={item.id} className="memory-item">
                            <span className="z-grow">
                              {item.text}
                              <small>
                                {item.source === 'user_stated' ? t(T.stated) : t(T.confirmed)} · {stamp(item.createdAt)}
                              </small>
                            </span>
                            <button type="button" className="chip-btn danger" onClick={() => memoryStore.set((state) => removeMemory(state, item.id))}>
                              {t(T.remove)}
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="z-note">{t(T.memEmpty)}</p>
                    )}
                    <form className="memory-add" onSubmit={remember(domain)}>
                      <input
                        value={drafts[domain] ?? ''}
                        onChange={(e) => setDrafts((d) => ({ ...d, [domain]: e.target.value }))}
                        placeholder={t(T.memAdd)}
                        aria-label={`${t(T.memAdd)}: ${tr(lang, label)}`}
                        maxLength={500}
                      />
                      <button type="submit" className="btn ghost" disabled={!(drafts[domain] ?? '').trim()}>
                        {t(T.add)}
                      </button>
                    </form>
                  </>
                )}
              </li>
            );
          })}
        </ul>
        <div className="z-row" style={{ marginTop: 12 }}>
          <button
            type="button"
            className="chip-btn danger"
            disabled={memory.items.length === 0 && !Object.values(memory.enabled).some(Boolean)}
            onClick={() => {
              if (window.confirm(t(T.eraseConfirm))) memoryStore.set(emptyMemory());
            }}
          >
            {t(T.eraseAll)}
          </button>
        </div>
        <p className="z-note">{t(T.memExport)}</p>
      </section>

      <section className="panel">
        <h2>{t(T.tasksTitle)}</h2>
        <p className="z-sub">{t(T.tasksLead)}</p>
        {tasks.length > 0 ? (
          <ul className="z-list" style={{ marginTop: 10 }}>
            {tasks.map((task) => (
              <li key={task.id} className="task-row">
                <span className="task-title">
                  {task.title}
                  <small>
                    {task.cadence === 'daily' ? t(T.daily) : task.cadence === 'once' ? `${t(T.checkIn)} · ${task.on ?? ''}` : `${t(T.weekly)} · ${t(WEEKDAYS[task.weekday] ?? (WEEKDAYS[0] as Text))}`}
                    {task.status === 'paused' ? ` · ${t(T.paused)}` : ''}
                  </small>
                </span>
                <button type="button" className="chip-btn" onClick={() => tasksStore.set((list) => setStatus(list, task.id, task.status === 'paused' ? 'active' : 'paused'))}>
                  {task.status === 'paused' ? t(T.resume) : t(T.pause)}
                </button>
                <button type="button" className="chip-btn danger" onClick={() => tasksStore.set((list) => cancelTask(list, task.id))}>
                  {t(T.remove)}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="z-note">{t(T.tasksEmpty)}</p>
        )}
        <form className="task-add" onSubmit={addTask}>
          <input
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder={t(TASK_KINDS.find((k) => k.action === taskKind)?.title ?? T.taskPlaceholder) || t(T.taskPlaceholder)}
            aria-label={t(T.tasksTitle)}
            maxLength={80}
          />
          <select
            value={taskKind}
            aria-label={lang === 'zh' ? '类型' : 'Kind'}
            onChange={(e) => {
              const next = e.target.value as TaskAction;
              setTaskKind(next);
              setTaskCadence(TASK_KINDS.find((k) => k.action === next)?.cadence ?? 'weekly');
            }}
          >
            {TASK_KINDS.map((k) => (
              <option key={k.action} value={k.action}>
                {t(k.label)}
              </option>
            ))}
          </select>
          <select
            value={taskCadence === 'daily' ? 'daily' : String(taskWeekday)}
            aria-label={lang === 'zh' ? '频率' : 'How often'}
            onChange={(e) => {
              if (e.target.value === 'daily') setTaskCadence('daily');
              else {
                setTaskCadence('weekly');
                setTaskWeekday(Number(e.target.value));
              }
            }}
          >
            <option value="daily">{t(T.daily)}</option>
            {WEEKDAYS.map((day, i) => (
              <option key={day.en} value={i}>
                {t(day)}
              </option>
            ))}
          </select>
          <button type="submit" className="btn ghost" disabled={taskKind === 'custom' && !taskTitle.trim()}>
            {t(T.add)}
          </button>
        </form>
      </section>

      <section className="panel">
        <h2>{t(T.agentsTitle)}</h2>
        <p className="z-sub">{t(T.agentsLead)}</p>
        <div className="agent-grid" style={{ marginTop: 10 }}>
          {Object.values(AGENTS).map((agent) => (
            <div key={agent.id} className="agent-card">
              <b>
                {tr(lang, agent.name)}
                <span className={agent.kind === 'model' ? 'z-pill violet' : 'z-pill jade'}>{t(KIND[agent.kind])}</span>
                {agent.status === 'limited' && <span className="z-pill gold">{t(T.limited)}</span>}
              </b>
              <span>{tr(lang, agent.role)}</span>
            </div>
          ))}
        </div>
      </section>

      <header className="z-head">
        <h2>{t(T.settings)}</h2>
      </header>
      <SettingsView busy={busy} preset={preset} onPresetChange={onPresetChange} channel={channel} onChannelChange={onChannelChange} onDataRestored={onDataRestored} />
    </div>
  );
}
