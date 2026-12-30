<script setup>
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue';
import { useFeed } from './useFeed';
import { LayoutGrid, List, RefreshCw } from 'lucide-vue-next';
import FilterRow from './FilterRow.vue';
import { masked } from './privacy';
import PosterGrid from './PosterGrid.vue';
import RocketLoader from '@/shared/RocketLoader.vue';
import { directoryFilm, mergeFilms, terms } from './flight';

const sections = ['有码','无码'];
const model = '模型破解';
const categories = [...sections,model].map(value => ({name:value,value}));
const labels = {star:'演员',genre:'标签',studio:'制作商',series:'系列',director:'导演',label:'发行商'};
const section = ref('有码'), filters = ref([]), keyword = ref(''), compact = ref(false);
const films = ref([]), pages = ref({}), loading = ref(false), notice = ref('');
const emit = defineEmits(['play']);
const picker = ref(''), choices = ref([]), find = ref(''), picking = ref(false);
const optionPage = ref(0), optionMore = ref(false);
const details = new Map();
const pickingDialog=computed({get:()=>!!picker.value,set:()=>{picker.value='';pickerController?.abort()}});
let searchController, pickerController;

const shown = computed(() => {
  const needle = keyword.value.trim().toLowerCase();
  return films.value.filter(f => (f.name+' '+f.id).toLowerCase().includes(needle))
    .map(f => masked.value ? {...f,pic:f.fallback} : f);
});
const more = computed(() => Object.keys(pages.value).filter(k => pages.value[k]));
const options = computed(() => choices.value.filter(x => x.Name.includes(find.value.trim())));
const { edge } = useFeed({
  page: section, loading, shown,
  more: computed(() => more.value.length > 0 && !notice.value),
  load: () => refresh(true),
});
const optionEdge = ref(null), optionError = ref(false);
watch(optionEdge, (target, _, cleanup) => {
  if (!target) return;
  const observer = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && target === optionEdge.value && picker.value && !picking.value) {
      openOptions(picker.value, true);
    }
  }, { root: target.parentElement, rootMargin: '0px 0px 80px' });
  observer.observe(target);
  cleanup(() => observer.disconnect());
}, { flush: 'post' });
async function post(op, data, signal) {
  const response = await fetch('/api/ltx/'+op+'?'+new URLSearchParams(data), {
    method:'POST', headers:{'X-LTX':'1'}, signal, keepalive:op==='stop'
  });
  if (!response.ok) throw Error(await response.text());
  return response.text();
}
async function metadata(id, signal) {
  if (!details.has(id)) {
    const items = JSON.parse(await post('detail',{id},signal));
    details.set(id,items);
  }
  return details.get(id);
}
const key = x => x.Kind+'/'+x.ID;
async function loadPage(kind, signal) {
  const page = pages.value[kind] || 1;
  const [first,...rest] = filters.value;
  const data = JSON.parse(await post('directory',{section:kind,page,filter:first?key(first):''},signal));
  const rows = [];
  for (const row of data.Items) {
    if (signal.aborted) return [];
    if (rest.length) {
      const props = await metadata(row.Code,signal);
      if (!rest.every(f => props.some(x=>key(x)===key(f)))) continue;
    }
    rows.push(directoryFilm(row,kind));
  }
  if (!signal.aborted) pages.value[kind] = data.More ? page+1 : 0;
  return rows;
}
async function modelRows(signal) {
  const groups = await Promise.allSettled(terms.map(async q => JSON.parse(await post('search',{q},signal))));
  if (groups.every(r=>r.status==='rejected')) throw Error('检索失败');
  return mergeFilms(groups.map(r=>r.value || []));
}
async function refresh(append=false) {
  searchController?.abort();
  const ctrl = searchController = new AbortController();
  loading.value = true;
  if (!append) {
    films.value=[];
    pages.value={};
  }
  notice.value='';
  const targets = append ? more.value : section.value ? [section.value] : [...sections,...(filters.value.length?[]:[model])];
  const results = await Promise.allSettled(targets.map(k => k===model ? modelRows(ctrl.signal) : loadPage(k,ctrl.signal)));
  if (ctrl.signal.aborted) return;
  const unique = new Map(films.value.map(f=>[f.id,f]));
  for (const group of results) {
    for (const f of group.value || []) if (!unique.has(f.id)) unique.set(f.id,f);
  }
  films.value=[...unique.values()];
  if (results.some(r=>r.status==='rejected')) notice.value='部分内容未加载，请刷新重试';
  loading.value=false;
}
function change(value) {
  section.value=value;
  filters.value=[];
  keyword.value='';
  refresh();
}
async function openOptions(kind, append=false) {
  pickerController?.abort();
  const ctrl=pickerController=new AbortController();
  picker.value=kind;
  if (!append) {
    choices.value=[];
    find.value='';
    optionPage.value=0;
    optionMore.value=false;
  }
  picking.value=true;
  optionError.value=false;
  try {
    const page=optionPage.value+1;
    const data=JSON.parse(await post('options',{kind,section:section.value,page},ctrl.signal));
    if (!ctrl.signal.aborted) {
      const entries=new Map([...choices.value,...data.Items].map(o=>[key(o),o]));
      choices.value=[...entries.values()];
      optionPage.value=page;
      optionMore.value=data.More;
    }
  } catch {
    if (!ctrl.signal.aborted) optionError.value=true;
  } finally {
    if (!ctrl.signal.aborted) picking.value=false;
  }
}
function apply(item) {
  picker.value='';

  const active=filters.value.some(x=>key(x)===key(item));
  filters.value=active?filters.value.filter(x=>key(x)!==key(item)):[...filters.value,item];
  keyword.value='';
  refresh();
}
function open(film) {
  emit('play', { ...film, applyFilter: apply });
}
onMounted(()=>refresh());

