'use strict';

const loopSeconds = 8;
const layerNames = {
  sky: '夜空', ground: '雪坡', trail: '流动金尘', tree: '金杉', lights: '枝头微光',
  star: '树顶星', farSnow: '远处细雪', nearSnow: '近处飘雪'
};
const sprites = {};
const tau = Math.PI * 2;
let seed = 51;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
function snowField(count, near) {
  return Array.from({length:count}, () => ({
    x:random()*1650-32, y:random()*1180-100, phase:random(),
    drop:(near ? 180 : 65)*(1+random()), radius:(near ? 1.2 : .55)*(1+random()),
    drift:random()*18+5, alpha:(near ? .28 : .23)+.32*random()
  }));
}
const distant = snowField(110,false), closeSnow = snowField(42,true);
const dust = Array.from({length:50}, () => ({
  start:random(), offset:random()-.5, radius:.55+random()*1.15, phase:random()*tau
}));
const glints = artwork.lights.map(([x,y]) => ({
  x,y, phase:random()*tau, rate:1+Math.floor(random()*3), size:.75+random()*1.4
}));
function point(ctx,x,y,r,color) {
  ctx.fillStyle=color;
  ctx.beginPath();
  ctx.arc(x,y,r,0,tau);
  ctx.fill();
}
function halo(ctx,x,y,r,color) {
  const gradient=ctx.createRadialGradient(x,y,0,x,y,r);
  gradient.addColorStop(0,color);
  gradient.addColorStop(1,'rgba(255,225,174,0)');
  ctx.fillStyle=gradient;
  ctx.fillRect(x-r,y-r,2*r,2*r);
}
function snow(ctx,flakes,u,near) {
  for (const f of flakes) {
    const t=(u+f.phase)%1;
    const x=f.x+f.drift*(t-.5)+f.drift*.4*Math.sin(t*tau+f.phase*tau);
    const y=f.y+(t-.5)*f.drop;
    const opacity=f.alpha*Math.min(1,t*8,(1-t)*8);
    if (near) halo(ctx,x,y,2.2*f.radius,`rgba(203,221,248,${opacity*.6})`);
    point(ctx,x,y,f.radius,`rgba(223,236,253,${opacity})`);
  }
}
function drawTrail(ctx,u) {
  for (const p of dust) {
    const t=(p.start+u)%1, wind=Math.sin(t*Math.PI);
    const x=638+385*t;
    const y=795-198*t+15*Math.sin(t*tau)+p.offset*wind*29+2*Math.sin(t*tau+p.phase);
    const alpha=wind*(.6+.28*Math.sin(t*tau*2+p.phase));
    point(ctx,x,y,p.radius,`rgba(255,219,150,${alpha})`);
    if (p.radius>1.45) halo(ctx,x,y,4,`rgba(255,215,139,${alpha*.25})`);
  }
}
function drawScene(ctx,time,levels) {
  const u=((time/loopSeconds)%1+1)%1;
  const phase=u*tau;
  ctx.save();
  ctx.setTransform(ctx.canvas.width/artwork.width,0,0,ctx.canvas.height/artwork.height,0,0);
  ctx.fillStyle='#061023';
  ctx.fillRect(0,0,artwork.width,artwork.height);
  function paint(key, effect) {
    const opacity=levels[key];
    if (!opacity) return;
    ctx.globalAlpha=opacity;
    const image=sprites[key];
    if (image) ctx.drawImage(image,artwork.layers[key].x,artwork.layers[key].y);
    if (effect) effect();
  }
  paint('sky');
  paint('ground');
  paint('farSnow',()=>snow(ctx,distant,u,false));
  paint('trail',()=>drawTrail(ctx,u));
  paint('tree');
  if (levels.tree) paint('lights',()=>{
    ctx.globalAlpha*=levels.tree;
    for (const p of glints) {
      const flash=(.5+.5*Math.cos(p.rate*phase+p.phase))**8;
      if (flash<.035) continue;
      halo(ctx,p.x,p.y,4*p.size,`rgba(255,214,135,${.62*flash})`);
      point(ctx,p.x,p.y,p.size,`rgba(255,248,219,${flash*.96})`);
    }
  });
  paint('star',()=>halo(ctx,1289,216,21,'rgba(255,224,155,'+(.2+.13*Math.cos(phase))+')'));
  paint('nearSnow',()=>snow(ctx,closeSnow,u,true));
  ctx.restore();
}
