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
  if (!best && !term) return { text: "That hasn't come up yet. I've sent it to your tutor instead.", quote: null, send: true };
  const def = term && terms[term];
  return {
    text: def ? `In plain terms: ${def}` : "Here's where that came up. Ask your tutor if it's still unclear.",
    quote: best ? `${best[1][0]} · ${best[1][2]}` : null, send: false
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
        status: "ready", questions: [], answers: [], checkLog: [], pretend: true, mic: null, micOn: false, micStart: 0, interim: "", sumJump: false, feedId: Date.now() };
  show("tutorView");
  $("tTitle").textContent = T.title;
  $("codeBig").textContent = T.code;
  $("joinLink").textContent = SITE.replace(/^https?:\/\//,"") + "?join=" + T.code;
  $("learnerLink").href = SITE + "?join=" + T.code;
  joinPresence(T.code, "tutor", "tutor", n => { $("online").textContent = n + (n === 1 ? " learner" : " learners") + " connected"; });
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
                         check: st.check || null, status: st.status === "live" ? "paused" : (st.status || "ready") });
      T.lastSeq = T.check ? T.check.seq : 0;
      if (T.check) sb.from("answers").select("*").eq("session_id", T.id).eq("check_seq", T.check.seq).then(({ data }) => { T.answers = data || []; renderTutorCheck(); });
    }
    renderTutor(); push();
  });
  renderTutor();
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
  const state = { title: T.title, status: T.status, feed: T.feedId, base, lines: T.lines.slice(keepFrom).map(l => l[3] ? [l[0], l[1], "", 1] : l), summary: T.summary, terms: T.terms, room: T.room, check: T.check };
  const { error } = await sb.rpc("tutor_set_state", { p_session: T.id, p_secret: T.secret, p_state: state });
  $("sync").textContent = error ? "Not synced: " + error.message : "Synced with learners";
  $("sync").classList.toggle("bad", !!error);
}

/* ---- feeds ---- */
function addLine(line, srcTerms){
  T.lines.push(line);
  const lt = line[2].toLowerCase();
  Object.keys(srcTerms || {}).forEach(t => { if (lt.includes(t) && !(t in T.terms)) T.terms[t] = srcTerms[t]; });
}
function useSource(src, kind){
  stopFeed(false);
  SRC = src; T.src = kind; T.i = 0; T.feedId = Date.now(); T.offset = 0;
  T.lines = []; T.summary = []; T.terms = {}; T.room = null; T.check = null; T.answers = [];
  playFeed();
}
function tick(){
  if (!SRC || T.i >= SRC.lines.length){ stopFeed(true); return; }
  const i = T.i, l = SRC.lines[i];
  addLine(l, SRC.terms);
  if (SRC.checkpoints[i]){ T.summary.push(SRC.checkpoints[i]); T.sumJump = true; }
  if (T.pretend && T.src === "example") SRC.incoming.filter(q => q.at === i).forEach(q => insertQuestion(q.text, "Example learner", q.cluster));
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
  T.interim = "";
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
  r.onresult = e => {
    let interim = "";
    for (let k = e.resultIndex; k < e.results.length; k++){
      const res = e.results[k];
      if (res.isFinal){
        let txt = res[0].transcript.trim();
        if (txt){ txt = txt[0].toUpperCase() + txt.slice(1); if (!/[.?!]$/.test(txt)) txt += "."; addLine([elapsed(), "Tutor", txt], {}); push(); }
      } else interim += res[0].transcript;
    }
    T.interim = interim; renderTranscript();
  };
  r.onerror = e => {
    if (e.error === "not-allowed" || e.error === "service-not-allowed"){
      T.micOn = false; T.status = "paused"; renderTutor(); push();
      toast("The microphone was blocked. Allow it from the address bar, and use Edge or Chrome rather than the Teams app.");
    }
  };
  r.onend = () => { if (T.micOn) { try { r.start(); } catch {} } };
  T.mic = r; T.micOn = true; T.status = "live";
  try { r.start(); } catch {}
  renderTutor(); push();
}

