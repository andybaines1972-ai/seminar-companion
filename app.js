(() => {
"use strict";
const SB_URL = "https://hjvwvrudkdpjyxiqiozh.supabase.co";
const SB_KEY = "sb_publishable_4cpcw6cxcgIZr3JK2qAGvg_WvWH0g0_";
const SITE = location.origin + location.pathname;

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const ls = {
  get(k){ try { return localStorage.getItem(k); } catch { return null; } },
  set(k,v){ try { localStorage.setItem(k,v); } catch {} }
};
let sb = null;
try { sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: false } }); } catch {}

function show(view){ ["landing","tutorView","learnerView"].forEach(v => $(v).hidden = v !== view); }
let toastTimer;
function toast(msg){
  const t = $("toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, 5200);
}
async function copy(text){
  try { await navigator.clipboard.writeText(text); toast("Copied"); }
  catch { toast("Copy didn't work here. Select the text and copy it instead."); }
}

/* ---------- text helpers (shared by tutor and learner) ---------- */
const STOP = new Set("about above after again against because before being below between could doesn didn does doing during every first going gonna having into itself just know like little maybe might more most much need other ourselves really right should something still that their them then there these they thing things think this those through today under until very want were what when where which while would your yeah okay also thats youre theyre weve dont cant wont isnt".split(" "));
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function highlight(text, terms){
  let h = esc(text);
  Object.keys(terms || {}).sort((a,b) => b.length - a.length).forEach(t => {
    h = h.replace(new RegExp("(" + reEsc(esc(t)) + ")", "gi"), "<mark>$1</mark>");
  });
  return h;
}
function clusterOf(text, terms){
  const lt = text.toLowerCase();
  const keys = Object.keys(terms || {});
  const hit = keys.find(t => lt.includes(t)) || keys.find(t => t.split(/[\s-]/).some(w => w.length > 4 && lt.includes(w)));
  return hit || lt.replace(/[^a-z\s]/g,"").split(/\s+/).filter(w => w.length > 5 && !STOP.has(w))[0] || "general";
}
function clarify(text, S){
  const lt = text.toLowerCase(), terms = S.terms || {}, said = S.lines || [];
  const keys = Object.keys(terms);
  const term = keys.find(t => lt.includes(t)) || keys.find(t => t.split(/[\s-]/).some(w => w.length > 4 && lt.includes(w)));
  const words = lt.replace(/[^a-z\s-]/g," ").split(/\s+/).filter(w => w.length > 4 && !STOP.has(w));
  const score = l => (term && l[2].toLowerCase().includes(term) ? 5 : 0) + words.filter(w => l[2].toLowerCase().includes(w)).length;
  // highest score wins; on a tie prefer the later line (explanations usually follow the agenda mention)
  const best = said.map((l,i) => [score(l), l, i]).filter(x => x[0] > 0).sort((a,b) => b[0] - a[0] || b[2] - a[2])[0];
  if (!best && !term) return { text: "That hasn't come up yet. I've sent it to your tutor instead.", quote: null, send: true, term: null };
  const def = term && terms[term];
  // no meaning written yet: show where it came up and pass the question to the tutor as well
  return {
    text: def ? `In plain terms: ${def}` : "Here's where that came up. I've also asked your tutor to explain it.",
    quote: best ? `${best[1][0]} · ${best[1][2]}` : null, send: !def, term: term || null
  };
}

/* ---------- transcript import (.vtt / .txt) ---------- */
function parseTranscript(text){
  const out = [];
  for (const b of text.replace(/\r/g,"").split(/\n\n+/)){
    const rows = b.split("\n").filter(Boolean);
    const tIdx = rows.findIndex(r => r.includes("-->"));
    if (tIdx === -1){ if (!/^WEBVTT/.test(b)) rows.forEach(r => out.push(["","",r])); continue; }
    const time = rows[tIdx].split("-->")[0].trim().replace(/\.\d+$/,"").padStart(8,"0");
    let body = rows.slice(tIdx+1).join(" "), who = "";
    const m = body.match(/<v\s+([^>]+)>/); if (m) who = m[1].trim();
    body = body.replace(/<[^>]+>/g,"").trim();
    if (body) out.push([time.slice(-8), who, body]);
  }
  const merged = [];
  for (const l of out){
    const last = merged[merged.length-1];
    if (last && last[1] === l[1] && last[2].length < 140 && !/[.?!]$/.test(last[2])) last[2] += " " + l[2];
    else merged.push([...l]);
  }
  return merged;
}
function buildFromTranscript(lines, name){
  const freq = {};
  lines.forEach(l => l[2].toLowerCase().replace(/[^a-z\s-]/g," ").split(/\s+/).forEach(w => {
    if (w.length > 5 && !STOP.has(w)) freq[w] = (freq[w]||0) + 1; }));
  const top = Object.entries(freq).filter(([,n]) => n > 1).sort((a,b) => b[1]-a[1]).slice(0,10).map(([w]) => w);
  const terms = {}; top.forEach(t => terms[t] = null);
  const score = s => top.reduce((n,t) => n + (s.toLowerCase().includes(t) ? 1 : 0), 0);
  const checkpoints = {}, step = Math.max(5, Math.round(lines.length/8));
  for (let i = step-1; i < lines.length; i += step){
    const win = lines.slice(Math.max(0, i-step+1), i+1).map(l => l[2]);
    const best = win.slice().sort((a,b) => score(b)-score(a) || b.length-a.length)[0];
    checkpoints[i] = best.length > 200 ? best.slice(0,197) + "…" : best;
  }
  const checks = [], half = Math.floor(lines.length/2);
  [[0,half],[half,lines.length]].forEach(([s,e],k) => {
    const items = [], used = new Set();
    for (let i = s; i < e && items.length < 3; i++){
      const txt = lines[i][2]; if (txt.length < 50) continue;
      const t = top.find(t => txt.toLowerCase().includes(t) && !used.has(t)); if (!t) continue;
      used.add(t);
      const others = top.filter(x => x !== t).sort(() => Math.random()-.5).slice(0,3);
      if (others.length < 3) continue;
      const opts = [t, ...others].sort(() => Math.random()-.5);
      const blanked = txt.replace(new RegExp(reEsc(t),"i"),"_____");
      items.push({ q:`Fill the gap: “${blanked.length > 180 ? blanked.slice(0,177)+"…" : blanked}”`, o:opts, a:opts.indexOf(t) });
    }
    if (items.length) checks.push({ upTo: k === 0 ? half-1 : 1e9, items });
  });
  return { topic:name, lines, terms, checkpoints, incoming:[], checks };
}

/* ---------- QR code for the join link (vendor/qrcode.js, MIT) ---------- */
function qrSvg(text){
  if (typeof window.qrcode !== "function") return "";
  const q = window.qrcode(0, "M"); q.addData(text); q.make();
  const n = q.getModuleCount(), m = 4, N = n + m * 2;
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
  return `<svg viewBox="0 0 ${N} ${N}" role="img" aria-label="QR code that opens this session" shape-rendering="crispEdges"><rect width="${N}" height="${N}" fill="#fff"/><path d="${d}" fill="#182341"/></svg>`;
}

/* ---------- presence (who's online) ---------- */
function joinPresence(code, key, role, onCount){
  const ch = sb.channel("presence-" + code, { config: { presence: { key } } });
  ch.on("presence", { event: "sync" }, () => {
    const st = ch.presenceState();
    onCount && onCount(Object.values(st).filter(arr => arr.some(m => m.role === "learner")).length);
  });
  ch.subscribe(s => { if (s === "SUBSCRIBED") ch.track({ role }); });
  return ch;
}

/* ---------- Prepare: key terms and quick checks typed before the session ----------
   Saved in this browser only (never in the shared state, so learners can't see the answers early). */
const PREP_DRAFT = "sc:prep";
const prepKey = () => T ? "sc:prep:" + T.code : PREP_DRAFT;
function loadPrep(key){
  try { const p = JSON.parse(ls.get(key) || "null"); if (p) return { terms: p.terms || "", checks: p.checks || "", summary: p.summary || "" }; } catch {}
  return { terms: "", checks: "", summary: "" };
}
const parseSummary = txt => String(txt).split("\n").map(s => s.trim().replace(/^[-*•]\s*/, "")).filter(Boolean).map(s => s.slice(0,300));
function parseTerms(txt){
  const terms = {}, bad = [];
  String(txt).split("\n").map(s => s.trim()).filter(Boolean).forEach(l => {
    const m = l.match(/^(.{1,40}?)\s*[:–—]\s*(.+)$/) || l.match(/^(.{1,40}?)\s+-\s+(.+)$/);
    if (m) terms[m[1].trim().toLowerCase()] = m[2].trim().slice(0,160); else bad.push(l);
  });
  return { terms, bad };
}
function parseChecks(txt){
  const sets = [], errs = [];
  ("\n" + String(txt).replace(/\r/g,"") + "\n").split(/\n[ \t]*-{3,}[ \t]*(?=\n)/).forEach(chunk => {
    const items = [];
    chunk.split(/\n[ \t]*\n/).map(b => b.trim()).filter(Boolean).forEach(b => {
      const rows = b.split("\n").map(s => s.trim()).filter(Boolean);
      const q = rows[0].replace(/^(q(uestion)?\s*\d*\s*[:.)]|\d+\s*[.)])\s*/i, "");
      const opts = rows.slice(1).filter(r => /^[*\-•]/.test(r));
      const right = opts.filter(r => r.startsWith("*")).length;
      if (opts.length < 2 || right !== 1){ errs.push(`“${q.slice(0,50)}” needs at least two options, with exactly one starting with *.`); return; }
      items.push({ q: q.slice(0,200), o: opts.slice(0,6).map(r => r.replace(/^[*\-•]\s*/, "").slice(0,100)), a: opts.findIndex(r => r.startsWith("*")) });
    });
    if (items.length) sets.push(items);
  });
  return { sets, errs };
}
function prepSummary(p){
  const t = Object.keys(parseTerms(p.terms).terms).length, s = parseChecks(p.checks).sets, qn = s.reduce((n,x) => n + x.length, 0), sp = parseSummary(p.summary).length;
  if (!t && !qn && !sp) return "";
  return `${t} key ${t === 1 ? "term" : "terms"} · ${s.length} quick ${s.length === 1 ? "check" : "checks"} (${qn} ${qn === 1 ? "question" : "questions"})` + (sp ? ` · ${sp} summary ${sp === 1 ? "point" : "points"}` : "");
}
function openPrep(){
  const p = loadPrep(prepKey());
  $("prepTerms").value = p.terms; $("prepChecks").value = p.checks; $("prepSummary").value = p.summary; $("prepMsg").hidden = true;
  const d = $("prepDlg"); if (d.showModal) d.showModal(); else d.setAttribute("open", "");
}
/* demo: fill the boxes from the Week 8 example (terms, both example checks, its summary points) */
$("prepWeek8").onclick = () => {
  const S = window.SAMPLE; if (!S) return;
  $("prepTerms").value = Object.entries(S.terms).map(([t,d]) => `${t}: ${d}`).join("\n");
  $("prepChecks").value = S.checks.map(c => c.items.map(it => [it.q, ...it.o.map((o,k) => (k === it.a ? "* " : "- ") + o)].join("\n")).join("\n\n")).join("\n\n---\n\n");
  $("prepSummary").value = Object.keys(S.checkpoints).sort((a,b) => a - b).map(k => S.checkpoints[k]).join("\n");
  $("prepMsg").hidden = true;
  toast("Filled with the Week 8 example. Check it over, then Save.");
};
$("prepSave").onclick = () => {
  const p = { terms: $("prepTerms").value, checks: $("prepChecks").value, summary: $("prepSummary").value };
  const tt = parseTerms(p.terms), cc = parseChecks(p.checks);
  const errs = [...tt.bad.map(l => `“${l.slice(0,50)}” needs a colon between the term and its meaning.`), ...cc.errs];
  if (errs.length){ $("prepMsg").textContent = errs.slice(0,4).join(" "); $("prepMsg").hidden = false; return; }
  ls.set(prepKey(), JSON.stringify(p));
  if (T) ls.set(PREP_DRAFT, JSON.stringify(p));     // keep a copy for the next session too
  $("prepDlg").close();
  if (T) applyPrep(true); else renderPrepLanding();
  toast("Saved. " + (prepSummary(p) || "Nothing prepared."));
};
$("prepLanding").onclick = openPrep;
$("prepBtn").onclick = openPrep;
function renderPrepLanding(){
  const s = prepSummary(loadPrep(PREP_DRAFT));
  $("prepLandingCount").textContent = s ? "Ready: " + s + ". They'll load when you start." : "Do this before you teach, so nothing needs typing mid-session.";
}
renderPrepLanding();

