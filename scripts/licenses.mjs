import { readFileSync, writeFileSync } from 'node:fs';
const names = ['vue', 'element-plus', 'lucide-vue-next', 'hls.js', 'qrcode', 'jsqr'];
writeFileSync(
  'frontend/public/licenses.txt',
  names
    .map(
      (n) =>
        n + '\n\n' + readFileSync('node_modules/' + n + (n === 'qrcode' ? '/license' : '/LICENSE'), 'utf8'),
    )
    .join('\n\n').trimEnd() + '\n\noverlayscrollbars\n\n' +
    readFileSync('scripts/overlayscrollbars.LICENSE', 'utf8').trimEnd() + '\n',
);
