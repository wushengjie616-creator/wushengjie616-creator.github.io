'use strict';

const scenes = {
  wide: {size:[1672,941], glass:[698,7,736,473], fire:[-191,615,384,307], dial:[1461,632,61,60]},
  tall: {size:[941,1672], glass:[369,403,421,378], fire:[-115,953,232,232], dial:[850,918,40,42]}
};
const labels = {rug:'地毯', 'print-large':'大幅风景画','print-small':'小幅风景画',wreath:'窗边花环',
  stocking:'墙上圣诞袜',chime:'窗边风铃',fir:'林地冷杉','tree-star':'树顶五角星',fireplace:'石壁炉',fire:'炉火',books:'炉台藏书',candlestick:'黄铜烛台',vase:'冬青花瓶',
  plant:'窗台绿植',desk:'胡桃木书桌',
  lamp:'黄铜台灯',monitor:'显示器',keyboard:'键盘',mouse:'鼠标',calendar:'台历',clock:'桌钟',
  cup:'陶杯',notebook:'红布笔记本',pen:'钢笔',chair:'木椅'};
const parents = {'tree-star':'fir',fire:'fireplace',books:'fireplace',candlestick:'fireplace',vase:'fireplace',
  lamp:'desk',monitor:'desk',keyboard:'desk',
  mouse:'desk',calendar:'desk',clock:'desk',cup:'desk',notebook:'desk',pen:'desk'};
