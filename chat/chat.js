"use strict";

const chatRoot = new URL("chat/", new URL(document.querySelector('meta[name="study-api"]').content, location.href));
const TAB_KEY = "patient-study.member-chat";
let tabToken = sessionStorage.getItem(TAB_KEY);

async function api(action, body) {
  const headers = {};
  if (chatRoot.hostname.endsWith(".ngrok-free.dev")) headers["ngrok-skip-browser-warning"] = "1";
  if (tabToken && action !== "enter") headers.Authorization = "Bearer " + tabToken;
  const options = {headers, cache: "no-store", credentials: "omit", redirect: "error"};
  if (body !== undefined) {
    options.method = "POST";
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }
  const res = await fetch(new URL(action, chatRoot), options);
  if (res.status === 401) {
    sessionStorage.removeItem(TAB_KEY);
    tabToken = null;
    if ($("chat-entry").hidden) location.reload();
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "요청을 완료하지 못했어요. 잠시 후 다시 시도해 주세요.");
  return data;
}

async function bootChat(init) {
  const form = $("login"), button = form.querySelector("button"), field = $("chat-name");
  const leave = document.createElement("button");
  leave.textContent = "나가기";
  leave.className = "quiet";
  leave.id = "leave-chat";
  leave.hidden = true;
  $("nav").after(leave);
  leave.onclick = async () => {
    leave.disabled = true;
    document.querySelector(".workspace").hidden = true;
    try { await api("leave", {}); }
    finally {
      sessionStorage.removeItem(TAB_KEY);
      location.reload();
    }
  };
  async function openChat() {
    $("entry-error").textContent = "";
    button.disabled = field.disabled = true;
    try {
      if (!tabToken) {
        const name = field.value.normalize("NFC").replace(/\s/g, "");
        if (!name) throw new Error("등록한 이름을 입력해 주세요.");
        const bytes = new TextEncoder().encode("free-chat-v1|" + name);
        const digest = await crypto.subtle.digest("SHA-256", bytes);
        const name_digest = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, "0")).join("");
        const entry = await api("enter", {name_digest});
        tabToken = entry.token;
        sessionStorage.setItem(TAB_KEY, tabToken);
      }
      field.value = "";
      await init();
      $("chat-entry").hidden = true;
      document.querySelector(".workspace").hidden = leave.hidden = false;
      $("messages").scrollTop = $("messages").scrollHeight;
    } catch (e) {
      sessionStorage.removeItem(TAB_KEY);
      tabToken = null;
      $("entry-error").textContent = e instanceof TypeError ? "대화 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요." : e.message;
      button.disabled = field.disabled = false;
      field.focus();
    }
  }
  form.onsubmit = e => { e.preventDefault(); openChat(); };
  if (tabToken) await openChat();
}

"use strict";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const OCEAN = [["o","O 개방성"],["c","C 성실성"],["e","E 외향성"],["ag","A 친화성"],["n","N 신경성"]];
const PA = [["valence","Pleasure","var(--c-p)"],["arousal","Arousal","var(--c-a)"]];
const ABI = [["ability","Ability","var(--c-ab)"],["benevolence","Benevolence","var(--c-be)"],["integrity","Integrity","var(--c-in)"]];
let OPT = null, session = null, system = "opt", language = "ko", proposal = null, busy = false;
// Keep the state display accurate for conversations opened before the settings changed.
const STATE_MODES = {
  no_pa: {label: "PA 제거", pa: false, abi: false},
  no_abi: {label: "ABI 제거", pa: false, abi: false},
  dynamic: {label: "OPT (동적)", pa: false, abi: false},
  pa_frozen: {label: "PA 고정", pa: true, abi: false},
  abi_frozen: {label: "ABI 고정", pa: false, abi: true},
  frozen: {label: "OPT-static (모두 고정)", pa: true, abi: true},
};
const modeInfo = (m) => STATE_MODES[m] || STATE_MODES.dynamic;
const sessionMode = (s) => {
  const c = s?.settings.state_components || ["pa", "abi"];
  return !c.includes("pa") ? "no_pa" : !c.includes("abi") ? "no_abi" : (s?.settings.state_update_mode || "dynamic");
};
const stateText = (st) => [
  st.pa ? `P ${fmt(st.pa.valence)} A ${fmt(st.pa.arousal)}` : "PA 제거",
  st.abi ? `Ab ${st.abi.ability.toFixed(2)} Be ${st.abi.benevolence.toFixed(2)} In ${st.abi.integrity.toFixed(2)}` : "ABI 제거",
].join(" · ");
const ocean = {o:"neutral",c:"neutral",e:"neutral",ag:"neutral",n:"neutral"};

