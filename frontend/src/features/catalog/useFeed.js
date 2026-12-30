import { ref, watch, onActivated, onDeactivated } from 'vue';

export function useFeed({ page, loading, more, load, shown }) {
  const edge = ref();
  const pull = ref(0);
  const active = ref(true);
  let start;
  let inside = false;
  let consumed = false;
  let fills = 0;

  function requestPage() {
    if (!active.value || !inside || !edge.value?.isConnected ||
        loading.value || !more.value || document.querySelector('.player')) return;
    if (edge.value.getBoundingClientRect().top > innerHeight + 320) return;
    // Only short first screens may fill without another boundary crossing.
    if (consumed) {
      if (!shown.value.length || fills >= 2 ||
          document.documentElement.scrollHeight > innerHeight) return;
      fills++;
    }
    consumed = true;
    load();
  }

  onDeactivated(() => { active.value = false; });
  onActivated(() => { active.value = true; });
  watch(page, () => {
    consumed = false;
    fills = 0;
    pull.value = 0;
  });
  watch([active, edge], ([visible, target], _, cleanup) => {
    inside = false;
    if (!visible || !target) return;
    const observer = new IntersectionObserver((entries) => {
      if (!target.isConnected || edge.value !== target || !active.value) return;
      for (const entry of entries) {
        inside = entry.isIntersecting;
        if (!inside) {
          consumed = false;
          fills = 0;
        }
      }
      requestPage();
    }, { rootMargin: '0px 0px 320px' });
    observer.observe(target);
    cleanup(() => observer.disconnect());
  }, { flush: 'post' });
  watch([loading, more], ([busy, available]) => {
    if (busy && !available) {
      consumed = false;
      fills = 0;
    }
    if (!busy && available) requestPage();
  }, { flush: 'post' });

  function begin(e) {
    start =
      window.scrollY === 0 &&
      ['首页', '发现', '搜索', '起飞'].includes(page.value) &&
      !loading.value
        ? e.touches[0].clientY
        : null;
  }
  function move(e) {
    if (start != null && window.scrollY === 0)
      pull.value = Math.min(
        80,
        Math.max(0, (e.touches[0].clientY - start) * 0.55),
      );
  }
  function end() {
    if (pull.value >= 58) load(true);
    pull.value = 0;
    start = null;
  }
  return { edge, pull, begin, move, end };
}
