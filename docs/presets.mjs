export const PRESETS = Object.freeze([
  { id: 'sunset', label: 'Západ slunce' },
  { id: 'gradient', label: 'Barevné přechody' },
  { id: 'clash', label: 'Paletová past' },
]);

const clamp = n => Math.max(0, Math.min(255, Math.round(n)));
const smooth = (a, b, x) => { const t=Math.max(0,Math.min(1,(x-a)/(b-a))); return t*t*(3-2*t); };

export function makePreset(name='gradient') {
  const out=new Uint8Array(256*192*3);
  for(let y=0;y<192;y++) for(let x=0;x<256;x++) {
    const u=x/255,v=y/191,p=(y*256+x)*3;
    let r,g,b;
    if(name==='sunset') {
      const sun=Math.max(0,1-Math.hypot((u-.71)*1.8,(v-.48)*2.5));
      const horizon=smooth(.2,.82,v);
      r=30+205*(1-horizon)+30*sun; g=30+85*(1-horizon)+75*sun-18*horizon; b=88+112*(1-horizon)+12*sun-45*horizon;
      if(v>.66){r-=45;g+=14;b+=35;}
    } else if(name==='clash') {
      const cellX=Math.floor(x/8),cellY=Math.floor(y/8), checker=((cellX+cellY)&1);
      const band=(Math.floor(x/32)+Math.floor(y/24))%3;
      const stripes=((x>>4)&1)^(y>>4&1);
      const colors=[[255,0,180],[0,230,255],[240,240,0],[30,20,255],[0,255,90],[255,80,0]];
      [r,g,b]=colors[(checker*3+band+stripes)%colors.length];
    } else {
      const band=Math.min(5,Math.floor(u*6)), t=u*6-band;
      const stops=[[245,55,56],[255,184,47],[42,205,151],[42,138,238],[157,91,224],[238,70,169],[245,55,56]];
      const a=stops[band],z=stops[band+1];
      r=a[0]*(1-t)+z[0]*t;g=a[1]*(1-t)+z[1]*t;b=a[2]*(1-t)+z[2]*t;
      const glow=Math.exp(-((v-.48)**2)/.022)*27;
      r+=glow*.52;g+=glow*.55;b+=glow*.38;
      const rings=Math.hypot(u-.5,v-.5);if(Math.abs(rings-.24)<.012){r=240;g=248;b=255;}
    }
    out[p]=clamp(r);out[p+1]=clamp(g);out[p+2]=clamp(b);
  }
  return out;
}