$("micBtn").onclick = () => { if (T.micOn) stopFeed(false); else startMic(); };
$("pauseBtn").onclick = () => {
  if (T.micOn){ stopFeed(false); toast("Captions paused. Learners see \"Captions paused\" until you resume."); }
  else { startMic(); toast("Captions back on"); }
};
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
$("endBtn").onclick = () => {
  if ($("endBtn").dataset.confirm !== "1"){ $("endBtn").dataset.confirm = "1"; $("endBtn").textContent = "Click again to end"; setTimeout(() => { $("endBtn").dataset.confirm = ""; $("endBtn").textContent = "End session"; }, 3000); return; }
  stopFeed(true); T.status = "ended"; renderTutor(); push();
};
$("copyLink").onclick = () => copy(SITE + "?join=" + T.code);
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
function groups(){
  const g = {};
  T.questions.forEach(q => { const k = q.status + "|" + q.cluster; (g[k] = g[k] || { cluster: q.cluster, status: q.status, items: [] }).items.push(q); });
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
  $("pauseBtn").textContent = T.micOn ? "Pause captions" : "Resume captions";
  $("pauseBtn").classList.toggle("paused", !T.micOn);
  $("micBtn").textContent = T.micOn ? "Stop microphone" : "Use my microphone";
  $("micBtn").classList.toggle("primary", !T.micOn);
  $("exampleBtn").textContent = T.src === "example" && SRC ? (T.timer ? "Pause example" : (T.i >= SRC.lines.length ? "Replay example" : "Resume example")) : "Play Week 8 example";
  $("pretendRow").hidden = T.src !== "example";
  $("speedRow").hidden = !(T.src === "example" || T.src === "file");
  $("roomNow").innerHTML = T.room ? `<span>${esc(T.room.text)}</span>` : `<span class="note">Nothing yet. Use "Put to the room" in the queue.</span>`;
  $("clearRoom").hidden = !T.room;
  $("progress").style.width = SRC ? (100 * T.i / SRC.lines.length) + "%" : (T.micOn ? "100%" : "0%");
  $("feedName").textContent = T.src === "mic" ? "Your microphone" : T.src === "example" ? "Week 8 example" : T.src === "file" ? "Loaded transcript" : "No feed yet";

  renderTranscript();
  const sum = $("summary");
  sum.innerHTML = T.summary.length ? T.summary.map((s,k) => `<li><span>${esc(s)}</span><button class="x" data-unpin="${k}" aria-label="Remove this point">×</button></li>`).join("")
    : `<li class="note bare">Points appear here. Pin any line from the live echo to add it.</li>`;
  sum.querySelectorAll("[data-unpin]").forEach(b => b.onclick = () => { T.summary.splice(+b.dataset.unpin, 1); renderTutor(); push(); });
  $("sumCount").textContent = T.summary.length + (T.summary.length === 1 ? " point" : " points");
  const tk = Object.keys(T.terms);
  $("terms").innerHTML = tk.map(t => `<span class="chip">${esc(t)}</span>`).join("") || `<span class="note">None yet.</span>`;
  if (T.sumJump){ T.sumJump = false; const ss = $("sumScroll"); ss.scrollTop = ss.scrollHeight; }
  renderQueue();
  renderTutorCheck();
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
function renderQueue(){
  if (!T) return;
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
    </div>`).join("") : `<div class="empty">Learner questions are grouped here, most-asked first.</div>`;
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
    box.innerHTML = `<div class="actions">
        ${ex ? `<button class="btn signal" id="relEx">Release example check (3 questions)</button>` : ""}
        <button class="btn ${ex ? "" : "signal"}" id="relOwn">Write a quick question</button>
        <span class="note">Learners answer in their panel. You see the totals here.</span></div>`;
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
function sessionNotesHtml(){
  const when = new Date().toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" });
  const lines = T.lines.filter(l => !l[3]);
  const checks = [...T.checkLog, ...(T.check ? [{ items: T.check.items, tally: computeTally(T.check, T.answers) }] : [])];
  const groupsAll = groups().sort((a,b) => b.items.length - a.items.length);
  const termKeys = Object.keys(T.terms);
  const sec = (h, body) => `<h2>${h}</h2>${body}`;
  const statusWord = { waiting: "Not yet answered", room: "Put to the room", answered: "Answered" };
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><title>${esc(T.title)}: session notes</title>
<style>body{font-family:Calibri,Arial,sans-serif;max-width:760px;margin:32px auto;padding:0 16px;color:#14232b;line-height:1.5}
h1{font-size:1.6em;margin:0 0 4px}h2{font-size:1.2em;margin:28px 0 8px;border-bottom:1px solid #cdd7db;padding-bottom:4px;color:#0f6e73}
.meta{color:#56676f}table{border-collapse:collapse;width:100%;margin:6px 0 14px}td,th{border:1px solid #cdd7db;padding:4px 8px;text-align:left;vertical-align:top}
th{background:#eef2f3}.right{font-weight:bold;color:#2f7d3b}.t{color:#56676f;font-family:Consolas,monospace;white-space:nowrap}</style></head><body>
<h1>${esc(T.title)}</h1>
<p class="meta">Session notes from Seminar Companion · ${esc(when)} · code ${esc(T.code)}</p>
${sec("What we covered", T.summary.length ? `<ol>${T.summary.map(s => `<li>${esc(s)}</li>`).join("")}</ol>` : "<p>No points were pinned.</p>")}
${termKeys.length ? sec("Key terms", `<ul>${termKeys.map(t => `<li><b>${esc(t)}</b>${T.terms[t] ? ": " + esc(T.terms[t]) : ""}</li>`).join("")}</ul>`) : ""}
${sec("Learners' questions", groupsAll.length ? `<table><tr><th>Question</th><th>Asked</th><th>Outcome</th></tr>${groupsAll.map(g => `<tr><td>${esc(g.items[0].text)}${g.items.length > 1 ? `<br><small>Also: ${g.items.slice(1).map(x => "“" + esc(x.text) + "”").join("; ")}</small>` : ""}</td><td>${g.items.length}×</td><td>${statusWord[g.status] || ""}</td></tr>`).join("")}</table>` : "<p>No questions were asked.</p>")}
${sec("Quick checks", checks.length ? checks.map(c => c.items.map((it,qi) => {
    const n = c.tally[qi].reduce((a,b) => a+b, 0);
    return `<p><b>${esc(it.q)}</b> (${n} ${n === 1 ? "answer" : "answers"}${n ? ", " + Math.round(100 * c.tally[qi][it.a] / n) + "% correct" : ""})</p><table>${it.o.map((o,oi) => `<tr><td class="${oi === it.a ? "right" : ""}">${esc(o)}${oi === it.a ? " ✓" : ""}</td><td>${c.tally[qi][oi]}</td></tr>`).join("")}</table>`; }).join("")).join("")
    : "<p>No quick checks were released.</p>")}
${sec("Transcript", lines.length ? `${T.offset ? `<p class="meta">The first ${T.offset} lines were before the tutor page was last refreshed and aren't included.</p>` : ""}<table>${lines.map(l => `<tr><td class="t">${esc(l[0] || "")}</td><td>${esc(l[2])}</td></tr>`).join("")}</table>` : "<p>Nothing was captured.</p>")}
</body></html>`;
}
$("notesBtn").onclick = () => {
  const blob = new Blob([sessionNotesHtml()], { type: "text/html" });
  const a = document.createElement("a");
  const safe = T.title.replace(/[^\w\- ]+/g, "").trim().slice(0,60) || "Session";
  a.href = URL.createObjectURL(blob);
  a.download = `${safe} - session notes ${new Date().toISOString().slice(0,10)}.html`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast("Session notes downloaded. Open the file in Word or a browser.");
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
  L.replies.unshift({ ask: t, ...r }); $("askText").value = ""; renderLearner(); $("replies").scrollIntoView({ block: "nearest" });
};
$("askBtn").onclick = async () => {
  const t = $("askText").value.trim(); if (!t) return;
  const ok = await learnerSend(t);
  if (ok){ L.replies.unshift({ ask: t, text: "Sent to your tutor. Similar questions are grouped, so the most-asked ones get picked up first.", quote: null }); $("askText").value = ""; }
  renderLearner(); $("replies").scrollIntoView({ block: "nearest" });
};

/* =========================================================
   ROUTING
   ========================================================= */
const params = new URLSearchParams(location.search);
const tCode = (params.get("tutor") || "").toUpperCase(), jCode = (params.get("join") || "").toUpperCase();
let saved = null;
try { saved = tCode && JSON.parse(ls.get("sc:tutor:" + tCode) || "null"); } catch {}
if (saved && sb) startTutor({ code: tCode, ...saved });
else if (jCode){ show("landing"); $("codeIn").value = jCode; joinSession(jCode); }
else {
  show("landing");
  if (tCode) landingMsg("startMsg", "This browser doesn't hold the tutor controls for " + tCode + ". Learners can still join with that code.");
}
if (!sb) landingMsg("startMsg", "Couldn't load the session service. Check your connection and reload the page.");
})();