function paBand(v) {
  const m = Math.abs(v);
  if (m < 0.15) return "neutral";
  const k = m <= 0.40 ? "slightly" : m <= 0.70 ? "moderately" : "strongly";
  return k;
}
function paLabel(axis, v) {
  const b = paBand(v);
  if (b === "neutral") return "neutral";
  if (axis === "valence") return `${b} ${v > 0 ? "pleasant" : "unpleasant"}`;
  return `${b} ${v > 0 ? "activated" : "deactivated"}`;
}
const abiLevel = (v) => v < 1/3 ? "low" : v < 2/3 ? "medium" : "high";
const fmt = (v) => (v >= 0 ? "+" : "") + Number(v).toFixed(2);

// ── setup panel ──────────────────────────────────────────
function seg(el, onPick) {
  el.querySelectorAll("button").forEach((b) => b.onclick = () => {
    el.querySelectorAll("button").forEach((x) => {
      x.classList.toggle("on", x === b);
      x.setAttribute("aria-pressed", String(x === b));
    });
    onPick(b.dataset.v);
  });
}
function renderOcean() {
  $("oceanRows").innerHTML = OCEAN.map(([k, name]) => `
    <div class="ocean-row"><span>${name}</span>
      <div class="seg" data-axis="${k}">${["low","neutral","high"].map((l) =>
        `<button data-v="${l}" class="${ocean[k]===l?"on":""}">${{low:"Low",neutral:"Neutral",high:"High"}[l]}</button>`).join("")}</div>
    </div>`).join("");
  $("oceanRows").querySelectorAll(".seg").forEach((el) => seg(el, (v) => { ocean[el.dataset.axis] = v; }));
}

const systemNames = {opt:"OPT", pwp:"PWP", patientsim_ocean:"PatientSim-OCEAN", patientsim:"PatientSim"};
const person = id => OPT.personalities.find(p => p.id === id);
const ageGender = p => [p.age + "세", ({M:"남성", F:"여성"})[p.gender] || p.gender].join(" · ");

function preview() {
  system = $("system").value;
  const native = system === "patientsim", opt = system === "opt";
  $("psSetup").hidden = !native;
  $("presetField").hidden = native;
  $("personality").querySelector('[value="custom"]').hidden = !opt;
  if (!opt && $("personality").value === "custom") $("personality").value = "ocean_neutral";
  const custom = $("personality").value === "custom";
  $("oceanRows").hidden = !custom;
  const trait = person($("personality").value);
  const p = OPT.profiles.find(p => p.profile_id === $("caseSel").value);
  $("caseInfo").textContent = ageGender(p);
  $("diagnosis").closest("details").hidden = !p.diagnosis;
  $("diagnosis").textContent = p.diagnosis || "";
  $("traitNote").textContent = native ? "PatientSim 고유의 성격 유형을 사용해요." :
    custom ? "다섯 가지 성향을 각각 조절하세요." : trait.summary;
  $("systemNote").textContent = system === "pwp" ? "첫 대화는 프로필 준비에 시간이 걸릴 수 있어요." : "";
  if (!session) {
    $("previewCase").textContent = p.chiefcomplaint;
    const label = native ? $("personaSel").value : trait?.label || "직접 설정";
    $("previewTrait").textContent = [ageGender(p), systemNames[system], label].join(" · ");
  }
}

