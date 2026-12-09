'use strict';

// Finer colour bins keep the navy sky gradient within the fixed GIF palette.
// A fixed dither pattern disperses colour steps without shimmer between frames.
class SnowfallGif extends WallpaperGif {
  constructor(width,height,palette) {
    super(width,height,palette);
    this.lookup=new Uint8Array(1<<21);
  }
  color(r,g,b) {
    const key=((r>>1)<<14)|((g>>1)<<7)|(b>>1);
    if (this.lookup[key]) return this.lookup[key];
    let best=1, distance=Infinity;
    for (let i=1;i<256;i++) {
      const j=i*3, p=this.palette;
      const d=2*(r-p[j])**2+3*(g-p[j+1])**2+(b-p[j+2])**2;
      if (d<distance) { best=i; distance=d; }
    }
    this.lookup[key]=best;
    return best;
  }
  add(pixels,delay) {
    const pattern=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
    for (let y=0,i=0;y<this.height;y++) {
      for (let x=0;x<this.width;x++,i+=4) {
        const d=(pattern[(y%4)*4+x%4]-7.5)*.45;
        pixels[i]+=d; pixels[i+1]+=d; pixels[i+2]+=d;
      }
    }
    super.add(pixels,delay);
  }
}
