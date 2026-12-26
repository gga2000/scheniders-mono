import { BOOT_GLOBAL } from "@/lib/boot/schema";
import { BOOT_ORDERS_GLOBAL, BOOT_ORDERS_MAX_AGE_MS, NARROWED } from "@/lib/boot/orders";
import { PAINT_FIRST_GLOBAL, type FirstPage } from "@/lib/boot/first-text";
import { BOOT_REPORT_GLOBAL } from "@/lib/boot/report";
import { BOOK_INDEX_KEY, BOOK_MAX_AGE_MS } from "@/lib/orders/persisted-book";
import { PHONE_WIDTH } from "@/lib/phone-route";
import { SIDEBAR_STORAGE_KEY } from "@/lib/sidebar-state";
import { GOAL_ASK_CLOSED_KEY, GOAL_SPAN_KEY } from "@/lib/goals/goal-top";
import { FINANCE_PERIOD_STORAGE_KEY } from "@/lib/finance/period";

/** Pages with no signed-in user to read for (the same list the app layout treats as auth pages, with the public /legal/ pages), and /offline. */
const SIGNED_OUT_PAGES = /^\/(login|forgot-password|reset-password|signup|join\/|landing|legal\/|offline)/;

const HOME: FirstPage = "home";
const CUSTOMERS: FirstPage = "customers";
const ORDERS: FirstPage = "orders";
const PRODUCTS: FirstPage = "products";
const PHONE: FirstPage = "phone";

/**
 * The head script that starts the first-load read (lib/boot/schema.ts) as soon
 * as the page's HTML is parsed, while its code is still downloading. It sends
 * the page and the choices the page will open on: /dashboard's `?range=`,
 * the period /finances and /reports share, kept in this browser, and whether
 * /customers or /products was opened by a link with a choice in it. It says so when the window is a
 * phone's, whose pages open on reads of their own. The answer waits on
 * `window.__fermiBoot` for the auth provider to take (lib/boot/take.ts).
 *
 * On /orders it also asks for the list itself (lib/boot/orders.ts), with the
 * date filters saved in this browser, unless a copy of that list is saved here.
 * A link with a query (`?status=`, `?chat=`) opens on a list only the page can
 * work out, so none is asked for. On /reports it asks for the report's orders
 * (lib/boot/report.ts), which every tab opens on.
 *
 * The answer for Home, Customers, Products and Orders brings the page's top as ready text
 * (lib/boot/first-text.ts). While the page still shows grey outlines, the
 * script writes that text into them (as text, never as HTML), so it is read
 * seconds before the page's code is in. Only where the page will show the same
 * in the same places: Arabic, and on a wide screen the list's full cards, and on Products
 * the view, order and card facts it comes with. A phone's pages have one view each.
 *
 * It never fails the page: a failed or timed-out request resolves to status 0,
 * and the app then reads as it always did.
 *
 * The root layout runs it as `<script async type="module">`, which the browser
 * runs without waiting for the stylesheets above it. A module is strict code,
 * so the script says "use strict" itself and reads the same under test.
 */
