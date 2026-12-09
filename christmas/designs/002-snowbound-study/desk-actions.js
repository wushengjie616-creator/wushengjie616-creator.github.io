'use strict';

(() => {
  const book = nodes.get('notebook'), pen = nodes.get('pen');
  const calendar = nodes.get('calendar'), monitor = nodes.get('monitor');
  const sprite = node => node.firstElementChild;
  const lerp = (a,b,t) => a+(b-a)*t;
  const ease = t => t*t*(3-2*t);
  function canvasLayer(node, name, width, height) {
    const canvas = document.createElement('canvas');
    canvas.className = name;
    canvas.width = width;
    canvas.height = height;
    canvas.hidden = true;
    canvas.setAttribute('aria-hidden','true');
    node.append(canvas);
    return canvas;
  }
  function texture(name) {
    const img = new Image();
    img.src = sceneMedia('assets/desk-actions/'+name+'.webp');
    return img;
  }
  const paper = texture('open-book'), santa = texture('christmas-day');
  const eve = {wide:texture('wide-eve'),tall:texture('tall-eve')};
  const spread = canvasLayer(book,'book-spread',960,420);
  const leaf = canvasLayer(calendar,'calendar-leaf',250,472);
  const display = canvasLayer(monitor,'monitor-picture',480,256);
  // Pen and book share the same progress, so the nib stays on the wet end of the line.
  const strokes = [
    'M1 16 C7 16 7 2 13 2 C14 5 7 16 9 16 Q14 5 20 2 Q21 4 15 16 Q18 10 25 3 C28 0 24 9 22 14 Q21 18 26 14',
    'M26 14 Q36 8 32 7 C27 6 23 18 32 15 Q36 13 38 8 Q36 13 35 16 Q42 5 44 8 Q45 10 42 11 Q44 14 47 9 Q45 13 44 16 Q51 5 53 8 Q54 11 50 11 Q52 14 56 8 Q51 21 61 10 Q65 4 62 12 L58 20 Q54 27 52 23 Q52 19 66 13',
    'M85 6 C91 -4 79 0 73 10 C65 23 80 17 85 12 Q90 6 92 1 Q93 0 90 6 L84 16 Q94 3 94 9 Q88 19 96 14 Q102 9 100 8 Q98 11 97 16 Q103 6 106 8 Q107 11 104 11 Q106 13 110 8 Q104 20 113 13 Q118 6 118 7 Q116 11 118 13 Q120 19 111 16 Q122 15 126 5 L122 14 Q121 18 128 13',
    'M121 9 L130 8 M128 13 L131 8 L128 16 Q138 3 137 9 L134 16 Q145 3 143 10 Q138 19 147 13 Q152 6 155 8 Q151 6 148 11 Q144 20 153 12 L156 8 Q151 18 157 15 Q163 11 164 7 Q162 11 164 13 Q166 18 158 16 Q169 17 177 12',
    'M111 4 l.4 -.4'
  ];
  const paths = strokes.map(d => {
    const p = document.createElementNS('http://www.w3.org/2000/svg','path');
    p.setAttribute('d',d);
    return p;
  });
  const route = [];
  for (const p of paths) {
    const length = p.getTotalLength();
    for (let i=0;i<=Math.ceil(length);i++) {
      const point = p.getPointAtLength(Math.min(i,length));
      route.push({x:point.x,y:point.y,start:i===0});
    }
  }
  let page = 0, busy = false, writing = 0;
  const written = new Set();
  function tween(ms, draw) {
    if (reducedMotion.matches) { draw(1); return Promise.resolve(); }
    return new Promise(resolve => {
      const start = performance.now();
      function step(now) {
        const t = Math.min(1,Math.max(0,(now-start)/ms));
        draw(t);
        if (t<1) requestAnimationFrame(step); else resolve();
      }
      requestAnimationFrame(step);
    });
  }
  function tip(index) {
    const {x,y} = route[index];
    return {x:251+x*.87,y:126+y*.65-x*.056};
  }
  function drawWords(g,fraction) {
    const last = Math.floor((route.length-1)*fraction);
    g.beginPath();
    for (let i=0;i<=last;i++) {
      const pt = tip(i);
      if (route[i].start) g.moveTo(pt.x,pt.y); else g.lineTo(pt.x,pt.y);
    }
    g.lineWidth=1.55;g.strokeStyle='#403735';g.lineCap='round';g.lineJoin='round';g.stroke();
  }
  function drawSpread(turn=0) {
    const g = spread.getContext('2d');
    g.setTransform(2,0,0,2,0,0);g.clearRect(0,0,480,210);
    g.drawImage(paper,5,74,470,132);
    const number = page*2;
    g.save();g.transform(1,-.055,-.08,.78,0,0);g.fillStyle='#856b50';g.font='11px Georgia,serif';
    g.fillText(String(number-1),116,235);g.fillText(String(number),362,239);g.restore();
    if (written.has(page) || writing>0) drawWords(g,written.has(page)?1:writing);
    if (turn<=0 || turn>=1) return;
    // A turning leaf hinges on the sloping spine. Its free edge bows upward.
    const a = turn*Math.PI, cosine = Math.cos(a), lift = Math.sin(a);
    const grad = g.createLinearGradient(222,100,222+170*cosine+.01,90);
    grad.addColorStop(0,'#a78a69');grad.addColorStop(.13,'#dbc39e');
    grad.addColorStop(1,cosine>0?'#e0c9a8':'#c8af89');
    g.beginPath();g.moveTo(238,96);
    g.bezierCurveTo(241+42*cosine,95-44*lift,241+120*cosine,89-85*lift,238+178*cosine,79-69*lift);
    g.lineTo(216+218*cosine,165-69*lift);
    g.bezierCurveTo(216+135*cosine,174-80*lift,216+43*cosine,174-35*lift,216,186);
    g.quadraticCurveTo(226,143,238,96);g.closePath();g.fillStyle=grad;g.fill();
    g.lineWidth=.9;g.strokeStyle='#a28767';g.stroke();
  }
  async function nextPage() {
    await paper.decode();
    const closed = page===0;
    page++;writing=0;
    spread.hidden=false;book.dataset.open='true';
    spread.style.opacity=closed?'0':'1';
    await tween(closed?680:760,t=>{
      if (closed) {
        spread.style.opacity=String(Math.min(1,t*2));
        sprite(book).style.transformOrigin='12% 70%';
        sprite(book).style.transform='translateY('+(-15*Math.sin(t*Math.PI))+'%) skewY('+(-10*Math.sin(t*Math.PI))+'deg) scaleX('+(1-t)+')';
        sprite(book).style.opacity=String(1-t);
      }
      drawSpread(t);
    });
    book.setAttribute('aria-label','翻一页书，当前第'+(page*2)+'页');
  }
  async function withBook(task) {
    if (busy) return;
    busy=true;
    try { await task(); } finally { busy=false; }
  }
  book.addEventListener('click',()=>withBook(nextPage));

  pen.addEventListener('click',()=>withBook(async()=>{
    if (!book.getClientRects().length) return;
    if (!page) await nextPage();
    written.delete(page);
    writing=0;drawSpread();
    const nib = sprite(pen);
    nib.style.transformOrigin='3% 24%';
    function pose(index,lift,angle) {
      const b=spread.getBoundingClientRect(), rest=pen.getBoundingClientRect();
      if (!rest.width || !rest.height) return;
      const pt=tip(index);
      const x=b.left+pt.x*b.width/480-rest.left-.03*rest.width;
      const y=b.top+pt.y*b.height/210-rest.top-.24*rest.height;
      // Percent translations also account for any scaling in the layer editor.
      nib.style.transform='translate('+100*x*lift/rest.width+'%,'+100*y*lift/rest.height+'%) rotate('+angle+'deg)';
    }
    try {
      await tween(450,t=>pose(0,ease(t),-48*ease(t)));
      await tween(2450,t=>{
        writing=t;drawSpread();
        pose(Math.floor(t*(route.length-1)),1,-48+2*Math.sin(t*22));
      });
      written.add(page);writing=0;drawSpread();
      await tween(480,t=>pose(route.length-1,1-ease(t),-48*(1-ease(t))));
    } finally { nib.style.transform=''; }
  }));

  const corners = {
    wide:[[.135,.088],[.857,.125],[.756,.943],[.031,.87]],
    tall:[[.132,.098],[.850,.114],[.766,.946],[.043,.904]]
  };
  // Map horizontal strips of the printed paper to the slanted face, curling
  // the lower edge back over the binding as the leaf turns.
  function calendarPage(g,img,turn) {
    const [tl,tr,br,bl]=corners[view];
    const h=leaf.height/2.05, w=leaf.width;
    const steps=64;
    for (let i=0;i<steps;i++) {
      const v=i/steps, v1=(i+1)/steps;
      const heightAt = n=>n*Math.cos(turn*(1.24-.24*n)*Math.PI);
      const bend=heightAt(v), next=heightAt(v1);
      const lift=Math.sin(turn*Math.PI);
      const x=w*(lerp(tl[0],bl[0],v)+.026*lift*v*v);
      const y=h*(1+tl[1]+(bl[1]-tl[1])*bend);
      const dx=w*(lerp(tr[0],br[0],v)-lerp(tl[0],bl[0],v));
      const dy=h*(lerp(tr[1]-tl[1],br[1]-bl[1],bend));
      const rowH=h*(bl[1]-tl[1])*(next-bend);
      g.setTransform(dx,dy,w*(bl[0]-tl[0])/steps,rowH,x,y);
      g.drawImage(img,0,v*img.height,img.width,img.height/steps,0,0,1,1.15);
    }
    g.resetTransform();
  }
  let christmas=false, flipping=false, flip=0;
  function drawCalendar() {
    const g=leaf.getContext('2d');
    g.clearRect(0,0,leaf.width,leaf.height);
    if (christmas) calendarPage(g,santa,0);
    if (flipping) {
      g.globalAlpha=1-Math.max(0,(flip-.74)/.26);
      calendarPage(g,christmas?eve[view]:santa,flip);
      g.globalAlpha=1;
    }
  }
  calendar.addEventListener('click',async()=>{
    if (flipping) return;
    flipping=true;flip=0;
    try {
      await Promise.all([santa.decode(),eve.wide.decode(),eve.tall.decode()]);
      christmas=!christmas;leaf.hidden=false;
      await tween(850,t=>{flip=ease(t);drawCalendar();});
    } finally {
      flipping=false;drawCalendar();leaf.hidden=!christmas;
      calendar.setAttribute('aria-label',christmas?'翻回十二月二十四日':'翻到圣诞节');
    }
  });
  room.addEventListener('roomlayout',()=>{if (!leaf.hidden) drawCalendar();});

  // Composite the same local scene into the LCD. File URLs need no iframe
  // permissions or screenshots. Parent transforms and hidden layers come from
  // the displayed elements, and the screen never samples its own output.
  const fireFrame=document.createElement('canvas');
  const poster=new Image();
  poster.src=hearth.poster;
  function fireImage() {
    const source=hearth.readyState>=2?hearth:poster;
    const sw=source.videoWidth || source.naturalWidth, sh=source.videoHeight || source.naturalHeight;
    if (!sw || !sh) return null;
    const [,,w,h]=scene.fire;
    if (fireFrame.width!==w || fireFrame.height!==h) {fireFrame.width=w;fireFrame.height=h;}
    const g=fireFrame.getContext('2d'), fill=Math.max(w/sw,h/sh);
    g.globalCompositeOperation='source-over';g.drawImage(source,(w-sw*fill)/2,(h-sh*fill)/2,sw*fill,sh*fill);
    g.globalCompositeOperation='destination-in';
    for (const [dx,dy,first,last] of [[0,h,.13,.88],[w,0,.08,.90]]) {
      const mask=g.createLinearGradient(0,0,dx,dy);
      mask.addColorStop(0,'transparent');mask.addColorStop(first,'black');
      mask.addColorStop(last,'black');mask.addColorStop(1,'transparent');
      g.fillStyle=mask;g.fillRect(0,0,w,h);
    }
    return fireFrame;
  }
  function renderScene(target) {
    const screen=target.getContext('2d');
    const box=room.getBoundingClientRect();
    const scale=Math.min(target.width/box.width,target.height/box.height);
    screen.setTransform(1,0,0,1,0,0);screen.fillStyle='#0c1013';screen.fillRect(0,0,target.width,target.height);
    const ox=(target.width-box.width*scale)/2, oy=(target.height-box.height*scale)/2;
    screen.setTransform(scale,0,0,scale,ox-box.left*scale,oy-box.top*scale);
    function paint(el) {
      if (!el || !el.matches('img,video,canvas') || el===target || el.closest('[hidden]')) return;
      if (el instanceof HTMLImageElement && !el.naturalWidth) return;

      const r=el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const style=getComputedStyle(el);
      const bitmap=el===hearth?fireImage():el;
      if (!bitmap) return;
      screen.globalAlpha=Number(style.opacity);
      screen.filter=style.filter;
      if (style.transform!=='none' && el.classList.contains('sprite')) {
        const parent=el.parentElement.getBoundingClientRect();
        const m=new DOMMatrixReadOnly(style.transform);
        const [cx,cy]=style.transformOrigin.split(' ').map(parseFloat);
        screen.save();
        screen.translate(parent.left,parent.top);
        screen.scale(parent.width/parseFloat(style.width),parent.height/parseFloat(style.height));
        screen.translate(cx,cy);screen.transform(m.a,m.b,m.c,m.d,m.e,m.f);screen.translate(-cx,-cy);
        screen.drawImage(bitmap,0,0,parseFloat(style.width),parseFloat(style.height));
        screen.restore();
      } else {
        screen.drawImage(bitmap,r.left,r.top,r.width,r.height);
      }
    }
    paint(room.querySelector('.plate'));paint(snow);
    for (const [id,node] of nodes) {
      if (id==='fire') paint(hearth);
      else for (const el of node.children) paint(el);
    }
    screen.globalAlpha=1;screen.filter='none';
  }
  window.renderWallpaperScene=renderScene;
  let timer;
  function screenTick() {
    clearInterval(timer);
    if (display.hidden || document.hidden) return;
    renderScene(display);
    timer=setInterval(()=>renderScene(display),160);
  }
  monitor.setAttribute('aria-pressed','false');
  monitor.addEventListener('click',()=>{
    display.hidden=!display.hidden;
    const on=!display.hidden;
    monitor.setAttribute('aria-pressed',String(on));
    monitor.title=on?'关闭显示器':'打开显示器';
    monitor.setAttribute('aria-label',monitor.title);
    screenTick();
    if (on && !reducedMotion.matches) display.animate([{opacity:.05},{opacity:1}],{duration:470,easing:'ease-out'});
  });
  document.addEventListener('visibilitychange',screenTick);
})();
