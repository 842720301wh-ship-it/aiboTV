<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { ChevronDown } from 'lucide-vue-next';
const props = defineProps(['label', 'options', 'modelValue']);
const emit = defineEmits(['update:modelValue']);
const open = ref(false),
  box = ref(),
  overflow = ref(false);
const items = computed(() => {
  const all = [{ value: '', name: '全部' }, ...props.options];
  if (!open.value && props.modelValue)
    all.sort(
      (a, b) =>
        Number(b.value === props.modelValue) -
        Number(a.value === props.modelValue),
    );
  return all;
});
function measure() {
  const el = box.value;
  if (!el?.firstElementChild) return;
  overflow.value =
    el.lastElementChild.offsetTop > el.firstElementChild.offsetTop;
}
const observer = new ResizeObserver(measure);
onMounted(() => {
  observer.observe(box.value);
  measure();
});
watch(items, measure, { flush: 'post' });
onBeforeUnmount(() => observer.disconnect());
</script>
<template>
  <div class="filter-row">
    <span>{{ label }}</span>
    <div class="choices" :class="{ open }" ref="box">
      <button
        v-for="opt in items"
        :key="opt.value"
        :class="{ on: modelValue === opt.value }"
        @click="emit('update:modelValue', opt.value)"
      >
        {{ opt.name }}
      </button>
    </div>
    <button
      v-if="open || overflow"
      class="fold"
      :aria-expanded="open"
      @click="open = !open"
    >
      {{ open ? '收起' : '展开' }}<ChevronDown />
    </button>
  </div>
</template>
<style scoped>
.filter-row {
  display: grid;
  grid-template-columns: 38px minmax(0, 1fr) 54px;
  gap: 5px;
  margin: 4px 0;
  align-items: start;
  font-size: 13px;
  --row: 29px;
}
span {
  color: #939fae;
  line-height: var(--row);
}
.choices {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  gap: 4px 6px;
  max-height: var(--row);
  overflow: hidden;
}
.choices.open {
  max-height: none;
}
button {
  height: var(--row);
  padding: 0 10px;
  border-radius: 7px;
  max-width: 100%;
  overflow: hidden;
  white-space: nowrap;
}
button.on {
  background: #42e6b120;
  color: var(--green);
}
.fold {
  padding: 0;
  color: #9da7b4;
  gap: 3px;
}
.fold svg {
  width: 14px;
}
.fold[aria-expanded='true'] svg {
  transform: rotate(180deg);
}
@media (max-width: 900px) {
  .filter-row {
    --row: 36px;
    grid-template-columns: 30px minmax(0, 1fr) 45px;
    font-size: 12px;
  }
  .choices {
    gap: 3px;
  }
  button {
    padding: 0 7px;
  }
}
</style>
