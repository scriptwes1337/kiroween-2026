import fs from 'node:fs';
const R='/Users/wellesley/hackathons/last-bus-teletext-v2';const EV=`${R}/evidence/midnight-shelter-rebuild`;
const ev=JSON.parse(fs.readFileSync(`${EV}/v4-reaction-source-jobs.json`));const S=JSON.parse(fs.readFileSync('summary.json'));
const files=[],rejected=[];
for(const j of ev.records)for(const o of j.outputs){const i=o.ingest;
 if(i.status==='accepted')files.push({key:o.key,path:`audio/reactions-v4/${o.key}.m4a`,sha256:i.sha256,bytes:fs.statSync(`${R}/midnight-shelter-kiro/public/audio/reactions-v4/${o.key}.m4a`).size,
  source:{provider:j.provider,tool:j.tool,model:j.model,task:'generate_speech (nonverbal reaction)',taskId:j.taskId,versionId:o.versionId,take:o.take,anchorReferenceVersionIds:j.input.references.map(r=>r.versionId),brief:j.input.prompt,params:j.input.params,sha256:i.sourceSha256,durationSeconds:o.durationSeconds},
  trimSourceSeconds:i.trimSourceSeconds,paddedSilenceSeconds:i.paddedSilenceSeconds,processing:i.processing,gainDb:i.gainDb,peakLimiterReductionDb:i.peakLimiterReductionDb,
  durationSeconds:i.durationSeconds,format:i.format,nativeDecodeErrors:i.nativeDecodeErrors,integratedLufs:i.integratedLufs,decodedSamplePeakDbfs:i.decodedSamplePeakDbfs,activeRmsDb:i.activeRmsDb,endRms10msDb:i.endRms10msDb,endRms50msDb:i.endRms50msDb});
 else rejected.push({key:o.key,sourceVersionId:o.versionId,sourceSha256:o.sourceSha256,reasons:i.reasons,observed:i.observed,regenerate:i.regenerate});}
const pools=Object.fromEntries(Object.entries(S.pools).map(([a,k])=>[a,Object.fromEntries(Object.entries(k).map(([kk,v])=>[kk,{accepted:v.accepted,required:v.required,missing:v.required-v.accepted}]))]));
fs.writeFileSync(`${EV}/media-voices-v4-provenance.json`,JSON.stringify({
 description:'Provenance for the v4 character reaction files (nonverbal) in midnight-shelter-kiro/public/audio/reactions-v4/. UNFINALIZED: only accepted takes are listed; the combined 79-file voices-v4 manifest (media-voices-v4.sha256) is deliberately not written.',
 date:'2026-12-03',finalized:false,allSeventyNineReady:false,
 reviewed:'not human-reviewed for listening, likeness or emotion; no ASR run on these files; decode, loudness, peak and envelope checks via ffmpeg/ffprobe only; not decoded in Chrome',
 counts:{takes:54,accepted:S.accepted,rejected:S.rejected,existingStoryVoices:25,sourceHashesDistinct:S.src,finalHashesDistinct:S.fin,voicesV4Total:25+S.accepted,voicesV4Required:79},
 pools,files,rejected},null,1)+'\n');
console.log(files.length,rejected.length);
