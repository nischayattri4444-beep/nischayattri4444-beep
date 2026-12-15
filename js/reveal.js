/* Move Outdoors — reveals for every product page and the journal.
   Text and photographs fade in as they arrive, one after another, and fade out again when they leave,
   so the page plays whichever way you scroll. Cards and figures move as single pieces; loose text moves
   line by line. Sections that already animate themselves (the route map, the ride, pinned figures) are left alone. */
(function () {
  if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var css =
    ".rv{opacity:0;transform:translateY(24px);filter:blur(4px);transition:opacity .7s cubic-bezier(.2,.7,.2,1),transform .75s cubic-bezier(.2,.7,.2,1),filter .7s cubic-bezier(.2,.7,.2,1);transition-delay:calc(var(--i,0) * 55ms)}" +
    ".rv.in{opacity:1;transform:none;filter:none}" +
    ".rv.rv-out{transition-duration:.45s;transition-delay:0s}" +
    ".rv-media{clip-path:inset(14% 0 0 0 round 16px);transform:translateY(28px);filter:none;transition:opacity .8s cubic-bezier(.2,.7,.2,1),transform .85s cubic-bezier(.2,.7,.2,1),clip-path .9s cubic-bezier(.2,.7,.2,1);transition-delay:calc(var(--i,0) * 70ms)}" +
    ".rv-media.in{clip-path:inset(0 0 0 0 round 0)}" +
    ".rv-media img{transform:scale(1.1);transition:transform 1.2s cubic-bezier(.2,.7,.2,1);transition-delay:calc(var(--i,0) * 70ms)}" +
    ".rv-media.in img{transform:none}";
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  /* pieces that move as one */
  var ATOM = [
    "figure", ".card", ".essays article", ".ladder .rung", ".inc>div", ".pillars>div", ".stays>div", ".twolines article",
    ".passes li", ".days li", ".rules>div", ".steps li", ".route>div", ".people article", "details", ".cmp tbody tr",
    ".grades>div", ".fee>div", ".week>div", ".facts>div", ".clock", ".season", ".legend", ".cal", ".applyform", ".sw",
    ".ctas", ".readout", ".quote", ".tri>div", ".rhythm li", ".mosaic>*", ".gallery>*", ".topics a", ".chips a", ".tags a"
  ].join(",");
  /* loose text that moves line by line */
  var LEAF = "h1,h2,h3,h4,p,.kick,.eyebrow,blockquote,ul,ol,pre,table,hr,.logo,.wordmark,.mono";
  /* already animated, or never hidden */
  var SKIP = ".wfly,.cride,.pin,.hj,.bar,.foot,footer,[data-norv],.wd-art,.f-prog,.applyform *,script,style,svg";

  var root = document.querySelector("main") || document.body;
  var atoms = Array.prototype.filter.call(root.querySelectorAll(ATOM), function (el) {
    return !el.closest(SKIP) && !(el.parentElement && el.parentElement.closest(ATOM));
  });
  var isAtomOrIn = function (el) { return el.closest(ATOM); };
  var leaves = Array.prototype.filter.call(root.querySelectorAll(LEAF), function (el) {
    if (el.closest(SKIP) || isAtomOrIn(el)) return false;
    if (el.querySelector(ATOM)) return false;
    var up = el.parentElement && el.parentElement.closest(LEAF);   /* a <p> inside a <ul>: let the list move */
    return !(up && root.contains(up) && !up.closest(SKIP));
  });
  var all = atoms.concat(leaves).filter(function (el) { return el.offsetParent !== null || el.closest("[hidden]"); });

  /* stagger among neighbours in the same parent */
  var seen = new Map();
  all.sort(function (a, b) { return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1; });
  all.forEach(function (el) {
    var p = el.parentElement, n = seen.get(p) || 0; seen.set(p, n + 1);
    el.style.setProperty("--i", Math.min(n, 5));
    el.classList.add("rv");
    var media = (el.matches("figure,.mosaic>*,.gallery>*") || (el.matches(".card") && el.querySelector("img"))) && el.querySelector("img") && !el.closest(".p-hero,.hero-split .art,.wd-art");
    if (media) el.classList.add("rv-media");
  });

  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      var el = e.target;
      if (e.isIntersecting) { el.classList.remove("rv-out"); el.classList.add("in"); }
      else if (el.classList.contains("in")) { el.classList.add("rv-out"); el.classList.remove("in"); }
    });
  }, { rootMargin: "0px 0px 0px 0px", threshold: 0 });
  all.forEach(function (el) { io.observe(el); });
  window.MOReveal = { observe: function (el) { el.classList.add("rv"); io.observe(el); } };
})();
