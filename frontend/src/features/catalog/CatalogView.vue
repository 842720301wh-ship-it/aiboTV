<script setup>
import RocketLoader from '@/shared/RocketLoader.vue';
import WindowButtons from '@/app/WindowButtons.vue';
import FilterRow from './FilterRow.vue';
import { useFeed } from './useFeed';
import { computed, ref, watch, proxyRefs } from 'vue';
import {
  House, Rocket,
  Compass,
  Tv,
  User,
  History,
  Search,
  RefreshCw,
  LayoutGrid,
  List,
} from 'lucide-vue-next';
import { useCatalog } from './useCatalog';
import { records, clearRecords } from '@/stores/library';
import { enabled } from './config';
import HeroCarousel from './HeroCarousel.vue';
import PosterGrid from './PosterGrid.vue';
import { useChannel } from './useChannel';
import { r18 } from './privacy';
import MyView from './MyView.vue';
import Following from './Following.vue';
const props = defineProps({ initialPage: String });
const emit = defineEmits(['play', 'switch-tab']);
const {
  page,
  q,
  term,
  src,
  classes,
  category,
  list,
  loading,
  more,
  load,
  go,
  search,
  changeSource,
} = useCatalog(props.initialPage, (tab) => emit('switch-tab', tab));
const flight = computed(() => page.value === '起飞' && r18.value);
const channel = proxyRefs(useChannel(flight));
const query = computed({
  get: () => flight.value ? channel.keyword : q.value,
  set: value => { if (flight.value) channel.keyword = value; else q.value = value; },
});
const personal = ref();
const section = computed(() => personal.value?.section);
defineExpose({ list: computed(() => flight.value ? channel.items : list.value), section });
const links = computed(() => [
  ['首页', House],
  ['发现', Compass],
  ['追剧', Tv],
  ...(r18.value ? [['起飞', Rocket]] : []),
  ['我的', User],
]);
watch(r18, enabled => { if (!enabled && page.value === '起飞') go('我的'); });
const filters = ref({}),
  compact = ref(false),
  sort = ref('updated');
watch([page, src, category, term], () => {
  filters.value = {};
  compact.value = page.value === '搜索';
});
const facets = computed(() =>
  ['type', 'area', 'year'].map((k, i) => ({
    k,
    name: ['类型', '地区', '年份'][i],
    values: [...new Set(list.value.map((x) => x[k]).filter(Boolean))]
      .sort()
      .reverse(),
  })),
);
const browse = computed(() => flight.value || ['发现', '搜索'].includes(page.value));
const shown = computed(() => {
  if (flight.value) return channel.items;
  if (!browse.value) return list.value;
  const selected = Object.entries(filters.value).filter(([, v]) => v);
  if (!selected.length && sort.value !== 'year') return list.value;
  const rows = list.value.filter((x) => selected.every(([k, v]) => x[k] === v));
  return sort.value === 'year'
    ? rows.sort((a, b) => b.year.localeCompare(a.year))
    : rows;
});
const resume = computed(() =>
  records.value.filter((x) => x.time > 0),
);
const busy = computed(() => flight.value ? channel.busy : loading.value);
const options = computed(() => flight.value
  ? channel.categories.map(value => ({name: value, value}))
  : classes.value.map(x => ({name: x.type_name, value: x.type_id})));
