// Needs Node 20.6+. .env: ANTHROPIC_API_KEY=...  APP_TOKEN=(long random code)   Run: node --env-file=.env ai-server.js
const http = require('http');
const {ANTHROPIC_API_KEY: KEY, APP_TOKEN: CODE, MODEL = 'claude-sonnet-5-6', PORT = 8787} = process.env;
if (!KEY || !CODE || CODE.length < 16) throw new Error('Set ANTHROPIC_API_KEY and APP_TOKEN (16+ characters)');
let count = 0; setInterval(() => count = 0, 60000);
http.createServer((q, r) => {
  r.setHeader('Access-Control-Allow-Origin', '*'); r.setHeader('Access-Control-Allow-Headers', 'content-type,x-app-token');
  const send = (n, o) => { r.writeHead(n, {'Content-Type':'application/json'}); r.end(JSON.stringify(o)); };
  if (q.method === 'OPTIONS') return send(204, {});
  if (q.method !== 'POST' || q.url !== '/ai') return send(404, {error:'Not found'});
  if (++count > 20) return send(429, {error:'Too many requests. Wait a minute.'});
  if (q.headers['x-app-token'] !== CODE) return send(401, {error:'Wrong access code'});
  let body = ''; q.on('data', d => { body += d; if (body.length > 500000) q.destroy(); });
  q.on('end', async () => {
    try {
      const a = await fetch('https://api.anthropic.com/v1/messages', {method:'POST', signal:AbortSignal.timeout(110000),
        headers:{'content-type':'application/json', 'x-api-key':KEY, 'anthropic-version':'2023-06-01'},
        body:JSON.stringify({model:MODEL, max_tokens:16000, messages:[{role:'user', content:JSON.parse(body).prompt}]})});
      const d = await a.json();
      if (!a.ok) return send(a.status, {error:d.error?.message || 'AI provider error'});
      if (d.stop_reason === 'max_tokens') return send(502, {error:'Answer was too long. Ask for a smaller change.'});
      send(200, {text:d.content.filter(c => c.type === 'text').map(c => c.text).join('')});
    } catch (e) { send(502, {error:'Could not reach the AI provider'}); }
  });
}).listen(PORT, () => console.log('AI server on port ' + PORT));
