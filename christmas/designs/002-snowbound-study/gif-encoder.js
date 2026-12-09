'use strict';

// GIF89a with one scene palette. Transparent delta frames avoid re-encoding the desk.
class WallpaperGif {
  constructor(width,height,palette) {
    this.width=width;this.height=height;this.palette=palette;
    this.lookup=new Uint8Array(32768);
    this.parts=[new TextEncoder().encode('GIF89a'),
      Uint8Array.of(width,width>>8,height,height>>8,0xf7,0,0),palette,
      Uint8Array.of(0x21,0xff,11),new TextEncoder().encode('NETSCAPE2.0'),Uint8Array.of(3,1,0,0,0)];
    this.previous=null;
  }
  color(r,g,b) {
    const key=(r>>3)<<10 | (g>>3)<<5 | b>>3;
    if (this.lookup[key]) return this.lookup[key];
    r=(r&248)+4;g=(g&248)+4;b=(b&248)+4;
    let best=1, distance=Infinity;
    for (let i=1;i<256;i++) {
      const j=i*3,p=this.palette;
      const d=2*(r-p[j])**2+3*(g-p[j+1])**2+(b-p[j+2])**2;
      if (d<distance) { distance=d;best=i; }
    }
    this.lookup[key]=best;
    return best;
  }
  add(rgba,delay) {
    const {width,height,previous}=this;
    const current=new Uint8Array(width*height);
    let left=width,top=height,right=-1,bottom=-1;
    for (let y=0,i=0;y<height;y++) for (let x=0;x<width;x++,i++) {
      const j=i*4;
      const color=this.color(rgba[j],rgba[j+1],rgba[j+2]);
      current[i]=color;
      if (!previous || previous[i]!==color) {
        left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=y;
      }
    }
    if (right<0) left=right=top=bottom=0;
    const w=right-left+1,h=bottom-top+1,patch=new Uint8Array(w*h);
    for (let y=0,k=0;y<h;y++) for (let x=0;x<w;x++,k++) {
      const i=(y+top)*width+x+left;
      if (!previous || previous[i]!==current[i]) patch[k]=current[i];
    }
    this.previous=current;
    this.parts.push(Uint8Array.of(0x21,0xf9,4,5,delay,delay>>8,0,0,
      0x2c,left,left>>8,top,top>>8,w,w>>8,h,h>>8,0,8));
    const data=this.compress(patch);
    // Pack sub-blocks in one allocation per frame.
    const blocks=new Uint8Array(data.length+Math.ceil(data.length/255)+1);
    for (let i=0,j=0;i<data.length;i+=255) {
      const end=Math.min(i+255,data.length);
      blocks[j++]=end-i;blocks.set(data.subarray(i,end),j);j+=end-i;
    }
    this.parts.push(blocks);
  }
  compress(pixels) {
    const dict=new Map(),bytes=[];
    let bits=9,next=258,buffer=0,used=0;
    function code(value) {
      buffer|=value<<used;used+=bits;
      while (used>=8) {bytes.push(buffer&255);buffer>>>=8;used-=8;}
    }
    code(256);
    let prefix=pixels[0];
    for (let i=1;i<pixels.length;i++) {
      const value=pixels[i],key=(prefix<<8)|value,match=dict.get(key);
      if (match!==undefined) {prefix=match;continue;}
      code(prefix);
      if (next===(1<<bits) && bits<12) bits++;
      if (next<4096) dict.set(key,next++);
      else {code(256);dict.clear();bits=9;next=258;}
      prefix=value;
    }
    code(prefix);
    if (next===(1<<bits) && bits<12) bits++;
    code(257);
    if (used) bytes.push(buffer&255);
    return Uint8Array.from(bytes);
  }
  finish() {return new Blob([...this.parts,Uint8Array.of(0x3b)],{type:'image/gif'});}
}
