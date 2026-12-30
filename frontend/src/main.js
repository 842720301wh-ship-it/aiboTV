import { createApp } from 'vue';
import { OverlayScrollbars } from 'overlayscrollbars';
import 'overlayscrollbars/overlayscrollbars.css';
import 'element-plus/theme-chalk/dark/css-vars.css';
import 'element-plus/theme-chalk/el-overlay.css';
import 'element-plus/theme-chalk/el-message.css';
import 'element-plus/theme-chalk/base.css';
import { widgets } from './shared/widgets';
import App from './App.vue';
import './styles/index.css';
import { heartbeat } from '@/api';
import { mobile } from '@/shared/platform';
if (mobile) document.documentElement.classList.add('android');
const desktop = navigator.userAgent.includes('KanjubaDesktop');
if (desktop) {
  document.documentElement.classList.add('desktop');
  // Only the blank title bar can start a native window drag.
  document.addEventListener('mousedown', (event) => {
    if (!event.isTrusted || event.button !== 0 || document.fullscreenElement) return;
    const target = event.target;
    if (!target.closest('.top.wrap, .playback-title') ||
        target.closest('button, form, a, input, select, textarea, [role="button"]')) return;
    event.preventDefault();
    window.chrome?.webview?.postMessage(event.detail === 2 ? 'maximize' : 'drag-caption');
  });
}
// Capture non-bubbling scroll events, including those from teleported panels.
const scrollTimers = new WeakMap();
document.addEventListener('scroll', (event) => {
  const area = event.target === document ? document.scrollingElement : event.target;
  if (!(area instanceof Element)) return;
  if (!scrollTimers.has(area)) area.setAttribute('data-scrolling', '');
  clearTimeout(scrollTimers.get(area));
  scrollTimers.set(area, setTimeout(() => {
    area.removeAttribute('data-scrolling');
    scrollTimers.delete(area);
  }, 700));
}, { capture: true, passive: true });

createApp(App).use(widgets).mount('#app');
// Keep the document scrollbar out of the layout in WebView2 as well.
OverlayScrollbars(document.body, {
  scrollbars: {
    theme: 'os-theme-light page-scrollbar',
    autoHide: 'scroll',
    autoHideDelay: 700,
    pointers: ['mouse', 'pen'],
  },
});
if (location.port === '17628' && !mobile) {
  heartbeat();
  setInterval(heartbeat, 45000);
}
import { syncSources } from './features/catalog/config';
syncSources();
