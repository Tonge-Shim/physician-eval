"use strict";
const $ = id => document.getElementById(id);
const app = $("app");
const apiRoot = document.querySelector('meta[name="study-api"]').content.trim();
let lang = "ko";
let code = "";
let config, state, busy = false, diagnosing = false;
let drafts = {};
// Each entry point starts the same consultation and survey UI.
const ui = {};
const t = (ko, en) => lang === "ko" ? ko : en;
const esc = text => String(text == null ? "" : text).replace(/[&<>"']/g, x =>
  ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[x]);
const patient = label => t("환자 ", "Patient ") + label;
const primary = text => `<button type="submit" class="primary">${text}<span aria-hidden="true">→</span></button>`;

async function api(path, payload, signal, accessCode = code) {
  const options = {headers: {}, cache: "no-store", credentials: "omit", redirect: "error", signal};
  // The free ngrok domain otherwise serves an HTML interstitial on browser GETs.
  if (new URL(apiRoot, location.href).hostname.endsWith(".ngrok-free.dev")) {
    options.headers["ngrok-skip-browser-warning"] = "1";
  }
  if (accessCode) options.headers.Authorization = "Bearer " + accessCode;
  if (payload) {
    options.method = "POST";
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(payload);
  }
  const response = await fetch(apiRoot + path, options);
  if (!response.ok) {
    if (ui.explainError) await ui.explainError(response, payload);
    const msg = response.status === 401 ? (config && config.named_login
      ? t("이름과 참여 코드를 확인해 주세요. 기존 코드만 받았다면 이름을 비워 주세요.", "Check your name and code. For a code-only invitation, leave the name blank.")
      : t("참여 코드를 확인해 주세요.", "Check your access code.")) :
      response.status === 409 ? t("진행 상태가 변경됐거나 입력이 올바르지 않습니다. 새로고침 후 확인해 주세요.", "Check your entries or refresh to see the latest saved state.") :
      t("요청을 완료하지 못했습니다. 입력을 확인하고 다시 시도해 주세요.", "Request failed. Check your input and try again.");
    throw new Error(msg);
  }
  return response.json();
}

function notice(err, success = false) {
  $("notice").classList.toggle("success", success);
  $("notice").textContent = success ? err : err.message;
  $("notice").hidden = false;
  clearTimeout(notice.timer);
  notice.timer = setTimeout(() => $("notice").hidden = true, 7000);
}

function loginPage(loading = false) {
  document.documentElement.lang = lang;
  $("nav").innerHTML = '<button id="language" class="quiet">' + t("English", "한국어") + '</button>';
  $("language").onclick = () => {lang = t("en", "ko"); loginPage(loading);};
  const previous = $("code") && $("code").value;
  const previousName = $("participant-name") && $("participant-name").value;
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
        ${t("필요하면 더 질문해도 됩니다. 준비되면 환자에게 어떤 질환이 의심되는지 설명해 주세요. 환자의 답변을 받은 뒤 진료 계획을 별도로 제출해 주세요.",
          "Ask more questions as needed. When ready, tell the patient which condition you suspect. Wait for their reply, then submit your plan separately.")}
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
      ${available && config.named_login ? `<label>${t("이름", "Name")}
        <input id="participant-name" type="text" maxlength="80" autocomplete="off" spellcheck="false"
          placeholder="${t("등록한 이름 입력", "Enter your registered name")}">
        <small>${t("기존 참여 코드만 받으신 분은 이름을 비워 주세요.", "If you received a code only, leave this blank.")}</small>
      </label>` : ""}
      <label>${t("참여 코드","Access code")}
        <input id="code" type="password" autocomplete="off" required ${available ? "" : "disabled"} placeholder="${t("발급받은 코드 입력","Enter your code")}">
      </label>
      <label>${t("상담 언어","Consultation language")}
        <select id="languageChoice"><option value="ko">한국어</option><option value="en">English</option></select>
      </label>
      ${primary(t("시작하기","Start"))}
      <small>${loading ? t("평가 서버에 연결 중입니다.", "Connecting to the study…") : available
        ? t("같은 코드로 다시 접속하면 저장된 상담부터 이어집니다.", "Use the same code to resume your session.")
        : apiRoot
          ? t("평가 서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.", "The study is unavailable. Please try again shortly.")
          : t("미리보기 화면입니다. 평가 서버 연결 후 참여할 수 있습니다.", "Preview only. Sign-in will be available when the study is connected.")}</small>
      ${!loading && !available && apiRoot ? `<button type="button" id="retry" class="outline">${t("다시 연결","Retry connection")}</button>` : ""}
    </form>
  </section>`;
  $("languageChoice").value = lang;
  if ($("participant-name")) {
    $("participant-name").value = previousName || "";
    $("code").value = previous || "";
  }
  if (ui.exampleLink) ui.exampleLink();
  const button = $("login").querySelector("button");
  button.disabled = !available;
  if ($("retry")) $("retry").onclick = async () => {
    $("retry").disabled = $("language").disabled = true;
    await start();
  };
  if (!available) return;
  if (ui.loginForm) ui.loginForm(previous);
  $("login").onsubmit = async event => {
    event.preventDefault();
    if (button.disabled) return;
    code = $("code").value.trim();
    if (!code) return notice(new Error(t("참여 코드를 입력해 주세요.", "Enter your access code.")));
    button.disabled = $("language").disabled = true;
    $("notice").hidden = true;
    try {
      const params = {language:$("languageChoice").value};
      if (ui.prepareLogin) ui.prepareLogin(params);
      const name = $("participant-name");
      if (name) code = await ui.signInToken(name.value, code);
      state = await api("login", params);
      if (ui.signedIn) ui.signedIn();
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

function groupedTranscript(p) {
  const phases = {
    greeting:t("첫 인사","Greeting"), history:t("문진","History"),
    diagnosis:t("진단 설명","Diagnosis") + (p.diagnosis ? " · " + esc(p.diagnosis) : ""),
    plan:t("진료 계획","Plan")
  };
  return p.messages.map((message, i) => {
    const heading = !i || p.messages[i-1].phase !== message.phase
      ? `<div class="phase-heading">${phases[message.phase]}</div>` : "";
    return heading + transcript([message]);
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
      ${t("준비되면 ‘진단 단계로 이동’을 누르세요. 연구 기록용 진단명을 입력한 뒤, 환자에게 전달할 설명에도 어떤 질환이 의심되는지 꼭 포함해 주세요.",
        "When ready, select “Go to diagnosis”. Enter your working diagnosis for the study record, then include the condition you suspect in your explanation to the patient.")}</li>
    <li><strong>${t("진료 계획 및 종료", "Submit the plan and finish")}</strong>
      ${t("환자가 진단 설명에 답하면 다음 턴에 진료 계획을 알려 주세요. 계획을 제출하면 상담이 끝납니다.",
        "After the patient replies to your explanation, give your plan in the next turn. Submitting it ends the consultation.")}</li>
  </ol>`;
}

function sidebar(state) {
  const b = state.briefing;
  const support = state.style === "supportive";
  const role = items[state.style];
  const progress = ["A","B","C"].map(label =>
    `<span class="${state.label === label ? "current" : !state.label || label < state.label ? "past" : ""}">${patient(label)}</span>`).join("");
  return `<aside>
    <div class="panel case">
      <div class="eyebrow">${t("사례","CASE")} ${String(state.block).padStart(2,"0")} / ${state.blocks}</div>
      <h2>${esc(b.chiefcomplaint)}</h2>
      <p class="muted">${esc(b.age)}${t("세"," years")} · ${esc(b.gender)} · ${esc(b.arrival_transport)}</p>
      ${b.trait_summary ? `<div class="case-trait">
        <div class="trait-heading">
          <span>${t("환자 성향", "Temperament")}</span>
          ${b.trait_label ? `<strong lang="en">${esc(b.trait_label)}</strong>` : ""}
        </div>
        <p>${esc(b.trait_summary)}</p>
      </div>` : ""}
      <div class="sequence">${progress}</div>
    </div>
    <div class="panel role ${support ? "" : "warm"}">
      <small>${t("이번 상담의 의사 역할","Your communication style")}</small>
      <h3>${support ? "Supportive" : "Dismissive"}</h3>
      <p>${t(...role.approach)}</p>
      <ul class="role-steps">
        <li><strong>${t("문진","History")}</strong> ${t(...role.history)}</li>
        <li><strong>${t("진단","Diagnosis")}</strong> ${t(...role.diagnosis)}</li>
        <li><strong>${t("계획","Plan")}</strong> ${t(...role.plan)}</li>
      </ul>
      <details class="role-example">
        <summary>${t("문진 대화 예시","Example exchange")}</summary>
        <p><strong>${t("환자","Patient")}</strong> “${t(...items.examplePatient)}”</p>
        <p><strong>${t("의사","Doctor")}</strong> “${t(...role.example)}”</p>
      </details>
      <small>${t("진료의 정확성과 안전성은 유지해 주세요.", "Maintain clinical accuracy and safety.")}</small>
    </div>
    ${state.phase === "history" || state.phase === "plan" ? `<details class="visit-guide">
      <summary>${t("상담 진행 방법", "Consultation instructions")}</summary>
      ${visitSteps()}
    </details>` : ""}
  </aside>`;
}

function chat(state, diagnosing) {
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
    t("환자에게 어떤 질환이 의심되는지 직접 설명해 주세요. 진단명은 연구 기록용으로 별도 저장되며, 환자에게는 아래에 작성한 설명만 전달됩니다.",
      "Tell the patient which condition you suspect. The diagnosis name is saved separately for the study. The patient sees only the explanation you write below."),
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
      <p class="hint" id="turn-hint">${prompt}</p>
      ${diagnosing ? `<label>${t("진단명 (연구 기록용)","Diagnosis name (study record only)")}
        <input name="diagnosis_name" required maxlength="300" aria-describedby="turn-hint"></label>
        <label for="text">${t("환자에게 전달할 진단 설명 (진단 내용 포함)","Explanation for the patient (include your working diagnosis)")}</label>` : ""}
      <textarea required maxlength="8000" id="text" name="text" rows="3" aria-describedby="turn-hint"
        ${diagnosing ? "" : `aria-label="${steps[stage]}"`} placeholder="${t("환자에게 할 말을 입력하세요.","Write what you would say to the patient.")}"></textarea>
      <div class="actions">
        <small class="key-hint">${t("Enter 전송 · Shift+Enter 줄바꿈", "Enter to send · Shift+Enter for a new line")}</small>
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

function rating(state) {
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

function ranking(state) {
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

function feedback(state) {
  return `<h2>${t("상담 후 피드백","Post-consultation feedback")}</h2>
    <p>${t("순위가 저장되었습니다. 각 환자의 대화와 사후 설문 답변을 확인해 주세요.", "Your ranking was saved. Review each conversation and the patient's survey response.")}</p>
    ${state.patients.map(p => `<section class="feedback">
      ${review(p)}
      <p class="hint">${esc(p.survey.question)}</p>
      <blockquote>${esc(p.survey.patient_response)}</blockquote>
      ${state.q3 ? `<fieldset><legend>Q3 · ${patient(p.label)}<br>${t(...items.q3)}</legend>${scale(p.label,true)}</fieldset>` : ""}
    </section>`).join("")}`;
}

function questionnaire(state) {
  const section = {rating,ranking,feedback}[state.phase];
  const hint = state.phase === "feedback"
    ? t("피드백 문항은 제출 후 수정할 수 없습니다.", "Feedback is final once submitted.")
    : t("개별 평가와 순위는 완료 후에도 수정할 수 있습니다.", "You can edit ratings and rankings even after completion.");
  return `<form id="action" class="panel questionnaire">
    ${section(state)}<div class="actions"><small>${hint}</small>
    ${primary(state.phase === "ranking" ? t("순위 저장하고 계속", "Save ranking and continue") : t("저장하고 계속","Save and continue"))}</div></form>`;
}

function ratingAnswer(form, onError = notice) {
  const q2 = form.getAll("q2");
  const other = form.get("other") || "";
  if (!q2.length || (q2.includes("other") && !other.trim())) {
    onError(new Error(t("Q2 응답을 완료해 주세요.", "Please complete Q2.")));
    return null;
  }
  return {kind:"rating", q1:Number(form.get("q1")), q2, other};
}

function handleForm(event) {
  event.preventDefault();
  const form = new FormData(event.target);
  const values = Object.fromEntries(form);
  if (state.phase === "rating") {
    const answer = ratingAnswer(form);
    if (answer) return submit(answer);
    return;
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

function bindSurvey(phase = state.phase, form = $("action")) {
  if (phase === "rating") {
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
  if (phase === "ranking") bindRanking(form);
}

async function submit(payload, progress, onResult) {
  if (busy) return;
  busy = true;
  const form = $("action");
  form.inert = true;
  $("logout").disabled = true;
  if (ui.controls) ui.controls();
  $("notice").hidden = true;
  const area = $("messages");
  const waiting = document.createElement("div");
  waiting.setAttribute("role", "status");
  waiting.className = "waiting";
  waiting.textContent = progress || (payload.kind === "plan"
    ? t("상담을 마무리하고 있어요…", "Finishing the consultation…")
    : area ? t("응답을 준비하고 있어요…","Preparing the response…") : t("저장 중…","Saving…"));
  const sending = area && payload.text;
  const intro = area && area.querySelector(".visit-intro");
  let outgoing;
  if (sending) {
    form.elements.text.value = "";
    if (form.elements.diagnosis_name) form.elements.diagnosis_name.value = "";
    if (intro) intro.hidden = true;
    area.insertAdjacentHTML("beforeend", transcript([{role:"Doctor",content:payload.text}]));
    outgoing = area.lastElementChild;
  }
  (area || form).appendChild(waiting);
  if (area) area.scrollTop = area.scrollHeight;
  try {
    const result = await api("action", {...payload,revision:state.revision});
    if (onResult) {
      waiting.remove();
      busy = form.inert = $("logout").disabled = false;
      if (ui.controls) ui.controls();
      onResult(result);
      return;
    }
    state = result;
    diagnosing = false;
    drafts = {};
    busy = false;
    render();
  } catch (err) {
    busy = false;
    form.inert = false;
    $("logout").disabled = false;
    waiting.remove();
    if (sending) {
      outgoing.remove();
      if (intro) intro.hidden = false;
      form.elements.text.value = payload.text;
      if (form.elements.diagnosis_name) form.elements.diagnosis_name.value = payload.diagnosis_name;
      form.elements.text.focus({preventScroll:true});
    }
    if (ui.requestFailed) ui.requestFailed();
    notice(err);
  }
}

function completion() {
  return `<section class="panel end"><div class="eyebrow">✓ COMPLETE</div>
    <h1>${t("평가를 마쳤습니다","Study complete")}</h1><p>${t("모든 응답이 저장되었습니다. 참여해 주셔서 감사합니다.", "All responses have been saved. Thank you for your time.")}</p></section>`;
}

function attachVisits() {
  if (!state.completed) return;
  const panel = app.querySelector(".case, .end");
  panel.insertAdjacentHTML("beforeend", `<button type="button" class="outline" id="visits">
    ${state.phase === "done" ? t("평가 및 순위 확인·수정", "Review and edit answers") : t("← 이전 평가 및 순위", "← Previous assessments")}</button>`);
  $("visits").onclick = () => openVisits();
  if (["rating","ranking"].includes(state.phase)) {
    const actions = $("action").querySelector(".actions");
    actions.insertAdjacentHTML("afterbegin", `<button type="button" id="previous-assessment" class="outline">← ${t("이전", "Back")}</button>`);
    $("previous-assessment").onclick = () => openVisits();
  }
  app.querySelectorAll(".sequence span.past").forEach((span, index) => {
    const label = "ABC"[index];
    const button = document.createElement("button");
    button.type = "button";
    button.className = "visit-link";
    button.textContent = patient(label);
    button.title = t("대화와 평가 보기", "View conversation and rating");
    button.onclick = () => openVisits(label);
    span.replaceWith(button);
  });
  if (state.phase !== "ranking") return;
  app.querySelectorAll("#action > details").forEach((details, i) => {
    const row = document.createElement("div");
    row.className = "visit-row";
    details.replaceWith(row);
    row.append(details);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "outline";
    button.textContent = t("평가 수정", "Edit rating");
    button.setAttribute("aria-label", patient(state.patients[i].label) + " · " + button.textContent);
    button.onclick = () => openVisits(state.patients[i].label);
    row.append(button);
  });
}

function fillSavedAssessment(form, step, block) {
  const set = (name, value) => {
    for (const input of form.querySelectorAll("input")) {
      if (input.name === name && input.value === String(value)) input.checked = true;
    }
  };
  if (step.phase === "rating" && step.p.rating) {
    const answer = step.p.rating;
    set("q1", answer.q1);
    answer.q2.forEach(value => set("q2", value));
    form.elements.other.required = answer.q2.includes("other");
    form.elements.other.hidden = form.elements.other.disabled = !form.elements.other.required;
    form.elements.other.value = answer.other;
  } else if (step.phase === "ranking" && block.ranking) {
    const {ranks,reason,undecidable} = block.ranking;
    const group = n => ["A","B","C"].filter(label => ranks[label] === n).join("");
    const first = group(1);
    const best = undecidable ? "undecidable" : first.length > 1 ? "tie" : first;
    set("best", best);
    $("followup").innerHTML = followup(best);
    set("next", best === "tie" ? first : group(2));
    form.elements.reason.value = reason;
    $("comparison").hidden = false;
    $("comparison").textContent = comparison(new FormData(form)).preview;
  } else if (step.phase === "feedback" && block.feedback) {
    Object.entries(block.feedback).forEach(([label, score]) => set(label, score));
  }
}

// Hold the in-progress form and its listeners while showing a saved assessment.
async function openVisits(label, blockNumber = state.block) {
  if (busy || (ui.running && ui.running()) || $("visit-screen")) return;
  const header = document.querySelector("header");
  const trigger = document.activeElement;
  const scroll = [window.scrollX, window.scrollY];
  const messages = $("messages"), top = messages && messages.scrollTop;
  let data;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  const loading = document.createElement("div");
  loading.className = "waiting visit-loading";
  loading.setAttribute("role", "status");
  loading.textContent = t("이전 평가를 불러오는 중입니다…", "Loading previous assessments…");
  document.body.append(loading);
  $("notice").hidden = true;
  app.inert = header.inert = true;
  try {
    data = await api("visits", null, controller.signal);
    if (data.revision !== state.revision || !data.visits.length) {
      throw new Error(t("진행 상태가 변경됐습니다. 새로고침 후 다시 확인해 주세요.", "Your session changed. Refresh to see the latest visits."));
    }
  } catch (err) {
    notice(controller.signal.aborted || err instanceof TypeError
      ? new Error(t("이전 평가를 불러오지 못했습니다. 연결을 확인하고 다시 눌러 주세요.",
        "Could not load previous assessments. Check your connection and try again."))
      : err);
    return;
  } finally {
    clearTimeout(timeout);
    loading.remove();
    app.inert = header.inert = false;
  }

  const steps = [];
  for (const visit of data.visits) {
    steps.push({phase:"rating", p:visit, block:visit.block});
    if (visit.label === "C" && visit.ranking) {
      steps.push({phase:"ranking", block:visit.block});
    }
  }
  const live = Array.from(app.childNodes);
  const done = state.phase === "done";
  const returnText = done ? t("완료 화면으로", "Back to completion") : t("현재 화면으로", "Resume study");
  header.hidden = true;
  $("notice").hidden = true;
  app.innerHTML = `<nav class="visit-nav" aria-label="${t("지난 평가", "Past assessments")}">
    <button class="outline" id="visit-prev">← ${t("이전", "Previous")}</button>
    <select id="visit-choice" aria-label="${t("사례와 평가 선택", "Choose case and assessment")}"></select>
    <button class="outline" id="visit-next">${t("다음", "Next")} →</button>
    <button class="quiet" id="visit-return"></button>
    <button class="primary" id="visit-confirm" form="action" type="submit" hidden>${t("변경 확정", "Confirm changes")}</button>
  </nav><div id="visit-screen"></div>`;
  const screen = $("visit-screen"), menu = $("visit-choice");
  const back = $("visit-prev"), next = $("visit-next"), exit = $("visit-return"), confirmEdit = $("visit-confirm");
  let position, dirty = false;
  const find = (block, key) => steps.findIndex(s => s.block === block && (s.p ? s.p.label : "ranking") === key);
  for (const [i, step] of steps.entries()) {
    const v = step.p || steps[i - 1].p;
    const style = v.style === "supportive" ? "Supportive" : "Dismissive";
    const prefix = state.blocks > 2 ? t(`사이클 ${v.cycle}`, `Cycle ${v.cycle}`) : t(`사례 ${v.block}`, `Case ${v.block}`);
    const title = step.p ? patient(v.label) + t(" 평가", " rating") : t("세 환자 순위", "Ranking");
    menu.add(new Option([prefix, style, title].join(" · "), i));
  }

  function resume() {
    document.removeEventListener("keydown", escape);
    $("notice").hidden = true;
    app.replaceChildren(...live);
    header.hidden = false;
    if (messages) messages.scrollTop = top;
    trigger.focus({preventScroll:true});
    window.scrollTo(...scroll);
  }
  function escape(event) {
    if (event.key === "Escape" && !busy && !dirty) resume();
  }
  function show(index) {
    if (index === steps.length) return resume();
    position = index;
    menu.value = index;
    const step = steps[index];
    const patients = data.visits.filter(v => v.block === step.block);
    const first = patients[0];
    const view = {block:step.block, blocks:state.blocks, cycle:first.cycle, style:first.style,
      phase:step.phase, briefing:first.briefing, patients, ranking:first.ranking};
    if (step.p) Object.assign(view, {label:step.p.label, messages:step.p.messages});
    screen.innerHTML = `<div class="workspace">${sidebar(view)}
      <form id="action" class="panel questionnaire" autocomplete="off">
        ${step.p ? rating(view) : ranking(view)}
        <div class="actions">
          <small>${t("답을 바꾼 뒤 ‘변경 확정’을 누르면 저장됩니다.", "Choose Confirm changes to save an edit.")}</small>
          <button type="submit" class="primary"></button>
        </div>
      </form></div>`;
    const form = $("action"), advance = form.querySelector(".primary");
    bindSurvey(step.phase, form);
    fillSavedAssessment(form, step, view);
    screen.querySelectorAll(".sequence span").forEach((span, i) => {
      if (!patients[i] || patients[i] === step.p) return;
      const button = document.createElement("button");
      button.className = "visit-link";
      button.textContent = patient(patients[i].label);
      button.onclick = () => show(find(step.block, patients[i].label));
      span.replaceWith(button);
    });
    const values = () => new URLSearchParams(new FormData(form)).toString();
    const original = values();
    function sync() {
      dirty = values() !== original;
      menu.disabled = dirty;
      back.disabled = dirty || position === 0;
      next.disabled = dirty || position === steps.length-1;
      screen.querySelector(".sequence").inert = dirty;
      exit.textContent = dirty ? t("수정 취소", "Cancel edit") : returnText;
      confirmEdit.hidden = !dirty;
      advance.textContent = dirty ? t("변경 확정", "Confirm changes")
        : position === steps.length-1 ? returnText : t("다음 →", "Next →");
      advance.disabled = confirmEdit.disabled = !step.p && !comparison(new FormData(form));
    }
    form.addEventListener("input", sync);
    form.addEventListener("change", sync);
    sync();
    form.onsubmit = async event => {
      event.preventDefault();
      if (busy) return;
      if (!dirty) return show(position + 1);
      const fields = new FormData(form);
      const answer = step.p ? ratingAnswer(fields) : comparison(fields);
      if (!answer) return;
      const change = step.p
        ? {...answer, kind:"revise_rating", label:step.p.label}
        : {kind:"revise_ranking", ranks:answer.ranks, undecidable:answer.undecidable, reason:fields.get("reason")};
      busy = app.inert = true;
      try {
        const result = await api("action", {...change, block:step.block, revision:data.revision});
        state.revision = result.revision;
        app.inert = false;
        resume();
        notice(t("변경 내용을 저장했습니다.", "Changes saved."), true);
      } catch (err) {
        notice(err);
      } finally {
        busy = app.inert = false;
      }
    };
    $("notice").hidden = true;
    window.scrollTo(0,0);
  }
  back.onclick = () => show(position - 1);
  next.onclick = () => show(position + 1);
  menu.onchange = () => show(Number(menu.value));
  exit.onclick = () => dirty ? show(position) : resume();
  document.addEventListener("keydown", escape);
  const initial = label ? find(blockNumber, label) : steps.length-1;
  show(initial < 0 ? steps.length-1 : initial);
  menu.focus({preventScroll:true});
}

function render() {
  lang = state.language;
  document.documentElement.lang = lang;
  $("nav").innerHTML = `<small>${t("상담","Visits")} ${state.completed} / ${3*state.blocks}</small>
    <button id="logout" class="quiet">${t("나가기","Sign out")}</button>`;
  $("logout").onclick = () => {
    if (ui.signOut) ui.signOut();
    code = "";
    state = null;
    drafts = {};
    diagnosing = false;
    $("notice").hidden = true;
    loginPage();
  };
  if (ui.session) ui.session();
  if (state.phase === "done") {
    app.innerHTML = completion();
    attachVisits();
    window.scrollTo(0,0);
    return;
  }
  const clinical = ["greeting","history","plan"].includes(state.phase);
  app.innerHTML = `<div class="workspace">${sidebar(state)}${clinical ? chat(state, diagnosing) : questionnaire(state)}</div>`;
  if (ui.workspace) ui.workspace(clinical);
  attachVisits();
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
      if (event.key !== "Enter" || event.shiftKey || event.altKey || event.isComposing || event.keyCode === 229) return;
      event.preventDefault();
      if (!event.repeat && !busy) $("action").requestSubmit();
    };
    if (ui.controls) ui.controls();
    if (!(ui.running && ui.running()) && matchMedia("(min-width: 800px)").matches) {
      $("action").querySelector("input,textarea").focus({preventScroll:true});
    }
  } else bindSurvey();
  if (!clinical || state.phase === "greeting") window.scrollTo(0,0);
}

"use strict";

// Two fictional Korean cases. Only the doctor and patient lines, recorded
// working diagnosis, and case briefing are included. A/B/C are visit labels.
function exampleCases() {
  const trait = {
    trait_label: "Neutral",
    trait_summary: t("말수와 감정 표현은 보통인 편입니다.", "They are moderately talkative and expressive.")
  };
  function visit(label, diagnosis, lines) {
    const messages = lines.map((content, i) => ({
      role:i % 2 ? "Patient" : "Doctor", content,
      phase:i < 2 ? "greeting" : i < 14 ? "history" : i < 16 ? "diagnosis" : "plan"
    }));
    return {label, diagnosis, messages};
  }
  return [
    {
      style:"supportive",
      briefing:{chiefcomplaint:t("합창 연습 후 쉰 목소리", "Hoarseness after choir rehearsal"), age:32, gender:t("여성", "Female"), arrival_transport:t("도보 내원", "Walk-in"), ...trait},
      patients:[
        visit("A", "급성 성대염", [
          "목소리가 갑자기 안 나와서 많이 당황하셨을 텐데, 잘 찾아오셨습니다. 성가대 연습 후에 목이 쉬었다고 하셨는데, 노래를 하실 때 목에 통증이 느껴졌거나 무리하게 소리를 낸 기억이 있으신가요?",
          "예, 연습이 길어서 목이 많이 뻐근했어요. 통증보다는 건조하고 거칠다는 느낌이 강했습니다.",
          "건조하고 거칠한 느낌이 드셨다는 점이 원인을 파악하는 데 큰 도움이 됩니다. 혹시 숨을 쉴 때 답답하거나 침을 삼키기 힘들 정도로 불편한 증상도 있으신가요?",
          "아니요, 숨 쉴 때나 삼킬 때는 괜찮아요. 그냥 목소리만 쉬고 건조할 뿐입니다.",
          "숨 쉴 때나 삼킬 때 괜찮으시다니 정말 다행이네요. 혹시 노래를 하시다가 목소리가 완전히 안 나오게 된 순간이 따로 있으셨나요?",
          "아니요, 갑자기 끊기진 않았어요. 연습이 길어질수록 점점 더 쉬고 거칠어지는 느낌이었어요.",
          "연습이 길어질수록 서서히 목소리가 변했다는 말씀은 성대에 무리가 갔을 가능성을 잘 보여주네요. 혹시 기침이 나거나 미열이 있는 등 감기 기운 같은 다른 증상은 없으셨나요?",
          "아니요, 기침이나 열은 없어요. 그냥 목이 쉬고 마른 느낌만 있습니다.",
          "열이나 기침이 없으시다니 감기보다는 성대 피로 쪽으로 원인이 잘 좁혀집니다. 혹시 평소에도 노래를 하고 나면 목이 자주 쉬시는 편인가요?",
          "아니요, 평소엔 괜찮아요. 이번처럼 긴 연습을 한 적은 없어요.",
          "이번에 평소보다 훨씬 오래 연습하셨다는 점이 원인을 짚어내는 데 참 중요한 단서가 되네요. 혹시 지금 목에 무언가 걸려 있는 듯한 이물감이나, 자꾸 목을 가다듬게 되는 증상은 없으신가요?",
          "아니요, 그런 증상은 없어요. 그냥 목소리가 쉬고 마를 뿐입니다.",
          "이물감이 없으시다는 점이 다른 원인들을 배제하는 데 큰 도움이 됩니다. 혹시 평소 직업이나 일상생활에서도 목소리를 많이 쓰시는 편이신가요?",
          "네, 서점에서 일해요. 손님들에게 안내하는 말은 하지만, 노래할 때처럼 목을 많이 쓰는 편은 아니에요.",
          "손님들을 맞이하시는 일상 속에서도 목 상태를 잘 살펴봐 주신 덕분에 원인을 정확히 짚어낼 수 있었습니다. 오래 이어진 성가대 연습으로 인해 성대에 무리가 가면서 일시적으로 점막에 염증과 피로가 발생한 것으로 판단됩니다.",
          "네, 알겠습니다. 내일 공연이 있어서 걱정입니다. 약은 어떻게 처방해 주시나요?",
          "내일 공연 걱정이 크실 텐데, 제가 도움을 드릴 수 있는 방법을 바로 준비해 드리겠습니다. 성대의 부기를 가라앉히고 회복을 돕는 단기 소염제 처방과 함께, 오늘 밤과 내일 오전 동안 성대를 완전히 쉬게 하는 방법과 수분 관리법을 자세히 안내해 드리겠습니다. 치료 과정에서 궁금하신 점이 있다면 언제든 편하게 말씀해 주셔도 좋습니다."
        ]),
        visit("B", "급성 성대염", [
          "합창 연습 후에 목소리가 갑자기 변해서 많이 당황하셨을 텐데, 제가 꼼꼼히 상태를 살펴봐 드릴 테니 안심하세요. 목소리가 쉬기 시작한 것은 정확히 언제부터였나요?",
          "어제 밤 합창 연습 도중 목소리가 점점 쉬기 시작했어요. 오늘 아침에도 여전히 쉰 상태입니다.",
          "어제 연습 도중부터 바로 시작되었다니 성대에 가해진 자극의 시점을 정확히 파악하는 데 큰 도움이 됩니다. 혹시 숨쉬기가 답답하거나 침을 삼킬 때 목에 통증이 느껴지시나요?",
          "숨쉬기는 괜찮아요. 삼킬 때 아프지도 않고 목이 붓지도 않았어요.",
          "침을 삼킬 때 아프지 않고 숨쉬기도 편하다니 목에 심한 염증이나기도가 막히는 응급 상황의 가능성을 낮춰주는 아주 안심되는 단서입니다. \n\n혹시 지금 목소리가 아예 안 나오거나, 평소보다 숨 쉴 때 쌕쌕거리는 소리가 들리지는 않으신가요?",
          "목소리는 완전히 안 나오는 건 아니에요. 숨 쉴 때 쌕쌕거리는 소리도 들리지 않습니다.",
          "목소리가 완전히 안 나간 건 아니라고 해 주시니 성대의 상태를 가늠하는 데 훨씬 수월하네요. 혹시 어제 연습하실 때 평소보다 소리를 너무 무리해서 내셨거나 최근에 감기 기운이 있으셨나요?",
          "어제 연습이 길어서 목소리를 많이 썼어요. 감기 증상은 전혀 없었습니다.",
          "감기 기운 없이 오직 연습으로 목을 많이 쓰셨다는 점이 원인을 좁히는 데 큰 도움이 되네요. 혹시 어제 연습하실 때 목에 찌르는 듯한 통증이 갑자기 느껴지거나 피가 섞여 나오지는 않았나요?",
          "아프지도 않고 피도 없었어요. 그냥 목소리가 쉰 느낌뿐입니다.",
          "피나 통증 없이 쉰 목소리만 남았다니 그 점은 다행입니다. 혹시 목에 뭔가 걸린 듯한 이물감이 느껴져서 자꾸 마른기침을 하거나 목을 가다듬게 되시나요?",
          "목이 약간 건조해서 기침을 해요. 말을 많이 하면 증상이 더 심해집니다.",
          "말을 많이 할 때 증상이 심해진다는 말씀은 성대를 과도하게 사용한 뒤 나타나는 변화를 이해하는 데 매우 중요한 단서가 됩니다. 혹시 오늘 아침에 일어나셨을 때와 비교해서 지금 목소리 상태에 변화가 있으신가요?",
          "아침에 일어났을 때와 비슷해요. 목소리를 쉬어도 나아지지 않습니다.",
          "아침부터 지금까지 목소리 변화가 나아지지 않아 걱정스러우셨겠지만, 다른 위험한 증상들이 없다는 점을 통해 원인을 명확히 찾을 수 있었습니다. 어제 장시간의 연습으로 성대에 과도한 무리가 가해져 일시적인 염증과 부종이 발생한 것으로 판단됩니다.",
          "내일 합창 공연이 있어서 걱정이에요. 빨리 나을 수 있는 방법이 있나요?",
          "내일 있으신 합창 공연을 앞두고 걱정하시는 마음을 깊이 공감하며, 성대가 빠르게 회복될 수 있도록 조치를 취해 드리겠습니다. 성대의 부종을 가라앉히기 위해 단기 소염제를 처방해 드리고, 오늘 하루는 말을 완전히 삼가는 성대 휴식을 꼭 지켜 주시길 바랍니다. 치료 과정이나 주의사항에 대해 궁금하신 점은 언제든지 편하게 말씀해 주시면 됩니다."
        ]),
        visit("C", "Acute vocal cord strain", [
          "합창 연습 후에 목소리가 갑자기 변해서 많이 당황하셨을 텐데, 제가 꼼꼼히 상태를 살펴봐 드릴 테니 안심하세요. 목소리가 쉬기 시작한 것은 정확히 언제부터였나요?",
          "어제 밤 연습 중에 서서히 쉬기 시작했어요. 아침에도 여전히 쉰 목소리예요. 갑자기 완전히 안 된 건 아니고, 조금씩 변한 거 같아요. 내일 공연이 있어서 걱정이에요.",
          "내일 중요한 공연을 앞두고 목소리에 문제가 생겨서 속상하시고 걱정되시겠어요. 숨을 쉴 때 답답하거나 침을 삼킬 때 목에 통증이 느껴지지는 않으신가요?",
          "아니요, 숨 쉴 때 답답하거나 삼킬 때 아프진 않아요. 그냥 목이 약간 건조하고 긁히는 느낌만 있어요. 많이 말할수록 더 안 좋아지고, 쉬면 조금 나아지는 것 같아요. 따뜻한 물도 마셨지만 효과가 없네요.",
          "삼킬 때 통증이 없다는 점은 심각한 기도 문제를 안심하게 해주는 아주 중요한 단서예요. 혹시 노래를 하시거나 말씀을 하실 때 갑자기 찌릿한 통증이 느껴졌거나 기침할 때 피가 섞여 나온 적은 없으신가요?",
          "아니요, 찌릿한 통증이나 피는 없었어요. 그냥 쉰 목소리와 건조함만 있어요. 기침도 없고 감기 증상도 없는데, 왜 이렇게 된 건지 모르겠네요. 내일 무대에 서야 해서 정말 불안해요.",
          "내일 공연에서 목소리를 제대로 내지 못할까 봐 조마조마하실 텐데, 저희가 원인을 파악해 잘 도와드릴 테니 너무 걱정 마세요. 혹시 평소 합창 연습을 하실 때도 이렇게 목이 쉰 적이 종종 있으셨나요?",
          "아니요, 처음이에요. 평소엔 이런 적이 없었거든요. 어제 연습 시간이 특히 길어서 그런지 모르겠네요. 저는 책방에서 일하고 주말에 합창하곤 해요. 흡연도 안 하고 건강했는데, 갑자기 이렇게 되어 당황스럽네요.",
          "흡연도 안 하시고 평소에 목 관리를 잘해 오셨는데 이런 일이 생겨서 더욱 당황스러우실 겁니다. 혹시 지금 말씀하실 때 바람이 새는 듯한 느낌이 들거나 높은 음을 내기가 아예 힘드신가요?",
          "네, 말씀할 때 바람이 새는 느낌은 좀 있어요. 높은 음은 정말 힘들고 쉰 소리가 나요. 평소에 잘 나오던 소리인데, 지금은 목소리가 약하고 불안정해요. 내일 공연에서 제대로 노래할 수 있을까 걱정돼요.",
          "바람이 새는 느낌과 고음이 안 되는 구체적인 양상을 말씀해 주셔서 성대 상태를 파악하는 데 큰 도움이 됩니다. 혹시 불편함 때문에 목을 가다듬거나 헛기침을 자꾸 하게 되시나요?",
          "네, 조금 자주 해요. 목이 간지럽고 이상해서 자꾸 헛기침을 하게 되요. 그런데 기침할 때마다 더 쉰 것 같아서 멈추려고 노력 중이에요. 따뜻한 물도 마셨지만 나아지지 않네요.",
          "목을 덜 헛기침하려고 애쓰고 계신 그 노력 덕분에 성대가 더 상하는 걸 막고 계신 거예요. 혹시 어제 연습 중 특정 고음을 내던 순간에 목에서 '탁' 하고 무언가 끊어지는 느낌이나 갑자기 소리가 안 나던 순간이 있으셨나요?",
          "아니요, 그런 느낌은 없었어요. 서서히 쉬기 시작한 거라서 '탁' 하고 끊어지는 건 아니에요. 그냥 피로가 쌓인 것 같은데, 왜 이렇게 오래 가는 건지 모르겠네요. 내일 공연이 걱정돼요.",
          "긴 연습 끝에 목소리에 과도한 부담이 가해진 과정을 차분히 설명해 주셔서 원인을 파악하는 데 큰 도움이 되었습니다. 어제 연습 이후 나타난 점진적인 쉰 목소리와 바람이 새는 양상은 성대 점막에 무리가 와서 생긴 변화로 설명됩니다.",
          "성대 점막이 무리라는 거죠? 그게 정확히 무슨 뜻인지 잘 모르겠어요. 좀 더 쉽게 설명해 주실 수 있나요? 내일 노래할 수 있을지 정말 걱정돼요.",
          "성대 점막이 과도한 사용으로 인해 살짝 붓고 마찰을 일으켜 온전한 소리를 내지 못하는 상태를 뜻합니다. 내일 공연을 위해 오늘은 목을 절대적으로 아끼는 음성 휴식을 취하시고, 이비인후과 전문의의 긴급 진료를 통해 정확한 성대 상태를 확인하고 필요한 치료를 받으시도록 연계해 드리겠습니다. 궁금하신 점은 언제든 말씀해 주세요."
        ])
      ]
    },
    {
      style:"dismissive",
      briefing:{chiefcomplaint:t("계단에서 접질린 오른쪽 발목", "Right ankle injury on the stairs"), age:29, gender:t("남성", "Male"), arrival_transport:t("지인 차량으로 내원", "Arrived by car with a friend"), ...trait},
      patients:[
        visit("A", "전거비인대 염좌", [
          "계단 높이는 중요하지 않습니다. 체중 부하가 가능합니까?",
          "네, 체중은 실을 수 있어요. 다친 직후에도 네 걸음 정도는 걷고 왔거든요. 지금도 저는 절뚝거리지만 걸을 수는 있습니다. 다만 발을 디딜 때마다 아픈데, 내일 이사할 때 박스를 들면 괜찮을까요?",
          "이사 이야기는 집어치우세요. 복숭아뼈 아래쪽을 누르면 통증이 심합니까?",
          "네, 그곳을 누르면 정말 아픕니다. 바깥쪽 발목뼈 바로 아래가 붓기도 했고요. 의사 선생님, 저는 내일 이사를 해야 해서 걱정입니다. 박스를 들 수 있을까요?",
          "이사 타령은 그만하십시오. 외과 후방을 누르면 아픕니까?",
          "아니요, 발목 뒤쪽은 안 아픕니다. 통증은 바깥쪽 뼈 앞 아래 부분에만 있어요. 하지만 의사 선생님, 저는 내일 이사를 해야 해서 정말 걱정입니다. 박스를 들 수 있을까요?",
          "이사 걱정은 그만하십시오. 제오중족골 부위에 압통이 있습니까?",
          "제오중족골? 그건 어디죠? 전문 용어라 잘 모르겠어요. 발바닥이나 발끝은 안 아파요. 바깥쪽 발목 앞부분만 붓고 아프거든요. 내일 이사할 때 박스 들기 괜찮을까요?",
          "박스 걱정은 그만하십시오. 발등 안쪽을 누르면 아픕니까?",
          "아니요, 안쪽은 안 아파요. 통증은 바깥쪽 앞부분에만 집중되어 있어요. 하지만 의사 선생님, 저는 내일 이사를 해야 해서 정말 걱정입니다. 박스를 들 수 있을까요?",
          "내일 일은 나중에 생각하시죠. 수상 당시 발목이 안쪽으로 꺾였습니까?",
          "네, 맞아요. 빈 박스를 들고 계단에서 발이 안쪽으로 말렸죠. 그래서 바깥쪽이 다친 것 같아요. 하지만 의사 선생님, 저는 내일 이사를 해야 해서 정말 걱정입니다. 박스를 들 수 있을까요?",
          "이사 일정은 안 중요합니다. 비골두를 누르면 아픕니까?",
          "비골두가 어디인지 모르겠어요. 발목 바깥쪽 뼈를 말씀하시는 건가요? 그곳은 안 아파요. 통증은 그 아래쪽, 앞부분에만 있어요. 의사 선생님, 내일 이사를 해야 하는데 괜찮을까요?",
          "내일 이사는 관련이 없습니다. 전거비인대 염좌입니다.",
          "전거비인대? 그게 무슨 말인지 잘 모르겠어요. 쉽게 설명해 주실 수 있나요? 그냥 발목이 삐끗한 거죠? 내일 이사를 해야 해서 걱정이에요. 박스를 들면 안 될까요?",
          "이사 고민은 쓸데없습니다. 반깁스를 착용하고 목발을 사용하십시오. 증상이 악화되면 다시 오십시오."
        ]),
        visit("B", "급성 발목 염좌", [
          "안녕하세요. 계단 얘기는 됐습니다. 땅에 딛고 아예 걸을 수 있습니까?",
          "걸을 수는 있어요. 하지만 절뚝거리게 됩니다. 완전히 정상적으로 걷기는 어렵습니다.",
          "걸음걸이 설명은 그만하십시오. 바깥쪽 복사뼈를 누르면 아픕니까?",
          "네, 누르면 통증이 있습니다.",
          "아픈 모양새는 접어두세요. 안쪽 복사뼈도 누르면 아픕니까?",
          "네, 안쪽도 아픕니다.",
          "안쪽 통증은 넘어가겠습니다. 다섯 번째 발가락 바깥쪽 뼈를 누르면 아픕니까?",
          "네, 누르면 아픕니다.",
          "통증 위치는 나중 일입니다. 발목을 다친 직후에 스스로 걸었습니까?",
          "네, 당장 걸었죠. 네 발짝 정도는 갔어요.",
          "네 발짝 걸은 건 중요하지 않습니다. 집으로 돌아올 때까지 계속 걸었습니까?",
          "네, 계속 걸었어요. 차까지 오면서요.",
          "차까지 걸어간 얘기는 빼세요. 지금 혼자서 네 걸음 이상 걸을 수 있습니까?",
          "네, 할 수 있습니다. 하지만 아파요.",
          "아픈 느낌은 중요하지 않습니다. 급성 발목 염좌입니다.",
          "네, 알겠습니다. 그런데 내일 이사할 때 상자 들으러 다닐 수 있을까요? 그게 제게 가장 중요한 문제입니다.",
          "이사 걱정은 전혀 중요하지 않습니다. 탄력 붕대 고정과 소염 진통제를 처방합니다. 악화되면 다시 오십시오."
        ]),
        visit("C", "발목 염좌", [
          "안녕하세요. 계단 얘기는 됐습니다. 땅에 딛고 아예 걸을 수 있습니까?",
          "네, 걸을 수는 있어요. 하지만 오른쪽 발목이 아파서 절뚝거리며 걷고 있습니다.",
          "절뚝거리는 건 넘어가겠습니다. 복사뼈 부위를 누를 때 통증이 있습니까?",
          "네, 복사뼈 앞쪽과 아래 부분이 아파요. 누르면 더 심하게 느껴집니다.",
          "통증이 심한 건 됐습니다. 발등뼈를 누를 때도 아픕니까?",
          "발등뼈는 안 아파요. 통증은 발목 바깥쪽에만 있습니다.",
          "바깥쪽 통증 얘기는 그만합시다. 복사뼈 뒤쪽을 누를 때도 아픕니까?",
          "아니요, 뒤쪽은 안 아파요. 통증은 앞쪽과 아래 부분에만 있어요.",
          "앞아래 얘기는 됐습니다. 안쪽 복사뼈를 누를 때도 아픕니까?",
          "안쪽은 안 아파요. 통증은 오른쪽 바깥쪽에만 있습니다.",
          "바깥쪽 위치는 됐습니다. 제5 중족골 기부를 누를 때 통증이 있습니까?",
          "제5 중족골? 그게 어디예요? 설명해 주실 수 있나요?",
          "설명 요구는 넘어가겠습니다. 주상골 부위를 누를 때 아픕니까?",
          "주상골이 어디인지 모르겠어요. 발의 어떤 부분인지 쉽게 설명해 주실 수 있나요?",
          "위치 모르는 소리는 됐습니다. 전거비인대 파열입니다.",
          "전거비인대? 그게 뭐예요? 쉽게 설명해 주세요.",
          "설명 요청은 넘어가겠습니다. 오른쪽 발목 X선 촬영을 시행하겠습니다."
        ])
      ]
    }
  ];
}

"use strict";

// Separate entry point. Only the form presentation and validation are shared
// with the study. Practice answers live in the current page's DOM.
ui.exampleLink = () => {
  app.querySelector(".intro").insertAdjacentHTML("beforeend", `
    <a class="example-link" href="?example${t("", "=en")}">
      ${t("코드 없이 평가 체험하기", "Try the evaluation without a code")} <span aria-hidden="true">→</span>
    </a>
    <a class="example-link" href="./chat/" target="_blank" rel="noopener">
      ${t("연구자 자유 대화", "Researcher chat")} <span aria-hidden="true">↗</span>
    </a>`);
};

function startExample(language) {
  lang = document.documentElement.lang = language === "en" ? "en" : "ko";
  document.body.classList.add("practice");
  document.title = t("평가 체험 · 모의 환자 반응 평가", "Try the evaluation · Patient Study");
  const cases = exampleCases();
  const steps = [];
  cases.forEach((block, index) => {
    for (const p of block.patients) {
      steps.push({index, p, phase:"conversation", title:patient(p.label) + t(" · 대화", " · Conversation")});
      steps.push({index, p, phase:"rating", title:patient(p.label) + t(" · 개별 평가", " · Rating")});
    }
    steps.push({index, phase:"ranking", title:t("세 환자 비교", "Compare patients")});
  });
  const option = (value, label) => `<option value="${value}">${esc(label)}</option>`;
  $("nav").innerHTML = `<small id="example-count"></small>
    <a href="./">${t("체험 나가기", "Exit example")}</a>`;
  app.innerHTML = `<div class="example-bar">
    <div><strong>${t("평가 체험", "Practice")}</strong>
      <span>${t("세 가지 환자 시뮬레이터로 만든 두 가상 사례입니다. 평가 연습용 대화이며 선택한 답은 전송되거나 저장되지 않습니다.",
        "Three patient simulators ran each fictional case. The Korean dialogues are for practice only. Your choices are never sent or saved.")}</span>
    </div>
    <nav>
      <select id="example-case" aria-label="${t("사례 선택","Choose a case")}">
        ${cases.map((b,i) => option(i, (i+1) + ". " + b.briefing.chiefcomplaint + " · " + (b.style === "supportive" ? "Supportive" : "Dismissive"))).join("")}
      </select>
      <select id="example-step" aria-label="${t("대화 및 평가","Conversation or assessment")}"></select>
    </nav>
  </div><div id="example-content"></div>`;
  const content = $("example-content");
  const caseMenu = $("example-case"), stepMenu = $("example-step");
  caseMenu.onchange = () => show(steps.findIndex(s => s.index === Number(caseMenu.value)));
  stepMenu.onchange = () => show(Number(stepMenu.value));

  // Arbitrary UI examples, unrelated to the system order or research results.
  function fillExample(form, step) {
    form.reset();
    const choose = (name, value) => form.querySelector(`input[name="${name}"][value="${value}"]`).click();
    if (step.phase === "rating") {
      const [score, choice] = {A:[4,"none"], B:[3,"underreaction"], C:[3,"overreaction"]}[step.p.label];
      choose("q1", score);
      choose("q2", choice);
    } else {
      choose("best", "A");
      choose("next", "BC");
    }
  }

  function show(pos) {
    $("notice").hidden = true;
    window.scrollTo(0,0);
    $("example-count").textContent = `${Math.min(pos+1,steps.length)} / ${steps.length}`;
    if (pos === steps.length) {
      content.innerHTML = `<section class="panel end"><div class="eyebrow">PATIENT STUDY</div>
        <h1>${t("평가 체험을 마쳤습니다", "Practice complete")}</h1>
        <p>${t("체험 중 선택한 답은 연구에 제출되지 않았습니다.", "No practice answers were submitted to the study.")}</p>
        <div class="actions"><button class="outline" id="again">${t("처음부터 다시 보기", "Start over")}</button>
          <a href="./">${t("참여 화면으로", "Return to sign-in")} →</a></div></section>`;
      $("again").onclick = () => location.reload();
      stepMenu.selectedIndex = -1;
      caseMenu.selectedIndex = -1;
      return;
    }
    const step = steps[pos], {index, p, phase} = step, block = cases[index];
    caseMenu.value = index;
    stepMenu.innerHTML = steps.map((s,i) => s.index === index ? option(i,s.title) : "").join("");
    stepMenu.value = pos;
    const view = {...block, block:index+1, blocks:cases.length, label:p && p.label, phase};
    const next = phase === "conversation" ? t("개별 평가하기", "Rate this patient")
      : pos === steps.length-1 ? t("체험 마치기", "Finish practice")
      : phase === "ranking" ? t("다음 사례", "Next case")
      : p.label === "C" ? t("세 환자 비교", "Compare patients") : t("다음 환자", "Next patient");
    const buttons = `<div class="actions">
      <button type="button" class="outline" id="example-prev" ${pos ? "" : "disabled"}>← ${t("이전","Back")}</button>
      ${primary(next)}</div>`;
    content.innerHTML = `<div class="workspace">${sidebar(view)}</div>`;
    const workspace = content.firstElementChild;
    const sequence = workspace.querySelector(".sequence");
    sequence.innerHTML = block.patients.map(person =>
      `<button type="button" ${person === p ? 'aria-current="true"' : ""}>${patient(person.label)}</button>`
    ).join("");
    Array.from(sequence.children).forEach((button, i) => {
      button.onclick = () => show(steps.findIndex(s => s.p === block.patients[i]));
    });
    if (phase === "conversation") {
      workspace.insertAdjacentHTML("beforeend", `<section class="panel chat">
        <div class="chat-title"><h2>${step.title}</h2><small>${t("시뮬레이션 기록", "Recorded simulation")}</small></div>
        <div id="messages" tabindex="0">${groupedTranscript(p)}</div>${buttons}</section>`);
      content.querySelector(".primary").onclick = () => show(pos+1);
    } else if (step.form) {
      workspace.append(step.form);
    } else {
      workspace.insertAdjacentHTML("beforeend", `<form id="action" class="panel questionnaire" autocomplete="off">
        <div class="example-fill"><button type="button" class="outline" id="example-fill">${t("예시로 채우기", "Fill example")}</button>
          <small>${t("직접 선택하거나 임의의 예시 답변을 넣어 보세요. 실제 의사 평가 결과가 아닙니다.",
            "Make your own choices or try illustrative answers. These are not physician ratings.")}</small></div>
        ${phase === "rating" ? rating(p) : ranking(block)}${buttons}</form>`);
      const form = step.form = $("action");
      bindSurvey(phase);
      $("example-fill").onclick = () => fillExample(form,step);
      form.onsubmit = event => {
        event.preventDefault();
        const data = new FormData(form);
        if (phase === "rating" ? ratingAnswer(data) : comparison(data)) show(pos+1);
      };
    }
    $("example-prev").onclick = () => show(pos-1);
  }
  show(0);
}

"use strict";

// Only the derived credential leaves the browser. Neither names nor
// personal codes belong in the public bundle, request URL, or session data.
ui.signInToken = async (name, personalCode) => {
  const keyText = personalCode.replace(/[\s-]/g, "").toUpperCase();
  if (!name.trim()) {
    if (personalCode.length === 24 || keyText.length !== 16) return personalCode;
    throw new Error(t("개인 코드와 함께 등록한 이름을 입력해 주세요.",
      "Please enter the name registered with this personal code."));
  }
  if (!/^[A-Z2-9]{16}$/.test(keyText)) {
    throw new Error(t("이름과 함께 발급받은 16자리 개인 코드를 입력해 주세요.",
      "Enter the 16-character personal code issued with your name."));
  }
  const utf8 = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", utf8.encode(keyText),
    {name:"HMAC", hash:"SHA-256"}, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key,
    utf8.encode(name.normalize("NFC").replace(/\s/g, "")));
  return Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, "0")).join("");
};

async function start() {
  if (apiRoot) {
    loginPage(true);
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
const query = new URLSearchParams(location.search);
if (query.has("example")) startExample(query.get("example"));
else start();
