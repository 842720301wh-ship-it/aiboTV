import { createApp } from 'vue';
import 'element-plus/theme-chalk/dark/css-vars.css';
import 'element-plus/theme-chalk/el-drawer.css';
import 'element-plus/theme-chalk/el-overlay.css';
import 'element-plus/theme-chalk/el-message.css';
import 'element-plus/theme-chalk/base.css';
import App from './App.vue';
import './styles/index.css';
import { heartbeat } from '@/api';
import { mobile } from '@/shared/platform';
if (mobile) document.documentElement.classList.add('android');
if (navigator.userAgent.includes('KanjubaDesktop')) document.documentElement.classList.add('desktop');
createApp(App).mount('#app');
if (location.port === '17628' && !mobile) {
  heartbeat();
  setInterval(heartbeat, 45000);
}
