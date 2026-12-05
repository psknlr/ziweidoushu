/**
 * PWA 的纯函数:安装方式判断、主屏幕快捷方式的入口解析、Service Worker 预缓存清单。
 */
import { describe, expect, test } from 'vitest';
import { detectInstallPlatform, parseLaunchView } from '../src/lib/pwa.js';
import { precacheList, renderServiceWorker } from '../src/lib/sw-precache.js';

const UA = {
  iphoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  iphoneChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.6478.54 Mobile/15E148 Safari/604.1',
  iphoneWeChat:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.49(0x18003137) NetType/WIFI Language/zh_CN',
  ipadDesktopUa: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  androidChrome: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  androidWebView:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/UQ1A.240205.004; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36',
  androidWeChat:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/UQ1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/116.0.0.0 Mobile Safari/537.36 MicroMessenger/8.0.47.2560(0x28002F35) WeChat/arm64 Weixin NetType/WIFI Language/zh_CN ABI/arm64',
  windowsEdge:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0',
};

describe('detectInstallPlatform', () => {
  test('iPhone 上的 Safari 与其他浏览器分开(只有 Safari 的菜单里一定有「添加到主屏幕」)', () => {
    expect(detectInstallPlatform(UA.iphoneSafari, 5)).toBe('ios-safari');
    expect(detectInstallPlatform(UA.iphoneChrome, 5)).toBe('ios-browser');
  });

  test('iPad 默认发桌面版 UA:靠触点数识别,真正的 Mac 仍是桌面', () => {
    expect(detectInstallPlatform(UA.ipadDesktopUa, 5)).toBe('ios-safari');
    expect(detectInstallPlatform(UA.ipadDesktopUa, 0)).toBe('desktop');
  });

  test('App 内置浏览器优先于系统判断:这里装不了,要先换到系统浏览器', () => {
    expect(detectInstallPlatform(UA.iphoneWeChat, 5)).toBe('in-app');
    expect(detectInstallPlatform(UA.androidWeChat, 5)).toBe('in-app');
    expect(detectInstallPlatform(UA.androidWebView, 5)).toBe('in-app');
  });

  test('安卓浏览器与桌面浏览器', () => {
    expect(detectInstallPlatform(UA.androidChrome, 5)).toBe('android');
    expect(detectInstallPlatform(UA.windowsEdge)).toBe('desktop');
    expect(detectInstallPlatform('')).toBe('desktop');
  });
});

describe('parseLaunchView', () => {
  test('识别快捷方式带的 ?view=', () => {
    expect(parseLaunchView('https://example.org/app/?view=chat')).toBe('chat');
    expect(parseLaunchView('https://example.org/app/?view=nourish#top')).toBe('nourish');
    expect(parseLaunchView('./?view=today')).toBe('today');
    expect(parseLaunchView('./?view=discover')).toBe('discover');
    expect(parseLaunchView('./?view=you')).toBe('you');
  });

  test('旧版本装进系统的快捷方式仍然打开对应的新页面', () => {
    expect(parseLaunchView('https://example.org/app/?view=agent')).toBe('chat');
    expect(parseLaunchView('https://example.org/app/?view=profile#top')).toBe('discover');
    expect(parseLaunchView('./?view=chart')).toBe('discover');
    expect(parseLaunchView('./?view=settings')).toBe('you');
    expect(parseLaunchView('./?view=constructor')).toBeNull();
  });

  test('没有参数或参数不在白名单里时不改变入口', () => {
    expect(parseLaunchView('https://example.org/app/')).toBeNull();
    expect(parseLaunchView('https://example.org/app/?view=admin')).toBeNull();
    expect(parseLaunchView('https://example.org/app/?view=')).toBeNull();
    expect(parseLaunchView('')).toBeNull();
  });
});

describe('precacheList', () => {
  const dist = [
    'sw.js',
    'manifest.webmanifest',
    'assets/index-B2c3.js',
    'index.html',
    'assets/index-A1b2.css',
    'assets/index-B2c3.js.map',
    'favicon.png',
    'icon-192.png',
    'icon-512.png',
    'icon-maskable-512.png',
    'apple-touch-icon.png',
    'screenshots/phone-chart.jpg',
    '.DS_Store',
    'assets/.vite/manifest.json',
  ];

  test('只收应用外壳:入口页、带哈希的脚本样式、manifest 与页面内用到的小图标', () => {
    expect(precacheList(dist)).toEqual([
      'index.html',
      'assets/index-A1b2.css',
      'assets/index-B2c3.js',
      'favicon.png',
      'icon-192.png',
      'manifest.webmanifest',
    ]);
  });

  test('不收 sw.js 自身、source map、隐藏文件,以及只在安装时由系统读取的大图标与截图', () => {
    const list = precacheList(dist);
    for (const skipped of ['sw.js', 'assets/index-B2c3.js.map', 'icon-512.png', 'screenshots/phone-chart.jpg', '.DS_Store', 'assets/.vite/manifest.json']) {
      expect(list).not.toContain(skipped);
    }
  });

  test('路径写法(Windows 分隔符、./ 前缀)与输入顺序不影响结果', () => {
    const messy = ['assets\\index-B2c3.js', './index.html', '/favicon.png', 'assets/index-A1b2.css', 'manifest.webmanifest', 'icon-192.png'];
    expect(precacheList(messy)).toEqual(precacheList(dist));
    expect(precacheList([...dist].reverse())).toEqual(precacheList(dist));
  });
});

describe('renderServiceWorker', () => {
  const template = "const BUILD_ID = '__BUILD_ID__';\nconst CACHE = `ziwei-${BUILD_ID}`;\nconst PRECACHE = /*__PRECACHE__*/ [];\n";

  test('写入构建号与清单', () => {
    const out = renderServiceWorker(template, '0.4.0-abc', ['index.html', 'assets/a.js', 'sw.js']);
    expect(out).toContain("const BUILD_ID = '0.4.0-abc';");
    expect(out).toContain('const PRECACHE = ["index.html","assets/a.js"];');
    expect(out).not.toContain('__BUILD_ID__');
    expect(out).not.toContain('__PRECACHE__');
  });

  test('构建号不同 → 文件内容不同(浏览器靠这一点发现新版本)', () => {
    const files = ['index.html', 'assets/a.js'];
    expect(renderServiceWorker(template, 'v1', files)).not.toBe(renderServiceWorker(template, 'v2', files));
  });

  test('模板缺少占位符时构建失败,而不是发布一个不会缓存的 Service Worker', () => {
    expect(() => renderServiceWorker('const PRECACHE = [];', 'v1', [])).toThrow(/占位符/);
    expect(() => renderServiceWorker("const BUILD_ID = '__BUILD_ID__';", 'v1', [])).toThrow(/占位符/);
  });
});
