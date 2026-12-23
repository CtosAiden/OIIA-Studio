// Local short-time Fourier analysis. PCM is mono at 24 kHz.
const N=2048,H=480,SR=24000,half=N/2,lo=36,hi=89,rest=hi+1
const win=Float32Array.from({length:N},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/N))
const cs=win.map((_,i)=>Math.cos(2*Math.PI*i/N)),sn=win.map((_,i)=>Math.sin(2*Math.PI*i/N))
const rev=win.map((_,i)=>{let a=0;for(let j=N;j>1;j>>=1){a=a*2+(i&1);i>>=1}return a})
function fft(x,y,inv=false){
 for(let i=0;i<N;i++){let j=rev[i];if(j>i){let a=x[i];x[i]=x[j];x[j]=a;a=y[i];y[i]=y[j];y[j]=a}}
 for(let b=1;b<N;b*=2)for(let i=0;i<N;i+=2*b)for(let j=i,k=0;j<i+b;j++,k+=half/b){
  let p=j+b,c=cs[k],s=inv?sn[k]:-sn[k],u=c*x[p]-s*y[p],v=s*x[p]+c*y[p]
  x[p]=x[j]-u;y[p]=y[j]-v;x[j]+=u;y[j]+=v
 }
}
const freq=m=>440*Math.pow(2,(m-69)/12)
// Stabilize the note events only. Keep the raw pitch contour for the
// accompaniment mask so that the original vocal vibrato is still removed.
function sungNotes(path,power,flux,floor){
 const line=path.slice(),runs=[]
 const newAttack=t=>t>1&&flux[t]>power[t]*.76&&power[t-2]<power[t]*.65
 for(let i=1;i<line.length-1;i++){
  if(line[i]===rest&&line[i-1]!==rest&&line[i+1]!==rest&&Math.abs(line[i-1]-line[i+1])<=2&&power[i]>floor&&power[i]>.65*Math.max(power[i-1],power[i+1])&&!newAttack(i+1)){
   line[i]=Math.round((line[i-1]+line[i+1])/2)
  }
  if(line[i-1]===line[i+1]&&line[i-1]!==rest&&power[i]>floor&&!newAttack(i))line[i]=line[i-1]
 }
 for(let i=0,j;i<line.length;i=j){
  j=i+1
  while(j<line.length&&line[j]===line[i])j++
  runs.push({a:i,b:j,n:line[i]})
 }
 for(let i=0;i<runs.length;i++){
  let r=runs[i]
  if(r.n===rest||r.b-r.a>9)continue
  let end=i,min=r.n,max=r.n,turns=0,prev=0
  for(let k=i+1;k<runs.length;k++){
   let u=runs[k]
   if(u.n===rest||u.b-u.a>9||newAttack(u.a)||Math.max(max,u.n)-Math.min(min,u.n)>2)break
   let sign=Math.sign(u.n-runs[k-1].n)
   if(sign!==prev&&prev)turns++
   min=Math.min(min,u.n);max=Math.max(max,u.n);prev=sign;end=k
  }
  if(turns<4||runs[end].b-r.a<18)continue
  // At least two oscillations without a new attack in a narrow interval.
  let mean=0
  for(let j=r.a;j<runs[end].b;j++)mean+=line[j]
  line.fill(Math.round(mean/(runs[end].b-r.a)),r.a,runs[end].b)
  i=end
 }
 for(let a=0,b;a<line.length;a=b){
  b=a+1
  while(b<line.length&&line[b]===line[a])b++
  let before=line[a-1],after=line[b]
  if(line[a]===rest||b-a>4||newAttack(a))continue
  if(before===after&&before!==rest&&Math.abs(line[a]-before)<=2&&!newAttack(b))line.fill(before,a,b)
  else if(!a&&Math.abs(after-line[a])===1&&line[b+8]===after)line.fill(after,a,b)
  else if(b===line.length&&Math.abs(before-line[a])===1&&line[a-9]===before)line.fill(before,a,b)
 }
 return line
}
// Estimate vowel attacks separately from pitch transitions. A prolonged word
// can cross multiple scale tones, and two syllables can share one pitch.
function vocalEvents(samples,side,line,flux,power,notes){
 const count=line.length,level=new Float32Array(count),air=level.slice(),onset=level.slice(),focus=level.slice()
 for(let t=0;t<count;t++){
  let low=0,high=0,spatial=0
  for(let i=Math.max(2,t*H-H);i<Math.min(samples.length,t*H+H);i++){
   let a=samples[i],h=a-2*samples[i-1]+samples[i-2]
   low+=a*a;high+=h*h
   if(side)spatial+=side[i]*side[i]
  }
  focus[t]=Math.sqrt(low/(low+spatial+.000001))
  level[t]=Math.sqrt(low);air[t]=Math.sqrt(high)
 }
 const peak=level.slice().sort()[Math.floor(.96*count)]||1
 const run=(a,b,fn)=>{let v=0;for(let j=Math.max(0,a);j<Math.min(b,count);j++)v=Math.max(v,fn[j]);return v}
 for(let i=3;i<count-3;i++){
  let next=run(i+1,i+5,level),prior=run(i-6,i-1,level)
  let valley=1-level[i]/(Math.min(prior,next)+1e-6)
  let hiss=run(i-2,i+1,air)/(.01+next)
  let attack=run(i,i+3,flux)/(.001+power[i+1])
  if(next>peak*.055&&focus[i+2]>.46&&level[i]<=Math.min(level[i-1],level[i+1])&&prior>peak*.038)
   onset[i]=valley+.12*Math.min(1,hiss)+.1*Math.min(1,attack)
 }
 const localPeak=i=>onset[i]===run(i-4,i+5,onset)
 const segments=[]
 for(let n of notes){
  let start=Math.round(n.time*50),end=Math.round((n.time+n.duration)*50),a=start
  for(let j=start+4;j<=end-4;j++){
   if(onset[j]>.46&&localPeak(j)&&j-a>=4){
    segments.push({time:a/50,duration:(j-a)/50,midi:n.midi});a=j
   }
  }
  segments.push({time:a/50,duration:n.time+n.duration-a/50,midi:n.midi})
 }
 let words=[],group=[]
 function close(){
  if(!group.length)return
  let a=group[0].time,b=group.at(-1).time+group.at(-1).duration
  let loud=run(Math.round(a*50),Math.round(b*50),level)
  if(b>a+.049&&loud>peak*.033){
   let points=Math.max(2,Math.ceil((b-a)*50)),j=0,bins=[]
   for(let i=0;i<points;i++){
    let t=a+(b-a)*i/(points-1)
    while(j+1<group.length&&group[j+1].time<=t)j++
    bins.push(group[j].midi)
   }
   let midi=[...bins].sort((x,y)=>x-y)[Math.floor(points/2)]
   let curve=bins.map((v,i)=>Math.round(100*([1,2,3,2,1].reduce((s,w,k)=>s+w*bins[Math.max(0,Math.min(points-1,i+k-2))],0)/9-midi))/100)
   words.push({time:a,duration:b-a,midi,curve,velocity:Math.min(1,.52+.39*Math.sqrt(loud/peak))})
  }
  group=[]
 }
 for(let n of segments){
  const old=group.at(-1),i=Math.round(n.time*50)
  if(old){
   const gap=n.time-old.time-old.duration,d=Math.abs(old.midi-n.midi)
   const articulation=run(i-2,i+3,onset)
   const restart=gap>.045||articulation>.36||d>=5||
    (d>=1&&n.duration>=.1&&old.duration>=.1&&articulation>.19)||
    (old.duration>.32&&n.duration>.32)||(n.time-group[0].time>.5&&d>=2&&n.duration>.12)||d===0
   if(restart)close()
  }
  group.push(n)
 }
 close()
 return words
}
// Re-score harmonic candidates on the vocal stem. Use normalized autocorrelation
// for octaves and refine the selected pitch continuously between piano keys.
function periodicity(data,center,scores){
 const a=new Float32Array(420),v=new Float32Array(129)
 for(let i=0,k=center-630;i<a.length;i++,k+=3){
  if(k>=0&&k+2<data.length)a[i]=data[k]+data[k+1]+data[k+2]
 }
 let strongest=0
 const choices=[]
 for(let lag=6;lag<129;lag++){
  let dot=0,en=0
  for(let i=0;i<a.length-lag;i++){
   const x=a[i],y=a[i+lag]
   dot+=x*y;en+=x*x+y*y
  }
  v[lag]=2*dot/(en+1e-7)
  let k=lag-1
  if(k<7||v[k]<.25||v[k]<=v[k-1]||v[k]<v[k+1])continue
  const d=.5*(v[k+1]-v[k-1])/(2*v[k]-v[k-1]-v[k+1]+1e-8)
  const m=69+12*Math.log2(8000/((k+d)*440)),p=Math.round(m)
  if(p>=lo&&p<=hi)choices.push([m,v[k]])
  strongest=Math.max(strongest,v[k])
 }
 for(let i=lo;i<=hi;i++)scores[i]*=.78
 for(let [m,conf] of choices){
  if(conf<.78*strongest)continue
  let p=Math.round(m)
  scores[p]+=1.9*(conf-.23)*(1-.46*Math.abs(p-m))
  if(conf>strongest*.93)break
 }
 return {choices,strongest}
}
function phrases(stem,line,power,flux,pitchInfo,duration,center,spread){
 const size=line.length,frames=new Float32Array(size),strength=frames.slice()
 const reference=Float32Array.from(power).sort()[Math.floor(.91*size)]
 const rel=power.map(v=>v/(reference+1e-6))
 const smooth=(arr,i)=>((arr[i-1]??arr[i])+arr[i]*2+(arr[i+1]??arr[i]))*.25
 const runs=(mask,fn)=>{for(let i=0,j;i<size;i=j){j=i+1;while(j<size&&mask[i]===mask[j])j++;fn(i,j,mask[i])}}
 const voiced=new Uint8Array(size)
 for(let i=0;i<size;i++){
  const m=line[i],q=pitchInfo[i]
  let near=m,best=.86
  for(const [val,r] of q.choices)if(Math.abs(val-m)<best&&r>.71*q.strongest){best=Math.abs(val-m);near=val}
  frames[i]=near
  if(m!==rest&&q.strongest>.46&&rel[i]>.083&&Math.abs(near-center)<spread+5)voiced[i]=1
  let sum=0
  for(let j=Math.max(0,i*H-H/2);j<Math.min(stem.length,i*H+H/2);j++)sum+=stem[j]*stem[j]
  strength[i]=Math.sqrt(sum)
 }
 // Sustain quiet vowels near strong voiced frames. A harmonic tracker may
 // switch up an octave as the fundamental dies out; don't switch registers.
 function extend(i,prev){
  if(i<0||i>=size||voiced[i]||rel[i]<.033||pitchInfo[i].strongest<.27)return false
  let best=frames[prev],cost=.85
  for(const [pitch,c] of pitchInfo[i].choices){
   const d=Math.abs(pitch-frames[prev])*.26+1-c
   if(d<cost&&c>.32){best=pitch;cost=d}
  }
  frames[i]=Math.abs(best-center)>spread+4?frames[prev]:best
  voiced[i]=1
  return true
 }
 const anchors=voiced.slice()
 runs(anchors,(a,b,v)=>{
  if(v&&b-a>=4){
   for(let i=b;i<b+16&&extend(i,i-1);i++){}
   for(let i=a-1;i>=a-4&&extend(i,i+1);i--){}
  }
 })
 // Bridge brief unpitched consonants within a phrase; do not fill actual rests.
 runs(voiced,(a,b,v)=>{
  if(!v&&a&&b<size&&(b-a<=6||(b-a<=12&&mx(rel,a,b)>.18))){
   if(b-a>5&&mx(rel,a+1,b-1)<.048)return
   for(let i=a;i<b;i++)frames[i]=frames[a-1]+(frames[b]-frames[a-1])*(i-a+1)/(b-a+1)
   voiced.fill(1,a,b)
  }
 })
 const words=[]
 const color=new Float32Array(size)
 for(let i=2;i<size-2;i++){
  let dist=0
  for(let k=0;k<24;k++)dist+=(pitchInfo[i-2].bands[k]-pitchInfo[i+2].bands[k])**2
  color[i]=Math.sqrt(dist)
 }
 function mx(arr,i,j){let m=0;for(let k=Math.max(0,i);k<Math.min(size,j);k++)m=Math.max(m,arr[k]);return m}
 runs(voiced,(a,b,on)=>{
  if(!on||b-a<4)return
  let clean=0,loud=mx(rel,a,b)
  for(let j=a;j<b;j++)if(rel[j]>.17&&pitchInfo[j].strongest>.53)clean++
  if(loud<.18||clean<Math.min(7,Math.ceil((b-a)*.17))||b-a<10&&loud<.5)return
  // Select local vowel attacks by depth and spectral change. Never split a
  // smooth pitch glide just because it crosses a semitone boundary.
  let candidates=[]
  for(let i=a+4;i<b-3;i++){
   let level=smooth(strength,i),before=mx(strength,i-7,i-1),after=mx(strength,i+1,i+7)
   let depth=1-level/(.00001+Math.min(before,after))
   let change=Math.abs(frames[i-2]-frames[i+2])
   let rise=mx(flux,i,i+3)/(mx(power,i,i+4)+1e-5)
   let dip=level<=smooth(strength,i-1)&&level<=smooth(strength,i+1)
   let edge=color[i]>=color[i-1]&&color[i]>color[i+1]
   if(!dip&&!edge||Math.min(before,after)<reference*.00024)continue
   // A consonant can be noisy right up to the vowel. Use both sides to
   // reject a lone transient in a quiet breath or slow pitch drift.
   let contrast=mx(color,i-1,i+2)
   let score=.82*Math.max(0,depth)+.6*contrast+.08*Math.min(1.6,rise)+.06*Math.min(2,change)
   // Favor a strong new vowel over reverb, breath noise or a fading tail.
   const incoming=mx(rel,i+1,i+6),outgoing=mx(rel,i-5,i)
   score+=.4*(Math.min(.85,incoming)-.56)+.08*Math.min(.7,Math.max(0,incoming-outgoing))+(dip?.05:0)
   if(score>.59&&(dip&&depth>.20||edge&&contrast>.40)){
    candidates.push([i,score])
   }
  }
  let cuts=[a,b]
  for(let [t,score] of candidates.sort((a,b)=>b[1]-a[1])){
   const space=score>.77?7:10
   if(cuts.every(j=>Math.abs(t-j)>=space))cuts.push(t)
  }
  cuts.sort((x,y)=>x-y)
  // Place new attacks on the rising vowel just after a consonant or dip.
  // Keep the start and end of the voiced phrase unchanged.
  for(let i=1;i<cuts.length-1;i++){
   const t=cuts[i]
   cuts[i]+=strength[t+1]>1.55*strength[t]?1:2
  }
  // Extend the tail while periodic energy is still audible, even if the
  // best individual spectral peak has become an overtone.
  const filtered=[]
  for(let i=a;i<b;i++){
   let group=[]
   for(let k=Math.max(a,i-2);k<=Math.min(b-1,i+2);k++)group.push(frames[k])
   group.sort((x,y)=>x-y)
   filtered.push(group[group.length>>1])
  }
  // Smooth the curve in continuous time, before splitting it into words.
  for(let k=0;k<filtered.length;k++){
   let jump=k>0?filtered[k]-filtered[k-1]:0
   if(Math.abs(jump)>10&&Math.abs(filtered[k]-center)>spread+1)
    filtered[k]-=12*Math.round(jump/12)
  }
  for(let j=0;j<cuts.length-1;j++){
   let m=cuts[j],n=cuts[j+1],t=m*.02,end=Math.min(duration,n*.02)
   if(end<=t)continue
   const vals=[]
   for(let i=m;i<=n;i++){
    let val=0
    for(let k=-2;k<=2;k++)val+=(3-Math.abs(k))*smooth(filtered,Math.min(b-a-1,Math.max(0,i-a+k)))
    vals.push(val/9)
   }
   const midi=Math.round([...vals].sort((x,y)=>x-y)[vals.length>>1])
   let curve=vals.map(x=>Math.round(100*(x-midi))/100)
   let velocity=Math.min(1,.53+.39*Math.sqrt(mx(rel,m,n)))
   let shape=[]
   for(let i=m;i<=n;i++){
    let level=mx(rel,i-2,i+3)
    shape.push(Math.min(1.09,.58+.46*Math.sqrt(level)))
   }
   words.push({time:t,duration:end-t,midi,velocity,curve,shape,breath:n===b})
  }
 })
 return words
}
function analyze(data,side,stems=null){
 const pitchInfo=[]
 const frames=Math.ceil(data.length/H)+1,x=new Float32Array(N),y=x.slice(),mag=x.slice(),prev=x.slice()
 const peaks=[],flux=[],power=[],pitchBin=Array.from({length:rest},(_,i)=>freq(i)*N/SR)
 function read(t){
  for(let i=0,j=t*H-half;i<N;i++,j++)x[i]=(data[j]||0)*win[i]
  y.fill(0);fft(x,y)
 }
 let max=0
 for(let t=0;t<frames;t++){
  if(!(t%100))postMessage(stems?{progress:72+Math.round(26*t/frames),stage:'跟踪人声音高与换字位置'}:{progress:Math.round(60*t/frames)})
  read(t)
  let loud=0,top=0,change=0
  for(let i=3;i<half;i++){
   let v=mag[i]=Math.sqrt(x[i]*x[i]+y[i]*y[i])
   if(i>=7&&i<=430){loud+=v*v;top=Math.max(top,v);change+=Math.max(0,v-prev[i]);prev[i]=v}
  }
  power[t]=Math.sqrt(loud);max=Math.max(max,power[t]);flux.push(change)
  let score=new Float32Array(rest+1)
  // Interpolate local spectral maxima, then assign partials to possible fundamentals.
  for(let i=5;i<440;i++){
   if(mag[i]<top*.035||mag[i]<mag[i-1]||mag[i]<=mag[i+1])continue
   let bin=i+.5*(mag[i+1]-mag[i-1])/(2*mag[i]-mag[i-1]-mag[i+1]+1e-10)
   for(let h=1;h<=8;h++){
    let m=69+12*Math.log2(bin*SR/(440*N*h)),p=Math.round(m)
    if(p<lo)break
    if(p>hi)continue
    let weight=[0,1,.65,.51,.43,.34,.29,.25,.22][h]
    score[p]+=weight*Math.pow(mag[i]/(top+1e-10),.8)*(1-.65*Math.abs(p-m))
   }
  }
  for(let p=lo;p<=hi;p++){
   let fundamental=mag[Math.round(pitchBin[p])]/(top+1e-10)
   score[p]*=(.6+.4*Math.min(1,fundamental*7))*(p<67?.53+(p-lo)*.014:p>81?.92:1)
  }
  if(stems){
   const info=periodicity(data,t*H,score)
   // A normalized, compressed spectral envelope responds to vowel changes
   // even when there is no silence or change of fundamental frequency.
   let bands=new Float32Array(24),total=1e-8
   for(let k=0;k<24;k++){
    let e=0
    for(let j=k*18;j<(k+1)*18;j++)e+=mag[j]*mag[j]
    total+=Math.sqrt(e);bands[k]=Math.sqrt(Math.sqrt(e))
   }
   for(let k=0;k<24;k++)bands[k]/=Math.sqrt(total)
   info.bands=bands;pitchInfo.push(info)
  }
  peaks.push(score)
 }
 if(max<.002)throw Error('没有检测到音频信号')
 // Trace a single continuous melodic line through ambiguous polyphonic frames.
 const back=[],path=[],floor=max*(stems?.032:.014)
 let center=60,spread=14
 if(stems){
  const tones=[]
  for(let i=0;i<frames;i++)if(power[i]>max*.105&&pitchInfo[i].strongest>.78){
   const sc=peaks[i]
   tones.push(sc.indexOf(Math.max(...sc)))
  }
  if(tones.length>5){
   tones.sort((x,y)=>x-y)
   center=tones[tones.length>>1]
   spread=Math.max(9,Math.min(17,(tones[Math.floor(tones.length*.9)]-tones[Math.floor(tones.length*.1)])*.85))
  }
 }
 let last=new Float32Array(rest+1)
 for(let t=0;t<frames;t++){
  let next=last.slice(),pick=new Uint8Array(rest+1),s=peaks[t],quiet=power[t]<floor
  for(let p=lo;p<=rest;p++){
   let best=-Infinity,jump=0
   for(let j=lo;j<=rest;j++){
    let d=Math.abs(p-j)
    let cost=j===p?0:p===rest||j===rest?(stems?2.15:.82):stems?.86+.37*d+Math.max(0,d-6)*.65:1.08+Math.min(1.5,.12*d)
    let v=last[j]-cost
    if(v>best){best=v;jump=j}
   }
   pick[p]=jump
   if(stems){
    const octavePenalty=Math.max(0,Math.abs(p-center)-spread)
    let vote=s[p]/(1+.16*octavePenalty+.022*Math.abs(p-center))
    vote*=Math.min(1,power[t]/(max*.12))*Math.min(1,pitchInfo[t].strongest*1.65)
    next[p]=best+(p===rest?(quiet?1.6:.34):quiet?0:vote)
   }else next[p]=best+(p===rest?(quiet?2:.38):quiet?0:s[p])
  }
  back.push(pick);last=next
 }
 let p=last.indexOf(Math.max(...last.slice(lo)))
 for(let t=frames-1;t>=0;t--){path[t]=p;p=back[t][p]}
 const line=sungNotes(path,power,flux,floor)
 const notes=[]
 for(let a=0,b;a<frames;a=b){
  b=a+1
  while(b<frames&&line[b]===line[a]){
   if(b-a>6&&flux[b]>flux[b-1]*1.3&&flux[b]>flux[b+1]&&flux[b]>power[b]*.85&&power[b-2]<power[b]*.6)break
   b++
  }
  if(line[a]===rest||b-a<3)continue
  let old=notes.at(-1)
  if(old&&old.midi===line[a]&&a*.02-old.time-old.duration>0.001&&a*.02-old.time-old.duration<.055&&power[a-1]>floor)
   old.duration=b*.02-old.time
  else notes.push({time:a*.02,duration:Math.min(data.length/SR,b*.02)-a*.02,midi:line[a],velocity:.8})
 }
 if(!notes.length)throw Error('没有识别出持续的音符，请尝试清晰的独奏或人声。')
 let peak=0,bpm=0
 for(let lag=17;lag<=49;lag++){
  let sum=0
  for(let t=lag;t<frames;t++)sum+=flux[t]*flux[t-lag]
  if(sum>peak){peak=sum;bpm=Math.round(3000/lag)}
 }
 if(stems){
  const words=phrases(data,line,power,flux,pitchInfo,data.length/SR,center,spread)
  if(!words.length)throw Error('未识别到清晰的主唱，请使用人声干轨或选择按音符演奏。')
  // Guard against a brief suppression of the vocal by the separator.
  // Only bridge nearby words when there is audible evidence in the gap.
  for(let k=0;k<words.length-1;k++){
   const n=words[k],m=words[k+1],end=n.time+n.duration
   if(!n.breath||m.time-end>.47)continue
   const a=Math.round(end*50),b=Math.round(m.time*50)
   const gap=power.slice(a,b).filter(x=>x>max*.019).length
   if(gap/(b-a)<.28)continue
   const count=Math.round((m.time-end)*50)
   for(let j=1;j<=count;j++){
    n.curve.push(n.curve.at(-1));n.shape.push(Math.max(.32,n.shape.at(-1)*.86))
   }
   n.duration=m.time-n.time;n.breath=false
  }
  postMessage({progress:98,stage:'跟踪字内转音'})
  vocalBends(data,words)
  postMessage({progress:99,stage:'按原唱发音匹配猫声'})
  matchPronunciation(data,words)
  return {notes,words,bg:stems.bg,vocal:stems.voice,separated:true,bpm,solo:stems.solo,duration:data.length/SR}
 }
 const bg=new Float32Array(data.length),norm=bg.slice()
 for(let t=0;t<frames;t++){
  if(!(t%100))postMessage({progress:60+Math.round(39*t/frames)})
  read(t)
  if(path[t]!==rest){
   let f=pitchBin[path[t]]
   for(let i=1;i<half;i++){
    let h=Math.round(i/f)
    if(h<1||h>20)continue
    let d=Math.abs(i-f*h)/(1.25+i*.019)
    if(d>2.5)continue
    let gain=1-.988*Math.exp(-.55*d*d*d*d)
    x[i]*=gain;x[N-i]*=gain;y[i]*=gain;y[N-i]*=gain
   }
  }
  fft(x,y,true)
  for(let i=0,j=t*H-half;i<N;i++,j++)if(j>=0&&j<bg.length){
   bg[j]+=x[i]*win[i]/N;norm[j]+=win[i]*win[i]
  }
 }
 let orig=0,out=0
 for(let i=0;i<bg.length;i++){
  bg[i]=bg[i]/norm[i]+(side?.[i]||0)*.65
  orig+=data[i]*data[i];out+=bg[i]*bg[i]
 }
 const words=vocalEvents(data,side,line,flux,power,notes)
 return {notes,words,bg,bpm,solo:out<orig*.055,duration:data.length/SR}
}
onmessage=async({data})=>{try{
 if(!self.bundledWorker&&(data.vocal||data.isolated))importScripts('pronunciation.js?v=10')
 let stems=null
 if(data.vocal){
  try{
   if(!self.bundledWorker)importScripts('separate.js?v=4')
   stems=await separateVoice(data.pcm,data.side,data.localModel,data.localWasm)
  }catch(e){
   console.error('Local model:',e)
   postMessage({error:'本地人声模型未能运行。请用新版桌面 Chrome 或 Edge 重新打开 OIIA.html，或改用「人声干轨」。'})
   return
  }
  if(stems.share<.003)throw Error('人声太弱。可以改用人声干轨，或选择按音符演奏纯音乐。')
 }else if(data.isolated){
  stems={voice:data.pcm,bg:new Float32Array(data.pcm.length),solo:true}
 }
 const result=analyze(stems?stems.voice:data.pcm,data.side,stems)
 postMessage(result,stems?[result.bg.buffer,result.vocal.buffer]:[result.bg.buffer])
}catch(e){postMessage({error:e.message})}}