onBeforeUnmount(()=>{searchController?.abort();pickerController?.abort()});
</script>
<template>
  <section class="flight group">
    <div class="heading">
      <h2>影片浏览 <small>{{shown.length}} 部</small></h2>
      <el-input v-model="keyword" class="filter" placeholder="筛选已加载的片名、编号" clearable/>
      <button aria-label="刷新" @click="refresh()"><RefreshCw/></button>
    </div>
    <div class="facets">
      <FilterRow label="分类" :options="categories" :model-value="section" @update:model-value="change"/>
      <div class="tools">
        <template v-if="section!==model">
          <el-button size="small" @click="openOptions('star')">演员</el-button>
          <el-button size="small" @click="openOptions('genre')">标签</el-button>
          <button class="chip" v-for="f in filters" :key="key(f)" @click="apply(f)">{{labels[f.Kind]}} · {{f.Name}} ×</button>
        </template>
        <button aria-label="切换布局" class="layout" @click="compact=!compact"><component :is="compact?LayoutGrid:List"/></button>
      </div>
    </div>
    <small>点击影片即开始 P2P 连接，会向节点公开 IP 并使用流量和缓存。请仅播放有权访问的内容。</small>
    <PosterGrid v-if="shown.length" :items="shown" page="起飞" :class="{compact}" @play="open"/>
    <div class="state" v-if="loading"><RocketLoader/></div>
    <template v-else>
      <div class="state" v-if="notice">{{notice}}</div>
      <div class="state" v-else-if="!shown.length">暂无匹配影片</div>
    </template>
    <div ref="edge" class="page-edge" aria-hidden="true"></div>
    <el-dialog v-model="pickingDialog" :title="labels[picker]" append-to-body align-center width="min(680px,92vw)">
      <el-input v-model="find" placeholder="筛选已加载的名称" clearable/>
      <div class="names">
        <button v-for="o in options" :key="key(o)" class="chip" @click="apply(o)">{{o.Name}}</button>
        <p v-if="picking">正在加载…</p>
        <button v-else-if="optionError" class="chip" @click="openOptions(picker,true)">加载失败，点击重试</button>
        <div v-else-if="picker && optionMore && !find.trim()" ref="optionEdge" class="page-edge" aria-hidden="true"></div>
        <p v-else-if="!options.length">暂无匹配资料</p>
      </div>
    </el-dialog>

  </section>
</template>
<style scoped>
.flight .heading,.tools,.names{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.flight h2,.tools .layout{margin-right:auto}
.tools .layout{margin-left:auto;margin-right:0}
.tools{padding:6px 0}
.tools .el-button{margin:0}
.names{margin:12px 0;max-height:42vh;overflow:auto}
.chip{padding:6px 10px;border-radius:8px;color:var(--green);background:#42e6b115;font-size:13px}
.flight small{font-size:13px;font-weight:400;color:#a0adbf}
.flight .filter{width:clamp(175px,22vw,260px)}
.flight.group :deep(.grid:not(.compact)){grid-template-columns:repeat(auto-fill,minmax(205px,1fr));gap:20px 16px}
.flight.group :deep(.grid:not(.compact) .poster){aspect-ratio:3/2;background:#121920}
.flight :deep(.poster img){object-fit:contain}
.flight :deep(.card strong){font-size:14px}
@media(max-width:640px){
  .flight.group :deep(.grid:not(.compact)){grid-template-columns:repeat(2,minmax(0,1fr));gap:16px 10px}
  .flight .filter{order:3;width:100%}
}
</style>

