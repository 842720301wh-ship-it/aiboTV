import { computed, ref, watchPostEffect, onActivated, onDeactivated } from 'vue';

// Desktop catalog cards have uniform heights. Keep two spare rows on each side.
export function usePosterWindow(props) {
  const grid = ref();
  const active = ref(true);
  onDeactivated(() => { active.value = false; });
  onActivated(() => { active.value = true; });
  const range = ref(null);
  const columns = ref(1);
  const enabled = computed(() =>
    document.documentElement.classList.contains('desktop') &&
    ['首页', '发现'].includes(props.page) && props.items.length > 48
  );
  const visible = computed(() => {
    if (props.page === '继续观看') return props.items.slice(0, columns.value);
    if (!enabled.value) return props.items;
    const { start, end } = range.value || { start: 0, end: 48 };
    if (start >= props.items.length) return props.items.slice(0, 48);
    return props.items.slice(start, end);
  });
  watchPostEffect((cleanup) => {
    if (!active.value) return;
    const el = grid.value;
    if (el && props.page === '继续观看') {
      range.value = null;
      function updateColumns() {
        columns.value = getComputedStyle(el).gridTemplateColumns.split(' ').length;
      }
      updateColumns();
      const observer = new ResizeObserver(updateColumns);
      observer.observe(el);
      window.addEventListener('resize', updateColumns);
      cleanup(() => {
        observer.disconnect();
        window.removeEventListener('resize', updateColumns);
      });
      return;
    }
    const count = props.items.length;
    const card = el?.firstElementChild;
    if (!enabled.value || !card) {
      range.value = null;
      return;
    }
    let frame, previous;
    function measure() {
      frame = 0;
      if (!el.isConnected) return;
      const css = getComputedStyle(el);
      const height = el.firstElementChild?.getBoundingClientRect().height;
      if (!height) return;
      const cols = css.gridTemplateColumns.split(' ').length;
      const step = height + parseFloat(css.rowGap);
      const rows = Math.ceil(count / cols);
      const offset = -el.getBoundingClientRect().top;
      const first = Math.min(rows - 1, Math.max(0, Math.floor(offset / step) - 2));
      const last = Math.min(rows, Math.max(first + 1, Math.ceil((offset + innerHeight) / step) + 2));
      if (previous && previous.first === first && previous.last === last &&
          previous.cols === cols && previous.step === step) return;
      previous = { first, last, cols, step };
      range.value = {
        start: first * cols, end: last * cols,
        padding: { paddingTop: first * step + 'px', paddingBottom: (rows - last) * step + 'px' },
      };
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(measure);
    }
    measure();
    const observer = new ResizeObserver(schedule);
    observer.observe(el);
    observer.observe(el.closest('main') || el);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    cleanup(() => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    });
  });
  return { grid, visible, range };
}
