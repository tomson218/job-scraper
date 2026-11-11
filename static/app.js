// Panel ofert pracy – czysty JS, bez zależności.
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const PAGE = 150;

const state = {
  status: localGet("status", "active"),
  sources: new Set(), keywords: new Set(),
  contracts: new Set(), nob2b: localGet("nob2b", "0") === "1",
  voi: new Set(JSON.parse(localGet("voi", "[]"))), voiRemote: localGet("voiRemote", "1") === "1",
  maxLevel: +localGet("maxLevel", "3"), levelUnknown: localGet("levelUnknown", "1") === "1",
  hideDead: localGet("hideDead", "1") === "1",
  cv: localGet("cv", ""), minFit: +localGet("minFit", "0"),
  remote: false, salary: false, days: 0, sort: "newest", q: "",
  offset: 0, total: 0, offers: [], meta: null, lastSeen: "",
  selected: new Set(), lastClicked: null,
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
    else if (k === "checked" || k === "value") el[k] = v;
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
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 2400);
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
const VOI = () => Object.fromEntries(state.meta?.voivodeships || []);
const CONTRACT = () => Object.fromEntries(state.meta?.contracts || []);
const STATUS_PL = { interesting: "Ciekawa", applied: "Aplikowałem", rejected: "Odrzucona", hidden: "Ukryta", new: "Nowa" };
const LEVEL_TXT = { 1: "Junior / staż", 2: "Mid", 3: "wszystkie" };

// --------------------------------------------------------------- query
function params(extra = {}) {
  const p = new URLSearchParams();
  p.set("status", state.status);
  if (state.q) p.set("q", state.q);
  if (state.sources.size) p.set("sources", [...state.sources].join(","));
  if (state.keywords.size === 1) p.set("keyword", [...state.keywords][0]);
  if (state.contracts.size) p.set("contracts", [...state.contracts].join(","));
  if (state.nob2b) p.set("nob2b", "1");
  if (state.voi.size) { p.set("voi", [...state.voi].join(",")); if (state.voiRemote) p.set("voi_remote", "1"); }
  if (state.maxLevel < 3) p.set("max_level", state.maxLevel);
  if (!state.levelUnknown) p.set("level_unknown", "0");
  if (state.hideDead) p.set("hide_dead", "1");
  if (state.cv) p.set("cv", state.cv);
  if (state.cv && state.minFit) p.set("min_fit", state.minFit);
  if (state.remote) p.set("remote", "1");
  if (state.salary) p.set("salary", "1");
  if (state.days) p.set("days", state.days);
  p.set("sort", state.sort === "fit" && !state.cv ? "newest" : state.sort);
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
    ? `${st.total} ofert w bazie` + (st.variants ? ` (+${st.variants} zwiniętych duplikatów)` : "") +
      ` · ostatnie pobranie ${run ? ago(run.finished) : "—"}` + (st.dead ? ` · ${st.dead} prawdopodobnie nieaktualnych` : "")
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
  // umowy
  const fc = $("#f-contracts"); fc.replaceChildren();
  for (const [k, label] of [...(state.meta.contracts || []), ["none", "brak info"]])
    fc.append(h("button", { class: "chip" + (state.contracts.has(k) ? " on" : ""), dataset: { v: k } }, label));
  // województwa
  const fv = $("#f-voi-list"); fv.replaceChildren();
  const byVoi = st.by_voivodeship || {};
  for (const [k, label] of state.meta.voivodeships || [])
    fv.append(h("label", { class: "toggle" + (state.meta.my_voivodeships.includes(k) ? " mine" : "") },
      h("input", { type: "checkbox", value: k, checked: state.voi.has(k) }), label,
      byVoi[k] ? h("span", { class: "n" }, byVoi[k]) : null));
  syncVoiLabel();
  // profile CV
  const cv = $("#f-cv"); const keep = state.cv;
  cv.replaceChildren(h("option", { value: "" }, "CV: bez dopasowania"),
    h("option", { value: "best" }, "CV: najlepszy z moich profili"),
    ...state.meta.cv_profiles.map((p) => h("option", { value: p.id }, "CV: " + p.name)));
  if (![...cv.options].some((o) => o.value === keep)) state.cv = "";
  cv.value = state.cv;
  $("#f-minfit").disabled = !state.cv;
  // licznik nowych
  const fresh = await api("/api/offers?" + new URLSearchParams({ status: "fresh", limit: 1 }));
  $("#c-fresh").textContent = fresh.total || "";
}

