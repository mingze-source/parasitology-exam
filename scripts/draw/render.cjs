// node scripts/draw/render.cjs <out dir> <name>...   Draws pictures from pictures.js in headless Chromium and saves PNGs.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => {
  const [out, ...names] = process.argv.slice(2), b = await chromium.launch(), here = __dirname;
  const code = ['pen.js', 'microscope.js', 'lab.js', 'figures.js', 'pictures.js', 'opening.js', 'life.js', 'morph.js', 'species.js'].filter(f => fs.existsSync(path.join(here, f))).map(f => fs.readFileSync(path.join(here, f), 'utf8')).join('\n');
  const font = process.env.IANSUI ? fs.readFileSync(process.env.IANSUI).toString('base64') : '';
  // --labels <file>: write the labels of the pictures for 形態辨識 instead of drawing
  if (out === '--labels') { const p = await b.newPage(); await p.addScriptTag({ content: code + '\nwindow.labels = () => Object.fromEntries(Object.entries(MORPH).map(([n, m]) => [n, { w: m.w, h: m.h, bar: m.bar, labels: m.L, notes: m.N }]));' });
    fs.writeFileSync(names[0], '{\n' + Object.entries(await p.evaluate(() => window.labels())).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n}\n'); await b.close(); return; }
  await Promise.all(names.map(async n => {
    const p = await b.newPage(); p.on('pageerror', e => { console.error(n, e.message); process.exitCode = 1; });
    await p.setContent(`<style>@font-face{font-family:Iansui;src:url(data:font/ttf;base64,${font})}</style><i style="font-family:Iansui">蟲</i>`); await p.evaluate(() => document.fonts.ready);
    await p.addScriptTag({ content: code + `\nwindow.go = n => { const p = PICTURES[n](); window.eyes = p.eyes; return p.c.toDataURL('image/png'); };` }); const t = Date.now();
    fs.writeFileSync(path.join(out, n + '.png'), Buffer.from((await p.evaluate(n => window.go(n), n)).split(',')[1], 'base64')); console.log(n, Date.now() - t, 'ms'); if (n === 'lab') console.log(JSON.stringify(await p.evaluate(() => window.eyes)));
  })); await b.close();
})();
