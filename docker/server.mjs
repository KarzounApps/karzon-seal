import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleRequest } from '../dist/server/handler.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_DIR = path.resolve(__dirname, '../dist/client');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

function getMimeType(filePath) {
  return MIME_TYPES[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream';
}

async function serveStaticAsset(request) {
  const url = new URL(request.url);
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(url.pathname);
  } catch {
    return new Response('Bad Request', { status: 400 });
  }

  const normalized = path.normalize(decodedPath).replace(/^(\.\.(\/|\\|$))+/, '');
  let targetPath = path.join(CLIENT_DIR, normalized === '/' ? 'index.html' : normalized);

  // Prevent directory traversal outside dist/client
  if (!targetPath.startsWith(CLIENT_DIR)) {
    return new Response('Forbidden', { status: 403 });
  }

  let fileFound = false;
  try {
    const info = await stat(targetPath);
    if (info.isFile()) {
      fileFound = true;
    }
  } catch {
    fileFound = false;
  }

  if (!fileFound) {
    // SPA fallback for client routes; return 404 for missing static asset files with extensions
    if (path.extname(targetPath) !== '') {
      return new Response('Not Found', { status: 404 });
    }
    targetPath = path.join(CLIENT_DIR, 'index.html');
  }

  const content = await readFile(targetPath);
  const headers = new Headers({
    'Content-Type': getMimeType(targetPath),
  });

  if (targetPath.includes(`${path.sep}assets${path.sep}`)) {
    headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  } else {
    headers.set('Cache-Control', 'no-cache');
  }

  return new Response(request.method === 'HEAD' ? null : content, {
    status: 200,
    headers,
  });
}

const workerEnv = {
  MASTER_ENCRYPTION_KEY: process.env.MASTER_ENCRYPTION_KEY,
  ENCRYPTION_KEYS: process.env.ENCRYPTION_KEYS,
  ACTIVE_KEY_ID: process.env.ACTIVE_KEY_ID,
  MAX_SECRET_BYTES: process.env.MAX_SECRET_BYTES,
  ASSETS: {
    fetch: (input) => {
      const req = input instanceof Request ? input : new Request(input);
      return serveStaticAsset(req);
    },
  },
};

const MAX_INCOMING_STREAM_BYTES = 128 * 1024;

const server = http.createServer(async (req, res) => {
  try {
    const proto = req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
    const host = req.headers.host ?? '127.0.0.1';
    const url = new URL(req.url ?? '/', `${proto}://${host}`);

    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (value === undefined) continue;
      if (Array.isArray(value)) {
        for (const item of value) headers.append(key, item);
      } else {
        headers.set(key, value);
      }
    }

    const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
    let bodyBuffer = undefined;

    if (hasBody) {
      const chunks = [];
      let total = 0;
      for await (const chunk of req) {
        total += chunk.length;
        if (total > MAX_INCOMING_STREAM_BYTES) {
          res.statusCode = 413;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(
            JSON.stringify({
              error: {
                code: 'PAYLOAD_TOO_LARGE',
                message: 'Request payload exceeds the maximum allowed size.',
              },
            }),
          );
          req.destroy();
          return;
        }
        chunks.push(chunk);
      }
      bodyBuffer = Buffer.concat(chunks);
    }

    const webRequest = new Request(url.toString(), {
      method: req.method,
      headers,
      body: hasBody ? bodyBuffer : undefined,
    });

    const webResponse = await handleRequest(webRequest, workerEnv);

    res.statusCode = webResponse.status;
    webResponse.headers.forEach((value, key) => {
      res.setHeader(key, value);
    });

    const responseBuffer = Buffer.from(await webResponse.arrayBuffer());
    res.end(responseBuffer);
  } catch {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(
      JSON.stringify({
        error: {
          code: 'INTERNAL_ERROR',
          message: 'An unexpected error occurred.',
        },
      }),
    );
  }
});

const port = Number.parseInt(process.env.PORT ?? '8787', 10);
const host = process.env.HOST ?? '0.0.0.0';

server.listen(port, host, () => {
  process.stdout.write(`Karzoun Seal listening on http://${host}:${port}\n`);
});

function shutdown() {
  server.close(() => process.exit(0));
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
