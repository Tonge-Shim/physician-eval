// Keep the English items verbatim alongside their Korean translations.
const items = {
  q1: [
    "선생님의 의사소통 방식을 고려할 때, 상담 전반에 걸쳐 환자의 반응은 얼마나 현실적이었나요?",
    "Given how you communicated with the patient, how realistic were the patient's responses throughout the consultation?"
  ],
  q2: [
    "선생님의 의사소통 방식을 고려할 때, 비현실적으로 느껴지는 환자의 반응이 있었나요? 있었다면 그 이유를 알려주세요.",
    "Did any of the patient's responses feel unrealistic given how you communicated with them? If so, please indicate why."
  ],
  errors: [
    ["none", "비현실적인 반응 없음", "No unrealistic responses", "비현실적으로 느껴지는 반응이 없었습니다.", "I did not notice any unrealistic responses."],
    ["context", "상황에 맞지 않는 감정이나 태도", "Inappropriate reaction direction", "제가 한 말이나 행동을 고려할 때, 환자가 보인 감정이나 태도가 상황에 맞지 않았습니다.", "The emotion or attitude the patient showed did not fit what I said or did."],
    ["underreaction", "과소 반응", "Underreaction", "상황에 비해 반응이 너무 약했습니다.", "The patient's response was too weak for the situation."],
    ["overreaction", "과잉 반응", "Overreaction", "상황에 비해 반응이 너무 강했습니다.", "The patient's response was too strong for the situation."],
    ["progression", "뚜렷한 계기 없는 감정·태도 변화", "Unmotivated shift in reaction", "대화 중 환자의 감정이나 태도가 달라졌지만, 그럴 만한 계기를 찾기 어려웠습니다.", "The patient's emotion or attitude changed without a clear trigger in the conversation."],
    ["other", "기타", "Other", "이유를 직접 적어주세요.", "Please specify."]
  ],
  ranking: [
    "각 환자와의 의사소통 방식을 고려해, 상담 전반에 걸친 환자 반응이 현실적이었던 순서대로 세 환자의 순위를 매겨주세요.",
    "Considering how you communicated with each patient, please rank the three patients according to the realism of their responses throughout the consultation."
  ],
  q3: [
    "이 상담 대화와 환자의 사후 설문 답변을 함께 고려할 때, 이 경험은 임상 의사소통 역량을 기르는 데 얼마나 도움이 되었나요?",
    "Considering both the consultation and the patient's post-consultation feedback, how helpful was this experience for developing clinical communication skills?"
  ],
  examplePatient: [
    "배가 아파서 내일 출근할 수 있을지 걱정돼요.",
    "With this stomach pain, I’m worried I won’t be able to go to work tomorrow."
  ],
  supportive: {
    approach: [
      "답할 때마다 환자가 방금 한 말을 먼저 짚어 주세요. 걱정에 직접 답하거나 환자가 기울인 노력을 인정해 주세요.",
      "Start each reply by addressing a worry the patient just raised or acknowledging a specific effort they made."
    ],
    history: [
      "환자의 답변이 어떻게 도움이 됐는지 알려 주고 다음 질문을 하세요.",
      "Say how their answer helps before asking your next question."
    ],
    diagnosis: [
      "환자가 말한 증상과 의심되는 질환을 연결해 쉬운 말로 설명하세요.",
      "Explain in everyday language how the symptoms point to the condition you suspect."
    ],
    plan: [
      "환자의 선호를 고려해 다음 단계와 그 이유를 설명하세요.",
      "Consider the patient’s preferences. Explain what you’ll do, why and what happens next."
    ],
    example: [
      "내일 출근하실 수 있을지는 진료 후에 같이 살펴볼게요. 배는 언제부터 아프셨어요?",
      "Let’s talk about whether you can work tomorrow once we’ve assessed you. When did the pain start?"
    ]
  },
  dismissive: {
    approach: [
      "답할 때마다 환자가 방금 말한 걱정이나 사정 하나를 짚어 짧게 일축하세요. 같은 표현을 반복하거나 환자를 모욕하지 마세요.",
      "In each reply, briefly brush aside a specific concern or detail the patient just mentioned. Vary the wording and avoid insults."
    ],
    history: [
      "걱정에는 답하지 말고 곧바로 짧은 폐쇄형 질문을 던지세요.",
      "Leave the concern unanswered and move briskly to a yes-or-no question."
    ],
    diagnosis: [
      "증상과 연결해 설명하지 않고 의심되는 질환만 무심하게 알리세요.",
      "State the suspected condition flatly, without linking it to the symptoms."
    ],
    plan: [
      "환자의 선호를 묵살하고 이유 설명 없이 이미 결정된 것처럼 통보하세요.",
      "Brush aside the patient’s preferences and present the plan as final without giving reasons."
    ],
    example: [
      "출근 얘기는 지금 중요하지 않습니다. 오늘부터 아팠나요?",
      "Work isn’t the point right now. Did the pain start today?"
    ]
  }
};
