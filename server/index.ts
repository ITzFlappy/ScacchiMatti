import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { OnlineGame } from './game.ts';
import { RequestError, Rooms } from './rooms.ts';

const rooms = new Rooms(mode => new OnlineGame(mode));
setInterval(() => rooms.cleanup(Date.now()), 60_000).unref();

const mime: Record<string, string> = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8', png: 'image/png'
};

function json(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function readBody(req: IncomingMessage) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new RequestError(415, 'È richiesto JSON.');
  }
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > 8192) {
      req.resume();
      throw new RequestError(413, 'Richiesta troppo grande.');
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new RequestError(400, 'JSON non valido.');
  }
}

// All clients share the same loopback listener. Limit room allocation separately.
let windowStart = Date.now();
let requests = 0;
let creations = 0;
function limit(route: string) {
  const now = Date.now();
  if (now - windowStart >= 60_000) {
    windowStart = now;
    requests = creations = 0;
  }
  if (++requests > 2400 || (route === 'create' && ++creations > 30)) {
    throw new RequestError(429, 'Troppe richieste. Riprova tra poco.');
  }
}

const server = createServer({ requestTimeout: 10_000, headersTimeout: 5000 }, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  try {
    const host = req.headers.host;
    if ((host !== '127.0.0.1:4175' && host !== 'localhost:4175') ||
        (req.headers.origin !== undefined && req.headers.origin !== 'http://' + host)) {
      throw new RequestError(403, 'Origine non consentita.');
    }
    const path = (req.url ?? '').split('?')[0];
    const route = /^\/api\/(create|join|state|action|leave)$/.exec(path)?.[1];
    if (route) {
      if (req.method !== 'POST') throw new RequestError(405, 'È richiesto POST.');
      limit(route);
      const body = await readBody(req);
      json(res, 200, rooms.handle(route, body));
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new RequestError(405, 'Metodo non consentito.');
    const file = ['/', '/online', '/online/', '/index.html'].includes(path) ? '/index.html' : path;
    if (file !== '/index.html' && !/^\/(assets\/[\w-]+\.(js|css)|(pieces|backgrounds)\/[\w-]+\.png)$/.test(file)) {
      throw new RequestError(404, 'Risorsa non trovata.');
    }
    const data = await readFile(new URL('../dist' + file, import.meta.url)).catch(() => {
      throw new RequestError(404, 'Risorsa non trovata.');
    });
    res.writeHead(200, { 'Content-Type': mime[file.split('.').at(-1)!] });
    res.end(data);
  } catch (error) {
    if (error instanceof RequestError) json(res, error.status, { error: error.message });
    else json(res, 500, { error: 'Errore interno.' });
  }
});
server.maxConnections = 64;
server.listen(4175, '127.0.0.1');
