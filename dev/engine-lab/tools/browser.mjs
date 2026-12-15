// Carga la extensión de laboratorio en Chrome sin red y convierte DOCX con LibreOffice WASM.
// Uso: node browser.mjs <ext> <salida> <docx>...
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createRequire } from 'node:module';
import { normalizeDocx } from '../../../js/docx-normalize.js';

// LAB_NORMALIZE=1 aplica js/docx-normalize.js a cada DOCX antes de convertirlo.
const { JSZip } = createRequire(import.meta.url)('../../../tools/fixture-utils.cjs');
async function load(input) {
  const bytes = await readFile(input);
  if (process.env.LAB_NORMALIZE !== '1') return { bytes };
  const zip = await JSZip.loadAsync(bytes);
  const applied = await normalizeDocx(zip);
  return { bytes: await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }), applied };
}

const [ext, out, ...inputs] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const temp = await mkdtemp(path.join(os.tmpdir(), 'pdedalo-lo-'));
const child = spawn(process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--remote-debugging-pipe',
  '--enable-unsafe-extension-debugging', '--no-first-run', '--disable-background-networking',
  '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND', '--headless=new',
  `--user-data-dir=${path.join(temp, 'profile')}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
let seq = 0, buf = '';
const waiting = new Map();
const console_ = [];
child.stdio[4].setEncoding('utf8');
child.stdio[4].on('data', chunk => {
  buf += chunk; let end;
  while ((end = buf.indexOf('\0')) >= 0) {
    const m = JSON.parse(buf.slice(0, end)); buf = buf.slice(end + 1);
    if (m.id) waiting.get(m.id)?.(m);
    if (m.method === 'Target.attachedToTarget') { console_.push('attached ' + m.params.targetInfo.type); const sid = m.params.sessionId; const id2 = ++seq; child.stdio[3].write(JSON.stringify({ id: id2, method: 'Runtime.enable', sessionId: sid }) + '\0'); const id3 = ++seq; child.stdio[3].write(JSON.stringify({ id: id3, method: 'Target.setAutoAttach', params: { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }, sessionId: sid }) + '\0'); }
    if (m.method === 'Runtime.consoleAPICalled') console_.push('log ' + m.params.type + ' ' + m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 200));
    if (m.method === 'Runtime.exceptionThrown') console_.push('EXC ' + m.params.exceptionDetails.text + ' ' + (m.params.exceptionDetails.exception?.description ?? ''));
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) console_.push(m.params.type + ' ' + m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 300));
  }
});
const send = (method, params = {}, sessionId, ms = 60_000) => new Promise((resolve, reject) => {
  const id = ++seq;
  const timer = setTimeout(() => { waiting.delete(id); reject(new Error('Tiempo agotado ' + method)); }, ms);
  waiting.set(id, ({ result, error }) => { clearTimeout(timer); waiting.delete(id); error ? reject(new Error(method + ': ' + error.message)) : resolve(result); });
  child.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
});
const evaluate = async (sessionId, expression, ms = 60_000) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId, ms);
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
const report = { inputs: [] };
try {
  await delay(1500);
  const { id } = await send('Extensions.loadUnpacked', { path: path.resolve(ext) });
  const { targetId } = await send('Target.createTarget', { url: `chrome-extension://${id}/${process.env.LAB_PAGE ?? 'sandbox-lab.html'}` });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Runtime.enable', {}, sessionId);
  await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }, sessionId);
  const start = Date.now();
  let state;
  do { await delay(2000); state = await evaluate(sessionId, 'globalThis.labState'); }
  while (state && !state.ready && !state.error && Date.now() - start < Number(process.env.LAB_WAIT ?? 900_000));
  report.state = state;
  report.progress = await evaluate(sessionId, 'globalThis.labProgress ?? []');
  report.wallInitMs = Date.now() - start;
  console.log('estado', JSON.stringify(state), 'ms', report.wallInitMs);
  if (state?.ready) for (const input of inputs) {
    const name = path.basename(input);
    const { bytes, applied } = await load(input);
    if (applied) console.log(JSON.stringify({ name, normalized: applied }));
    const b64 = bytes.toString('base64');
    try {
      const r = await evaluate(sessionId, `labConvert(${JSON.stringify(b64)}, ${JSON.stringify(name)})`, Number(process.env.LAB_CONVERT ?? 300_000));
      await writeFile(path.join(out, name.replace(/\.docx$/i, '.pdf')), Buffer.from(r.pdf, 'base64'));
      report.inputs.push({ name, ok: true, ms: r.ms, memMB: r.memMB });
    } catch (e) { report.inputs.push({ name, ok: false, error: String(e.message).slice(0, 300) }); }
    console.log(JSON.stringify(report.inputs.at(-1)));
  }
} catch (e) { report.fatal = String(e.message); console.log('fatal', e.message); }
report.console = console_.slice(0, 40);
await writeFile(path.join(out, 'browser.json'), JSON.stringify(report, null, 2));
console.log('consola:', console_.slice(0, 15).join('\n'));
child.kill();
process.exit(0);
