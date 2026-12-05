/** 全局轻提示容器(固定在底部,移动端避开底部导航与安全区) */
import { dismissToast, useToasts } from '../lib/toast.js';

export function Toaster() {
  const items = useToasts();
  return (
    <div className="toaster" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`toast-item ${t.tone}`}>
          <span className="toast-text">{t.message}</span>
          {t.action && (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                t.action!.run();
                dismissToast(t.id);
              }}
            >
              {t.action.label}
            </button>
          )}
          <button type="button" className="toast-close" aria-label="关闭提示" onClick={() => dismissToast(t.id)}>
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
