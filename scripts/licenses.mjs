import { readFileSync, writeFileSync } from 'node:fs';
const names = ['vue', 'element-plus', 'lucide-vue-next', 'hls.js'];
writeFileSync(
  'frontend/public/licenses.txt',
  names
    .map(
      (n) =>
        n + '\n\n' + readFileSync('node_modules/' + n + '/LICENSE', 'utf8'),
    )
    .join('\n\n'),
);
