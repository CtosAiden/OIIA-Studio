const $=id=>document.getElementById(id)
const icons={
 help:'<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 4 2.83Q12 12.3 12 14m0 3h.01"/>',
 upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/>',
 download:'<path d="M12 3v13m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
 full:'<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>',
 sliders:'<path d="M3 6h3m4 0h11M3 12h11m4 0h3M3 18h5m4 0h9"/><circle cx="8" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>',
 reset:'<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/>',down:'<path d="m6 9 6 6 6-6"/>',wave:'<path d="M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4"/>',
 minus:'<path d="M5 12h14"/>',plus:'<path d="M5 12h14M12 5v14"/>',cat:'<path d="M3 10V3l6 3h6l6-3v7c4 15-22 15-18 0Z"/><path d="M8 12v1m8-1v1m-5 3q1 1 2 0"/>',
 music:'<path d="M9 17V5l12-2v12M9 9l12-2"/><ellipse cx="6" cy="17.5" rx="3" ry="2.5"/><ellipse cx="18" cy="15" rx="3" ry="2.5"/>',
 disc:'<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="2.5"/><path d="M6 11a6 6 0 0 1 5-5m7 7a6 6 0 0 1-5 5"/>',
 tempo:'<path d="m3 20 5-16h6l5 16zM11 15l9-11M6 15h11"/>',
 prev:'<path fill="currentColor" d="M18 5 8 12l10 7zM5 5h1v14H5z"/>',
 play:'<path fill="currentColor" stroke-linejoin="round" d="M7 4.7q0-1.4 1.1-.8l12 7.3q1.1.8 0 1.6l-12 7.3q-1.1.6-1.1-.8z"/>',
 pause:'<path fill="currentColor" d="M6 5h3v14H6zM15 5h3v14h-3z"/>',
 stop:'<rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor"/>',
 loop:'<path d="M4 11V9q0-3 3-3h13m-3-3 3 3-3 3m3 4v2q0 3-3 3H4m3-3-3 3 3 3"/>',
 zoomin:'<circle cx="10" cy="10" r="7"/><path d="m16 16 5 5M7 10h6M10 7v6"/>',
 zoomout:'<circle cx="10" cy="10" r="7"/><path d="m16 16 5 5M7 10h6"/>',
 volume:'<path d="M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6m3-9q6 6 0 12"/>',mute:'<path d="M3 9h4l5-4v14l-5-4H3zM17 10l5 5m0-5-5 5"/>',
 tracks:'<path d="M3 5h11v3H3zM9 11h12v3H9zM3 17h13v3H3z"/>',edit:'<path d="M4 16 17 3q1-1 2 0l2 2q1 1 0 2L8 20l-5 1zM15 5l4 4"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>'
}
const icon=name=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+icons[name]+'</svg>'
document.querySelectorAll('[data-i]').forEach(e=>e.outerHTML=icon(e.dataset.i))
document.querySelector('.level').innerHTML=Array.from({length:10},(_,i)=>'<span style="animation-delay:-'+i*.23+'s"></span>').join('')
let ac,project,playing=false,offset=0,epoch=0,loop=false,shift=0,voice='all',zoom=1,worker,token=0,preview
let comparing=false
let mix={cat:{volume:85},bg:{volume:60},ref:{}},nodes=[],toastId
const dialog=$('modal'),content=$('content')
const clock=t=>[Math.floor(t/60),Math.floor(t%60)].map(n=>String(n).padStart(2,'0')).join(':')
function say(message){
 $('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastId)
 toastId=setTimeout(()=>$('toast').hidden=true,2800)
}
function modal(title,html){
 $('modalTitle').textContent=title;content.innerHTML=html;dialog.className=''
 if(!dialog.open)dialog.showModal()
}
function error(e){if(typeof e==='string')e=Error('文件解析失败，请检查文件格式。');modal('未能完成操作','<p id="reason"></p><button class="wide" id="ok">知道了</button>');$('reason').textContent=e.message||'请检查文件后再试。';$('ok').onclick=()=>dialog.close()}
$('close').onclick=()=>dialog.close()
dialog.onclose=()=>{worker?.terminate();worker=null;token++;dialog.className=''}
dialog.onclick=e=>{if(e.target===dialog){let r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}}
function wake(){
 ac??=new AudioContext()
 if(ac.state!=='running')ac.resume()
 return ac
}
const gain=k=>mix[k].muted?0:mix[k].volume/100
function source(data){
 let node=wake().createBufferSource(),buffer=ac.createBuffer(1,data.length,RATE)
 buffer.copyToChannel(data,0);node.buffer=buffer
 return node
}
function audition(data,rate=1){
 preview?.stop();preview=source(data);preview.playbackRate.value=rate
 preview.connect(ac.destination);preview.start()
}
function position(){
 if(!playing)return offset
 let t=offset+Math.max(0,ac.currentTime-epoch)
 return loop?t%project.duration:Math.min(t,project.duration)
}
function stopNodes(){for(let n of nodes){n.stop();n.disconnect()}nodes=[]}
function monitor(k){
 if(k==='ref')return comparing?gain('cat')*.91:0
 return k==='cat'&&comparing?0:gain(k)
}
$('compare').onclick=()=>{
 if(!project?.vocal)return
 comparing=!comparing
 controls()
 if(!playing){
  if(!offset)seek(Math.max(0,project.notes[0].time-.25))
  toggle(true)
 }
}
function startAudio(){
 stopNodes();preview?.stop();wake()
 for(let k of (project.vocal?['cat','bg','ref']:['cat','bg'])){
  let track=mix[k],n=source(k==='ref'?project.vocal:track.pcm)
  track.gain??=ac.createGain();track.gain.gain.value=monitor(k)
  track.gain.disconnect();track.gain.connect(ac.destination);n.connect(track.gain)
  n.loop=loop;nodes.push(n)
 }
 epoch=ac.currentTime+.018
 nodes.forEach(n=>n.start(epoch,offset))
}
function toggle(run=!playing){
 if(!project){say("正在载入音色与示例曲…");return}
 if(run){
  if(offset>=project.duration-.001)offset=0
  startAudio()
 }else{offset=position();stopNodes()}
 playing=run
 for(let id of ['play','stagePlay']){$(id).innerHTML=icon(run?'pause':'play');$(id).setAttribute('aria-label',run?'暂停':'播放')}
 $('stage').classList.toggle('live',run);cursor()
}
function seek(t){
 if(!project)return
 offset=clamp(t,0,project.duration)
 if(playing){if(offset===project.duration)offset=0;startAudio()}
 cursor()
}
$('play').onclick=$('stagePlay').onclick=()=>toggle()
$('stage').onclick=e=>{if(!e.target.closest('button'))toggle()}
$('full').onclick=()=>{
 let on=document.body.classList.toggle('expanded')
 $('full').innerHTML=icon(on?'close':'full');$('full').title=on?'退出预览':'放大预览';$('full').setAttribute('aria-label',$('full').title)
}
document.onkeydown=e=>{
 if(dialog.open)return
 if(e.key==='Escape'&&document.body.classList.contains('expanded'))$('full').click()
 if(e.code==='Space'&&!e.repeat&&!['SELECT','INPUT'].includes(e.target.tagName)){e.preventDefault();toggle()}
}
$('start').onclick=()=>{$('scroller').scrollLeft=0;seek(0)}
$('stop').onclick=()=>{toggle(false);$('start').click()}
$('loop').onclick=()=>{offset=position();loop=!loop;$('loop').setAttribute('aria-pressed',loop);if(playing)startAudio()}
function controls(){
 $('compare').hidden=!project?.vocal
 $('compare').textContent=comparing?'切回猫声':'对照原唱'
 $('compare').setAttribute('aria-pressed',comparing)
 if(mix.ref.gain)mix.ref.gain.gain.setTargetAtTime(monitor('ref'),ac.currentTime,.012)
 const smart=!!project?.singing&&project.notes.some(n=>n.autoVowel)
 $('voice').options[0].textContent=smart?'跟随原唱':'经典 OIIA'
 $('voice').options[1].hidden=!smart
 if(!smart&&voice==='cycle')voice='all'
 $('voice').value=voice;$('transpose').textContent=(shift>0?'+':'')+shift
 $('minus').disabled=shift<=-12;$('plus').disabled=shift>=12
 for(let k of ['cat','bg']){
  let v=mix[k],percent=v.volume+'%'
  $(k+'Value').textContent=percent;$(k+'Vol').value=v.volume;$(k+'Vol').style.setProperty('--value',percent)
  $(k+'Mute').innerHTML=icon(v.muted?'mute':'volume')
  $(k+'Mute').setAttribute('aria-pressed',!!v.muted)
  if(v.gain)v.gain.gain.setTargetAtTime(monitor(k),ac.currentTime,.015)
 }
}
for(let k of ['cat','bg']){
 $(k+'Vol').oninput=e=>{mix[k].volume=+e.target.value;mix[k].muted=false;controls();draw()}
 $(k+'Mute').onclick=()=>{mix[k].muted=!mix[k].muted;controls();draw()}
}
function update(){
 controls();if(!project)return
 mix.cat.pcm=renderCat(project,voice,shift)

 if(playing)seek(position())
 const scale=estimateKey(project.notes)
 $('key').textContent=project.signature||keyNames[scale.root]+(scale.minor?' 小调':' 大调')
 singbar();$('sourcelabel').textContent=project.tracks?'主旋律 · 轨道 '+(project.index+1):project.autoPiano?'自动钢琴伴奏':'原曲伴奏'
 draw()
}
$('minus').onclick=()=>{shift--;update()}
$('plus').onclick=()=>{shift++;update()}
$('reset').onclick=()=>{if(project)project.articulation='clear';shift=0;voice='all';mix.cat.volume=85;mix.bg.volume=60;mix.cat.muted=mix.bg.muted=false;update();say('已重置混音设置')}
$('voice').onchange=e=>{
 if(e.target.value==='new'){e.target.value=voice;$('sample').click();return}
 voice=e.target.value;update()
}
$('audition').onclick=()=>{if(!bank.oiia)return;toggle(false);if(voice==='all'||voice==='cycle')audition(bank.oiia,2**(shift/12))
 else audition(renderCat({duration:1.25,notes:[{time:0,midi:62,duration:1.25,velocity:.86}]},voice,shift))}
$('sample').onchange=async e=>{
 let f=e.target.files[0];if(!f)return;e.target.value=''
 try{
  if(f.size>12000000)throw Error('请选择 5 秒以内的短采样。')
  let audio=await audioDecoder.decodeAudioData(await f.arrayBuffer())
  if(audio.duration>5)throw Error('请选择 5 秒以内的短采样。')
  setCustom(audio.getChannelData(0))
  if(!$('voice').querySelector('[value=custom]'))$('voice').add(new Option('我的采样','custom'),5)
  voice='custom';update();say('采样基频约 '+Math.round(bank.root)+' Hz')
 }catch(e){error(e)}
}
const scroller=$('scroller'),canvas=$('canvas')
function draw(){
 if(!project||!mix.bg.pcm)return
 let w=scroller.clientWidth,h=canvas.clientHeight,r=document.querySelector('.ruler').offsetHeight,row=(h-r)/2
 if(!w)return
 let d=window.devicePixelRatio||1,wide=w*zoom,left=scroller.scrollLeft,scale=wide/project.duration
 $('roll').style.width=wide+'px';canvas.style.width=w+'px'
 canvas.width=w*d;canvas.height=h*d
 let c=canvas.getContext('2d');c.scale(d,d)
 c.fillStyle='#17171c';c.fillRect(0,0,w,h)
 c.fillStyle='#222920';c.fillRect(0,r,w,row)
 c.fillStyle='#282337';c.fillRect(0,r+row,w,row)
 c.fillStyle='#39393f';c.fillRect(0,r,w,1);c.fillRect(0,r+row,w,1)
 let step=[.1,.2,.5,1,2,5,10,15,20,30,60,120,300].find(v=>v*scale>=72)||600
 c.font='12px ui-monospace,monospace'
 for(let i=Math.floor(left/scale/step)*4;i*step/4<=project.duration+.01;i++){
  let t=i*step/4,x=Math.round(scale*t-left)
  if(x>w)break
  c.fillStyle=i%4?'#ffffff0a':'#ffffff18';c.fillRect(x,r,1,2*row)
  c.fillStyle='#56565f';c.fillRect(x,r-(i%4?5:10),1,10)
  if(!(i%4)){c.fillStyle='#a5a5b0';c.fillText(clock(t+.00001)+(step<1?'.'+Math.round(t*10)%10:''),x+7,r-12)}
 }
 const notes=project.notes
 let top=0,low=127
 for(let n of notes){top=Math.max(top,n.midi);low=Math.min(low,n.midi)}
 c.globalAlpha=gain('cat')?1:.24
 c.fillStyle='#bcfa62'
 for(let n of notes){
  let x=n.time*scale-left,len=n.duration*scale
  if(x+len<0||x>w)continue
  let y=r+row/2+((low+top)/2-n.midi)*(row-25)/Math.max(10,top-low)
  if(n.curve?.length&&len>6){
   c.strokeStyle='#bcfa62';c.lineWidth=4;c.lineCap='round';c.beginPath()
   for(let k=0;k<n.curve.length;k++){
    let yy=clamp(y-n.curve[k]*(row-25)/Math.max(10,top-low),r+5,r+row-5)
    c.lineTo(x+2+(len-4)*k/Math.max(1,n.curve.length-1),yy)
   }
   c.stroke()
  }else{c.beginPath();c.roundRect(x+1,y-2.6,Math.max(2,len-2),5.2,1.6);c.fill()}
 }
 let pcm=mix.bg.pcm
 c.globalAlpha=gain('bg')?1:.24;c.fillStyle='#b093fb'
 for(let x=0;x<w;x+=2.7){
  let start=Math.floor((x+left)*pcm.length/wide),end=Math.min(pcm.length,start+Math.ceil(2.7*pcm.length/wide)),max=0
  for(let j=start;j<end;j+=Math.max(1,Math.floor((end-start)/100)))max=Math.max(max,Math.abs(pcm[j]))
  let size=Math.max(1.5,Math.min(row-14,Math.pow(max,.72)*(row-14)))
  c.fillRect(x,r+row*1.5-size/2,1.75,size)
 }
 $('zoomin').disabled=zoom>=64;$('zoomout').disabled=zoom===1;cursor()
}
function cursor(){
 if(!project)return
 let t=position(),x=t/project.duration*scroller.clientWidth*zoom
 $('cursor').style.left=Math.min(scroller.clientWidth*zoom-2,x)+'px';$('now').textContent=clock(t)
}
function tick(){
 if(playing){
  if(position()>=project.duration&&!loop){toggle(false);seek(0);scroller.scrollLeft=0}
  else{
   let x=position()/project.duration*scroller.clientWidth*zoom
   if(x>scroller.scrollLeft+scroller.clientWidth||x<scroller.scrollLeft)scroller.scrollLeft=x
   cursor()
  }
 }
 requestAnimationFrame(tick)
}
tick()
for(let id of ['zoomin','zoomout'])$(id).onclick=()=>{
 if(!project)return
 zoom=clamp(zoom*(id==='zoomin'?2:.5),1,64);draw()
 scroller.scrollLeft=scroller.clientWidth*(zoom*position()/project.duration-.25);draw()
}
$('roll').onclick=e=>{if(project)seek((e.clientX-$('roll').getBoundingClientRect().left)/$('roll').offsetWidth*project.duration)}
scroller.onscroll=draw;new ResizeObserver(draw).observe(scroller)
controls()
const ready=loadBank()
function load(p,title,kind){
 let backing=renderBacking(p)
 preview?.stop()
 toggle(false);comparing=false;project=p;project.title=title;if(p.singing&&p.notes.some(n=>n.autoVowel))voice='all';shift=0;offset=0;zoom=1;mix.bg.pcm=backing
 $('title').textContent=title;$('title').title=title;$('tag').textContent=kind
 $('bpm').textContent=(kind==='音频'?'≈ ':'')+p.bpm+' BPM';$('length').textContent=clock(p.duration)
 $('stage').style.setProperty('--beat',60/p.bpm+'s');scroller.scrollLeft=0;update()
 if(dialog.open)dialog.close()
}
const demos={
 'demo.mid':{title:'G大调小步舞曲',kind:'示例'},
 'never-gonna-give-you-up.mid':{title:'Never Gonna Give You Up',kind:'示例'}
}
async function demo(name='demo.mid'){
 const n=++token
 const item=demos[name]||demos['demo.mid']
 try{
  let [buf]=await Promise.all([asset(name),ready]);let p=parseMidi(buf);chooseTrack(p,p.auto)
  if(n===token)load(p,item.title,item.kind)
 }catch(e){if(n===token)error(e)}
}
demo()
function busy(label){modal(label,'<p id="info">正在浏览器本地处理…</p><progress id="progress" max="100"></progress>')}
async function ingest(f){
 const selectedMode=dialog.open?$('importMode')?.value||'vocal':'vocal'
 const vocal=selectedMode!=='instrument'
 toggle(false);worker?.terminate();worker=null;let n=++token
 busy('正在读取音乐')
 try{
  if(f.size>100*1024*1024)throw Error('请选择小于 100 MB 的文件。')
  let title=f.name.replace(/\.[^.]+$/,'')||'我的音乐'
  let buf=await f.arrayBuffer();await ready;if(n!==token)return
  if(/\.json$/i.test(f.name)){
   const p=await openArrangement(buf)
   if(n!==token)return
   load(p,p.title,p.singing?'逐字工程':'旋律工程');say('已载入 '+p.notes.length+(p.singing?' 个唱字':' 个音符')+'，伴奏已就绪');return
  }
  if(/\.midi?$/i.test(f.name)||new DataView(buf).getUint32(0)===0x4d546864){
   let p=parseMidi(buf);chooseTrack(p,p.auto);load(p,title,'MIDI')
   say('已识别 '+p.notes.length+' 个音符'+(p.autoPiano?'，已添加钢琴伴奏':''));return
  }
  $('modalTitle').textContent='正在解码音频'
  let a=await audioDecoder.decodeAudioData(buf)
  if(n!==token)return
  if(a.duration>600)throw Error('请导入 10 分钟以内的音频。')
  const pcm=a.getChannelData(0).slice(),side=a.numberOfChannels>1?new Float32Array(a.length):null
  if(side){
   let right=a.getChannelData(1)
   for(let i=0;i<pcm.length;i++){side[i]=(pcm[i]-right[i])*.5;pcm[i]=(pcm[i]+right[i])*.5}
  }
  worker=typeof portable==='undefined'?new Worker('analyze.js?v=10'):portable.spawn()
  worker.onerror=()=>{if(n===token)error(new Error('分析失败，请改用较短的音频或 MIDI。'));worker?.terminate()}
  worker.onmessage=({data:p})=>{
   if(n!==token)return
   if('progress'in p){
    $('progress').value=p.progress;$('modalTitle').textContent=p.stage||(p.progress<60?'正在识别主旋律':'正在提取伴奏')
    $('info').textContent=p.progress+'% · 关闭窗口可取消分析';return
   }
   worker.terminate();worker=null
   try{
    if(p.error)throw Error(p.error)
    p.autoPiano=p.solo;p.bpm=p.bpm||120
    p.melody=p.notes
    if(p.words?.length&&vocal)useMode(p,true)
    normalize(p.bg,.75);load(p,title,'音频');say(p.singing?'估计有 '+p.notes.length+' 个唱字，可校准字数':'已识别 '+p.notes.length+' 个音符'+(p.solo?'，已添加钢琴伴奏':''))
   }catch(e){error(e)}
  }
  const request={pcm,side,vocal:selectedMode==='vocal',isolated:selectedMode==='isolated'}
  const transfer=side?[pcm.buffer,side.buffer]:[pcm.buffer]
  if(typeof portable==='undefined')worker.postMessage(request,transfer)
  else portable.send(worker,request,transfer)
 }catch(e){if(n===token)error(e instanceof DOMException||e instanceof RangeError?new Error('无法读取文件，请使用有效的 MIDI、MP3 或 WAV 文件。'):e)}
}
$('import').onclick=()=>{
 modal('导入音乐','<button class="uploadbox" id="browse">'+icon('upload')+'选择文件或拖放到这里<small>OIIA 工程 JSON、MIDI、MP3、WAV、M4A、FLAC、OGG</small></button><p>音频演唱方式</p><select class="formselect" id="importMode"><option value="vocal">逐字演唱 · 跟随原唱选字与转音</option><option value="isolated">人声干轨 · 直接识别清唱</option><option value="instrument">按音符 · 适合纯音乐</option></select><p>逐字演唱会先在本机分离主唱，模型和运行文件已随离线版打包，无需联网。也可直接打开逐字工程或 MIDI。</p><small>仅在本机处理 · 最长 10 分钟 · 最大 100 MB</small><p>载入示例曲</p><select class="formselect" id="demoChoice">'+Object.entries(demos).map(([name,item])=>'<option value="'+name+'">'+item.title+'</option>').join('')+'</select><button class="wide primary" id="demo">载入示例曲</button>')
 $('browse').onclick=()=>$('file').click();$('demo').onclick=()=>demo($('demoChoice').value)
}
$('file').onchange=e=>{let f=e.target.files[0];e.target.value='';if(f)ingest(f)}
window.ondragover=e=>{e.preventDefault();if(!dialog.open)$('drop').hidden=false}
window.ondragleave=e=>{if(!e.relatedTarget)$('drop').hidden=true}
window.ondrop=e=>{e.preventDefault();$('drop').hidden=true;let f=e.dataTransfer.files[0];if(f)ingest(f)}
$('source').onclick=()=>{
 if(!project)return
 let p=project,m=!!p.tracks
 modal(m?'选择主旋律轨道':'选择背景伴奏','<select class="formselect" id="trackchoice"></select><p>'+(m?'所选轨道的主旋律将由猫声演奏，其他声部作为伴奏。更换轨道会覆盖当前的音符编辑。':'原曲伴奏由音频分离得到，可能残留和声。也可以按当前旋律自动配钢琴。')+'</p><button class="primary wide" id="use">应用</button>')
 let sel=$('trackchoice')
 if(m)p.tracks.forEach((t,i)=>{if(!t.drum)sel.add(new Option(t.name+' · '+t.notes.length+' 个音符'+(p.auto===i?'（自动）':''),i))})
 else{sel.add(new Option('原曲伴奏',0));sel.add(new Option('自动钢琴伴奏',1))}
 sel.value=m?p.index:+p.autoPiano
 $('use').onclick=()=>{try{
  let next={...p}
  if(m&&p.index!==+sel.value)chooseTrack(next,+sel.value)
  if(!m)next.autoPiano=!!+sel.value
  let b=renderBacking(next);project=next;mix.bg.pcm=b;update();dialog.close()
 }catch(e){error(e)}}
}
function save(bytes,name,type){
 const a=document.createElement('a');a.download=project.title+' - '+name;a.href=URL.createObjectURL(new Blob([bytes],{type}));document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
$('export').onclick=()=>{
 if(!project){say('请先载入音乐');return}
 modal('导出音频','<p>当前混音 · '+clock(project.duration)+' · WAV / 24 kHz / 16 bit / 单声道</p><p><small>导出会保留当前移调、音量和静音设置。对照原唱只用于试听。</small></p><button class="wide primary" id="wav">'+icon('download')+'下载混音 WAV</button><button class="wide" id="solo">下载猫声 WAV</button><button class="wide" id="midi">下载主旋律 MIDI</button>')
 const download=solo=>{
  if(!gain('cat')&&(solo||!gain('bg'))){$('modalTitle').textContent='请先打开音量再导出';return}
  save(encodeWav(mix.cat.pcm,mix.bg.pcm,gain('cat'),solo?0:gain('bg')),solo?'猫声.wav':'OIIA.wav','audio/wav');dialog.close()
 }
 const btn=document.createElement('button');btn.className='wide'
 btn.textContent=project.singing?'保存逐字工程 JSON':'保存旋律工程 JSON'
 btn.onclick=()=>{
  try{
   const json=arrangementJSON(project,mix.bg.pcm)
   if(new Blob([json]).size>100*1024*1024)throw Error('工程超过 100 MB，建议分段保存。')
   save(json,project.singing?'逐字工程.json':'旋律工程.json','application/json')
   dialog.close()
  }catch(e){error(e)}
 }
 content.append(btn)
 content.insertAdjacentHTML('beforeend','<small>JSON 保存当前模式的音符、换字、转音和伴奏。如有对照原唱，也会一并保存。MIDI 只导出主音。</small>')
 $('wav').onclick=()=>download(false);$('solo').onclick=()=>download(true)
 $('midi').onclick=()=>{
  let midi=new Midi();midi.header.setTempo(project.bpm)
  let t=midi.addTrack()
  project.notes.forEach(n=>t.addNote({time:n.time,duration:n.duration,velocity:n.velocity,midi:clamp(n.midi+shift,0,127)}))
  save(midi.toArray(),'主旋律.mid','audio/midi');dialog.close()
 }
}
$('help').onclick=()=>modal('使用指南',`<p><b>先听示例</b><br>按空格播放或暂停，点击时间轴跳转。可直接把 MIDI 或歌曲文件拖进页面，文件只在浏览器本地处理。</p>
<p><b>逐字唱</b><br>一个唱字只触发一次猫声。字内保留转音，长音持续到收尾。同音重复也可以分开唱。逐字演唱会先分离主唱，分析字界和元音，再以 10 毫秒为间隔跟踪音高。时间轴下方可调咬字力度。「清晰」会在下个字前收音，随后重新起音。「强劲」加强节奏，「柔和」适合慢歌。点击「对照原唱」可以在同一位置听原声，再点「切回猫声」返回。重叠和声和快唱仍可能误判。用「校准字数」输入一句歌词或字数，或在「编辑旋律」中拆分与合并。工程 JSON 保留当前模式下的咬字力度、分字、曲线和伴奏。MIDI 导出每个字的主音，不含字内滑音。</p>
<p><b>换字与转音</b><br>在「编辑旋律」选中一个字，选择 O、I₁、I₂、A 覆盖该字的音色。「自动」跟随混音台。选「跟随原唱」时，根据元音的开口度、圆润感和亮度选择相近的采样，可连续使用同一个音色。旧工程有对照人声时，可点「全曲重选」更新自动选字。手动指定的字、音高和转音保持原样。点「重读原唱」可用对照人声重新识别选中字的转音和发音。检测到弱尾音的八度误判时，会同时校正主音和收尾音量，可撤销。歌词标注帮助定位，不会合成汉字读音。选起音、中段或收尾等位置，在「目标音」里直接选音名。默认拖动会吸附到最近的半音，关闭吸附可精细调节。显示的音名包含猫声移调。点「整字定音」将整个字设成所选音高。旧工程可点「平滑全曲」减弱转音，应用前可以撤销。用「试听前后」检查衔接，点「应用」保留修改。</p>
<p><b>选择旋律和伴奏</b><br>MIDI 可在左下角切换主旋律轨道，其他声部用钢琴与鼓声回放。单旋律会自动配钢琴。原曲会按频谱估计主旋律并压低对应频率，密集和声可能残留人声或出现错音。可改用钢琴伴奏，或点击「编辑旋律」校正。</p>
<p><b>调整猫声</b><br>含人声的逐字模式默认跟随原唱。选「循环 OIIA」可切回固定顺序。MIDI 或无参考人声的工程默认循环。切换单音色或上传 5 秒内的单音采样。移调只改变猫声音高，±12 半音为一个八度。</p>
<p><b>保存作品</b><br>导出混音、猫声或 MIDI。刷新页面会清除当前工程。</p>
<small>离线版 · 本机处理 · 人声分离使用 Spleeter 和 ONNX Runtime。音色及示例的来源见项目 SOURCES.txt。</small>
${document.getElementById('offlineCredits')?.innerHTML||'<p>许可文件在 src 目录内。</p>'}`)
$('edit').onclick=()=>{
 if(!project)return
 toggle(false);preview?.stop()
 const draft=n=>({...n,original:n.curve,originalKey:n.midi,originalShape:n.shape})
 let notes=project.notes.map(draft),undo=[]
 let selected=notes.find(n=>n.time+n.duration>offset)||notes.at(-1)
 let page=Math.floor((selected?.time||0)/8),point=2,drag=null
 const colors={o:'O',i:'I₁',ee:'I₂',a:'A',custom:'自定义'}
 modal('编辑旋律',`<div class="between paging"><button id="older">上一段</button><span id="segment"></span><button id="newer">下一段</button></div>
 <div id="gridwrap"><canvas id="grid" aria-label="点击音符选中并试听，点击空白添加音符"></canvas></div>
 <div class="noteStrip"><div class="stepNote"><button id="prevWord" aria-label="上一个字">‹</button><strong id="which"></strong><button id="nextWord" aria-label="下一个字">›</button></div>
 <span id="noteInfo"></span><div class="hear"><button id="hearOne">试听本字</button><button id="hearLine">试听前后</button></div></div>
 <div class="inspector" id="inspector">
  <section class="phoneme"><div class="between"><b>换字</b><span id="actual"></span>${project.singing&&project.vocal?'<button class="text" id="rematch" style="padding:0;height:24px;color:var(--green)" title="按原唱更新全曲自动选字，保留手动换字和转音">全曲重选</button>':''}</div>
   <div class="vowels" role="group" aria-label="为本字指定猫声">
    <button data-vowel="" title="跟随原唱或混音台所选音色">自动</button><button data-vowel="o">O</button><button data-vowel="i" title="第一个 I 采样">I₁</button><button data-vowel="ee" title="第二个 I 采样">I₂</button><button data-vowel="a">A</button>
   </div>
   <label for="lyric">歌词标注</label>
   <input id="lyric" autocomplete="off" maxlength="16" placeholder="输入对应的字或音节">
   <small id="pronHint">标注用于定位，发声由上方的猫声决定。</small>
   <div class="soften"><button id="steadyOne" title="保留主音，减小这个字的转音幅度">平滑本字</button><button id="steadyAll" title="减小当前所有转音，包括手动画过的曲线，可撤销">平滑全曲</button></div>
  <small id="rematchInfo" role="status"></small>
  </section>
  <section class="bend"><div class="between"><b>转音</b><span id="bendValue"></span><button id="rehear" class="text" hidden title="按原唱重新识别这个字的转音和发音，保留手动选字">重读原唱</button><button id="resetBend" class="text">还原曲线</button></div>
   <div class="notePicker">
    <select id="pointAt" aria-label="转音位置"></select>
    <label for="targetPitch">目标音</label>
    <select id="targetPitch" aria-label="目标音，包含猫声移调"></select>
    <button id="onePitch" title="将这个字的音高固定到目标音，移除字内转音">整字定音</button>
    <label class="snap"><input type="checkbox" id="snapToNote" checked>吸附半音</label>
   </div>
   <div id="bendGraph" aria-label="拖动五个控制点可调整音高">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path id="bendPath" vector-effect="non-scaling-stroke"/></svg>
    <div id="pitchLines" aria-hidden="true"></div>
   </div>
   <div class="bendTools"><button data-bend="flat">平音</button><button data-bend="up">上滑</button><button data-bend="down">下滑</button><button data-bend="turn">回转</button>
   <button id="less" aria-label="当前点降 0.1 半音">−</button><button id="more" aria-label="当前点升 0.1 半音">＋</button></div>
  </section>
 </div>
 <small class="editHint">点音符选字，点空白添加。选位置和目标音，或拖动绿点。− / ＋ 微调 0.1 半音。</small>
 <div class="edittools"><button id="lower">降半音</button><button id="raise">升半音</button><button id="shorter">缩短</button><button id="longer">延长</button><button id="remove">删除</button><button id="undo">撤销</button><button id="apply" class="primary">应用</button></div>`)
 dialog.className='editor'
 dialog.scrollTop=0
 if(project.singing){
  $('remove').insertAdjacentHTML('beforebegin','<button id="cut">拆成两字</button><button id="join">合为一字</button>')
  $('cut').onclick=()=>{
   remember()
   const j=notes.indexOf(selected)
   const parts=splitWord(selected).map(draft)
   matchPronunciation(project.vocal,parts,true)
   notes.splice(j,1,...parts)
   select(notes[j],false);listen(true)
  }
  $('join').onclick=()=>{
   const j=notes.indexOf(selected),a=selected,b=notes[j+1]
   if(!b)return
   remember()
   const word=draft(syllable(a.time,Math.max(a.time+a.duration,b.time+b.duration),[a,b],a.velocity))
   matchPronunciation(project.vocal,[word],true)
   notes.splice(j,2,word);select(word)
  }
 }
 const grid=$('grid'),wrap=$('gridwrap'),w=880,r=23,left=48,px=(w-left)/8,step=60/project.bpm/4
 const cx=grid.getContext('2d');grid.width=w*2;grid.height=r*128*2;grid.style.width=w+'px';grid.style.height=r*128+'px';cx.scale(2,2)
 function piano(){
  const t=page*8
  cx.font='13px Arial'
  for(let j=0;j<128;j++){
   let y=(127-j)*r
   cx.fillStyle=[1,3,6,8,10].includes(j%12)?'#17171e':'#24242b';cx.fillRect(0,y,w,r)
   cx.fillStyle='#bbbbc5';cx.fillText(noteName(j),6,y+15)
  }
  for(let k=0;k<=32;k++){cx.fillStyle=k%4?'#ffffff0d':'#ffffff33';cx.fillRect(left+k*px*.25,0,1,128*r)}
  cx.fillStyle='#0007';cx.fillRect(left+px*(project.duration-t),0,w,128*r)
  notes.forEach((n,j)=>{
   if(n.time>=t+8||n.time+n.duration<=t)return
   let x=Math.max(left,(n.time-t)*px+left),y=(127-n.midi)*r,width=Math.max(3,left+(n.time+n.duration-t)*px-x-1)
   cx.fillStyle=n===selected?'#c1a3ff':'#baff54'
   cx.fillRect(x,y+2,width,r-4)
   if(n.curve?.length){
    cx.strokeStyle=n===selected?'#e2ceff':'#fff';cx.lineWidth=1.5;cx.beginPath()
    n.curve.forEach((c,i)=>cx.lineTo((n.time-t+n.duration*i/Math.max(1,n.curve.length-1))*px+left,(127.5-n.midi-c)*r))
    cx.stroke()
   }
   if(width>=13){
    const name=colors[vowelOf(n,j,voice)]
    cx.fillStyle='#141418';cx.font='bold 12px sans-serif'
    cx.fillText(n.lyric?(width>=39?n.lyric+' '+name:n.lyric):name,x+2,y+16,width-4)
   }
  })
 }
 function reveal(){
  if(!selected)return
  const x=(selected.time-page*8)*px+left,y=(127-selected.midi)*r
  if(y<wrap.scrollTop||y+r>wrap.scrollTop+wrap.clientHeight)wrap.scrollTop=y+r/2-wrap.clientHeight/2
  if(x<wrap.scrollLeft+10||x+25>wrap.scrollLeft+wrap.clientWidth)wrap.scrollLeft=x-wrap.clientWidth*.33
 }
 function paint(center=false){
  const t=page*8,j=notes.indexOf(selected)
  $('segment').textContent=clock(t)+' – '+clock(Math.min(project.duration,t+8))
  $('older').disabled=page<=0;$('newer').disabled=t+8>=project.duration
  for(let id of ['lower','raise','shorter','longer','remove','hearOne','hearLine'])$(id).disabled=!selected
  if(project.singing){
   $('cut').disabled=!selected||selected.duration<.1
   let b=notes[j+1]
   $('join').disabled=!selected||!b||b.time-selected.time-selected.duration>.4
  }
  $('undo').disabled=!undo.length;$('apply').disabled=!notes.length
  $('prevWord').disabled=j<0?!notes.some(n=>n.time<t):j===0
  $('nextWord').disabled=j<0?!notes.some(n=>n.time>=t+8):j===notes.length-1
  $('which').textContent=selected?'第 '+(j+1)+' / '+notes.length+' 字':'此段暂无音符'
  $('inspector').hidden=!selected
  $('noteInfo').textContent=selected?noteName(selected.midi+shift)+' · '+selected.time.toFixed(2)+' 秒 · '+Math.round(selected.duration*1000)+' ms':'点空白添加音符'
  if(selected){
   $('actual').textContent='当前 '+colors[vowelOf(selected,j,voice)]
   $('steadyOne').disabled=!selected.curve?.length
   $('steadyAll').disabled=!notes.some(n=>n.curve?.length)
   $('rehear').hidden=!project.singing||!project.vocal
   $('pronHint').textContent=selected.autoVowel
    ?'原唱匹配 '+colors[selected.autoVowel]+' · '+({o:'圆唇',i:'明亮前元音',ee:'柔和前元音',a:'开口音'})[selected.autoVowel]+(selected.vowel?' · 已手动换字':'')
    :'歌词标注用于定位，发声由上方的猫声决定。'
   $('lyric').value=selected.lyric||''
   for(const b of content.querySelectorAll('[data-vowel]'))b.setAttribute('aria-pressed',b.dataset.vowel===(selected.vowel||''))
   drawBend()
  }
  piano()
  if(center){
   wrap.scrollLeft=0
   wrap.scrollTop=(127-(selected?.midi??65))*r+r/2-wrap.clientHeight/2
  }
  reveal()
 }
 function remember(){
  undo.push({notes:notes.map(n=>({...n})),index:notes.indexOf(selected),page,point})
  if(undo.length>35)undo.shift()
  $('undo').disabled=false
 }
 function listen(context=false){
  if(!selected)return
  const j=notes.indexOf(selected)
  let first=j,last=j
  if(context){
   while(first>0&&j-first<2&&selected.time-notes[first-1].time<1.6)first--
   while(last<notes.length-1&&last-j<2&&notes[last+1].time-selected.time-selected.duration<1.6)last++
  }
  const start=notes[first].time
  const part=notes.slice(first,last+1).map((n,i)=>({...n,time:n.time-start,vowel:vowelOf(n,first+i,voice)}))
  const duration=Math.max(...part.map(n=>n.time+n.duration))+.04
  audition(renderCat({articulation:project.articulation,duration,notes:part},voice,shift))
 }
 function select(n,play=true){
  selected=n;point=2
  if(n)page=Math.floor(n.time/8)
  paint();if(play)listen()
 }
 for(const b of content.querySelectorAll('[data-vowel]'))b.onclick=()=>{
  if(!selected)return
  if((selected.vowel||'')!==b.dataset.vowel){
   remember();selected.vowel=b.dataset.vowel||undefined;paint()
  }
  listen()
 }
 let typing=false
 $('lyric').oninput=e=>{
  if(!selected)return
  if(!typing){remember();typing=true}
  selected.lyric=e.target.value;piano()
 }
 $('lyric').onblur=()=>{typing=false}
 $('hearOne').onclick=()=>listen()
 $('hearLine').onclick=()=>listen(true)
 $('nextWord').onclick=()=>select(selected?notes[notes.indexOf(selected)+1]:notes.find(n=>n.time>=(page+1)*8))
 $('prevWord').onclick=()=>select(selected?notes[notes.indexOf(selected)-1]:notes.findLast(n=>n.time<page*8))
 function pageBy(delta){
  page+=delta;point=2
  selected=notes.find(n=>n.time<page*8+8&&n.time+n.duration>page*8)||null
  paint(true)
 }
 $('older').onclick=()=>pageBy(-1)
 $('newer').onclick=()=>pageBy(1)
 grid.onclick=e=>{
  const t=page*8+(e.offsetX-left)/px,m=127-Math.floor(e.offsetY/r)
  if(e.offsetX<left||t>=project.duration||m<0||m>127)return
  let hit=notes.find(n=>n.midi===m&&n.time<=t&&n.time+Math.max(n.duration,.04)>t)
  if(!hit){
   remember()
   let time=clamp(Math.floor(t/step)*step,0,Math.max(0,project.duration-.02))
   hit=draft({midi:m,time,duration:Math.min(2*step,project.duration-time),velocity:.8,curve:project.singing?[0,0]:undefined})
   if(project.singing)matchPronunciation(project.vocal,[hit],true)
   notes.push(hit);notes.sort((a,b)=>a.time-b.time)
  }
  select(hit)
 }
 for(let id of ['lower','raise','longer','shorter','remove'])$(id).onclick=()=>{
  if(!selected)return
  remember()
  if(id==='remove'){
   const j=notes.indexOf(selected);notes.splice(j,1)
   select(notes[j]||notes.at(-1)||null,false);return
  }
  if(id==='lower'||id==='raise')selected.midi=clamp(selected.midi+(id==='raise'?1:-1),0,127)
  else selected.duration=Math.min(project.duration-selected.time,Math.max(.04,selected.duration+(id==='longer'?step:-step)))
  paint();listen()
 }
 $('undo').onclick=()=>{
  $('rematchInfo').textContent=''
  const old=undo.pop()
  if(!old)return
  notes=old.notes;selected=notes[old.index]||null;point=old.point;page=old.page
  paint()
 }
 $('apply').onclick=()=>{
  try{
   const clean=notes.map(({original,originalKey,originalShape,...n})=>n)
   const p={...project,notes:clean}
   if(p.singing)p.words=clean
   else if(p.melody)p.melody=clean
   const a=renderCat(p,voice,shift),b=p.autoPiano?renderBacking(p):mix.bg.pcm
   preview?.stop();comparing=false;project=p;mix.cat.pcm=a;mix.bg.pcm=b
   dialog.close();controls();singbar();draw();say('已应用旋律编辑')
  }catch(e){error(e)}
 }
 // Five handles deform only the two adjacent intervals. Preserve the
 // detected pitch contour elsewhere and leave the original arrays intact.
 const graph=$('bendGraph'),names=['起音','前段','中段','后段','收尾']
 const presets={flat:[0,0,0,0,0],up:[-2,-.65,0,0,0],down:[0,0,0,-.65,-2],turn:[0,1.65,0,-.85,0]}
 const noteSelect=$('targetPitch'),pointSelect=$('pointAt')
 names.forEach((name,k)=>pointSelect.add(new Option(name,String(k))))
 let lastGrid='',lastBase=null
 function gridLines(base){
  const key=base+'-'+extent
  if(lastGrid===key)return
  lastGrid=key
  const lines=$('pitchLines')
  lines.replaceChildren()
  const step=Math.ceil(extent/4)
  for(let i=-Math.floor(extent/step)*step;i<=extent;i+=step){
   const line=document.createElement('div'),label=document.createElement('span')
   line.style.top=(50-46*i/extent)+'%'
   if(i===0)line.className='homePitch'
   label.textContent=noteName(base+i)
   line.append(label);lines.append(line)
  }
 }
 function showTarget(v){
  const base=selected.midi+shift
  gridLines(base)
  pointSelect.value=String(point)
  if(lastBase!==base){
   lastBase=base
   noteSelect.replaceChildren()
   const actual=new Option('','fine');actual.disabled=true
   noteSelect.add(actual)
   for(let k=12;k>=-12;k--){
    const label=noteName(base+k)
    noteSelect.add(new Option(label,String(k)))
   }
  }
  const key=Math.round(v),fraction=v-key
  const exact=Math.abs(fraction)<.0001&&Math.abs(key)<=12
  const label=noteName(base+key)+(Math.abs(fraction)>=.005?' '+(fraction>0?'+':'')+(100*fraction).toFixed(0)+'¢':'')
  noteSelect.options[0].textContent=label
  noteSelect.options[0].hidden=exact
  noteSelect.value=exact?String(key):'fine'
  noteSelect.title=label+' · '+pitch(base+v).toFixed(1)+' Hz'
  $('onePitch').disabled=selected.midi+key<0||selected.midi+key>127
  $('onePitch').title='将整个字固定为 '+noteName(base+key)
  $('bendValue').textContent=label+' · '+(v>.049?'+':'')+v.toFixed(1)+' 半音'
 }
 pointSelect.onchange=()=>{point=+pointSelect.value;drawBend()}
 noteSelect.onchange=()=>{
  if(!selected||noteSelect.value==='fine')return
  const v=+noteSelect.value
  remember();setPoint(selected.curve,v);listen()
 }
 $('onePitch').onclick=()=>{
  if(!selected)return
  remember()
  selected.midi=clamp(selected.midi+Math.round(offsetAt(selected.curve,point/4)),0,127)
  selected.curve=[0,0]
  paint();listen()
 }
 $('steadyOne').onclick=()=>{
  if(!selected?.curve?.length)return
  remember();selected.curve=steadyBend(selected)
  paint();listen()
 }
 const rematch=$('rematch')
 if(rematch)rematch.onclick=()=>{
  const auto=notes.filter(n=>!n.vowel)
  const result=auto.map(({time,duration})=>({time,duration}))
  matchPronunciation(project.vocal,result,true)
  const changed=auto.filter((n,i)=>n.autoVowel!==result[i].autoVowel).length
  if(changed){
   remember()
   auto.forEach((n,i)=>{n.autoVowel=result[i].autoVowel})
   paint()
  }
  const msg=changed?'已重选 '+changed+' 字，可撤销。':'自动选字没有变化。'
  $('rematchInfo').textContent=msg+(voice==='all'?'':'切换到「跟随原唱」可试听。')
 }
 $('steadyAll').onclick=()=>{
  if(!selected)return
  remember()
  for(const n of notes)if(n.curve?.length)n.curve=steadyBend(n)
  paint();listen(true)
 }
 const handles=names.map((label,k)=>{
  const b=document.createElement('button')
  b.type='button';b.className='handle';b.setAttribute('role','slider')
  b.setAttribute('aria-label',label+'音高');b.setAttribute('aria-orientation','vertical')
  b.setAttribute('aria-valuemin','-12');b.setAttribute('aria-valuemax','12')
  b.style.left=k*25+'%'
  b.onfocus=()=>{point=k;drawBend()}
  b.onkeydown=e=>{
   if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return
   e.preventDefault()
   if(e.key==='ArrowLeft'||e.key==='ArrowRight')handles[clamp(k+(e.key==='ArrowLeft'?-1:1),0,4)].focus()
   else{
    const dir=e.key==='ArrowDown'?-1:1
    if(!$('snapToNote').checked||e.shiftKey)nudge(dir*.1)
    else{
     const v=offsetAt(selected.curve,point/4)
     nudge((dir>0?Math.floor(v+.0001)+1:Math.ceil(v-.0001)-1)-v)
    }
   }
  }
  graph.append(b);return b
 })
 let extent=4
 function offsetAt(curve,x){return curveAt({midi:0,curve},x)}
 function drawBend(){
  if(!selected)return
  const c=selected.curve?.length?selected.curve:[0,0]
  if(!drag)extent=Math.min(48,Math.max(4,Math.ceil(c.reduce((m,v)=>Math.max(m,Math.abs(v)),0))))
  const y=v=>50-46*v/extent
  let path=''
  const count=Math.min(800,Math.max(1,c.length-1))
  for(let j=0;j<=count;j++){
   path+=(j?'L':'M')+(100*j/count).toFixed(3)+' '+y(offsetAt(c,j/count)).toFixed(3)
  }
  $('bendPath').setAttribute('d',path)
  handles.forEach((b,k)=>{
   const v=offsetAt(c,k/4)
   b.style.top=y(v)+'%';b.classList.toggle('active',k===point)
   b.setAttribute('aria-valuenow',v.toFixed(1))
   b.setAttribute('aria-valuetext',v.toFixed(1)+' 半音')
   b.title=names[k]+' · '+noteName(selected.midi+shift+Math.round(v))+' · '+v.toFixed(1)+' 半音'
   b.setAttribute('aria-valuetext',b.title)
   b.setAttribute('aria-valuemin',Math.min(-12,v).toFixed(1));b.setAttribute('aria-valuemax',Math.max(12,v).toFixed(1))
  })
  const v=offsetAt(c,point/4)
  showTarget(v)
  $('less').disabled=v<=-12;$('more').disabled=v>=12
 }
 function setPoint(c,v){
  const old=offsetAt(c,point/4)
  const delta=clamp(v,Math.min(-12,old),Math.max(12,old))-old
  const steps=Math.min(60000,Math.max(48,Math.ceil(((c?.length||1)-1)/4)*4))
  selected.curve=Array.from({length:steps+1},(_,i)=>{
   const t=i/steps,u=Math.max(0,1-Math.abs(4*t-point))
   return +clamp(offsetAt(c,t)+delta*u*u*(3-2*u),-48,48).toFixed(4)
  })
  drawBend();piano()
 }
 function nudge(delta){
  if(!selected)return
  remember()
  setPoint(selected.curve,Math.round((offsetAt(selected.curve,point/4)+delta)*10)/10)
  listen()
 }
 $('less').onclick=()=>nudge(-.1)
 $('more').onclick=()=>nudge(.1)
 graph.onpointerdown=e=>{
  if(!selected||drag||e.button!==0)return
  const rect=graph.getBoundingClientRect()
  if(!rect.width||!rect.height)return
  e.preventDefault()
  point=clamp(Math.round(4*(e.clientX-rect.left)/rect.width),0,4)
  handles[point].focus({preventScroll:true})
  drag={id:e.pointerId,rect,curve:selected.curve,dirty:false}
  graph.setPointerCapture(e.pointerId)
  drawBend()
  if(!e.target.closest('.handle'))movePoint(e)
 }
 function movePoint(e){
  if(!drag||drag.id!==e.pointerId)return
  if(!drag.dirty){remember();drag.dirty=true}
  const target=(.5-(e.clientY-drag.rect.top)/drag.rect.height)*extent/.46
  const v=clamp(target,-extent,extent)
  setPoint(drag.curve,$('snapToNote').checked&&!e.altKey?Math.round(v):Math.round(v*10)/10)
 }
 graph.onpointermove=movePoint
 graph.onpointerup=graph.onpointercancel=graph.onlostpointercapture=e=>{
  if(drag?.id!==e.pointerId)return
  drag=null;drawBend();listen()
 }
 for(const b of content.querySelectorAll('[data-bend]'))b.onclick=()=>{
  if(!selected)return
  remember()
  const anchors=presets[b.dataset.bend]
  selected.curve=Array.from({length:49},(_,i)=>{
   const k=Math.min(3,Math.floor(i/12)),u=i/12-k
   return +(anchors[k]+(anchors[k+1]-anchors[k])*u*u*(3-2*u)).toFixed(4)
  })
  paint();listen()
 }
 $('rehear').onclick=()=>{
  if(!selected||!project.vocal)return
  remember()
  const n={...selected}
  const repaired=vocalBends(project.vocal,[n])
  // Keep custom keys unless we have evidence that a harmonic in the tail
  // corrupted the original base pitch as well as the curve.
  if(repaired.has(n)){
   selected.midi=n.midi
   selected.shape=n.shape
  }
  selected.curve=n.curve
  matchPronunciation(project.vocal,[selected],true)
  paint();listen()
 }
 $('resetBend').onclick=()=>{
  if(!selected)return
  remember();selected.midi=selected.originalKey;selected.shape=selected.originalShape;selected.curve=selected.original;paint();listen()
 }
 paint(true)
}

function singbar(){
 $('singbar').hidden=!project.words?.length
 $('mode').textContent=project.singing?'逐字唱 · '+project.notes.length+' 字':'按音符 · '+project.notes.length+' 音'
 $('mode').setAttribute('aria-pressed',!!project.singing)
 $('mode').title=project.singing?'切换为按音符演奏':'切换为逐字唱'
 $('align').hidden=!project.singing
 $('articulation').hidden=!project.singing
 $('articulation').value=project.articulation||'clear'
}
$('articulation').onchange=e=>{
 if(!project?.singing)return
 project.articulation=e.target.value
 comparing=false
 update()
}
$('mode').onclick=()=>{
 useMode(project,!project.singing)
 if(project.autoPiano)mix.bg.pcm=renderBacking(project)
 update();say(project.singing?'已切换为逐字演唱':'已切换为按音符演奏')
}
$('align').onclick=()=>{
 toggle(false)
 modal('校准字数',`<p>选取一句演唱的起止时间，输入歌词或字数。输入的歌词会标注在编辑器中。每个汉字触发一次猫声，标点和空格不计入。英文按空格划分，分音节时可用空格隔开。</p>
 <div class="between"><label>开始（秒）<input type="number" id="from" min="0" step=".01" class="formselect"></label><label>结束（秒）<input type="number" min="0" step=".01" id="to" class="formselect"></label></div>
 <input class="formselect" type="text" id="lineInput" placeholder="粘贴一句歌词，或输入字数" maxlength="800">
 <p id="count"></p><button class="primary wide" id="fit">按字数调整</button>`)
 let seed=project.notes.find(n=>n.time+n.duration>position())||project.notes.at(-1)
 $('from').value=(Math.floor(seed.time*100)/100).toFixed(2)
 $('to').value=Math.min(seed.time+6,project.duration).toFixed(2)
 function inspect(){
  let a=+$('from').value,b=+$('to').value,v=$('lineInput').value.trim()
  let labels=/^\d+$/.test(v)?null:(v.match(/\p{Script=Han}|[a-zA-Z0-9']+|[\p{L}\p{N}]/gu)||[])
  let count=labels?labels.length:+v
  let part=project.notes.filter(n=>n.time>=a&&n.time<b)
  $('count').textContent='当前范围内 '+part.length+' 字，目标 '+count+' 字'
  $('fit').disabled=!part.length||!count||count>3000
  return {part,count,labels}
 }
 for(let id of ['from','to','lineInput'])$(id).oninput=inspect
 inspect()
 $('fit').onclick=()=>{
  let {part,count,labels}=inspect()
  try{
   let result=matchWords(part,count)
   matchPronunciation(project.vocal,result,true)
   if(labels)result.forEach((n,i)=>n.lyric=labels[i].slice(0,16))
   let notes=project.notes.slice();notes.splice(notes.indexOf(part[0]),part.length,...result)
   project.notes=notes;project.words=notes
   if(project.autoPiano)mix.bg.pcm=renderBacking(project)
   update();seek(result[0].time);dialog.close();say('已校准为 '+count+' 字')
  }catch(e){$('count').textContent=e.message}
 }
}
