import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
export async function mobilePage() {
  const [target] = await (
    await fetch('http://127.0.0.1:19322/json/list')
  ).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let seq = 0;
  const pending = new Map();
  ws.onmessage = ({ data }) => {
    const r = JSON.parse(data);
    pending.get(r.id)?.(r);
    pending.delete(r.id);
  };
  const send = (method, params) =>
    new Promise((resolve) => {
      pending.set(++seq, resolve);
      ws.send(JSON.stringify({ id: seq, method, params }));
    });
  const run = async (expression) => {
    const { result, error } = await send('Runtime.evaluate', {
      expression,
      returnByValue: true,
    });
    if (error || result.exceptionDetails)
      throw Error(JSON.stringify(error || result.exceptionDetails));
    return result.result.value;
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function until(check, ms = 10000) {
    const end = Date.now() + ms;
    do {
      if (await check()) return;
      await wait(220);
    } while (Date.now() < end);
    throw Error('MuMu timeout: ' + String(check).slice(0, 90));
  }
  function locator(selector, fragment) {
    const expr =
      'Array.from(document.querySelectorAll(' +
      JSON.stringify(selector.replaceAll(':visible', '')) +
      ')).filter(x=>x.getClientRects().length' +
      (fragment ? '&&x.innerText.trim()===' + JSON.stringify(fragment) : '') +
      ')';
    const apply = (fn, value) =>
      run('(' + fn + ')(' + expr + '[0],' + JSON.stringify(value) + ')');
    const waitFor = () => until(() => run(expr + '.length'));
    const obj = {
      first: () => obj,
      filter: ({ hasText }) => locator(selector, hasText),
      count: () => run(expr + '.length'),
      waitFor,
      evaluate: apply,
      allTextContents: () => run(expr + '.map(x=>x.textContent)'),
      click: async () => {
        await waitFor();
        await apply((el) => el.click());
        await wait(200);
      },
      fill: (v) =>
        apply((el, x) => {
          el.value = x;
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }, v),
      selectOption: (v) =>
        apply((el, x) => {
          el.value = x;
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }, v),
    };
    return obj;
  }
  return {
    close: () => ws.close(),
    locator,
    getByText: (s) => locator('button', s),
    evaluate: (fn) => run('(' + fn + ')()'),
    waitForTimeout: wait,
    waitForSelector: (s, o) => until(() => locator(s).count(), o?.timeout),
    waitForFunction: (fn, arg, o) =>
      until(() => run('(' + fn + ')()'), o?.timeout),
    screenshot: async ({ path }) =>
      writeFileSync(
        path,
        execFileSync(
          'D:/MuMuPlayer/nx_main/adb.exe',
          ['-s', '127.0.0.1:16384', 'exec-out', 'screencap', '-p'],
          { maxBuffer: 12000000 },
        ),
      ),
  };
}
