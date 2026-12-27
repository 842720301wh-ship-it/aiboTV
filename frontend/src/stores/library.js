import { stored } from '@/shared/storage';
export const keyOf = (x) => (x.src || '金鹰') + '-' + x.id;
export const records = stored('records', []);
export const saved = stored('saved', []);
export const isSaved = (x) => saved.value.some((y) => keyOf(x) === keyOf(y));
export function toggle(x) {
  if (isSaved(x))
    saved.value = saved.value.filter((y) => keyOf(x) !== keyOf(y));
  else saved.value = [x, ...saved.value];
}

export function removeRecord(item) {
  records.value = records.value.filter((x) => keyOf(x) !== keyOf(item));
}
export function clearRecords() {
  records.value = [];
}
