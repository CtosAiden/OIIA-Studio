// Chroma-key the original photograph once. The stage and voice picker
// both use the same unmodified WebP and never read back during playback.
function preparePerformer(image,portrait,thumbnail){
 const surface=document.createElement('canvas')
 surface.width=image.naturalWidth;surface.height=image.naturalHeight
 const paint=surface.getContext('2d',{willReadFrequently:true})
 paint.drawImage(image,0,0)
 const pixels=paint.getImageData(0,0,surface.width,surface.height),rgba=pixels.data
 for(let i=0;i<rgba.length;i+=4){
  const r=rgba[i],g=rgba[i+1],b=rgba[i+2]
  const spill=g-(r+b)/2
  if(spill<=5)continue
  const alpha=Math.max(0,1-(spill-5)/226)
  if(alpha<.08){rgba[i+3]=0;continue}
  const cleanG=Math.min(g,(r+b)*.5+3)
  rgba[i]=r/alpha;rgba[i+1]=cleanG/alpha;rgba[i+2]=b/alpha
  rgba[i+3]=255*alpha
 }
 paint.putImageData(pixels,0,0)
 const ctx=portrait.getContext('2d')
 ctx.drawImage(surface,30,32,118,150,0,0,118,150)
 thumbnail.getContext('2d').drawImage(surface,77,35,68,68,0,0,68,68)
}
const originalCat=document.getElementById('catSource')
function showPerformer(){
 preparePerformer(originalCat,document.getElementById('performer'),document.getElementById('avatar'))
}
if(originalCat.complete&&originalCat.naturalWidth)showPerformer()
else originalCat.addEventListener('load',showPerformer,{once:true})
