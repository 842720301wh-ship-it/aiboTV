<script setup>
import { watchEffect, ref } from 'vue';
import {
  Search,
  History,
  Bookmark,
  Settings2,
  ChevronRight,
  Trash2,
  X,
  House,
  SlidersHorizontal,
} from 'lucide-vue-next';
import { records, clearRecords } from '@/stores/library';
import { categories, sources } from './config';
import { useCatalog } from './useCatalog';
import HeroCarousel from './HeroCarousel.vue';
import PosterGrid from './PosterGrid.vue';
const emit = defineEmits(['play', 'settings']);
const {
  page,
  q,
  src,
  loading,
  error,
  more,
  online,
  shelf,
  channel,
  sections,
  go,
  search,
  load,
  switchSource,
  latest,
} = useCatalog();
const edge = ref(null);
watchEffect((cleanup) => {
  const target = edge.value;
  if (!target || loading.value || error.value || !more.value) return;
  const observer = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && edge.value === target && !loading.value && more.value && !error.value) load();
  }, { rootMargin: '0px 0px 360px' });
  observer.observe(target);
  cleanup(() => observer.disconnect());
}, { flush: 'post' });
</script>
<template>
  <header>
    <div class="wrap top">
      <button class="logo" @click="go('推荐')">
        <img src="/logo.svg" />看剧吧
      </button>
      <nav>
        <button
          v-for="p in categories"
          :class="{ on: page === p }"
          @click="go(p)"
        >
          {{ p }}
        </button>
      </nav>
      <form @submit.prevent="search">
        <button aria-label="搜索"><Search /></button
        ><input
          v-model="q"
          placeholder="搜索片名"
          maxlength="50"
          enterkeyhint="search"
        /><button v-if="q" type="button" @click="q = ''" aria-label="清空">
          <X />
        </button>
      </form>
      <button
        v-for="[p, icon] in [
          ['观看历史', History],
          ['我的收藏', Bookmark],
        ]"
        class="desk"
        :title="p"
        :class="{ on: page === p }"
        @click="go(p)"
      >
        <component :is="icon" />
      </button>
      <button title="设置" @click="emit('settings')"><Settings2 /></button>
    </div>
  </header>

  <main class="wrap">
    <HeroCarousel v-if="page === '推荐'" @play="emit('play', $event)" />
    <section v-for="section in sections" :key="section.title" class="group">
      <div class="heading">
        <h2>{{ section.title }}</h2>
        <button v-if="page === '推荐'" @click="go(section.name)">
          查看全部<ChevronRight />
        </button>
        <button
          v-else-if="page === '观看历史' && records.length"
          @click="clearRecords"
        >
          <Trash2 />清空
        </button>
        <div v-else-if="page === '搜索'" class="tabs">
          <button
            v-for="s in sources"
            :key="s"
            :class="{ on: src === s }"
            @click="switchSource(s)"
          >
            {{ s }}
          </button>
        </div>
        <div v-else-if="channel" class="tabs">
          <button @click="go(page)" :class="{ on: !online }">精选</button
          ><button :class="{ on: online }" @click="latest">
            {{ channel.latest }}
          </button>
        </div>
      </div>
      <PosterGrid
        :items="section.items"
        :page="page"
        :shelf="shelf"
        @play="emit('play', $event)"
      />
      <div class="state" v-if="page !== '推荐'">
        <span v-if="loading">加载中…</span
        ><button v-else-if="error" @click="load()">
          片源暂不可用，点击重试</button
        ><span v-else-if="more" :ref="el => edge = el" class="page-edge" aria-hidden="true"></span>
        <span v-else-if="!section.items.length">{{
          shelf
            ? page === '我的收藏'
              ? '暂无收藏'
              : '暂无观看记录'
            : '没有找到相关影片'
        }}</span>
      </div>
    </section>
  </main>
  <footer class="bottom-nav">
    <button
      v-for="[p, icon] in [
        ['推荐', House],
        ['我的收藏', Bookmark],
        ['观看历史', History],
      ]"
      :class="{ on: p === page }"
      @click="go(p)"
    >
      <component :is="icon" />{{ p === '推荐' ? '首页' : p.slice(2) }}</button
    ><button @click="emit('settings')"><SlidersHorizontal />设置</button>
  </footer>
</template>
