// Run against a local SPvsHK server. No input, account or room needed.
const { chromium } = require(process.env.SVH_PLAYWRIGHT || 'playwright');

async function inspectAtlas() {
  const { loadJavaHancock, javaFrame } = await import('/js/render/hancock-java.js');
  const { CHARS } = await import('/js/sim/data.js');
  const atlas = await loadJavaHancock();
  const palette = new Set(atlas[0].pixels);
  const custom = Object.entries(atlas).filter(([id]) => !/^\d+$/.test(id));
  const unique = new Set();
  const errors = [];
  for (const [id, frame] of atlas.slice(46, 58).entries()) {
    const { pixels, stride, offset, w, h } = frame;
    for (let j = 0; j < h; j++) {
      const start = offset + j * stride;
      const row = pixels.subarray(start, start + w);
      if (row.includes(0xff527d94)) errors.push('Sand RP16[' + id + ']');
      if (j === h - 1 && !row.some(Boolean)) errors.push('Empty baseline RP16[' + id + ']');
    }
  }
  for (const [id, { pixels, w, h }] of custom) {
    if (pixels.length !== w*h || !pixels.some(Boolean)) errors.push('Invalid frame ' + id);
    if (pixels.some(c => !palette.has(c))) errors.push('Outside RP10 palette ' + id);
    unique.add(pixels.join(','));
    // One connected silhouette, counting diagonal neighbours. Never wrap across rows.
    const mask = Uint8Array.from(pixels, c => c >>> 24);
    const stack = [mask.findIndex(Boolean)];
    while (stack.length) {
      const i = stack.pop();
      if (!mask[i]) continue;
      mask[i] = 0;
      const x = i % w, y = Math.floor(i / w);
      for (let v = Math.max(0,y-1); v <= Math.min(h-1,y+1); v++)
        for (let u = Math.max(0,x-1); u <= Math.min(w-1,x+1); u++)
          if (mask[v*w+u]) stack.push(v*w+u);
    }
    if (mask.some(Boolean)) errors.push('Detached pixels ' + id);
  }
  const contacts = {};
  for (const [mv, m] of Object.entries(CHARS[1].moves)) {
    const id = javaFrame({ st:'atk', mv, t:m.su, rt:-1, air:!!m.air });
    if (!atlas[id] || (id >= 17 && id <= 20)) errors.push('Invalid contact ' + mv);
    contacts[mv] = id;
  }
  if (new Set(Object.values(contacts)).size !== Object.keys(contacts).length)
    errors.push('Repeated first active pose');
  if (!custom.length || unique.size !== custom.length) errors.push('Missing or duplicate frames');
  return { added: custom.length, distinct: unique.size, contacts, errors };
}

async function main() {
  const port = Number(process.argv[2] || 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid port');
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto('http://127.0.0.1:' + port + '/', {waitUntil:'domcontentloaded'});
    const report = await page.evaluate(inspectAtlas);
    report.errors.push(...errors);
    console.log(JSON.stringify(report, null, 2));
    if (report.errors.length) process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