async function loadOffers(append = false) {
  if (!append) { state.offset = 0; state.selected.clear(); }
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
  syncSelection();
}

function fitEl(f) {
  if (!f) return null;
  const cls = f.score >= 70 ? "hi" : f.score >= 45 ? "mid" : "lo";
  const lines = [`Profil: ${f.profile_name}`];
  if (f.matched.length) lines.push("✓ masz: " + f.matched.join(", "));
  if (f.missing.length) lines.push("✗ brakuje: " + f.missing.join(", "));
  if (!f.matched.length && !f.missing.length) lines.push("brak listy technologii – liczone z tytułu i poziomu");
  if (f.level) lines.push("poziom oferty: " + f.level);
  if (f.req_years != null) lines.push(`wymagane doświadczenie: ${f.req_years} lat`);
  return h("div", { class: "fit " + cls, title: lines.join("\n") },
    h("b", {}, `${f.score}%`), " ", h("span", {}, state.cv === "best" ? f.profile_name : "dopasowania"));
}

function offerEl(o) {
  const names = SRC_NAME();
  const isNew = o.status === "new" && (!state.lastSeen || o.first_seen > state.lastSeen);
  const dead = o.alive === "dead";
  const sal = salaryLabel(o);
  const sel = state.selected.has(o.uid);
  const li = h("li", { class: "offer" + (isNew ? " is-new" : "") + (sel ? " sel" : "") +
      (["rejected", "hidden"].includes(o.status) || dead ? " dim" : ""), dataset: { uid: o.uid } });
  const box = h("input", { type: "checkbox", class: "pick", checked: sel, "aria-label": "Zaznacz ofertę", dataset: { act: "pick" } });
  const voi = (o.voivodeships || []).map((v) => VOI()[v] || v);
  const left = h("div", { class: "main" },
    h("a", { class: "title", href: o.url, target: "_blank", rel: "noopener noreferrer" }, o.title),
    h("div", { class: "sub" },
      o.company ? h("span", { class: "company" }, o.company) : null,
      o.company && o.location ? "·" : null,
      o.location ? h("span", { class: "loc", title: o.location }, o.location) : null,
      voi.length ? h("span", { class: "voi", title: "Województwo" }, "(" + voi.join(", ") + ")") : null),
    h("div", { class: "badges" },
      dead ? h("span", { class: "b dead", title: o.alive_note || "" }, "⚠ prawdopodobnie nieaktualna") : null,
      isNew ? h("span", { class: "b new" }, "NOWA") : null,
      STATUS_PL[o.status] && o.status !== "new" ? h("span", { class: "b st" }, STATUS_PL[o.status]) : null,
      h("span", { class: "b src" }, names[o.source] || o.source),
      ...(o.also_on || []).map((d) => h("a", { class: "b src alt", href: d.url, target: "_blank", rel: "noopener noreferrer",
        title: "Ta sama oferta na innym portalu" }, "+ " + (names[d.source] || d.source))),
      o.variants ? h("span", { class: "b", title: "Tyle kopii tego ogłoszenia (np. osobne wpisy dla każdego miasta) zwinięto w tę jedną ofertę" },
        `+${o.variants} wariantów`) : null,
      ...(o.contracts || []).map((c) => h("span", { class: "b ct ct-" + c }, CONTRACT()[c] || c)),
      o.level ? h("span", { class: "b lvl-" + o.level }, { junior: "Junior", mid: "Mid", senior: "Senior" }[o.level]) : null,
      o.remote ? h("span", { class: "b" }, "Zdalnie") : null,
      ...(o.keywords ? o.keywords.split(", ").filter(Boolean).map((k) => h("span", { class: "b kw" }, k)) : []),
      ...(o.tags ? o.tags.split(", ").filter((t) => t && !isContractTag(t) &&
          !(o.keywords || "").toLowerCase().split(", ").includes(t.toLowerCase()))
        .slice(0, 6).map((t) => h("span", { class: "b" }, t)) : [])));
  const right = h("div", { class: "right" },
    fitEl(o.fit),
    sal.main ? h("div", { class: "salary", title: sal.orig || "" }, sal.main) : h("div", { class: "salary none" }, "brak widełek"),
    h("div", { class: "when", title: `Znaleziono: ${new Date(o.first_seen).toLocaleString("pl-PL")}` +
        (o.alive_checked ? `\nSprawdzono aktualność: ${new Date(o.alive_checked).toLocaleString("pl-PL")}` +
          (o.alive === "unknown" ? ` (${o.alive_note || "nie udało się"})` : "") : "") },
      (o.published_at ? "opublikowano " + ago(o.published_at) : "znaleziono " + ago(o.first_seen)) +
        (o.alive === "ok" ? " · ✓ aktualna" : "")),
    h("div", { class: "actions" },
      h("button", { class: "star" + (o.starred ? " on" : ""), title: "Ulubiona", dataset: { act: "star" } }, o.starred ? "★" : "☆"),
      h("button", { class: o.status === "interesting" ? "on" : "", title: "Ciekawa", dataset: { act: "interesting" } }, "👍"),
      h("button", { class: o.status === "applied" ? "on" : "", title: "Aplikowałem", dataset: { act: "applied" } }, "✓ Aplikowałem"),
      h("button", { class: o.status === "rejected" ? "on" : "", title: "Odrzuć (nie dla mnie)", dataset: { act: "rejected" } }, "✕"),
      h("button", { class: o.status === "hidden" ? "on" : "", title: "Ukryj", dataset: { act: "hidden" } }, "⦸"),
      h("button", { title: "Notatka", dataset: { act: "note" } }, "✎")));
  li.append(box, left, right);
  if (o.note) li.append(h("div", { class: "note-line" }, o.note));
  return li;
}
const CONTRACT_TAG = /^(uop|b2b|permanent|mandate_contract|specific-task_contract|internship|umowa .*|kontrakt b2b|zlecenie|o dzieło|staż)$/i;
const isContractTag = (t) => CONTRACT_TAG.test(t.trim());

