// Optional local adapter for PIQO DEV. Never forward cookies, user headers or arbitrary URLs.
import { createServer } from 'node:http';

createServer(async (req, res) => {
  const end = (status, data = '') => { res.statusCode = status; res.end(data); };
  if (req.headers.host !== '127.0.0.1:3086' || req.method !== 'POST' ||
      req.headers['x-piqo-dev'] !== '1' ||
      (req.headers.origin && !/^chrome-extension:\/\/[a-p]{32}$/.test(req.headers.origin))) return end(403);
  if (!['/emalls', '/masterkala'].includes(req.url)) return end(404);
  try {
    let query = '';
    req.setEncoding('utf8');
    for await (const chunk of req) {
      query += chunk;
      if (query.length > 512) return end(413);
    }
    if (!query.trim()) return end(400);
    const emalls = req.url === '/emalls';
    const url = emalls ? 'https://emalls.ir/لیست-قیمت~skey~' + encodeURIComponent(query)
      : 'https://masterkala.com/api/2.1.1.0.0/?route=product/searchproduct';
    const response = await fetch(url, {
      redirect: 'error', signal: AbortSignal.timeout(5500),
      ...(!emalls && { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ v: '1.2', query, from: 0, limit: 12, filter: '' }) }),
    });
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', emalls ? 'text/plain; charset=utf-8' : 'application/json');
    end(response.status, await response.text());
  } catch (error) { end(error.name === 'TimeoutError' ? 504 : 502); }
}).listen(3086, '127.0.0.1', () => console.log('PIQO DEV store search on 127.0.0.1:3086'));
