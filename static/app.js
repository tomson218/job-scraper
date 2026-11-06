// Panel ofert pracy – czysty JS, bez zależności.
const $ = (s) => document.querySelector(s);
const PAGE = 150;

const state = {
  status: localGet("status", "active"),
  sources: new Set(), keywords: new Set(), levels: new Set(),
  remote: false, salary: false, days: 0, sort: "newest", q: "",
  offset: 0, total: 0, offers: [], meta: null, lastSeen: "",
};

function localGet(k, d) { try { return localStorage.getItem("jobs." + k) ?? d; } catch { return d; } }
function localSet(k, v) { try { localStorage.setItem("jobs." + k, v); } catch {} }

// --------------------------------------------------------------- helpers
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "dataset") Object.assign(el.dataset, v);
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false)
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return el;
}
async function api(path, opts = {}) {
  const r = await fetch(path, { headers: { "Content-Type": "application/json" }, ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined });
  if (!r.ok) throw new Error((await r.text()) || r.statusText);
  return r.json();
}
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 2200);
}
function ago(iso) {
  if (!iso) return "";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (isNaN(s)) return "";
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min temu`;
  if (s < 86400) return `${Math.round(s / 3600)} godz. temu`;
  const d = Math.round(s / 86400);
  return d === 1 ? "wczoraj" : d < 30 ? `${d} dni temu` : new Date(iso).toLocaleDateString("pl-PL");
}
const fmt = (n) => Math.round(n).toLocaleString("pl-PL");
function salaryLabel(o) {
  if (o.salary_month_min) {
    const lo = o.salary_month_min, hi = o.salary_month_max;
    const rng = hi && hi !== lo ? `${fmt(lo)}–${fmt(hi)}` : fmt(lo);
    const cur = o.salary_currency || "PLN";
    const conv = o.salary_period && o.salary_period !== "month" ? " ≈" : "";
    return { main: `${conv}${rng} ${cur}/mies.`, orig: conv ? o.salary_text : "" };
  }
  return { main: o.salary_text || "", orig: "" };
}
const SRC_NAME = () => Object.fromEntries((state.meta?.sources || []).map((s) => [s.key, s.name]));
const STATUS_PL = { interesting: "Ciekawa", applied: "Aplikowałem", rejected: "Odrzucona", hidden: "Ukryta" };

// --------------------------------------------------------------- query
function params(extra = {}) {
  const p = new URLSearchParams();
  p.set("status", state.status);
  if (state.q) p.set("q", state.q);
  if (state.sources.size) p.set("sources", [...state.sources].join(","));
  if (state.levels.size) p.set("levels", [...state.levels].join(","));
  if (state.keywords.size === 1) p.set("keyword", [...state.keywords][0]);
  if (state.remote) p.set("remote", "1");
  if (state.salary) p.set("salary", "1");
  if (state.days) p.set("days", state.days);
  p.set("sort", state.sort);
  for (const [k, v] of Object.entries(extra)) p.set(k, v);
  return p;
}

async function loadMeta() {
  state.meta = await api("/api/meta");
  state.lastSeen = state.meta.last_seen_at || "";
  const st = state.meta.stats, bs = st.by_status || {};
  const active = (st.total || 0) - (bs.rejected || 0) - (bs.hidden || 0);
  $("#c-active").textContent = active || "";
  $("#c-starred").textContent = st.starred || "";
  for (const k of ["interesting", "applied", "rejected", "hidden"]) $("#c-" + k).textContent = bs[k] || "";
  $("#c-all").textContent = st.total || "";
  const run = state.meta.runs?.[0];
  $("#subtitle").textContent = st.total
    ? `${st.total} ofert w bazie · ostatnie pobranie ${run ? ago(run.finished) : "—"}`
    : "Baza jest pusta – zacznij od pobrania ofert";
  // chipy portali
  const fs = $("#f-sources"); fs.replaceChildren();
  for (const s of state.meta.sources) {
    const n = st.by_source?.[s.key] || 0;
    if (!s.enabled && !n) continue;
    fs.append(h("button", { class: "chip" + (state.sources.has(s.key) ? " on" : ""), dataset: { v: s.key } },
      s.name, n ? h("span", { class: "n" }, n) : null));
  }
  const fk = $("#f-keywords"); fk.replaceChildren();
  for (const k of state.meta.keywords)
    fk.append(h("button", { class: "chip" + (state.keywords.has(k) ? " on" : ""), dataset: { v: k } }, k));
  // licznik nowych
  const fresh = await api("/api/offers?" + new URLSearchParams({ status: "fresh", limit: 1 }));
  $("#c-fresh").textContent = fresh.total || "";
}

async function loadOffers(append = false) {
  if (!append) state.offset = 0;
  const data = await api("/api/offers?" + params({ limit: PAGE, offset: state.offset }));
  state.total = data.total;
  state.offers = append ? state.offers.concat(data.offers) : data.offers;
  render(append ? data.offers : null);
}

// --------------------------------------------------------------- render
function render(appendRows) {
  const list = $("#list");
  if (!appendRows) list.replaceChildren();
  for (const o of appendRows || state.offers) list.append(offerEl(o));
  $("#result-count").textContent = state.total ? `${state.total} ofert` + (state.offers.length < state.total ? ` (pokazano ${state.offers.length})` : "") : "";
  $("#btn-more").classList.toggle("hidden", state.offers.length >= state.total);
  const empty = !state.total;
  $("#empty").classList.toggle("hidden", !empty);
  if (empty) $("#empty-text").innerHTML = state.meta?.stats?.total
    ? "Nic nie pasuje do filtrów. Spróbuj wyczyścić filtry albo przejdź do innej zakładki."
    : "Kliknij <b>Pobierz nowe oferty</b>, żeby zebrać oferty ze wszystkich portali.";
  $("#btn-excel").href = "/api/export.xlsx?" + params();
}

function offerEl(o) {
  const names = SRC_NAME();
  const isNew = o.status === "new" && (!state.lastSeen || o.first_seen > state.lastSeen);
  const sal = salaryLabel(o);
  const li = h("li", { class: "offer" + (isNew ? " is-new" : "") + (["rejected", "hidden"].includes(o.status) ? " dim" : ""),
    dataset: { uid: o.uid } });
  const left = h("div", {},
    h("a", { class: "title", href: o.url, target: "_blank", rel: "noopener noreferrer" }, o.title),
    h("div", { class: "sub" },
      o.company ? h("span", { class: "company" }, o.company) : null,
      o.company && o.location ? "·" : null,
      o.location ? h("span", {}, o.location) : null),
    h("div", { class: "badges" },
      isNew ? h("span", { class: "b new" }, "NOWA") : null,
      STATUS_PL[o.status] ? h("span", { class: "b st" }, STATUS_PL[o.status]) : null,
      h("span", { class: "b src" }, names[o.source] || o.source),
      ...(o.also_on || []).map((d) => h("a", { class: "b src alt", href: d.url, target: "_blank", rel: "noopener noreferrer",
        title: "Ta sama oferta na innym portalu" }, "+ " + (names[d.source] || d.source))),
      o.level ? h("span", { class: "b lvl-" + o.level }, { junior: "Junior", mid: "Mid", senior: "Senior" }[o.level]) : null,
      o.remote ? h("span", { class: "b" }, "Zdalnie") : null,
      ...(o.keywords ? o.keywords.split(", ").filter(Boolean).map((k) => h("span", { class: "b kw" }, k)) : []),
      ...(o.tags ? o.tags.split(", ").filter((t) => t && !(o.keywords || "").toLowerCase().split(", ").includes(t.toLowerCase()))
        .slice(0, 6).map((t) => h("span", { class: "b" }, t)) : [])));
  const right = h("div", { class: "right" },
    sal.main ? h("div", { class: "salary", title: sal.orig || "" }, sal.main) : h("div", { class: "salary none" }, "brak widełek"),
    h("div", { class: "when", title: `Znaleziono: ${new Date(o.first_seen).toLocaleString("pl-PL")}` },
      o.published_at ? "opublikowano " + ago(o.published_at) : "znaleziono " + ago(o.first_seen)),
    h("div", { class: "actions" },
      h("button", { class: "star" + (o.starred ? " on" : ""), title: "Ulubiona", dataset: { act: "star" } }, o.starred ? "★" : "☆"),
      h("button", { class: o.status === "interesting" ? "on" : "", title: "Ciekawa", dataset: { act: "interesting" } }, "👍"),
      h("button", { class: o.status === "applied" ? "on" : "", title: "Aplikowałem", dataset: { act: "applied" } }, "✓ Aplikowałem"),
      h("button", { class: o.status === "rejected" ? "on" : "", title: "Odrzuć (nie dla mnie)", dataset: { act: "rejected" } }, "✕"),
      h("button", { class: o.status === "hidden" ? "on" : "", title: "Ukryj", dataset: { act: "hidden" } }, "⦸"),
      h("button", { title: "Notatka", dataset: { act: "note" } }, "✎")));
  li.append(left, right);
  if (o.note) li.append(h("div", { class: "note-line" }, o.note));
  return li;
}

// --------------------------------------------------------------- akcje na ofertach
$("#list").addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  const li = btn.closest(".offer"); const uid = li.dataset.uid;
  const o = state.offers.find((x) => x.uid === uid);
  const act = btn.dataset.act;
  if (act === "note") return openNote(o);
  let body;
  if (act === "star") body = { starred: o.starred ? 0 : 1 };
  else body = { status: o.status === act ? "new" : act };
  await api("/api/offers/" + uid, { method: "PATCH", body });
  Object.assign(o, body);
  const fits = {
    all: true, active: !["rejected", "hidden"].includes(o.status), fresh: o.status === "new",
    starred: !!o.starred,
  }[state.status] ?? o.status === state.status;
  if (!fits) {
    li.remove(); state.offers = state.offers.filter((x) => x.uid !== uid); state.total--;
    $("#result-count").textContent = `${state.total} ofert`;
    toast({ rejected: "Odrzucono", hidden: "Ukryto", applied: "Oznaczono jako aplikowałem", interesting: "Ciekawa", new: "Przywrócono" }[body.status] || "Zapisano");
  } else li.replaceWith(offerEl(o));
  loadMeta();
});

let noteFor = null;
function openNote(o) {
  noteFor = o;
  $("#note-title").textContent = o.title;
  $("#note-text").value = o.note || "";
  $("#note-dlg").showModal();
}
$("#note-dlg").addEventListener("close", async () => {
  if ($("#note-dlg").returnValue !== "save" || !noteFor) return;
  const note = $("#note-text").value.trim();
  await api("/api/offers/" + noteFor.uid, { method: "PATCH", body: { note } });
  noteFor.note = note;
  $(`.offer[data-uid="${noteFor.uid}"]`)?.replaceWith(offerEl(noteFor));
  toast("Notatka zapisana");
});

document.querySelectorAll("[data-bulk]").forEach((b) => b.addEventListener("click", async () => {
  const status = b.dataset.bulk;
  if (!state.offers.length) return;
  if (!confirm(`Oznaczyć ${state.offers.length} widocznych ofert jako „${STATUS_PL[status]}”?`)) return;
  await api("/api/offers/bulk", { method: "POST", body: { status, uids: state.offers.map((o) => o.uid) } });
  await refresh();
}));

// --------------------------------------------------------------- filtry
$("#tabs").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-status]"); if (!b) return;
  state.status = b.dataset.status; localSet("status", state.status);
  syncTabs(); loadOffers();
});
function syncTabs() { document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.status === state.status)); }

function chipToggle(container, set, single = false) {
  $(container).addEventListener("click", (e) => {
    const c = e.target.closest(".chip"); if (!c) return;
    const v = c.dataset.v;
    if (set.has(v)) set.delete(v); else { if (single) set.clear(); set.add(v); }
    $(container).querySelectorAll(".chip").forEach((x) => x.classList.toggle("on", set.has(x.dataset.v)));
    loadOffers();
  });
}
chipToggle("#f-sources", state.sources);
chipToggle("#f-keywords", state.keywords, true);
chipToggle("#f-levels", state.levels);
let qTimer;
$("#q").addEventListener("input", (e) => { clearTimeout(qTimer); qTimer = setTimeout(() => { state.q = e.target.value.trim(); loadOffers(); }, 250); });
$("#f-remote").addEventListener("change", (e) => { state.remote = e.target.checked; loadOffers(); });
$("#f-salary").addEventListener("change", (e) => { state.salary = e.target.checked; loadOffers(); });
$("#f-days").addEventListener("change", (e) => { state.days = +e.target.value; loadOffers(); });
$("#f-sort").addEventListener("change", (e) => { state.sort = e.target.value; localSet("sort", state.sort); loadOffers(); });
$("#btn-clear").addEventListener("click", () => {
  state.sources.clear(); state.keywords.clear(); state.levels.clear();
  Object.assign(state, { remote: false, salary: false, days: 0, q: "" });
  $("#q").value = ""; $("#f-remote").checked = $("#f-salary").checked = false; $("#f-days").value = "0";
  document.querySelectorAll(".chip.on").forEach((c) => c.classList.remove("on"));
  loadOffers();
});
$("#btn-more").addEventListener("click", () => { state.offset += PAGE; loadOffers(true); });
$("#btn-seen").addEventListener("click", async () => {
  await api("/api/seen", { method: "POST" });
  toast("Wszystko oznaczone jako przejrzane"); await refresh();
});

// --------------------------------------------------------------- scrapowanie
let poll;
$("#btn-scrape").addEventListener("click", async () => {
  const r = await api("/api/scrape", { method: "POST", body: {} });
  if (!r.started && !r.running) return toast("Nie udało się uruchomić");
  showProgress(r); startPolling();
});
$("#btn-stop").addEventListener("click", () => api("/api/scrape/stop", { method: "POST" }).then(() => toast("Zatrzymuję po bieżącym zapytaniu…")));
$("#btn-log").addEventListener("click", () => {
  const l = $("#log"); l.classList.toggle("hidden");
  $("#btn-log").textContent = l.classList.contains("hidden") ? "pokaż log" : "ukryj log";
});
function startPolling() {
  clearInterval(poll);
  poll = setInterval(async () => {
    const s = await api("/api/scrape/status");
    showProgress(s);
    if (!s.running) {
      clearInterval(poll);
      const stats = Object.values(s.stats || {});
      const nw = stats.reduce((a, x) => a + (x.new || 0), 0);
      const errs = Object.entries(s.stats || {}).filter(([, x]) => x.error).map(([k]) => SRC_NAME()[k] || k);
      $("#progress-title").textContent = `Gotowe – ${nw} nowych ofert` + (errs.length ? ` · problemy: ${errs.join(", ")}` : "");
      $("#btn-scrape").disabled = false; $("#btn-stop").classList.add("hidden");
      if (nw && state.status !== "fresh") { state.status = "fresh"; localSet("status", "fresh"); syncTabs(); }
      await refresh();
    }
  }, 1200);
}
function showProgress(s) {
  $("#progress").classList.remove("hidden");
  $("#btn-scrape").disabled = !!s.running;
  $("#btn-stop").classList.toggle("hidden", !s.running);
  if (s.running) {
    $("#progress-title").textContent = s.current ? `Pobieram: ${s.current}` : "Uruchamiam…";
    $("#progress-count").textContent = `${s.done}/${s.total} portali`;
  } else $("#progress-count").textContent = "";
  $("#bar-fill").style.width = s.total ? `${Math.round((s.done / s.total) * 100)}%` : "4%";
  const log = $("#log"); const atBottom = log.scrollTop + log.clientHeight >= log.scrollHeight - 20;
  log.textContent = (s.log || []).join("\n");
  if (atBottom) log.scrollTop = log.scrollHeight;
}

// --------------------------------------------------------------- ustawienia
$("#btn-settings").addEventListener("click", async () => {
  const cfg = await api("/api/config");
  $("#s-keywords").value = cfg.keywords.join("\n");
  $("#s-exclude").value = (cfg.exclude_keywords || []).join("\n");
  $("#s-pages").value = cfg.max_pages;
  $("#s-location").value = cfg.location || "";
  $("#s-visible").checked = !cfg.headless;
  const box = $("#s-sources"); box.replaceChildren();
  for (const [key, s] of Object.entries(cfg.sources)) {
    box.append(h("label", { class: "toggle" }, h("input", { type: "checkbox", "data-src": key, checked: s.enabled }), s.name || key));
  }
  for (const [key, s] of Object.entries(cfg.sources)) {
    if (!s.list_urls) continue;
    box.append(h("div", { class: "extra" },
      h("span", {}, `${s.name}: adresy list ofert (jeden w linii, {kw} = fraza) i wzorzec linku oferty`),
      h("textarea", { rows: 2, "data-urls": key, spellcheck: "false" }, s.list_urls.join("\n")),
      h("input", { type: "text", "data-pattern": key, value: s.link_pattern || "" })));
  }
  const runs = $("#s-runs"); runs.replaceChildren();
  const meta = await api("/api/meta");
  if (!meta.runs.length) runs.append(h("span", { class: "muted" }, "Jeszcze nic nie pobierano."));
  for (const r of meta.runs) {
    const parts = Object.entries(r.stats).map(([k, x]) =>
      h("span", { class: x.error ? "err" : "", title: x.error || "" }, `${SRC_NAME()[k] || k}: ${x.error ? "błąd" : `${x.found} (+${x.new})`}`));
    runs.append(h("div", {}, h("b", {}, new Date(r.finished).toLocaleString("pl-PL") + " — "),
      ...parts.flatMap((p, i) => (i ? [" · ", p] : [p]))));
  }
  $("#settings").showModal();
});
$("#settings").addEventListener("close", async () => {
  if ($("#settings").returnValue !== "save") return;
  const lines = (id) => $(id).value.split("\n").map((x) => x.trim()).filter(Boolean);
  const sources = {};
  document.querySelectorAll("[data-src]").forEach((c) => (sources[c.dataset.src] = { enabled: c.checked }));
  document.querySelectorAll("[data-urls]").forEach((t) => (sources[t.dataset.urls].list_urls = t.value.split("\n").map((x) => x.trim()).filter(Boolean)));
  document.querySelectorAll("[data-pattern]").forEach((t) => (sources[t.dataset.pattern].link_pattern = t.value.trim()));
  await api("/api/config", { method: "PUT", body: {
    keywords: lines("#s-keywords"), exclude_keywords: lines("#s-exclude"),
    max_pages: +$("#s-pages").value || 2, location: $("#s-location").value.trim(),
    headless: !$("#s-visible").checked, sources } });
  toast("Zapisano ustawienia"); await refresh();
});

// --------------------------------------------------------------- start
async function refresh() { await loadMeta(); await loadOffers(); }
(async () => {
  state.sort = localGet("sort", "newest"); $("#f-sort").value = state.sort;
  syncTabs();
  await refresh();
  const s = await api("/api/scrape/status");
  if (s.running) { showProgress(s); startPolling(); }
})();
