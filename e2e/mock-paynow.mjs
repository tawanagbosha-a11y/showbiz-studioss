// Local stand-in for paynow.co.zw (end-to-end tests only): same form protocol and SHA512 hash.
// Mobile: 0771111111 pays after 3 s, 0773333333 cancels. Card: a page with a "Pay now" button.
import http from 'node:http';
import crypto from 'node:crypto';
const KEY = process.env.MOCK_KEY || 'e2e-paynow-key';
const PORT = Number(process.env.MOCK_PORT || 3999);
const txns = new Map();
const hash = (pairs) => crypto.createHash('sha512').update(pairs.filter(([k]) => k !== 'hash').map(([, v]) => v).join('') + KEY).digest('hex').toUpperCase();
const sign = (pairs) => new URLSearchParams([...pairs, ['hash', hash(pairs)]]).toString();
const body = (req) => new Promise((r) => { let s = ''; req.on('data', (c) => (s += c)); req.on('end', () => r(s)); });
const statusMsg = (t) => sign([['reference', t.reference], ['paynowreference', t.ref], ['amount', t.amount], ['status', t.status], ['pollurl', t.poll]]);
async function notify(t) {
  const r = await fetch(t.resulturl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: statusMsg(t) });
  console.log('[mock] webhook', t.reference, t.status, '→', r.status);
}
http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (req.method === 'POST' && (url.pathname === '/interface/initiatetransaction' || url.pathname === '/interface/remotetransaction')) {
    const raw = await body(req); const pairs = [...new URLSearchParams(raw).entries()];
    const given = new URLSearchParams(raw).get('hash');
    if (given !== hash(pairs)) { res.end('status=Error&error=Invalid%20hash'); return; }
    const p = Object.fromEntries(pairs); const id = `g${txns.size + 1}`;
    const t = { ...p, ref: String(1000000 + txns.size), status: 'Sent', poll: `http://localhost:${PORT}/interface/checkpayment/?guid=${id}` };
    txns.set(id, t);
    console.log('[mock] new', url.pathname.split('/').pop(), p.reference, p.amount, p.method || 'web', p.phone || '');
    if (url.pathname.endsWith('remotetransaction')) {
      // Simulate the client entering their PIN: 0771111111 succeeds, 0773333333 cancels
      setTimeout(() => { t.status = p.phone === '0773333333' ? 'Cancelled' : 'Paid'; notify(t); }, 3000);
      res.end(sign([['status', 'Ok'], ['instructions', 'Dial *151*2*4# and enter your EcoCash PIN'], ['paynowreference', t.ref], ['pollurl', t.poll]]));
    } else {
      res.end(sign([['status', 'Ok'], ['browserurl', `http://localhost:${PORT}/payment/${id}`], ['pollurl', t.poll]]));
    }
    return;
  }
  if (req.method === 'POST' && url.pathname === '/interface/checkpayment/') {
    const t = txns.get(url.searchParams.get('guid'));
    res.end(t ? statusMsg(t) : 'status=Error&error=not%20found'); return;
  }
  const m = url.pathname.match(/^\/payment\/(g\d+)$/);
  if (m && txns.has(m[1])) {
    const t = txns.get(m[1]);
    if (req.method === 'POST') { t.status = 'Paid'; await notify(t); res.writeHead(302, { Location: t.returnurl }); res.end(); return; }
    res.setHeader('Content-Type', 'text/html');
    res.end(`<h1>Mock Paynow</h1><p>Pay $${t.amount} for ${t.reference}</p><form method="post"><input name="card" placeholder="card number"><button>Pay now</button></form>`);
    return;
  }
  res.writeHead(404); res.end();
}).listen(PORT, () => console.log('[mock] Paynow on', PORT));