/* ---------- Simple mode (default): less for the tutor to watch while teaching ---------- */
let SIMPLE = ls.get("sc:simple") !== "0";
function applySimple(){ $("tutorView").classList.toggle("simple", SIMPLE); $("simpleSw").checked = SIMPLE; }
applySimple();
$("simpleSw").onchange = e => {
  SIMPLE = e.target.checked; ls.set("sc:simple", SIMPLE ? "1" : "0"); applySimple();
  if (T){
    if (SIMPLE && T.suggest){ addAutoPoint(T.suggest); T.suggest = null; push(); }
    if (SIMPLE && !$("watchdog").hidden && T.micOn && T.status === "live") hideWatchdog();
    renderTutor();
  }
  toast(SIMPLE ? "Simple mode: one line of echo, summary points added for you." : "Full console: whole echo, you choose each summary point.");
};

/* ---------- what the tutor reads out at the start ---------- */
const SAY = "Quick note before we start: the live captions are made by my browser's speech service (Microsoft or Google), but this app doesn't record or keep any audio. You don't need to sign in, your questions can be anonymous, and the session is deleted automatically, normally within a day. If I save the session notes, anonymous questions stay anonymous.";
$("sayText").textContent = "“" + SAY + "”";

/* =========================================================
   LANDING
   ========================================================= */
function landingMsg(id, msg){ const el = $(id); el.textContent = msg; el.hidden = !msg; }
$("startBtn").onclick = async () => {
  landingMsg("startMsg", "");
  if (!sb) return landingMsg("startMsg", "Couldn't reach the session service. Check your connection and reload the page.");
  const title = $("titleIn").value.trim() || "Live session";
  $("startBtn").disabled = true;
  const { data, error } = await sb.rpc("create_session", { p_title: title });
  $("startBtn").disabled = false;
  if (error || !data || !data.length) return landingMsg("startMsg", "The session didn't start: " + (error ? error.message : "no reply") + ". Try again in a moment.");
  const r = data[0];
  ls.set("sc:tutor:" + r.code, JSON.stringify({ id: r.session_id, secret: r.secret, title }));
  const draft = ls.get(PREP_DRAFT); if (draft) ls.set("sc:prep:" + r.code, draft);
  history.replaceState(null, "", "?tutor=" + r.code);
  startTutor({ code: r.code, id: r.session_id, secret: r.secret, title });
};
$("joinForm").addEventListener("submit", e => { e.preventDefault(); joinSession($("codeIn").value); });

/* =========================================================
   TUTOR
   ========================================================= */
let T = null, SRC = null;

function startTutor(s){
  T = { ...s, src: null, lines: [], i: 0, timer: null, summary: [], terms: {}, room: null, check: null, lastSeq: 0,
        status: "ready", questions: [], answers: [], checkLog: [], pretend: true, mic: null, micOn: false, micStart: 0, interim: "", sumJump: false, feedId: Date.now(),
        suggest: null, sugFrom: 0, lastHeard: 0, peak: 0, fb: null, autoPts: new Set(), hold: false, prepSets: [], prepUsed: new Set() };
  show("tutorView");
  try { RP = { ...READ_DEFAULT, ...JSON.parse(ls.get("sc:read:tutor") || "{}") }; } catch { RP = { ...READ_DEFAULT }; }
  applyRead();
  $("tTitle").textContent = T.title;
  const joinUrl = SITE + "?join=" + T.code, joinShort = joinUrl.replace(/^https?:\/\//,"");
  $("codeBig").textContent = T.code;
  $("joinLink").textContent = joinShort;
  $("learnerLink").href = joinUrl;
  $("qrSmall").innerHTML = qrSvg(joinUrl);
  $("qrHuge").innerHTML = qrSvg(joinUrl);
  $("codeHuge").textContent = T.code;
  $("linkHuge").textContent = joinShort;
  joinPresence(T.code, "tutor", "tutor", n => { T.peak = Math.max(T.peak, n); $("online").textContent = n + (n === 1 ? " learner" : " learners") + " connected"; });
  sb.channel("tutor-" + T.id)
    .on("postgres_changes", { event: "*", schema: "public", table: "questions", filter: "session_id=eq." + T.id }, p => {
      if (p.eventType === "INSERT") T.questions.push(p.new);
      else if (p.eventType === "UPDATE"){ const k = T.questions.findIndex(q => q.id === p.new.id); if (k > -1) T.questions[k] = p.new; }
      renderQueue();
    })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "answers", filter: "session_id=eq." + T.id }, p => {
      if (T.check && p.new.check_seq === T.check.seq){ T.answers.push(p.new); renderTutorCheck(); }
    })
    .subscribe();
  sb.from("questions").select("*").eq("session_id", T.id).order("id").then(({ data }) => { T.questions = data || []; renderQueue(); });
  // restore state after a refresh
  sb.from("sessions").select("state").eq("id", T.id).maybeSingle().then(({ data }) => {
    const st = data && data.state;
    if (st && st.lines){
      if (st.feed) T.feedId = st.feed;
      T.offset = st.base || 0;
      Object.assign(T, { lines: st.lines || [], summary: st.summary || [], terms: st.terms || {}, room: st.room || null,
                         check: st.check || null, fb: st.feedback || null, status: st.status === "live" ? "paused" : (st.status || "ready") });
      T.lastSeq = T.check ? T.check.seq : 0;
      if (T.check) sb.from("answers").select("*").eq("session_id", T.id).eq("check_seq", T.check.seq).then(({ data }) => { T.answers = data || []; renderTutorCheck(); });
    }
    applyPrep(true);
  });
  applyPrep(false);
}

/* load the prepared terms (merged into the session) and quick checks (kept on this computer) */
function applyPrep(withSummary){
  const p = loadPrep(prepKey());
  Object.assign(T.terms, parseTerms(p.terms).terms);
  // prepared summary points go in once each (only after the saved state has loaded, so a refresh can't lose or double them)
  if (withSummary){
    let done; try { done = new Set(JSON.parse(ls.get("sc:prepsum:" + T.code) || "[]")); } catch { done = new Set(); }
    parseSummary(p.summary).forEach(s => { if (!done.has(s) && !T.summary.includes(s)){ T.summary.push(s); } done.add(s); });
    ls.set("sc:prepsum:" + T.code, JSON.stringify([...done]));
  }
  T.prepSets = parseChecks(p.checks).sets;
  try { T.prepUsed = new Set(JSON.parse(ls.get("sc:prepused:" + T.code) || "[]")); } catch { T.prepUsed = new Set(); }
  $("prepCount").textContent = prepSummary(p) ? "Loaded: " + prepSummary(p) : "Nothing prepared yet. Best done before you teach.";
  renderTutor();
  // never publish before the saved state has been read back, or a refresh would overwrite it with an empty session
  if (withSummary) push();
}
function addAutoPoint(text){
  if (T.summary.includes(text)) return;
  T.summary.push(text); T.autoPts.add(text); T.sumJump = true;
}

