// Work on the voiced nucleus of each syllable. LPC gives a smooth spectral
// envelope independent of the singer's harmonic spacing. Avoid consonants.
function matchPronunciation(stem,words,force=false){
 if(!stem||!words?.length)return
 if(!force&&words.every(n=>n.autoVowel))return
 const size=320,order=11
 const win=Float64Array.from({length:size},(_,i)=>.54-.46*Math.cos(2*Math.PI*i/(size-1)))
 const frame=new Float64Array(size),r=new Float64Array(order+1),a=r.slice(),prev=r.slice()
 const table=Array.from({length:60},(_,k)=>Array.from({length:order+1},(_,j)=>{
  const phase=(k+3)*50*2*Math.PI*j/8000
  return [Math.cos(phase),Math.sin(phase)]
 }))
 const envelope=new Float64Array(table.length)
 function analyzeFrame(time){
  const pos=Math.round(time*24000)-480
  let last=0,energy=0
  for(let k=0,i=pos;k<size;k++,i+=3){
   const y=((stem[i-2]||0)+4*(stem[i-1]||0)+6*(stem[i]||0)+4*(stem[i+1]||0)+(stem[i+2]||0))/16
   frame[k]=(y-.965*last)*win[k];last=y;energy+=y*y
  }
  if(energy<.00002)return
  for(let i=0;i<=order;i++){
   let sum=0
   for(let j=i;j<size;j++)sum+=frame[j]*frame[j-i]
   r[i]=sum
  }
  a.fill(0);a[0]=1
  let err=r[0]*1.002+1e-12
  for(let i=1;i<=order;i++){
   let g=r[i]
   for(let j=1;j<i;j++)g+=a[j]*r[i-j]
   const q=-g/err
   if(Math.abs(q)>=1)return
   prev.set(a)
   for(let j=1;j<i;j++)a[j]+=q*prev[i-j]
   a[i]=q;err*=1-q*q
  }
  for(let k=0;k<table.length;k++){
   let re=1,im=0
   const row=table[k]
   for(let j=1;j<=order;j++){re+=row[j][0]*a[j];im+=row[j][1]*a[j]}
   envelope[k]=-10*Math.log10(re*re+im*im+1e-9)
  }
  const peak=(i,j)=>{
   let k=i
   for(let t=i+1;t<=j;t++)if(envelope[t]>envelope[k])k=t
   return k
  }
  const first=peak(1,15),second=peak(17,51)
  const low=envelope[peak(1,7)],open=envelope[peak(10,15)],back=envelope[peak(15,26)],front=envelope[peak(32,50)]
  const gap=front-back
  const openness=open-low
  return {energy,first:150+50*first,second:150+50*second,gap,openness,bright:front-low,clarity:1-err/r[0]}
 }

 for(const n of words){
  if(n.autoVowel&&!force)continue
  const rows=[]
  const count=Math.min(15,Math.max(4,Math.ceil(n.duration/.022)))
  const length=Math.min(n.duration,.65)
  for(let i=0;i<count;i++){
   const fraction=.12+.72*(i+.5)/count
   const v=analyzeFrame(n.time+fraction*length)
   if(v)rows.push({...v,fraction})
  }
  if(!rows.length){n.autoVowel="o";continue}
  const loud=Math.max(...rows.map(q=>q.energy))
  const keep=rows.filter(q=>q.energy>=loud*.22&&q.clarity>.35)
  const good=keep.length?keep:rows
  // Decide from the sustained vowel, not the attack or a bright off-glide.
  // Weight voiced frames by energy and proximity to the syllable center.
  const weight=v=>Math.sqrt(v.energy/loud)*(1-.9*Math.abs(v.fraction-.46))
  const total=good.reduce((sum,v)=>sum+weight(v),0)
  const quantile=(key,x)=>{
   const values=good.map(q=>q[key]).sort((a,b)=>a-b)
   return values[Math.round((values.length-1)*x)]
  }
  const f={first:quantile('first',.58),second:quantile('second',.55),gap:quantile('gap',.5),openness:quantile('openness',.56),bright:quantile('bright',.55)}
  const {first,second,gap,openness,bright}=f
  // A high harmonic alone is insufficient. Look for an open first formant
  // and compatible second-formant evidence in the SAME frames.
  function isOpen(v){
   if(v.openness<.35||v.gap>5||(v.second>=1950&&v.gap>1))return false
   if(v.first>=700)return true
   return v.first>=650&&v.openness>=2&&v.second>=1300&&v.second<=1800&&v.gap>=-12
  }
  const candidates=keep.filter(isOpen)
  const openShare=candidates.reduce((sum,v)=>sum+weight(v),0)/total
  const open=candidates.length>=2&&openShare>=.48&&first>=650&&gap<=5
  const rounded=(gap< -5&&first<600&&openness<3.5)||(second<1550&&bright< -8&&openness<0)
  const back=(gap< -8&&second<=1500)||(gap< -4&&bright< -7)
  const front=gap>3||second>=1950||(bright> -7&&gap> -2)
  const clear=bright> -5||openness> -8&&first>=400
  if(rounded||(!open&&back))n.autoVowel='o'
  else if(open)n.autoVowel='a'
  else if(front)n.autoVowel=clear?'i':'ee'
  else n.autoVowel=gap< -5||bright< -14?'o':'ee'
 }
}
// Estimate continuous F0 independently of the semitone grid used for segmentation.
// 10 ms hop, centered normalized autocorrelation, parabolic peak interpolation.
function vocalBends(stem,words){
 const repaired=new Set()
 trackVoice(stem,words,repaired)
 for(const n of words)n.curve=steadyBend(n)
 return repaired
}
function trackVoice(stem,words,repaired){
 if(!words.length)return
 const audio=new Float32Array(Math.floor(stem.length/3)),lags=new Float64Array(131)
 for(let i=1;i<audio.length-1;i++){
  const j=3*i
  audio[i]=(stem[j-2]+stem[j+2]+4*(stem[j-1]+stem[j+1])+6*stem[j])/16
 }
 const midis=words.map(n=>n.midi).sort((a,b)=>a-b),center=midis[midis.length>>1]
 function search(t,hint){
  const begin=Math.round(t*8000)-152
  let energy=0
  for(let j=0;j<304;j++)energy+=(audio[begin+j]||0)**2
  if(energy<.00001)return []
  let front=energy,back=energy
  const candidates=[]
  for(let k=1;k<=130;k++){
   front-=(audio[begin+304-k]||0)**2;back-=(audio[begin+k-1]||0)**2
   if(k<7)continue
   let product=0
   const start=Math.max(0,begin),end=Math.min(audio.length,begin+304)-k
   for(let i=start;i<end;i++)product+=audio[i]*audio[i+k]
   lags[k]=2*product/(front+back+1e-10)
   const j=k-1,v=lags[j]
   if(j<8||v<.37||v<lags[j-1]||v<=lags[j+1])continue
   const delta=.5*(lags[j+1]-lags[j-1])/(2*v-lags[j-1]-lags[j+1]+1e-9)
   const m=69+12*Math.log2(8000/(j+delta)/440)
   const r=Math.min(1,v+.25*delta*(lags[j+1]-lags[j-1]))
   candidates.push({m,r,cost:1-r+.005*Math.min(10,Math.abs(hint-m))+.004*Math.abs(center-m)+.0016*j})
  }
  return candidates
 }
 const lin=(c,u)=>{
  if(!c?.length)return 0
  const p=Math.max(0,Math.min(1,u))*(c.length-1),j=Math.floor(p)
  return c[j]+(p-j)*((c[j+1]??c[j])-c[j])
 }
 let count=0
 for(let a=0,b;a<words.length;a=b){
  b=a+1
  while(b<words.length&&!words[b-1].breath&&Math.abs(words[b].time-words[b-1].time-words[b-1].duration)<.04)b++
  const start=words[a].time,end=words[b-1].time+words[b-1].duration
  const frames=Math.ceil((end-start)*100)+1
  count+=frames
  if(count>150000)throw Error('重叠音符过多，无法跟踪转音')
  const track=[],prior=[]
  let last=[],lastStep=-1,current=a
  for(let i=0;i<frames;i++){
   const t=start+i*.01
   while(current+1<b&&t>=words[current+1].time)current++
   const n=words[current],hint=n.midi+lin(n.curve,(t-n.time)/n.duration)
   prior.push(hint)
   const row=search(t,hint)
   if(!row.length)continue
   for(let c of row){
    c.i=i
    let best=Infinity
    for(let p of last){
     const d=Math.abs(p.m-c.m),jump=(.047*d+.12*Math.max(0,d-1)) / Math.sqrt(i-lastStep)
     const cost=p.cost+Math.min(1.6,jump)
     if(cost<best){best=cost;c.from=p}
    }
    if(last.length)c.cost+=best
   }
   last=row;lastStep=i
  }
  if(!last.length)continue
  let path=last.reduce((x,y)=>x.cost<y.cost?x:y)
  for(;path;path=path.from){
   if(path.r>=.52&&Math.abs(path.m-prior[path.i])<=16)track.push(path)
  }
  track.reverse()
  if(track.length<3)continue
  const f=[]
  for(let i=0,k=0;i<frames;i++){
   while(k+1<track.length&&track[k+1].i<=i)k++
   const p=track[k],q=track[k+1]||p
   const u=Math.min(1,Math.max(0,(i-p.i)/Math.max(1,q.i-p.i)))
   let m=p.m+(q.m-p.m)*u
   if(Math.abs(m-prior[i])>6&&Math.abs(m-prior[i])<15&&Math.abs(m-center)>Math.abs(prior[i]-center)+5)m=prior[i]
   if(Math.min(Math.abs(i-p.i),Math.abs(q.i-i))>10)m=prior[i]
   f.push(m)
  }
  // Collapse isolated subharmonics and reject implausible jumps during
  // a short consonant. Sustained, well-supported register changes survive.
  for(let i=1;i<frames-1;i++){
   if(Math.abs(f[i]-f[i-1])<3.6)continue
   for(let k=i+1;k<Math.min(i+10,frames);k++){
    if(Math.abs(f[k]-f[i-1])>1.6)continue
    for(let j=i;j<k;j++)f[j]=f[i-1]+(f[k]-f[i-1])*(j-i+1)/(k-i+1)
    break
   }
  }
  const smooth=f.map((x,i)=>{
   const a=f[i-1]??x,b=f[i+1]??x
   return (a+b+2*Math.max(Math.min(a,b),Math.min(Math.max(a,b),x)))/4
  })
  for(let i=1;i<frames;i++){
   const delta=smooth[i]-smooth[i-1]
   if(Math.abs(delta)<1.9)continue
   const left=Math.max(0,i-2),right=Math.min(frames-1,i+1)
   for(let k=left+1;k<right;k++)smooth[k]=smooth[left]+(smooth[right]-smooth[left])*(k-left)/(right-left)
  }
  for(let j=a;j<b;j++){
   const n=words[j],steps=Math.max(2,Math.round(n.duration*100))
   const values=Array.from({length:steps+1},(_,i)=>lin(smooth,(n.time-start+n.duration*i/steps)*100/(frames-1)))
   if(guardOctaveTail(stem,n,values))repaired.add(n)
   n.midi=Math.round([...values].sort((x,y)=>x-y)[values.length>>1])
   n.curve=values.map(m=>Math.round((m-n.midi)*1000)/1000)
  }
 }
}

