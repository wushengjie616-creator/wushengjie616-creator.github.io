'use strict';

(() => {
  const menu=document.querySelector('#export-panel'), opener=document.querySelector('#export');
  const status=document.querySelector('#export-status'), save=document.querySelector('#wallpaper-save');
  const buttons=[...menu.querySelectorAll('[data-format]')];
  let job=null, url;
  function dimensions(format) {
    const [w,h]=format==='png'?[1920,1080]:[960,540];
    return view==='wide'?[w,h]:[h,w];
  }
  function showSizes() {
    for (const {dataset:{format}} of buttons)
      document.querySelector('#'+format+'-size').textContent=dimensions(format).join(' × ')+(format==='gif'?' · 4 秒':'');
  }
  function close() {
    menu.hidden=true;opener.setAttribute('aria-expanded','false');
  }
  opener.addEventListener('click',()=>{
    if (!menu.hidden) {close();return;}
    document.querySelector('#panel').hidden=true;
    document.querySelector('#edit').setAttribute('aria-expanded','false');
    menu.hidden=false;opener.setAttribute('aria-expanded','true');showSizes();
  });
  document.querySelector('#edit').addEventListener('click',close);
  document.addEventListener('keydown',e=>{
    if (e.key==='Escape' && !menu.hidden) {close();opener.focus();}
  });
  function cancel() {if (job) job.abort();}
  room.addEventListener('roomlayout',()=>{cancel();showSizes();});
  document.addEventListener('visibilitychange',()=>{if (document.hidden) cancel();});
  for (const btn of buttons) btn.addEventListener('click',()=>generate(btn.dataset.format));
  async function generate(format) {
    if (job) return;
    job=new AbortController();
    const signal=job.signal;
    const canvas=document.createElement('canvas');
    [canvas.width,canvas.height]=dimensions(format);
    const ctx=canvas.getContext('2d',{willReadFrequently:format==='gif'});
    buttons.forEach(b=>b.disabled=true);
    save.hidden=true;
    if (url) {URL.revokeObjectURL(url);url=null;}
    let resumed=false;
    try {
      status.textContent='正在准备画面…';
      await Promise.all(Array.from(room.querySelectorAll('img'),im=>im.decode()));
      signal.throwIfAborted();
      let blob;
      if (format==='png') {
        renderWallpaperScene(canvas);
        blob=await new Promise((ok,fail)=>canvas.toBlob(b=>b?ok(b):fail(Error('PNG')),'image/png'));
      } else {
        if (paused) {toggle();resumed=true;}
        const gif=new WallpaperGif(canvas.width,canvas.height,wallpaperPalette);
        const start=performance.now();
        for (let i=0;i<40;i++) {
          await new Promise(done=>setTimeout(done,Math.max(0,start+i*100-performance.now())));
          signal.throwIfAborted();
          renderWallpaperScene(canvas);
          gif.add(ctx.getImageData(0,0,canvas.width,canvas.height).data,10);
          status.textContent='正在录制 '+Math.round((i+1)/40*100)+'%';
        }
        blob=gif.finish();
      }
      signal.throwIfAborted();
      url=URL.createObjectURL(blob);save.href=url;
      save.download='雪夜书房-'+canvas.width+'x'+canvas.height+'.'+format;
      save.textContent='保存 '+format.toUpperCase()+' 文件';save.hidden=false;
      status.textContent='已生成 · '+(blob.size/1048576).toFixed(1)+' MB';
    } catch (e) {
      status.textContent=signal.aborted?'画面已切换，请重新生成。':'导出失败，请刷新后重试，或从本地看板服务打开。';
      if (!signal.aborted) console.error('Wallpaper export',e);
    } finally {
      if (resumed && !paused) toggle();
      buttons.forEach(b=>b.disabled=false);job=null;
    }
  }
})();
