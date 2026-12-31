/* Where visitors of usefermi.com get stuck (PostHog project "usefermi.com", EU).
   Loaded by the home page and /features only. Two parts:
   1. The steps, each sent on its own the moment it happens, so a visitor who leaves before the page has
      finished loading still counts. Names and the visit cookie are shared with the sign-up page
      (packages/shared/src/fermi-visit.ts), which must never load an outside script: the password is typed there.
      apps/storefront/lib/landing-visit.test.ts holds the two together.
   2. The recorder (PostHog's own script), only after the page has loaded, and not on a connection that saves data.
      What a visitor types is hidden in it, and so are the two places the page repeats the shop name.
   Our own visits: open usefermi.com/?visit=off once in a browser and it is never counted again (?visit=on undoes it). */
(function () {
  var TOKEN = 'phc_tUfWun4tkxFiRQLVApJrSTKRkx7sxZaLpVYgV7gwopJu';
  var HOST = 'https://eu.i.posthog.com';
  var RECORDER = 'https://eu-assets.i.posthog.com/static/array.js';
  var COOKIE = 'fermi_visit';
  var IDLE = 30 * 60 * 1000;
  var KEEP = 60 * 60 * 24 * 180;
  var host = location.hostname;

  /* The real site only, never a preview, a robot or the page shown inside another one. */
  if (host !== 'usefermi.com' || navigator.webdriver || window.top !== window.self) return;
  if (!window.crypto || !crypto.getRandomValues || !window.fetch || !window.URLSearchParams) return;

  function setCookie(value, age) {
    document.cookie = COOKIE + '=' + value + ';path=/;domain=.usefermi.com;max-age=' + age + ';samesite=lax;secure';
  }
  function readCookie() {
    var m = document.cookie.match(/(?:^|; )fermi_visit=([^;]*)/);
    return m ? m[1] : '';
  }

  var query = new URLSearchParams(location.search);
  if (query.get('visit') === 'off') setCookie('off', 60 * 60 * 24 * 400);
  if (query.get('visit') === 'on') setCookie('', 0);
  var kept = readCookie();
  if (kept === 'off') return;

  /* A version 7 UUID: its first 48 bits are the time, which PostHog reads as the start of the visit. */
  function uuid7(ms) {
    var b = new Uint8Array(16), i, t = ms, s = '';
    crypto.getRandomValues(b);
    for (i = 5; i >= 0; i--) { b[i] = t % 256; t = Math.floor(t / 256); }
    b[6] = (b[6] & 15) | 112;
    b[8] = (b[8] & 63) | 128;
    for (i = 0; i < 16; i++) { s += (b[i] < 16 ? '0' : '') + b[i].toString(16); if (i === 3 || i === 5 || i === 7 || i === 9) s += '-'; }
    return s;
  }

  /* visitor.visit.last seen (ms). A visit ends after half an hour of nothing, as PostHog counts it. */
  var parts = /^([0-9a-f-]{36})\.([0-9a-f-]{36})\.(\d{13})$/.exec(kept);
  var visitor = parts ? parts[1] : uuid7(Date.now());
  var visit = parts && Date.now() - Number(parts[3]) < IDLE ? parts[2] : uuid7(Date.now());
  function keep() { setCookie(visitor + '.' + visit + '.' + Date.now(), KEEP); }

  var started = Date.now();
  var page = location.pathname.indexOf('/features') === 0 ? 'features' : 'home';
  var phone = Math.min(screen.width, screen.height) < 600;

  function send(event, more) {
    keep();
    var p = {
      $current_url: location.href, $host: host, $pathname: location.pathname,
      $session_id: visit, $device_type: phone ? 'Mobile' : 'Desktop', $raw_user_agent: navigator.userAgent,
      $screen_width: screen.width, $screen_height: screen.height,
      $viewport_width: window.innerWidth, $viewport_height: window.innerHeight,
      $process_person_profile: false, page: page
    };
    query.forEach(function (v, k) { if (/^(utm_[a-z]+|pain|ref|fbclid)$/.test(k)) p[k] = v; });
    var k;
    for (k in more) p[k] = more[k];
    /* keepalive: the request outlives the page, so the last step before leaving arrives too. */
    fetch(HOST + '/i/v0/e/', {
      method: 'POST', keepalive: true, credentials: 'omit', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: TOKEN, event: event, distinct_id: visitor, timestamp: new Date().toISOString(), properties: p })
    }).catch(function () { /* offline or blocked: this step is not counted, and nothing on the page depends on it */ });
  }

  var from = document.referrer, fromHost = '$direct';
  try { if (from) fromHost = new URL(from).hostname; } catch (e) { from = ''; }
  send('$pageview', { $referrer: from || '$direct', $referring_domain: fromHost, title: document.title });

  function ready(run) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run(); }
  function each(list, run) { Array.prototype.forEach.call(list, run); }
  function byId(id) { return document.getElementById(id); }

  ready(function () {
    /* The part of the page on screen: a section's id, and for the film how much of it has played. */
    var sections = document.querySelectorAll('section[id]');
    var furthest = 0, place = '';
    function look() {
      var top = window.pageYOffset, seen = top + window.innerHeight / 2;
      if (top < furthest && place) return;
      furthest = top;
      each(sections, function (s) {
        var a = s.getBoundingClientRect().top + top;
        if (a > seen) return;
        place = s.id;
        if (s.id === 'film') {
          var played = top / Math.max(1, s.offsetHeight - window.innerHeight);
          place = 'film ' + Math.min(90, Math.floor(played * 10) * 10) + '%';
        }
      });
    }
    var waiting = false;
    window.addEventListener('scroll', function () {
      if (waiting) return;
      waiting = true;
      setTimeout(function () { waiting = false; look(); }, 300);
    }, { passive: true });
    look();

    var prices = byId('pricing');
    if (prices && window.IntersectionObserver) {
      var watch = new IntersectionObserver(function (seen) {
        if (!seen[0].isIntersecting) return;
        watch.disconnect();
        send('Saw prices');
      }, { rootMargin: '0px 0px -40% 0px' });
      watch.observe(prices);
    }

    each(document.querySelectorAll('[data-signup]'), function (b) {
      b.addEventListener('click', function () { look(); send('Tapped sign up', { place: place }); });
    });
    each(document.querySelectorAll('[data-wa]'), function (b) {
      b.addEventListener('click', function () { send('Tapped WhatsApp', { place: place }); });
    });

    /* The home page's sign-up sheet: kind of shop, its name, a number, then the sign-up page. Never what was typed. */
    var sheet = byId('shbg'), question = 'kind of shop';
    if (sheet) {
      each(document.querySelectorAll('[data-signup]'), function (b) { b.addEventListener('click', function () { question = 'kind of shop'; }); });
      byId('go0').addEventListener('click', function () { question = 'shop name'; send('Chose kind of shop'); });
      byId('go1').addEventListener('click', function () { question = 'phone'; send('Named the shop'); });
      byId('go2').addEventListener('click', function () {
        /* The page's own check runs first and writes its refusal under the field. */
        if (byId('sErr').textContent) send('Phone number refused');
        else { question = ''; send('Gave phone number'); }
      });
      new MutationObserver(function () {
        if (!sheet.classList.contains('on') && question) send('Closed sign-up', { question: question });
      }).observe(sheet, { attributes: true, attributeFilter: ['class'] });
    }

    /* Leaving, or putting the phone away: how far they got. Again only if they came back and went further. */
    var told = '';
    function leaving() {
      look();
      var now = place + (sheet && sheet.classList.contains('on') ? ' / sign-up: ' + question : '');
      if (now === told) return;
      told = now;
      send('Left the page', { place: now, seconds: Math.round((Date.now() - started) / 1000) });
    }
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') leaving(); });
    window.addEventListener('pagehide', leaving);
  });

  var line = navigator.connection || {};
  if (line.saveData || /2g/.test(line.effectiveType || '')) return;

  /* Heat maps (taps, taps that do nothing, how far people scroll) are kept per exact address, and only for the pages
     chosen in PostHog. A visitor from an ad arrives at "/?utm_source=...", so the tail is cut and all land on one map. */
  function plain(url) { return url.split(/[?#]/)[0]; }
  function ours(e) {
    if (!e || e.event === '$pageview') return null;
    var p = e.properties;
    if (e.event === '$$heatmap') {
      var taps = {};
      Object.keys(p.$heatmap_data).forEach(function (url) { taps[plain(url)] = (taps[plain(url)] || []).concat(p.$heatmap_data[url]); });
      p.$heatmap_data = taps;
    }
    /* Leaving carries how far they scrolled, filed under its own address. */
    if (e.event === '$pageleave') p.$current_url = plain(p.$current_url);
    return e;
  }

  function record() {
    var s = document.createElement('script');
    s.src = RECORDER;
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.onload = function () {
      window.posthog.init(TOKEN, {
        api_host: HOST,
        /* The visit cookie above is the only thing kept in the browser. */
        persistence: 'memory',
        bootstrap: { distinctID: visitor, sessionID: visit },
        person_profiles: 'never',
        /* Its own page view tells it where to measure scrolling from. ours() drops it: the first step above is the page view. */
        capture_pageview: true,
        capture_pageleave: true,
        before_send: ours,
        disable_surveys: true,
        advanced_disable_feature_flags: true,
        session_recording: { maskAllInputs: true, maskTextSelector: '#lkN,#sAddr' },
        loaded: function (ph) { ph.onSessionId(function (id) { visit = id; keep(); }); }
      });
    };
    document.head.appendChild(s);
  }
  function whenQuiet() { if (window.requestIdleCallback) requestIdleCallback(record, { timeout: 3000 }); else setTimeout(record, 1500); }
  if (document.readyState === 'complete') whenQuiet(); else window.addEventListener('load', whenQuiet);
})();
