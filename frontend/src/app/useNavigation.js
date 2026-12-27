import { ref, watch, onUnmounted } from 'vue';
export function useNavigation() {
  const active = ref(null),
    drawer = ref(false),
    panel = ref('');
  function close() {
    history.back();
  }
  function open(x) {
    active.value = x;
    history.pushState({}, '', '#play');
  }
  function settings() {
    drawer.value = true;
    history.pushState({ settings: true }, '', '#settings');
  }
  function show(name) {
    if (!panel.value)
      history.pushState({ settings: true, panel: name }, '', '#about');
    else history.replaceState({ settings: true, panel: name }, '', '#about');
    panel.value = name;
  }
  const onBack = (event) => {
    if (event.state?.settings) {
      drawer.value = true;
      panel.value = event.state.panel || '';
      return;
    }
    panel.value = '';
    active.value = null;
    drawer.value = false;
  };
  watch(active, (x) => (document.body.style.overflow = x ? 'hidden' : ''));

  window.addEventListener('popstate', onBack);
  onUnmounted(() => window.removeEventListener('popstate', onBack));
  return { active, drawer, panel, open, close, settings, show };
}