const room = document.querySelector('.room');
const props = room.querySelector('.props');
const snow = room.querySelector('.snow');
const flakesContext = snow.getContext('2d');
let hearth;
const control = document.querySelector('#play');
const portrait = matchMedia('(orientation: portrait)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let paused = reducedMotion.matches;
let view, scene, mask, hands, particles, lastSecond;
let elapsed = 0, frame = 0, previousFrame = 0, controlTimeout;
const nodes = new Map();

const actions = {chime:'轻拨风铃', notebook:'翻一页书', calendar:'翻台历', monitor:'打开显示器', pen:'用钢笔在书上写字'};

// Stable, individually addressable elements survive a change of orientation.
for (const [id, label] of Object.entries(labels)) {
  const prop = document.createElement(actions[id] ? 'button' : 'div');
  prop.className = 'prop';
  prop.dataset.object = id;
  if (id === 'fire') {
    const light = document.createElement('div');
    light.className = 'firelight';
    hearth = document.createElement('video');
    hearth.className = 'hearth';
    hearth.muted = true;
    hearth.loop = true;
    hearth.playsInline = true;
    hearth.setAttribute('muted','');
    hearth.setAttribute('aria-label','燃烧的木柴');
    hearth.poster = sceneMedia('assets/fire-poster.jpg');
    hearth.src = sceneMedia('assets/fire.mp4');
    prop.append(light,hearth);
  } else {
    const sprite = new Image();
    sprite.className = 'sprite';
    sprite.alt = label;
    sprite.draggable = false;
    prop.append(sprite);
    if (actions[id]) {
      prop.type = 'button';
      prop.setAttribute('aria-label',actions[id]);
      prop.title = actions[id];
      sprite.alt = '';
      if (id === 'chime') prop.addEventListener('click',swingChime);
    }
  }
  if (id === 'clock') {
    hands = document.createElement('canvas');
    hands.className = 'clock-hands';
    hands.setAttribute('aria-hidden','true');
    prop.append(hands);
  }
  (nodes.get(parents[id]) || props).append(prop);
  nodes.set(id,prop);
}
// The editable layer stays registered to the lintel; only the hanging sprite rotates.
let swing;
function swingChime() {
  const sprite = nodes.get('chime').firstElementChild;
  const matrix = new DOMMatrixReadOnly(getComputedStyle(sprite).transform === 'none'
    ? undefined : getComputedStyle(sprite).transform);
  const startAngle = Math.atan2(matrix.b,matrix.a)*180/Math.PI;
  const gentle = reducedMotion.matches;
  const duration = gentle ? .65 : 3.8;
  const impulse = gentle ? 3 : 17;
  const frequency = gentle ? 8 : 6.5;
  const decay = gentle ? 6 : 1.25;
  const keys = Array.from({length:97},(_,i)=>{
    const t = duration*i/96;
    const angle = i===96 ? 0 : Math.exp(-decay*t) *
      (startAngle*Math.cos(frequency*t)+impulse*Math.sin(frequency*t));
    return {transform:'rotate('+angle+'deg)'};
  });
  swing?.cancel();
  swing = sprite.animate(keys,{duration:duration*1000,easing:'linear'});
}
function bounds(id) {
  if (id === 'fire') return scene.fire;
  return furnitureLayout[view][id] || propLayout[view][id];
}
function position(node, [x,y,w,h], parent) {
  const [px,py,width,height] = parent ? bounds(parent) : [0,0,...scene.size];
  x -= px;
  y -= py;
  Object.assign(node.style, {
    left:100*x/width+'%',top:100*y/height+'%',width:100*w/width+'%',height:100*h/height+'%'
  });
}
function makeParticles() {
  const [,,w,h] = scene.glass;
  return Array.from({length:Math.round(w*h/1200)},() => {
    const depth = Math.random()**1.7;
    return {x:Math.random()*w,y:Math.random()*h,phase:Math.random()*Math.PI*2,
      radius:.44+1.5*depth,speed:13+46*depth,drift:4+10*depth,
      alpha:.19+.46*depth};
  });
}
function layout() {
  view = portrait.matches ? 'tall':'wide';
  scene = scenes[view];
  room.dataset.view = view;
  for (const [id,node] of nodes) {
    position(node,bounds(id),parents[id]);
    if (id !== 'fire') {
      const filename = ({monitor:'monitor-matte',stocking:'stocking-front'})[id] || id;
      node.firstElementChild.src = sceneMedia('assets/'+(furnitureLayout[view][id] && !(view==='wide' && id==='desk') ? 'furniture' : view)+'/'+filename+'.webp');
    }
  }
  position(snow,scene.glass);
  snow.width = scene.glass[2];
  snow.height = scene.glass[3];
  room.dispatchEvent(new Event('roomlayout'));
  mask = new Image();
  mask.onload = () => drawSnow();
  mask.src = sceneMedia('assets/'+view+'-glass.png');
  hands.width = propLayout[view].clock[2]*2;
  hands.height = propLayout[view].clock[3]*2;
  particles = makeParticles();
  lastSecond = null;
  drawClock();
}
function drawSnow() {
  const g = flakesContext, w = snow.width, h = snow.height;
  g.clearRect(0,0,w,h);
  if (!mask.complete || !mask.naturalWidth) return;
  g.fillStyle = '#e4efff';
  const t = elapsed;
  for (const f of particles) {
    const x = (f.x+t*f.drift+7*Math.sin(f.phase+t*.5)+w+6)%(w+12)-6;
    const y = (f.y+t*f.speed)%(h+12)-6;
    g.globalAlpha = f.alpha*(.88+.12*Math.sin(f.phase+t*.7));
    g.beginPath();
    g.ellipse(x,y,f.radius*.85,f.radius*1.18,-.2,0,Math.PI*2);
    g.fill();
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(mask,0,0,w,h);
  g.globalCompositeOperation = 'source-over';
}
function drawClock() {
  const now = new Date();
  const tick = Math.floor(now.getTime()/1000);
  if (tick === lastSecond) return;
  lastSecond = tick;
  const g = hands.getContext('2d');
  const [x,y,rx,ry] = scene.dial, [left,top] = propLayout[view].clock;
  g.setTransform(1,0,0,1,0,0);
  g.clearRect(0,0,hands.width,hands.height);
  g.setTransform(2,0,0,2,2*(x-left),2*(y-top));
  g.scale(rx,ry);
  function hand(turn,length,width,color,tail) {
    g.save();
    g.rotate(turn*Math.PI*2);
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0,-length);
    g.lineTo(width,-length*.68);
    g.lineTo(width*.72,tail);
    g.lineTo(-width*.72,tail);
    g.lineTo(-width,-length*.68);
    g.closePath();
    g.fill();
    g.restore();
  }
  const s = now.getSeconds(), m = now.getMinutes()+s/60;
  hand(((now.getHours()%12)+m/60)/12,.57,.042,'#251b17',.075);
  hand(m/60,.81,.029,'#231a17',.075);
  hand(s/60,.84,.012,'#813a25',.16);
  g.beginPath();g.arc(0,0,.058,0,Math.PI*2);g.fillStyle='#31241b';g.fill();
  g.beginPath();g.arc(-.009,-.012,.024,0,Math.PI*2);g.fillStyle='#bc9260';g.fill();
}
function animate(time) {
  frame = requestAnimationFrame(animate);
  if (time-previousFrame < 1000/30) return;
  if (previousFrame) elapsed += Math.min((time-previousFrame)/1000,.15);
  previousFrame = time;
  drawSnow();
  drawClock();
}
function playback() {
  cancelAnimationFrame(frame);
  previousFrame = 0;
  if (paused || document.hidden) hearth.pause();
  else hearth.play().catch(()=>{});
  control.textContent = paused ? '继续':'暂停';
  control.setAttribute('aria-label',control.textContent+'动画');
  if (!paused && !document.hidden) frame = requestAnimationFrame(animate);
}
function toggle() { paused = !paused; playback(); }
function revealControl() {
  document.body.classList.add('controls');
  clearTimeout(controlTimeout);
  controlTimeout = setTimeout(()=>document.body.classList.remove('controls'),1500);
}
control.addEventListener('click',toggle);
document.addEventListener('pointermove',revealControl);
document.addEventListener('pointerdown',revealControl);
document.addEventListener('keydown',event=>{
  if (event.code==='Space' && !event.target.closest('button,input,select') && !event.repeat) {
    event.preventDefault();
    toggle();
    revealControl();
  }
});
portrait.addEventListener('change',layout);
reducedMotion.addEventListener('change',event=>{ paused=event.matches;playback(); });
document.addEventListener('visibilitychange',playback);
layout();
playback();
