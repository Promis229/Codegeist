import { useEffect, useRef } from 'react';

/* Fond « aurore liquide » : un shader plein écran (bruit fractal déformé) rendu en basse résolution puis agrandi par le navigateur.
   Coût : ~30 % de la taille de l'écran, 25 images/s, gelé quand l'onglet est caché ou si la machine peine. Sans WebGL ou avec
   « réduire les animations », il reste le dégradé CSS de .aura (aucune perte d'information). */
const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FS = `precision mediump float;
uniform vec2 r;uniform float t,k;uniform vec3 bg,c1,c2,c3,c4;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.6;for(int i=0;i<3;i++){v+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.42;}return v;}
float blob(vec2 w,vec2 c,float size){vec2 d=(w-c)*vec2(min(r.x/r.y,1.6),1.);return smoothstep(size,0.,length(d));}
void main(){
  vec2 uv=gl_FragCoord.xy/r;
  vec2 p=uv*vec2(r.x/r.y,1.)*1.25;
  vec2 q=vec2(fbm(p+vec2(t,0.)),fbm(p+vec2(5.2,1.3)-vec2(0.,t*.8)));
  vec2 s=vec2(fbm(p+1.8*q+vec2(1.7,9.2)+t*.7),fbm(p+1.8*q+vec2(8.3,2.8)-t*.55));
  float f=fbm(p+2.*s);
  vec2 w=uv+(s-.5)*.26;
  vec3 col=bg;
  col=mix(col,c1,blob(w,vec2(.14,.82),1.05));
  col=mix(col,c2,blob(w,vec2(.88,.72),.90));
  col=mix(col,c3,blob(w,vec2(.42,.04),1.00));
  col=mix(col,c4,blob(w,vec2(1.02,.10),.80));
  float band=abs(fract(f*2.6+s.x*1.4-t*.5)-.5)*2.;
  float silk=pow(1.-band,7.)+.45*pow(band,14.);
  col+=silk*k*smoothstep(.25,.75,f);
  col+=(h(gl_FragCoord.xy)-.5)/160.;
  gl_FragColor=vec4(col,1.);
}`;

const PALETTES = {
  dark: { k: 0.16, bg: [4, 8, 24], c1: [26, 78, 214], c2: [10, 132, 220], c3: [54, 66, 204], c4: [14, 98, 184] },
  light: { k: 0.2, bg: [223, 232, 251], c1: [140, 176, 255], c2: [150, 216, 255], c3: [178, 176, 255], c4: [200, 226, 255] },
};
const themeNow = () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

export default function Aura() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!gl) return undefined;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return undefined;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    const U = Object.fromEntries(['r', 't', 'k', 'bg', 'c1', 'c2', 'c3', 'c4'].map((n) => [n, gl.getUniformLocation(prog, n)]));

    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let time = 40, last = 0, slow = 0, frozen = reduced, raf = 0;
    const draw = () => { gl.uniform1f(U.t, time * 0.035); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const paint = () => {
      const p = PALETTES[themeNow()];
      gl.uniform1f(U.k, p.k);
      for (const key of ['bg', 'c1', 'c2', 'c3', 'c4']) gl.uniform3fv(U[key], p[key].map((v) => v / 255));
      draw();
    };
    const resize = () => {
      canvas.width = Math.max(220, Math.round(innerWidth * 0.3));
      canvas.height = Math.max(220, Math.round(innerHeight * 0.3));
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(U.r, canvas.width, canvas.height);
      draw();
    };
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      if (frozen || document.hidden || now - last < 40) return;
      const gap = now - last;
      slow = gap > 90 && gap < 400 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 40) frozen = true; // machine à la peine : on garde l'image, on arrête d'animer
      last = now;
      time += Math.min(gap, 100) / 1000;
      draw();
    };
    addEventListener('resize', resize);
    resize();
    paint();
    const mo = new MutationObserver(paint);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); mo.disconnect(); };
  }, []);
  return <canvas ref={ref} className="aura" aria-hidden="true" />;
}
