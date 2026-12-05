/**
 * 错误边界:任何渲染异常都落到这里,而不是整页白屏。
 * 数据都在本机 localStorage,重新载入即可恢复;同时给出错误摘要便于反馈。
 */
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}
interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[ziwei] render error', error, info.componentStack);
  }

  override render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="crash">
        <div className="panel crash-card">
          <h2>页面出了点问题</h2>
          <p className="settings-text">界面渲染时发生异常。档案、对话与设置都保存在本机,不会丢失;重新载入即可继续使用。</p>
          <pre className="crash-detail">{error.message}</pre>
          <div className="btn-row">
            <button type="button" className="btn primary" onClick={() => location.reload()}>
              重新载入
            </button>
            <button type="button" className="btn ghost" onClick={() => this.setState({ error: null })}>
              尝试继续
            </button>
          </div>
        </div>
      </div>
    );
  }
}
