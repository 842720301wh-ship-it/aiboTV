import { computed, ref, watch, onActivated, onDeactivated, onBeforeUnmount } from 'vue';
import { channelHost } from './channel';
import { art } from './flight';
import { masked } from './privacy';
import { clock } from '@/shared/time';

export function useChannel(enabled) {
  const keyword = ref('');
  const category = ref('');
  const categories = ref([]);
  const page = ref(1);
  const result = ref({ items: [], total: 0 });
  const pages = computed(() => Math.max(1, Math.ceil(result.value.total / 24)));
  const busy = ref(false);
  const error = ref('');
  let retryPage = 1;
  const hasMore = computed(() => !error.value && page.value < pages.value);
  function next() {
    if (!busy.value && hasMore.value) load(page.value + 1);
  }
  let request, debounce, poll, active = true, last = 0;
  const date = seconds => new Date(seconds*1000).toISOString().slice(0,10);
  const size = bytes => bytes >= 1e9 ? (bytes/1e9).toFixed(2)+' GB' : Math.ceil(bytes/1e6)+' MB';
  const items = computed(() => result.value.items.map(row => {
    const categories = row.categories || [];
    return {
      src: 'r18', id: 'tg-'+row.id, channelId: row.id, name: row.title,
      pic: masked.value ? art(String(row.id)) : channelHost+'/cover/'+row.cover,
      remarks: clock(row.duration), year: date(row.date), type: categories[0] || '',
      tags: [size(row.bytes), row.name], categories, applyFilter: tag => selectCategory(tag.Name),
    };
  }));
  async function load(target=1, silent=false) {
    clearTimeout(debounce);
    request?.abort();
    if (!active || !enabled.value) return;
    retryPage = target;
    const ctrl=request=new AbortController();
    const timer=setTimeout(()=>ctrl.abort(),22000);
    busy.value=true;
    error.value='';
    try{
      const params=new URLSearchParams({q:keyword.value.trim(),category:category.value,page:String(target)});
      const res=await fetch(channelHost+'/videos?'+params,{signal:ctrl.signal,credentials:'omit',referrerPolicy:'no-referrer'});
      if(!res.ok) throw Error();
      const data=await res.json();
      if(ctrl!==request) return;
      categories.value=data.categories || [];
      if (target > 1) {
        const previous = result.value.items;
        const seen = new Set(previous.map(row => row.id));
        data.items = previous.concat(data.items.filter(row => !seen.has(row.id)));
      }
      result.value=data;
      page.value=target;
      last=Date.now();
      if(target === 1 && !silent) window.scrollTo(0,0);
    }catch{
      if(ctrl===request) error.value='暂时无法连接频道，请检查网络后重试';
    }finally{
      clearTimeout(timer);
      if(ctrl===request) busy.value=false;
    }
  }
  function stop(){
    clearTimeout(debounce);
    const old=request;
    request=null;
    old?.abort();
    busy.value=false;
  }
  
  function selectCategory(value){
    category.value=value;
    page.value=1;
    result.value={items:[],total:0};
    last=0;
    load();
  }
  watch(enabled, show => {
    stop();
    category.value = '';
    categories.value = [];
    result.value = {items:[], total:0};
    page.value = 1;
    last = 0;
    clearInterval(poll);
    if (show) {
      load();
      poll=setInterval(check,30000);
    } else keyword.value = '';
  }, {immediate:true});
  watch(keyword,()=>{
    if (!enabled.value) return;
    stop();
    last=0;
    result.value={items:[],total:0};
    page.value=1;
    if (!active) return;
    busy.value=true;
    debounce=setTimeout(()=>load(),350);
  });
  function check(){
    if(enabled.value&&active&&!document.hidden&&!busy.value&&!document.querySelector('.player')
       &&Date.now()-last>60000&&page.value===1&&window.scrollY<100) load(1,true);
  }

  onActivated(()=>{active=true;if(!enabled.value)return;if(!last&&!busy.value)load();else check()});
  onDeactivated(()=>{active=false;stop()});
  onBeforeUnmount(()=>{stop();clearInterval(poll)});
  const notice = computed(() => result.value.error && !result.value.error.endsWith('flood')
    ? '同步暂时中断，正在自动重试'
    : result.value.synced === false ? '历史视频同步中，已收录的视频可搜索和播放' : '');
  return { notice, keyword, category, categories, items, busy, hasMore, next, retry: () => load(retryPage), error, load, selectCategory };
}
