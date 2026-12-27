import { ref, computed, shallowRef } from 'vue';
import { checkUpdates } from '@/api';
import { mobile, arm32 } from '@/shared/platform';
import { compare, chooseAsset } from './release';

export const version = __APP_VERSION__;
export const busy = ref(false);
export const error = ref(false);
const result = shallowRef(null);
let pending;
export const release = computed(() => result.value?.release);
export const stale = computed(() => result.value?.stale);
export const route = computed(() => result.value?.route);
export const asset = computed(() =>
  chooseAsset(release.value?.assets, mobile, arm32),
);
export const checked = computed(() =>
  result.value?.checked
    ? new Date(result.value.checked).toLocaleTimeString('zh-CN', {
        hour12: false,
      })
    : '',
);
export const headline = computed(() => {
  if (busy.value) return '正在检查更新…';
  if (error.value) return '暂时无法检查更新';
  return release.value
    ? compare(release.value.tag_name, version)
    : '暂无正式发布';
});
export function check(force = false) {
  if (pending) return pending;
  busy.value = true;
  error.value = false;
  pending = checkUpdates(force)
    .then((data) => {
      result.value = data;
      return data;
    })
    .catch(() => {
      error.value = true;
    })
    .finally(() => {
      busy.value = false;
      pending = undefined;
    });
  return pending;
}