/* publish shared state, at most every 700 ms */
let pushTimer = null, pushAgain = false;
function push(){
  if (!T) return;
  if (pushTimer){ pushAgain = true; return; }
  send();
  pushTimer = setTimeout(() => { pushTimer = null; if (pushAgain){ pushAgain = false; push(); } }, 700);
}
async function send(){
  // send the last 200 lines with their starting index, so learners can stitch together the full transcript
  // T.offset = how many earlier lines were dropped (only after a tutor refresh)
  const keepFrom = Math.max(0, T.lines.length - 200), base = (T.offset || 0) + keepFrom;
  const state = { title: T.title, status: T.status, feed: T.feedId, base, lines: T.lines.slice(keepFrom).map(l => l[3] ? [l[0], l[1], "", 1] : l), summary: T.summary, terms: T.terms, room: T.room, check: T.check, feedback: T.fb };
  const { error } = await sb.rpc("tutor_set_state", { p_session: T.id, p_secret: T.secret, p_state: state });
  $("sync").textContent = error ? "Not synced: " + error.message : "Synced with learners";
  $("sync").classList.toggle("bad", !!error);
}

/* ---- feeds ---- */
function addLine(line, srcTerms){
  T.lines.push(line);
  const lt = line[2].toLowerCase();
  Object.keys(srcTerms || {}).forEach(t => { if (lt.includes(t) && !(t in T.terms)) T.terms[t] = srcTerms[t]; });
  if (T.src !== "example") maybeSuggest();     // the example has its own summary points
}
/* Suggested summary point: every 6 new lines, pick the line that best reflects the session's recurring words.
   No AI: it picks an existing line. Full console: nothing reaches learners until the tutor clicks Add.
   Simple mode: it goes straight into the summary, marked "auto", and the tutor can remove it with ×. */
function maybeSuggest(){
  if (T.suggest || T.lines.length - T.sugFrom < 6) return;
  const all = T.lines.filter(l => !l[3]);
  const freq = {};
  all.forEach(l => l[2].toLowerCase().replace(/[^a-z\s-]/g," ").split(/\s+/).forEach(w => { if (w.length > 5 && !STOP.has(w)) freq[w] = (freq[w] || 0) + 1; }));
  const win = T.lines.slice(T.sugFrom).filter(l => !l[3] && l[2].length >= 40 && !T.summary.includes(l[2]));
  T.sugFrom = T.lines.length;
  if (!win.length) return;
  const score = s => { const ws = [...new Set(s.toLowerCase().replace(/[^a-z\s-]/g," ").split(/\s+/).filter(w => w.length > 5 && !STOP.has(w)))];
    return ws.reduce((n, w) => n + Math.min(freq[w] || 0, 4), 0) / Math.max(1, Math.sqrt(s.length / 60)); };
  const best = win.slice().sort((a,b) => score(b[2]) - score(a[2]))[0];
  if (score(best[2]) > 0){ if (SIMPLE) addAutoPoint(best[2]); else T.suggest = best[2]; }
}
function useSource(src, kind){
  stopFeed(false);
  SRC = src; T.src = kind; T.i = 0; T.feedId = Date.now(); T.offset = 0;
  T.lines = []; T.summary = []; T.terms = { ...parseTerms(loadPrep(prepKey()).terms).terms }; T.room = null; T.check = null; T.answers = [];
  playFeed();
}
function tick(){
  if (!SRC || T.i >= SRC.lines.length){ stopFeed(true); return; }
  const i = T.i, l = SRC.lines[i];
  addLine(l, SRC.terms);
  if (SRC.checkpoints[i]){ T.summary.push(SRC.checkpoints[i]); T.sumJump = true; }
  if (T.pretend && T.src === "example"){
    SRC.incoming.filter(q => q.at === i).forEach(q => insertQuestion(q.text, "Example learner", q.cluster));
    (SRC.clarifies || []).filter(c => c[0] === i).forEach(c => insertQuestion(c[1], "clarify", CL));
  }
  T.i++;
  renderTutor(); push();
}
function playFeed(){
  if (!SRC) return;
  if (T.i >= SRC.lines.length){ useSource(SRC, T.src); return; }
  T.status = "live";
  clearInterval(T.timer);
  tick();
  T.timer = setInterval(tick, +$("speed").value);
  renderTutor();
}
function stopFeed(ended){
  clearInterval(T.timer); T.timer = null;
  if (T.micOn){ T.micOn = false; try { T.mic.stop(); } catch {} }
  T.interim = ""; T.hold = false;
  if (T.status === "live") T.status = ended ? "ended" : "paused";
  renderTutor(); push();
}
function elapsed(){
  const s = Math.floor((Date.now() - T.micStart) / 1000);
  return [s/3600, s%3600/60, s%60].map(n => String(Math.floor(n)).padStart(2,"0")).join(":");
}
function startMic(){
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR){ toast("This browser has no live captions. Open the tutor view in Edge or Chrome."); return; }
  if (T.src !== "mic"){ stopFeed(false); SRC = null; T.src = "mic"; T.micStart = Date.now(); }
  const r = new SR();
  r.lang = "en-GB"; r.continuous = true; r.interimResults = true;
  T.lastHeard = Date.now(); hideWatchdog();
  r.onresult = e => {
    T.lastHeard = Date.now(); if (!$("watchdog").hidden) hideWatchdog();
    let interim = "";
    for (let k = e.resultIndex; k < e.results.length; k++){
      const res = e.results[k];
      if (res.isFinal){
        let txt = res[0].transcript.trim();
        const cmd = voiceCmd(txt);
        if (cmd === "off"){ if (!T.hold){ setHold(true); toast("Captions off. Say \"captions on\" to carry on."); } continue; }
        if (cmd === "on" && T.hold){ setHold(false); toast("Captions back on"); continue; }
        if (T.hold) continue;                       // an aside: never shown or kept
        if (txt){
          txt = txt[0].toUpperCase() + txt.slice(1); if (!/[.?!]$/.test(txt)) txt += ".";
          const before = T.summary.length;
          addLine([elapsed(), "Tutor", txt], {}); push();
          if (T.summary.length !== before) renderSummary();
          else if (T.suggest && !$("suggest").children.length) renderSummary();
        }
      } else if (!T.hold) interim += res[0].transcript;
    }
    T.interim = interim; renderTranscript();
  };
  r.onerror = e => {
    if (e.error === "not-allowed" || e.error === "service-not-allowed"){
      T.micOn = false; T.status = "paused"; renderTutor(); push();
      toast("The microphone was blocked. Allow it from the address bar, and use Edge or Chrome rather than the Teams app.");
    } else if (e.error === "audio-capture") showWatchdog("The microphone isn't sending sound. Check it's plugged in and not muted.");
    else if (e.error === "network") showWatchdog("The connection to the speech service dropped.");
  };
  // the browser ends recognition after silence or a blip; restart it while captions are meant to be on
  r.onend = () => { if (T.micOn && T.mic === r) { try { r.start(); } catch { showWatchdog("The browser stopped listening."); } } };
  T.mic = r; T.micOn = true; T.status = T.hold ? "paused" : "live";
  try { r.start(); } catch {}
  renderTutor(); push();
}

/* ---- hands-free pause: say "captions off" before an aside, "captions on" after ----
   Only short utterances count, so talking about captions mid-sentence doesn't trigger it. */
function voiceCmd(t){
  const s = String(t).toLowerCase().replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim();
  if (!s || s.split(" ").length > 12) return null;
  if (/\bcaptions? (are )?(off|pause|paused|stop)\b|\bcaption s off\b|\b(pause|stop|turn off) (the )?captions?\b/.test(s)) return "off";
  if (/\bcaptions? (are )?(on|back|resume|start)\b|\bcaption s on\b|\b(resume|restart|start|turn on) (the )?captions?\b/.test(s)) return "on";
  return null;
}
function setHold(on){
  T.hold = on; T.interim = "";
  if (T.micOn) T.status = on ? "paused" : "live";
  renderTutor(); push();
}
function restartMic(){
  const old = T.mic; T.micOn = false; T.mic = null;
  try { old && old.abort(); } catch {}
  startMic();
}

/* ---- caption watchdog ----
   Full console: warn the tutor when nothing has been heard for a minute.
   Simple mode: quietly restart the speech service instead; only real faults (mic, network) show the bar. */
function showWatchdog(msg){ $("wdMsg").textContent = msg; $("watchdog").hidden = false; }
function hideWatchdog(){ $("watchdog").hidden = true; }
setInterval(() => {
  if (!T || !T.micOn){ if (!$("watchdog").hidden) hideWatchdog(); return; }
  if (Date.now() - T.lastHeard <= 60000) return;
  if (SIMPLE){ T.lastHeard = Date.now(); restartMic(); }
  else if ($("watchdog").hidden) showWatchdog("No speech has been heard for over a minute.");
}, 5000);
$("wdRestart").onclick = () => { T.hold = false; restartMic(); toast("Captions restarted"); };
$("wdDismiss").onclick = () => { T.lastHeard = Date.now(); hideWatchdog(); };

