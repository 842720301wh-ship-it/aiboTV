<script setup>
import { ref, computed, onUnmounted } from 'vue';
import { state, peer, sync, disconnect, status, last } from '@/stores/sync';
import { mobile } from '@/shared/platform';
import { pairDevice as api } from '@/api';
const ip = ref(peer.value?.ip || ''),
  pin = ref(''),
  code = ref(''),
  busy = ref(false),
  now = ref(Date.now());
const tick = setInterval(() => (now.value = Date.now()), 1000);
onUnmounted(() => clearInterval(tick));
const seconds = computed(() =>
  Math.max(0, Math.ceil((state.value.expires - now.value) / 1000)),
);
const pair = computed(() => (mobile ? !!peer.value : state.value.paired));
const mark = (p) => p?.slice(0, 8).toUpperCase();
async function connect() {
  busy.value = true;
  status.value = '';
  try {
    if (!pin.value) {
      pin.value = (await api({ op: 'probe', ip: ip.value.trim() })).pin;
      return;
    }
    const device = { ip: ip.value.trim(), pin: pin.value };
    const { token } = await api({
      op: 'join',
      ...device,
      code: code.value.trim(),
    });
    peer.value = { ...device, token };
    code.value = pin.value = '';
    await sync();
  } catch (e) {
    status.value = e.message;
  } finally {
    busy.value = false;
  }
}
async function move() {
  const next = ip.value.trim();
  try {
    const result = await api({ op: 'probe', ip: next });
    if (result.pin !== peer.value.pin) throw Error('设备不匹配');
    peer.value = { ...peer.value, ip: next };
    await sync();
  } catch (e) {
    status.value = e.message;
  }
}
</script>
<template>
  <section class="about">
    <template v-if="pair">
      <h3>
        {{
          status
            ? '等待同步'
            : mobile || state.online
              ? '已连接'
              : '等待手机连接'
        }}
      </h3>
      <p v-if="last">上次同步 {{ last }}</p>
      <p v-if="mobile">电脑地址 {{ peer.ip }}</p>
      <p v-else>{{ state.ips?.join(' · ') }}</p>
      <button class="cta" @click="sync()">立即同步</button>
      <template v-if="mobile && status"
        ><input v-model="ip" placeholder="新的电脑地址" /><button
          class="link"
          @click="move"
        >
          更新电脑地址
        </button></template
      >
      <button class="link" @click="disconnect">解除配对</button>
    </template>
    <template v-else-if="mobile">
      <h3>连接电脑</h3>
      <p>在电脑端打开「设置 → 设备配对」，生成配对码。</p>
      <input
        v-model="ip"
        placeholder="电脑局域网 IP"
        @input="pin = ''"
        autocomplete="off"
      />
      <template v-if="pin"
        ><p>核对两端识别码一致后，输入配对码。</p>
        <div class="note">设备识别码　{{ mark(pin) }}</div>
        <input
          v-model="code"
          maxlength="6"
          inputmode="numeric"
          placeholder="6 位配对码"
      /></template>
      <button
        class="cta"
        :disabled="busy || !ip || (!!pin && code.length !== 6)"
        @click="connect"
      >
        {{ pin ? '确认配对' : '连接电脑' }}
      </button>
    </template>
    <template v-else>
      <h3>连接手机</h3>
      <p>手机与电脑连接同一局域网，在手机端打开「设置 → 设备配对」。</p>
      <div class="note" v-if="state.code && seconds">
        <p>电脑地址</p>
        <div v-for="address in state.ips">{{ address }}</div>
        <p v-if="!state.ips?.length">未找到局域网地址</p>
        <p>设备识别码　{{ mark(state.pin) }}</p>
        <p>一次性配对码 · {{ seconds }} 秒</p>
        <b style="font-size: 28px; letter-spacing: 6px; color: var(--green)">{{
          state.code
        }}</b>
      </div>
      <button class="cta" @click="sync('start')">
        {{ state.code ? '重新生成' : '生成配对码' }}
      </button>
      <button v-if="state.code" class="link" @click="disconnect">
        取消配对
      </button>
    </template>
    <p v-if="status" role="alert">{{ status }}</p>
    <h4>同步范围</h4>
    <p>
      收藏、观看历史和播放进度。删除记录也会同步。电脑端运行时自动合并，以最近一次修改为准。
    </p>
  </section>
</template>
