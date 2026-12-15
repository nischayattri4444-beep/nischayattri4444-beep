/* Move Outdoors — the living contour world.
   A WebGL terrain whose own height lines glow. It is filmed like a real lens would film it:
   pass 1 draws crisp emissive lines on dark ground into a high-precision (half-float) buffer,
   pass 2 applies depth-of-field blur by distance from the focal plane and a post-filter that
   removes sampling noise, pass 3 builds a smooth multi-scale bloom (dual-filter down/up chain),
   pass 4 grades it onto the screen with dithering so no gradient ever bands.
   The ground drifts like slow tectonic plates; the camera climbs as the page is read. */
(function () {
  var canvas = document.getElementById("world");
  if (!canvas) return;
  var root = document.documentElement;
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var gl = canvas.getContext("webgl", { antialias: false, alpha: false, depth: false, powerPreference: "high-performance" }) ||
           canvas.getContext("experimental-webgl");
  if (!gl || !gl.getExtension("OES_standard_derivatives")) { root.classList.add("no-webgl"); return; }
  var big = !!gl.getExtension("OES_element_index_uint");
  var extHF = gl.getExtension("OES_texture_half_float"), extHFL = gl.getExtension("OES_texture_half_float_linear");
  gl.getExtension("EXT_color_buffer_half_float"); gl.getExtension("WEBGL_color_buffer_float");
  var extF = gl.getExtension("OES_texture_float"), extFL = gl.getExtension("OES_texture_float_linear");
  /* storage type for the light buffers: half float if the device can render to it and filter it, else float, else 8-bit */
  var TYPES = [];
  if (extHF && extHFL) TYPES.push(extHF.HALF_FLOAT_OES);
  if (extF && extFL) TYPES.push(gl.FLOAT);
  TYPES.push(gl.UNSIGNED_BYTE);
  var TYPE = TYPES[0], HDR = TYPE !== gl.UNSIGNED_BYTE;

  var NOISE = [
    "vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}",
    "vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}",
    "vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}",
    "vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}",
    "float snoise(vec3 v){",
    " const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);",
    " vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);",
    " vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);",
    " vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;",
    " i=mod289(i);",
    " vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));",
    " float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;",
    " vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);",
    " vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);",
    " vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);",
    " vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));",
    " vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;",
    " vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);",
    " vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));",
    " p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;",
    " vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;",
    " return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));",
    "}"
  ].join("\n");

  var TERRAIN = [
    "float terrain(vec2 p){",
    "  vec2 q=p*0.105+uDrift; float t=uTime*0.02;",
    /* two plates pushing past each other: a slow warp field, then smooth rolling relief */
    "  vec2 w=vec2(snoise(vec3(q*0.5,t*0.7)),snoise(vec3(q*0.5+vec2(5.2,1.3),t*0.7)));",
    "  q+=w*0.62;",
    "  float h=0.0; float a=0.66; float f=1.0;",
    "  for(int i=0;i<3;i++){ h+=a*snoise(vec3(q*f,t+float(i)*1.31)); f*=1.93; a*=0.42; }",
    "  float ridge=1.0-abs(snoise(vec3(q*0.38+vec2(2.1,7.7),t*0.45)));",
    "  return h+ridge*ridge*0.42;",
    "}"
  ].join("\n");

  /* ---------- pass 1: the ground and its crisp emissive lines ---------- */
  var SCENE_VS = [
    "attribute vec2 aPos;",
    "uniform mat4 uProj; uniform mat4 uView;",
    "uniform float uTime; uniform vec2 uDrift; uniform float uScale; uniform float uAmp;",
    "varying float vH; varying vec3 vWorld; varying float vDepth; varying vec3 vN; varying vec2 vXZ;",
    NOISE, TERRAIN,
    "void main(){",
    "  vec2 xz=aPos*uScale;",
    "  float h=terrain(xz); float e=0.09;",
    "  float hx=terrain(xz+vec2(e,0.0)); float hz=terrain(xz+vec2(0.0,e));",
    "  vN=normalize(vec3(-(hx-h)*uAmp/e,1.0,-(hz-h)*uAmp/e));",
    "  vec3 world=vec3(xz.x,h*uAmp,xz.y);",
    "  vH=h; vWorld=world; vXZ=xz;",
    "  vec4 view=uView*vec4(world,1.0); vDepth=-view.z;",
    "  gl_Position=uProj*view;",
    "}"
  ].join("\n");

  var SCENE_FS = [
    "#extension GL_OES_standard_derivatives : enable",
    "#ifdef GL_FRAGMENT_PRECISION_HIGH",
    "precision highp float;",
    "#define PRECISE 1",
    "#else",
    "precision mediump float;",
    "#endif",
    "varying float vH; varying vec3 vWorld; varying float vDepth; varying vec3 vN; varying vec2 vXZ;",
    "uniform vec2 uDrift; uniform float uTime;",
    "#ifdef PRECISE",
    NOISE, TERRAIN,
    "#endif",
    "uniform float uAmp; uniform float uFreq; uniform float uFocus; uniform float uFocusRange; uniform float uIntensity;",
    "uniform float uPx; uniform float uFar; uniform vec3 uCam; uniform float uOut;",
    "void main(){",
    "  vec3 n=normalize(vN);",
    "  vec3 L=normalize(vec3(-0.45,0.75,-0.35));",
    "  float diff=clamp(dot(n,L),0.0,1.0);",
    "  vec3 V=normalize(uCam-vWorld);",
    "  float rim=pow(1.0-clamp(dot(n,V),0.0,1.0),3.0);",
    "  float sheen=pow(clamp(dot(reflect(-L,n),V),0.0,1.0),6.0);",
    /* matte charcoal ground, neutral grey */
    "  vec3 col=vec3(0.062)+vec3(0.13)*diff+vec3(0.055)*rim+vec3(0.035)*sheen;",
    "#ifdef PRECISE",
    "  float v=terrain(vXZ)*uFreq;",
    "#else",
    "  float v=vH*uFreq;",
    "#endif",
    /* line width from the terrain's smooth analytic slope, not from the 2x2-pixel difference of a noisy field:
       the latter flickers block by block at saddles and draws stray dots */
    "  vec2 g=vec2(-n.x,-n.z)/(max(n.y,0.05)*uAmp);",
    "  float fwa=uFreq*(abs(dot(g,dFdx(vXZ)))+abs(dot(g,dFdy(vXZ))));",
    "  float fw=max(max(fwa,fwidth(v)*0.35),1e-4);",
    "  float f=fract(v); float d=min(f,1.0-f)/fw;",
    "  float level=floor(v+0.5); float isIndex=1.0-step(0.5,abs(mod(level,5.0)));",
    "  float coc=clamp(abs(vDepth-uFocus)/uFocusRange,0.0,1.0); coc=coc*coc*(3.0-2.0*coc);",
    "  float hw=(mix(0.55,4.2,coc*coc)+isIndex*mix(0.25,0.9,coc))*uPx;",
    "  float line=1.0-smoothstep(hw,hw+uPx,d);",
    "  line*=smoothstep(1.1,5.2,(1.0/fw)/(2.0*hw+uPx));",
    /* where the ground turns edge-on to the eye, a line dissolves instead of breaking into dots */
    "  vec3 nf=normalize(cross(dFdx(vWorld),dFdy(vWorld)));",
    "  line*=smoothstep(0.06,0.22,abs(dot(nf,V)));",
    "  vec3 hot=vec3(1.0,0.94,0.78);",
    "  vec3 mango=vec3(1.0,0.765,0.286);",
    "  vec3 ember=vec3(1.0,0.5,0.095);",
    "  vec3 lc=mix(mix(mango,ember,smoothstep(0.12,0.75,coc)),hot,smoothstep(0.72,1.0,1.0-coc)*0.85);",
    "  float fog=smoothstep(uFar*0.3,uFar*0.92,vDepth);",
    "  float emis=mix(1.5,2.75,coc*coc)*(1.0+isIndex*0.2)*(1.0-fog*0.55)*uIntensity;",
    "  col+=lc*line*emis;",
    "  col=mix(col,vec3(0.03),fog*0.85);",
    /* a third of full scale leaves headroom above white so bright lines keep their hue; alpha carries the blur amount */
    "  gl_FragColor=vec4(col*uOut,coc);",
    "}"
  ].join("\n");

  var QUAD_VS = "attribute vec2 aQ; varying vec2 vUv; void main(){ vUv=aQ*0.5+0.5; gl_Position=vec4(aQ,0.0,1.0); }";

  /* ---------- pass 2: depth of field (gather blur sized by each pixel's distance from focus) ---------- */
  var DOF_FS = [
    "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif",
    "varying vec2 vUv; uniform sampler2D uTex; uniform vec2 uTexel; uniform float uMaxR;",
    "void main(){",
    "  vec4 c=texture2D(uTex,vUv);",
    "  float r=c.a*uMaxR;",
    "  vec3 acc=c.rgb; float ws=1.0;",
    "  float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))))*6.2831853;",
    "  for(int i=0;i<48;i++){",
    "    float fi=float(i)+0.5;",
    "    float ang=fi*2.39996323+jit; float rad=sqrt(fi/48.0)*max(r,1.0);",
    "    vec4 s=texture2D(uTex,vUv+vec2(cos(ang),sin(ang))*rad*uTexel);",
    "    float sr=s.a*uMaxR;",
    "    float w=clamp((max(sr,r)-rad+1.0),0.0,1.0);",
    "    acc+=s.rgb*w; ws+=w;",
    "  }",
    "  gl_FragColor=vec4(acc/ws,c.a);",
    "}"
  ].join("\n");

  /* DOF post-filter: a 9-tap tent that dissolves the gather's sampling noise into a clean blur */
  var TENT_FS = [
    "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif",
    "varying vec2 vUv; uniform sampler2D uTex; uniform vec2 uTexel;",
    "void main(){",
    "  vec2 o=uTexel;",
    "  vec4 c=texture2D(uTex,vUv)*4.0;",
    "  c+=(texture2D(uTex,vUv+vec2(o.x,0.0))+texture2D(uTex,vUv-vec2(o.x,0.0))+texture2D(uTex,vUv+vec2(0.0,o.y))+texture2D(uTex,vUv-vec2(0.0,o.y)))*2.0;",
    "  c+=texture2D(uTex,vUv+o)+texture2D(uTex,vUv-o)+texture2D(uTex,vUv+vec2(o.x,-o.y))+texture2D(uTex,vUv+vec2(-o.x,o.y));",
    "  gl_FragColor=c/16.0;",
    "}"
  ].join("\n");

  /* ---------- pass 3: bloom, the light the lines throw onto the ground ----------
     dual-filter chain: each step halves the resolution with a 5-tap filter, then the
     levels are recombined on the way up with a 9-tap tent. The result is a wide,
     gaussian-like glow with no blocks and no rings. */
  var DOWN_FS = [
    "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif",
    "varying vec2 vUv; uniform sampler2D uTex; uniform vec2 uTexel; uniform float uThresh;",
    "vec3 tap(vec2 o){",
    "  vec3 c=texture2D(uTex,vUv+o*uTexel).rgb;",
    "  if(uThresh>0.0){",
    /* soft-knee threshold: light fades in smoothly instead of switching on at a hard level */
    "    float br=max(c.r,max(c.g,c.b)); float k=uThresh*0.6;",
    "    float sk=clamp(br-uThresh+k,0.0,2.0*k); sk=sk*sk/(4.0*k+1e-5);",
    "    c*=max(sk,br-uThresh)/max(br,1e-4);",
    "  }",
    "  return c;",
    "}",
    "void main(){",
    "  vec3 c=tap(vec2(0.0))*4.0+tap(vec2(-1.0,-1.0))+tap(vec2(1.0,-1.0))+tap(vec2(-1.0,1.0))+tap(vec2(1.0,1.0));",
    "  gl_FragColor=vec4(c/8.0,1.0);",
    "}"
  ].join("\n");

  var UP_FS = [
    "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif",
    "varying vec2 vUv; uniform sampler2D uTex; uniform sampler2D uBase; uniform vec2 uTexel; uniform float uK;",
    "void main(){",
    "  vec2 h=uTexel;",
    "  vec3 c=texture2D(uTex,vUv+vec2(-2.0*h.x,0.0)).rgb+texture2D(uTex,vUv+vec2(2.0*h.x,0.0)).rgb",
    "        +texture2D(uTex,vUv+vec2(0.0,-2.0*h.y)).rgb+texture2D(uTex,vUv+vec2(0.0,2.0*h.y)).rgb;",
    "  c+=(texture2D(uTex,vUv+vec2(-h.x,h.y)).rgb+texture2D(uTex,vUv+vec2(h.x,h.y)).rgb",
    "    +texture2D(uTex,vUv+vec2(h.x,-h.y)).rgb+texture2D(uTex,vUv+vec2(-h.x,-h.y)).rgb)*2.0;",
    "  gl_FragColor=vec4(texture2D(uBase,vUv).rgb+c/12.0*uK,1.0);",
    "}"
  ].join("\n");

  /* ---------- pass 4: grade onto the screen ---------- */
  var COMP_FS = [
    "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif",
    "varying vec2 vUv; uniform sampler2D uSharp; uniform sampler2D uBlur; uniform sampler2D uBloom;",
    "uniform float uTime; uniform float uFade; uniform vec2 uRes; uniform float uBloomAmt; uniform float uIn; uniform vec2 uBT;",
    "void main(){",
    "  vec4 a=texture2D(uSharp,vUv);",
    "  vec3 b=texture2D(uBlur,vUv).rgb;",
    /* bloom is read with a 4-tap tent so the upscale from its small buffer stays perfectly smooth */
    "  vec3 g=(texture2D(uBloom,vUv+vec2(-0.5,-0.5)*uBT).rgb+texture2D(uBloom,vUv+vec2(0.5,-0.5)*uBT).rgb",
    "        +texture2D(uBloom,vUv+vec2(-0.5,0.5)*uBT).rgb+texture2D(uBloom,vUv+vec2(0.5,0.5)*uBT).rgb)*0.25;",
    "  vec3 col=mix(a.rgb,b,smoothstep(0.04,0.28,a.a));",
    "  col=col*uIn+g*uIn*uBloomAmt;",
    "  float peak=max(col.r,max(col.g,col.b)); col/=max(1.0,peak);",
    "  vec2 c=vUv-0.5; col*=1.0-dot(c,c)*0.55;",
    "  col*=uFade;",
    /* triangular dither below one 8-bit step: removes banding in every dark gradient without visible grain */
    "  vec2 q=gl_FragCoord.xy+fract(uTime*7.31)*vec2(47.0,17.0);",
    "  float n1=fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453);",
    "  float n2=fract(sin(dot(q,vec2(39.3468,11.1353)))*24634.6345);",
    "  col+=(n1+n2-1.0)*(1.4/255.0);",
    "  gl_FragColor=vec4(col,1.0);",
    "}"
  ].join("\n");

  function shader(type, src) {
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(s)); return null; }
    return s;
  }
  function program(vsrc, fsrc, names) {
    var vs = shader(gl.VERTEX_SHADER, vsrc), fs = shader(gl.FRAGMENT_SHADER, fsrc);
    if (!vs || !fs) return null;
    var p = gl.createProgram(); gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(p)); return null; }
    var u = {}; names.forEach(function (n) { u[n] = gl.getUniformLocation(p, n); });
    return { p: p, u: u };
  }
  var scene = program(SCENE_VS, SCENE_FS, ["uProj","uView","uTime","uDrift","uScale","uAmp","uFreq","uFocus","uFocusRange","uIntensity","uPx","uFar","uCam","uOut"]);
  var dof = program(QUAD_VS, DOF_FS, ["uTex","uTexel","uMaxR"]);
  var tent = program(QUAD_VS, TENT_FS, ["uTex","uTexel"]);
  var down = program(QUAD_VS, DOWN_FS, ["uTex","uTexel","uThresh"]);
  var up = program(QUAD_VS, UP_FS, ["uTex","uBase","uTexel","uK"]);
  var comp = program(QUAD_VS, COMP_FS, ["uSharp","uBlur","uBloom","uTime","uFade","uRes","uBloomAmt","uIn","uBT"]);
  if (!scene || !dof || !tent || !down || !up || !comp) { root.classList.add("no-webgl"); return; }

  /* terrain grid: denser on desktop, lighter on phones */
  var small = Math.min(screen.width, screen.height) < 700;
  var N = small ? (big ? 210 : 170) : (big ? 380 : 250);
  var verts = new Float32Array((N + 1) * (N + 1) * 2), k = 0, i, j;
  for (j = 0; j <= N; j++) for (i = 0; i <= N; i++) { verts[k++] = i / N * 2 - 1; verts[k++] = j / N * 2 - 1; }
  var idx = big ? new Uint32Array(N * N * 6) : new Uint16Array(N * N * 6); k = 0;
  for (j = 0; j < N; j++) for (i = 0; i < N; i++) {
    var a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
    idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d;
  }
  var gridVB = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, gridVB); gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  var gridIB = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gridIB); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  var quadVB = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quadVB);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  var aPos = gl.getAttribLocation(scene.p, "aPos");

  function target(w, h, depth) {
    w = Math.max(1, w); h = Math.max(1, h);
    var t = { w: w, h: h, tex: gl.createTexture(), fb: gl.createFramebuffer() };
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, TYPE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
    if (depth) {
      t.rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, t.rb);
      /* depth+stencil storage is 24-bit depth on practically every GPU; plain DEPTH_COMPONENT16 z-fights where the ground folds */
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_STENCIL, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, t.rb);
    }
    t.ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    return t;
  }
  function drop(t) { if (!t) return; gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); if (t.rb) gl.deleteRenderbuffer(t.rb); }

  function perspective(fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
  }
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function lookAt(e, t) {
    var z = norm([e[0] - t[0], e[1] - t[1], e[2] - t[2]]), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]);
  }

  var CW = 1, CH = 1, scale = 1, quality = 1, FAR = 44, A, B, B2, D = [], U = [];
  /* render at the screen's true pixel density (up to 2x). Budget: ~8.3 MP (4K UHD) on desktop, ~2.6 MP on phones */
  var BUDGET = small ? 2600000 : 8300000;
  function build() {
    var w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    scale = Math.min(dpr, Math.sqrt(BUDGET / (w * h))) * quality;
    CW = Math.max(2, Math.round(w * scale)); CH = Math.max(2, Math.round(h * scale));
    canvas.width = CW; canvas.height = CH;
    drop(A); drop(B); drop(B2); D.forEach(drop); U.forEach(drop); D = []; U = [];
    A = target(CW, CH, true);
    B = target(CW >> 1, CH >> 1, false);
    B2 = target(CW >> 1, CH >> 1, false);
    for (var l = 0; l < 5; l++) D.push(target(CW >> (l + 2), CH >> (l + 2), false));   /* 1/4 .. 1/64 */
    for (l = 0; l < 4; l++) U.push(target(CW >> (l + 2), CH >> (l + 2), false));       /* recombined 1/4 .. 1/32 */
    return A.ok && B.ok && B2.ok && D.every(function (t) { return t.ok; }) && U.every(function (t) { return t.ok; });
  }
  function size() {
    while (!build()) {
      var i = TYPES.indexOf(TYPE);
      if (i < 0 || i >= TYPES.length - 1) break;
      TYPE = TYPES[i + 1]; HDR = TYPE !== gl.UNSIGNED_BYTE;
    }
    window.MOWorld && (window.MOWorld.hdr = HDR, window.MOWorld.res = CW + "x" + CH);
  }

  var state = { progress: 0, intensity: 1, target: 1, px: 0, py: 0, tx: 0, ty: 0, fade: 0, lastScroll: 0 };
  window.MOWorld = { state: state,
    setProgress: function (p) { state.progress = p; state.lastScroll = performance.now(); },
    setIntensity: function (v) { state.target = v; }
  };
  if (!small) {
    addEventListener("pointermove", function (e) {
      if (e.pointerType !== "mouse") return;
      state.tx = e.clientX / innerWidth * 2 - 1; state.ty = e.clientY / innerHeight * 2 - 1;
    }, { passive: true });
  }

  function quad(prog) {
    gl.bindBuffer(gl.ARRAY_BUFFER, quadVB);
    var loc = gl.getAttribLocation(prog.p, "aQ");
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function bindTex(unit, tex, loc) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(loc, unit); }

  var t0 = performance.now(), last = 0, smoothP = 0, slow = 0;
  /* how much each wider level of light adds, and the bloom's overall strength */
  var BLOOM_K = [0.7, 0.5, 0.35, 0.25], BLOOM_AMT = 0.34;
  function render(now) {
    var t = (now - t0) / 1000 + (window.MO_TOFF || 0), p = smoothP, aspect = CW / CH, portrait = aspect < 0.85;
    /* the ascent: the camera rises and looks further down as the page is read */
    var eye = [Math.sin(t * 0.045) * 0.7 + state.px * 0.9, (portrait ? 10.8 : 9.4) + p * 5.0 - state.py * 0.45, (portrait ? 7.6 : 8.4) - p * 2.2];
    var tgt = [state.px * 0.6, 0, -3.0 - p * 2.2];
    var focus = Math.hypot(eye[0] - tgt[0], eye[1] - tgt[1], eye[2] - tgt[2]);

    /* pass 1 */
    gl.bindFramebuffer(gl.FRAMEBUFFER, A.fb); gl.viewport(0, 0, A.w, A.h);
    gl.enable(gl.DEPTH_TEST); gl.clearColor(0.015, 0.015, 0.015, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(scene.p); var u = scene.u;
    gl.uniformMatrix4fv(u.uProj, false, perspective(portrait ? 0.98 : 0.84, aspect, 1.5, FAR + 6));
    gl.uniformMatrix4fv(u.uView, false, lookAt(eye, tgt));
    gl.uniform1f(u.uTime, reduce ? 40.0 : t);
    gl.uniform2f(u.uDrift, t * 0.006, -t * 0.012 - p * 1.6);
    gl.uniform1f(u.uScale, 34.0); gl.uniform1f(u.uAmp, 2.0); gl.uniform1f(u.uFreq, 7.0);
    gl.uniform1f(u.uFocus, focus); gl.uniform1f(u.uFocusRange, portrait ? 4.4 : 5.0);
    gl.uniform1f(u.uIntensity, state.intensity); gl.uniform1f(u.uPx, scale); gl.uniform1f(u.uFar, FAR); gl.uniform1f(u.uOut, HDR ? 1.0 : 0.3333);
    gl.uniform3f(u.uCam, eye[0], eye[1], eye[2]);
    gl.bindBuffer(gl.ARRAY_BUFFER, gridVB); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gridIB);
    gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    gl.drawElements(gl.TRIANGLES, idx.length, big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.DEPTH_TEST);

    /* pass 2: depth of field at half resolution, then a tent post-filter */
    gl.bindFramebuffer(gl.FRAMEBUFFER, B.fb); gl.viewport(0, 0, B.w, B.h);
    gl.useProgram(dof.p);
    bindTex(0, A.tex, dof.u.uTex);
    gl.uniform2f(dof.u.uTexel, 1 / A.w, 1 / A.h);
    gl.uniform1f(dof.u.uMaxR, 12 * scale);
    quad(dof);
    gl.bindFramebuffer(gl.FRAMEBUFFER, B2.fb); gl.viewport(0, 0, B2.w, B2.h);
    gl.useProgram(tent.p);
    bindTex(0, B.tex, tent.u.uTex);
    gl.uniform2f(tent.u.uTexel, 1 / B.w, 1 / B.h);
    quad(tent);

    /* pass 3: bloom. down the chain ... */
    gl.useProgram(down.p);
    var src = B2;
    for (var l = 0; l < D.length; l++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, D[l].fb); gl.viewport(0, 0, D[l].w, D[l].h);
      bindTex(0, src.tex, down.u.uTex);
      gl.uniform2f(down.u.uTexel, 1 / src.w, 1 / src.h);
      gl.uniform1f(down.u.uThresh, l === 0 ? (HDR ? 0.2 : 0.067) : 0.0);
      quad(down); src = D[l];
    }
    /* ... and back up, each level adding its wider light to the finer one */
    gl.useProgram(up.p);
    src = D[D.length - 1];
    for (l = U.length - 1; l >= 0; l--) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, U[l].fb); gl.viewport(0, 0, U[l].w, U[l].h);
      bindTex(0, src.tex, up.u.uTex); bindTex(1, D[l].tex, up.u.uBase);
      gl.uniform2f(up.u.uTexel, 1 / src.w, 1 / src.h);
      gl.uniform1f(up.u.uK, BLOOM_K[l]);
      quad(up); src = U[l];
    }

    /* pass 4 */
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, CW, CH);
    gl.useProgram(comp.p);
    bindTex(0, A.tex, comp.u.uSharp); bindTex(1, B2.tex, comp.u.uBlur); bindTex(2, U[0].tex, comp.u.uBloom);
    gl.uniform1f(comp.u.uTime, t); gl.uniform1f(comp.u.uFade, state.fade); gl.uniform2f(comp.u.uRes, CW, CH);
    gl.uniform1f(comp.u.uBloomAmt, BLOOM_AMT); gl.uniform1f(comp.u.uIn, HDR ? 1.0 : 3.0);
    gl.uniform2f(comp.u.uBT, 1 / U[0].w, 1 / U[0].h);
    quad(comp);
  }

  function loop(now) {
    requestAnimationFrame(loop);
    if (document.hidden) return;
    var raw = now - (last || now); var dt = Math.min(0.1, raw / 1000); last = now;
    if (raw > 0 && raw < 200) {              /* if the device struggles, render fewer pixels rather than drop frames */
      slow = slow * 0.95 + (raw > 26 ? 1 : 0) * 0.05;
      if (slow > 0.6 && quality > 0.62) { quality *= 0.88; slow = 0; size(); }
    }
    smoothP += (state.progress - smoothP) * (1 - Math.exp(-dt * 3.2));
    state.intensity += (state.target - state.intensity) * Math.min(1, dt * 2.6);
    state.px += (state.tx - state.px) * (1 - Math.exp(-dt * 1.4));
    state.py += (state.ty - state.py) * (1 - Math.exp(-dt * 1.4));
    state.fade = Math.min(1, state.fade + dt / 1.6);
    render(now);
  }

  size();
  var rt, lastW = innerWidth;
  addEventListener("resize", function () {
    /* phones fire resize when the address bar slides; only rebuild for real size changes */
    if (small && Math.abs(innerWidth - lastW) < 2) return;
    lastW = innerWidth;
    clearTimeout(rt);
    rt = setTimeout(function () { size(); if (reduce) render(performance.now()); }, 140);
  });
  if (reduce) {
    state.fade = 1;
    render(performance.now());
    window.MOWorld.setProgress = function () {};
    window.MOWorld.setIntensity = function (v) { state.intensity = v; render(performance.now()); };
  } else {
    requestAnimationFrame(loop);
  }
  canvas.addEventListener("webglcontextlost", function (e) { e.preventDefault(); root.classList.add("no-webgl"); });
})();
