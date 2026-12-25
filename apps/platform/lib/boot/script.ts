import { BOOT_GLOBAL } from "@/lib/boot/schema";
import { BOOT_ORDERS_GLOBAL } from "@/lib/boot/orders";
import { BOOT_REPORT_GLOBAL } from "@/lib/boot/report";
import { BOOK_INDEX_KEY, BOOK_MAX_AGE_MS } from "@/lib/orders/persisted-book";
import { FINANCE_PERIOD_STORAGE_KEY } from "@/lib/finance/period";

/** Pages with no signed-in user to read for (the same list the app layout treats as auth pages, with the public /legal/ pages), and /offline. */
const SIGNED_OUT_PAGES = /^\/(login|forgot-password|reset-password|signup|join\/|landing|legal\/|offline)/;

/**
 * The head script that starts the first-load read (lib/boot/schema.ts) as soon
 * as the page's HTML is parsed, while its code is still downloading. It sends
 * the page and the choices the page will open on: /dashboard's `?range=`,
 * the period /finances and /reports share, kept in this browser, and whether
 * /customers was opened by a link with filters. The answer waits on
 * `window.__fermiBoot` for the auth provider to take (lib/boot/take.ts).
 *
 * On /orders it also asks for the list itself (lib/boot/orders.ts), with the
 * date filters saved in this browser, unless a copy of that list is saved here.
 * A link with a query (`?status=`, `?chat=`) opens on a list only the page can
 * work out, so none is asked for. On /reports it asks for the report's orders
 * (lib/boot/report.ts), which every tab opens on.
 *
 * It never fails the page: a failed or timed-out request resolves to status 0,
 * and the app then reads as it always did.
 */
export const BOOT_SCRIPT = `(function () {
  var path = location.pathname;
  if (${SIGNED_OUT_PAGES}.test(path)) return;
  var q = new URLSearchParams({ path: path });
  var range = new URLSearchParams(location.search).get("range");
  if (range) q.set("range", range);
  var period = null;
  if (path === "/finances" || path === "/reports") {
    try { period = localStorage.getItem(${JSON.stringify(FINANCE_PERIOD_STORAGE_KEY)}); } catch (e) { /* storage blocked: the page opens on its default too */ }
  }
  if (period && path === "/finances") q.set("financePeriod", period);
  if (path === "/customers" && location.search) q.set("linked", "1");
  var signal = typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(10000) : undefined;
  function ask(url) {
    return fetch(url, { credentials: "same-origin", signal: signal })
      .then(function (res) {
        if (res.status !== 200) return { status: res.status, body: null, at: Date.now() };
        return res.json().then(function (body) { return { status: res.status, body: body, at: Date.now() }; });
      })
      .catch(function () { return { status: 0, body: null, at: Date.now() }; });
  }
  window[${JSON.stringify(BOOT_GLOBAL)}] = ask("/api/boot?" + q.toString());
  if (path === "/reports") window[${JSON.stringify(BOOT_REPORT_GLOBAL)}] = ask("/api/boot/report" + (period ? "?period=" + encodeURIComponent(period) : ""));
  if (path !== "/orders" || location.search) return;
  try {
    var saved = [], held = JSON.parse(localStorage.getItem(${JSON.stringify(BOOK_INDEX_KEY)}) || "{}"), day = 864e5, zone = 108e5;
    var today = new Date(Date.now() + zone).toISOString().slice(0, 10);
    for (var i = 0; i < localStorage.length; i++) {
      var m = /^schneiders_prefs_(.+)_orderFilters$/.exec(localStorage.key(i) || "");
      if (!m || m[1] === "anonymous") continue;
      var f = JSON.parse(localStorage.getItem(m[0]) || "{}");
      saved.push([m[1], String(f.dateFrom || "").slice(0, 10), String(f.dateTo || "").slice(0, 10)]);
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
    window[${JSON.stringify(BOOT_ORDERS_GLOBAL)}] = ask("/api/boot/orders?filters=" + encodeURIComponent(JSON.stringify(saved)));
  } catch (e) { /* storage blocked or unreadable: the page reads its list itself */ }
})();`;
