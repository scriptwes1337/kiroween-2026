import fs from 'node:fs';import crypto from 'node:crypto';import {spawnSync,execFileSync} from 'node:child_process';
import {decode,win} from './an2.mjs';
const R='/Users/wellesley/hackathons/last-bus-teletext-v2';const OUT=`${R}/midnight-shelter-kiro/public/audio/reactions-v4`;const EV=`${R}/evidence/midnight-shelter-rebuild`;
const jobs=JSON.parse(fs.readFileSync('jobs.json'));const cls=Object.fromEntries(JSON.parse(fs.readFileSync('class.json')).map(c=>[c.key,c]));const proc=JSON.parse(fs.readFileSync('proc.json'));
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const db=v=>+(20*Math.log10(Math.max(v,1e-9))).toFixed(2);
function meas(f){const r=spawnSync('ffmpeg',['-hide_banner','-nostats','-i',f,'-af','ebur128=peak=sample','-f','null','-'],{encoding:'utf8'});const t=r.stderr.split('Summary:')[1];return {I:+/I:\s+(-?[\d.]+) LUFS/.exec(t)[1],P:+/Peak:\s+(-?[\d.]+) dBFS/.exec(t)[1]};}
const KINDS={death:1,ultimate:1,hurt:2,laugh:2,cast:3};
const srcHashes=new Set(),finHashes=new Set();let accepted=0,rejected=0;const rejList=[],accList=[];
for(const j of jobs)for(const o of j.outputs){
 const sh=sha(o.path);srcHashes.add(sh);o.sourceSha256=sh;
 const c=cls[o.key];const pr=proc[o.key];
 if(c.reasons.length||!pr||!pr.ok){
  rejected++;
  o.disposition_v4_ingest='rejected';
  o.ingest={status:'rejected',reasons:c.reasons,observed:{onsetSeconds:c.on,lastSoundSeconds:c.end,activeSpanSeconds:+c.span.toFixed(2),longestInternalSilenceSeconds:c.maxgap,peakWindowRmsDb:+c.pk.toFixed(1),noiseFloorRmsDb:+c.floor.toFixed(1)},
   regenerate:{audibleRangeSeconds:j.kind==='laugh'?[1.5,3.0]:[0.3,1.5],note:'one isolated event; sound must start from a quiet lead-in (≥50 ms) and decay to the noise floor with ≥150 ms of true silence before the file ends; no second event or pop later in the file'}};
  rejList.push(o.key);continue;}
 const f=`${OUT}/${o.key}.m4a`;
 const pj=JSON.parse(execFileSync('ffprobe',['-v','error','-print_format','json','-show_streams','-show_format',f],{encoding:'utf8'}));const st=pj.streams[0];
 const dec=spawnSync('ffmpeg',['-v','error','-i',f,'-f','null','-'],{encoding:'utf8'});const errs=dec.stderr.trim()?dec.stderr.trim().split('\n').length:0;
 const x=decode(f);const r=win(x);const m=meas(f);
 let pk=0;for(const v of x)pk=Math.max(pk,Math.abs(v));
 const pkw=Math.max(...r);const thr=Math.max(-62,pkw-45);const idx=r.map((v,i)=>v>thr?i:-1).filter(i=>i>=0);
 const lead=idx[0]/100,tail=(r.length-1-idx.at(-1))/100;
 const act=x.slice(idx[0]*441,(idx.at(-1)+1)*441);let s=0;for(const v of act)s+=v*v;
 const rr=(a,n)=>{let q=0;for(let i=a;i<a+n;i++)q+=x[i]**2;return +(10*Math.log10(q/n+1e-12)).toFixed(1)};const endRms=(n)=>{let q=0;for(let i=x.length-n;i<x.length;i++)q+=x[i]**2;return +(10*Math.log10(q/n+1e-12)).toFixed(1)};
 const lim=Math.max(0,pr.unlimPeak-(-3.2));
 o.ingest={status:'accepted',output:`public/audio/reactions-v4/${o.key}.m4a`,publicUrl:`/audio/reactions-v4/${o.key}.m4a`,sha256:sha(f),sourceSha256:sh,
  trimSourceSeconds:[pr.start,pr.stop],sourceVocalSpanSeconds:[c.on,c.end],paddedSilenceSeconds:{lead:+Math.max(0,-pr.start).toFixed(3),tail:+Math.max(0,pr.stop-o.durationSeconds).toFixed(3)},nominalBitrate:'128k',
  processing:'silence-only trim (50 ms before the first window above the relative threshold, 150 ms after the last), 5 ms fade-in, 50 ms fade-out, mono downmix (L+R)/2, linear gain'+(lim>0.1?`, plus brief peak limiter (ceiling -3.2 dBFS, 2 ms attack, 50 ms release; peak reduced ~${lim.toFixed(1)} dB)`:'')+'; no pitch, speed, EQ or voice filter',
  gainDb:pr.tries.at(-1).gain,peakLimiterReductionDb:+lim.toFixed(1),encodeAttempts:pr.tries.length,
  format:`${st.codec_name} ${st.sample_rate} Hz ${st.channels} ch ${Math.round(st.bit_rate/1000)} kb/s`,codec:st.codec_name,sampleRate:+st.sample_rate,channels:st.channels,bitRate:+st.bit_rate,
  durationSeconds:+(+pj.format.duration).toFixed(3),nativeDecodeErrors:errs,decodedSamplePeakDbfs:m.P,integratedLufs:m.I,
  activeRmsDb:+(10*Math.log10(s/act.length)).toFixed(1),leadSeconds:+(c.on-pr.start).toFixed(3),tailSeconds:+(pr.stop-c.end).toFixed(3),leadRms50msDb:rr(0,2205),tailRms150msDb:rr(x.length-6615,6615),activeSpanSeconds:+((idx.at(-1)+1-idx[0])/100).toFixed(2),
  firstSampleAbs:+Math.abs(x[0]).toExponential(2),lastSampleAbs:+Math.abs(x.at(-1)).toExponential(2),endRms10msDb:endRms(441),endRms50msDb:endRms(2205),
  windowPeakRmsDb:+pkw.toFixed(1)};
 o.disposition_v4_ingest='accepted';accepted++;accList.push(o.key);finHashes.add(o.ingest.sha256);
}
const pools={};for(const j of jobs){const n=j.outputs.filter(o=>o.ingest.status==='accepted').length;(pools[j.actor]??={})[j.kind]={accepted:n,required:KINDS[j.kind],complete:n>=KINDS[j.kind]&&true,
 acceptedKeys:j.outputs.filter(o=>o.ingest.status==='accepted').map(o=>o.key),rejectedKeys:j.outputs.filter(o=>o.ingest.status!=='accepted').map(o=>o.key)};}
