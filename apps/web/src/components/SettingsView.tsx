/**
 * 设置:流派、防沉迷权限、数据备份、关于;没有 TaoChronos 账户服务的副本(GitHub Pages、安装版 App、自托管)
 * 另有「AI 通道」:自带模型的 API Key 与通道选择。与账户服务一同提供的站点(zixi.impf.ai)没有这一栏,
 * 那里只用 TaoChronos 的默认服务 Tao-R1,登录即可。
 */
import { useRef, useState } from 'react';
import { ALL_PATTERNS, PRESETS } from '@ziwei/core';
import { ALL_ENTRIES } from '@ziwei/knowledge';
import {
  DEFAULT_PROVIDERS,
  forgetDirectProviders,
  loadDirectProviders,
  providerReady,
  saveDirectProviders,
  type Channel,
  type DirectProvider,
} from '../lib/ai-channel.js';
import { createBackup, parseBackup, restoreBackup, summarize, type BackupSummary } from '../lib/backup.js';
import { APP_NAME, APP_PUBLISHER } from '../lib/brand.js';
import { APP_VERSION } from '../lib/build-info.js';
import { copyText } from '../lib/clipboard.js';
import { saveTextFile } from '../lib/export-file.js';
import { getLang, tr, useLang, type Lang, type Text } from '../lib/i18n.js';
import { useHistorySync } from '../lib/history-sync-instance.js';
import { HistoryPanel } from './HistorySync.js';
import { DAILY_LIMIT, isUnlocked, localDateKey, remainingToday, revokeUnlock, tryUnlock } from '../lib/usage-limit.js';
import { appKind, appShell, goOnline, openLocalCopy } from '../lib/app-enter.js';
import { hardReload, nativePlatform } from '../lib/sw-lifecycle.js';
import { taoIsService, useTaoAccount } from '../lib/taochronos.js';
import { PwaPanel } from './PwaInstall.js';