// Shape a single syllable independently. Neither its base key nor the adjacent
// syllable can move. Use a time-based window even for hand-drawn/legacy data.
function steadyBend(n){
 const input=n.curve
 if(!input?.length)return input
 const duration=Math.max(.001,n.duration)
 const length=Math.max(5,Math.min(60001,Math.round(duration*100)+1))
 const dt=duration/(length-1)
 const raw=Array.from({length},(_,i)=>{
  const pos=i*(input.length-1)/(length-1),j=Math.floor(pos)
  return input[j]+((input[j+1]??input[j])-input[j])*(pos-j)
 })
 const limit=(v,a,b)=>Math.min(b,Math.max(a,v))
 const median=v=>v.sort((a,b)=>a-b)[v.length>>1]
 const long=limit((duration-.16)/.58,0,1)
 const trim=Math.min(Math.floor(length*.22),Math.round(.045/dt))
 const interior=raw.slice(trim,length-trim)
 const center=limit(median(interior),-.48,.48)
 const width=.94+2.55*long
 const radius=Math.min(3,Math.max(1,Math.round(.025/dt)))
 const stable=raw.map((v,i)=>{
  const w=raw.slice(Math.max(0,i-radius),i+radius+1)
  const d=median(w)-center,abs=Math.abs(d)
  // Avoid chasing an adjacent note or a brief subharmonic at the edges.
  const edge=limit(Math.min(i,length-i-1)*dt/.058,0,1)
  const body=limit((abs-.075)*(.62+.36*long),0,width)
  const weight=abs>width+.8?.35+.65*edge:.82+.18*edge
  return center*.8+Math.sign(d)*body*weight
 })
 // Symmetric smoothing removes short reversals without delaying the attack.
 function filter(src){
  return src.map((v,i)=>{
   let sum=0,w=0
   for(let k=-4;k<=4;k++){
    const weight=5-Math.abs(k)
    sum+=src[limit(i+k,0,length-1)]*weight;w+=weight
   }
   return sum/w
  })
 }
 let y=filter(stable)
 const step=dt*(13+11*long)
 function bounded(source){
  const result=[source[0]]
  for(let i=1;i<length;i++)result.push(limit(source[i],result[i-1]-step,result[i-1]+step))
  return result
 }
 const forward=bounded(y),backward=bounded(y.slice().reverse()).reverse()
 return filter(y.map((_,i)=>(forward[i]+backward[i])/2)).map(v=>+v.toFixed(3))
}