// jobs file keeps exactly supplied fields plus ingest per output
const ev={description:'The 30 MiniMax Design Seed Audio nonverbal reaction jobs (54 isolated takes) for the v4 character reactions, as supplied by the orchestrator (verified get_output local paths, frozen briefs, version-ID references only). Each output has an `ingest` block with Kiro CLI\'s measured result. No URLs, tokens or account configuration.',date:'2026-12-03',
 summary:{takes:54,accepted,rejected,sourceHashesDistinct:srcHashes.size,finalHashesDistinct:finHashes.size},records:jobs};
fs.writeFileSync(`${EV}/v4-reaction-source-jobs.json`,JSON.stringify(ev,null,1)+'\n');
fs.writeFileSync('summary.json',JSON.stringify({accepted,rejected,accList,rejList,pools,src:srcHashes.size,fin:finHashes.size},null,1));
console.log(accepted,rejected,srcHashes.size,finHashes.size);
for(const k of accList){const o=jobs.flatMap(j=>j.outputs).find(o=>o.key===k).ingest;console.log(k.padEnd(22),o.durationSeconds,'I',o.integratedLufs,'pk',o.decodedSamplePeakDbfs,'lead',o.leadSeconds,o.leadRms50msDb,'tail',o.tailSeconds,o.tailRms150msDb,'span',o.activeSpanSeconds,'endrms',o.endRms10msDb,o.endRms50msDb,'lim',o.peakLimiterReductionDb,'err',o.nativeDecodeErrors,o.format);}
