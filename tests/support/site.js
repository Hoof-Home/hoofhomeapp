// Serves a built copy of the app on this computer, the way GitHub Pages serves the live one: text is zipped, and an
// address inside the app (/yard/billing) gets the app's page. A test can also make it slow, broken, down or updated.
const fs = require('fs');
const http = require('http');
const path = require('path');
const zlib = require('zlib');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
};
const CODE = /entry-[0-9a-f]+\.js/g;

/** Starts one. Port 0 means any that's free. `inside` is what it answers for an address inside the app: GitHub says 404. */
module.exports = async function startSite(dir, { port = 0, inside = 200 } = {}) {
  const site = {
    /** Hangs up on everyone. */
    down: false,
    /** Gives an error page instead of the app's. */
    broken: false,
    /** Milliseconds the app's page takes to come. */
    slow: 0,
    /** Set to letters and numbers for a new version: the same code under a new name, which says so in window.version. */
    version: '',
    /** What to give for an address, instead of what's in the folder. */
    files: {},
  };
  const zipped = new Map();
  const [entry] = fs.readdirSync(path.join(dir, '_expo/static/js/web')).filter((f) => f.match(CODE));

  const answer = async (req, res) => {
    if (site.down) return req.socket.destroy();
    const at = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (at in site.files)
      return res.writeHead(200, { 'content-type': TYPES[path.extname(at)] ?? TYPES['.html'] }).end(site.files[at]);
    let file = path.join(dir, at);
    const code = !!at.match(CODE);
    if (site.version && code) {
      if (!at.endsWith(`entry-${site.version}.js`))
        return res.writeHead(404, { 'content-type': TYPES['.html'] }).end('Not found');
      file = path.join(path.dirname(file), entry);
    }
    // A folder with a page of its own, such as /unsent/, which is also what /unsent gets.
    if (at !== '/' && fs.existsSync(path.join(file, 'index.html'))) {
      if (!at.endsWith('/')) return res.writeHead(301, { location: `${at}/` }).end();
      file = path.join(file, 'index.html');
    }
    const there = file.startsWith(dir + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile();
    if (!there) file = path.join(dir, 'index.html');
    const page = file.endsWith('.html');
    if (page && site.broken)
      return res.writeHead(503, { 'content-type': TYPES['.html'] }).end('Sorry, this site is having problems');
    if (page && site.slow) await new Promise((go) => setTimeout(go, site.slow));

    const head = {
      'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream',
      'cache-control': page ? 'no-cache' : 'max-age=600',
    };
    const status = there || at === '/' ? 200 : inside;
    let body = fs.readFileSync(file);
    if (site.version && page) body = Buffer.from(String(body).replace(CODE, `entry-${site.version}.js`));
    if (site.version && code) body = Buffer.concat([body, Buffer.from(`\n;window.version = '${site.version}';`)]);
    if (/png|jpeg|icon/.test(head['content-type']) || !/gzip/.test(req.headers['accept-encoding']))
      return res.writeHead(status, head).end(body);
    const name = file + site.version;
    if (!zipped.has(name)) zipped.set(name, zlib.gzipSync(body));
    res.writeHead(status, { ...head, 'content-encoding': 'gzip' }).end(zipped.get(name));
  };

  const server = http.createServer((req, res) => void answer(req, res));
  await new Promise((go, stop) => server.once('error', stop).listen(port, '127.0.0.1', go));
  site.url = `http://127.0.0.1:${server.address().port}`;
  site.close = () => {
    server.closeAllConnections();
    server.close();
  };
  return site;
};
