<script setup>
import { ChevronLeft, Bookmark, SkipForward, Check } from 'lucide-vue-next';
import { toggle, isSaved } from '@/stores/library';
import { sources } from '@/features/catalog/config';
import { usePlayer } from './usePlayer';
const { item } = defineProps(['item']);
const emit = defineEmits(['close']);
const {
  video,
  detail,
  src,
  index,
  line,
  error,
  loading,
  rate,
  episodes,
  switchSource,
  record,
  play,
  failed,
  ready,
  end,
} = usePlayer(item, () => emit('close'));
</script>
<template>
  <div class="player">
    <div class="wrap">
      <div class="heading">
        <button @click="emit('close')"><ChevronLeft />返回</button
        ><button @click="toggle(item)">
          <Check v-if="isSaved(item)" /><Bookmark v-else />{{
            isSaved(item) ? '已收藏' : '收藏'
          }}
        </button>
      </div>
      <div class="theater">
        <div>
          <video
            ref="video"
            controls
            playsinline
            @loadedmetadata="ready"
            @error="video.error && detail && failed()"
            @playing="error = ''"
            @timeupdate="record()"
            @pause="record(true)"
            @ended="end"
          />
          <div v-if="loading" class="state">正在连接{{ src }}…</div>
          <button class="retry" v-if="error" @click="switchSource(src)">
            {{ error }} · 重试
          </button>
          <div class="heading">
            <h2>{{ item.name }}</h2>
            <select
              v-model="rate"
              @change="video.playbackRate = rate"
              aria-label="倍速"
            >
              <option v-for="r in [0.75, 1, 1.25, 1.5, 2]" :value="r">
                {{ r }}×
              </option>
            </select>
            <button v-if="index + 1 < episodes.length" @click="play(index + 1)">
              下一集<SkipForward />
            </button>
          </div>
          <details v-if="detail">
            <summary>{{ item.year }} · {{ item.type }}　简介</summary>
            <p>{{ detail.actor }}</p>
            <p>{{ detail.intro }}</p>
          </details>
        </div>
        <aside>
          <div class="tabs">
            <button
              v-for="s in sources"
              :class="{ on: src === s }"
              @click="switchSource(s)"
            >
              {{ s }}
            </button>
          </div>
          <div class="tabs" v-if="detail?.lines.length > 1">
            <button
              v-for="(_, n) in detail.lines"
              @click="play(index, video.currentTime, n)"
              :class="{ on: n === line }"
            >
              线路 {{ n + 1 }}
            </button>
          </div>
          <div class="episodes">
            <button
              v-for="(ep, i) in episodes"
              :class="{ on: index === i }"
              @click="play(i)"
            >
              {{ ep.name }}
            </button>
          </div>
        </aside>
      </div>
    </div>
  </div>
</template>
