/* Move Outdoors · Google Analytics 4
   SHOW_BANNER = false (Dec 2026): analytics runs for every visitor, no banner.
   Before the DPDP deadline (13 May 2027) set SHOW_BANNER = true and update the
   legal page: visitors then get cookieless pings until they tap "allow"
   (Consent Mode v2, advanced). Advertising storage is always denied. */
(function () {
  var GA_ID = 'G-BVCTYCB9CX';
  var SHOW_BANNER = false;
  var KEY = 'mo-consent';
  var choice = null;
  try { choice = localStorage.getItem(KEY); } catch (e) {}

  window.dataLayer = window.dataLayer || [];
  function gtag() { dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;

  gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: SHOW_BANNER ? (choice === 'granted' ? 'granted' : 'denied') : 'granted'
  });
  gtag('set', 'ads_data_redaction', true);
  gtag('js', new Date());
  gtag('config', GA_ID);

  /* load Google's script once the page has finished loading, so it never slows the first paint */
  function loadTag() {
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
    document.head.appendChild(s);
  }
  function whenIdle(fn) {
    if ('requestIdleCallback' in window) requestIdleCallback(fn, { timeout: 2500 });
    else setTimeout(fn, 1200);
  }
  if (document.readyState === 'complete') whenIdle(loadTag);
  else window.addEventListener('load', function () { whenIdle(loadTag); });

  /* count "get in touch" actions: WhatsApp, call, email */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var h = a.getAttribute('href') || '';
    var method = /^https?:\/\/(wa\.me|api\.whatsapp\.com)/i.test(h) ? 'whatsapp'
      : /^tel:/i.test(h) ? 'call'
      : /^mailto:/i.test(h) ? 'email' : null;
    if (method) gtag('event', 'generate_lead', { method: method, link_url: h });
  }, true);

  /* the banner */
  var css =
    '.mo-cc{position:fixed;left:clamp(12px,3vw,32px);bottom:clamp(12px,3vw,32px);z-index:9999;max-width:400px;' +
    'background:rgba(22,22,22,.96);border:1px solid rgba(246,244,239,.16);border-radius:18px;padding:18px 20px 16px;' +
    'color:rgba(246,244,239,.82);font:400 14px/1.55 "Manrope","Manrope Fallback",system-ui,sans-serif;box-shadow:0 18px 50px rgba(0,0,0,.45);' +
    '-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);opacity:0;transform:translateY(12px);' +
    'transition:opacity .5s cubic-bezier(.2,.7,.1,1),transform .5s cubic-bezier(.2,.7,.1,1)}' +
    '.mo-cc.on{opacity:1;transform:none}' +
    '.mo-cc p{margin:0 0 14px}' +
    '.mo-cc a{color:#ffc349;text-decoration:underline;text-underline-offset:2px}' +
    '.mo-cc .mo-cc-b{display:flex;gap:10px;flex-wrap:wrap}' +
    '.mo-cc button{font:600 14px/1 "Manrope","Manrope Fallback",system-ui,sans-serif;border-radius:999px;padding:11px 18px;cursor:pointer;' +
    'border:1px solid rgba(246,244,239,.28);background:transparent;color:#f6f4ef;transition:background .2s,border-color .2s}' +
    '.mo-cc button:hover{border-color:#f6f4ef}' +
    '.mo-cc button.y{background:#ffc349;border-color:#ffc349;color:#121212}' +
    '.mo-cc button.y:hover{background:#ffd27a}' +
    '.mo-cc button:focus-visible{outline:2px solid #ffc349;outline-offset:2px}' +
    '@media (max-width:520px){.mo-cc{right:12px;max-width:none}}' +
    '@media (prefers-reduced-motion:reduce){.mo-cc{transition:none}}';

  var box = null;
  function legalHref() {
    return location.origin + '/legal/#storage';
  }
  function build() {
    var st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);
    box = document.createElement('div');
    box.className = 'mo-cc';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Analytics cookies');
    box.innerHTML =
      '<p>We use Google Analytics to see which pages people read, so we can make this site better. ' +
      'No ads, and nothing is sold. May we set analytics cookies? <a href="' + legalHref() + '">Details</a></p>' +
      '<div class="mo-cc-b"><button type="button" class="y" data-c="granted">allow</button>' +
      '<button type="button" data-c="denied">no, thanks</button></div>';
    box.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-c]');
      if (b) decide(b.getAttribute('data-c'));
    });
    document.body.appendChild(box);
  }
  function show() {
    if (!box) build();
    box.style.display = '';
    requestAnimationFrame(function () { requestAnimationFrame(function () { box.classList.add('on'); }); });
  }
  function hide() {
    if (!box) return;
    box.classList.remove('on');
    setTimeout(function () { if (box) box.style.display = 'none'; }, 500);
  }
  function decide(c) {
    try { localStorage.setItem(KEY, c); } catch (e) {}
    gtag('consent', 'update', { analytics_storage: c });
    if (c === 'denied') {
      /* remove any analytics cookies set earlier */
      document.cookie.split(';').forEach(function (k) {
        var n = k.split('=')[0].trim();
        if (/^_ga/.test(n)) {
          ['', '.' + location.hostname.replace(/^www\./, ''), location.hostname].forEach(function (d) {
            document.cookie = n + '=; Max-Age=0; path=/' + (d ? '; domain=' + d : '');
          });
        }
      });
    }
    hide();
  }

  /* any link with data-consent-open reopens the banner (used on the legal page) */
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-consent-open]');
    if (t) { e.preventDefault(); show(); }
  });

  if (SHOW_BANNER && choice !== 'granted' && choice !== 'denied') {
    var start = function () { setTimeout(show, 1500); };
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start);
  }
})();