const RELEASES = 'https://github.com/psknlr/ziweidoushu/releases/tag';
const APK_URL = `${RELEASES}/apk-latest`;
const IPA_URL = `${RELEASES}/ipa-latest`;
const enCount = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;
const enList = (parts: string[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.slice(-1).join('')}` : parts.join(''));
const summaryText = (lang: Lang, s: BackupSummary) =>
  lang === 'zh'
    ? `${s.profiles} 份档案、${s.conversations} 段对话${s.providersConfigured ? '、模型配置' : ''}${s.unlocked ? '、研究权限' : ''}`
    : enList([
        enCount(s.profiles, 'profile'),
        enCount(s.conversations, 'conversation'),
        ...(s.providersConfigured ? ['model settings'] : []),
        ...(s.unlocked ? ['research access'] : []),
      ]);

const T = {
  unlocked: { en: 'Research access is unlocked', zh: '✓ 研究权限已解锁' },
  invalidKey: { en: 'That key is not valid. Check it and try again.', zh: '密钥无效,请核对后重试' },
  shared: {
    en: 'The system share sheet is open. Choose “Save to Files”, or send the file to cloud storage or WeChat File Transfer.',
    zh: '已打开系统分享,可「保存到文件」或发到云盘/微信文件传输助手',
  },
  copiedInstead: {
    en: 'This device cannot save the file directly, so the backup JSON was copied to the clipboard',
    zh: '设备不支持直接保存,备份 JSON 已复制到剪贴板',
  },
  saveFailed: { en: 'Could not save', zh: '保存失败' },
  copied: { en: 'Backup JSON copied. Paste it into a note or a chat to keep it.', zh: '备份 JSON 已复制,可粘贴到备忘录/聊天窗口保存' },
  copyFailed: { en: 'Could not copy', zh: '复制失败' },
  importCancelled: { en: 'Import cancelled', zh: '已取消导入' },
  cancelled: { en: 'Cancelled', zh: '已取消' },
  restored: { en: 'Everything was restored from the backup', zh: '✓ 已整体恢复' },
  channelTitle: { en: 'AI channel', zh: 'AI 通道' },
  defaultChannel: { en: 'Default channel', zh: '默认通道' },
  direct: { en: 'Direct', zh: '直连' },
  defaultMark: { en: ' (default)', zh: '(默认)' },
  compare: { en: 'Compare two models', zh: '双模型对比' },
  gateway: { en: 'Gateway (key kept on the server)', zh: '网关(Key 在服务端)' },
  model: { en: 'Model ', zh: '模型' },
  configured: { en: 'Configured', zh: '已配置' },
  needKey: { en: 'Add an API key to start using it', zh: '填入 API Key 即可用' },
  notConfigured: { en: 'Not configured', zh: '未配置' },
  name: { en: 'Name', zh: '名称' },
  namePlaceholder: { en: 'e.g. MiniMax / DeepSeek / Qwen', zh: '如 MiniMax / DeepSeek / Qwen' },
  modelName: { en: 'Model name', zh: '模型名' },
  modelPlaceholder: { en: 'e.g. deepseek-chat / MiniMax-Text-01', zh: '如 deepseek-chat / MiniMax-Text-01' },
  baseUrl: { en: 'Base URL (OpenAI-compatible)', zh: 'Base URL(OpenAI 兼容)' },
  baseUrlPlaceholder: { en: 'e.g. https://api.minimaxi.com/v1', zh: '如 https://api.minimaxi.com/v1' },
  apiKey: { en: 'API key (stored on this device only)', zh: 'API Key(仅存本机)' },
  restoreDefault: { en: 'Restore default: MiniMax (mainland China) · MiniMax-M3', zh: '恢复默认:MiniMax 国内版 · MiniMax-M3' },
  channelHint: {
    en: 'The default channel is Direct · Model A (MiniMax’s mainland China endpoint api.minimaxi.com, model MiniMax-M3); you only need to add an API key. The key is stored on this device only. Direct calls need the model’s endpoint to allow cross-origin requests (CORS), which the default endpoint does. For an endpoint that does not, use the gateway, or point the base URL at a LiteLLM or Ollama gateway you host yourself.',
    zh: '默认通道为直连 · 模型A(MiniMax 国内版 api.minimaxi.com,模型 MiniMax-M3),只需填入 API Key。 Key 仅保存在本设备。直连要求模型接口允许跨域(CORS),默认接口已允许;不允许跨域的接口请走网关,亦可指向自建的 LiteLLM/Ollama 网关。',
  },
  backgroundHint: {
    en: 'Once an answer starts generating you can move between pages freely: the agent keeps writing in the background and tells you when it has finished. If the system cuts the connection while the app is in the background, the answer resumes from where it stopped when you return.',
    zh: '解读开始生成后可以自由切换页面,智能体会在后台继续输出,完成时有提示;若系统在后台掐断了连接,回到前台会自动从断点续写。',
  },
  schoolTitle: { en: 'Chart school', zh: '排盘流派' },
  schoolLabel: { en: 'Star placement and boundary rules', zh: '安星与分界体系' },
  presetZhongzhou: { en: 'Zhongzhou school (aligned with Wenmo Tianji)', zh: '中州派(文墨对齐)' },
  presetQuanshu: { en: 'Quanshu standard edition', zh: '全书通行版' },
  limitTitle: { en: 'Daily limit and access', zh: '防沉迷与权限' },
  unlockedText: { en: 'Research access is unlocked: you can cast any number of charts.', zh: '✓ 研究权限已解锁,排盘不限次。' },
  revoke: { en: 'Remove the unlock from this device', zh: '撤销本机解锁' },
  keyLabel: { en: 'Research access key', zh: '研究权限密钥' },
  keyPlaceholder: { en: '32-character hexadecimal key', zh: '32 位 16 进制密钥' },
  unlock: { en: 'Unlock', zh: '解锁' },
  backupTitle: { en: 'Data backup', zh: '数据备份' },
  exportAll: { en: 'Export all data (JSON)', zh: '导出全部数据(JSON)' },
  copyJson: { en: 'Copy backup JSON', zh: '复制备份 JSON' },
  mergeImport: { en: 'Merge in a backup', zh: '从备份合并导入' },
  replaceAll: { en: 'Replace everything with a backup', zh: '用备份整体替换' },
  backupContents: {
    en: 'A backup contains: local profiles, conversation history, model settings (including API keys, so keep the file safe), your channel and chart school choices, and research access.',
    zh: '备份包含:本地档案、对话历史、模型配置(含 API Key,请妥善保管文件)、通道与流派选择、研究权限。',
  },
  backupContentsTao: {
    en: 'A backup contains: local profiles, conversation history, your chart school choice, and research access.',
    zh: '备份包含:本地档案、对话历史、流派选择、研究权限。',
  },
  leftover: {
    en: 'This device still holds settings for a model of your own, API key included, from an earlier version or a backup. This site does not use them: it answers with TaoChronos’s default service. They stay in your backups until you remove them.',
    zh: '本设备还留有自带模型的配置(含 API Key),来自旧版本或导入的备份。本站不使用它们,只用 TaoChronos 的默认服务作答。在你删除之前,它们仍会包含在备份里。',
  },
  forget: { en: 'Remove them from this device', zh: '从本设备删除' },
  forgetApp: {
    en: 'Inside the app this removes them from ZiXi online only. A model key set up in the on-device copy stays in that copy until it is removed there.',
    zh: '在 App 里,这里删除的只是在线版中的这一份;本机副本里配置的模型 Key 仍留在本机副本里,要到那里删除',
  },
  forgotten: { en: 'Removed.', zh: '已删除。' },
  // the installed app (lib/app-enter.ts)
  appTitle: { en: 'This app', zh: '这个 App' },
  appHosted: {
    en: 'The app opens ZiXi online (zixi.impf.ai), so your account, the Tao-R1 service and the conversation history kept in your account work here as they do in a browser.',
    zh: 'App 打开的是紫析在线版(zixi.impf.ai),账号、Tao-R1 服务与账号里的对话历史在这里和浏览器里一样可用',
  },
  appCopy: {
    en: 'The package also carries a copy that needs no connection and no account. It opens by itself when ZiXi online cannot be opened. What you write there is brought over the next time ZiXi online opens, with two exceptions: an item changed on both sides keeps its online version here, and what you deleted online is not brought back. Model keys set up in earlier versions of the app stay in that copy.',
    zh: '安装包里另带一份不用联网、不用登录的本机副本,在线版打不开时会自动打开。在那里写下的内容,下次连上在线版时会带过来,两种情况除外:同一项内容两边都改过时,这里保留在线版的那一份;在线版里删掉的内容不会被带回来。旧版 App 里配置的模型 Key 留在本机副本里',
  },
  appLocal: {
    en: 'You are using the copy inside the app package: it needs no connection and no account, and keeps everything on this device. Account sign-in, the Tao-R1 service and the conversation history in your account are in ZiXi online. What is here is brought over when it opens, with two exceptions: an item also changed online keeps its online version there, and what was deleted online is not brought back. Nothing here is removed or changed by that.',
    zh: '现在用的是安装包里的本机副本:不用联网、不用登录,内容只存在这台设备上。账号登录、Tao-R1 服务与账号里的对话历史在紫析在线版里。连上在线版时,这里的内容会带过去,两种情况除外:同一项内容在线版里也改过时,在线版保留自己的那一份;在线版里删掉的内容不会被带回去。这里的内容不会因此被删除或改动',
  },
  appVersion: { en: 'Package version', zh: '安装包版本' },
  openCopy: { en: 'Open the on-device copy', zh: '打开本机副本' },
  goOnline: { en: 'Go online', zh: '连接在线版' },
  busyLeave: { en: 'An answer is being written: switch once it finishes.', zh: '解读正在生成,完成后再切换' },
  aboutTitle: { en: 'About', zh: '关于' },
  checkUpdates: { en: 'Check for updates: ', zh: '检查更新:' },
  apk: { en: 'Android package (APK)', zh: 'Android 安装包(APK)' },
  ipa: { en: 'iOS package (IPA)', zh: 'iOS 安装包(IPA)' },
  iosOverwrite: { en: ' · re-sign with the same Apple ID and install over the app; your data is kept', zh: ' · 用同一 Apple ID 重签覆盖安装,数据保留' },
  sameSignature: { en: ' · a build with the same signature installs over the app, and your data is kept', zh: ' · 同签名可直接覆盖安装,数据保留' },
  clearCache: { en: 'Clear the page cache and reload', zh: '清除页面缓存并重新载入' },
  clearCacheHint: {
    en: 'If you still see the old interface after an update (for example, the Chart page has no astrology chart), press this once. Profiles, conversations and settings are not affected.',
    zh: '升级后若仍看到旧界面(例如「星盘」页没有「星座盘」),点此一次即可;档案、对话与设置不受影响。',
  },
  disclaimer: {
    en: 'Chart readings are for cultural study and self-reflection only. They are not advice for medical, investment or other major decisions.',
    zh: '命理内容仅供文化研究与自我认知参考,不构成医疗/投资/重大决策建议。',
  },
} satisfies Record<string, Text>;

interface Props {
  preset: string;
  onPresetChange: (preset: string) => void;
  channel: Channel;
  onChannelChange: (channel: Channel) => void;
  /** 备份导入/恢复后,让应用重新读取本机数据(档案、通道、流派) */
  /** stored data was changed under the app; `fromBackup`: a backup file was put back (conversations among it) */
  onDataRestored: (fromBackup: boolean) => void;
  /** 有解读正在生成(此时不宜刷新页面启用新版本) */
  busy: boolean;
}

export function SettingsView({ preset, onPresetChange, channel, onChannelChange, onDataRestored, busy }: Props) {
  const lang = useLang();
  const t = (text: Text) => tr(lang, text);
  const history = useHistorySync();
  const historyOn = history.available && history.choice === 'on' && !history.otherAccount;
  // inside the installed app the platform is the package's, whether the page is the site's or the package's own
  const kind = appKind();
  const shell = appShell();
  const platform = shell?.platform ?? nativePlatform();
  const tao = useTaoAccount();
  // a copy served with TaoChronos's account service answers with its default service: no models to set up here
  const taoService = taoIsService(tao.state);
  const [providers, setProviders] = useState<[DirectProvider, DirectProvider]>(() => loadDirectProviders());
  const [key, setKey] = useState('');
  const [unlockMsg, setUnlockMsg] = useState<Text | null>(null);
  const [, force] = useState(0);

  const updateProvider = (i: 0 | 1, patch: Partial<DirectProvider>) => {
    const next: [DirectProvider, DirectProvider] = [...providers] as [DirectProvider, DirectProvider];
    next[i] = { ...next[i], ...patch };
    setProviders(next);
    saveDirectProviders(next);
  };

  const unlock = async () => {
    const ok = await tryUnlock(key);
    setUnlockMsg(ok ? T.unlocked : T.invalidKey);
    if (ok) setKey('');
    force((n) => n + 1);
  };

  // ---- 数据备份 / 恢复 ----
  const [backupMsg, setBackupMsg] = useState<Text | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const currentSummary = summarize(createBackup(localStorage));
  const backupName = () => `ziwei-backup-${localDateKey()}.json`;

  const exportBackup = async () => {
    const text = JSON.stringify(createBackup(localStorage, APP_VERSION), null, 2);
    const result = await saveTextFile(backupName(), text, 'application/json');
    if (result === 'shared') setBackupMsg(T.shared);
    else if (result === 'downloaded') setBackupMsg({ en: `Saved ${backupName()}`, zh: `已保存 ${backupName()}` });
    else setBackupMsg((await copyText(text)) ? T.copiedInstead : T.saveFailed);
  };

  const copyBackup = async () => {
    const ok = await copyText(JSON.stringify(createBackup(localStorage, APP_VERSION)));
    setBackupMsg(ok ? T.copied : T.copyFailed);
  };

  const importFile = async (file: File) => {
    try {
      const b = parseBackup(await file.text());
      const s = summarize(b);
      const exported = b.exportedAt.slice(0, 16).replace('T', ' ');
      const mode = window.confirm(
        getLang() === 'zh'
          ? `备份含:${summaryText('zh', s)}(导出于 ${exported}${b.appVersion ? `,版本 ${b.appVersion}` : ''})。\n\n` +
              `点「确定」= 合并到本机(按 id 去重,保留本机已有);\n点「取消」= 不导入。`
          : `This backup contains ${summaryText('en', s)} (exported ${exported}${b.appVersion ? `, version ${b.appVersion}` : ''}).\n\n` +
              `OK: merge it into this device (duplicates are matched by id, and what is already here is kept).\nCancel: do not import.`,
      )
        ? 'merge'
        : null;
      if (!mode) {
        setBackupMsg(T.importCancelled);
        return;
      }
      const after = restoreBackup(localStorage, b, mode);
      setBackupMsg({ en: `Merged. This device now holds ${summaryText('en', after)}.`, zh: `✓ 已合并:现有 ${summaryText('zh', after)}` });
      setProviders(loadDirectProviders());
      onDataRestored(true);
      force((n) => n + 1);
    } catch (error) {
      setBackupMsg({ en: `Import failed: ${(error as Error).message}`, zh: `导入失败:${(error as Error).message}` });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const replaceFromFile = async (file: File) => {
    try {
      const b = parseBackup(await file.text());
      const s = summarize(b);
      if (
        !window.confirm(
          getLang() === 'zh'
            ? `将用备份(${summaryText('zh', s)})整体替换本机全部${APP_NAME}数据,本机现有 ${summaryText('zh', currentSummary)} 会被清除。确定?`
            : `This replaces all ZiXi data on this device with the backup (${summaryText('en', s)}). What this device holds now (${summaryText('en', currentSummary)}) will be erased. Continue?`,
        )
      ) {
        setBackupMsg(T.cancelled);
        return;
      }
      restoreBackup(localStorage, b, 'replace');
      setBackupMsg(T.restored);
      setProviders(loadDirectProviders());
      onDataRestored(true);
      force((n) => n + 1);
    } catch (error) {
      setBackupMsg({ en: `Restore failed: ${(error as Error).message}`, zh: `恢复失败:${(error as Error).message}` });
    }
  };

  return (
    <div className="view-stack">
      {!taoService && (
        <div className="panel">
          <h2>{t(T.channelTitle)}</h2>
          <label className="settings-label">
            {t(T.defaultChannel)}
            <select value={channel} onChange={(e) => onChannelChange(e.target.value as Channel)}>
              <option value="directA">{t(T.direct)} · {providers[0].label}{t(T.defaultMark)}</option>
              <option value="directB">{t(T.direct)} · {providers[1].label}</option>
              <option value="compare">{t(T.compare)}</option>
              <option value="gateway">{t(T.gateway)}</option>
            </select>
          </label>
          {([0, 1] as const).map((i) => (
            <fieldset key={i} className="settings-fieldset">
              <legend>
                {t(T.model)}{i === 0 ? 'A' : 'B'} · {providers[i].label}
                <em className={providerReady(providers[i]) ? 'state ok' : 'state'}>
                  {providerReady(providers[i]) ? t(T.configured) : i === 0 ? t(T.needKey) : t(T.notConfigured)}
                </em>
              </legend>
              <div className="provider-grid">
                <label className="opt">
                  <span>{t(T.name)}</span>
                  <input
                    placeholder={t(T.namePlaceholder)}
                    value={providers[i].label}
                    maxLength={24}
                    onChange={(e) => updateProvider(i, { label: e.target.value })}
                  />
                </label>
                <label className="opt">
                  <span>{t(T.modelName)}</span>
                  <input
                    autoCapitalize="off" autoCorrect="off" spellCheck={false}
                    placeholder={t(T.modelPlaceholder)}
                    value={providers[i].model}
                    onChange={(e) => updateProvider(i, { model: e.target.value })}
                  />
                </label>
                <label className="opt wide">
                  <span>{t(T.baseUrl)}</span>
                  <input
                    inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false}
                    placeholder={t(T.baseUrlPlaceholder)}
                    value={providers[i].baseUrl}
                    onChange={(e) => updateProvider(i, { baseUrl: e.target.value })}
                  />
                </label>
                <label className="opt wide">
                  <span>{t(T.apiKey)}</span>
                  <input
                    type="password"
                    autoComplete="off"
                    placeholder="sk-…"
                    value={providers[i].apiKey}
                    onChange={(e) => updateProvider(i, { apiKey: e.target.value })}
                  />
                </label>
              </div>
              {i === 0 && (
                <button
                  type="button"
                  className="chip-btn long"
                  onClick={() => updateProvider(0, { ...DEFAULT_PROVIDERS[0], apiKey: providers[0].apiKey })}
                >
                  {t(T.restoreDefault)}
                </button>
              )}
            </fieldset>
          ))}
          <p className="hint">{t(T.channelHint)}</p>
          <p className="hint">{t(T.backgroundHint)}</p>
        </div>
      )}

      <div className="panel">
        <h2>{t(T.schoolTitle)}</h2>
        <label className="settings-label">
          {t(T.schoolLabel)}
          <select value={preset} onChange={(e) => onPresetChange(e.target.value)}>
            {Object.keys(PRESETS).map((k) => (
              <option key={k} value={k}>
                {k === 'wenmo-zhongzhou' ? t(T.presetZhongzhou) : t(T.presetQuanshu)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="panel">
        <h2>{t(T.limitTitle)}</h2>
        {isUnlocked() ? (
          <>
            <p className="settings-text">{t(T.unlockedText)}</p>
            <div className="btn-row">
              <button
                type="button"
                className="btn ghost"
                onClick={() => {
                  revokeUnlock();
                  force((n) => n + 1);
                }}
              >
                {t(T.revoke)}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="settings-text">
              {lang === 'zh'
                ? `每日限排 ${DAILY_LIMIT} 张盘(今日剩余 ${remainingToday()} 次)。研究机构/专业用户可输入 16 进制密钥解锁:`
                : `You can cast ${DAILY_LIMIT} charts a day (${remainingToday()} left today). Research institutions and professional users can enter a hexadecimal key to lift the limit:`}
            </p>
            <div className="settings-row">
              <input
                className="modal-input"
                type="password"
                aria-label={t(T.keyLabel)}
                autoComplete="off"
                placeholder={t(T.keyPlaceholder)}
                value={key}
                onChange={(e) => setKey(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && key.trim() && void unlock()}
              />
              <button type="button" className="btn primary" onClick={() => void unlock()} disabled={!key.trim()}>
                {t(T.unlock)}
              </button>
            </div>
            {unlockMsg && <p className="hint">{t(unlockMsg)}</p>}
          </>
        )}
      </div>

      <HistoryPanel />

      <div className="panel">
        <h2>{t(T.backupTitle)}</h2>
        <p className="settings-text">
          {lang === 'zh'
            ? `本机现有 ${summaryText('zh', currentSummary)}。${historyOn ? '对话同时保存在你的账户中,其余数据只存本设备' : '所有数据只存本设备'};升级 App(同签名覆盖安装)会自动保留, 换机、重装或以防万一时,请在此导出备份。`
            : `This device holds ${summaryText('en', currentSummary)}. ${historyOn ? 'Your conversations are also kept in your account; everything else is stored on this device only' : 'All data is stored on this device only'}. Updating the app (installing over it with the same signature) keeps it; before changing device or reinstalling, or simply to be safe, export a backup here.`}
        </p>
        <div className="btn-row">
          <button type="button" className="btn primary" onClick={() => void exportBackup()}>{t(T.exportAll)}</button>
          <button type="button" className="btn ghost" onClick={() => void copyBackup()}>{t(T.copyJson)}</button>
        </div>
        <div className="btn-row">
          <label className="btn ghost file-btn">
            {t(T.mergeImport)}
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void importFile(f);
              }}
            />
          </label>
          <label className="btn danger file-btn">
            {t(T.replaceAll)}
            <input
              type="file"
              accept="application/json,.json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void replaceFromFile(f);
                e.target.value = '';
              }}
            />
          </label>
        </div>
        {backupMsg && <p className="hint">{t(backupMsg)}</p>}
        <p className="hint">{t(taoService && !currentSummary.providersConfigured ? T.backupContentsTao : T.backupContents)}</p>
        {taoService && currentSummary.providersConfigured && (
          <>
            <p className="hint">{t(T.leftover)}</p>
            {kind === 'hosted' && <p className="hint">{t(T.forgetApp)}</p>}
            <div className="btn-row">
              <button
                type="button"
                className="btn ghost"
                onClick={() => {
                  forgetDirectProviders();
                  setProviders(loadDirectProviders());
                  onDataRestored(false);
                  setBackupMsg(T.forgotten);
                }}
              >
                {t(T.forget)}
              </button>
            </div>
          </>
        )}
      </div>

      <PwaPanel busy={busy} />

      {kind !== 'web' && (
        <div className="panel">
          <h2>{t(T.appTitle)}</h2>
          <p className="settings-text">{t(kind === 'hosted' ? T.appHosted : T.appLocal)}</p>
          {kind === 'hosted' && <p className="settings-text">{t(T.appCopy)}</p>}
          <div className="btn-row">
            <button type="button" className="btn ghost" disabled={busy} title={busy ? t(T.busyLeave) : undefined} onClick={kind === 'hosted' ? openLocalCopy : goOnline}>
              {t(kind === 'hosted' ? T.openCopy : T.goOnline)}
            </button>
          </div>
          <p className="hint">
            {t(T.appVersion)} {shell?.version ?? APP_VERSION}
            {shell ? ` · ${shell.platform === 'ios' ? 'iOS' : 'Android'}` : ''}
          </p>
        </div>
      )}

      <div className="panel">
        <h2>{t(T.aboutTitle)}</h2>
        <p className="settings-text">
          {lang === 'zh'
            ? `${APP_NAME} v${APP_VERSION} · ${APP_PUBLISHER}出品。 确定性排盘引擎(iztro 紫微 + lunar-typescript 八字 + astronomy-engine 星座)+ 可溯源知识库(${ALL_ENTRIES.length} 条,${ALL_PATTERNS.length} 格局)+ 全星曜亮度/星性体系。`
            : `ZiXi v${APP_VERSION} · by IMPF-AI (Institute of Medical-Philosophy Future AI). A deterministic chart engine (iztro for Zi Wei Dou Shu, lunar-typescript for BaZi, astronomy-engine for Western astrology), a traceable knowledge base (${ALL_ENTRIES.length} entries, ${ALL_PATTERNS.length} patterns), and the brightness and nature of every star.`}
        </p>
        <p className="settings-text">
          {lang === 'zh' ? (
            <>
              本版包含:紫微盘 · 八字盘 · <b>星座盘(西洋占星)</b>;智能体五种命理体系(紫微 / 八字 / 星座 / 紫微+八字 / 三系统互参);档案任意组合群盘;<b>后台生成</b>(切换页面不中断解读);<b>对话式智能体界面</b>(历史侧栏、居中对话流、一体化输入框)。
            </>
          ) : (
            <>
              This version includes: Zi Wei chart · BaZi chart · <b>astrology chart (Western astrology)</b>; five systems for the agent (Zi Wei / BaZi / astrology / Zi Wei + BaZi / all three cross-referenced); group charts from any combination of profiles; <b>background generation</b> (changing pages does not interrupt an answer); <b>a conversational agent interface</b> (history sidebar, centred conversation, one combined input box).
            </>
          )}
        </p>
        <p className="settings-text">
          {t(T.checkUpdates)}
          {platform !== 'ios' && (
            <a className="link" href={APK_URL} target="_blank" rel="noopener noreferrer">{t(T.apk)}</a>
          )}
          {platform === 'web' && ' · '}
          {platform !== 'android' && (
            <a className="link" href={IPA_URL} target="_blank" rel="noopener noreferrer">{t(T.ipa)}</a>
          )}
          <span className="hint inline">
            {platform === 'ios' ? t(T.iosOverwrite) : t(T.sameSignature)}
          </span>
        </p>
        <div className="btn-row">
          <button type="button" className="btn ghost" onClick={() => void hardReload()}>
            {t(T.clearCache)}
          </button>
        </div>
        <p className="hint">{t(T.clearCacheHint)}</p>
        <p className="hint">{t(T.disclaimer)}</p>
      </div>
    </div>
  );
}
