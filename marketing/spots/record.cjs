// Usage:
//   node record.cjs <A|B|L> stills <t1,t2,...>   → stills-<S>-<t>.png
//   node record.cjs <A|B|L> video <out.mp4>      → 1920×1080, 30 fps, H.264
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const [, , S, mode, arg] = process.argv;
const FPS = 30;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.goto('file://' + path.join(__dirname, 'video.html') + '?s=' + S);
  await p.evaluate(() => window.ready);
  await p.waitForTimeout(300);
  if (mode === 'stills') {
    for (const t of arg.split(',').map(Number)) {
      await p.evaluate((t) => window.render(t), t);
      await p.screenshot({ path: path.join(__dirname, `stills-${S}-${t}.png`) });
    }
  } else {
    const dur = await p.evaluate(() => window.DURATION);
    const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', arg], { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let i = 0; i < dur * FPS; i++) {
      await p.evaluate((t) => window.render(t), i / FPS);
      const buf = await p.screenshot({ type: 'jpeg', quality: 93 });
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    }
    ff.stdin.end();
    await new Promise((r) => ff.on('close', r));
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
