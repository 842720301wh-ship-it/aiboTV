import { same } from '@/features/catalog/identity';
import { stored } from '@/shared/storage';
export const keyOf = (x) => (x.src || '金鹰') + '-' + x.id;
export const records = stored('records', []);
export const saved = stored('saved', []);
export const isSaved = (x) => saved.value.some((y) => same(x, y));
export function toggle(x) {
  if (isSaved(x)) saved.value = saved.value.filter((y) => !same(x, y));
  else saved.value = [{ ...x, localKey: undefined }, ...saved.value];
}

export function removeRecord(item) {
  records.value = records.value.filter((x) => !same(x, item));
}
export function clearRecords() {
  records.value = [];
}
