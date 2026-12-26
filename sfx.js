// SFX mengikuti waktu narasi:  node render.js sfx sfx.wav
const path = require('path'), cp = require('child_process');
module.exports = (total, out) => {
  const ev = [], at = (t, name, db, extra = {}) => ev.push({t, name, db, ...extra});
  at(0, 'amb_siang', -18, {dur: 7.4, loop: true});
  at(0.1, 'shimmer', -20); at(1.0, 'cloth', -16); at(2.3, 'coins', -12); at(2.5, 'register', -18);
  at(3.75, 'woodslide', -16); at(4.0, 'shimmer', -12); at(6.0, 'ding', -11); at(6.35, 'ding', -12); at(6.2, 'pop', -14);
  for (let t = 6.4; t < 7.3; t += .28) at(t, 'clap', -24, {dur: .25});
  at(7.35, 'woodslide', -12); at(7.4, 'amb_malam', -15, {dur: total - 7.4, loop: true});
  for (let t = 7.6; t < 13.0; t += .6) at(t, 'wood', -25);
  at(9.0, 'ding', -16); at(10.45, 'cloth', -18); at(11.3, 'pop', -16); at(12.9, 'thud', -18);
  at(13.1, 'shimmer', -16); at(15.35, 'hit', -20); at(16.6, 'pop', -14); at(17.5, 'pop', -14);
  at(19.6, 'hit', -14); at(19.65, 'pop', -12); at(20.2, 'woodslide', -20);
  for (let t = 21.4; t < 26.0; t += .65) at(t, 'wood', -19);
  at(23.0, 'pop', -16); at(24.4, 'shimmer', -20);
  at(26.12, 'hit', -9); at(26.3, 'boom', -9); at(26.45, 'thud', -12); at(26.6, 'woodslide', -16);
  for (let t = 26.8; t < 40.0; t += 1.35) at(t, 'wood', -24);
  at(28.0, 'pop', -13); at(30.1, 'cloth', -15);
  for (let t = 32.6; t < 35.0; t += 1.5) at(t, 'pop', -20);
  at(35.05, 'shimmer', -18); at(37.1, 'hit', -18); at(39.6, 'woodslide', -13); at(40.3, 'thud', -12);
  for (let t = 40.7; t < 44.8; t += .5) at(t, 'wood', -25);
  at(41.0, 'ding', -16); at(43.6, 'ding', -15); at(44.9, 'pop', -16);
  at(48.45, 'hit', -15); at(48.62, 'shimmer', -10); at(48.65, 'register', -18);
  for (const t of [48.9, 49.6, 50.7, 51.5, 52.3, 53.0]) { at(t, 'boom', -19); at(t + .05, 'popper', -18); }
  at(52.35, 'clap', -17, {dur: 1.6});
  const args = ['-v', 'error', '-y', '-f', 'lavfi', '-t', String(total), '-i', 'anullsrc=r=48000:cl=stereo'], chains = [], labels = ['[0:a]'];
  ev.forEach((e, i) => {
    if (e.loop) args.push('-stream_loop', '-1');
    args.push('-i', path.join(__dirname, 'sfx', e.name + '.ogg'));
    const f = ['aformat=sample_rates=48000:channel_layouts=stereo'];
    if (e.dur) f.push(`atrim=0:${e.dur}`, 'afade=t=in:d=0.12', `afade=t=out:st=${Math.max(0, e.dur - .35).toFixed(2)}:d=0.35`);
    f.push(`volume=${e.db}dB`, `adelay=${Math.round(e.t * 1000)}:all=1`);
    chains.push(`[${i + 1}:a]${f.join(',')}[s${i}]`); labels.push(`[s${i}]`);
  });
  chains.push(`${labels.join('')}amix=inputs=${labels.length}:duration=first:normalize=0,alimiter=limit=0.89:level=false[o]`);
  cp.execFileSync('ffmpeg', [...args, '-filter_complex', chains.join(';'), '-map', '[o]', '-c:a', 'pcm_s16le', out], {stdio: 'inherit'});
  console.log('sfx:', ev.length, 'suara');
};
