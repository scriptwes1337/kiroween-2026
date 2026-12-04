import subprocess, sys
from pathlib import Path
PUB=Path('/Users/wellesley/hackathons/last-bus-teletext-v2/midnight-shelter-kiro/public')
STORE=Path('/Users/wellesley/Movies/Hub/Projects/Untitled Project/store')
OUT=Path('/private/tmp/ms-v7b2/sheets')
F='/System/Library/Fonts/Supplemental/Arial.ttf'
H='assets/wizard/ember.webp'; W='v5/npc/warden-rowan.webp'; D='assets/devil.webp'
B={'clown':'assets/clown.webp','undertaker':'assets/undertaker.webp','revenant':'assets/revenant.webp','devil':D}
N={'elias':'v5/npc/elias.webp','tomas':'v5/npc/tomas.webp','mara':'v5/npc/mara.webp'}
films={
 'opening-1':('ver_bc67a2846fdb',[H,W,D]),'opening-2':('ver_7a214d489384',[B['clown'],B['undertaker'],B['revenant'],D]),
 'opening-3':('ver_13a8ef51f0ab',[H,D]),
 'story-intro':('ver_a1fa268a9776',[H,W]),'miso-intro':('ver_dfe2400b0925',[H,B['clown']]),'miso-release':('ver_025c18402008',[H,N['elias']]),
 'rattle-intro':('ver_a6f93929236c',[H,B['undertaker']]),'rattle-release':('ver_20f6a7a50ed1',[H,N['tomas']]),
 'moth-intro':('ver_1525d9eb5404',[H,B['revenant']]),'moth-release':('ver_a3bf86a6ebb5',[H,N['mara']]),
 'devil-intro':('ver_428660e7b0dc',[H,D]),'victory':('ver_46a93abf93f4',[H,W,N['elias'],N['tomas'],N['mara'],'v5/scenes/dawn-reunion.webp']),
 'defeat':('ver_df4980117eed',[H,D,B['clown'],B['undertaker'],B['revenant']]),
}
for b in B:
  films[f'ultimate-{b}']=({'clown':'ver_28e75005d58b','undertaker':'ver_5bd0a01bd971','revenant':'ver_ce4b170b7cbb','devil':'ver_c219578f680f'}[b],[H,B[b]])
  films[f'finisher-{b}']=({'clown':'ver_e4d061f73f4b','undertaker':'ver_6ae3f978e469','revenant':'ver_12f47f7fe53c','devil':'ver_611882593e02'}[b],[H,B[b]])
only=sys.argv[1:] 
for k,(ver,refs) in films.items():
  if only and k not in only: continue
  src=STORE/f'{ver}.mp4'
  n=int(subprocess.run(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=nb_frames','-of','csv=p=0',str(src)],capture_output=True,text=True).stdout)
  cols=6; rows=3 if n>200 else 2; cnt=cols*rows
  idx=[round(i*(n-1)/(cnt-1)) for i in range(cnt)]
  sel='+'.join(f'eq(n\\,{i})' for i in idx)
  W_=1800
  ins=['-i',str(src)]
  for r in refs: ins+=['-i',str(PUB/r)]
  fc=f"[0:v]select='{sel}',scale=300:-2,tile={cols}x{rows}[g];"
  # note: %{n} after select is renumbered, so label with real index via separate list
  rl=[]
  for j,_ in enumerate(refs): fc+=f"[{j+1}:v]scale=-2:300,format=rgba,pad=iw+8:300:4:0:color=0x303030[r{j}];"; rl.append(f'[r{j}]')
  fc+=''.join(rl)+(f"hstack=inputs={len(refs)}[rr];" if len(refs)>1 else "copy[rr];")
  fc+=f"[rr]scale='min(iw,{W_})':-2,pad={W_}:ih:0:0:color=0x303030,format=rgb24[rp];[g]format=rgb24[gp];[rp][gp]vstack=inputs=2[o]"
  out=OUT/f'{k}.jpg'
  r=subprocess.run(['ffmpeg','-nostdin','-y','-v','error',*ins,'-filter_complex',fc,'-map','[o]','-frames:v','1','-q:v','4',str(out)],capture_output=True,text=True)
  print(k,n,'frames idx',idx, r.stderr[-300:])