// The end of a vowel may leave a very periodic second harmonic after its
// fundamental has faded. Do not let that residual replace a steady vowel.
// Only repair a weak, sustained, near-octave error with a stable voiced anchor.
function guardOctaveTail(stem,n,values){
 if(n.duration<.21||values.length<16)return false
 const step=n.duration/(values.length-1)
 const power=values.map((_,i)=>{
  const at=Math.round((n.time+step*i)*24000)
  let sum=0
  for(let k=Math.max(0,at-240);k<Math.min(stem.length,at+240);k++)sum+=stem[k]*stem[k]
  return sum/480
 })
 const quantile=(x,q)=>x.slice().sort((a,b)=>a-b)[Math.floor(q*(x.length-1))]
 const loud=quantile(power,.9)
 if(loud<1e-7)return false
 // Find the last strong vowel frame. A fresh, loud octave note therefore
 // remains untouched, even when it follows a brief unvoiced consonant.
 let stop=power.length-1
 while(stop>0&&power[stop]<loud*.115)stop--
 if((power.length-1-stop)*step<.08)return false
 const anchor=[]
 for(let i=stop-2;i>=0&&i>=stop-Math.round(.19/step);i--){
  if(power[i]>loud*.19)anchor.push(values[i])
 }
 if(anchor.length<7)return false
 const key=quantile(anchor,.5)
 if(quantile(anchor,.88)-quantile(anchor,.12)>.6)return false
 const tail=values.slice(stop+1)
 let matches=0,run=0,longest=0
 for(const m of tail){
  if(Math.abs(Math.abs(m-key)-12)<.88){matches++;run++;longest=Math.max(run,longest)}
  else run=0
 }
 if(matches<tail.length*.43||longest*step<.055)return false
 // Keep the pitch of the voiced nucleus through the release. Correct the
 // octave BEFORE choosing the median note and smoothing, never afterwards.
 let start=stop
 while(start>0&&stop-start<6&&Math.abs(values[start]-key)>.24)start--
 for(let i=start+1;i<values.length;i++){
  const k=Math.min(1,(i-start)*step/.045)
  values[i]=values[start]+(key-values[start])*k*k*(3-2*k)
 }
 // Follow the measured drop instead of resynthesizing the room echo at
 // vowel strength. Derive the tail from the anchor for repeatable rereads.
 const shape=n.shape?.length>1?n.shape:Array(values.length).fill(1)
 const onset=Math.floor(start*(shape.length-1)/(values.length-1))
 n.shape=shape.map((v,j)=>{
  if(j<=onset)return v
  const t=j*(values.length-1)/(shape.length-1)
  const progress=Math.min(1,(t-start)*step/.07)
  const level=Math.min(.32,Math.sqrt(power[Math.round(t)]/loud))
  return shape[onset]*(1-progress*(1-level))
 })
 return true
}
