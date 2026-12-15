/* Move Outdoors journal: the living contour world behind every page, kept quiet for reading.
   <body data-w="top,reading" data-s="top,reading">: world intensity and darkening layer, from the top of the page to reading depth. */
(function () {
  var b = document.body, scrim = document.getElementById("scrim");
  var w = (b.getAttribute("data-w") || ".5,.18").split(",").map(Number);
  var s = (b.getAttribute("data-s") || ".15,.55").split(",").map(Number);
  var bar = document.querySelector(".bar"), ticking = false;
  function frame() {
    ticking = false;
    var vh = innerHeight, y = scrollY, max = Math.max(1, document.documentElement.scrollHeight - vh);
    var k = Math.min(1, y / (vh * 0.7));
    if (window.MOWorld) { window.MOWorld.setProgress(Math.min(1, y / max)); window.MOWorld.setIntensity(w[0] + (w[1] - w[0]) * k); }
    if (scrim) scrim.style.opacity = (s[0] + (s[1] - s[0]) * k).toFixed(3);
    if (bar) bar.classList.toggle("clear", y < 40);
  }
  function tick() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  addEventListener("scroll", tick, { passive: true }); addEventListener("resize", tick); frame();
})();
