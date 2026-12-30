<script setup>
import RocketLoader from '@/shared/RocketLoader.vue';
import { native, mobile } from '@/shared/platform';
import WindowButtons from '@/app/WindowButtons.vue';
import { useCast } from './useCast';
import { Cast } from 'lucide-vue-next';
import TransferBar from './TransferBar.vue';
import { ref, computed, onBeforeUnmount } from 'vue';
import {
  ChevronLeft,
  Bookmark,
  Check,
  SkipForward,
  Maximize,
  Play,
  Pause,
  Volume2,
  VolumeX,
  RotateCcw,
  RotateCw,
  ArrowDownUp,
} from 'lucide-vue-next';
import { toggle, isSaved } from '@/stores/library';
import { autoNext } from '@/stores/preferences';
import { clock } from '@/shared/time';
import { episodeIndex } from '@/features/catalog/identity';
import { usePlayer } from './usePlayer';
import { useControls } from './useControls';
import PosterGrid from '@/features/catalog/PosterGrid.vue';
const { item, related } = defineProps(['item', 'related']);
const flight = item.src === 'r18';
const poster = ref(item.pic);
if (item.channelId && item.pic?.startsWith('https://')) {
  // A video poster uses a separate image request. Keep the directory's
  // anonymous request mode without changing the video's Range requests.
  poster.value = undefined;
  const controller = new AbortController();
  fetch(item.pic, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal })
    .then(response => response.ok ? response.blob() : null)
    .then(blob => {
      if (blob && !controller.signal.aborted) poster.value = URL.createObjectURL(blob);
    })
    .catch(() => {}); // A missing poster must not interrupt playback.
  onBeforeUnmount(() => {
    controller.abort();
    if (poster.value) URL.revokeObjectURL(poster.value);
  });
}
const emit = defineEmits(['close', 'choose']);
const {
  stage,
  video,
  detach,
  detail,
  src,
  index,
  line,
  error,
  loading,
  rate,
  levels,
  level,
  episodes,
  checking,
  discover,
  choices,
  switchSource,
  record,
  play,
  failed,
  canPlay,
  ready,
  end,
  update,
  rememberPosition,
  replay,
} = usePlayer(item, () => emit('close'));
const {
  screen,
  paused,
  visible,
  waiting,
  time,
  duration,
  buffered,
  volume,
  muted,
  reveal,
  togglePlay,
  seekTo,
  mute,
  expand,
} = useControls(video);
const { panel, names, device, casting, busy, notice, position, length, state,
  scanning, scan, control, selectEpisode } = useCast({ item, episodes, index, video, detach, play });
const preview = ref(null);
const displayedTime = computed(() => preview.value ?? time.value);
function commitSeek(event) {
  const target = Number(event.target.value);
  preview.value = null;
  rememberPosition(target);
  seekTo(target);
}
const query = ref(''),
  reverse = ref(false);
