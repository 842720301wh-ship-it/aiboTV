import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
const mark = readFileSync('frontend/public/logo.svg', 'utf8').trim();
const background = '#0c0e12';
const shapes = mark.slice(mark.indexOf('>') + 1, mark.lastIndexOf('</svg>'));
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="15" fill="${background}"/><g transform="translate(9 8) scale(1.23)">${shapes}</g></svg>`;
const browser = await chromium.launch({ headless: true, channel: 'chrome' });
const sizes = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256, 512, 1024];
let images;
try {
  const page = await browser.newPage();
  images = await page.evaluate(
    async ({ svg, sizes }) => {
      const img = new Image();
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      await img.decode();
      return sizes.map((size) => {
        const c = document.createElement('canvas');
        c.width = c.height = size;
        c.getContext('2d').drawImage(img, 0, 0, size, size);
        return c.toDataURL('image/png').split(',')[1];
      });
    },
    { svg, sizes },
  );
} finally {
  await browser.close();
}
const png = images.map((x) => Buffer.from(x, 'base64'));
const frames = png.slice(0, -2);
const header = Buffer.alloc(6 + 16 * frames.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(frames.length, 4);
let offset = header.length;
frames.forEach((frame, i) => {
  const pos = 6 + 16 * i;
  header[pos] = header[pos + 1] = sizes[i] % 256;
  header.writeUInt16LE(1, pos + 4);
  header.writeUInt16LE(32, pos + 6);
  header.writeUInt32LE(frame.length, pos + 8);
  header.writeUInt32LE(offset, pos + 12);
  offset += frame.length;
});
const ico = Buffer.concat([header, ...frames]);
mkdirSync('work', { recursive: true });
mkdirSync('release', { recursive: true });
writeFileSync('frontend/public/icon.svg', svg + '\n');
writeFileSync('frontend/public/favicon.ico', ico);
writeFileSync('frontend/public/icon-512.png', png.at(-2));
writeFileSync('release/看剧吧.png', png.at(-1));
writeFileSync('release/看剧吧.ico', ico);
writeFileSync('release/看剧吧.svg', svg + '\n');

function resource(type, id, data) {
  const h = Buffer.alloc(32);
  h.writeUInt32LE(data.length, 0);
  h.writeUInt32LE(32, 4);
  h.writeUInt16LE(65535, 8);
  h.writeUInt16LE(type, 10);
  h.writeUInt16LE(65535, 12);
  h.writeUInt16LE(id, 14);
  if (type) h.writeUInt16LE(0x1030, 20);
  return Buffer.concat([h, data, Buffer.alloc((4 - (data.length % 4)) % 4)]);
}
const group = Buffer.alloc(6 + 14 * frames.length);
header.copy(group, 0, 0, 6);
const resources = [resource(0, 0, Buffer.alloc(0))];
frames.forEach((frame, i) => {
  header.copy(group, 6 + 14 * i, 6 + 16 * i, 18 + 16 * i);
  group.writeUInt16LE(i + 1, 18 + 14 * i);
  resources.push(resource(3, i + 1, frame));
});
resources.push(resource(14, 1, group));
writeFileSync('work/icon.res', Buffer.concat(resources));
execFileSync(
  join(
    process.env.SystemRoot,
    'Microsoft.NET/Framework64/v4.0.30319/cvtres.exe',
  ),
  ['/NOLOGO', '/MACHINE:X64', '/OUT:work/icon.obj', 'work/icon.res'],
  { windowsHide: true },
);

const objcopy =
  process.env.LLVM_OBJCOPY ||
  (process.env.ANDROID_NDK_HOME
    ? join(
        process.env.ANDROID_NDK_HOME,
        'toolchains/llvm/prebuilt/windows-x86_64/bin/llvm-objcopy.exe',
      )
    : 'llvm-objcopy');
execFileSync(
  objcopy,
  [
    '--remove-section=.debug$S',
    '--strip-symbol=@comp.id',
    '--strip-symbol=@feat.00',
    'work/icon.obj',
    'backend/cmd/kanjuba/icon_windows_amd64.syso',
  ],
  { windowsHide: true },
);

const dir = 'android/app/src/main/res';
const paths = [...shapes.matchAll(/<path d="([^"]+)" fill="([^"]+)"/g)];
const vector = (
  body,
) => `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
    <group android:translateX="26" android:translateY="25" android:scaleX="1.5" android:scaleY="1.5">
${body}
    </group>
</vector>
`;
writeFileSync(
  dir + '/drawable/logo.xml',
  vector(
    paths
      .map(
        ([, d, c]) =>
          `        <path android:pathData="${d}" android:fillColor="${c}"/>`,
      )
      .join('\n'),
  ),
);
writeFileSync(
  dir + '/drawable/logo_mono.xml',
  vector(
    `        <path android:pathData="${paths[0][1]} ${paths[1][1]}" android:fillType="evenOdd" android:fillColor="#ffffff"/>`,
  ),
);
for (const api of [26, 33]) {
  const folder = dir + '/mipmap-anydpi-v' + api;
  mkdirSync(folder, { recursive: true });
  writeFileSync(
    folder + '/ic_launcher.xml',
    `<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/icon_background"/>
    <foreground android:drawable="@drawable/logo"/>
${api === 33 ? '    <monochrome android:drawable="@drawable/logo_mono"/>\n' : ''}</adaptive-icon>
`,
  );
}
mkdirSync(dir + '/values', { recursive: true });
writeFileSync(
  dir + '/values/colors.xml',
  `<resources><color name="icon_background">${background}</color></resources>\n`,
);
