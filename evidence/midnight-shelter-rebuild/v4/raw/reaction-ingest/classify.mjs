import fs from 'node:fs';import {decode,win} from './an2.mjs';
const jobs=JSON.parse(fs.readFileSync('jobs.json'));
const RANGE={cry:[0.3,1.5],laugh:[1.5,3.0]};
const out=[];
for(const j of jobs)for(const o of j.outputs){const x=decode(o.path);const r=win(x);const pk=Math.max(...r);
const sorted=[...r].sort((p,q)=>p-q);const floor=sorted[Math.floor(sorted.length*0.1)];const thr=Math.min(-45,Math.max(floor+12,pk-45,-62));const clip=Math.max(thr,floor+15);
const idx=r.map((v,i)=>v>thr?i:-1).filter(i=>i>=0);const a=idx[0],b=idx.at(-1);
let maxgap=0;for(let k=1;k<idx.length;k++)maxgap=Math.max(maxgap,idx[k]-idx[k-1]-1);
const span=(b+1-a)/100;const [lo,hi]=RANGE[j.kind==='laugh'?'laugh':'cry'];
const reasons=[];
if(r[0]>Math.max(clip,pk-30))reasons.push('starts mid-sound (active at first 10 ms window, no lead-in; onset clipped)');
if(r.at(-1)>Math.max(clip,pk-30))reasons.push('ends mid-sound (active at last 10 ms window; tail truncated)');
if(span>hi)reasons.push(`active vocal span ${span.toFixed(2)} s exceeds ${hi} s limit (noise/second event or overlong; silence-only trim cannot fit)`);
if(span<lo)reasons.push(`active vocal span ${span.toFixed(2)} s below ${lo} s minimum`);
if(maxgap/100>0.8)reasons.push(`internal silent gap ${(maxgap/100).toFixed(2)} s suggests a sequence/second event`);
out.push({key:o.key,floor,thr,pk,on:a/100,end:(b+1)/100,span,maxgap:maxgap/100,reasons});
console.log(o.key.padEnd(23),reasons.length?'REJ':'ok ',`fl${floor.toFixed(0)} thr${thr.toFixed(0)} on${(a/100).toFixed(2)} end${((b+1)/100).toFixed(2)} span${span.toFixed(2)} gap${(maxgap/100).toFixed(2)}`,reasons.map(s=>s.slice(0,25)).join('|'));}
console.log(out.filter(o=>!o.reasons.length).length,'ok');
fs.writeFileSync('class.json',JSON.stringify(out,null,1));