$("micBtn").onclick = () => { if (T.micOn) stopFeed(false); else { T.hold = false; startMic(); } };
$("pauseBtn").onclick = () => {
  if (T.micOn && T.hold){ setHold(false); toast("Captions back on"); }
  else if (T.micOn){ stopFeed(false); toast("Captions paused. Learners see \"Captions paused\" until you resume."); }
  else { T.hold = false; startMic(); toast("Captions back on"); }
};
$("sayDone").onclick = () => { ls.set("sc:said:" + T.code, "1"); $("sayThis").hidden = true; };
$("sayCopy").onclick = () => copy(SAY);
$("exampleBtn").onclick = () => {
  if (T.src === "example" && SRC){ if (T.timer) stopFeed(false); else playFeed(); return; }
  useSource(window.SAMPLE, "example");
};
$("upload").addEventListener("change", e => {
  const f = e.target.files[0]; if (!f) return;
  const rd = new FileReader();
  rd.onload = () => {
    const lines = parseTranscript(String(rd.result));
    if (lines.length < 3){ toast("That file has no readable transcript lines. Download the .vtt from the meeting Recap and try again."); return; }
    useSource(buildFromTranscript(lines, f.name.replace(/\.[^.]+$/,"")), "file");
  };
  rd.readAsText(f); e.target.value = "";
});
$("speed").onchange = () => { if (T.timer){ clearInterval(T.timer); T.timer = setInterval(tick, +$("speed").value); } };
$("pretend").onchange = e => { T.pretend = e.target.checked; };
/* End needs two clicks within 3 seconds; once ended, the same button reopens the session */
let endTimer = null;
function renderEndBtn(){
  const b = $("endBtn"), ended = T.status === "ended", confirming = b.dataset.confirm === "1";
  b.className = "btn " + (ended ? "reopen" : "danger" + (confirming ? " confirm" : ""));
  b.textContent = ended ? "Reopen session" : confirming ? "Click again to end" : "End session";
}
$("endBtn").onclick = () => {
  const b = $("endBtn");
  if (T.status === "ended"){
    T.status = "ready"; renderTutor(); push();
    toast("Session reopened with the same code. Start your microphone or a feed when you're ready.");
    return;
  }
  if (b.dataset.confirm !== "1"){
    b.dataset.confirm = "1"; renderEndBtn();
    clearTimeout(endTimer); endTimer = setTimeout(() => { b.dataset.confirm = ""; renderEndBtn(); }, 3000);
    return;
  }
  clearTimeout(endTimer); b.dataset.confirm = "";
  stopFeed(true); T.status = "ended"; renderTutor(); push();
  toast("Session ended. Learners see \"Session ended\". Press Reopen session if you need it again.");
};
$("copyLink").onclick = () => copy(SITE + "?join=" + T.code);
$("qrShow").onclick = () => { const d = $("qrDlg"); if (d.showModal) d.showModal(); else d.setAttribute("open", ""); };
$("qrDlg").addEventListener("click", e => { if (e.target === $("qrDlg")) $("qrDlg").close(); });
$("clearRoom").onclick = () => { T.room = null; renderTutor(); push(); };

