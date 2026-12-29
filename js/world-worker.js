/* Move Outdoors — runs js/world-core.js on its own thread.
   The core was written for the page, so this gives it the handful of page facts it reads
   (window size, pixel density, screen size, motion preference, whether the tab is hidden),
   kept current by messages from world.js. The drawing code is not touched. */
var W = { iw: 1, ih: 1, dpr: 1 }, CANVAS = null, REDUCE = false, SCR = { width: 1, height: 1 };
self.window = self;
Object.defineProperty(self, "innerWidth", { get: function () { return W.iw; }, configurable: true });
Object.defineProperty(self, "innerHeight", { get: function () { return W.ih; }, configurable: true });
Object.defineProperty(self, "devicePixelRatio", { get: function () { return W.dpr; }, configurable: true });
Object.defineProperty(self, "screen", { get: function () { return SCR; }, configurable: true });
self.matchMedia = function () { return { matches: REDUCE }; };
self.document = {
  hidden: false,
  getElementById: function () { return CANVAS; },
  documentElement: { classList: { add: function () { postMessage({ t: "nowebgl" }); } } }
};
if (!self.requestAnimationFrame) {
  self.requestAnimationFrame = function (cb) { return setTimeout(function () { cb(performance.now()); }, 16); };
}
function report() {
  if (self.MOWorld) postMessage({ t: "info", hdr: self.MOWorld.hdr, res: self.MOWorld.res });
}
self.onmessage = function (e) {
  var m = e.data || {};
  if (m.t === "init") {
    CANVAS = m.canvas; REDUCE = !!m.reduce; SCR.width = m.sw; SCR.height = m.sh; W = m.d; document.hidden = !!m.hidden;
    try { importScripts("world-core.js"); } catch (err) { postMessage({ t: "nowebgl" }); return; }
    report();
    return;
  }
  if (!self.MOWorld) return;
  if (m.t === "p") self.MOWorld.setProgress(m.v);
  else if (m.t === "i") self.MOWorld.setIntensity(m.v);
  else if (m.t === "vis") document.hidden = !!m.hidden;
  else if (m.t === "resize") { W = m.d; dispatchEvent(new Event("resize")); setTimeout(report, 200); }
  else if (m.t === "pm") {
    var ev = new Event("pointermove");
    ev.clientX = m.x; ev.clientY = m.y; ev.pointerType = "mouse";
    dispatchEvent(ev);
  }
};