export const BOOT_SCRIPT = `(function () {
  "use strict";
  var path = location.pathname;
  if (${SIGNED_OUT_PAGES}.test(path)) return;
  var phone = window.innerWidth < ${PHONE_WIDTH}, q = new URLSearchParams({ path: path });
  if (phone) q.set("phone", "1");
  var range = new URLSearchParams(location.search).get("range");
  if (range) q.set("range", range);
  var period = null;
  if (path === "/finances" || path === "/reports") {
    try { period = localStorage.getItem(${JSON.stringify(FINANCE_PERIOD_STORAGE_KEY)}); } catch (e) { /* storage blocked: the page opens on its default too */ }
  }
  if (period && path === "/finances") q.set("financePeriod", period);
  if ((path === "/customers" || path === "/products") && location.search) q.set("linked", "1");
  var signal = typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(10000) : undefined;
  function ask(url) {
    return fetch(url, { credentials: "same-origin", signal: signal })
      .then(function (res) {
        if (res.status !== 200) return { status: res.status, body: null, at: Date.now() };
        return res.json().then(function (body) { return { status: res.status, body: body, at: Date.now() }; });
      })
      .catch(function () { return { status: 0, body: null, at: Date.now() }; });
  }
  function kept(key) { return (JSON.parse(localStorage.getItem(key) || "{}").state) || {}; }
  function arabicFrom(width) { return innerWidth >= width && localStorage.getItem("schneiders_language") !== "en"; }
  function paintFirst(page, answer, read) {
    var first = null, at = 0, user = null, shop = null;
    function each(what, work) {
      var found = document.querySelectorAll('[data-first="' + page + '"]' + what);
      for (var i = 0; i < found.length; i++) work(found[i]);
    }
    function draw() {
      if (!first) return;
      var mine = Date.now() - at < ${BOOT_ORDERS_MAX_AGE_MS} && (!user || user === first.userId) && (!shop || shop === first.tenantId);
      function rowOf(el) { return mine && first.first[el.closest("[data-first]").getAttribute("data-row")]; }
      function fieldOf(el, name) { var row = rowOf(el); return row ? String(row[el.getAttribute(name)] || "") : ""; }
      each("", function (card) {
        var row = rowOf(card);
        if (row) card.setAttribute("data-filled", row.look || ""); else card.removeAttribute("data-filled");
      });
      each(" [data-line]", function (line) {
        var text = fieldOf(line, "data-line"), into = line.getAttribute("data-into");
        if (!into) { if (line.textContent !== text) line.textContent = text; }
        else if (!text) line.removeAttribute(into);
        else if (line.getAttribute(into) !== text) line.setAttribute(into, text);
      });
      each(" [data-colour]", function (el) {
        (el.firstColours || []).forEach(function (name) { el.classList.remove(name); });
        el.firstColours = fieldOf(el, "data-colour").split(" ").filter(Boolean);
        el.firstColours.forEach(function (name) { el.classList.add(name); });
      });
    }
    var paint = window[${JSON.stringify(PAINT_FIRST_GLOBAL)}] = function (userId, tenantId) { user = userId; shop = tenantId; draw(); };
    answer.then(function (result) {
      var body = result.body && read(result.body);
      if (window[${JSON.stringify(PAINT_FIRST_GLOBAL)}] !== paint || !body || !body.first) return;
      first = body; at = result.at;
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", draw);
      draw();
    });
  }
  var boot = window[${JSON.stringify(BOOT_GLOBAL)}] = ask("/api/boot?" + q.toString());
  function ofSession(body) { return body.session && { userId: body.session.userId, tenantId: body.session.tenantId, first: body.first }; }
  try {
    if (phone && path !== "/orders" && !location.search && arabicFrom(0)) paintFirst(${JSON.stringify(PHONE)}, boot, ofSession);
    if (path === "/dashboard" && arabicFrom(768)) paintFirst(${JSON.stringify(HOME)}, boot, function (body) {
      var home = ofSession(body), goal = home && home.first && home.first[0];
      if (goal) {
        var closed = (localStorage.getItem(${JSON.stringify(GOAL_ASK_CLOSED_KEY)}) || "").split(",").indexOf(home.tenantId) !== -1;
        goal.look = (goal.looks[localStorage.getItem(${JSON.stringify(GOAL_SPAN_KEY)}) || ""] || goal.looks[""])[closed ? 1 : 0];
      }
      return home;
    });
    if (path === "/customers" && !location.search && arabicFrom(localStorage.getItem(${JSON.stringify(SIDEBAR_STORAGE_KEY)}) === "false" ? 1376 : 1280) && (kept("customers-ui-store").viewMode || "cards") === "cards") paintFirst(${JSON.stringify(CUSTOMERS)}, boot, ofSession);
    if (path === "/products" && !location.search && arabicFrom(768)) {
      var shelf = kept("products-ui-store"), usual = { viewMode: "grid", sortBy: "sales", sortReversed: false, gridDensity: "compact", gridGroupByCategory: false, showInsights: false }, asUsual = true;
      for (var pick in usual) if (pick in shelf && shelf[pick] !== usual[pick]) asUsual = false;
      for (var person in shelf.hiddenCardFacts || {}) if (shelf.hiddenCardFacts[person].length) asUsual = false;
      if (asUsual) paintFirst(${JSON.stringify(PRODUCTS)}, boot, function (body) {
        var top = ofSession(body), head = top && top.first && top.first[0], snoozed = shelf.alertSnooze || {};
        for (var level in snoozed) if (head && snoozed[level] > Date.now()) head[level] = "";
        if (head && !head.critical && !head.warning && !head.info) head.look = head.look.replace("alert", "");
        return top;
      });
    }
  } catch (e) { /* storage blocked or unreadable: the outlines stay grey until the page draws */ }
  if (path === "/reports") window[${JSON.stringify(BOOT_REPORT_GLOBAL)}] = ask("/api/boot/report" + (period ? "?period=" + encodeURIComponent(period) : ""));
  if (path !== "/orders" || location.search) return;
  function status(f) {
    for (var k in f) if (!/^(dateFrom|dateTo|status|riskLevel|adChannel|adCampaign|offerCode|searchQuery)$/.test(k) && f[k] != null && f[k] !== "") return ${JSON.stringify(NARROWED)};
    return String(f.status || "").slice(0, 40);
  }
  /** Whose outlines take the list's text: the phone's cards, or the wide page's full ones. */
  function cardsOf() {
    var look = kept("orders-ui-store");
    if (look.primeQueue || !arabicFrom(0)) return null;
    if (phone) return ${JSON.stringify(PHONE)};
    return look.compactView || look.viewMode === "table" || look.viewMode === "kanban" ? null : ${JSON.stringify(ORDERS)};
  }
  try {
    var saved = [], held = JSON.parse(localStorage.getItem(${JSON.stringify(BOOK_INDEX_KEY)}) || "{}"), day = 864e5, zone = 108e5;
    var today = new Date(Date.now() + zone).toISOString().slice(0, 10);
    for (var i = 0; i < localStorage.length; i++) {
      var m = /^schneiders_prefs_(.+)_orderFilters$/.exec(localStorage.key(i) || "");
      if (!m || m[1] === "anonymous") continue;
      var f = JSON.parse(localStorage.getItem(m[0]) || "{}");
      saved.push([m[1], String(f.dateFrom || "").slice(0, 10), String(f.dateTo || "").slice(0, 10), status(f)]);
    }
    var opens = saved.length ? saved : [["", today, today]];
    for (var book in held) {
      if (Date.now() - held[book] > ${BOOK_MAX_AGE_MS}) continue;
      for (var j = 0; j < opens.length; j++) {
        var from = opens[j][1] || opens[j][2], to = opens[j][2] || from;
        var key = from ? (Date.parse(from) - zone) + "-" + (Date.parse(to) - zone + day - 1) : "all";
        if (book.indexOf("orders-book:" + opens[j][0]) === 0 && book.slice(-key.length - 1) === ":" + key) return;
      }
    }
    var list = window[${JSON.stringify(BOOT_ORDERS_GLOBAL)}] = ask("/api/boot/orders?filters=" + encodeURIComponent(JSON.stringify(saved)) + (phone ? "&phone=1" : ""));
    var cards = cardsOf();
    if (cards) paintFirst(cards, list, function (body) { return body; });
  } catch (e) { /* storage blocked or unreadable: the page reads its list itself */ }
})();`;
