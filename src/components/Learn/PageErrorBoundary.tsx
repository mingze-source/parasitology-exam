import React, { Component } from 'react';
import { AlertCircle, RotateCw } from 'lucide-react';
import { PageLoadError } from '../../lib/lazyPage';

/** Keeps one broken page from taking down the whole site. Resets when the path changes. */
type P = { resetKey: string; children: React.ReactNode };
type S = { error: Error | null };
export class PageErrorBoundary extends Component<P, S> {
  declare props: Readonly<P>;
  declare setState: Component<P, S>['setState'];
  state: S = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: React.ErrorInfo) { console.error('[learn] page crashed', error, info.componentStack); }
  componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }
  render() {
    if (!this.state.error) return this.props.children;
    const notLoaded = this.state.error instanceof PageLoadError;
    return (
      <div role="alert" className="max-w-lg mx-auto card p-6 text-center my-10">
        <AlertCircle size={28} className="mx-auto text-rose-500" />
        <p className="mt-3 font-bold text-ink">{notLoaded ? '這一頁沒有下載成功。' : '這一頁出了點問題，沒辦法顯示。'}</p>
        <p className="mt-1 text-[13px] text-slate-500">{notLoaded ? '可能是網站剛更新，或網路不穩。重新載入後就會是最新的版本。' : '可以先看別頁；若一直發生，請用「回報」告訴管理員是哪一頁。'}</p>
        <button onClick={() => notLoaded ? window.location.reload() : this.setState({ error: null })} className="btn btn-secondary h-10 mt-4"><RotateCw size={16} />{notLoaded ? '重新載入' : '重新顯示'}</button>
      </div>
    );
  }
}
