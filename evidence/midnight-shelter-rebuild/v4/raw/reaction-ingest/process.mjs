import fs from 'node:fs';import {execFileSync,spawnSync} from 'node:child_process';import crypto from 'node:crypto';
import {decode,win} from './an2.mjs';
const OUT='/Users/wellesley/hackathons/last-bus-teletext-v2/midnight-shelter-kiro/public/audio/reactions-v4';
fs.mkdirSync(OUT,{recursive:true});
const jobs=JSON.parse(fs.readFileSync('jobs.json'));const cls=Object.fromEntries(JSON.parse(fs.readFileSync('class.json')).map(c=>[c.key,c]));
const sr=44100,LEAD=0.05,TAIL=0.15,FIN=0.005,FOUT=0.05;
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function measure(file){const r=spawnSync('ffmpeg',['-hide_banner','-nostats','-i',file,'-af','ebur128=peak=sample','-f','null','-'],{encoding:'utf8',maxBuffer:1<<26});
 const t=r.stderr.split('Summary:')[1]||'';const I=+/I:\s+(-?[\d.]+) LUFS/.exec(t)[1];const P=+/Peak:\s+(-?[\d.]+) dBFS/.exec(t)[1];return {I,P};}
const res={};
for(const j of jobs)for(const o of j.outputs){const c=cls[o.key];if(c.reasons.length)continue;
 const x=decode(o.path);const on=Math.round(c.on*sr),off=Math.round(c.end*sr);
 const s0=on-Math.round(LEAD*sr),e0=off+Math.round(TAIL*sr);
 const y=new Float32Array(e0-s0);for(let i=0;i<y.length;i++){const k=s0+i;y[i]=k>=0&&k<x.length?x[k]:0;}
 const fi=Math.round(FIN*sr),fo=Math.round(FOUT*sr);for(let i=0;i<fi;i++)y[i]*=i/fi;for(let i=0;i<fo;i++)y[y.length-1-i]*=i/fo;
 const raw=`pre-${o.key}.f32`;fs.writeFileSync(raw,Buffer.from(y.buffer));
 const pre=`pre-${o.key}.wav`;execFileSync('ffmpeg',['-v','error','-y','-f','f32le','-ar','44100','-ac','1','-i',raw,'-c:a','pcm_f32le',pre]);
 const m0=measure(pre);let gain=-22-m0.I,lim=true,final=null,tries=[];
 const out=`${OUT}/${o.key}.m4a`;
 for(let t=0;t<5;t++){
  const af=`volume=${gain.toFixed(3)}dB,alimiter=limit=0.6918:attack=2:release=50:level=0`; // -3.2 dBFS ceiling
  execFileSync('ffmpeg',['-v','error','-y','-i',pre,'-af',af,'-ar','44100','-ac','1','-c:a','aac','-b:a','128k','-movflags','+faststart',out]);
  const m=measure(out);tries.push({gain:+gain.toFixed(2),I:m.I,P:m.P});
  if(Math.abs(m.I+22)<=0.4&&m.P<=-2.5){final=m;break;}
  gain+=(-22-m.I)*0.9;if(gain>m0.I*-1-22+20)break;}
 // limiter reduction estimate: compare unlimited peak
 let pk=0;for(const v of y)pk=Math.max(pk,Math.abs(v));const unlimPeak=20*Math.log10(pk)+tries.at(-1).gain;
 res[o.key]={source:o.path,onset:c.on,end:c.end,start:+(s0/sr).toFixed(3),stop:+(e0/sr).toFixed(3),preI:m0.I,tries,unlimPeak:+unlimPeak.toFixed(2),ok:!!final};
 console.log(o.key,JSON.stringify(res[o.key]));}
fs.writeFileSync('proc.json',JSON.stringify(res,null,1));
