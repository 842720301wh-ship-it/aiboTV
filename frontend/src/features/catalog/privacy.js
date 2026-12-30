import { ref } from 'vue';

const key = 'kanjuba.r18';
const maskKey = 'kanjuba.r18.mask';
export const masked = ref(localStorage.getItem(maskKey) === 'yes');
export function setMasked(value) {
  if (value) localStorage.setItem(maskKey, 'yes');
  else localStorage.removeItem(maskKey);
  masked.value = value;
}
export const r18 = ref(localStorage.getItem(key) === 'yes');
export function setR18(value) {
  if (value) localStorage.setItem(key, 'yes');
  else localStorage.removeItem(key);
  r18.value = value;
}
window.addEventListener('storage', e => {
  if (e.key === maskKey || e.key === null) masked.value = e.newValue === 'yes';
  if (e.key === key || e.key === null) r18.value = e.newValue === 'yes';
});
