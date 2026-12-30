import {
  ElButton,
  ElDialog,
  ElSelect,
  ElOption,
  ElInput,
  ElInputNumber,
  ElSwitch,
  ElPopconfirm,
  ElProgress,
} from 'element-plus';
import 'element-plus/theme-chalk/el-button.css';
import 'element-plus/theme-chalk/el-dialog.css';
import 'element-plus/theme-chalk/el-select.css';
import 'element-plus/theme-chalk/el-option.css';
import 'element-plus/theme-chalk/el-input.css';
import 'element-plus/theme-chalk/el-input-number.css';
import 'element-plus/theme-chalk/el-switch.css';
import 'element-plus/theme-chalk/el-scrollbar.css';
import 'element-plus/theme-chalk/el-popper.css';
import 'element-plus/theme-chalk/el-tooltip.css';
import 'element-plus/theme-chalk/el-popconfirm.css';
import 'element-plus/theme-chalk/el-progress.css';
export function widgets(app) {
  for (const component of [
    ElButton,
    ElDialog,
    ElSelect,
    ElOption,
    ElInput,
    ElInputNumber,
    ElSwitch,
    ElPopconfirm,
    ElProgress,
  ])
    app.component(component.name, component);
}
