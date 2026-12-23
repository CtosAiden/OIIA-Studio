// Local 2-stem separation. Deezer Spleeter vocal network (MIT), converted
// by sherpa-onnx. Expose its sigmoid mask before multiplication with the input.
// Process overlapping windows; use the center of each estimate at the joins.
async function isolate(pcm,side,runMask){
 const size=4096,hop=1024,bins=1024,step=24000/44100
 const frames=Math.ceil(pcm.length/(hop*step))+1
 const x=new Float32Array(size),y=x.slice(),window=x.slice(),cos=x.slice(),sin=x.slice(),rev=new Int32Array(size)
 for(let i=0;i<size;i++){
  cos[i]=Math.cos(2*Math.PI*i/size);sin[i]=Math.sin(2*Math.PI*i/size)
  window[i]=.5-.5*cos[i]
  rev[i]=(rev[i>>1]>>1)|((i&1)<<11)
 }
 function transform(sign){
  for(let i=0;i<size;i++){
   let j=rev[i]
   if(j>i){let a=x[i];x[i]=x[j];x[j]=a;a=y[i];y[i]=y[j];y[j]=a}
  }
  for(let b=1;b<size;b*=2)for(let start=0;start<size;start+=2*b)
   for(let j=start,k=0;j<start+b;j++,k+=size/(2*b)){
    let l=j+b,s=sin[k]*sign,c=cos[k],r=c*x[l]-s*y[l],q=s*x[l]+c*y[l]
    x[l]=x[j]-r;y[l]=y[j]-q;x[j]+=r;y[j]+=q
   }
 }
 function read(t,d){
  for(let i=0,j=(t*hop-size/2)*step;i<size;i++,j+=step){
   let k=Math.floor(j),f=j-k
   x[i]=k>=0&&k+1<pcm.length?window[i]*((pcm[k]+(pcm[k+1]-pcm[k])*f)+(d?d*(side[k]+(side[k+1]-side[k])*f):0)):0
  }
  y.fill(0);transform(-1)
 }
 const voice=new Float32Array(pcm.length),input=new Float32Array(2*512*bins)
 let energy=0
 for(let base=0;base<frames;base+=448){
  input.fill(0)
  for(let t=Math.max(0,base-32);t<Math.min(base+480,frames);t++){
   for(let ch=0;ch<2;ch++){
    read(t,side?(ch?-1:1):0)
    let at=(t-base+32+ch*512)*bins
    for(let i=0;i<bins;i++)input[at+i]=Math.sqrt(x[i]*x[i]+y[i]*y[i])
   }
  }
  const mask=await runMask(input)
  for(let t=base;t<Math.min(base+448,frames);t++){
   read(t,0)
   let at=(t-base+32)*bins
   for(let i=0;i<size;i++){
    const k=Math.min(i,size-i)
    if(k>=bins){x[i]=y[i]=0;continue}
    const w=(mask[at+k]+mask[at+k+512*bins])*.5
    const gain=w*w/(w*w+(1-w)*(1-w)+1e-8)
    x[i]*=gain;y[i]*=gain
   }
   transform(1)
   const start=(t*hop-size/2)*step,end=Math.min(voice.length,Math.floor(start+step*(size-1)))
   for(let j=Math.max(0,Math.ceil(start));j<end;j++){
    const u=(j-start)/step,k=u|0
    voice[j]+=(x[k]+(u-k)*(x[k+1]-x[k]))*window[k]/(size*1.5)
   }
  }
  postMessage({progress:Math.min(72,Math.round(72*(base+448)/frames)),stage:'分离主唱和伴奏'})
 }
 const bg=new Float32Array(pcm.length)
 let residual=0,vocal=0
 for(let i=0;i<pcm.length;i++){
  bg[i]=pcm[i]-voice[i]+(side?.[i]||0)*.3
  energy+=pcm[i]*pcm[i];vocal+=voice[i]*voice[i];residual+=bg[i]*bg[i]
 }
 return {voice,bg,share:vocal/(energy+1e-8),solo:residual<energy*.045}
}
async function separateVoice(pcm,side,localModel,localWasm){
 postMessage({progress:0,stage:'正在载入本地人声模型'})
 if(!self.bundledWorker)importScripts('ort.js')
 ort.env.wasm.numThreads=1
 ort.env.wasm.simd=true
 const localURL=localWasm?URL.createObjectURL(new Blob([localWasm],{type:'application/wasm'})):null
 ort.env.wasm.wasmPaths=localURL?{'ort-wasm-simd.wasm':localURL}:new URL('.',self.location.href).href
 let session
 try{
  session=await ort.InferenceSession.create(localModel||'mask.onnx',{executionProviders:['wasm']})
 }finally{if(localURL)URL.revokeObjectURL(localURL)}
 try{
  return await isolate(pcm,side,async input=>(await session.run({x:new ort.Tensor('float32',input,[2,1,512,1024])})).y.data)
 }finally{await session.release()}
}
