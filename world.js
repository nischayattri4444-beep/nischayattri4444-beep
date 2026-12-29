/* Move Outdoors — loader for the living contour world.
   The world itself lives in js/world-core.js and is unchanged. Where the browser can draw WebGL off the
   main thread, it runs on its own thread (js/world-worker.js), so reading, scrolling and tapping never
   wait for it. Anywhere else it runs exactly as before, on the page. */
(function () {
  var c = document.getElementById("world");
  if (!c) return;
  var root = document.documentElement;
  var me = (document.currentScript && document.currentScript.src) || "world.js";
  var base = me.replace(/world\.js(\?.*)?$/, "");

  var ok = false;
  try {
    ok = !!(c.transferControlToOffscreen && window.Worker && window.OffscreenCanvas &&
            new OffscreenCanvas(1, 1).getContext("webgl"));
  } catch (e) { ok = false; }

  if (!ok) {
    /* same thread, as before. Remember what the page asks for until the world is ready. */
    var pend = {};
    window.MOWorld = {
      setProgress: function (p) { pend.p = p; },
      setIntensity: function (v) { pend.i = v; }
    };
    var s = document.createElement("script");
    s.src = base + "js/world-core.js";
    s.onload = function () {
      var M = window.MOWorld;
      if (M && M.setProgress && "p" in pend) M.setProgress(pend.p);
      if (M && M.setIntensity && "i" in pend) M.setIntensity(pend.i);
    };
    (document.body || document.head).appendChild(s);
    return;
  }

  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function dims() { return { iw: c.clientWidth || innerWidth, ih: c.clientHeight || innerHeight, dpr: window.devicePixelRatio || 1 }; }
  var off = c.transferControlToOffscreen();
  var w = new Worker(base + "js/world-worker.js");
  w.postMessage({ t: "init", canvas: off, reduce: reduce, sw: screen.width, sh: screen.height, d: dims(), hidden: document.hidden }, [off]);

  window.MOWorld = {
    setProgress: function (p) { w.postMessage({ t: "p", v: p }); },
    setIntensity: function (v) { w.postMessage({ t: "i", v: v }); }
  };
  addEventListener("resize", function () { w.postMessage({ t: "resize", d: dims() }); });
  document.addEventListener("visibilitychange", function () { w.postMessage({ t: "vis", hidden: document.hidden }); });
  if (Math.min(screen.width, screen.height) >= 700) {
    var px = 0, py = 0, queued = false;
    addEventListener("pointermove", function (e) {
      if (e.pointerType !== "mouse") return;
      px = e.clientX; py = e.clientY;
      if (!queued) { queued = true; requestAnimationFrame(function () { queued = false; w.postMessage({ t: "pm", x: px, y: py }); }); }
    }, { passive: true });
  }
  w.onmessage = function (e) {
    var m = e.data || {};
    if (m.t === "nowebgl") root.classList.add("no-webgl");
    else if (m.t === "info") { window.MOWorld.hdr = m.hdr; window.MOWorld.res = m.res; }
  };
  w.onerror = function () { root.classList.add("no-webgl"); };
})();
