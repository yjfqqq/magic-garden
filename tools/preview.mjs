import { createServer } from 'node:http';
import { existsSync, readFile } from 'node:fs';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../build/web-mobile');
if (!existsSync(resolve(root, 'index.html'))) {
    console.error('请先在 Cocos Creator 构建 Web Mobile，输出到 build/web-mobile。');
    process.exit(1);
}
const port = Number(process.env.PORT || 7539);
const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css',
    '.json':'application/json', '.wasm':'application/wasm', '.png':'image/png', '.jpg':'image/jpeg' };

const server = createServer((req, res) => {
    let path;
    try {
        const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1/').pathname);
        path = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    } catch { res.writeHead(400).end(); return; }
    if (!path.startsWith(root + sep)) { res.writeHead(403).end(); return; }
    readFile(path, (err, bytes) => {
        if (err) { res.writeHead(404).end(); return; }
        if (path === resolve(root, 'index.html')) {
            bytes = bytes.toString().replace(/<title>.*?<\/title>/, '<title>魔法花园</title>')
                .replace('</head>', '<link rel="icon" href="data:,"></head>');
        }
        res.writeHead(200, { 'Content-Type': types[extname(path)] || 'application/octet-stream',
            'Cache-Control':'no-cache' }).end(bytes);
    });
});
server.listen(port, '127.0.0.1', () => console.log('魔法花园  http://127.0.0.1:' + port + '/'));
