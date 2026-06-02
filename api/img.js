// Proxy image : /api/img?u=ENCODED_URL
export default async function handler(req, res) {
  const u = req.query.u;
  if (!u) { res.status(400).send('missing u'); return; }
  let url;
  try {
    url = new URL(u);
    if (!url.hostname.endsWith('celinni.com')) {
      res.status(403).send('host not allowed'); return;
    }
  } catch (e) { res.status(400).send('bad url'); return; }
  try {
    const upstream = await fetch(url.toString(), {
      headers: {
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36',
        'Accept': 'image/webp,image/*,*/*;q=0.8',
      },
    });
    if (!upstream.ok) { res.status(upstream.status).send('upstream '+upstream.status); return; }
    const ct = upstream.headers.get('content-type') || 'image/jpeg';
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.setHeader('Content-Type', ct);
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.status(200).send(buf);
  } catch (e) { res.status(500).send('proxy error: '+e.message); }
}