/* ---- questions ---- */
async function insertQuestion(text, who, cluster){
  const { error } = await sb.from("questions").insert({ session_id: T ? T.id : L.id, text: text.slice(0,400), who: who.slice(0,40), cluster: (cluster || "general").slice(0,60) });
  return !error;
}
function setStatus(ids, status){
  sb.rpc("tutor_set_question_status", { p_session: T.id, p_secret: T.secret, p_ids: ids, p_status: status })
    .then(({ error }) => { if (error) toast("Couldn't update that question: " + error.message); });
}
const FB = "feedback";                          // feedback answers travel as question rows with this cluster
const CL = "clarify-log";                       // one row per Clarify tap: text = the term asked about
const realQuestions = () => T.questions.filter(q => q.cluster !== FB && q.cluster !== CL);
/* terms learners asked to clarify, most-asked first: [[term, count], …] */
function clarifyCounts(){
  const c = {};
  T.questions.filter(q => q.cluster === CL).forEach(q => { const k = q.text.toLowerCase(); c[k] = (c[k] || 0) + 1; });
  return Object.entries(c).sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
function renderCloud(){
  const list = clarifyCounts(), box = $("cloud");
  box.hidden = !list.length;
  if (!list.length) return;
  const max = list[0][1];
  T.cloudDone = T.cloudDone || new Set();
  box.innerHTML = `<div class="cloudHead"><b>Asked to clarify</b><span class="note">Bigger = more learners. Click one to go over it with the room.</span></div><div class="bubbles">`
    + list.slice(0, 12).map(([t, n]) => {
        const size = (0.78 + 0.62 * (max > 1 ? (n - 1) / (max - 1) : 0)).toFixed(2);
        return `<button type="button" class="bubble ${T.cloudDone.has(t) ? "done" : ""}" data-cloud="${esc(t)}" style="font-size:${size}rem" title="${n} ${n === 1 ? "learner" : "learners"} asked${T.terms[t] ? ": " + esc(T.terms[t]) : ""}">${esc(t)} <span class="n">${n}</span></button>`;
      }).join("") + `</div>`;
  box.querySelectorAll("[data-cloud]").forEach(b => b.onclick = () => {
    const t = b.dataset.cloud, n = (list.find(x => x[0] === t) || [, 1])[1];
    T.room = { text: `Let's go over “${t}”` + (T.terms[t] ? `: ${T.terms[t]}` : "."), n, cluster: t };
    T.cloudDone.add(t); renderTutor(); push();
    toast(`“${t}” is on learners' screens. Clear it from the side panel when you've covered it.`);
  });
}
function feedbackRows(){
  return T.questions.filter(q => q.cluster === FB && T.fb && q.who === "fb" + T.fb.seq)
    .map(q => { try { return JSON.parse(q.text); } catch { return null; } }).filter(Boolean);
}
const FB_Q = [
  ["Did this help you follow the session?", ["Yes, a lot", "A bit", "Not really"]],
  ["Did you ask anything here that you wouldn't have asked out loud?", ["Yes", "No", "I didn't ask anything"]]
];
function feedbackSummary(){
  const rows = feedbackRows();
  return { n: rows.length,
    counts: FB_Q.map((_, qi) => FB_Q[qi][1].map((__, oi) => rows.filter(r => r.a && r.a[qi] === oi).length)),
    comments: rows.map(r => (r.c || "").trim()).filter(Boolean) };
}
function groups(){
  const g = {};
  realQuestions().forEach(q => { const k = q.status + "|" + q.cluster; (g[k] = g[k] || { cluster: q.cluster, status: q.status, items: [] }).items.push(q); });
  return Object.values(g);
}

/* ---- quick checks ---- */
function exampleCheck(){
  if (!SRC || !SRC.checks || !SRC.checks.length || T.i < 3) return null;
  const reached = T.i - 1;
  return SRC.checks.find(c => reached <= c.upTo) || SRC.checks[SRC.checks.length-1];
}
function releaseCheck(items){
  const seq = ++T.lastSeq;
  T.check = { seq, items }; T.answers = [];
  renderTutor(); push();
  if (T.pretend && T.src === "example"){
    for (let s = 1; s <= 9; s++){
      setTimeout(() => {
        if (!T.check || T.check.seq !== seq) return;
        const rows = items.map((it,qi) => ({ session_id: T.id, check_seq: seq, q_index: qi,
          option: Math.random() < .7 ? it.a : Math.floor(Math.random() * it.o.length), learner: "example-" + s }));
        sb.from("answers").insert(rows).then(() => {});
      }, 900 + Math.random() * 6000);
    }
  }
}
function ownCheckForm(){
  return `<form id="ownForm" class="ownForm">
    <label for="ownQ">Question</label><input id="ownQ" required maxlength="200" placeholder="e.g. Which model did we look at beyond SAMR?">
    ${[0,1,2,3].map(k => `<div class="optRow"><input type="radio" name="ownA" id="ownA${k}" value="${k}" ${k===0?"checked":""} aria-label="Option ${k+1} is correct"><input id="ownO${k}" maxlength="100" placeholder="Option ${k+1}${k<2?"":" (optional)"}" ${k<2?"required":""}></div>`).join("")}
    <span class="note">Tick the correct answer.</span>
    <div class="actions"><button class="btn signal" type="submit">Release this question</button><button class="btn" type="button" id="ownCancel">Cancel</button></div>
  </form>`;
}

/* ---- render (tutor) ---- */
function renderTutor(){
  const live = T.status === "live";
  $("tStatus").textContent = { ready: "Ready", live: "Live", paused: T.src === "mic" ? "Captions paused" : "Paused", ended: "Ended" }[T.status];
  $("tStatusWrap").classList.toggle("playing", live);
  $("pauseBtn").hidden = T.src !== "mic" || T.status === "ended";
  const capsOn = T.micOn && !T.hold;
  $("pauseBtn").textContent = capsOn ? "Pause captions" : "Resume captions";
  $("pauseBtn").classList.toggle("paused", !capsOn);
  $("capDot").hidden = !(T.micOn && T.src === "mic");
  $("capDot").textContent = T.hold ? "Aside: nothing is captioned. Say \"captions on\" to carry on." : "Say \"captions off\" for an aside";
  $("sayThis").hidden = T.status === "ended" || !!ls.get("sc:said:" + T.code);   // stays up (mic on too) until Done
  $("micBtn").textContent = T.micOn ? "Stop microphone" : "Use my microphone";
  $("micBtn").classList.toggle("primary", !T.micOn);
  $("exampleBtn").textContent = T.src === "example" && SRC ? (T.timer ? "Pause example" : (T.i >= SRC.lines.length ? "Replay example" : "Resume example")) : "Play Week 8 example";
  $("pretendRow").hidden = T.src !== "example";
  $("speedRow").hidden = !(T.src === "example" || T.src === "file");
  $("roomNow").innerHTML = T.room ? `<span>${esc(T.room.text)}</span>` : `<span class="note">Nothing yet. Use "Put to the room" in the queue.</span>`;
  $("roomNow").classList.toggle("on", !!T.room);
  $("clearRoom").hidden = !T.room;
  $("progress").style.width = SRC ? (100 * T.i / SRC.lines.length) + "%" : (T.micOn ? "100%" : "0%");
  $("feedName").textContent = T.src === "mic" ? "Your microphone" : T.src === "example" ? "Week 8 example" : T.src === "file" ? "Loaded transcript" : "No feed yet";
  renderEndBtn();

  renderTranscript();
  renderSummary();
  renderFeedbackTutor();
  renderQueue();
  renderTutorCheck();
}
/* summary, key terms and the suggestion box (redrawn on their own as new lines arrive) */
function renderSummary(){
  const sum = $("summary");
  sum.innerHTML = T.summary.length ? T.summary.map((s,k) => `<li>${T.autoPts.has(s) ? `<span class="auto" title="Added automatically. Press × to remove it.">auto</span>` : ""}<span>${esc(s)}</span><button class="x" data-unpin="${k}" aria-label="Remove this point">×</button></li>`).join("")
    : `<li class="note bare">${SIMPLE ? "Points are added here as you teach. Press × on any you don't want." : "Points appear here. Pin any line from the live echo to add it."}</li>`;
  sum.querySelectorAll("[data-unpin]").forEach(b => b.onclick = () => { T.autoPts.delete(T.summary[+b.dataset.unpin]); T.summary.splice(+b.dataset.unpin, 1); renderSummary(); push(); });
  $("sumCount").textContent = T.summary.length + (T.summary.length === 1 ? " point" : " points");
  const tk = Object.keys(T.terms);
  $("terms").innerHTML = tk.map(t => T.terms[t]
      ? `<span class="chip" title="${esc(T.terms[t])}">${esc(t)}</span>`
      : `<button type="button" class="chip nodef" data-term="${esc(t)}" title="Add a meaning for this term">${esc(t)} +</button>`).join("")
    || `<span class="note">None yet. Add one below.</span>`;
  $("terms").querySelectorAll("[data-term]").forEach(b => b.onclick = () => { $("termIn").value = b.dataset.term; $("defIn").focus(); });
  $("suggest").innerHTML = T.suggest ? `<div class="suggest"><span><b>Suggested point:</b> ${esc(T.suggest)}</span>
      <span class="actions"><button class="btn primary" id="sugAdd">Add to summary</button><button class="btn" id="sugSkip">Skip</button></span></div>` : "";
  if (T.suggest){
    $("sugAdd").onclick = () => { T.summary.push(T.suggest); T.suggest = null; T.sumJump = true; renderSummary(); push(); toast("Added to the summary"); };
    $("sugSkip").onclick = () => { T.suggest = null; renderSummary(); };
  }
  if (T.sumJump){ T.sumJump = false; const ss = $("sumScroll"); ss.scrollTop = ss.scrollHeight; }
}
function renderTranscript(){
  const tr = $("transcript");
  const nearBottom = tr.scrollHeight - tr.scrollTop - tr.clientHeight < 80;
  tr.innerHTML = (T.lines.length ? T.lines.map((l,k) => l[3]
    ? `<div class="line removed"><span class="mono">${esc((l[0]||"").slice(-5))}</span>
      <div>Removed from learners' screens: “${esc(l[2].length > 60 ? l[2].slice(0,57) + "…" : l[2])}”</div>
      <span class="lineBtns"><button class="pin" data-restore="${k}" title="Show this line to learners again">Undo</button></span></div>`
    : `<div class="line ${k === T.lines.length-1 ? "latest" : ""}">
      <span class="mono">${esc((l[0]||"").slice(-5))}</span>
      <div>${l[1] ? `<span class="who">${esc(l[1])}</span>` : ""}${highlight(l[2], T.terms)}</div>
      <span class="lineBtns"><button class="pin" data-pin="${k}" title="Add this line to the summary">Pin</button><button class="pin rm" data-rm="${k}" title="Remove this line from learners' screens" aria-label="Remove this line from learners' screens">×</button></span></div>`).join("")
    : `<div class="empty">Start your microphone, play the Week 8 example, or load a Teams transcript. What's said appears here and on learners' screens.</div>`)
    + (T.interim ? `<div class="line interim"><span class="mono">…</span><div>${esc(T.interim)}</div></div>` : "");
  tr.querySelectorAll("[data-pin]").forEach(b => b.onclick = () => {
    const l = T.lines[+b.dataset.pin]; T.summary.push(l[2]); T.sumJump = true; renderTutor(); push(); toast("Pinned to the summary");
  });
  // remove keeps the text on the tutor's side (for Undo) but sends learners an empty, flagged line
  tr.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => {
    const k = +b.dataset.rm; T.lines[k] = [T.lines[k][0], T.lines[k][1], T.lines[k][2], 1];
    renderTranscript(); push(); toast("Removed from learners' screens");
  });
  tr.querySelectorAll("[data-restore]").forEach(b => b.onclick = () => {
    const k = +b.dataset.restore; T.lines[k] = T.lines[k].slice(0,3);
    renderTranscript(); push(); toast("Line restored for learners");
  });
  if (nearBottom) tr.scrollTop = tr.scrollHeight;
}
function renderFeedbackTutor(){
  $("fbBtn").textContent = T.fb && T.fb.open ? "Close feedback" : (T.fb ? "Ask for feedback again" : "Ask learners for feedback");
  $("fbBtn").classList.toggle("signal", !!(T.fb && T.fb.open));
  if (!T.fb){ $("fbSummary").textContent = "Three quick questions at the end of the session. Answers are anonymous."; return; }
  const s = feedbackSummary();
  $("fbSummary").textContent = s.n
    ? `${s.n} ${s.n === 1 ? "response" : "responses"} · helped them follow: ${s.counts[0][0]} a lot, ${s.counts[0][1]} a bit, ${s.counts[0][2]} not really · asked something they wouldn't out loud: ${s.counts[1][0]}${s.comments.length ? " · " + s.comments.length + (s.comments.length === 1 ? " comment" : " comments") + " (in the notes)" : ""}`
    : (T.fb.open ? "Waiting for responses… Learners see the questions at the top of their panel." : "No responses.");
}
$("fbBtn").onclick = () => {
  if (T.fb && T.fb.open){ T.fb = { ...T.fb, open: false }; toast("Feedback closed. Results are in the session notes."); }
  else { T.fb = { seq: (T.fb ? T.fb.seq : 0) + 1, open: true }; toast("Feedback questions sent to learners"); }
  renderTutor(); push();
};
$("termForm").addEventListener("submit", e => {
  e.preventDefault();
  const term = $("termIn").value.trim().toLowerCase(), def = $("defIn").value.trim();
  if (!term){ toast("Type the term first."); $("termIn").focus(); return; }
  if (!def){ toast("Add a short plain-English meaning, so Clarify can explain it."); $("defIn").focus(); return; }
  T.terms[term] = def; $("termIn").value = ""; $("defIn").value = "";
  renderTutor(); push(); toast("Key term added. Learners can now clarify it.");
});
function renderQueue(){
  if (!T) return;
  renderFeedbackTutor();
  renderCloud();
  const all = groups();
  const waiting = all.filter(g => g.status === "waiting").sort((a,b) => b.items.length - a.items.length);
  const handled = all.filter(g => g.status !== "waiting").slice(-6).reverse();
  $("qCount").textContent = waiting.length + " waiting";
  const q = $("queue");
  q.innerHTML = (waiting.length || handled.length) ? [...waiting, ...handled].map((g,k) => `
    <div class="q ${g.status === "waiting" && k === 0 ? "lead" : ""} ${g.status !== "waiting" ? "done" : ""}">
      <header><span class="chip">${esc(g.cluster)}</span><span class="count">${g.items.length}× asked</span></header>
      <p>${esc(g.items[0].text)}</p>
      ${g.items.length > 1 ? `<span class="from">Also: ${g.items.slice(1).map(x => "“" + esc(x.text) + "”").join(" · ")}</span>` : ""}
      <span class="from">${esc([...new Set(g.items.map(x => x.who))].join(", "))}</span>
      ${g.status === "waiting" ? `<div class="actions"><button class="btn primary" data-room="${k}">Put to the room</button><button class="btn" data-done="${k}">Answered</button></div>`
        : `<span class="from">${g.status === "room" ? "Put to the room" : "Marked answered"}</span>`}
    </div>`).join("") : `<div class="empty">Learner questions are grouped here, most-asked first. You don't need to watch this: at each natural break, take your hands off the keyboard and give the queue 60 seconds.</div>`;
  const list = [...waiting, ...handled];
  q.querySelectorAll("[data-room]").forEach(b => b.onclick = () => {
    const g = list[+b.dataset.room];
    T.room = { text: g.items[0].text, n: g.items.length, cluster: g.cluster };
    setStatus(g.items.map(x => x.id), "room"); renderTutor(); push();
  });
  q.querySelectorAll("[data-done]").forEach(b => b.onclick = () => { const g = list[+b.dataset.done]; setStatus(g.items.map(x => x.id), "answered"); });
}
let ownOpen = false;
function renderTutorCheck(){
  const box = $("checkTutor"), c = T.check;
  if (!c){
    const ex = exampleCheck();
    if (ownOpen && $("ownForm")) return;        // don't wipe a question the tutor is part-way through typing
    if (ownOpen){
      box.innerHTML = ownCheckForm();
      $("ownCancel").onclick = () => { ownOpen = false; renderTutorCheck(); };
      $("ownForm").addEventListener("submit", e => {
        e.preventDefault();
        const opts = [0,1,2,3].map(k => $("ownO"+k).value.trim());
        const a = +document.querySelector('input[name="ownA"]:checked').value;
        if (!opts[a]){ toast("The option you ticked as correct is empty."); return; }
        const kept = opts.map((o,k) => [o,k]).filter(x => x[0]);
        ownOpen = false;
        releaseCheck([{ q: $("ownQ").value.trim(), o: kept.map(x => x[0]), a: kept.findIndex(x => x[1] === a) }]);
      });
      return;
    }
    const sets = T.prepSets || [], next = sets.findIndex((s,k) => !T.prepUsed.has(k));
    const prep = next > -1 ? sets[next] : null;
    box.innerHTML = `<div class="actions">
        ${prep ? `<button class="btn signal" id="relPrep">Release prepared check ${next + 1} of ${sets.length} (${prep.length} ${prep.length === 1 ? "question" : "questions"})</button>` : ""}
        ${ex ? `<button class="btn ${prep ? "" : "signal"}" id="relEx">Release example check (3 questions)</button>` : ""}
        <button class="btn ${ex || prep ? "" : "signal"}" id="relOwn">Write a quick question</button>
        <span class="note">${prep ? "Starts: “" + esc(prep[0].q.length > 70 ? prep[0].q.slice(0,67) + "…" : prep[0].q) + "”" : sets.length ? "All your prepared checks have been released." : "Learners answer in their panel. You see the totals here."}</span></div>`;
    if (prep) $("relPrep").onclick = () => {
      T.prepUsed.add(next); ls.set("sc:prepused:" + T.code, JSON.stringify([...T.prepUsed]));
      releaseCheck(prep.map(it => ({ ...it, o: [...it.o] })));
    };
    if (ex) $("relEx").onclick = () => releaseCheck(ex.items);
    $("relOwn").onclick = () => { ownOpen = true; renderTutorCheck(); };
    return;
  }
  const tally = c.items.map(it => it.o.map(() => 0));
  const seen = new Set();
  T.answers.forEach(a => { const k = a.learner + ":" + a.q_index; if (seen.has(k) || !tally[a.q_index]) return; seen.add(k); tally[a.q_index][a.option]++; });
  box.innerHTML = `<div class="checkGrid">${c.items.map((it,qi) => {
      const n = tally[qi].reduce((a,b) => a+b, 0), total = n || 1;
      const pc = Math.round(100 * tally[qi][it.a] / total);
      return `<div class="checkQ"><p><b>${esc(it.q)}</b></p>
        <div class="bars">${it.o.map((o,oi) => `<div class="bar ${oi === it.a ? "correct" : ""}"><span>${esc(o)}</span><span class="mono">${tally[qi][oi]}</span><div class="track"><i style="width:${100*tally[qi][oi]/total}%"></i></div></div>`).join("")}</div>
        <span class="note">${n ? pc + "% correct · " : ""}${n} ${n === 1 ? "answer" : "answers"}${n && pc < 60 ? ' · <b class="warn">worth revisiting</b>' : ""}</span></div>`;
    }).join("")}</div>
    <div class="actions"><button class="btn" id="closeCheck">Close check</button></div>`;
  $("closeCheck").onclick = () => {
    T.checkLog.push({ items: c.items, tally: computeTally(c, T.answers) });   // kept for the session notes
    T.check = null; T.answers = []; renderTutor(); push();
  };
}