function restoreSettings(s) {
  $("settings").disabled = false;
  const v = s.settings;
  $("caseSel").value = v.profile_id;
  $("system").value = v.system;
  if (v.patientsim_persona) $("personaSel").value = v.patientsim_persona;
  else $("personality").value = v.personality;
  if (v.ocean) Object.assign(ocean, v.ocean);
  renderOcean();
  $("seed").value = v.seed;
  $("condSel").value = v.doctor_condition || OPT.doctor_conditions[0];
  $("survey").checked = v.survey;
  $("langSeg").querySelector(`[data-v="${v.language}"]`).click();
  preview();
}

async function init() {
  OPT = await api("options");
  $("patientModel").textContent = OPT.patient_model;
  const fill = (id, rows) => $(id).replaceChildren(...rows.map(([value, label]) => new Option(label,value)));
  fill("caseSel", OPT.profiles.map((p,i) => [p.profile_id, String(i+1).padStart(2, "0") + " · " + p.chiefcomplaint]));
  fill("personality", [...OPT.personalities.map(p => [p.id, p.label]), ["custom","직접 설정 (OCEAN)"]]);
  fill("personaSel", OPT.patientsim_personas.map(p => [p,p]));
  $("personaSel").value = "plain";
  fill("condSel", OPT.doctor_conditions.map(id => [
    id, id.split("_").map(word => word[0].toUpperCase() + word.slice(1)).join(" · ")
  ]));
  $("condField").hidden = !OPT.doctor_models.includes(OPT.patient_model);
  renderOcean();
  seg($("langSeg"), v => { language = v; });
  for (const id of ["caseSel","system","personality","personaSel"]) $(id).onchange = preview;
  preview();
  session = await api("view");
  if (session) {
    restoreSettings(session);
    render();
  }
  refreshButtons();
}

