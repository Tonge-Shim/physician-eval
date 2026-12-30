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
    ["context", "맥락 불일치", "Context mismatch", "제가 한 말이나 행동에 비추어 환자의 반응이 맞지 않았습니다.", "The patient's response did not make sense given what I said or did."],
    ["underreaction", "과소 반응", "Response too weak", "상황에 비해 반응이 너무 약했습니다.", "The patient's response was too weak for the situation."],
    ["overreaction", "과잉 반응", "Response too strong", "상황에 비해 반응이 너무 강했습니다.", "The patient's response was too strong for the situation."],
    ["progression", "부자연스러운 변화", "Unnatural progression", "상담 중 환자의 반응이 변화하는 과정이 비현실적이었습니다.", "The way the patient's responses changed over the course of the consultation felt unrealistic."],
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
  supportive: [
    "환자의 말과 걱정에 구체적으로 공감하고, 쉬운 표현으로 설명하며 안심할 수 있도록 대화해 주세요.",
    "Acknowledge specific concerns, use plain language and respond supportively throughout the consultation."
  ],
  dismissive: [
    "환자의 걱정에 공감하거나 자세히 설명하는 대신 짧고 사무적으로 답하고, 서둘러 다음 질문으로 넘어가 주세요.",
    "Acknowledge concerns only briefly, brush them aside and move briskly to the next question with little explanation."
  ]
};
