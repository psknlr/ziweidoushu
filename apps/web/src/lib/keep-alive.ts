/**
 * 生成期间尽量让页面保持活跃(都是「尽力而为」,不支持的环境自动跳过):
 * - Web Lock:持有锁的后台标签页不会被浏览器冻结或丢弃;
 * - 屏幕常亮:避免手机自动熄屏后系统挂起页面、掐断连接。
 */
type Sentinel = { release(): Promise<void>; addEventListener(type: 'release', cb: () => void): void };

export function createKeepAlive(): { set(active: boolean): void } {
  let active = false;
  let releaseLock: (() => void) | null = null;
  let sentinel: Sentinel | null = null;

  const acquireWake = async () => {
    const wakeLock = (navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<Sentinel> } }).wakeLock;
    if (!active || sentinel || !wakeLock || document.visibilityState !== 'visible') return;
    try {
      const s = await wakeLock.request('screen');
      if (!active) {
        void s.release().catch(() => undefined);
        return;
      }
      sentinel = s;
      // 页面隐藏时系统会自动释放;回到前台再申请
      s.addEventListener('release', () => {
        if (sentinel === s) sentinel = null;
      });
    } catch {
      /* 省电模式或无权限:忽略 */
    }
  };
  const onVisibility = () => void acquireWake();

  return {
    set(next: boolean) {
      if (next === active || typeof navigator === 'undefined' || typeof document === 'undefined') return;
      active = next;
      if (next) {
        const locks = (navigator as Navigator & { locks?: LockManager }).locks;
        void locks
          ?.request('ziwei-generating', () => new Promise<void>((resolve) => (releaseLock = resolve)))
          .catch(() => undefined);
        document.addEventListener('visibilitychange', onVisibility);
        void acquireWake();
      } else {
        releaseLock?.();
        releaseLock = null;
        document.removeEventListener('visibilitychange', onVisibility);
        const s = sentinel;
        sentinel = null;
        void s?.release().catch(() => undefined);
      }
    },
  };
}
