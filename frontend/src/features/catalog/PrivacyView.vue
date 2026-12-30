<script setup>
import { ref } from 'vue';
import { ShieldCheck, EyeOff } from 'lucide-vue-next';
import { r18, setR18, masked, setMasked } from './privacy';
const asking = ref(false);
function confirmAge() {
  setR18(true);
  asking.value = false;
}
</script>
<template>
  <div class="privacy-panel">
    <div class="privacy-row">
      <ShieldCheck aria-hidden="true" />
      <div><strong>R18 内容</strong>
        <p>自备网络环境</p>
      </div>
      <el-switch aria-label="R18 内容" :model-value="r18"
        @change="value => value ? asking = true : setR18(false)" />
    </div>
    <div class="privacy-row">
      <EyeOff aria-hidden="true" />
      <div><strong>封面遮罩</strong>
        <p>用编号图替代「起飞」的封面，播放时仍显示视频。</p>
      </div>
      <el-switch aria-label="封面遮罩" :model-value="masked" @change="setMasked" />
    </div>
    <p>共用设备时，建议在离开前关闭 R18 内容。</p>
  </div>
  <el-dialog v-model="asking" append-to-body align-center width="min(410px, 90vw)"
    title="你已年满 18 周岁吗？" :close-on-click-modal="false">
    「起飞」包含仅限成人浏览的内容。确认后，此设备会记住你的选择，你可以随时在隐私设置中关闭。
    <template #footer>
      <el-button @click="asking=false">否，返回</el-button>
      <el-button type="primary" @click="confirmAge">是，我已满 18 岁</el-button>
    </template>
  </el-dialog>
</template>
<style scoped>
.privacy-panel{margin-top:16px;max-width:640px}
.privacy-row + .privacy-row{margin-top:10px}
.privacy-row{display:flex;align-items:center;gap:12px;border:1px solid #ffffff12;background:#ffffff09;padding:12px 16px;border-radius:10px;font-size:15px}
.privacy-row svg{color:#37dfb1;flex:none;width:22px;height:22px}
.privacy-row .el-switch{margin-left:auto;flex:none;--el-switch-on-color:#24c69c}
.privacy-panel p{font-size:13px;line-height:1.5;color:#9faaba;margin:12px 0 0}
.privacy-row p{margin-top:4px}
@media(max-width:520px){.privacy-row{padding:14px;gap:10px}.privacy-row svg{display:none}}
</style>

