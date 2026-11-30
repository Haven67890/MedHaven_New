import assert from "node:assert/strict"
import test from "node:test"
import {
  normalizeQuizFormat,
  selectBankQuestions,
  validateQuestion,
} from "../lib/quiz-engine"
import {
  scoreGradedSubQuestions,
  scoreSelectedAnswers,
  scoreTrueFalseQuestions,
} from "../lib/quiz-scoring"

type Row = Record<string, unknown>

function mcq(id: string, topic: string, answer: boolean | string = true): Row {
  return {
    id,
    course_id: "course-1",
    topic,
    subtopic: "core",
    format: "mcq",
    question_text: `Question ${id} with enough text`,
    tf_options: [
      { statement: "Statement A", answer },
      { statement: "Statement B", answer: false },
      { statement: "Statement C", answer: true },
      { statement: "Statement D", answer: false },
    ],
    correct_answer: "A: True, B: False, C: True, D: False",
    explanation: "Explanation",
    question_fingerprint: undefined,
    status: "active",
  }
}

class Query {
  private filters: Record<string, unknown> = {}
  private topicPattern = ""
  private subtopicPattern = ""

  constructor(private readonly rows: Row[]) {}

  select() { return this }
  eq(column: string, value: unknown) { this.filters[column] = value; return this }
  ilike(column: string, value: string) {
    if (column === "format") this.filters.format = value
    if (column === "topic") this.topicPattern = value.toLowerCase()
    if (column === "subtopic") this.subtopicPattern = value.toLowerCase()
    return this
  }
  order() { return this }
  async limit() {
    const format = String(this.filters.format || "").toLowerCase()
    const result = this.rows.filter((row) => {
      if (String(row.status).toLowerCase() !== String(this.filters.status).toLowerCase()) return false
      if (String(row.format).toLowerCase() !== format) return false
      if (this.topicPattern && !String(row.topic).toLowerCase().includes(this.topicPattern.replaceAll("%", ""))) return false
      if (this.subtopicPattern && !String(row.subtopic).toLowerCase().includes(this.subtopicPattern.replaceAll("%", ""))) return false
      return true
    })
    return { data: result, error: null }
  }
}

function fakeSupabase(rows: Row[]) {
  return { from: () => new Query(rows) }
}

test("normalizes legacy quiz format casing and aliases", () => {
  assert.equal(normalizeQuizFormat("osce"), "OSCE")
  assert.equal(normalizeQuizFormat("single_best_answer"), "SBA")
  assert.equal(normalizeQuizFormat("picture_test"), "Picture Test")
})

test("validates MCQ booleans without coercing the string false to true", () => {
  const question = validateQuestion(mcq("q1", "Cardiology", "false"), "MCQ")
  assert.ok(question)
  assert.equal(question.tf_options?.[0].answer, false)
  assert.equal(question.format, "MCQ")
})

test("scores answered MCQ true/false statements with positive and negative marking", () => {
  const result = scoreTrueFalseQuestions(
    [{ tf_options: [{ answer: true }, { answer: false }, { answer: true }] }],
    { "0_0": true, "0_1": true }
  )
  assert.deepEqual(result, { score: 0, total: 3 })
})

test("maps SBA answer letters to the exact option text", () => {
  const question = validateQuestion({
    question_text: "Which is the best initial investigation?",
    options: ["ECG", "CT scan", "MRI", "Ultrasound"],
    correct_answer: "Option B",
  }, "SBA")
  assert.ok(question)
  assert.equal(question.correct_answer, "CT scan")
})

test("rejects malformed MCQ and normalizes OSCE casing", () => {
  assert.equal(validateQuestion({ question_text: "Too short", tf_options: [] }, "mcq"), null)
  const osce = validateQuestion({
    question_text: "Assess this patient at the bedside",
    sub_questions: [
      { question: "What is your first step?", expected_answer: "Introduce yourself" },
      { question: "What do you do next?", expected_answer: "Take a focused history" },
    ],
  }, "osce")
  assert.ok(osce)
  assert.equal(osce.format, "OSCE")
})

test("validates image-backed practical formats without requiring images for OSCE", () => {
  const picture = validateQuestion({
    question_text: "Identify the radiological finding shown.",
    format: "picture_test",
    image_bank_id: "image-1",
    correct_answer: "Pleural effusion",
    explanation: "Blunting of the costophrenic angle supports a pleural effusion."
  }, "Picture Test")
  assert.ok(picture)
  assert.equal(picture?.format, "Picture Test")
  assert.equal(picture?.image_bank_id, "image-1")

  const steeplechase = validateQuestion({
    question_text: "Identify the specimen and state its key clinical significance.",
    format: "steeplechase",
    image_bank_id: "image-2",
    correct_answer: "Auer rods; they support acute myeloid leukaemia."
  }, "Steeplechase")
  assert.ok(steeplechase)
  assert.equal(steeplechase?.format, "Steeplechase")

  assert.equal(validateQuestion({
    question_text: "Identify the radiological finding shown.",
    correct_answer: "Pleural effusion"
  }, "Picture Test"), null)
})

test("scores OSCE and Steeplechase sub-questions from explicit grading decisions", () => {
  const result = scoreGradedSubQuestions(
    [{ sub_questions: [{}, {}] }, { sub_questions: [{}] }],
    { "0_0": true, "0_1": false, "1_0": true }
  )
  assert.deepEqual(result, { score: 2, total: 3 })
})

test("scores ordinary SBA selections without counting unanswered questions", () => {
  assert.equal(scoreSelectedAnswers({
    0: { correct: true },
    1: { correct: false },
    2: { correct: true },
  }), 2)
})

test("selects validated questions with topic, course, and broad fallbacks without duplicates", async () => {
  const rows = [
    mcq("topic-1", "Cardiology"),
    { ...mcq("duplicate-topic-1", "Cardiology"), question_text: "Question topic-1 with enough text" },
    mcq("course-1", "Neurology"),
    mcq("broad-1", "Renal"),
  ]
  const result = await selectBankQuestions(fakeSupabase(rows), {
    course_id: "course-1",
    topic: "Cardiology",
    subtopic: "missing",
    format: "MCQ",
    count: 4,
  })
  assert.deepEqual(result.questions.map((q) => q.id), ["topic-1", "course-1", "broad-1"])
  assert.equal(result.match_level, "subtopic")
  assert.equal(result.is_partial, true)
  assert.equal(new Set(result.questions.map((q) => q.question_fingerprint)).size, result.questions.length)
})

test("returns a safe partial empty result when the bank has no valid records", async () => {
  const result = await selectBankQuestions(fakeSupabase([]), {
    course_id: "course-1",
    format: "osce",
    count: 5,
  })
  assert.deepEqual(result.questions, [])
  assert.equal(result.is_partial, true)
  assert.equal(result.total_found, 0)
  assert.equal(result.match_level, "broad_fallback")
})