// --------------------------------------------------------------- akcje na ofertach
function fitsTab(o) {
  if (state.hideDead && o.alive === "dead") return false;
  return {
    all: true, active: !["rejected", "hidden"].includes(o.status), fresh: o.status === "new",
    starred: !!o.starred,
  }[state.status] ?? o.status === state.status;
}

$("#list").addEventListener("click", async (e) => {
  const pick = e.target.closest("input.pick");
  if (pick) return togglePick(pick, e.shiftKey);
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
  if (!fitsTab(o)) {
    li.remove(); state.offers = state.offers.filter((x) => x.uid !== uid); state.total--;
    state.selected.delete(uid);
    $("#result-count").textContent = `${state.total} ofert`;
    toast({ rejected: "Odrzucono", hidden: "Ukryto", applied: "Oznaczono jako aplikowałem", interesting: "Ciekawa", new: "Przywrócono" }[body.status] || "Zapisano");
  } else li.replaceWith(offerEl(o));
  syncSelection();
  loadMeta();
});

// --- zaznaczanie (shift+klik = zakres)
function togglePick(box, shift) {
  const uid = box.closest(".offer").dataset.uid;
  const on = box.checked;
  const uids = state.offers.map((o) => o.uid);
  if (shift && state.lastClicked && uids.includes(state.lastClicked)) {
    const [a, b] = [uids.indexOf(state.lastClicked), uids.indexOf(uid)].sort((x, y) => x - y);
    for (const u of uids.slice(a, b + 1)) on ? state.selected.add(u) : state.selected.delete(u);
  } else on ? state.selected.add(uid) : state.selected.delete(uid);
  state.lastClicked = uid;
  syncSelection();
}
function syncSelection() {
  for (const li of $$("#list .offer")) {
    const on = state.selected.has(li.dataset.uid);
    li.classList.toggle("sel", on);
    const b = li.querySelector("input.pick"); if (b) b.checked = on;
  }
  const n = state.selected.size;
  $("#bulkbar").classList.toggle("hidden", !n);
  $("#bulk-count").textContent = `Zaznaczono: ${n}`;
  const all = $("#sel-all");
  all.checked = n > 0 && n >= state.offers.length;
  all.indeterminate = n > 0 && n < state.offers.length;
}
$("#sel-all").addEventListener("change", (e) => {
  if (e.target.checked) state.offers.forEach((o) => state.selected.add(o.uid)); else state.selected.clear();
  syncSelection();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && state.selected.size && !document.querySelector("dialog[open]")) { state.selected.clear(); syncSelection(); }
});
$("#bulkbar").addEventListener("click", async (e) => {
  const b = e.target.closest("button[data-sel]"); if (!b) return;
  const act = b.dataset.sel, uids = [...state.selected];
  if (act === "clear") { state.selected.clear(); return syncSelection(); }
  if (!uids.length) return;
  if (act === "alive") {
    const r = await api("/api/alive", { method: "POST", body: { uids } });
    if (!r.started) return toast("Trwa już inne zadanie – spróbuj za chwilę");
    showProgress(r); startPolling(); return toast(`Sprawdzam ${uids.length} ofert…`);
  }
  const body = act === "star" ? { starred: 1 } : act === "unstar" ? { starred: 0 } : { status: act };
  if (["rejected", "hidden"].includes(act) && uids.length > 20 &&
      !confirm(`Oznaczyć ${uids.length} zaznaczonych ofert jako „${STATUS_PL[act]}”?`)) return;
  const r = await api("/api/offers/bulk", { method: "POST", body: { ...body, uids } });
  toast(`Zmieniono ${r.updated} ofert`);
  state.selected.clear();
  await refresh();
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

$$("[data-bulk]").forEach((b) => b.addEventListener("click", async () => {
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
function syncTabs() { $$("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.status === state.status)); }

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
chipToggle("#f-contracts", state.contracts);

function bindCheck(id, key, store) {
  const el = $(id); el.checked = state[key];
  el.addEventListener("change", () => { state[key] = el.checked; if (store) localSet(store, el.checked ? "1" : "0"); loadOffers(); });
}
bindCheck("#f-nob2b", "nob2b", "nob2b");
bindCheck("#f-voi-remote", "voiRemote", "voiRemote");
bindCheck("#f-level-unknown", "levelUnknown", "levelUnknown");
bindCheck("#f-hide-dead", "hideDead", "hideDead");
bindCheck("#f-remote", "remote");
bindCheck("#f-salary", "salary");

// województwa
function syncVoiLabel() {
  const names = [...state.voi].map((v) => VOI()[v] || v);
  $("#f-voi-label").textContent = !names.length ? "wszystkie" : names.length <= 2 ? names.join(", ") : `${names.length} wybrane`;
  $("#f-voi").classList.toggle("on", !!names.length);
  localSet("voi", JSON.stringify([...state.voi]));
}
$("#f-voi-list").addEventListener("change", (e) => {
  const c = e.target; if (c.type !== "checkbox") return;
  c.checked ? state.voi.add(c.value) : state.voi.delete(c.value);
  syncVoiLabel(); loadOffers();
});
function setVoi(list) {
  state.voi = new Set(list);
  $$("#f-voi-list input").forEach((c) => (c.checked = state.voi.has(c.value)));
  syncVoiLabel(); loadOffers();
}
$("#f-voi-mine").addEventListener("click", () => setVoi(state.meta?.my_voivodeships || []));
$("#f-voi-none").addEventListener("click", () => setVoi([]));
document.addEventListener("click", (e) => { const d = $("#f-voi"); if (d.open && !d.contains(e.target)) d.open = false; });

// poziom
function syncLevel() { $("#f-level").value = state.maxLevel; $("#f-level-label").textContent = LEVEL_TXT[state.maxLevel]; }
$("#f-level").addEventListener("input", (e) => { state.maxLevel = +e.target.value; syncLevel(); });
$("#f-level").addEventListener("change", () => { localSet("maxLevel", state.maxLevel); loadOffers(); });

// CV
$("#f-cv").addEventListener("change", (e) => {
  state.cv = e.target.value; localSet("cv", state.cv);
  $("#f-minfit").disabled = !state.cv;
  if (state.cv && state.sort === "newest") { state.sort = "fit"; $("#f-sort").value = "fit"; localSet("sort", "fit"); }
  if (!state.cv && state.sort === "fit") { state.sort = "newest"; $("#f-sort").value = "newest"; localSet("sort", "newest"); }
  loadOffers();
});
$("#f-minfit").addEventListener("change", (e) => { state.minFit = +e.target.value; localSet("minFit", state.minFit); loadOffers(); });

let qTimer;
$("#q").addEventListener("input", (e) => { clearTimeout(qTimer); qTimer = setTimeout(() => { state.q = e.target.value.trim(); loadOffers(); }, 250); });
$("#f-days").addEventListener("change", (e) => { state.days = +e.target.value; loadOffers(); });
$("#f-sort").addEventListener("change", (e) => {
  state.sort = e.target.value; localSet("sort", state.sort);
  if (state.sort === "fit" && !state.cv) { state.cv = "best"; $("#f-cv").value = "best"; localSet("cv", "best"); $("#f-minfit").disabled = false; }
  loadOffers();
});
$("#btn-clear").addEventListener("click", () => {
  state.sources.clear(); state.keywords.clear(); state.contracts.clear(); state.voi.clear();
  Object.assign(state, { remote: false, salary: false, days: 0, q: "", nob2b: false, maxLevel: 3, levelUnknown: true, minFit: 0 });
  $("#q").value = ""; $("#f-remote").checked = $("#f-salary").checked = $("#f-nob2b").checked = false;
  $("#f-level-unknown").checked = true; $("#f-days").value = "0"; $("#f-minfit").value = "0";
  for (const [k, v] of [["nob2b", "0"], ["maxLevel", "3"], ["levelUnknown", "1"], ["minFit", "0"]]) localSet(k, v);
  $$("#f-voi-list input").forEach((c) => (c.checked = false)); syncVoiLabel(); syncLevel();
  $$(".chip.on").forEach((c) => c.classList.remove("on"));
  loadOffers();
});
$("#btn-more").addEventListener("click", () => { state.offset += PAGE; loadOffers(true); });
$("#btn-seen").addEventListener("click", async () => {
  await api("/api/seen", { method: "POST" });
  toast("Wszystko oznaczone jako przejrzane"); await refresh();
});

// --------------------------------------------------------------- scrapowanie i aktualność
let poll;
$("#btn-scrape").addEventListener("click", async () => {
  const r = await api("/api/scrape", { method: "POST", body: {} });
  if (!r.started && !r.running) return toast("Nie udało się uruchomić");
  showProgress(r); startPolling();
});
$("#btn-alive").addEventListener("click", async () => {
  const r = await api("/api/alive", { method: "POST", body: {} });
  if (!r.started) return toast(r.running ? "Trwa już pobieranie – aktualność sprawdzi się po nim" : "Nie udało się uruchomić");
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
      const al = s.alive || {};
      const parts = [];
      if (stats.length) parts.push(`${nw} nowych ofert`);
      if (al.checked) parts.push(`sprawdzono ${al.checked}, nieaktualnych ${al.dead}`);
      if (errs.length) parts.push(`problemy: ${errs.join(", ")}`);
      $("#progress-title").textContent = "Gotowe" + (parts.length ? " – " + parts.join(" · ") : "");
      $("#btn-scrape").disabled = $("#btn-alive").disabled = false; $("#btn-stop").classList.add("hidden");
      if (nw && state.status !== "fresh") { state.status = "fresh"; localSet("status", "fresh"); syncTabs(); }
      await refresh();
    }
  }, 1200);
}
function showProgress(s) {
  $("#progress").classList.remove("hidden");
  $("#btn-scrape").disabled = $("#btn-alive").disabled = !!s.running;
  $("#btn-stop").classList.toggle("hidden", !s.running);
  if (s.running) {
    const alive = s.phase === "alive";
    $("#progress-title").textContent = alive ? "Sprawdzam, czy oferty są aktualne…" : s.current ? `Pobieram: ${s.current}` : "Uruchamiam…";
    $("#progress-count").textContent = s.total ? `${s.done}/${s.total} ${alive ? "ofert" : "portali"}` : "";
  } else $("#progress-count").textContent = "";
  $("#bar-fill").style.width = s.total ? `${Math.round((s.done / s.total) * 100)}%` : "4%";
  const log = $("#log"); const atBottom = log.scrollTop + log.clientHeight >= log.scrollHeight - 20;
  log.textContent = (s.log || []).join("\n");
  if (atBottom) log.scrollTop = log.scrollHeight;
}

// --------------------------------------------------------------- ustawienia
let cvDraft = [];
const lines = (txt) => txt.split(/\n|,/).map((x) => x.trim()).filter(Boolean);

function renderCv() {
  const box = $("#s-cv"); box.replaceChildren();
  cvDraft.forEach((p, i) => {
    const upd = (k) => (e) => { p[k] = e.target.value; if (k === "name") renderCvTargets(); };
    box.append(h("fieldset", { class: "cv" },
      h("div", { class: "cv-head" },
        h("input", { type: "text", value: p.name, placeholder: "Nazwa profilu, np. Data Engineer", oninput: upd("name"), "aria-label": "Nazwa profilu" }),
        h("button", { type: "button", class: "link danger", onclick: () => { cvDraft.splice(i, 1); renderCv(); } }, "usuń")),
      h("label", {}, "Stanowiska (jedno w linii – dopasowanie po tytule)",
        h("textarea", { rows: 3, spellcheck: "false", oninput: (e) => (p.roles = lines(e.target.value)) }, (p.roles || []).join("\n"))),
      h("label", {}, "Umiejętności / technologie (jedna w linii lub po przecinku)",
        h("textarea", { rows: 4, spellcheck: "false", "data-cv-skills": i, oninput: (e) => (p.skills = lines(e.target.value)) }, (p.skills || []).join("\n"))),
      h("span", { class: "inline" },
        h("label", {}, "Lata doświadczenia", h("input", { type: "number", min: 0, max: 40, step: 0.5, value: p.years ?? 0,
          oninput: (e) => (p.years = +e.target.value || 0) })),
        h("label", {}, "Twój poziom", h("select", { onchange: (e) => (p.level = e.target.value) },
          ...["junior", "mid", "senior"].map((l) => h("option", { value: l, selected: p.level === l }, l)))))));
  });
  $("#s-cv-add").disabled = cvDraft.length >= 4;
  renderCvTargets();
}
function renderCvTargets() {
  $("#s-cv-target").replaceChildren(...cvDraft.map((p, i) => h("option", { value: i }, "do profilu: " + (p.name || `CV ${i + 1}`))));
}
$("#s-cv-add").addEventListener("click", () => {
  if (cvDraft.length >= 4) return;
  cvDraft.push({ id: "cv" + Date.now().toString(36), name: `CV ${cvDraft.length + 1}`, roles: [], skills: [], years: 0, level: "junior" });
  renderCv();
});
$("#s-cv-extract").addEventListener("click", async () => {
  const i = +$("#s-cv-target").value; const p = cvDraft[i];
  if (!p) return toast("Najpierw dodaj profil");
  const r = await api("/api/cv/extract", { method: "POST", body: { text: $("#s-cv-text").value } });
  const have = new Set((p.skills || []).map((s) => s.toLowerCase()));
  const add = r.skills.filter((s) => !have.has(s.toLowerCase()));
  p.skills = [...(p.skills || []), ...add];
  renderCv();
  toast(add.length ? `Dopisano: ${add.join(", ")}` : "Nie znalazłem nowych umiejętności");
});

$("#btn-settings").addEventListener("click", async () => {
  const cfg = await api("/api/config");
  $("#s-keywords").value = cfg.keywords.join("\n");
  $("#s-exclude").value = (cfg.exclude_keywords || []).join("\n");
  $("#s-pages").value = cfg.max_pages;
  $("#s-location").value = cfg.location || "";
  $("#s-visible").checked = !cfg.headless;
  cvDraft = structuredClone(cfg.cv_profiles || []);
  renderCv();
  const vb = $("#s-voi"); vb.replaceChildren();
  for (const [k, label] of state.meta?.voivodeships || [])
    vb.append(h("label", { class: "toggle" }, h("input", { type: "checkbox", "data-myvoi": k, checked: (cfg.my_voivodeships || []).includes(k) }), label));
  $("#s-alive-after").checked = cfg.alive_check?.after_scrape !== false;
  $("#s-alive-hours").value = cfg.alive_check?.hours ?? 24;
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
  const ln = (id) => $(id).value.split("\n").map((x) => x.trim()).filter(Boolean);
  const sources = {};
  $$("[data-src]").forEach((c) => (sources[c.dataset.src] = { enabled: c.checked }));
  $$("[data-urls]").forEach((t) => (sources[t.dataset.urls].list_urls = t.value.split("\n").map((x) => x.trim()).filter(Boolean)));
  $$("[data-pattern]").forEach((t) => (sources[t.dataset.pattern].link_pattern = t.value.trim()));
  await api("/api/config", { method: "PUT", body: {
    keywords: ln("#s-keywords"), exclude_keywords: ln("#s-exclude"),
    max_pages: +$("#s-pages").value || 2, location: $("#s-location").value.trim(),
    headless: !$("#s-visible").checked, sources,
    cv_profiles: cvDraft,
    my_voivodeships: [...$$("[data-myvoi]")].filter((c) => c.checked).map((c) => c.dataset.myvoi),
    alive_check: { after_scrape: $("#s-alive-after").checked, hours: +$("#s-alive-hours").value || 24 } } });
  toast("Zapisano ustawienia"); await refresh();
});

// --------------------------------------------------------------- start
async function refresh() { await loadMeta(); await loadOffers(); }
(async () => {
  state.sort = localGet("sort", "newest"); $("#f-sort").value = state.sort;
  $("#f-minfit").value = String(state.minFit);
  syncTabs(); syncLevel();
  await refresh();
  const s = await api("/api/scrape/status");
  if (s.running) { showProgress(s); startPolling(); }
})();