function refresh() {
  if (flight.value) channel.load();
  else load(true);
}
const { edge, pull, begin, move, end } = useFeed({
  page,
  loading: busy,
  more: computed(() => flight.value ? channel.hasMore : more.value),
  load: reset => reset ? refresh() : flight.value ? channel.next() : load(),
  shown,
});
function selectCategory(v) {
  if (flight.value) return channel.selectCategory(v);
  category.value = v;
  load(true);
}
</script>
<template>
  <header>
    <div class="wrap top">
      <button class="logo" @click="go('首页')">
        <img src="/logo.svg" />看剧吧
      </button>
      <nav>
        <button
          v-for="[p, icon] in links"
          :class="{ on: page === p }"
          @click="go(p)"
        >
          <component :is="icon" />{{ p }}
        </button>
      </nav>
      <form @submit.prevent="flight ? channel.load() : search()">
        <button aria-label="搜索"><Search /></button
        ><el-input
          v-model="query"
          clearable
          :placeholder="flight ? '搜标题、文件名或编号' : '搜索片名'"
          :maxlength="flight ? 80 : 50"
          enterkeyhint="search"
        />
      </form>
      <button class="desk" title="观看历史" @click="go('观看历史')">
        <History /></button
      >
      <WindowButtons />
    </div>
  </header>
  <main
    class="wrap"
    @touchstart.passive="begin"
    @touchmove.passive="move"
    @touchend="end"
    @touchcancel="pull = 0"
  >
    <div v-if="pull" class="pull" :style="{ height: pull + 'px' }">
      {{ pull >= 58 ? '松开刷新' : '下拉刷新' }}
    </div>
    <MyView
      @play="$emit('play', $event)"
      v-if="page === '我的'"
      @go="go"
      ref="personal"
    />
    <section class="group" v-else-if="page === '追剧'">
      <Following @play="$emit('play', $event)" />
    </section>
    <template v-else>
      <template v-if="page === '首页'">
        <HeroCarousel :items="list" @play="$emit('play', $event)" />
        <section class="group" v-if="resume.length">
          <div class="heading">
            <h2>继续观看</h2>
            <button @click="go('观看历史')">查看全部 ›</button>
          </div>
          <PosterGrid :items="resume" page="继续观看" @play="$emit('play', $event)" />
        </section
      ></template>
      <section class="group">
        <div class="heading">
          <h2>
            {{
              page === '首页'
                ? '最近更新'
                : page === '发现' || flight
                  ? '影视分类'
                  : page === '搜索'
                    ? '搜索 · ' + term
                    : page
            }}
          </h2>
          <el-popconfirm
            v-if="page === '观看历史'"
            title="清空全部观看历史？"
            confirm-button-text="清空"
            cancel-button-text="取消"
            @confirm="clearRecords"
            ><template #reference
              ><el-button text>清空历史</el-button></template
            ></el-popconfirm
          ><template v-else
            ><el-select
              v-if="browse"
              :model-value="flight ? channel.category : src"
              :aria-label="flight ? '全部分类' : '片源'"
              class="provider"
              filterable
              @change="flight ? selectCategory($event) : changeSource($event)"
              :empty-values="[null, undefined]"
              ><el-option
                value=""
                :label="flight ? '全部分类' : page === '搜索' ? '全部片源' : '综合'" /><el-option
                v-for="s in flight ? channel.categories : enabled()"
                :key="s"
                :value="s"
                :label="s" /></el-select
            ><button aria-label="刷新" @click="refresh"><RefreshCw /></button
          ></template>
        </div>
        <template v-if="browse">
          <div class="facets">
            <FilterRow
              v-if="options.length"
              label="分类"
              :options="options"
              :model-value="flight ? channel.category : category"
              @update:model-value="selectCategory"
            />
            <FilterRow
              v-for="{ k, name, values } in flight ? [] : facets"
              :key="k"
              :label="name"
              :options="values.map((value) => ({ name: value, value }))"
              :model-value="filters[k] || ''"
              @update:model-value="filters[k] = $event"
            />
          </div>
          <div class="heading">
            <el-select v-if="!flight" v-model="sort" class="sorter" aria-label="排序"
              ><el-option value="updated" label="最近更新" /><el-option
                value="year"
                label="上映年份" /></el-select
            ><button aria-label="切换布局" style="margin-left: auto" @click="compact = !compact">
              <component :is="compact ? LayoutGrid : List" />
            </button>
          </div>
        </template>
        <p v-if="flight && channel.notice" role="status">{{ channel.notice }}</p>
        <PosterGrid
          :class="{ compact: browse && compact }"
          :items="shown"
          :page="page"
          :shelf="page === '观看历史'"
          @play="$emit('play', $event)"
        />
        <div class="state" role="alert" v-if="flight && channel.error">
          {{ channel.error }} <button @click="channel.retry()">重试</button>
        </div>
        <div class="state" v-else-if="busy"><RocketLoader /></div>
        <div class="state" v-else-if="!shown.length">
          {{ page === '观看历史' ? '暂无观看历史' : '暂无匹配影片' }}
        </div>
        <div
          class="page-edge"
          ref="edge"
          aria-hidden="true"
        ></div>
      </section></template
    >
  </main>
  <footer class="bottom-nav">
    <button
      v-for="[p, icon] in links"
      :class="{ on: page === p }"
      @click="go(p)"
    >
      <component :is="icon" />{{ p }}
    </button>
  </footer>
</template>

