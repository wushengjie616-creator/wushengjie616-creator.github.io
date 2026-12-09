'use strict';
const $ = id => document.getElementById(id);
const canvas=document.querySelector('canvas'), ctx=canvas.getContext('2d');
const levels={}, inputs={};
const motion=matchMedia('(prefers-reduced-motion: reduce)');
let playing=!motion.matches, ready=false, time=0, request=0, last=null, fileUrl;
function draw() { if (ready) drawScene(ctx,time,levels); }
function animate(now) {
  request=0;
  if (last===null) last=now;
  if (now-last>=1000/30) {
    time=(time+(now-last)/1000)%loopSeconds;
    last=now;
    draw();
  }
  schedule();
}
function schedule() {
  if (ready && playing && !document.hidden && !request) request=requestAnimationFrame(animate);
}
function transport() {
  cancelAnimationFrame(request);
  request=0; last=null;
  $('play').textContent=playing?'暂停':'播放';
  schedule();
}
for (const [key,name] of Object.entries(layerNames)) {
  const row=document.createElement('div'), label=document.createElement('label');
  const toggle=document.createElement('input'), strength=document.createElement('input');
  row.className='row';
  toggle.type='checkbox'; toggle.checked=true;
  strength.type='range'; strength.min=0; strength.max=100; strength.value=100;
  strength.setAttribute('aria-label',name+'强度');
  function change() {
    strength.disabled=!toggle.checked;
    levels[key]=toggle.checked?Number(strength.value)/100:0;
    draw();
  }
  toggle.addEventListener('change',change);
  strength.addEventListener('input',change);
  inputs[key]={toggle,strength};
  levels[key]=1;
  label.append(toggle,name); row.append(label,strength); $('rows').append(row);
}
$('reset').onclick=()=>{
  for (const [key,{toggle,strength}] of Object.entries(inputs)) {
    levels[key]=1; toggle.checked=true; strength.value=100; strength.disabled=false;
  }
  draw();
};
function panel(open) {
  for (const [id,button] of [['layers','toggleLayers'],['exports','toggleExport']]) {
    $(id).hidden=id!==open;
    $(button).setAttribute('aria-expanded',String(id===open));
  }
}
$('toggleLayers').onclick=()=>panel($('layers').hidden?'layers':null);
$('toggleExport').onclick=()=>panel($('exports').hidden?'exports':null);
document.addEventListener('keydown',e=>{if(e.key==='Escape') panel(null);});
$('play').onclick=()=>{playing=!playing;transport();};
motion.addEventListener('change',()=>{playing=!motion.matches;transport();});
document.addEventListener('visibilitychange',transport);

async function exportFile(format) {
  if (!ready || $('png').disabled) return;
  $('png').disabled=$('gif').disabled=true;
  $('save').hidden=true;
  $('status').textContent='正在生成…';
  const snapshot={...levels}, start=time;
  try {
    const output=document.createElement('canvas');
    const isGif=format==='gif';
    output.width=isGif?960:artwork.width;
    output.height=isGif?600:artwork.height;
    const context=output.getContext('2d',{willReadFrequently:isGif});
    let blob;
    if (isGif) {
      const encoder=new SnowfallGif(output.width,output.height,new Uint8Array(artwork.palette));
      for (let i=0;i<100;i++) {
        drawScene(context,start+loopSeconds*i/100,snapshot);
        encoder.add(context.getImageData(0,0,output.width,output.height).data,8);
        if (i%4===0) {
          $('status').textContent='正在导出 '+(i+1)+'%';
          await new Promise(done=>setTimeout(done,0));
        }
      }
      blob=encoder.finish();
    } else {
      drawScene(context,start,snapshot);
      blob=await new Promise((ok,fail)=>output.toBlob(b=>b?ok(b):fail(Error('PNG')),'image/png'));
    }
    if (fileUrl) URL.revokeObjectURL(fileUrl);
    fileUrl=URL.createObjectURL(blob);
    const link=$('save');
    link.href=fileUrl; link.download='雪落金杉.'+format;
    link.textContent='下载 '+format.toUpperCase();link.hidden=false;
    link.click();
    $('status').textContent='已生成，可再次下载。';
  } catch {
    $('status').textContent='导出失败，请重新打开作品后再试。';
  } finally {
    $('png').disabled=$('gif').disabled=false;
  }
}
$('gif').onclick=()=>exportFile('gif');
$('png').onclick=()=>exportFile('png');
$('png').disabled=$('gif').disabled=true;
Promise.all(Object.entries(artwork.layers).map(async ([key,layer])=>{
  const im=new Image(); im.src=layer.src; await im.decode(); sprites[key]=im;
})).then(()=>{
  ready=true; $('png').disabled=$('gif').disabled=false;
  draw();transport();
}).catch(()=>{panel('exports');$('status').textContent='图层加载失败，请重新打开作品。';});
