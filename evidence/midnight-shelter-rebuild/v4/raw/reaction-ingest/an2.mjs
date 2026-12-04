import {execFileSync} from 'node:child_process';import fs from 'node:fs';
const jobs=JSON.parse(fs.readFileSync('jobs.json'));
export function decode(p){const b=execFileSync('ffmpeg',['-v','error','-i',p,'-af','pan=mono|c0=0.5*c0+0.5*c1','-ar','44100','-f','f32le','-'],{maxBuffer:1<<28});return new Float32Array(b.buffer,b.byteOffset,b.length/4);}
const W=441;
export function win(x){const r=[];for(let i=0;i+W<=x.length;i+=W){let s=0;for(let j=0;j<W;j++)s+=x[i+j]**2;r.push(10*Math.log10(s/W+1e-12));}return r;}
export function segs(r,th=-50,gapMin=12){const s=[];let a=null,last=null;r.forEach((v,i)=>{if(v>th){if(a===null)a=i;else if(i-last>gapMin){s.push([a,last+1]);a=i}last=i}});if(a!==null)s.push([a,last+1]);return s;}
if(process.argv[2]==='run')for(const j of jobs)for(const o of j.outputs){const x=decode(o.path);const r=win(x);const s=segs(r);
const f=x.length/W;console.log(o.key.padEnd(23),(x.length/44100).toFixed(2),'first3',r.slice(0,3).map(v=>v.toFixed(0)).join('/'),'last3',r.slice(-3).map(v=>v.toFixed(0)).join('/'),'segs',s.map(([a,b])=>{let m=-99;for(let i=a;i<b;i++)m=Math.max(m,r[i]);return `${(a/100).toFixed(2)}-${(b/100).toFixed(2)}@${m.toFixed(0)}`}).join(' '));}
