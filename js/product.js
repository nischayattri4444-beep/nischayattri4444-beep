/* Move Outdoors — product pages: the living contour world behind the page, reveals as you read,
   numbers that count up, and figures that play as they are scrolled through.
   Load after world.js; page scripts can register scroll-driven figures with MOScrub.on(el, fn, mode). */
(function () {
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var clamp = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
  var scrim = document.getElementById("scrim");
  var sections = $$("[data-world]");
  var scrubs = [];

  /* fn receives progress 0–1. mode "pin": progress through a tall section with a sticky child;
     default: from the element's top entering at 92% of the viewport to reaching 22%. */
  window.MOScrub = { on: function (el, fn, mode) { if (el) { scrubs.push({ el: el, fn: fn, mode: mode || "pass" }); tick(); } } };

  var ticking = false;
  function tick() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  function frame() {
    ticking = false;
    var vh = innerHeight, y = scrollY, max = Math.max(1, document.documentElement.scrollHeight - vh);
    if (window.MOWorld) {
      window.MOWorld.setProgress(clamp(y / max));
      var mid = vh * 0.5, cur = null;
      for (var i = 0; i < sections.length; i++) { var r = sections[i].getBoundingClientRect(); if (r.top <= mid && r.bottom > mid) { cur = sections[i]; break; } }
      window.MOWorld.setIntensity(cur ? parseFloat(cur.getAttribute("data-world")) : 0.18);
    }
    /* measure every figure first, then draw them, so the page is laid out once per frame */
    var ps = scrubs.map(function (s) {
      var r = s.el.getBoundingClientRect(), p;
      if (s.mode === "pin") p = clamp(-r.top / Math.max(1, r.height - vh));
      else p = clamp((vh * 0.92 - r.top) / (vh * 0.7));
      return reduce ? 1 : p;
    });
    var so = (0.56 + 0.12 * clamp(y / (vh * 0.85))).toFixed(3);
    if (scrim && so !== scrim.__o) { scrim.__o = so; scrim.style.opacity = so; }
    scrubs.forEach(function (s, i) { var p = ps[i]; if (p !== s.last) { s.last = p; s.fn(p); } });
  }
  addEventListener("scroll", tick, { passive: true });
  addEventListener("resize", tick);

  /* reveals live in reveal.js; this observer only starts figures and counters */
  var io = "IntersectionObserver" in window && !reduce ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }) : null;
  /* figures that animate as a whole when they arrive */
  $$("[data-io]").forEach(function (el) { if (io) io.observe(el); else el.classList.add("in"); });

  /* numbers count up when they arrive */
  $$("[data-count]").forEach(function (el) {
    var to = parseFloat(el.getAttribute("data-count")), pad = el.textContent.trim().length, done = false;
    if (reduce || !io) return;
    el.textContent = "0".padStart(Math.min(pad, 2), "0");
    var o = new IntersectionObserver(function (es) {
      if (done || !es[0].isIntersecting) return; done = true; o.disconnect();
      var t0 = performance.now(), dur = 1400;
      (function step(now) {
        var k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3), v = Math.round(to * e);
        el.textContent = String(v).padStart(pad, "0");
        if (k < 1) requestAnimationFrame(step);
      })(t0);
    }, { threshold: 0.5 });
    o.observe(el);
  });

  /* the header firms up once you leave the hero */
  var bar = document.querySelector(".bar");
  if (bar) { var sb = function () { bar.classList.toggle("clear", scrollY < 40); }; addEventListener("scroll", sb, { passive: true }); sb(); }

  /* sideways galleries: buttons and arrow keys */
  $$(".gallery").forEach(function (g) {
    var nav = g.parentElement.querySelector(".gnav");
    var go = function (d) { g.scrollBy({ left: d * g.clientWidth * 0.8, behavior: reduce ? "auto" : "smooth" }); };
    if (nav) $$("button", nav).forEach(function (b) { b.addEventListener("click", function () { go(+b.getAttribute("data-d")); }); });
    g.addEventListener("keydown", function (e) { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); go(e.key === "ArrowRight" ? 1 : -1); } });
  });

  tick();
})();
