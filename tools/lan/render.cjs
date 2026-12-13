const { chromium } = require('playwright-core');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { once } = require('node:events');

const args = process.argv.slice(2);
const film = ['chegada','taca','avatares'].includes(args[0]) ? args.shift() : 'mix';
const imports = {
  three: './node_modules/three/build/three.module.js'
};

const server = http.createServer((req, res) => {
  if (req.url === '/?film='+film) {
    res.setHeader('Content-Type', 'text/html');
    return res.end(`<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">
      <script type="importmap">${JSON.stringify({imports})}</script>
      <script type="module" src="./${film === 'mix' ? 'scene' : 'journey'}.mjs"></script>`);
  }
  const name = req.url.slice(1);
  if (!/^((scene|studio|journey)\.mjs|node_modules\/(three|mediabunny)\/[\w./-]+\.m?js)$/.test(name) || name.includes('..')) {
    return res.writeHead(404).end();
  }
  const file = path.join(__dirname, name);
  if (!fs.existsSync(file)) return res.writeHead(404).end();
  res.setHeader('Content-Type', 'text/javascript');
  fs.createReadStream(file).pipe(res);
});

async function render() {
  const browser = await chromium.launch({channel:'chrome',args:['--enable-gpu']});
  try {
    server.listen(0, '127.0.0.1');
    await once(server,'listening');
    const page = await browser.newPage({viewport:{width:1080,height:1080}});
    page.on('pageerror', console.error);
    page.on('console', message => console.log(message.text()));
    await page.goto('http://127.0.0.1:' + server.address().port+'/?film='+film);
    await page.waitForFunction(() => window.renderAt != null);
    const times = args.map(Number);
    if (times.length) {
      for (const time of times) {
        if (!Number.isFinite(time) || time < 0 || time > 12) throw Error('Use segundos entre 0 e 12.');
        const png = await page.evaluate(t => window.renderAt(t), time);
        fs.writeFileSync(path.join(__dirname, 'frame-'+time+'.png'), Buffer.from(png.split(',')[1],'base64'));
      }
      return;
    }
    const poster = await page.evaluate(seconds => {
      window.renderAt(seconds);
      return document.querySelector('canvas').toDataURL('image/webp',.9);
    }, film === 'taca' ? 4.25 : film === 'chegada' ? 3.15 : 0);
    if (film === 'avatares') {
      fs.writeFileSync(path.join(__dirname, film+'.webp'), Buffer.from(poster.split(',')[1],'base64'));
      return;
    }
    const mp4 = await page.evaluate(() => window.recordFilm());
    fs.writeFileSync(path.join(__dirname,film+'-poster.webp'), Buffer.from(poster.split(',')[1],'base64'));
    fs.writeFileSync(path.join(__dirname,film+'.mp4'), Buffer.from(mp4,'base64'));
  } finally {
    await browser.close();
    server.close();
  }
}

render().catch(error => { console.error(error); process.exitCode=1; });
