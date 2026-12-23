// A syllable owns one attack. Its pitch line contains offsets (semitones)
// sampled uniformly across its duration, independent of the O I I A sequence.
function curveAt(n,x){
 const c=n.curve
 if(!c?.length)return n.midi
 const u=clamp(x,0,1)*(c.length-1),i=Math.floor(u)
 return n.midi+c[i]+((c[i+1]??c[i])-c[i])*(u-i)
}
function syllable(time,end,tones,velocity=.8){
 const duration=end-time,points=Math.max(3,Math.ceil(duration/.015)+1)
 let j=0
 let values=Array.from({length:points},(_,i)=>{
  let t=time+duration*i/(points-1)
  while(j+1<tones.length&&tones[j+1].time<=t)j++
  let n=tones[j]
  return curveAt(n,(t-n.time)/n.duration)
 })
 // Interpolate across a pitch step inside the word without re-triggering its vowel.
 const smoothed=values.map((v,i)=>[1,2,3,2,1].reduce((s,w,k)=>s+w*values[clamp(i+k-2,0,points-1)],0)/9)
 const midi=Math.round([...values].sort((a,b)=>a-b)[Math.floor(values.length/2)])
 return {autoVowel:tones[0].autoVowel,vowel:tones[0].vowel,lyric:tones.map(t=>t.lyric||"").join("").slice(0,16),breath:tones.at(-1).breath,time,duration,midi,velocity,curve:smoothed.map(x=>Math.round((x-midi)*100)/100)}
}
function splitWord(n,fraction=.5){
 let t=n.time+n.duration*clamp(fraction,.1,.9)
 const parts=[syllable(n.time,t,[n],n.velocity),syllable(t,n.time+n.duration,[n],n.velocity)]
 parts[0].breath=false
 const chars=Array.from(n.lyric||'')
 if(chars.length>1&&chars.every(c=>/\p{Script=Han}/u.test(c))){
  parts[0].lyric=chars.shift();parts[1].lyric=chars.join('')
 }else parts[1].lyric=''
 return parts
}
function asMelody(words){
 let result=[]
 for(let n of words){
  let pitch=n.midi,at=0
  let points=n.curve?.length||1
  for(let i=0;i<points;i++){
   let v=Math.round(curveAt(n,i/points)),t=i/points*n.duration
   if(!i)pitch=v
   if(Math.abs(v-pitch)>=1&&t-at>=.095&&n.duration-t>.07){
    result.push({time:n.time+at,duration:t-at,midi:pitch,velocity:n.velocity})
    pitch=v;at=t
   }
  }
  result.push({time:n.time+at,duration:n.duration-at,midi:pitch,velocity:n.velocity})
 }
 return result
}
function checkWords(source,duration,plain=false){
 if(!Array.isArray(source)||!source.length||source.length>12000)throw Error('工程缺少有效的唱字时间。')
 let last=-1
 return source.map(n=>{
  if(![n.time,n.duration,n.midi,n.velocity].every(Number.isFinite)||n.time<0||n.time<last||n.duration<=0||n.time+n.duration>duration+.1||!Number.isInteger(n.midi)||n.midi<0||n.midi>127)throw Error('工程中的音符时间或音高无效。')
  last=n.time
  let curve=n.curve||[0,0]
  if(!Array.isArray(curve)||curve.length>60001||curve.some(v=>!Number.isFinite(v)||Math.abs(v)>48))throw Error('无效的转音曲线。')
  const shape=n.shape
  if(shape!==undefined&&(!Array.isArray(shape)||!shape.length||shape.length>60001||shape.some(v=>!Number.isFinite(v)||v<0||v>1.5)))throw Error('无效的音量曲线。')
  return {time:n.time,duration:n.duration,midi:n.midi,velocity:clamp(n.velocity,0,1),curve:plain&&!n.curve?undefined:curve,shape,breath:!!n.breath,
    autoVowel:vowels.includes(n.autoVowel)?n.autoVowel:undefined,lyric:typeof n.lyric==='string'?n.lyric.slice(0,16):'',vowel:vowels.includes(n.vowel)?n.vowel:undefined}
 })
}
async function openArrangement(buf){
 let data=JSON.parse(new TextDecoder().decode(buf))
 if(data.format!=='OIIA-v1'||typeof data.backing!=='string'||!(data.duration>0&&data.duration<=600))throw Error('请使用 OIIA 导出的逐字工程文件。')
 const plain=data.mode==='notes'
 const notes=checkWords(data.notes,data.duration,plain)
 const bytes=Uint8Array.from(atob(data.backing),s=>s.charCodeAt(0))
 const a=await audioDecoder.decodeAudioData(bytes.buffer)
 if(Math.abs(a.duration-data.duration)>.3)throw Error('工程伴奏与人声时长不匹配。')
 const bg=new Float32Array(Math.ceil(data.duration*RATE))
 for(let k=0;k<a.numberOfChannels;k++){
  const channel=a.getChannelData(k)
  for(let i=0;i<Math.min(bg.length,channel.length);i++)bg[i]+=channel[i]/a.numberOfChannels
 }
 let vocal
 if(typeof data.guide==='string'&&data.guide.length){
  const guide=await audioDecoder.decodeAudioData(Uint8Array.from(atob(data.guide),s=>s.charCodeAt(0)).buffer)
  if(Math.abs(guide.duration-data.duration)>.3)throw Error('对照人声与工程时长不匹配。')
  vocal=new Float32Array(bg.length)
  vocal.set(guide.getChannelData(0).subarray(0,bg.length))
 }
 if(!plain&&vocal)matchPronunciation(vocal,notes)
 return {articulation:['soft','punch'].includes(data.articulation)?data.articulation:'clear',vocal,guide:data.guide,duration:+data.duration,notes,words:plain?undefined:notes,melody:plain?notes:asMelody(notes),singing:!plain,bg,backingFile:data.backing,bpm:clamp(+data.bpm||100,30,300),title:String(data.title||'逐字演唱').slice(0,120)}
}
function useMode(p,singing){
 if(p.singing)p.words=p.notes
 else p.melody=p.notes
 p.notes=singing?p.words:p.melody
 p.singing=singing
}
// Re-cut a lyric line to a known number of syllables. Use existing attacks
// first, then split the most extended syllables. Never insert notes in silence.
function matchWords(tones,count){
 if(!tones.length||count<1||count>3000)throw Error('请检查所选片段和字数。')
 let result=tones.map(n=>({...n}))
 while(result.length>count){
  let best=Infinity,k=-1
  for(let j=0;j<result.length-1;j++){
   let a=result[j],b=result[j+1],cost=b.time+b.duration-a.time+4*Math.max(0,b.time-a.time-a.duration)+.022*Math.abs(a.midi-b.midi)
   if(cost<best){best=cost;k=j}
  }
  const a=result[k],b=result[k+1]
  if(b.time-a.time-a.duration>.35)throw Error('字数少于独立唱段数，请缩小选区或检查歌词。')
  result.splice(k,2,syllable(a.time,b.time+b.duration,[a,b],(a.velocity+b.velocity)/2))
 }
 while(result.length<count){
  let k=0
  for(let j=1;j<result.length;j++)if(result[j].duration>result[k].duration)k=j
  if(result[k].duration<.105)throw Error('歌词字数过多，请检查所选时间。')
  result.splice(k,1,...splitWord(result[k]))
 }
 return result
}

// Embed a decoded local track when saving a project from an audio or MIDI import.
function packTrack(pcm){
 const bytes=new Uint8Array(encodeWav(pcm,[],1,0))
 const parts=[]
 for(let i=0;i<bytes.length;i+=24576)parts.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24576))))
 return parts.join('')
}
function arrangementJSON(p,backing){
 const backingFile=!p.autoPiano&&p.backingFile||packTrack(backing)
 const guide=p.guide||(p.vocal?packTrack(p.vocal):undefined)
 return JSON.stringify({format:'OIIA-v1',title:p.title,mode:p.singing?'words':'notes',notes:p.notes,bpm:p.bpm,
  duration:p.duration,backing:backingFile,guide,articulation:p.articulation||'clear'})
}