function setBusy(msg) {
  busy = !!msg;
  $("busy").textContent = msg || "";
  refreshButtons();
}
function refreshButtons() {
  const live = session?.status === "active";
  const started = !!session?.doctor_turns;
  const hasSuggestions = live && !!session.settings.doctor_model;
  document.querySelector(".workspace").classList.toggle("live", live);
  $("settings").disabled = busy || live;
  $("startBtn").disabled = busy || live;
  $("startBtn").hidden = live;
  $("closeBtn").hidden = !live;
  $("closeBtn").disabled = busy;
  $("closeBtn").textContent = started ? "대화 종료" : "설정으로 돌아가기";
  $("composer").hidden = !live;
  $("drawer").hidden = !started;
  $("done").hidden = !started || live;
  $("undoFinal").hidden = session?.status !== "finished" || !session.can_undo;
  $("undoFinal").disabled = busy;
  $("draft").disabled = $("sendBtn").disabled = !live || busy;
  $("draft").placeholder = started ? "환자에게 하고 싶은 말을 입력하세요." : "환자에게 건넬 첫 인사를 입력하세요.";
  $("finalBtn").hidden = !started || !session.settings.survey;
  $("finalBtn").disabled = busy;
  $("keyHint").hidden = !$("finalBtn").hidden;
  $("proposeBtn").hidden = !hasSuggestions;
  $("proposeBtn").disabled = busy || !started;
  $("proposeBtn").title = started ? "" : "환자의 첫 답변 후 사용할 수 있어요.";
  $("proposeBtn").textContent = proposal ? "추천 취소" : "발화 추천";
  $("draftNotice").hidden = !hasSuggestions || !proposal;
  $("undoBtn").hidden = !started;
  $("undoBtn").disabled = !session?.can_undo || busy;
  if (!busy) $("startBtn").textContent = started ? "새 대화 시작 →" : "대화 시작 →";
}
const DOTS = `<span class="dots"><span></span><span></span><span></span></span>`;
function showPending(doctorText, source, patientLabel) {
  const box = $("messages");
  box.querySelectorAll(".pending, .empty").forEach(el => el.remove());
  box.insertAdjacentHTML("beforeend",
    `<article class="doctor pending"><small>의사 ${sourceTag(source)}</small><div>${esc(doctorText)}</div></article>
    <article class="pending"><small>환자 · ${patientLabel}</small><div>${DOTS}</div></article>`);
  box.scrollTop = box.scrollHeight;
}
async function run(label, fn) {
  $("chatError").textContent = "";
  setBusy(label);
  try { const v = await fn(); if (v && v.id) { session = v; render(); } return v; }
  catch (e) { $("chatError").textContent = e.message; throw e; }
  finally { setBusy(""); }
}
$("startBtn").onclick = async () => {
  $("setupError").textContent = "";
  if (!$("seed").reportValidity()) return;
  const custom = system === "opt" && $("personality").value === "custom";
  const body = {
    system, language, profile_id: $("caseSel").value, seed: Number($("seed").value || 42),
    personality: custom || system === "patientsim" ? "ocean_neutral" : $("personality").value,
    ocean: custom ? {...ocean} : null,
    survey: $("survey").checked,
    patientsim_persona: $("personaSel").value,
    doctor_model: $("condField").hidden ? null : OPT.patient_model,
    doctor_condition: $("condField").hidden ? null : $("condSel").value,
  };
  try {
    $("startBtn").textContent = "대화 준비 중…";
    await run("대화를 준비하고 있어요…", () => api("start", body));
    $("setupError").textContent = "";
    proposal = null;
    $("draft").value = "";
    $("advanced").open = false;
    window.scrollTo(0,0);
    if (matchMedia("(min-width:741px)").matches) $("draft").focus({preventScroll:true});
  } catch (e) {
    $("setupError").textContent = e.message;
  }
};
$("closeBtn").onclick = async () => {
  if ($("draft").value.trim() && !confirm("보내지 않은 메시지를 지우고 대화를 종료할까요?")) return;
  try {
    await run(session.doctor_turns ? "저장 중…" : "설정으로 돌아가는 중…",
      () => api("close", {}));
    $("draft").value = "";
    proposal = null;
  } catch (_) { /* run displays the error */ }
};
$("proposeBtn").onclick = async () => {
  if (busy || !session?.doctor_turns || session.status !== "active") return;
  if (proposal) {
    if ($("draft").value !== proposal.text && !confirm("추천 문장의 수정 내용을 지우고 이전 입력으로 돌아갈까요?")) return;
    $("draft").value = proposal.previous;
    proposal = null;
  } else {
    const previous = $("draft").value;
    const r = await run("Qwen이 의사 발화를 작성하고 있어요…",
      () => api("propose", {})).catch(() => null);
    if (!r) return;
    proposal = {text: r.text, previous};
    $("draft").value = r.text;
  }
  refreshButtons();
  $("draft").focus({preventScroll:true});
};
$("draft").oninput = () => {
  if (proposal && !$("draft").value.trim()) {
    proposal = null;
    refreshButtons();
  }
};
function draftSource() {
  const text = $("draft").value.trim();
  if (proposal === null) return "human";
  const m = session.settings.doctor_model;
  return text === proposal.text ? `model:${m}` : `model_edited:${m}`;
}
async function send(final) {
  if (busy || session?.status !== "active") return;
  const text = $("draft").value.trim();
  if (!text) { $("chatError").textContent = "의사 발화를 입력하세요."; return; }
  const source = draftSource();
  const savedProposal = proposal;
  $("draft").value = ""; proposal = null;
  showPending(text, source, final ? "최종 계획을 읽고 설문에 답하는 중" : "답변 생성 중");
  await run(final ? "설문 응답 생성 중…" : "환자 응답 생성 중…",
    () => api("send", {text, source, final})).catch(() => {
      $("draft").value = text; proposal = savedProposal; render();
    });
  if (session.status === "active") $("draft").focus({preventScroll:true});
}
$("sendBtn").onclick = () => send(false);
$("finalBtn").onclick = () => send(true);
$("draft").onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
    e.preventDefault(); send(false);
  } };
$("undoBtn").onclick = async () => {
  if (proposal && !confirm("추천 문장을 취소하고 마지막 대화를 되돌릴까요?")) return;
  const restored = await run("되돌리는 중…", () => api("undo", {})).catch(() => null);
  if (restored && proposal) {
    $("draft").value = proposal.previous;
    proposal = null;
    refreshButtons();
  }
};
$("undoFinal").onclick = async () => {
  await $("undoBtn").onclick();
  if (session.status === "active") {
    restoreSettings(session);
    refreshButtons();
  }
};

