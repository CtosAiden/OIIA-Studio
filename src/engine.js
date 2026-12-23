const RATE=24000,bank={},pitch=n=>440*2**((n-69)/12),clamp=(n,min,max)=>Math.max(min,Math.min(max,n))
const keyNames=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B']
const noteName=n=>keyNames[(n+120)%12]+(Math.floor(n/12)-1)
const audioDecoder=new OfflineAudioContext(1,1,RATE)
async function asset(name){
 if(typeof portable!=='undefined')return portable.bytes(name).buffer
 const r=await fetch(name)
 if(!r.ok)throw Error('资源加载失败，请刷新重试')
 return r.arrayBuffer()
}
async function loadBank(){
 await Promise.all('o i ee a oiia A2 C3 C4 C5 kick snare hihat'.split(' ').map(async name=>{
  let audio=await audioDecoder.decodeAudioData(await asset(name+'.wav'+(['o','i','ee','a'].includes(name)?'?v=2':'')))
  let data=audio.getChannelData(0)
  if(!['o','i','ee','a','oiia'].includes(name))normalize(data,.65)
  bank[name]=data
 }))
}
function normalize(data,target){
 let peak=.00001
 for(let i=0;i<data.length;i++)peak=Math.max(peak,Math.abs(data[i]))
 for(let i=0;i<data.length;i++)data[i]*=target/peak
 return data
}
function estimateKey(notes){
 let bins=Array(12).fill(0),best=-1,root=0,minor=false
 for(let n of notes)bins[n.midi%12]+=Math.min(n.duration,1.5)
 for(let m=0;m<2;m++)for(let i=0;i<12;i++){
  let weights=m?[6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17]:[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88]
  let score=weights.reduce((a,v,j)=>a+bins[(i+j)%12]*v,0)
  if(score>best){best=score;root=i;minor=!!m}
 }
 return {root,minor}
}
function parseMidi(buf){
 const midi=new Midi(buf),tracks=midi.tracks.filter(t=>t.notes.length).map((t,i)=>{
  let drum=t.channel===9,notes=t.notes.map(n=>({midi:n.midi,velocity:n.velocity,time:n.time,duration:Math.max(.04,n.duration),drum}))
  let avg=0,overlap=0,end=0
  notes.forEach(n=>{avg+=n.midi;if(n.time<end-.035)overlap++;end=Math.max(end,n.time+n.duration)})
  let score=avg/notes.length+Math.log(notes.length)*4-37*overlap/notes.length+(/vocal|melody|lead|旋律|唱/i.test(t.name)?40:0)-(/bass|低音|伴奏|chord/i.test(t.name)?24:0)
  return {notes,drum,score,name:(i+1)+' · '+(t.name?.replace(/:$/,'')||t.instrument.name)}
 })
 if(!tracks.some(t=>!t.drum))throw Error('MIDI 里没有可用的旋律音轨')
 const duration=midi.duration
 if(!Number.isFinite(duration)||duration<=0||duration>600||tracks.reduce((a,t)=>a+t.notes.length,0)>60000)throw Error('支持 10 分钟以内、最多 6 万个音符的 MIDI。')
 const auto=tracks.indexOf(tracks.filter(t=>!t.drum).sort((a,b)=>b.score-a.score)[0])
 const sig=midi.header.keySignatures[0]
 return {tracks,duration,auto,bpm:Math.round(midi.header.tempos[0]?.bpm||120),signature:sig?sig.key+(sig.scale==='minor'?' 小调':' 大调'):null}
}
function chooseTrack(p,idx){
 let selected=p.tracks[idx].notes,base=[],lead=[]
 for(let n of selected){
  let prev=lead.at(-1)
  if(prev&&n.time-prev.time<.035){
   if(n.midi>prev.midi){base.push(prev);lead[lead.length-1]=n}else base.push(n)
  }else if(prev&&prev.time+prev.duration>n.time+.09&&n.midi<prev.midi-4)base.push(n)
  else lead.push(n)
 }
 p.notes=lead.map((n,i)=>({...n,duration:Math.min(n.duration,(lead[i+1]?.time??p.duration)-n.time)}))
 p.backing=base.concat(...p.tracks.filter((_,i)=>i!==idx).map(t=>t.notes))
 p.index=idx;p.autoPiano=!p.backing.some(n=>!n.drum)
}
function harmony(p){
 const {root,minor}=estimateKey(p.notes),beat=60/(p.bpm||110)
 const scale=minor?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11]
 const tone=i=>root+scale[i%7]+12*Math.floor(i/7)
 let notes=[],j=0
 for(let t=0;t<p.duration;t+=2*beat){
  while(j<p.notes.length&&p.notes[j].time+p.notes[j].duration<=t)j++
  if(j>=p.notes.length||p.notes[j].time>=t+beat*2)continue
  let best=-1,triad=[]
  for(let i of [0,3,4,5,1,2,6]){
   let chord=[tone(i),tone(i+2),tone(i+4)],score=0
   for(let k=j;k<p.notes.length&&p.notes[k].time<t+beat*2;k++){
    let n=p.notes[k]
    if(chord.some(m=>m%12===n.midi%12))score+=Math.min(n.duration,beat)
   }
   if(score>best){best=score;triad=chord}
  }
  let bass=43+(triad[0]+5)%12
  ;[bass,bass+triad[1]-triad[0],bass+triad[2]-triad[0]].forEach((m,i)=>notes.push({time:t+(i?beat:0),duration:beat*.92,midi:m,velocity:.64}))
 }
 return notes
}
function renderBacking(p){
 if(p.bg&&!p.autoPiano)return p.bg
 let out=new Float32Array(Math.ceil(p.duration*RATE))
 const keys=[45,48,60,72],names=['A2','C3','C4','C5']
 const events=(p.backing||[]).concat(p.autoPiano?harmony(p):[])
 let work=0
 for(let n of events){
  const m=n.midi,k=keys.reduce((a,v)=>Math.abs(m-a)<Math.abs(m-v)?v:a)
  const sample=bank[n.drum?(m<=36?'kick':[37,38,39,40].includes(m)?'snare':'hihat'):names[keys.indexOf(k)]]
  let ratio=n.drum?1:2**((m-k)/12),start=Math.floor(n.time*RATE),len=Math.min(out.length-start,Math.floor((n.duration+.18)*RATE),Math.floor((sample.length-1)/ratio))
  work+=len
  if(work>280000000)throw Error('同时发声的音符过多，请简化伴奏音轨。')
  for(let i=0;i<len;i++){
   let pos=i*ratio,j=Math.floor(pos),v=sample[j]+(sample[j+1]-sample[j])*(pos-j)
   out[start+i]+=v*n.velocity*Math.min(1,(len-i)/(n.drum?60:3600))
  }
 }
 return normalize(out,.78)
}
// All voices have a finite attack followed by a phase-aligned 80-frame vowel.
// Filter before pitching up. Cache one level per range, independent of song length.
const levels=new WeakMap()
function voiceLevel(data,ratio){
 if(ratio<=1.12)return data
 let cache=levels.get(data)
 if(!cache){cache=new Map();levels.set(data,cache)}
 let step=Math.ceil(Math.log2(ratio)*4)
 if(cache.has(step))return cache.get(step)
 let cutoff=.94/2**(step/4),half=Math.min(240,Math.ceil(9/cutoff)),w=new Float64Array(2*half+1),sum=0
 for(let i=-half;i<=half;i++){
  let x=Math.PI*i,window=.42+.5*Math.cos(x/half)+.08*Math.cos(2*x/half)
  sum+=w[i+half]=window*(i?Math.sin(cutoff*x)/x:cutoff)
 }
 // Keep 160 ms: all later cycles have exactly the same values.
 let low=new Float32Array(3840)
 for(let j=0;j<low.length;j++){
  let value=0
  for(let i=-half;i<=half;i++)value+=w[i+half]*data[j+i<0?j+i+320:j+i]
  low[j]=value/sum
 }
 cache.set(step,low)
 return low
}
const vowels=['o','i','ee','a']
function vowelOf(n,index,voice){
 if(vowels.includes(n.vowel))return n.vowel
 if(voice==='all'&&vowels.includes(n.autoVowel))return n.autoVowel
 return voice==='all'||voice==='cycle'?vowels[index%4]:voice
}
// Sing an entire voiced phrase on a shared phase clock. At a new syllable
// we change the recorded vowel, without restarting the oscillator at zero.
function singPhrase(out,notes,first,last,voice,shift,articulation){
 // Shape the release BEFORE the next onset. Do not shift syllables or
 // insert silence at a change of vowel, even when pitches are identical.
 const soft=articulation==='soft',strong=articulation==='punch'
 const floor=soft?.43:strong?.056:.145
 const accent=soft?.07:strong?.31:.205
 const list=[]
 for(let z=first;z<=last;z++){
  const n=notes[z],next=notes[z+1]
  const ratio=pitch(n.midi+shift)/300
  const rates=(n.curve?.length?n.curve:[0]).map(d=>ratio*2**(d/12))
  const start=Math.round(n.time*RATE)
  const nativeLength=Math.max(1,Math.round(n.duration*RATE))
  const end=Math.min(out.length,z===last?start+nativeLength:Math.round(next.time*RATE))
  const sample=voiceLevel(bank[vowelOf(n,z,voice)],rates.reduce((a,v)=>Math.max(a,v),0))
  list.push({start,end,nativeLength,sample,rates,amp:.34+.71*n.velocity,shape:n.shape})
 }
 const smooth=t=>t*t*(3-2*t)
 function at(values,x){
  const k=x|0
  return values[k]+((values[k+1]??values[k])-values[k])*(x-k)
 }
 function read(s,pos){
  if(pos>=3600)pos=2960+(pos-2960)%640
  const j=pos|0,u=pos-j,a=s[j?j-1:79],b=s[j],c=s[j+1],d=s[j+2]
  return b+.5*u*(c-a+u*(2*a-5*b+4*c-d+u*(3*(b-c)+d-a)))
 }
 let phase=0
 for(let j=0;j<list.length;j++){
  let n=list[j],prior=list[j-1],next=list[j+1]
  const length=n.end-n.start
  const blend=prior?Math.min(soft?410:155,length*.13):0
  const attack=Math.min(length*.15,soft?385:strong?176:224)
  const recovery=Math.min(length*.46,soft?2190:strong?1560:1890)
  const release=Math.min(length*(soft?.16:strong?.36:.255),soft?690:strong?1460:1030)
  const hold=release*(soft?.06:strong?.32:.19)
  const prominent=(!prior?1:Math.min(1,length/(.32*RATE)))
  const lift=accent*(.76+.34*prominent)
  const sustain=soft?.99:strong?.89:.955
  let origin=phase-phase%80
  for(let i=0;i<length;i++){
   const u=Math.min(1,i/n.nativeLength)
   let inc=at(n.rates,u*(n.rates.length-1))
   let amp=n.amp*(n.shape?at(n.shape,u*(n.shape.length-1)):1-.085*u)
   let val=read(n.sample,phase-origin)*amp
   if(i<blend){
    const t=smooth(i/blend)
    // Crossfade in the quiet part of the attack on the shared phase clock.
    const prev=read(prior.sample,phase-prior.origin)*prior.amp*prior.tail
    val=prev+(val-prev)*t
    inc=prior.rates[prior.rates.length-1]*(1-t)+inc*t
   }
   const distance=length-i-1
   const onset=prior?floor:0
   // A short attack and a single gently decaying stress on the syllable.
   // Long melismas and vibrato never re-trigger this envelope.
   let env=i<attack?onset+(1+lift-onset)*smooth(i/attack)
     :i<recovery?sustain+(1+lift-sustain)*smooth((recovery-i)/(recovery-attack)):sustain
   if(next&&distance<release){
    env=floor+(env-floor)*smooth(Math.max(0,(distance-hold)/(release-hold)))
   }else if(!next){
    env*=smooth(Math.min(1,distance/Math.min(820,length*.38)))
   }
   out[n.start+i]+=val*env
   phase+=inc
  }
  n.origin=origin;n.tail=n.shape?n.shape.at(-1):.915
 }
}
function renderCat(p,voice,shift){
 const out=new Float32Array(Math.ceil(p.duration*RATE))
 let work=0,through=-1
 p.notes.forEach((n,z)=>{
  if(z<=through)return
  if(n.curve?.length&&p.legato!==false){
   let end=z
   while(end+1<p.notes.length){
    let a=p.notes[end],b=p.notes[end+1],gap=b.time-a.time-a.duration
    if(!b.curve?.length||gap<-.002||gap>.105||a.breath)break
    end++
   }
   through=end
   work+=Math.ceil(RATE*(p.notes[end].time+p.notes[end].duration-n.time))
   if(work>50000000)throw Error('旋律音符重叠过多')
   singPhrase(out,p.notes,z,end,voice,shift,p.articulation)
   return
  }
  let key=vowelOf(n,z,voice)
  const hz=pitch(n.midi+shift),ratio=hz/300
  const curve=n.curve?.length?n.curve:null
  const rates=curve?.map(x=>ratio*2**(x/12))
  const sample=voiceLevel(bank[key],rates?rates.reduce((a,b)=>Math.max(a,b),0):ratio)
  const start=Math.round(n.time*RATE),len=Math.min(Math.round(n.duration*RATE),out.length-start)
  const attack=Math.min(curve?330:168,len*.23),release=Math.min(curve?950:465,len*.26)
  work+=len
  if(work>50000000)throw Error('旋律音符重叠过多')
  let amp=curve?.31+.78*n.velocity:.68+.42*n.velocity
  // A single forward read through the attack. Preserve fractional phase across wraps.
  let inc=ratio
  for(let i=0,pos=0;i<len;i++,pos+=inc){
   if(rates){
    const x=i*(rates.length-1)/len,k=Math.floor(x)
    inc=rates[k]+((rates[k+1]??rates[k])-rates[k])*(x-k)
   }
   if(pos>=3600)pos=2960+(pos-2960)%640
   let j=Math.floor(pos),u=pos-j
   let a=sample[j?j-1:79],b=sample[j],c=sample[j+1],d=sample[j+2]
   let v=b+.5*u*(c-a+u*(2*a-5*b+4*c-d+u*(3*(b-c)+d-a)))
   let r=Math.min(1,i/attack,(len-i-1)/release)
   let env=r*r*(3-2*r)
   out[start+i]+=v*env*amp*(curve?1-.14*i/len:1)
  }
 })
 return out
}
// Extract the measured periodic component of a custom sample rather than
// repeating its pauses, breaths and changing pitch on every long note.
function stableVowel(data,center,root){
 const len=Math.min(data.length,Math.round(12*RATE/root)),start=clamp(center-(len>>1),0,data.length-len)
 const period=new Float64Array(80)
 for(let h=1;h<=Math.min(35,11000/root);h++){
  let a=0,b=0
  for(let i=0;i<len;i++){
   let x=data[start+i]*(1-Math.cos(2*Math.PI*i/len)),phase=2*Math.PI*i*root*h/RATE
   a+=x*Math.cos(phase);b+=x*Math.sin(phase)
  }
  for(let i=0;i<80;i++)period[i]+=a*Math.cos(2*Math.PI*i*h/80)+b*Math.sin(2*Math.PI*i*h/80)
 }
 let pow=period.reduce((s,v)=>s+v*v,0)/80
 if(pow<1e-8)throw Error('未找到稳定的单音采样')
 const level=Math.min(.17/Math.sqrt(pow),.54/Math.max(...period.map(Math.abs)))
 return Float32Array.from({length:4320},(_,i)=>period[i%80]*level)
}
function setCustom(data){
 let max=0,best=0
 for(let i=0;i<data.length;i+=480){
  let sum=0;for(let j=i;j<Math.min(i+1200,data.length);j++)sum+=data[j]*data[j]
  if(sum>max){best=i;max=sum}
 }
 if(!max||data.length<1800)throw Error('采样太短或音量太低')
 let score=0,lag=0,values=[]
 for(let k=18;k<=360;k++){
  let a=0,b=0,c=0
  for(let i=best;i<Math.min(data.length-k,best+1200);i++){a+=data[i]*data[i+k];b+=data[i]**2;c+=data[i+k]**2}
  values[k]=a/(Math.sqrt(b*c)+1e-12)
  if(values[k-1]>values[k]&&values[k-1]>values[k-2]&&values[k-1]>score+.05){lag=k-1;score=values[lag]}
 }
 if(score<.35)throw Error('未找到稳定音高，请使用清晰、单音的猫声。')
 const off=.5*(values[lag+1]-values[lag-1])/(2*score-values[lag-1]-values[lag+1]+1e-9)
 let s=normalize(data.slice(),.52),first=s.findIndex(x=>Math.abs(x)>.038),last=s.length-1
 while(last>first&&Math.abs(s[last])<.025)last--
 if(last-first<1000)throw Error('请使用更长的采样')
 const root=RATE/(lag+off)
 bank.custom=stableVowel(s,best+600,root);bank.root=root
}
function encodeWav(a,b,g,h){
 const size=a.length*2,raw=new ArrayBuffer(44+size),v=new DataView(raw)
 const word=(i,s)=>[...s].forEach((c,k)=>v.setUint8(i+k,c.charCodeAt(0)))
 const u32=(i,x)=>v.setUint32(i,x,true),u16=(i,x)=>v.setUint16(i,x,true)
 word(0,'RIFF');u32(4,size+36);word(8,'WAVEfmt ');u32(16,16);u16(20,1);u16(22,1);u32(24,RATE);u32(28,RATE*2);u16(32,2);u16(34,16);word(36,'data');u32(40,size)
 for(let i=0;i<a.length;i++)v.setInt16(44+i*2,Math.round(32767*clamp(a[i]*g+(b[i]||0)*h,-1,1)),true)
 return raw
}
