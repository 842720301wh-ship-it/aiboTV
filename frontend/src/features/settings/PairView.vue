<script setup>
import Scanner from './Scanner.vue';
import { ScanLine } from 'lucide-vue-next';
import { watch, ref, computed, onUnmounted } from 'vue';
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
const scanning = ref(false);
const qr = ref('');
const payload = computed(() => state.value.code && state.value.ips?.length && seconds.value > 0
  ? JSON.stringify(['aiboTV', state.value.ips, state.value.pin, state.value.code]) : '');
watch(payload, async (text) => {
  qr.value = '';
  if (!text || mobile) return;
  const { default: encoder } = await import('qrcode');
  const image = await encoder.toDataURL(text, { width: 360, margin: 4 });
  if (payload.value === text) qr.value = image;
}, { immediate: true });
async function scanned(text) {
  scanning.value = false;
  status.value = '';
  busy.value = true;
  try {
    const [id, addresses, fingerprint, digits] = JSON.parse(text);
    if (id !== 'aiboTV' || !Array.isArray(addresses) || !/^[a-f0-9]{64}$/i.test(fingerprint) || !/^\d{6}$/.test(digits)) throw Error();
    for (const address of addresses.slice(0, 8)) {
      if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(address)) continue;
      const result = await api({ op: 'probe', ip: address }).catch(() => null);
      if (result?.pin !== fingerprint) continue;
      ip.value = address;
      pin.value = fingerprint;
      code.value = digits;
      return await connect();
    }
    status.value = '未找到电脑，请检查局域网或重新生成二维码';
  } catch {
    status.value = '请扫描看剧吧配对二维码';
  } finally {
    busy.value = false;
  }
}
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
      <Scanner v-if="scanning" @scan="scanned" @close="scanning = false"
        @error="scanning = false; status = '无法使用相机，请允许相机权限或手动配对'" />
      <button v-else class="link" :disabled="busy" @click="status = ''; scanning = true"><ScanLine />扫一扫</button>
      <template v-if="!scanning">
      <p>手动配对</p>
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
    </template>
    <template v-else>
      <h3>连接手机</h3>
      <p>手机与电脑连接同一局域网，在手机端打开「设置 → 设备配对」。</p>
      <div class="note" v-if="state.code && seconds">
        <img v-if="qr" :src="qr" alt="配对二维码" style="display:block;width:min(212px,100%);margin:auto;border-radius:10px" />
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
