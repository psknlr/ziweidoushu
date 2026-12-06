/**
 * The TaoChronos account card under You: who is signed in, signing in (password, email code, passkey, recovery
 * code) and signing out. Accounts are TaoChronos's own; ZiXi neither creates nor stores them. On a copy served
 * with the account service, signing in is all there is to set up: ZiXi answers with TaoChronos's default
 * service. Where there is no account service (GitHub Pages, the installed apps) the card says so and steps aside.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { appKind, goOnline } from '../lib/app-enter.js';
import { tr, useLang, type Text } from '../lib/i18n.js';
import {
  TAO_LABEL,
  TAO_SITE,
  loadTaoConfig,
  passkeysWork,
  probeTao,
  taoPasskeySignIn,
  taoPasswordSignIn,
  taoResendCode,
  taoSaid,
  taoHere,
  taoSecondStep,
  taoSignOut,
  taoStartCode,
  taoVerifyCode,
  turnstileSaid,
  turnstileWidget,
  useTaoAccount,
  type TaoAnswer,
  type TurnstileWidget,
} from '../lib/taochronos.js';
import { toast } from '../lib/toast.js';

const T = {
  title: { en: 'Account', zh: '账户' },
  checking: { en: 'Checking the account service…', zh: '正在连接账户服务…' },
  noneTitle: { en: 'No accounts on this copy of ZiXi', zh: '这一份紫析没有账户功能' },
  noneBody: {
    en: 'TaoChronos accounts and its model are available at zixi.impf.ai. Here ZiXi works with a model of your own, set up under Settings below. Your data stays on this device either way.',
    zh: 'TaoChronos 账户及其模型在 zixi.impf.ai 可用。在这里,紫析使用你自己配置的模型(见下方「设置」)。无论哪种方式,数据都只保存在本设备。',
  },
  openSite: { en: 'Open zixi.impf.ai', zh: '打开 zixi.impf.ai' },
  goOnline: { en: 'Go online', zh: '连接在线版' },
  downTitle: { en: 'The account service is not connected to this site yet', zh: '账户服务还没有接到本站' },
  downBody: {
    en: `ZiXi answers with ${TAO_LABEL} here, and that needs a TaoChronos account. Until the site's owner connects the account service, nobody can sign in, and chat and chart readings cannot answer. Everything else works, and your data stays on this device.`,
    zh: `紫析在这里使用 ${TAO_LABEL} 作答,需要 TaoChronos 账户。站点管理员接通账户服务之前,这里无法登录,对话与命盘解读也无法作答。其他功能照常可用,数据只保存在本设备。`,
  },
  signedIn: { en: 'Signed in with your TaoChronos account', zh: '已用 TaoChronos 账户登录' },
  usingTao: { en: `ZiXi answers with ${TAO_LABEL}. There is nothing to set up.`, zh: `紫析使用 ${TAO_LABEL} 作答,无需任何设置。` },
  manage: { en: 'Manage account', zh: '管理账户' },
  signOut: { en: 'Sign out', zh: '退出登录' },
  signedOut: { en: 'Signed out.', zh: '已退出登录。' },
  lead: {
    en: `ZiXi answers with ${TAO_LABEL}. Sign in with your TaoChronos account (the same one as chat.impf.ai): there is no key to enter and nothing else to set up.`,
    zh: `紫析使用 ${TAO_LABEL} 作答。用 TaoChronos 账户登录即可(与 chat.impf.ai 相同),无需 API Key,也无需其他设置。`,
  },
  email: { en: 'Email', zh: '邮箱' },
  password: { en: 'Password', zh: '密码' },
  signIn: { en: 'Sign in', zh: '登录' },
  withCode: { en: 'Email me a code instead', zh: '改用邮箱验证码' },
  withPassword: { en: 'Use a password instead', zh: '改用密码登录' },
  withPasskey: { en: 'Sign in with a passkey', zh: '用通行密钥登录' },
  sendCode: { en: 'Send code', zh: '发送验证码' },
  codeLead: { en: 'If this address has an account, a code is on its way (valid for 10 minutes).', zh: '如果这个邮箱有账户,验证码已发出(10 分钟内有效)。' },
  code: { en: 'Code', zh: '验证码' },
  confirm: { en: 'Confirm', zh: '确认' },
  resend: { en: 'Send again', zh: '重新发送' },
  resent: { en: 'Sent again: use the newest email.', zh: '已重新发送,请使用最新的一封。' },
  back: { en: 'Back', zh: '返回' },
  recoveryLead: { en: 'This account is protected by a passkey. Sign in with the passkey, or enter one of your recovery codes.', zh: '这个账户由通行密钥保护。请用通行密钥登录,或输入一个恢复码。' },
  recoveryLeadApp: { en: 'This account is protected by a passkey, and passkeys cannot be used inside the app. Enter one of your recovery codes to sign in here.', zh: '这个账户由通行密钥保护,而 App 内无法使用通行密钥。请输入一个恢复码在这里登录。' },
  recovery: { en: 'Recovery code', zh: '恢复码' },
  enroll: {
    en: 'This account still needs a password or passkey. Finish setting it up at chat.impf.ai, then sign in here.',
    zh: '这个账户还没有设置密码或通行密钥。请先到 chat.impf.ai 完成设置,再回到这里登录。',
  },
  create: { en: 'New here? Create an account at chat.impf.ai', zh: '还没有账户?到 chat.impf.ai 注册' },
  needCheck: { en: 'Please complete the human check first.', zh: '请先完成人机验证。' },
  checkBroken: { en: 'The human check could not be loaded. Check your connection or content blocker and reload.', zh: '人机验证加载失败,请检查网络或内容拦截后刷新。' },
  trouble: { en: 'The account service did not answer just now. You can try again.', zh: '账户服务刚才没有响应,可以稍后再试。' },
  welcome: { en: 'Signed in.', zh: '登录成功。' },
  privacy: {
    en: 'What signing in does: your questions, with the context ZiXi attaches to answer them (for example your nutrition targets or a chart summary), go to TaoChronos’s model relay. ZiXi sends nothing else there, and never submits conversations to TaoChronos’s research records. Signed in, you can also keep your conversation history in your account on ZiXi’s own server, so it follows you to your other devices: you are asked with your first question, and you can opt out then or later under Settings. Your profile, food log, memory and charts stay on this device.',
    zh: '登录意味着什么:你的提问,连同紫析为作答附上的背景(例如营养目标或命盘摘要),会发送到 TaoChronos 的模型中转服务。除此之外紫析不向那里发送任何内容,也不会把对话提交到 TaoChronos 的研究记录。登录后,你还可以把对话历史保存到紫析自己服务器上你的账户中,让它在你的其他设备上同样可见:提出第一个问题时会询问你,届时或之后都可以在「设置」中选择不上传。你的档案、饮食记录、记忆与命盘都只保存在本设备。',
  },
} satisfies Record<string, Text>;

type Step = 'form' | 'code' | 'second' | 'enroll';

export function TaoAccountPanel() {
  const lang = useLang();
  const t = (text: Text) => tr(lang, text);
  const tao = useTaoAccount();

  const [method, setMethod] = useState<'password' | 'code'>('password');
  const [step, setStep] = useState<Step>('form');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [recovery, setRecovery] = useState('');
  const [flow, setFlow] = useState('');
  const [grant, setGrant] = useState('');
  const [resendAt, setResendAt] = useState(0);
  const [clock, setClock] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: 'bad' | 'ok' } | null>(null);

  const boxRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<TurnstileWidget | null>(null);
  /** what was last said about a failed human check, to take it back when the check passes */
  const checkSaidRef = useRef('');
  const needsCheck = tao.state === 'out' && step === 'form';
  const siteKey = tao.config?.turnstile ?? null;

  useEffect(() => {
    if (tao.state === 'out' && !tao.config) void loadTaoConfig();
  }, [tao.state, tao.config]);

  // the human check belongs to one step: a new one is drawn whenever the step or the method changes
  useEffect(() => {
    const box = boxRef.current;
    if (!needsCheck || !box || !tao.config) return;
    let gone = false;
    box.replaceChildren();
    widgetRef.current = null;
    checkSaidRef.current = '';
    // what the widget cannot do (a hostname its list does not have, a wrong clock…) is said in words under the form,
    // and taken back when a later try passes
    const ears = {
      failed: (code: string) => {
        if (gone) return;
        checkSaidRef.current = turnstileSaid(code, lang);
        setMessage({ text: checkSaidRef.current, tone: 'bad' });
      },
      passed: () => {
        if (gone) return;
        const said = checkSaidRef.current;
        checkSaidRef.current = '';
        if (said) setMessage((now) => (now?.text === said ? null : now));
      },
    };
    void turnstileWidget(box, method === 'password' ? 'password' : 'signin', lang, ears).then((widget) => {
      if (gone) return;
      widgetRef.current = widget;
      if (!widget.available) setMessage({ text: tr(lang, T.checkBroken), tone: 'bad' });
    });
    return () => {
      gone = true;
      widgetRef.current = null;
    };
  }, [needsCheck, method, lang, tao.config, siteKey]);

  // the countdown on "send again"
  useEffect(() => {
    if (step !== 'code' || resendAt <= Date.now()) return;
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [step, resendAt]);

  const refuse = (r: TaoAnswer) => {
    setMessage({ text: taoSaid(r, lang), tone: 'bad' });
    widgetRef.current?.reset();
  };

  const finish = async () => {
    setPassword('');
    setCode('');
    setRecovery('');
    setStep('form');
    setMessage(null);
    const state = await probeTao();
    if (state === 'in') toast(t(T.welcome), { tone: 'success' });
  };

  /** What an accepted step leads to: a second step, an unfinished account, or a session. */
  const proceed = async (r: TaoAnswer) => {
    if (r.next === 'second' && typeof r.grant === 'string') {
      setGrant(r.grant);
      setMessage(null);
      setStep('second');
    } else if (r.next === 'enroll') {
      setMessage(null);
      setStep('enroll');
    } else await finish();
  };

  const token = (): string | null => {
    if (!siteKey) return '';
    const widget = widgetRef.current;
    const value = widget?.token() ?? '';
    if (!value) {
      const code = widget?.problem() ?? '';
      setMessage({ text: widget && !widget.available ? t(T.checkBroken) : code ? turnstileSaid(code === 'unknown' ? '' : code, lang) : t(T.needCheck), tone: 'bad' });
      return null;
    }
    return value;
  };

  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  };

  const submitForm = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const check = token();
      if (check === null) return;
      if (method === 'password') {
        const r = await taoPasswordSignIn(email.trim(), password, check);
        if (!r.ok) return refuse(r);
        await proceed(r);
      } else {
        const r = await taoStartCode(email.trim(), check, lang);
        if (!r.ok || typeof r.flow !== 'string') return refuse(r);
        setFlow(r.flow);
        setResendAt(Number(r.resend) || Date.now() + 60_000);
        setClock(Date.now());
        setCode('');
        setMessage(null);
        setStep('code');
      }
    });
  };

  const submitCode = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const r = await taoVerifyCode(flow, code.trim());
      if (!r.ok) return refuse(r);
      await proceed(r);
    });
  };

  const resend = () =>
    void run(async () => {
      const r = await taoResendCode(flow);
      if (!r.ok) return refuse(r);
      setResendAt(Number(r.resend) || Date.now() + 60_000);
      setClock(Date.now());
      setMessage({ text: t(T.resent), tone: 'ok' });
    });

  const submitRecovery = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const r = await taoSecondStep(grant, recovery.trim());
      if (!r.ok) return refuse(r);
      await finish();
    });
  };

  const passkey = () =>
    void run(async () => {
      const r = await taoPasskeySignIn();
      if (!r.ok) {
        if (r.error !== 'cancelled') refuse(r);
        return;
      }
      await finish();
    });

  const backToForm = () => {
    setStep('form');
    setMessage(null);
  };

  const notice = message && (
    <p className={`z-note ${message.tone}`} role={message.tone === 'bad' ? 'alert' : 'status'}>
      {message.text}
    </p>
  );
  const wait = Math.max(0, Math.ceil((resendAt - clock) / 1000));

  let body;
  if (tao.state === 'unknown') {
    body = <p className="z-note">{t(T.checking)}</p>;
  } else if (tao.state === 'none' && taoHere()) {
    body = (
      <p className="z-note bad" role="alert">
        <b>{t(T.downTitle)}.</b> {t(T.downBody)}
      </p>
    );
  } else if (tao.state === 'none') {
    body = (
      <>
        <p className="z-sub">
          <b>{t(T.noneTitle)}.</b> {t(T.noneBody)}
        </p>
        <div className="z-row">
          {appKind() === 'local' ? (
            // the copy inside the installed app: the site opens in the app, and what was written here goes with it
            <button type="button" className="btn ghost" onClick={goOnline}>
              {t(T.goOnline)}
            </button>
          ) : (
            <a className="btn ghost" href="https://zixi.impf.ai/" target="_blank" rel="noreferrer noopener">
              {t(T.openSite)}
            </a>
          )}
        </div>
      </>
    );
  } else if (tao.state === 'in' && tao.me) {
    body = (
      <>
        <div className="account-who">
          <span className="account-avatar" aria-hidden="true">
            {tao.me.address.slice(0, 1)}
          </span>
          <div className="z-grow">
            <b>{tao.me.address}</b>
            <span>{t(T.signedIn)}</span>
          </div>
        </div>
        <p className="z-sub">{t(T.usingTao)}</p>
        <div className="z-row">
          <a className="btn ghost" href={TAO_SITE} target="_blank" rel="noreferrer noopener">
            {t(T.manage)}
          </a>
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await taoSignOut();
                toast(t(T.signedOut));
              })
            }
          >
            {t(T.signOut)}
          </button>
        </div>
      </>
    );
  } else if (step === 'code') {
    body = (
      <form className="signin-form" onSubmit={submitCode}>
        <p className="z-sub">{t(T.codeLead)}</p>
        <label>
          {t(T.code)}
          <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" autoCapitalize="off" spellCheck={false} maxLength={12} required autoFocus />
        </label>
        <div className="z-row">
          <button type="submit" className="btn primary" disabled={busy || !code.trim()}>
            {t(T.confirm)}
          </button>
          <button type="button" className="btn" disabled={busy || wait > 0} onClick={resend}>
            {wait > 0 ? `${t(T.resend)} (${wait}s)` : t(T.resend)}
          </button>
          <button type="button" className="btn" disabled={busy} onClick={backToForm}>
            {t(T.back)}
          </button>
        </div>
        {notice}
      </form>
    );
  } else if (step === 'second') {
    body = (
      <form className="signin-form" onSubmit={submitRecovery}>
        <p className="z-sub">{t(appKind() === 'web' ? T.recoveryLead : T.recoveryLeadApp)}</p>
        {passkeysWork() && (
          <div className="z-row">
            <button type="button" className="btn ghost" disabled={busy} onClick={passkey}>
              {t(T.withPasskey)}
            </button>
          </div>
        )}
        <label>
          {t(T.recovery)}
          <input value={recovery} onChange={(e) => setRecovery(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={64} required />
        </label>
        <div className="z-row">
          <button type="submit" className="btn primary" disabled={busy || !recovery.trim()}>
            {t(T.confirm)}
          </button>
          <button type="button" className="btn" disabled={busy} onClick={backToForm}>
            {t(T.back)}
          </button>
        </div>
        {notice}
      </form>
    );
  } else if (step === 'enroll') {
    body = (
      <>
        <p className="z-sub">{t(T.enroll)}</p>
        <div className="z-row">
          <a className="btn primary" href={TAO_SITE} target="_blank" rel="noreferrer noopener">
            chat.impf.ai
          </a>
          <button type="button" className="btn" onClick={backToForm}>
            {t(T.back)}
          </button>
        </div>
      </>
    );
  } else {
    body = (
      <form className="signin-form" onSubmit={submitForm}>
        <p className="z-sub">{t(T.lead)}</p>
        {tao.trouble && <p className="z-note bad">{t(T.trouble)}</p>}
        <label>
          {t(T.email)}
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" autoCapitalize="off" spellCheck={false} maxLength={254} required />
        </label>
        {method === 'password' && (
          <label>
            {t(T.password)}
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" maxLength={256} required />
          </label>
        )}
        <div className="turnstile-box" ref={boxRef} />
        <div className="z-row">
          <button type="submit" className="btn primary" disabled={busy || !email.trim() || (method === 'password' && !password)}>
            {method === 'password' ? t(T.signIn) : t(T.sendCode)}
          </button>
          {passkeysWork() && (
            <button type="button" className="btn ghost" disabled={busy} onClick={passkey}>
              {t(T.withPasskey)}
            </button>
          )}
        </div>
        {notice}
        <div className="signin-alt">
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              setMethod(method === 'password' ? 'code' : 'password');
              setMessage(null);
            }}
          >
            {method === 'password' ? t(T.withCode) : t(T.withPassword)}
          </button>
          <a className="link" href={TAO_SITE} target="_blank" rel="noreferrer noopener">
            {t(T.create)}
          </a>
        </div>
      </form>
    );
  }

  return (
    <section className="panel account-card">
      <h2>{t(T.title)} · TaoChronos</h2>
      {body}
      {tao.state !== 'none' && tao.state !== 'unknown' && <p className="z-note">{t(T.privacy)}</p>}
    </section>
  );
}
