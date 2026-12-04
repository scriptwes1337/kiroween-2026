import fs from 'node:fs';
const P={devil:'The Devil, a commanding cruel male antagonist, deep textured human bass and controlled predatory amusement; laughter is coldly delighted and terrifying',
revenant:'Mara / the Black Veil, a haunted librarian, textured lower-middle feminine register; breathy but human and warm beneath the curse, laughter is unsettling sorrow',
undertaker:'Tomas / the Pallbearer, a grieving exhausted father with a very low rough human bass; exertion is heavy and mournful, laughter a hollow broken wheeze',
clown:'Elias / Grinwick, a tragic cursed male entertainer, strained bright tenor with unstable theatrical energy cracking into grief; laughter is hysterical and frightened as much as malicious',
'player-ash':'Ash, a vigilant adult human man wizard, dry husky middle baritone, human courage under strain; laughter is brief grim defiance',
'player-ember':'Ember, a weary but resolute adult human woman wizard, warm breath-worn lower-middle register; laughter is darkly relieved defiance'};
const REF={devil:'ver_852f179c9c87',revenant:'ver_ae152d9c16ce',undertaker:'ver_d2a746b4f33c',clown:'ver_5ab78332bb04','player-ash':'ver_f76dc8582a6e','player-ember':'ver_685739158d0b'};
const K={death:'ONE isolated defeated death/ward-collapse reaction, a frightened breaking gasp into a weak falling strained exhale, about 0.9–1.4 seconds, then the breath gives out. Human vulnerability, no graphic sounds.',
ultimate:'ONE isolated powerful ultimate-casting release, a gathered low breath into a full-chested forceful wordless cry, about 1.0–1.4 seconds. The emotional peak of desperate magical effort, not a spoken spell name.',
hurt:'ONE isolated impact reaction, an involuntary sudden pained gasp followed by a short strained exhale, about 0.5–1.0 seconds of audible sound. Truly startled human pain, no long scream.',
laugh:'ONE isolated characterful laugh lasting 1.7–2.5 seconds: real breath and changing human emotion, different vocal pulses flowing as a single laugh. No words or spoken labels.',
cast:'ONE isolated spell-casting exertion, a sharp gathered breath breaking into a forceful throaty cry, about 0.7–1.1 seconds of audible effort. Distinct physical intention, not a generic synthetic grunt.'};
const T=(a,k)=>`@音频1 Use the same original voice identity, accent and human vocal texture from Audio 1 for ${P[a]}. Speak NONE of the reference dialogue. Original dark-fantasy game nonverbal acting. ${K[k]} A tiny quiet lead-in and a clean 0.3-second silent tail. Exactly ONE reaction in this recording, not a sequence. No words, intelligible speech, counting, labels or directions; do not read anything aloud. Real emotional human throat and breath, no robotic monotone or voice filter, normal pitch and speed. Dry close microphone, no music, Foley, echo, ambience, backing bed or other speaker.`;
const EMBER_CAST='@音频1 Use the same original human voice identity as Ember in Audio 1, a weary resolute adult woman wizard. Do not speak any of the reference words. Generate ONE isolated short nonverbal battle spell-casting effort: a forceful breath-powered throat cry, naturally human with emotional resolve, about 0.7 to 1.1 seconds of audible exertion. A tiny quiet lead-in and clean 0.3-second silent tail. No words, dialogue, labels or stage directions, no music, Foley, ambience, reverb, voice filter or other speaker. Just one distinct physical casting cry, not a series. Normal pitch and speed, close dry microphone.';
// [actor,kind,taskId,[[take,ver,dur,disp]]]
const D=[
['devil','death','tsk_fdafd7995e91',[[1,'ver_f174960607ac',1.5,'adopted']]],
['devil','ultimate','tsk_c4b8ee297d05',[[1,'ver_a5d34c430d51',1.78,'adopted']]],
['devil','hurt','tsk_4abd901514fa',[[1,'ver_f78d3b64b00e',2.78,'adopted'],[2,'ver_3f18ab365632',1.5,'candidate']]],
['devil','laugh','tsk_9f2b8ec08867',[[1,'ver_5b5de5cfb1a7',3.08,'adopted'],[2,'ver_bff13b9772d2',2.7,'candidate']]],
['devil','cast','tsk_810a33c5a416',[[1,'ver_15f6ebed0806',1.5,'adopted'],[2,'ver_6886369f9318',1.28,'candidate'],[3,'ver_83a9a2801371',1.5,'candidate']]],
['revenant','death','tsk_d36e24c4798e',[[1,'ver_ccf4dc521649',1.5,'adopted']]],
['revenant','ultimate','tsk_f07a505a85e8',[[1,'ver_46531160fc4d',1.78,'adopted']]],
['revenant','hurt','tsk_5a580ce4e263',[[1,'ver_9ae3c5afea35',1.5,'adopted'],[2,'ver_7d470282d5a9',2.78,'candidate']]],
['revenant','laugh','tsk_260d9d4e19e3',[[1,'ver_84f7b94188eb',2.4,'adopted'],[2,'ver_d89dead6caed',2.5,'candidate']]],
['undertaker','death','tsk_226a84101cef',[[1,'ver_31fc031ec6de',1.88,'adopted']]],
['undertaker','laugh','tsk_1d6ae8ca122b',[[1,'ver_9defd62e8107',2.5,'adopted'],[2,'ver_35007dba046c',2.4,'candidate']]],
['revenant','cast','tsk_a6b3fdb9103c',[[1,'ver_92e9dd273872',1.28,'adopted'],[2,'ver_a77cbb76d5de',3,'candidate'],[3,'ver_7fe3c40f3a6b',1.5,'candidate']]],
['undertaker','ultimate','tsk_ce59615d18be',[[1,'ver_8efa4f15c2d8',3.7,'adopted']]],
['undertaker','hurt','tsk_ca0c60b123eb',[[1,'ver_727f78a8539c',4.3,'adopted'],[2,'ver_1af9f29f0765',1.78,'candidate']]],
['undertaker','cast','tsk_ed9eedca5a42',[[1,'ver_0db755858cd7',2,'adopted'],[2,'ver_54a27d9610a8',3,'candidate'],[3,'ver_a1207b6ddf4c',3.5,'candidate']]],
['clown','ultimate','tsk_89e8446b7c87',[[1,'ver_aa4d1e5e5028',2,'adopted']]],
['clown','death','tsk_0c75276aba11',[[1,'ver_b1fff6767715',1.5,'adopted']]],
['clown','laugh','tsk_93de237bf5c8',[[1,'ver_ae6cbe68cfd6',4.08,'adopted'],[2,'ver_c0984c7389b0',2.58,'candidate']]],
['player-ash','ultimate','tsk_7ed6017eb0ed',[[1,'ver_9e7ecc3da5fa',2.7,'adopted']]],
['player-ash','hurt','tsk_4b9a5e13c2fc',[[1,'ver_2fafbe6f0a35',3.78,'adopted'],[2,'ver_9fc11db894fd',2.5,'candidate']]],
['player-ash','laugh','tsk_5e49ab39cd7b',[[1,'ver_673934e76548',4.3,'adopted'],[2,'ver_518ac27a3c79',2.4,'candidate']]],
['clown','hurt','tsk_f3dc1a0159dd',[[1,'ver_087d3ab12144',2.28,'adopted'],[2,'ver_60d095b1bbc0',1.5,'candidate']]],
['clown','cast','tsk_d1cf068b2ad8',[[1,'ver_1056a1909b0b',1.5,'adopted'],[2,'ver_a7883e711718',1.2,'candidate'],[3,'ver_44eb21a2de42',3.5,'candidate']]],
['player-ash','death','tsk_4f29decd83c5',[[1,'ver_7d8f327e4bab',1.7,'adopted']]],
['player-ash','cast','tsk_a378d81162e2',[[1,'ver_40d3d531a941',2.9,'adopted'],[2,'ver_5bcf90769665',2.9,'candidate'],[3,'ver_e7bf0a340d42',1.5,'candidate']]],
['player-ember','death','tsk_7946bbf075ae',[[1,'ver_b6ead90fc83d',3,'adopted']]],
['player-ember','hurt','tsk_b6bd295921e9',[[1,'ver_77d83855690a',2.5,'adopted'],[2,'ver_933c7d230728',5,'candidate']]],
['player-ember','ultimate','tsk_fa60e189366b',[[1,'ver_08b3b3097a7f',3,'adopted']]],
['player-ember','laugh','tsk_f4c2d1d7b20d',[[1,'ver_f08f5c47b8ba',3,'adopted'],[2,'ver_eb4f11c27723',2.4,'candidate']]],
['player-ember','cast','tsk_24cf57aabab4',[[1,'ver_9a9a54b1c5b1',1.6,'adopted'],[2,'ver_e352d137dc71',2.5,'candidate'],[3,'ver_1296c6324a22',1.28,'candidate']]]];
const S='/Users/wellesley/Movies/Hub/Projects/Untitled Project/store/';
const jobs=D.map(([a,k,t,o])=>({actor:a,kind:k,taskId:t,provider:'bytedance',tool:'MiniMax Design',model:'generate_speech:seed-audio-1.0',
resourceName:`Midnight Shelter v4 — ${a==='player-ember'&&k==='cast'?'Ember':a} isolated ${k} variations`,
input:{prompt:a==='player-ember'&&k==='cast'?EMBER_CAST:T(a,k),params:{format:'wav',pitch:0,sample_rate:'44100',speed:1,volume:1},references:[{versionId:REF[a]}]},
outputs:o.map(([n,v,d,s])=>({take:n,key:`${a}-${k}-${String(n).padStart(2,'0')}`,versionId:v,path:`${S}${v}.wav`,durationSeconds:d,disposition:s}))}));
fs.writeFileSync('jobs.json',JSON.stringify(jobs,null,1));
console.log(jobs.length,jobs.flatMap(j=>j.outputs).length);
