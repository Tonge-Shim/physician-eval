"use strict";
const $ = id => document.getElementById(id);
const app = $("app");
const apiRoot = document.querySelector('meta[name="study-api"]').content.trim();
let lang = "ko";
let code = "";
let config, state, busy = false, diagnosing = false;
let drafts = {};
const t = (ko, en) => lang === "ko" ? ko : en;
const esc = text => String(text == null ? "" : text).replace(/[&<>"']/g, x =>
  ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[x]);
const patient = label => t("환자 ", "Patient ") + label;
const primary = text => `<button type="submit" class="primary">${text}<span aria-hidden="true">→</span></button>`;

async function api(path, payload, signal) {
  const options = {headers: {}, cache: "no-store", credentials: "omit", redirect: "error", signal};
  // The free ngrok domain otherwise serves an HTML interstitial on browser GETs.
  if (new URL(apiRoot, location.href).hostname.endsWith(".ngrok-free.dev")) {
    options.headers["ngrok-skip-browser-warning"] = "1";
  }
  if (code) options.headers.Authorization = "Bearer " + code;
  if (payload) {
    options.method = "POST";
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(payload);
  }
  const response = await fetch(apiRoot + path, options);
  if (!response.ok) {
    const msg = response.status === 401 ? t("참여 코드를 확인해 주세요.", "Check your access code.") :
      response.status === 409 ? t("진행 상태가 변경됐거나 입력이 올바르지 않습니다. 새로고침 후 확인해 주세요.", "Check your entries or refresh to see the latest saved state.") :
      t("요청을 완료하지 못했습니다. 입력을 확인하고 다시 시도해 주세요.", "Request failed. Check your input and try again.");
    throw new Error(msg);
  }
  return response.json();
}

function notice(err) {
  $("notice").textContent = err.message;
  $("notice").hidden = false;
  clearTimeout(notice.timer);
  notice.timer = setTimeout(() => $("notice").hidden = true, 7000);
}

function loginPage() {
  document.documentElement.lang = lang;
  $("nav").innerHTML = '<button id="language" class="quiet">' + t("English", "한국어") + '</button>';
  $("language").onclick = () => {lang = t("en", "ko"); loginPage();};
  const available = Boolean(config);
  const n = available ? config.cycles : 1;
  const minimum = available ? config.min_history : 6;
  app.innerHTML = `<section class="welcome">
    <div class="intro">
      <div class="eyebrow">PHYSICIAN EVALUATION</div>
      <h1>${t("모의 환자 반응 평가","Realism of Patient Responses")}</h1>
      <p>${t("진료 중 선생님의 말과 행동에 모의 환자가 얼마나 현실적으로 반응하는지 평가해 주세요.", "Evaluate how realistically simulated patients respond to your communication during a consultation.")}</p>
      <div class="visit-overview">
        <strong>${t(`첫 인사 후 최소 ${minimum}턴 문진해 주세요.`, `Ask at least ${minimum} questions after the greeting.`)}</strong>
        ${t("필요하면 더 질문해도 됩니다. 준비되면 진단을 설명하고, 환자의 답변을 받은 뒤 별도로 진료 계획을 제출해 주세요.",
          "You can ask more questions as needed. When ready, explain your diagnosis, wait for the patient’s reply, then submit your plan separately.")}
      </div>
      <ol class="steps">
        <li><b>${t("모의 진료","Consult")}</b>${t("같은 사례의 환자 A, B, C와 차례로 상담합니다.", "Consult patients A, B and C for the same case.")}</li>
        <li><b>${t("개별 평가","Evaluate")}</b>${t("상담을 마칠 때마다 두 문항에 답합니다.", "Answer two questions after each consultation.")}</li>
        <li><b>${t("세 환자 비교","Compare")}</b>${t("세 상담을 돌아보고 환자 반응의 현실성을 비교합니다.", "Review the three visits and rank the patients by how realistic their responses were.")}</li>
      </ol>
    </div>
    <form id="login" class="panel">
      <h2>${t("평가 참여","Join the study")}</h2>
      <p class="muted">${t(`상담 ${6*n}회 · 순위 비교 ${2*n}회`, `${6*n} consultations · ${2*n} rankings`)}</p>
      <label>${t("참여 코드","Access code")}
        <input id="code" type="password" autocomplete="off" required ${available ? "" : "disabled"} placeholder="${t("발급받은 코드 입력","Enter your code")}">
      </label>
      <label>${t("상담 언어","Consultation language")}
        <select id="languageChoice"><option value="ko">한국어</option><option value="en">English</option></select>
      </label>
      ${primary(t("시작하기","Start"))}
      <small>${available
        ? t("같은 코드로 다시 접속하면 저장된 상담부터 이어집니다.", "Use the same code to resume your session.")
        : apiRoot
          ? t("평가 서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.", "The study is unavailable. Please try again shortly.")
          : t("미리보기 화면입니다. 평가 서버 연결 후 참여할 수 있습니다.", "Preview only. Sign-in will be available when the study is connected.")}</small>
      ${!available && apiRoot ? `<button type="button" id="retry" class="outline">${t("다시 연결","Retry connection")}</button>` : ""}
    </form>
  </section>`;
  $("languageChoice").value = lang;
  const button = $("login").querySelector("button");
  button.disabled = !available;
  if ($("retry")) $("retry").onclick = async () => {
    $("retry").disabled = $("language").disabled = true;
    await start();
  };
  if (!available) return;
  $("login").onsubmit = async event => {
    event.preventDefault();
    if (button.disabled) return;
    code = $("code").value.trim();
    if (!code) return notice(new Error(t("참여 코드를 입력해 주세요.", "Enter your access code.")));
    button.disabled = $("language").disabled = true;
    $("notice").hidden = true;
    try {
      state = await api("login", {language:$("languageChoice").value});
      render();
    } catch (err) {
      code = "";
      button.disabled = $("language").disabled = false;
      notice(err);
    }
  };
}

function transcript(messages) {
  return messages.map(m => {
    const dr = m.role === "Doctor";
    return `<article class="${dr ? "doctor" : "patient"}">
      <small>${dr ? t("의사","Doctor") : t("환자","Patient")}</small><div>${esc(m.content)}</div>
    </article>`;
  }).join("");
}

function review(p) {
  return `<details><summary>${patient(p.label)} · ${t("대화 다시 보기","Review conversation")}</summary>
    <div class="review">${transcript(p.messages)}</div></details>`;
}

function visitSteps() {
  return `<ol class="visit-steps">
    <li><strong>${t(`문진 · 최소 ${config.min_history}턴`, `History · at least ${config.min_history} turns`)}</strong>
      ${t("첫 인사는 제외합니다. 질문 하나와 환자의 답변이 한 턴입니다. 필요하면 더 질문하세요.",
        "The greeting doesn’t count. One question and the patient’s reply make one turn. Ask more questions as needed.")}</li>
    <li><strong>${t("진단 설명", "Explain the diagnosis")}</strong>
      ${t("준비되면 ‘진단 단계로 이동’을 누르세요. 진단명은 연구 기록용이며, 환자에게는 설명만 전달됩니다.",
        "When ready, select “Go to diagnosis”. The diagnosis name is for the study record. The patient sees only your explanation.")}</li>
    <li><strong>${t("진료 계획 및 종료", "Submit the plan and finish")}</strong>
      ${t("환자가 진단 설명에 답하면 다음 턴에 진료 계획을 알려 주세요. 계획을 제출하면 상담이 끝납니다.",
        "After the patient replies to your explanation, give your plan in the next turn. Submitting it ends the consultation.")}</li>
  </ol>`;
}

function sidebar() {
  const b = state.briefing;
  const support = state.style === "supportive";
  const progress = ["A","B","C"].map(label =>
    `<span class="${state.label === label ? "current" : !state.label || label < state.label ? "past" : ""}">${patient(label)}</span>`).join("");
  return `<aside>
    <div class="panel case">
      <div class="eyebrow">${t("사례","CASE")} ${String(state.block).padStart(2,"0")} / ${state.blocks}</div>
      <h2>${esc(b.chiefcomplaint)}</h2>
      <p class="muted">${esc(b.age)}${t("세"," years")} · ${esc(b.gender)} · ${esc(b.arrival_transport)}</p>
      <div class="sequence">${progress}</div>
    </div>
    <div class="panel role ${support ? "" : "warm"}">
      <small>${t("이번 상담의 의사 역할","Your communication style")}</small>
      <h3>${support ? "Supportive" : "Dismissive"}</h3>
      <p>${t(...items[state.style])}</p>
      <small>${t("진료의 정확성과 안전성은 유지해 주세요.", "Maintain clinical accuracy and safety.")}</small>
    </div>
    ${state.phase === "history" || state.phase === "plan" ? `<details class="visit-guide">
      <summary>${t("상담 진행 방법", "Consultation instructions")}</summary>
      ${visitSteps()}
    </details>` : ""}
  </aside>`;
}

function chat() {
  const greeting = state.phase === "greeting", plan = state.phase === "plan";
  const min = config.min_history, count = state.history_count;
  const ready = state.phase === "history" && count >= min;
  const historyLabel = count >= min ? t(`문진 ${count}턴`, `History · ${count}`) : t(`문진 ${count}/${min}`, `History ${count}/${min}`);
  const stage = greeting ? 0 : plan ? 3 : diagnosing ? 2 : 1;
  const steps = [t("인사","Greeting"),historyLabel,t("진단","Diagnosis"),t("계획","Plan")];
  const prompt = [
    t("인사와 함께 주된 증상을 물어보세요. 첫 인사는 문진 횟수에 포함되지 않습니다.", "Greet the patient and ask about their chief complaint. The greeting does not count toward history taking."),
    ready ? t("더 질문해도 됩니다. 준비되면 ‘진단 단계로 이동’을 눌러 주세요.", "You can keep asking questions. When ready, select “Go to diagnosis”.")
          : t(`한 번에 한 가지씩 질문해 주세요. 환자의 답변을 ${min-count}번 더 받으면 진단 단계로 이동할 수 있습니다.`, `Ask one question at a time. You can move to diagnosis after ${min-count} more ${min-count === 1 ? "reply" : "replies"}.`),
    t("환자에게는 설명만 전달됩니다. 진단을 제출하면 문진이 끝나고, 환자의 답변을 받은 뒤 계획을 제출합니다.", "Only the explanation is shared. Submitting the diagnosis ends history taking. Enter your plan after the patient replies."),
    t("구체적인 진료 계획을 설명해 주세요. 제출하면 상담이 종료됩니다.", "Describe the next steps. Submitting the plan ends this consultation.")
  ][stage];
  const button = [t("인사 보내기","Send greeting"),t("질문 보내기","Send question"),t("진단 제출","Submit diagnosis"),t("계획 제출 및 종료","Submit plan and finish")][stage];
  return `<section class="panel chat">
    <div class="chat-title"><h2>${patient(state.label)}</h2>
      <div class="track">${steps.map((name,i) => `<span class="${stage===i?"active":stage>i?"passed":""}">${name}</span>`).join("")}</div>
    </div>
    <div id="messages">${greeting ? `<div class="visit-intro">
      <h3>${t("상담 진행 방법","Consultation instructions")}</h3>
      ${visitSteps()}
    </div>` : transcript(state.messages)}</div>
    <form id="action" class="composer">
      <p class="hint">${prompt}</p>
      ${diagnosing ? `<label>${t("진단명 · 연구 기록용","Diagnosis name · research record only")}<input name="diagnosis_name" required maxlength="300"></label><label for="text">${t("환자에게 전달할 진단 설명","Explanation for the patient")}</label>` : ""}
      <textarea required maxlength="8000" id="text" name="text" rows="3" aria-label="${steps[stage]}" placeholder="${t("환자에게 할 말을 입력하세요.","Write what you would say to the patient.")}"></textarea>
      <div class="actions">
        ${ready ? `<button type="button" class="outline" id="diagnose">${diagnosing?t("문진으로 돌아가기","Back to history"):t("진단 단계로 이동","Go to diagnosis")}</button>` : ""}
        ${primary(button)}
      </div>
    </form>
  </section>`;
}

function scale(name, education=false) {
  const low = education ? t("전혀 도움 되지 않음","Not at all helpful") : t("매우 비현실적","Very unrealistic");
  const high = education ? t("매우 도움 됨","Very helpful") : t("매우 현실적","Very realistic");
  return `<div class="scale">${[1,2,3,4,5].map(n =>
    `<label><input type="radio" required name="${name}" value="${n}"><span>${n}</span></label>`).join("")}</div>
    <div class="anchors"><small>${low}</small><small>${high}</small></div>`;
}

function rating() {
  const options = items.errors.map(([id, ko, en, koHelp, enHelp]) =>
    `<label class="choice"><input name="q2" type="checkbox" value="${id}">
      <span><b>${t(ko,en)}</b><small>${t(koHelp,enHelp)}</small></span></label>`).join("");
  return `<h2>${patient(state.label)} · ${t("상담 평가","Consultation rating")}</h2>
    ${review(state)}
    <fieldset><legend>Q1. ${t(...items.q1)}</legend>${scale("q1")}</fieldset>
    <fieldset><legend>Q2. ${t(...items.q2)}</legend>
      <p class="hint">${t("해당하는 항목을 모두 선택해 주세요.", "Select all that apply.")}</p>
      ${options}
      <textarea name="other" hidden disabled rows="2" maxlength="2000" aria-label="${t("기타 이유","Other reason")}"></textarea>
    </fieldset>`;
}

function rankOptions(name, choices) {
  return `<div class="rank-options">${choices.map(([value, text]) =>
    `<label><input type="radio" name="${name}" value="${value}" required><span>${text}</span></label>`
  ).join("")}</div>`;
}

function ranking() {
  return `<h2>${t("세 환자 비교","Compare three patients")}</h2>
    <p>${t(...items.ranking)}</p>
    ${state.patients.map(review).join("")}
    <fieldset>
      <legend>1. ${t("누구의 반응이 가장 현실적이었나요?", "Whose responses were the most realistic?")}</legend>
      ${rankOptions("best", state.patients.map(({label}) => [label, patient(label)]))}
      <label class="choice"><input name="best" type="radio" value="tie">
        <span><b>${t("공동 1위","Tie for first")}</b>
        <small>${t("가장 현실적이라고 느낀 환자가 둘 이상이에요.", "Two or more patients tied for the most realistic responses.")}</small></span>
      </label>
      <label class="choice"><input name="best" type="radio" value="undecidable">
        <span><b>${t("비교 판단이 어려움","Unable to compare")}</b>
        <small>${t("세 환자의 순위를 판단할 근거가 부족해요.", "I don't have enough information to rank the patients.")}</small></span>
      </label>
    </fieldset>
    <div id="followup"></div>
    <output id="comparison" hidden></output>
    <label>${t("판단 근거 (선택)","Reason for your decision (optional)")}
    <textarea rows="3" name="reason" maxlength="4000"></textarea></label>`;
}

function followup(best) {
  if (best === "undecidable") return "";
  const [a, b] = ["A","B","C"].filter(label => label !== best);
  const [question, options] = best === "tie" ? [
    t("어떤 환자들이 공동 1위인가요?", "Which patients tied for first?"),
    [["AB","A = B"], ["AC","A = C"], ["BC","B = C"], ["ABC",t("세 환자 모두 동점","All three tied")]]
  ] : [
    t(`남은 ${a}와 ${b} 중 누구의 반응이 더 현실적이었나요?`, `Whose responses were more realistic, ${a}’s or ${b}’s?`),
    [[a,patient(a)], [b,patient(b)], [a+b,t("두 환자 동점","Both tied")]]
  ];
  return `<fieldset><legend>2. ${question}</legend>${rankOptions("next", options)}</fieldset>`;
}

// Each choice is a group of tied labels. Any unselected patient comes last.
function comparison(form) {
  const best = form.get("best"), next = form.get("next");
  if (best === "undecidable") return {undecidable:true, ranks:{}, preview:t("비교 판단이 어려움","Unable to compare")};
  if (!best || !next) return null;
  const groups = best === "tie" ? [next] : [best, next];
  const last = ["A","B","C"].find(label => !groups.some(group => group.includes(label)));
  if (last) groups.push(last);
  const ranks = {};
  groups.forEach((group, i) => {
    for (const label of group) ranks[label] = i + 1;
  });
  return {undecidable:false, ranks, preview:groups.map(group => [...group].join(" = ")).join(" > ")};
}

function bindRanking(form) {
  const save = form.querySelector(".primary");
  const preview = $("comparison");
  save.disabled = true;
  form.addEventListener("change", event => {
    if (event.target.name === "best") $("followup").innerHTML = followup(event.target.value);
    const result = comparison(new FormData(form));
    save.disabled = !result;
    preview.hidden = !result;
    preview.textContent = result ? t("선택 결과  ", "Your selection  ") + result.preview : "";
  });
}

function feedback() {
  return `<h2>${t("상담 후 피드백","Post-consultation feedback")}</h2>
    <p>${t("순위가 저장되었습니다. 각 환자의 대화와 사후 설문 답변을 확인해 주세요.", "Your ranking was saved. Review each conversation and the patient's survey response.")}</p>
    ${state.patients.map(p => `<section class="feedback">
      ${review(p)}
      <p class="hint">${esc(p.survey.question)}</p>
      <blockquote>${esc(p.survey.patient_response)}</blockquote>
      ${state.q3 ? `<fieldset><legend>Q3 · ${patient(p.label)}<br>${t(...items.q3)}</legend>${scale(p.label,true)}</fieldset>` : ""}
    </section>`).join("")}`;
}

function questionnaire() {
  const section = {rating,ranking,feedback}[state.phase];
  return `<form id="action" class="panel questionnaire">
    ${section()}<div class="actions"><small>${t("제출한 응답은 수정할 수 없습니다.", "Submitted answers are final.")}</small>
    ${primary(t("저장하고 계속","Save and continue"))}</div></form>`;
}

function handleForm(event) {
  event.preventDefault();
  const form = new FormData(event.target);
  const values = Object.fromEntries(form);
  if (state.phase === "rating") {
    const q2 = form.getAll("q2");
    if (!q2.length || (q2.includes("other") && !values.other.trim())) {
      return notice(new Error(t("Q2 응답을 완료해 주세요.", "Please complete Q2.")));
    }
    return submit({kind:"rating", q1:Number(values.q1), q2, other:values.other || ""});
  }
  if (state.phase === "ranking") {
    const result = comparison(form);
    if (!result) return;
    return submit({kind:"ranking", undecidable:result.undecidable, ranks:result.ranks, reason:values.reason});
  }
  if (state.phase === "feedback") {
    const q3 = state.q3 ? Object.fromEntries(state.patients.map(({label}) => [label, Number(values[label])])) : {};
    return submit({kind:"feedback", q3});
  }
  if (!values.text.trim() || (diagnosing && !values.diagnosis_name.trim())) {
    return notice(new Error(t("입력 내용을 확인해 주세요.", "Please check your entries.")));
  }
  const kind = diagnosing ? "diagnosis" : state.phase === "plan" ? "plan" : "message";
  if (kind === "diagnosis" && !confirm(t("문진을 마치고 환자에게 진단 설명을 보낼까요?", "End history taking and send the diagnosis explanation?"))) return;
  if (kind === "plan" && !confirm(t("진료 계획을 제출하고 상담을 종료할까요?", "Submit the plan and end this consultation?"))) return;
  submit({kind,...values});
}

function bindSurvey() {
  const form = $("action");
  if (state.phase === "rating") {
    const boxes = Array.from(form.querySelectorAll('[name="q2"]'));
    boxes.forEach(box => box.onchange = () => {
      if (box.checked) boxes.forEach(other => {
        if ((box.value === "none") !== (other.value === "none")) other.checked = false;
      });
      const other = form.elements.other;
      const show = boxes.some(x => x.checked && x.value === "other");
      other.hidden = other.disabled = !show;
      other.required = show;
      if (show && box.value === "other") other.focus();
    });
  }
  if (state.phase === "ranking") bindRanking(form);
}

async function submit(payload) {
  if (busy) return;
  busy = true;
  const form = $("action");
  form.inert = true;
  $("logout").disabled = true;
  $("notice").hidden = true;
  const area = $("messages");
  const waiting = document.createElement("div");
  waiting.className = "waiting";
  waiting.textContent = area ? t("응답을 준비하고 있어요…","Preparing the response…") : t("저장 중…","Saving…");
  if (area && payload.text) {
    area.insertAdjacentHTML("beforeend", transcript([{role:"Doctor",content:payload.text}]));
  }
  (area || form).appendChild(waiting);
  if (area) area.scrollTop = area.scrollHeight;
  try {
    state = await api("action", {...payload,revision:state.revision});
    diagnosing = false;
    drafts = {};
    busy = false;
    render();
  } catch (err) {
    busy = false;
    form.inert = false;
    $("logout").disabled = false;
    waiting.remove();
    if (area && payload.text) area.lastElementChild.remove();
    notice(err);
  }
}

function render() {
  lang = state.language;
  document.documentElement.lang = lang;
  $("nav").innerHTML = `<small>${t("상담","Visits")} ${state.completed} / ${3*state.blocks}</small>
    <button id="logout" class="quiet">${t("나가기","Sign out")}</button>`;
  $("logout").onclick = () => {
    code = "";
    state = null;
    drafts = {};
    diagnosing = false;
    $("notice").hidden = true;
    loginPage();
  };
  if (state.phase === "done") {
    code = "";
    app.innerHTML = `<section class="panel end"><div class="eyebrow">✓ COMPLETE</div>
      <h1>${t("평가를 마쳤습니다","Study complete")}</h1><p>${t("모든 응답이 저장되었습니다. 참여해 주셔서 감사합니다.", "All responses have been saved. Thank you for your time.")}</p></section>`;
    window.scrollTo(0,0);
    return;
  }
  const clinical = ["greeting","history","plan"].includes(state.phase);
  app.innerHTML = `<div class="workspace">${sidebar()}${clinical ? chat() : questionnaire()}</div>`;
  $("action").onsubmit = handleForm;
  if (clinical) {
    const area = $("messages");
    if (state.phase !== "greeting") area.scrollTop = area.scrollHeight;
    if ($("diagnose")) {
      const key = diagnosing ? "diagnosis" : "history";
      for (const [name, value] of Object.entries(drafts[key] || {})) {
        $("action").elements[name].value = value;
      }
      $("diagnose").onclick = () => {
        drafts[key] = Object.fromEntries(new FormData($("action")));
        diagnosing = !diagnosing;
        render();
      };
    }
    $("text").onkeydown = event => {
      if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.isComposing) $("action").requestSubmit();
    };
    if (matchMedia("(min-width: 800px)").matches) {
      $("action").querySelector("input,textarea").focus({preventScroll:true});
    }
  } else bindSurvey();
  if (!clinical || state.phase === "greeting") window.scrollTo(0,0);
}

async function start() {
  if (apiRoot) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const url = new URL(apiRoot, location.href);
      const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
      if (!apiRoot.endsWith("/") || url.search || url.hash || url.username || url.password ||
          (url.protocol !== "https:" && !(local && url.protocol === "http:"))) {
        throw new Error("Invalid study API address");
      }
      const settings = await api("study/config", null, controller.signal);
      if (settings.mock === false && settings.auto_doctor === false &&
          Array.isArray(settings.test_codes) && settings.test_codes.length === 0 &&
          Number.isInteger(settings.cycles) && settings.cycles > 0 &&
          Number.isInteger(settings.min_history) && settings.min_history > 0) {
        config = settings;
      }
    } catch {
      // Keep sign-in disabled until a participant service is available.
    } finally {
      clearTimeout(timeout);
    }
  }
  loginPage();
}
start();
