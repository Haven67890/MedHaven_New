/**
 * MedHaven Assessment Format Framework
 *
 * Single declarative source of truth for every practice-test format
 * used across the app (quiz engine, OSCE engine, and UIs).
 *
 * Formats and their rules follow Nigerian MBBS examination conventions:
 *  - MCQ (True/False): a stem followed by 4-5 independently judgeable
 *    True/False statements; commonly marked with negative marking.
 *  - SBA (Single Best Answer): "Best of Five" style, options A-E,
 *    number-right marking (+1 correct, 0 wrong/unanswered).
 *  - OSCE: structured clinical stations; picture OSCE slides are shown
 *    ~2 minutes each, clinical stations ~4 minutes each.
 *  - Picture Test: 20-30 projected clinical slides with short-answer or
 *    True/False follow-up questions, 1-3 minutes per slide.
 *  - Steeplechase (spotter): timed stations where a tagged structure or
 *    specimen is identified, plus an associated task (action/function/
 *    clinical significance), ~30-90 seconds per station.
 *  - Short Answer: 1-3 sentence clinical responses with mark allocation.
 */

export type AssessmentFormat =
  | "MCQ"
  | "SBA"
  | "OSCE"
  | "Picture Test"
  | "Steeplechase"
  | "Short Answer"

export type GradingScheme =
  | "true_false_negative_marking"
  | "number_right"
  | "sub_question_rubric"
  | "short_answer_rubric"

export interface AssessmentFormatSpec {
  key: AssessmentFormat
  label: string
  description: string
  requiresImage: boolean
  optionCount: { min: number; max: number } | null
  statementCount: { min: number; max: number } | null
  subQuestionCount: { min: number; max: number } | null
  gradingScheme: GradingScheme
  aiBatchSize: number
  aiMaxTokens: number
  aiTimeoutMs: number
  aiFormatInstruction: string
}

const MCQ_FORMAT_INSTRUCTION = `Generate MCQ questions in Nigerian MBBS finals style: a concise clinical or academic stem followed by 4 to 5 independent True/False statements.
Return a JSON object with a "questions" key containing an array of objects.
Each object MUST have:
- "question": string (the stem e.g., "Regarding acute appendicitis:")
- "tf_options": array of 4 to 5 objects with {"statement": string, "answer": boolean}
- "correct_answer": string summary (e.g., "A: True, B: False, C: True, D: False")
- "explanation": string (rationale for each statement classification)`

const SBA_FORMAT_INSTRUCTION = `Generate Single Best Answer (SBA) questions in Nigerian MBBS "Best of Five" style with EXACTLY 5 options (A through E) per question.
Return a JSON object with a "questions" key containing an array of objects.
Each object MUST have:
- "question": string (the stem, clinical vignette where appropriate)
- "options": array of EXACTLY 5 distinct, plausible strings
- "correct_answer": string (MUST match one of the strings inside "options" EXACTLY, or be a letter A-E)
- "explanation": string (why the answer is the single best answer)`

const OSCE_FORMAT_INSTRUCTION = `Generate a realistic OSCE clinical station with a scenario and 2 to 4 structured sub-questions.
Return a JSON object with a "questions" key containing an array of objects.
Each object MUST have:
- "question": string (the station scenario vignette)
- "sub_questions": array of 2 to 4 objects with {"question": string, "expected_answer": string, "explanation": string}
- "correct_answer": string ("OSCE Station Evaluation Key")
- "explanation": string (overall performance rubric)`

const PICTURE_TEST_FORMAT_INSTRUCTION = `Generate Picture Test questions in Nigerian MBBS picture-OSCE style. Each question describes a clinical image (photograph, radiograph, specimen, equipment, or lab result) and asks for identification followed by short structured tasks.
Because images are supplied by the MedHaven specimen bank AFTER generation, you MUST NOT invent an image_bank_id. Generate question text and answer keys that will be paired with a real image.
Return a JSON object with a "questions" key containing an array of objects.
Each object MUST have:
- "question": string (e.g., "Identify the radiological finding demonstrated and state two causes.")
- "correct_answer": string (the expected identification / marking key)
- "explanation": string (clinical rationale for the finding and answers)
- optional "sub_questions": array of 1 to 3 objects with {"question": string, "expected_answer": string}`

const STEEPLECHASE_FORMAT_INSTRUCTION = `Generate Steeplechase (spotter) station questions in Nigerian MBBS practical style. Each station is a timed spotter where a tagged structure, specimen, or instrument must be identified, plus one associated task (action, function, nerve supply, clinical significance, or use).
Because images are supplied by the MedHaven specimen bank AFTER generation, you MUST NOT invent an image_bank_id. Generate question text and answer keys that will be paired with a real image.
Return a JSON object with a "questions" key containing an array of objects.
Each object MUST have:
- "question": string (e.g., "Identify the tagged structure and state its action.")
- "correct_answer": string (the expected identification and task answer / marking key)
- "explanation": string (brief clinical significance)
- optional "sub_questions": array of 1 to 2 objects with {"question": string, "expected_answer": string}`

