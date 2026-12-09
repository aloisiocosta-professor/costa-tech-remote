import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { deflateSync, crc32 } from 'node:zlib';

const pngChunk = (id, bytes) => {
  const info = Buffer.concat([Buffer.from(id), bytes]);
  const size = Buffer.alloc(4), crc = Buffer.alloc(4);
  size.writeUInt32BE(bytes.length); crc.writeUInt32BE(crc32(info));
  return Buffer.concat([size, info, crc]);
};
export function demoCapture() {
  let step = 0;
  return {
    type: 'image/png', mode: 'demo', close() {},
    async next() {
      const w = 320, h = 180, raw = Buffer.alloc((w * 3 + 1) * h);
      const colors = [[13,26,39],[29,119,112],[237,197,95],[226,106,89]];
      for (let y = 0; y < h; ++y) for (let x = 0; x < w; ++x) {
        const pos = y * (w * 3 + 1) + x * 3 + 1;
        const [r,g,b] = colors[y > 134 ? 0 : Math.floor(((x + step * 8) % w) / 80)];
        raw[pos] = r; raw[pos+1] = g; raw[pos+2] = b;
      }
      step++;
      const header = Buffer.alloc(13);
      header.writeUInt32BE(w); header.writeUInt32BE(h,4);
      header[8] = 8; header[9] = 2;
      return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
        pngChunk('IHDR',header),pngChunk('IDAT',deflateSync(raw)),pngChunk('IEND',Buffer.alloc(0))]);
    }
  };
}
export function decodeCaptureLine(line) {
  if (line==='ERROR') throw new Error('CAPTURA_WINDOWS_FALHOU');
  if (!line.startsWith('JPEG:') || line.length>4_000_010) throw new Error('QUADRO_INVALIDO');
  const bytes=Buffer.from(line.slice(5),'base64');
  if (bytes.length<4 || bytes[0]!==255 || bytes[1]!==216 ||
      bytes.at(-2)!==255 || bytes.at(-1)!==217) throw new Error('QUADRO_INVALIDO');
  return bytes;
}
export function windowsCapture() {
  if (process.platform !== 'win32') throw new Error('CAPTURA_EXIGE_WINDOWS');
  const script = fileURLToPath(new URL('../native/capture.ps1', import.meta.url));
  const powershell = join(process.env.SystemRoot || 'C:\\Windows', 'System32',
    'WindowsPowerShell', 'v1.0', 'powershell.exe');
  return captureWorker(()=>spawn(powershell,
    ['-NoLogo','-NoProfile','-NonInteractive','-STA','-File',script],
    {windowsHide:true,stdio:['pipe','pipe','ignore']}));
}
export function captureWorker(spawnWorker,timeoutMs=6000) {
  let worker, pending;
  function cancel(code) {
    if (!pending) return;
    const { reject, timer } = pending; pending = undefined;
    clearTimeout(timer); reject(new Error(code));
  }
  function open() {
    const child=spawnWorker();
    worker = child;
    const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
    lines.on('line', line => {
      if (!pending || child !== worker) return;
      let bytes;
      try { bytes=decodeCaptureLine(line); }
      catch (error) { return cancel(error.message); }
      const { resolve, timer } = pending; pending = undefined;
      clearTimeout(timer); resolve(bytes);
    });
    const lost = () => {
      if (child === worker) {
        worker = undefined; cancel('CAPTURA_WINDOWS_INDISPONIVEL');
      }
    };
    child.on('error',lost); child.stdin.on('error',lost); child.on('close',lost);
    return child;
  }
  return {
    type: 'image/jpeg', mode: 'screen',
    next() {
      if (pending) return Promise.reject(new Error('CAPTURA_OCUPADA'));
      const child = worker ?? open();
      return new Promise((resolve,reject) => {
        const timer = setTimeout(() => {
          cancel('CAPTURA_WINDOWS_TIMEOUT');
          if (worker === child) worker = undefined;
          child.kill();
        }, timeoutMs);
        pending = { resolve,reject,timer };
        child.stdin.write('FRAME\n');
      });
    },
    close() { cancel('CAPTURA_ENCERRADA'); worker?.kill(); worker = undefined; }
  };
}
