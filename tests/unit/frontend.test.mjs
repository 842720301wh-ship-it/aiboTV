import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compare,
  chooseAsset,
  repo,
} from '../../frontend/src/features/settings/release.js';
import { clock } from '../../frontend/src/shared/time.js';

test('版本按数字比较', () => {
  assert.equal(compare('v1.10.0', '1.9.9'), '发现新版本');
  assert.equal(compare('v1.0', '1.0.0'), '已是最新版本');
  assert.equal(compare('v1.0.0', '1.1.0'), '当前版本较新');
});
test('从本仓库选择兼容安装包', () => {
  const list = ['video-arm64.apk', 'video.apk', 'aiboTV-Setup-x64.exe', 'aiboTV-1.2.3-full.zip'].map((name) => ({
    name,
    browser_download_url: repo + '/releases/download/v1/' + name,
  }));
  list.unshift({
    name: 'fake-arm64.apk',
    browser_download_url: 'https://example.org/fake.apk',
  });
  assert.equal(chooseAsset(list, true).name, 'video-arm64.apk');
  assert.equal(chooseAsset(list, true, true).name, 'video.apk');
  assert.equal(chooseAsset(list, false).name, 'aiboTV-1.2.3-full.zip');
});
test('播放进度格式', () => {
  assert.equal(clock(5), '00:05');
  assert.equal(clock(3661.9), '01:01:01');
});