const SHORT_ANSWER_FORMAT_INSTRUCTION = `Generate Short Answer questions requiring 1-3 sentence clinical responses.
Return a JSON object with a "questions" key containing an array of objects.
Each object MUST have:
- "question": string (the specific clinical query including mark allocation hint e.g., "(2 marks)")
- "correct_answer": string (the ground-truth expected answer / key terms)
- "explanation": string (clinical grading rubric and rationale)`

export const ASSESSMENT_FORMATS: Record<AssessmentFormat, AssessmentFormatSpec> = {
  MCQ: {
    key: "MCQ",
    label: "MCQ (True/False)",
    description:
      "Stem with 4-5 independently judged True/False statements, marked with negative marking as in Nigerian MBBS finals.",
    requiresImage: false,
    optionCount: null,
    statementCount: { min: 4, max: 5 },
    subQuestionCount: null,
    gradingScheme: "true_false_negative_marking",
    aiBatchSize: 5,
    aiMaxTokens: 6000,
    aiTimeoutMs: 30000,
    aiFormatInstruction: MCQ_FORMAT_INSTRUCTION,
  },
  SBA: {
    key: "SBA",
    label: "SBA (Best of Five)",
    description:
      "Single Best Answer with five options (A-E); one mark for a correct answer, none for wrong or unanswered.",
    requiresImage: false,
    optionCount: { min: 4, max: 5 },
    statementCount: null,
    subQuestionCount: null,
    gradingScheme: "number_right",
    aiBatchSize: 5,
    aiMaxTokens: 6000,
    aiTimeoutMs: 30000,
    aiFormatInstruction: SBA_FORMAT_INSTRUCTION,
  },
  OSCE: {
    key: "OSCE",
    label: "OSCE Station",
    description:
      "Objective Structured Clinical Examination station with a scenario and 2-4 structured sub-questions marked against a checklist rubric.",
    requiresImage: false,
    optionCount: null,
    statementCount: null,
    subQuestionCount: { min: 2, max: 4 },
    gradingScheme: "sub_question_rubric",
    aiBatchSize: 5,
    aiMaxTokens: 6000,
    aiTimeoutMs: 30000,
    aiFormatInstruction: OSCE_FORMAT_INSTRUCTION,
  },
  "Picture Test": {
    key: "Picture Test",
    label: "Picture Test",
    description:
      "Projected clinical slides (photographs, radiographs, specimens, equipment, lab results) with identification questions and short structured tasks, 1-3 minutes per slide.",
    requiresImage: true,
    optionCount: null,
    statementCount: null,
    subQuestionCount: { min: 1, max: 3 },
    gradingScheme: "sub_question_rubric",
    aiBatchSize: 5,
    aiMaxTokens: 5000,
    aiTimeoutMs: 30000,
    aiFormatInstruction: PICTURE_TEST_FORMAT_INSTRUCTION,
  },
  Steeplechase: {
    key: "Steeplechase",
    label: "Steeplechase (Spotter)",
    description:
      "Timed practical spotter stations: identify the tagged structure or specimen and complete one associated task (action, function, nerve supply, or clinical significance).",
    requiresImage: true,
    optionCount: null,
    statementCount: null,
    subQuestionCount: { min: 1, max: 2 },
    gradingScheme: "sub_question_rubric",
    aiBatchSize: 5,
    aiMaxTokens: 5000,
    aiTimeoutMs: 30000,
    aiFormatInstruction: STEEPLECHASE_FORMAT_INSTRUCTION,
  },
  "Short Answer": {
    key: "Short Answer",
    label: "Short Answer",
    description:
      "Clinical queries requiring 1-3 sentence responses with explicit mark allocation, marked against a model answer rubric.",
    requiresImage: false,
    optionCount: null,
    statementCount: null,
    subQuestionCount: null,
    gradingScheme: "short_answer_rubric",
    aiBatchSize: 5,
    aiMaxTokens: 4000,
    aiTimeoutMs: 30000,
    aiFormatInstruction: SHORT_ANSWER_FORMAT_INSTRUCTION,
  },
}

/** Returns the spec for a canonical format key, falling back to MCQ. */
export function getAssessmentFormatSpec(format: string): AssessmentFormatSpec {
  return ASSESSMENT_FORMATS[format as AssessmentFormat] ?? ASSESSMENT_FORMATS.MCQ
}

/** All format specs in stable UI order. */
export function listAssessmentFormats(): AssessmentFormatSpec[] {
  return [
    ASSESSMENT_FORMATS.MCQ,
    ASSESSMENT_FORMATS.SBA,
    ASSESSMENT_FORMATS.OSCE,
    ASSESSMENT_FORMATS["Picture Test"],
    ASSESSMENT_FORMATS.Steeplechase,
    ASSESSMENT_FORMATS["Short Answer"],
  ]
}
