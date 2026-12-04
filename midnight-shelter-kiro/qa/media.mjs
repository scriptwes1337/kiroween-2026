// Native Chrome decode of every shipped audio file (54) and video file (10), served by the production server.
// Audio: fetch -> decodeAudioData (duration, channels). Video: a muted <video> must load, report a size and a duration,
// present frames and advance currentTime. Posters (webp) must decode too. This proves the files decode in this Chrome,
// not that they sound right.
import { launch, Checks, BASE } from './lib/chrome.mjs';
import { readManifest } from '../scripts/verify-media.mjs';

const c = new Checks('media', 90000);
const entries = readManifest().map(e => e.path);
const audio = entries.filter(p => p.startsWith('audio/') && p.endsWith('.m4a'));
const videos = entries.filter(p => p.startsWith('video/') && p.endsWith('.mp4'));
const posters = entries.filter(p => p.startsWith('video/') && p.endsWith('.webp'));
c.ok('manifest lists 54 audio, 10 video and 10 poster files', audio.length === 54 && videos.length === 10 && posters.length === 10, `${audio.length}/${videos.length}/${posters.length}`);

const h = await launch();
const p = h.page;
await p.goto(BASE);
await p.waitForSelector('[data-action=begin]');

const decoded = await p.evaluate(async list => {
  const ac = new AudioContext();
  const out = [];
  for (const path of list) {
    try {
      const r = await fetch('/' + path);
      const bytes = await r.arrayBuffer();
      const size = bytes.byteLength; // decodeAudioData detaches the buffer
      const buf = await ac.decodeAudioData(bytes);
      out.push({ path, status: r.status, type: r.headers.get('content-type'), size, dur: buf.duration, ch: buf.numberOfChannels, rate: buf.sampleRate });
    } catch (e) { out.push({ path, error: String(e) }); }
  }
  await ac.close();
  return out;
}, audio);
const bad = decoded.filter(d => d.error || d.status !== 200 || !(d.dur > 0.2) || !(d.size > 1000));
c.ok('all 54 audio files decode natively (status 200, duration over 0.2 s)', decoded.length === 54 && bad.length === 0, bad.map(b => `${b.path}:${b.error ?? b.dur}`).join(' | '));
c.ok('audio is served as audio/mp4', decoded.every(d => d.type === 'audio/mp4'), [...new Set(decoded.map(d => d.type))].join(','));
c.ok('music loops and ambience are longer than short cues (sanity of the files)', (decoded.find(d => d.path === 'audio/menu.m4a')?.dur ?? 0) > (decoded.find(d => d.path === 'audio/hit.m4a')?.dur ?? 99));
const voices = decoded.filter(d => d.path.startsWith('audio/voices/'));
c.ok('39 voice files all decode', voices.length === 39 && voices.every(d => !d.error && d.dur > 0.2), `${voices.length}`);

const vres = [];
for (const path of videos) {
  const r = await p.evaluate(async src => {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.style.cssText = 'position:fixed;left:-9999px;width:320px';
    document.body.appendChild(v);
    const wait = (ev, ms) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout ' + ev)), ms); v.addEventListener(ev, () => { clearTimeout(t); res(); }, { once: true }); v.addEventListener('error', () => { clearTimeout(t); rej(new Error('media error ' + (v.error && v.error.code))); }, { once: true }); });
    const out = { src };
    try {
      v.src = '/' + src;
      await wait('loadeddata', 15000);
      out.w = v.videoWidth; out.h = v.videoHeight; out.dur = v.duration; out.muted = v.muted;
      await v.play();
      const t0 = performance.now();
      while (v.currentTime < 0.5 && performance.now() - t0 < 8000) await new Promise(r => setTimeout(r, 50));
      out.currentTime = v.currentTime;
      out.frames = v.getVideoPlaybackQuality().totalVideoFrames;
      out.audioTracks = v.audioTracks ? v.audioTracks.length : null;
      v.pause();
    } catch (e) { out.error = String(e); }
    v.removeAttribute('src'); v.load(); v.remove();
    return out;
  }, path);
  vres.push(r);
  c.ok(`video ${path} decodes, plays muted and advances`, !r.error && r.w > 0 && r.h > 0 && r.dur > 1 && r.currentTime >= 0.5 && r.frames > 5, JSON.stringify(r));
}
c.ok('all 10 videos decode natively', vres.length === 10 && vres.every(r => !r.error && r.w > 0 && r.currentTime >= 0.5));
c.ok('the videos are silent files (no audio track)', vres.every(r => r.audioTracks === 0 || r.audioTracks === null), vres.map(r => r.audioTracks).join(','));

const pres = await p.evaluate(async list => Promise.all(list.map(path => new Promise(res => { const i = new Image(); i.onload = () => res({ path, w: i.naturalWidth }); i.onerror = () => res({ path, w: 0 }); i.src = '/' + path; }))), posters);
c.ok('all 10 video posters decode', pres.length === 10 && pres.every(x => x.w > 0), pres.filter(x => !x.w).map(x => x.path).join(','));
c.ok('no external requests', h.external.length === 0, h.external.join(','));
c.ok('no page errors', h.errors.length === 0, h.errors.join(' | '));
const failed = c.save({ audio: decoded, video: vres });
await h.close();
process.exit(failed ? 1 : 0);