// ── rendering ────────────────────────────────────────────
function sourceTag(src) {
  if (!src) return "";
  if (src === "greeting") return `<span class="tag">고정 인사</span>`;
  if (src === "human") return "";
  if (src.startsWith("model_edited:")) return `<span class="tag">Qwen 추천 수정</span>`;
  if (src.startsWith("model:")) return `<span class="tag">Qwen 추천</span>`;
  return `<span class="tag">${esc(src)}</span>`;
}
function deltaChips(app) {
  if (!app || !app.delta) return "";
  const mode = modeInfo(sessionMode(session));
  const names = {valence:"P", arousal:"A", ability:"Ab", benevolence:"Be", integrity:"In"};
  return `<span class="deltas">${Object.entries(names).map(([k, s]) => {
    if (app.delta[k] == null) return "";
    const frozen = (k === "valence" || k === "arousal") ? mode.pa : mode.abi;
    if (frozen) return `<span class="delta" title="이 세션에서 고정">${s} 🔒</span>`;
    const d = app.delta[k] || 0;
    return `<span class="delta">${s} ${d > 0 ? "▲" : d < 0 ? "▼" : "·"} ${d === 0 ? "0" : fmt(d)}</span>`;
  }).join("")}</span>`;
}
function appraisalDetails(app, label = "appraisal 근거") {
  if (!app || !(app.delta || app.pa_reasoning || app.abi_reasoning)) return "";
  return `<details class="reason"><summary>${label}</summary>
    ${deltaChips(app)}
    ${app.pa_reasoning ? `<p><b>PA</b> ${esc(app.pa_reasoning)}</p>` : ""}
    ${app.abi_reasoning ? `<p><b>ABI</b> ${esc(app.abi_reasoning)}</p>` : ""}
  </details>`;
}
const initialMessages = $("messages").innerHTML;
$("messages").addEventListener("toggle", (event) => {
  const details = event.target;
  if (!details.matches("details.reason[open]")) return;
  const box = $("messages");
  const bounds = box.getBoundingClientRect();
  const rect = details.getBoundingClientRect();
  if (rect.bottom > bounds.bottom) {
    box.scrollTop += Math.min(rect.bottom - bounds.bottom + 8, rect.top - bounds.top);
  }
}, true);
function render() {
  const s = session, opt = s.settings.system === "opt";
  if (!s.doctor_turns && s.status === "closed") {
    session = null;
    $("messages").innerHTML = initialMessages;
    $("headTitle").textContent = "환자와 자유 대화";
    $("headTurns").textContent = "의사 역할로 환자에게 직접 질문해 보세요.";
    $("headTurns").removeAttribute("title");
    preview();
    refreshButtons();
    return;
  }
  const preset = person(s.settings.personality);
  const label = preset?.label || s.settings.patientsim_persona || "직접 설정";
  const model = opt && sessionMode(s) !== "dynamic" ? modeInfo(sessionMode(s)).label : systemNames[s.settings.system];
  $("headTitle").textContent = [s.case.chiefcomplaint, ageGender(s.case)].join(" · ");
  $("headTurns").textContent = [model, label, s.doctor_turns ? s.doctor_turns + "턴 · 자동 저장됨" : "첫 인사 대기 중"].join(" · ");
  $("headTurns").title = s.doctor_turns ? (s.save_path || "") : "";
  if (!s.doctor_turns) {
    $("messages").innerHTML = `<div class="empty"><h3>환자에게 먼저 인사를 건네세요.</h3>
      <p>첫 메시지를 보내면 환자가 답해요.</p>
      ${s.settings.doctor_model ? "<small>환자가 답한 뒤부터 ‘발화 추천’으로 Qwen 초안을 받을 수 있어요.</small>" : ""}</div>`;
    refreshButtons();
    return;
  }
  let pi = 0;
  const html = s.dialog.map((t) => {
    if (t.role === "Doctor") {
      return `<article class="doctor"><small>의사 ${sourceTag(t.source)}</small><div>${esc(t.content)}</div></article>`;
    }
    const tr = s.trace[pi++] || {};
    const reason = opt ? appraisalDetails(tr.last_appraisal) : "";
    const g = tr.repeat_guard;
    const guardTag = g ? `<span class="tag" title="${esc(g.rejected.map((r) => `${r.kind} ${r.ratio}: ${r.reply}`).join("\n"))}">반복 감지 → 재생성 ${g.retries}회${g.resolved ? "" : " (해결 안 됨)"}</span>` : "";
    return `<article><small>환자 · ${tr.turn}턴 ${guardTag}</small><div>${esc(t.content)}</div>${reason}</article>`;
  });
  if (s.endpoint) {
    const e = s.endpoint, sa = e.state_after_plan;
    html.push(`<div class="endpoint"><h3>진료 종료</h3>
      ${opt && sa ? `<div class="kv">최종 계획 반영 후 상태: ${stateText(sa)}</div>` : ""}
      ${opt ? appraisalDetails(e.plan_observation, "최종 계획 appraisal 근거") : ""}
      <div class="q">환자 설문 · ${esc(e.question)}</div><div class="a">${esc(e.patient_response)}</div></div>`);
  }
  $("messages").innerHTML = html.join("");
  $("messages").scrollTop = $("messages").scrollHeight;

  renderState();
  refreshButtons();
  $("messages").scrollTop = $("messages").scrollHeight;
}
function gauge(label, value, init, min, max, color, bands, ticks, lvl) {
  const pct = (v) => (v - min) / (max - min) * 100;
  const at = (v) => `calc(6px + (100% - 12px) * ${pct(v) / 100})`;
  return `<div class="gauge"><div class="gauge-head"><span>${label}</span><span class="val">${min < 0 ? fmt(value) : value.toFixed(2)}</span></div>
    <div class="gauge-bar">
      ${bands.map(([a, b]) => `<div class="band" style="left:${at(a)};width:calc((100% - 12px) * ${(pct(b) - pct(a)) / 100})"></div>`).join("")}
      ${ticks.map((t) => `<div class="gtick" style="left:${at(t)}"></div>`).join("")}
      ${init !== null ? `<div class="ghost" style="left:${at(init)}" title="초기값 ${init}"></div>` : ""}
      <div class="mark" style="left:${at(value)};background:${color}"></div>
    </div><div class="lvl">${lvl}${init !== null ? ` · 초기 ${min < 0 ? fmt(init) : init.toFixed(2)}` : ""}</div></div>`;
}
function chart(series, min, max, lines) {
  const W = 320, H = 120, L = 26, R = 6, T = 6, B = 16;
  const n = Math.max(2, series[0].values.length);
  const x = (i) => L + (W - L - R) * i / (n - 1);
  const y = (v) => T + (H - T - B) * (1 - (v - min) / (max - min));
  const grid = lines.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" ${v === 0 ? "" : 'stroke-dasharray="3 3"'}/>
    <text x="${L - 4}" y="${y(v) + 3}" text-anchor="end">${Math.abs(v - 1/3) < 1e-6 ? "⅓" : Math.abs(v - 2/3) < 1e-6 ? "⅔" : v}</text>`).join("");
  const xs = Array.from({length: n}, (_, i) => i).filter((i) => n <= 12 || i % Math.ceil(n / 12) === 0)
    .map((i) => `<text x="${x(i)}" y="${H - 3}" text-anchor="middle">${i}</text>`).join("");
  const paths = series.map((s) => `<polyline fill="none" stroke="${s.color}" stroke-width="2" points="${s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")}"/>` +
    s.values.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="2.5" fill="${s.color}"/>`).join("")).join("");
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img">${grid}${xs}${paths}</svg>`;
}
function renderState() {
  const s = session, opt = s.settings.system === "opt";
  $("stateBody").classList.toggle("hidden", !opt);
  if (!opt) {
    const pwp = s.settings.system === "pwp";
    $("stateNote").textContent = pwp
      ? "최근 질문과 관련된 항목 · " + (s.state?.last_relevant_fields?.join(", ") || "없음")
      : "선택한 성격에 따라 응답하며 PA와 ABI는 사용하지 않아요.";
    $("stateSummary").textContent = pwp ? "PWP · 정보 공개 상태" : systemNames[s.settings.system] + " · 고정 성격";
    return;
  }
  const mode = modeInfo(sessionMode(s));
  const frozenNote = mode.pa && mode.abi ? " PA와 ABI는 이 세션에서 고정되어 있습니다 (OPT-static)."
    : mode.pa ? " PA는 이 세션에서 고정되어 있습니다 (🔒)." : mode.abi ? " ABI는 이 세션에서 고정되어 있습니다 (🔒)." : "";
  $("stateNote").textContent = "점: 현재 값 · 빈 원: 초기 값. x축 0 = 초기, n = 환자 n턴 이후 (마지막 점은 최종 계획 반영 후)." + frozenNote;
  const st = (s.endpoint && s.endpoint.state_after_plan) || s.state, init = s.initial_state;
  const sumItem = (name, v, frozen, isPa) => `<span>${name} <b>${isPa ? fmt(v) : v.toFixed(2)}</b>${frozen ? " 🔒" : ""}</span>`;
  $("stateSummary").innerHTML = [
    ...(st.pa ? [sumItem("P", st.pa.valence, mode.pa, true), sumItem("A", st.pa.arousal, mode.pa, true)] : ["<span>PA 제거</span>"]),
    ...(st.abi ? [sumItem("Ab", st.abi.ability, mode.abi, false), sumItem("Be", st.abi.benevolence, mode.abi, false), sumItem("In", st.abi.integrity, mode.abi, false)] : ["<span>ABI 제거</span>"]),
    `<span>${s.endpoint && s.endpoint.state_after_plan ? "최종 계획 반영 후" : `환자 ${s.trace.length}턴 이후`}</span>`,
  ].join("");
  const paBands = [[-0.15, 0.15]], paTicks = [-0.7, -0.4, -0.15, 0.15, 0.4, 0.7];
  const lock = (frozen, name) => frozen ? `🔒 ${name}` : name;
  $("paGauges").innerHTML = !st.pa ? "PA 제거" : PA.map(([k, name, c]) =>
    gauge(lock(mode.pa, name), st.pa[k], init.pa[k], -1, 1, c, paBands, paTicks, paLabel(k, st.pa[k]))).join("");
  $("abiGauges").innerHTML = !st.abi ? "ABI 제거" : ABI.map(([k, name, c]) =>
    gauge(lock(mode.abi, name), st.abi[k], init.abi[k], 0, 1, c, [[1/3, 2/3]], [1/3, 2/3], abiLevel(st.abi[k]))).join("");
  const states = [init, ...s.trace.map((t) => t.state)];
  if (s.endpoint && s.endpoint.state_after_plan) states.push(s.endpoint.state_after_plan);
  $("paChart").innerHTML = !st.pa ? "" : chart(PA.map(([k,,c]) => ({color: c, values: states.map((x) => x.pa[k])})), -1, 1, [-0.7, -0.4, 0, 0.4, 0.7]);
  $("abiChart").innerHTML = !st.abi ? "" : chart(ABI.map(([k,,c]) => ({color: c, values: states.map((x) => x.abi[k])})), 0, 1, [0, 1/3, 2/3, 1]);
}
// ── state drawer (collapse state is remembered per browser) ──
function setDrawer(open) {
  $("drawer").classList.toggle("collapsed", !open);
  $("drawerHead").setAttribute("aria-expanded", String(open));
  $("drawerCaret").textContent = open ? "▾ 접기" : "▸ 펼치기";
  try { localStorage.setItem("playground.drawerOpen", open ? "1" : "0"); } catch (_) {}
}
$("drawerHead").addEventListener("click", () => setDrawer($("drawer").classList.contains("collapsed")));
$("drawerHead").addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("drawerHead").click(); } });
let drawerOpen = false;
try { drawerOpen = localStorage.getItem("playground.drawerOpen") === "1"; } catch (_) {}
setDrawer(drawerOpen);

bootChat(init);
