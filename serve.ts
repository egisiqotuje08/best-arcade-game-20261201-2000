// NOVA DRIFT local static server for play-testing game/.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), 'game');
const portIndex = process.argv.indexOf('--port');
const portValue = portIndex === -1 ? undefined : process.argv[portIndex + 1];
const port = portValue === undefined ? 8080 : Number(portValue);

const mimeTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

const server = createServer(async (req, res) => {
  try {
    const requestUrl = new URL(req.url ?? '/', 'http://localhost');
    let pathname = decodeURIComponent(requestUrl.pathname);
    if (pathname === '/') pathname = '/index.html';

    const normalizedPath = normalize(pathname);
    const safePath = normalizedPath
      .replace(/^(?:\.\.(?:[\/\\]|$))+/, '')
      .replace(/^[\/\\]+/, '');
    const filePath = join(root, safePath);
    const contents = await readFile(filePath);

    res.writeHead(200, {
      'Content-Type': mimeTypes[extname(filePath).toLowerCase()] ?? 'application/octet-stream',
    });
    res.end(contents);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found\n');
  }
});

server.listen(port, () => {
  console.log(`NOVA DRIFT served at http://localhost:${port}/`);
});