/* ---- session notes (one file the tutor can keep or share) ---- */
function computeTally(c, answers){
  const tally = c.items.map(it => it.o.map(() => 0)), seen = new Set();
  answers.forEach(a => { const k = a.learner + ":" + a.q_index; if (seen.has(k) || !tally[a.q_index]) return; seen.add(k); tally[a.q_index][a.option]++; });
  return tally;
}
function notesData(){
  return {
    title: T.title, code: T.code, offset: T.offset || 0, summary: T.summary, terms: T.terms, withTranscript: $("notesTr").checked,
    when: new Date().toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" }),
    lines: T.lines.filter(l => !l[3]),
    checks: [...T.checkLog, ...(T.check ? [{ items: T.check.items, tally: computeTally(T.check, T.answers) }] : [])],
    groups: groups().sort((a,b) => b.items.length - a.items.length),
    stats: usageStats(), feedback: T.fb ? { ...feedbackSummary(), questions: FB_Q } : null
  };
}
/* usage figures for evaluating a session */
function usageStats(){
  const qs = realQuestions(), checks = [...T.checkLog, ...(T.check ? [{ items: T.check.items, tally: computeTally(T.check, T.answers) }] : [])];
  const answered = checks.reduce((n, c) => n + c.tally.reduce((m, t) => m + t.reduce((a, b) => a + b, 0), 0), 0);
  const correct = checks.reduce((n, c) => n + c.items.reduce((m, it, qi) => m + c.tally[qi][it.a], 0), 0);
  const rows = [
    ["Most learners connected at once", String(T.peak)],
    ["Questions sent to the tutor", String(qs.length)],
    ["…sent anonymously", String(qs.filter(q => q.who === "Anonymous").length)],
    ["Question groups put to the room", String(groups().filter(g => g.status === "room").length)],
    ["Clarify requests", String(clarifyCounts().reduce((n, x) => n + x[1], 0))],
    ["Most asked to clarify", clarifyCounts().slice(0, 5).map(([t, n]) => `${t} (${n})`).join(", ") || "None"],
    ["Quick-check questions released", String(checks.reduce((n, c) => n + c.items.length, 0))],
    ["Quick-check answers", answered ? `${answered} (${Math.round(100 * correct / answered)}% correct)` : "0"],
    ["Points in the summary", String(T.summary.length)],
    ["Lines captured", String(T.lines.filter(l => !l[3]).length)]
  ];
  if (T.pretend && T.src === "example") rows.push(["Note", "Example session: includes made-up learners' questions and answers"]);
  return rows;
}
/* printable version of the notes: used for "Save as PDF" */
function sessionNotesHtml(){
  const N = notesData();
  const when = N.when, lines = N.lines, checks = N.checks, groupsAll = N.groups;
  const termKeys = Object.keys(T.terms);
  const sec = (h, body) => `<h2>${h}</h2>${body}`;
  const statusWord = { waiting: "Not yet answered", room: "Put to the room", answered: "Answered" };
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><title>${esc(T.title)}: session notes</title>
<style>@page{size:A4;margin:18mm}
body{font-family:Calibri,Arial,sans-serif;max-width:760px;margin:32px auto;padding:0 16px;color:#182341;line-height:1.5;font-size:11pt}
@media print{body{margin:0;padding:0;max-width:none}}
h1{font-size:1.7em;margin:0 0 4px}h2{font-size:1.25em;margin:26px 0 8px;border-bottom:3px solid #fece35;padding-bottom:4px;color:#182341;break-after:avoid}
.meta{color:#4a5873}table{border-collapse:collapse;width:100%;margin:6px 0 14px}td,th{border:1px solid #c9d0de;padding:4px 8px;text-align:left;vertical-align:top}
thead{display:table-header-group}tr{break-inside:avoid}
th{background:#e9eef5}.right{font-weight:bold;color:#2f7d3b}.t{color:#4a5873;font-family:Consolas,monospace;white-space:nowrap}</style></head><body>
<h1>${esc(T.title)}</h1>
<p class="meta">Session notes from Seminar Companion · ${esc(when)} · code ${esc(T.code)}</p>
${sec("At a glance", `<table>${N.stats.map(([k,v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</table>`)}
${N.feedback ? sec("Learner feedback", N.feedback.n ? `<p>${N.feedback.n} ${N.feedback.n === 1 ? "response" : "responses"}.</p>${N.feedback.questions.map(([q, opts], qi) => `<p><b>${esc(q)}</b></p><table>${opts.map((o, oi) => `<tr><td>${esc(o)}</td><td>${N.feedback.counts[qi][oi]}</td></tr>`).join("")}</table>`).join("")}${N.feedback.comments.length ? `<p><b>Comments</b></p><ul>${N.feedback.comments.map(c => `<li>${esc(c)}</li>`).join("")}</ul>` : ""}` : "<p>Feedback was requested but no one responded.</p>") : ""}
${sec("What we covered", T.summary.length ? `<ol>${T.summary.map(s => `<li>${esc(s)}</li>`).join("")}</ol>` : "<p>No points were pinned.</p>")}
${termKeys.length ? sec("Key terms", `<ul>${termKeys.map(t => `<li><b>${esc(t)}</b>${T.terms[t] ? ": " + esc(T.terms[t]) : ""}</li>`).join("")}</ul>`) : ""}
${sec("Learners' questions", groupsAll.length ? `<table><tr><th>Question</th><th>Asked</th><th>Outcome</th></tr>${groupsAll.map(g => `<tr><td>${esc(g.items[0].text)}${g.items.length > 1 ? `<br><small>Also: ${g.items.slice(1).map(x => "“" + esc(x.text) + "”").join("; ")}</small>` : ""}</td><td>${g.items.length}×</td><td>${statusWord[g.status] || ""}</td></tr>`).join("")}</table>` : "<p>No questions were asked.</p>")}
${sec("Quick checks", checks.length ? checks.map(c => c.items.map((it,qi) => {
    const n = c.tally[qi].reduce((a,b) => a+b, 0);
    return `<p><b>${esc(it.q)}</b> (${n} ${n === 1 ? "answer" : "answers"}${n ? ", " + Math.round(100 * c.tally[qi][it.a] / n) + "% correct" : ""})</p><table>${it.o.map((o,oi) => `<tr><td class="${oi === it.a ? "right" : ""}">${esc(o)}${oi === it.a ? " ✓" : ""}</td><td>${c.tally[qi][oi]}</td></tr>`).join("")}</table>`; }).join("")).join("")
    : "<p>No quick checks were released.</p>")}
${!N.withTranscript ? "" : sec("Transcript", lines.length ? `${T.offset ? `<p class="meta">The first ${T.offset} lines were before the tutor page was last refreshed and aren't included.</p>` : ""}<table>${lines.map(l => `<tr><td class="t">${esc(l[0] || "")}</td><td>${esc(l[2])}</td></tr>`).join("")}</table>` : "<p>Nothing was captured.</p>")}
</body></html>`;
}
/* the transcript is optional in the notes (off by default); the choice is remembered on this computer */
$("notesTr").checked = ls.get("sc:notesTr") === "1";
$("notesTr").onchange = e => ls.set("sc:notesTr", e.target.checked ? "1" : "0");
function notesFileName(ext){
  const safe = T.title.replace(/[^\w\- ]+/g, "").trim().slice(0,60) || "Session";
  return `${safe} - session notes ${new Date().toISOString().slice(0,10)}.${ext}`;
}
$("notesWord").onclick = () => {
  if (!window.NotesDocx){ toast("The Word export didn't load. Reload the page and try again."); return; }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(window.NotesDocx.build(notesData()));
  a.download = notesFileName("docx");
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast("Word file downloaded.");
};
/* PDF: print the notes from a hidden frame; the browser's print window offers "Save as PDF" */
$("notesPdf").onclick = () => {
  const f = document.createElement("iframe");
  f.setAttribute("aria-hidden", "true"); f.tabIndex = -1;
  f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  f.onload = () => {
    const w = f.contentWindow;
    w.onafterprint = () => setTimeout(() => f.remove(), 500);
    setTimeout(() => { try { w.focus(); w.print(); } catch { toast("Printing didn't start. Use Download Word file instead."); } }, 100);
    setTimeout(() => f.remove(), 120000);
  };
  f.srcdoc = sessionNotesHtml();
  document.body.appendChild(f);
  toast("In the print window, choose \"Save as PDF\" as the printer.");
};

/* =========================================================
   LEARNER
   ========================================================= */
let L = null;
function learnerId(){
  let id = ls.get("sc:lid");
  if (!id){ id = "l-" + Math.random().toString(36).slice(2,10); ls.set("sc:lid", id); }
  return id;
}
async function joinSession(raw){
  landingMsg("joinMsg", "");
  const code = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g,"");
  if (code.length !== 6) return landingMsg("joinMsg", "Session codes are 6 letters and numbers, e.g. K7QMXP.");
  if (!sb) return landingMsg("joinMsg", "Couldn't reach the session service. Check your connection and reload the page.");
  $("joinBtn").disabled = true;
  const { data, error } = await sb.from("sessions").select("id,code,title,state").eq("code", code).maybeSingle();
  $("joinBtn").disabled = false;
  if (error) return landingMsg("joinMsg", "Couldn't look up that code: " + error.message);
  if (!data) return landingMsg("joinMsg", "There's no live session with code " + code + ". Check the code your tutor shared. Sessions close after a day.");
  L = { id: data.id, code, title: data.title, S: data.state || {}, mine: {}, replies: [], lid: learnerId(), hist: [], feed: null };
  mergeLines();
  history.replaceState(null, "", "?join=" + code);
  applyRead();
  show("learnerView");
  $("lTitle").textContent = L.title;
  sb.channel("learner-" + L.id)
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "sessions", filter: "id=eq." + L.id }, p => {
      const prevSeq = L.S.check && L.S.check.seq;
      L.S = p.new.state || {};
      mergeLines();
      renderLearner();
      if (L.S.check && L.S.check.seq !== prevSeq) $("sScroll").scrollTop = 0;
    })
    .subscribe(s => { $("lConn").textContent = s === "SUBSCRIBED" ? "Connected" : "Reconnecting…"; });
  joinPresence(code, L.lid, "learner");
  renderLearner();
}
/* keep every line seen since joining; the tutor sends the latest 200 with their position */
function mergeLines(){
  const S = L.S;
  if (S.feed !== L.feed){ L.feed = S.feed; L.hist = []; }
  const b = S.base || 0;
  (S.lines || []).forEach((l,k) => { L.hist[b + k] = l; });
}
let lastDrawn = -1;
function renderLearnerTranscript(){
  const box = $("lTranscript"), S = L.S;
  const lines = L.hist.map((l,i) => [l,i]).filter(x => x[0] && !x[0][3]);   // [3] = removed by the tutor
  if (!lines.length){ box.innerHTML = `<div class="empty">Waiting for the tutor to start. Everything said appears here.</div>`; lastDrawn = -1; return; }
  const near = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
  const lastIdx = lines[lines.length-1][1];
  const gap = lines[0][1] > 0 ? `<div class="note gapNote">Earlier lines were before you joined.</div>` : "";
  box.innerHTML = gap + lines.map(([l,i]) => `<div class="line ${i === lastIdx ? "latest" : ""}"><span class="mono">${esc((l[0]||"").slice(-5))}</span><div>${highlight(l[2], S.terms)}</div></div>`).join("");
  const first = lastDrawn === -1;
  if (near || first) { box.scrollTop = box.scrollHeight; $("jumpLatest").hidden = true; }
  else if (lastIdx !== lastDrawn) $("jumpLatest").hidden = false;   // reader is scrolled back and something new arrived
  lastDrawn = lastIdx;
}
$("lTranscript").addEventListener("scroll", () => {
  const box = $("lTranscript");
  if (box.scrollHeight - box.scrollTop - box.clientHeight < 60) $("jumpLatest").hidden = true;
});
$("jumpLatest").onclick = () => { const box = $("lTranscript"); box.scrollTop = box.scrollHeight; $("jumpLatest").hidden = true; };
function renderLearner(){
  const S = L.S;
  $("lStatus").textContent = { ready: "Waiting to start", live: "Live", paused: "Captions paused", ended: "Session ended" }[S.status] || "Waiting to start";
  $("lStatusWrap").classList.toggle("playing", S.status === "live");
  renderLearnerTranscript();
  $("roomBox").innerHTML = S.room ? `<div class="room"><strong>Question to the room</strong><span>${esc(S.room.text)}</span><span class="note">${S.room.n} ${S.room.n === 1 ? "person" : "people"} asked about ${esc(S.room.cluster)}</span></div>` : "";
  $("roomBox").hidden = !S.room;
  // the room banner changes the transcript's height: keep a reader who was following the latest line there
  if ($("jumpLatest").hidden){ const tb = $("lTranscript"); tb.scrollTop = tb.scrollHeight; }
  const sum = S.summary || [];
  $("sSummary").innerHTML = sum.length ? sum.map(s => `<li>${esc(s)}</li>`).join("") : `<li class="note bare">Nothing yet.</li>`;
  $("replies").innerHTML = L.replies.map(r => `<div class="reply"><b>${esc(r.ask)}</b><span>${esc(r.text)}</span>${r.quote ? `<q>${esc(r.quote)}</q>` : ""}</div>`).join("");
  renderLearnerFeedback();
  const c = S.check, box = $("sCheck");
  if (!c){ box.innerHTML = ""; return; }
  const done = c.items.filter((_,qi) => L.mine[c.seq + ":" + qi] !== undefined).length;
  box.innerHTML = `<div class="check"><h2>Quick check · ${done}/${c.items.length}</h2>${c.items.map((it,qi) => {
      const mine = L.mine[c.seq + ":" + qi];
      return `<div class="checkQ"><p><b>${esc(it.q)}</b></p><div class="opts">${it.o.map((o,oi) => {
          let cls = ""; if (mine !== undefined){ if (oi === it.a) cls = "right"; else if (oi === mine) cls = "wrong"; }
          return `<button class="${cls}" data-q="${qi}" data-o="${oi}" ${mine !== undefined ? "disabled" : ""}>${esc(o)}</button>`; }).join("")}</div></div>`;
    }).join("")}<span class="note">Answers are anonymous. Your tutor sees the class totals only.</span></div>`;
  box.querySelectorAll("button[data-q]").forEach(b => b.onclick = async () => {
    const qi = +b.dataset.q, oi = +b.dataset.o, key = c.seq + ":" + qi;
    if (L.mine[key] !== undefined) return;
    L.mine[key] = oi; renderLearner();
    const { error } = await sb.from("answers").insert({ session_id: L.id, check_seq: c.seq, q_index: qi, option: oi, learner: L.lid });
    if (error && !/duplicate/i.test(error.message)) toast("Your answer didn't send: " + error.message);
  });
}
/* ---- end-of-session feedback (anonymous; sent as a question row the tutor's queue ignores) ---- */
let fbDraft = { a: [], c: "" };
function renderLearnerFeedback(force){
  const f = L.S.feedback, box = $("sFeedback");
  if (!f || !f.open){ box.innerHTML = ""; box.dataset.seq = ""; return; }
  const key = "sc:fb:" + L.id + ":" + f.seq;
  if (ls.get(key) || L.fbSent === key){ box.innerHTML = `<div class="fbCard"><b>Thanks for your feedback.</b></div>`; box.dataset.seq = "done" + f.seq; return; }
  // live updates arrive every second; leave the card alone so typing isn't interrupted
  if (!force && box.dataset.seq === String(f.seq)) return;
  box.dataset.seq = String(f.seq);
  if (box.querySelector("textarea")) fbDraft.c = box.querySelector("textarea").value;
  box.innerHTML = `<div class="fbCard"><h2>Quick feedback · anonymous</h2>
    ${FB_Q.map(([q, opts], qi) => `<div class="checkQ"><p><b>${esc(q)}</b></p><div class="opts">${opts.map((o, oi) =>
      `<button type="button" data-fq="${qi}" data-fo="${oi}" aria-pressed="${fbDraft.a[qi] === oi}">${esc(o)}</button>`).join("")}</div></div>`).join("")}
    <label for="fbC"><b>What would make it better?</b> (optional)</label>
    <textarea id="fbC" maxlength="250">${esc(fbDraft.c)}</textarea>
    <div class="actions"><button type="button" class="btn primary" id="fbSend">Send feedback</button><span class="note" id="fbErr"></span></div></div>`;
  box.querySelectorAll("[data-fq]").forEach(b => b.onclick = () => { fbDraft.a[+b.dataset.fq] = +b.dataset.fo; fbDraft.c = $("fbC").value; renderLearnerFeedback(true); });
  $("fbC").oninput = e => { fbDraft.c = e.target.value; };
  $("fbSend").onclick = async () => {
    if (fbDraft.a[0] === undefined || fbDraft.a[1] === undefined){ $("fbErr").textContent = "Pick an answer for both questions first."; return; }
    $("fbSend").disabled = true;
    const text = JSON.stringify({ a: [fbDraft.a[0], fbDraft.a[1]], c: ($("fbC").value || "").trim().slice(0, 250) });
    const { error } = await sb.from("questions").insert({ session_id: L.id, text, who: "fb" + f.seq, cluster: FB });
    if (error){ $("fbSend").disabled = false; $("fbErr").textContent = "That didn't send. Check your connection and try again."; return; }
    ls.set(key, "1"); L.fbSent = key; fbDraft = { a: [], c: "" }; renderLearnerFeedback(true);
  };
}
$("anon").onchange = e => { $("nameRow").hidden = e.target.checked; };
$("nameIn").value = ls.get("sc:name") || "";
function who(){
  if ($("anon").checked) return "Anonymous";
  const n = $("nameIn").value.trim(); ls.set("sc:name", n);
  return n || "Learner";
}
async function learnerSend(text){
  const ok = await insertQuestion(text, who(), clusterOf(text, L.S.terms));
  if (!ok) toast("Your question didn't send. Check your connection and try again.");
  return ok;
}
$("clarifyBtn").onclick = async () => {
  const t = $("askText").value.trim(); if (!t) return;
  const r = clarify(t, L.S);
  if (r.send) await learnerSend(t);
  // log the term (only the term, no name) so the tutor sees which ideas most people needed clarifying
  const topic = r.term || clusterOf(t, L.S.terms);
  if (topic && topic !== "general") insertQuestion(topic, "clarify", CL);
  L.replies.unshift({ ask: t, ...r }); $("askText").value = ""; renderLearner(); $("replies").scrollIntoView({ block: "nearest" });
};
$("askBtn").onclick = async () => {
  const t = $("askText").value.trim(); if (!t) return;
  const ok = await learnerSend(t);
  if (ok){ L.replies.unshift({ ask: t, text: "Sent to your tutor. Similar questions are grouped, so the most-asked ones get picked up first.", quote: null }); $("askText").value = ""; }
  renderLearner(); $("replies").scrollIntoView({ block: "nearest" });
};

/* ---------- reading options (learner only, saved on this device) ---------- */
const READ_DEFAULT = { bg: "auto", font: "figtree", size: "s", sp: "normal" };
const READ_BG = [["auto","Device","linear-gradient(135deg,#ffffff 50%,#182341 50%)"],["white","White","#ffffff"],["cream","Cream","#fbf5e6"],
  ["yellow","Yellow","#fff7cc"],["blue","Blue","#e6f0fa"],["lilac","Lilac","#f0ebf8"],["dark","Dark","#182341"]];
const READ_FONT = [["figtree","Figtree (standard)","Figtree,system-ui,sans-serif"],["lexend","Lexend","Lexend,system-ui,sans-serif"],
  ["atkinson","Atkinson Hyperlegible","'Atkinson Hyperlegible',system-ui,sans-serif"],["verdana","Verdana","Verdana,'DejaVu Sans',Tahoma,sans-serif"],
  ["od","OpenDyslexic","OpenDyslexic,sans-serif"]];
const READ_SIZE = [["s","Standard text size","1rem"],["m","Medium text size","1.15rem"],["l","Large text size","1.3rem"],["xl","Extra large text size","1.45rem"]];
const READ_SP = [["normal","Normal spacing","Normal","0"],["wide","Wide spacing","Wide",".12em"]];
const READ_PRESETS = [
  ["Standard", "Device colours · Figtree", {}],
  ["Dyslexia-friendly", "Cream · Lexend · wide", { bg: "cream", font: "lexend", size: "m", sp: "wide" }],
  ["Low glare", "Dark · Atkinson", { bg: "dark", font: "atkinson", size: "m" }],
  ["Large print", "Blue · Atkinson · XL", { bg: "blue", font: "atkinson", size: "xl" }]
];
let RP = { ...READ_DEFAULT };
try { RP = { ...READ_DEFAULT, ...JSON.parse(ls.get("sc:read") || "{}") }; } catch {}
function loadReadFonts(){
  if ($("readFonts")) return;
  const l = document.createElement("link");
  l.id = "readFonts"; l.rel = "stylesheet";
  l.href = "https://fonts.googleapis.com/css2?family=Lexend:wght@400;500;600;700;800&family=Atkinson+Hyperlegible:wght@400;700&display=swap";
  document.head.appendChild(l);
}
function applyRead(){
  const r = document.documentElement;
  [["data-rbg","bg"],["data-rfont","font"],["data-rsize","size"],["data-rsp","sp"]].forEach(([attr, k]) => {
    if (RP[k] && RP[k] !== READ_DEFAULT[k]) r.setAttribute(attr, RP[k]); else r.removeAttribute(attr);
  });
  if (RP.font === "lexend" || RP.font === "atkinson") loadReadFonts();
}
const samePrefs = (a, b) => Object.keys(READ_DEFAULT).every(k => (a[k] ?? READ_DEFAULT[k]) === (b[k] ?? READ_DEFAULT[k]));
function buildRead(){
  $("rPresets").innerHTML = READ_PRESETS.map(([n, sub], k) => `<button type="button" class="optBtn" data-preset="${k}">${esc(n)}<small>${esc(sub)}</small></button>`).join("");
  $("rBg").innerHTML = READ_BG.map(([v, n, sw]) => `<button type="button" class="swBtn" data-bg="${v}"><i style="background:${sw}" aria-hidden="true"></i>${esc(n)}</button>`).join("");
  $("rFont").innerHTML = READ_FONT.map(([v, n, stack]) => `<button type="button" class="optBtn fontBtn" data-font="${v}"><span class="aa" style="font-family:${stack}" aria-hidden="true">Aa</span><span class="fn">${esc(n)}</span></button>`).join("");
  $("rSize").innerHTML = READ_SIZE.map(([v, n, fs]) => `<button type="button" class="segBtn" data-size="${v}" aria-label="${n}" style="font-size:${fs}">A</button>`).join("");
  $("rSp").innerHTML = READ_SP.map(([v, n, label, ls2]) => `<button type="button" class="segBtn" data-sp="${v}" aria-label="${n}" style="letter-spacing:${ls2}">${label}</button>`).join("");
}
function syncRead(){
  const f = $("readForm");
  f.querySelectorAll("[data-preset]").forEach(b => b.setAttribute("aria-pressed", samePrefs(RP, READ_PRESETS[+b.dataset.preset][2])));
  f.querySelectorAll("[data-bg]").forEach(b => b.setAttribute("aria-pressed", RP.bg === b.dataset.bg));
  f.querySelectorAll("[data-font]").forEach(b => b.setAttribute("aria-pressed", RP.font === b.dataset.font));
  f.querySelectorAll("[data-size]").forEach(b => b.setAttribute("aria-pressed", RP.size === b.dataset.size));
  f.querySelectorAll("[data-sp]").forEach(b => b.setAttribute("aria-pressed", RP.sp === b.dataset.sp));
}
function saveRead(p){
  RP = { ...READ_DEFAULT, ...p };
  ls.set(T ? "sc:read:tutor" : "sc:read", JSON.stringify(RP));   // tutor keeps separate settings from a learner view on the same laptop
  applyRead(); syncRead();
}
function openRead(){
  loadReadFonts();                       // so the font previews show in their own fonts
  if (!$("rBg").children.length) buildRead();
  syncRead();
  $("readNote").textContent = T ? "Saved on this computer only. Learners don't see your choices, and theirs don't affect yours."
                                : "Saved on this device only. Your tutor doesn't see your choices.";
  const d = $("readDlg"); if (d.showModal) d.showModal(); else d.setAttribute("open", "");
}
$("readBtn").onclick = openRead;
$("readBtnT").onclick = openRead;
$("readDlg").addEventListener("click", e => { if (e.target === $("readDlg")) $("readDlg").close(); });
$("readForm").addEventListener("click", e => {
  const b = e.target.closest("button[data-preset],button[data-bg],button[data-font],button[data-size],button[data-sp]");
  if (!b) return;
  const d = b.dataset;
  if (d.preset !== undefined) saveRead(READ_PRESETS[+d.preset][2]);
  else if (d.bg) saveRead({ ...RP, bg: d.bg });
  else if (d.font) saveRead({ ...RP, font: d.font });
  else if (d.size) saveRead({ ...RP, size: d.size });
  else if (d.sp) saveRead({ ...RP, sp: d.sp });
});

/* =========================================================
   ROUTING
   ========================================================= */
const params = new URLSearchParams(location.search);
const tCode = (params.get("tutor") || "").toUpperCase(), jCode = (params.get("join") || "").toUpperCase();
let saved = null;
try { saved = tCode && JSON.parse(ls.get("sc:tutor:" + tCode) || "null"); } catch {}
if (saved && sb) startTutor({ code: tCode, ...saved });
else if (jCode){ show("landing"); $("codeIn").value = jCode; joinSession(jCode); }
else if (params.has("join")){
  // learner-only page (for a QR code shown before the session code is on screen): no "Start a session" card
  show("landing"); $("landing").classList.add("learnerOnly");
  $("landingIntro").textContent = "Your tutor will show a 6-character code in a moment. Type it below and press Join. No sign-in needed.";
  $("codeIn").focus();
}
else {
  show("landing");
  if (tCode) landingMsg("startMsg", "This browser doesn't hold the tutor controls for " + tCode + ". Learners can still join with that code.");
}
if (!sb) landingMsg("startMsg", "Couldn't load the session service. Check your connection and reload the page.");
})();
