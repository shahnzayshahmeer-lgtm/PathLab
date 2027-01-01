// Vercel uses the same compiled C++17 implementation as server.py.
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { spawn } = require('node:child_process');
const bundled = path.join(__dirname, '..', 'engine', 'dijkstra-linux-x64');
let executable;
function enginePath() {
  if (executable) return executable;
  fs.accessSync(bundled, fs.constants.R_OK);
  // The function bundle may be mounted read-only: copy to executable /tmp.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pathlab-'));
  executable = path.join(dir, 'dijkstra');
  fs.copyFileSync(bundled, executable);
  fs.chmodSync(executable, 0o700);
  return executable;
}
function fail(message) { const e = new Error(message); e.status = 400; throw e; }
function object(data) { if (!data || typeof data !== 'object' || Array.isArray(data)) fail('Request must be an object.'); }
const valid = (x, min, max) => Number.isInteger(x) && x >= min && x <= max;
function graphInput(data) {
  object(data);
  const { n, source, edges, runs = 5 } = data;
  if (!valid(n, 1, 30)) fail('Visual graph must contain 1 to 30 vertices.');
  if (!valid(source, 0, n-1)) fail('Select a valid source vertex.');
  if (!Array.isArray(edges) || edges.length > 150) fail('Visual graph supports at most 150 directed edges.');
  if (!valid(runs, 1, 100)) fail('Benchmark runs must be 1 to 100.');
  const seen = new Set();
  const lines = [n + ' ' + edges.length + ' ' + source + ' ' + runs];
  for (const edge of edges) {
    if (!Array.isArray(edge) || edge.length !== 3 || !edge.every(Number.isInteger)) fail('Each edge must contain three integers.');
    const [u, v, w] = edge;
    if (!valid(u,0,n-1) || !valid(v,0,n-1) || u===v || !valid(w,0,1000000)) fail('Invalid edge: use different vertices and weight 0–1,000,000.');
    const key = u + ',' + v;
    if (seen.has(key)) fail('Duplicate directed edge.');
    seen.add(key);
    lines.push(edge.join(' '));
  }
  return lines.join('\n') + '\n';
}
function benchmarkInput(data) {
  object(data);
  const { vertices:n=10000, edges:m=40000, runs=5 } = data;
  if (!valid(n,2,10000)) fail('Vertices must be 2 to 10,000.');
  if (!valid(m,n-1,Math.min(200000,n*(n-1)))) fail('Edges must be at least vertices-1 and at most 200,000.');
  if (!valid(runs,1,20)) fail('Benchmark runs must be 1 to 20.');
  return [n,m,runs,2026].join(' ') + '\n';
}
function run(mode, input, timeout) {
  return new Promise((resolve,reject) => {
    let out='', err='';
    const child = spawn(enginePath(), [mode], { stdio: ['pipe','pipe','pipe'] });
    const timer = setTimeout(() => child.kill('SIGKILL'), timeout);
    child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
    child.stdout.on('data', d => { out += d; if (out.length > 1048576) child.kill('SIGKILL'); });
    child.stderr.on('data', d => { err += d; if (err.length > 65536) child.kill('SIGKILL'); });
    child.on('error', e => { clearTimeout(timer); reject(e); });
    child.stdin.on('error', () => {});
    child.on('close', code => {
      clearTimeout(timer);
      if (code !== 0) return reject(new Error(err.trim() || 'C++ engine stopped or timed out.'));
      try { resolve(JSON.parse(out)); } catch (e) { reject(e); }
    });
    child.stdin.end(input);
  });
}
function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Cache-Control','no-store');
  res.end(JSON.stringify(data));
}
async function requestBody(req) {
  let data = req.body;
  if (data === undefined) {
    const chunks = []; let total = 0;
    for await (const chunk of req) {
      const b = Buffer.from(chunk); total += b.length;
      if (total > 32768) fail('Invalid request length.');
      chunks.push(b);
    }
    data = Buffer.concat(chunks).toString('utf8');
  }
  if (Buffer.isBuffer(data)) data = data.toString('utf8');
  if (typeof data === 'string') {
    if (Buffer.byteLength(data) < 1 || Buffer.byteLength(data) > 32768) fail('Invalid request length.');
    try { data = JSON.parse(data); } catch { fail('Invalid JSON.'); }
  } else if (data === undefined || Buffer.byteLength(JSON.stringify(data)) > 32768) fail('Invalid request length.');
  return data;
}
function endpoint(mode) {
  return async (req,res) => {
    if (req.method !== 'POST') { res.setHeader('Allow','POST'); return send(res,405,{error:'Use POST.'}); }
    try {
      const data=await requestBody(req);
      const large=mode==='--large-benchmark-json';
      const input=large?benchmarkInput(data):graphInput(data);
      return send(res,200,await run(mode,input,large?55000:15000));
    } catch(e) {
      if (e.status===400) return send(res,400,{error:e.message});
      console.error(e);
      return send(res,500,{error:'C++ engine could not complete the calculation.'});
    }
  };
}
module.exports = { endpoint, send, enginePath };