const filtered = computed(() => {
  const a = episodes.value
    .map((ep, i) => ({ ...ep, i }))
    .filter((ep) => ep.name.includes(query.value));
  return reverse.value ? a.reverse() : a;
});
function tap(e) {
  if (e.pointerType === 'touch' && !paused.value) {
    if (visible.value) visible.value = false;
    else reveal();
  } else togglePlay();
}
function changeLine(l) {
  play(
    episodeIndex(detail.value.lines[l], episodes.value[index.value]?.name),
    time.value,
    l,
  );
}
</script>
<template>
  <div class="player">
    <div class="wrap">
      <div class="heading playback-title">
        <button @click="emit('close')"><ChevronLeft />返回</button>
        <h2>{{ item.name }}　{{ episodes[index]?.name }}</h2>
        <button v-if="mobile && native && !flight && !item.localKey && !casting" class="cast"
          :disabled="!episodes[index] || busy" @click="panel ? panel = false : scan()">
          <Cast />投屏
        </button>
        <button v-if="!flight" @click="toggle(item)">
          <Check v-if="isSaved(item)" /><Bookmark v-else />{{
            isSaved(item) ? '已追剧' : '追剧'
          }}
        </button>
        <WindowButtons />
      </div>
      <div class="theater">
        <div>
          <section v-if="panel || casting" class="dlna">
            <template v-if="casting">
              <strong><Cast />{{ names[device] }}</strong>
              <p>{{ state === 'PLAYING' ? '电视正在播放' : state === 'PAUSED_PLAYBACK' ? '已暂停' :
                state === 'STOPPED' ? '电视已停止，请检查片源兼容性或重新选集' : '电视正在准备播放' }}</p>
              <div class="timeline">
                {{ clock(position) }}
                <input type="range" aria-label="投屏进度" :max="length" :value="position"
                  :disabled="busy || !length" @change="control('seek', +$event.target.value)" />
                {{ length ? clock(length) : '--:--' }}
              </div>
              <div class="remote">
                <button :disabled="busy" @click="control(state === 'PLAYING' ? 'pause' : 'play')">
                  <Pause v-if="state === 'PLAYING'" /><Play v-else />
                  {{ state === 'PLAYING' ? '暂停' : '播放' }}
                </button>
                <button :disabled="busy" @click="control('stop')">停止投屏并在手机播放</button>
              </div>
              <small>电视直接播放，手机可息屏。返回将退出遥控。</small>
            </template>
            <template v-else>
              <strong><Cast />选择电视
                <button :disabled="scanning || busy" @click="scan">重新搜索</button>
                <button :disabled="busy" @click="panel = false">关闭</button>
              </strong>
              <p v-if="scanning">正在搜索同一 Wi-Fi 下的 DLNA 设备…</p>
              <button class="receiver" v-for="(name, i) in names" :key="i"
                :disabled="busy" @click="control('load', index, i)">{{ name }}</button>
              <small v-if="busy">正在连接电视…</small>
            </template>
            <p v-if="notice" role="status">{{ notice }}</p>
          </section>
          <div v-show="!casting"
            class="screen"
            ref="screen"
            @pointermove="$event.pointerType === 'mouse' && reveal()"
            @focusin="reveal"
          >
            <video
              ref="video"
              :poster="poster || undefined"
              playsinline
              @click="tap"
              @loadedmetadata="ready"
              @error="video.error && detail && failed()"
              @play="replay"
              @seeking="rememberPosition(video.currentTime)"
              @waiting="waiting = true"
              @playing="
                waiting = false;
                error = '';
              "
              @canplay="canPlay(); waiting = false"
              @timeupdate="update"
              @pause="record(true)"
              @ended="end"
            />
            <button class="overlay" :class="{ 'flight-error': flight }" v-if="error" @click="switchSource(src)">
              {{ error }} · 重试
            </button>
            <span class="overlay" v-else-if="flight && !item.channelId && loading" role="status">{{ stage }}</span>
            <RocketLoader class="overlay" v-else-if="loading || (waiting && !paused)" />
            <button
              class="overlay"
              aria-label="开始播放"
              v-else-if="paused && detail"
              @click="togglePlay"
            >
              <Play fill="currentColor" />
            </button>
            <div
              class="deck"
              v-show="visible || paused || error || preview !== null"
              @pointerdown="reveal"
            >
              <input
                class="timeline"
                type="range"
                aria-label="播放进度"
                min="0"
                :max="duration || 1"
                step=".1"
                :value="displayedTime"
                :style="{
                  '--played': (100 * displayedTime) / (duration || 1) + '%',
                  '--loaded': (100 * buffered) / (duration || 1) + '%',
                }"
                @input="preview = +$event.target.value; reveal()"
                @change="commitSeek"
                @pointercancel="preview = null"
                @blur="preview = null"
              />
              <div class="transport">
                <button
                  :aria-label="paused ? '播放' : '暂停'"
                  @click="togglePlay"
                >
                  <Play v-if="paused" /><Pause v-else />
                </button>
                <button
                  class="wide"
                  aria-label="后退10秒"
                  @click="seekTo(time - 10)"
                >
                  <RotateCcw />
                </button>
                <button
                  class="wide"
                  aria-label="前进10秒"
                  @click="seekTo(time + 10)"
                >
                  <RotateCw />
                </button>
                <button
                  v-if="index + 1 < episodes.length"
                  aria-label="下一集"
                  @click="selectEpisode(index + 1)"
                >
                  <SkipForward />
                </button>
                <span>{{ clock(displayedTime) }} / {{ clock(duration) }}</span>
                <button class="wide" aria-label="静音" @click="mute">
                  <VolumeX v-if="muted" /><Volume2 v-else />
                </button>
                <input
                  class="wide"
                  type="range"
                  aria-label="音量"
                  max="1"
                  step=".05"
                  :value="muted ? 0 : volume"
                  @input="
                    video.muted = false;
                    video.volume = volume = +$event.target.value;
                  "
                />
                <select v-model.number="rate" aria-label="倍速">
                  <option
                    v-for="r in [0.5, 0.75, 1, 1.25, 1.5, 2, 3]"
                    :value="r"
                  >
                    {{ r }}×
                  </option>
                </select>
                <select
                  v-if="levels.length > 1"
                  v-model.number="level"
                  aria-label="画质"
                >
                  <option :value="-1">自动</option>
                  <option v-for="(h, i) in levels" :value="i">
                    {{ h ? h + 'P' : '档位' + (i + 1) }}
                  </option>
                </select>
                <button aria-label="全屏" @click="expand"><Maximize /></button>
              </div>
            </div>
          </div>
          <div class="heading">
            <h2>{{ item.name }}</h2>
            <button :disabled="index === 0" @click="selectEpisode(index - 1)">
              上一集</button
            ><button
              :disabled="index + 1 >= episodes.length"
              @click="selectEpisode(index + 1)"
            >
              下一集
            </button>
          </div>
          <template v-if="flight">
            <p>{{ [item.remarks, item.date || item.year, ...(item.tags || [])].filter(Boolean).join(' · ') }}</p>
            <button v-for="tag in detail?.tags" :key="tag.Kind + tag.ID" class="flight-tag"
              @click="item.applyFilter(tag); emit('close')">{{ tag.Name }}</button>
          </template>
          <TransferBar
            v-if="!casting && episodes[index] && !flight && !item.localKey"
            :item="item"
            :episode="episodes[index]"
            :video="video"
            :record="record"
          />
          <details v-if="detail && !flight && !item.localKey">
            <summary>
              {{
                [item.year, item.type, item.area, '简介']
                  .filter(Boolean)
                  .join(' · ')
              }}
            </summary>
            <p>{{ detail.actor }}</p>
            <p>{{ detail.intro }}</p>
          </details>
        </div>
        <aside>
          <div class="heading">
            <h2>选集</h2>
            <label v-if="!casting">自动连播 <el-switch size="small" v-model="autoNext" /></label
            ><button @click="reverse = !reverse">
              <ArrowDownUp />{{ reverse ? '正序' : '倒序' }}
            </button>
          </div>
          <div v-if="!casting && !flight && !item.localKey" class="heading">
            <span>换源</span
            ><el-select
              :filterable="!mobile"
              aria-label="切换片源"
              :model-value="src"
              @visible-change="discover"
              @change="(s) => switchSource(s)"
            >
              <el-option
                v-for="s in choices"
                :key="s"
                :value="s"
                :label="s"
              />
              <template #footer v-if="checking || choices.length < 2">
                {{ checking ? '正在查找其他片源…' : '暂无其他匹配片源' }}
              </template>
            </el-select>
            <el-select
              v-if="detail?.lines.length > 1"
              :model-value="line"
              aria-label="线路"
              @change="changeLine"
            >
              <el-option
                v-for="(_, n) in detail.lines"
                :key="n"
                :value="n"
                :label="'线路 ' + (n + 1)"
            /></el-select>
          </div>
          <el-input
            clearable
            v-if="episodes.length > 6"
            placeholder="搜索集数或集名"
            v-model.trim="query"
            style="margin-bottom: 14px"
          />
          <p v-if="flight && !item.channelId">片源 · P2P</p>
          <div class="episodes">
            <button
              v-for="ep in filtered"
              :key="ep.i"
              :class="{ on: index === ep.i }"
              @click="selectEpisode(ep.i)"
            >
              {{ ep.name }}
            </button>
          </div>
          <small v-if="query && !filtered.length">未找到匹配集数</small>
        </aside>
        <section v-if="related?.length" class="related">
          <h2>同类影片</h2>
          <PosterGrid :items="related" @play="emit('choose', $event)" />
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.timeline{touch-action:pan-y}
.flight-error { max-width: 90%; white-space: normal; }
.flight-tag { color:var(--green); padding:6px 10px; background:#42e6b115; border-radius:8px; margin:4px; }
.dlna {
  padding: 18px;
  border: 1px solid #ffffff10;
  border-radius: 14px;
  margin-bottom: 18px;
  background: linear-gradient(140deg,#16352f,#151a22 75%);
}
.dlna :is(strong,.remote,.timeline) {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
  flex-wrap: wrap;
}
.dlna strong { color: var(--green); overflow-wrap: anywhere; }
.dlna strong button:first-of-type { margin-left: auto; }
.dlna button { min-height: 38px; color: white; font-size: 13px; }
.dlna .receiver { width: 100%; justify-content: start; border-top: 1px solid #ffffff16; }
.dlna .timeline { font-size: 12px; font-variant-numeric: tabular-nums; flex-wrap: nowrap; }
.dlna input { flex: 1; min-width: 40px; accent-color: var(--green); appearance: auto; }
.dlna .remote button { border-radius: 20px; padding: 0 14px; background: #ffffff12; }
.dlna .remote button:first-child { color: #07201b; background: var(--green); }
.dlna p { margin: 10px 0; }
</style>
