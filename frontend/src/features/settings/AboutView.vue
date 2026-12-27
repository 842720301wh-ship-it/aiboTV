<script setup>
import { onMounted } from 'vue';
import {
  Download,
  Copy,
  ExternalLink,
  RefreshCw,
  ChevronRight,
} from 'lucide-vue-next';
import { ElMessage } from 'element-plus';
import { mobile as android, native } from '@/shared/platform';
import { repo } from './release';
import {
  version,
  release,
  busy,
  error,
  checked,
  headline,
  asset,
  route,
  stale,
  check,
} from './updates';
const { page } = defineProps(['page']);
const emit = defineEmits(['contact']);
const group = '345353411';
onMounted(() => {
  if (page === '软件更新') check();
});
async function copy() {
  try {
    await navigator.clipboard.writeText(group);
    ElMessage.success('已复制群号');
  } catch {
    ElMessage.error('请长按群号复制');
  }
}
const rules = [
  ['免费使用', '看剧吧免费使用，赞助完全自愿。请勿向他人支付激活费或会员费。'],
  ['内容来源', '片单、海报及播放地址来自第三方。请仅观看有权访问的内容。'],
  [
    '本机数据',
    '观看记录和收藏默认保存在本机。配对后，记录会在手机和电脑间同步。',
  ],
  [
    '隐私与反馈',
    '搜索和播放会连接第三方片源，检查更新会连接 GitHub。反馈问题时请勿提供配对码或其他敏感信息。',
  ],
];
</script>
<template>
  <section class="about">
    <template v-if="page === '软件更新'">
      <div class="center">
        <img class="mark" src="/logo.svg" alt="" />
        <h3 aria-live="polite">{{ headline }}</h3>
        <p>看剧吧 · v{{ version }}</p>
      </div>
      <div class="note" v-if="release">
        <b>{{ release.tag_name }}</b>
        <p>{{ release.published_at?.slice(0, 10) }}</p>
        <p class="notes" v-if="release.body">{{ release.body }}</p>
        <a
          class="cta"
          v-if="asset"
          :href="asset.browser_download_url"
          target="_blank"
          rel="noreferrer"
          ><Download />下载 {{ android ? 'Android' : 'Windows' }} 版<span
            v-if="asset.size"
          >
            · {{ (asset.size / 1048576).toFixed(1) }} MB</span
          ></a
        >
        <p v-else>该版本未提供本机安装包</p>
      </div>
      <button class="cta" @click="check(true)" :disabled="busy">
        <RefreshCw :class="{ spin: busy }" />{{ error ? '重试' : '重新检查' }}
      </button>
      <a
        class="link"
        :href="repo + '/releases'"
        target="_blank"
        rel="noreferrer"
        >GitHub 发布记录<ExternalLink
      /></a>
      <p v-if="checked && !busy && !error" class="center">
        {{ stale ? '离线缓存' : route }} · {{ checked }}
      </p>
    </template>
    <template v-else-if="page === '源码许可'">
      <h3>aiboTV</h3>
      <p>842720301wh-ship-it / aiboTV</p>
      <a class="cta" :href="repo" target="_blank" rel="noreferrer"
        >查看项目仓库<ExternalLink
      /></a>
      <h3>项目许可</h3>
      <p>使用、修改或分发源码前，请查看仓库中的许可条款。</p>
    </template>
    <template v-else-if="page === '免责声明'">
      <div v-for="[title, text] in rules">
        <h3>{{ title }}</h3>
        <p>{{ text }}</p>
      </div>
      <button class="link" @click="emit('contact')">
        联系我们<ChevronRight />
      </button>
    </template>
    <template v-else>
      <div class="center">
        <h3>{{ page === '赞助' ? '微信赞赏' : '太阳当空照' }}</h3>
        <p v-if="page === '赞助'">自愿赞助，不影响任何功能。</p>
        <p v-else>
          QQ 交流群 · <b style="user-select: all">{{ group }}</b>
        </p>
        <div class="qr" :class="{ contact: page === '联系我们' }">
          <img
            :src="page === '赞助' ? '/about/sponsor.jpg' : '/about/contact.jpg'"
            :alt="page === '赞助' ? '微信赞赏码' : 'QQ 群二维码'"
          />
        </div>
        <p>{{ page === '赞助' ? '微信' : 'QQ' }} 扫一扫</p>
      </div>
      <button v-if="page === '联系我们'" class="cta" @click="copy">
        <Copy />复制群号
      </button>
      <a
        :class="page === '赞助' ? 'cta' : 'link'"
        :href="
          '/about/' +
          (page === '赞助' ? 'sponsor' : 'contact') +
          '.jpg' +
          (native ? '?save=1' : '')
        "
        :download="
          native
            ? null
            : '看剧吧-' + (page === '赞助' ? '微信赞赏码' : 'QQ群') + '.jpg'
        "
        ><Download />保存{{ page === '赞助' ? '赞赏码' : '二维码' }}</a
      >
      <a
        v-if="page === '联系我们'"
        class="link"
        :href="repo + '/issues'"
        target="_blank"
        rel="noreferrer"
        >GitHub 问题反馈<ExternalLink
      /></a>
    </template>
  </section>
</template>
