import { createHash } from "crypto"
import { getAssessmentFormatSpec } from "./assessment-formats"

export interface TFStatement {
  statement: string
  answer: boolean
}

export interface SubQuestion {
  id?: string
  question: string
  expected_answer: string
  explanation?: string
}

export interface ValidatedQuestion {
  id?: string
  question: string
  options: string[]
  correct_answer: string
  explanation: string
  tf_options?: TFStatement[] | null
  sub_questions?: SubQuestion[] | null
  image_bank_id?: string | null
  difficulty?: string
  high_yield_weight?: number
  provenance?: Record<string, any>
  question_fingerprint?: string
  format?: string
  topic?: string
  subtopic?: string
}

export function normalizeQuizFormat(format: unknown): string {
  const value = String(format || "MCQ").trim().toLowerCase().replace(/[\s_-]+/g, " ")
  if (value === "mcq" || value === "multiple choice") return "MCQ"
  if (value === "sba" || value === "single best answer") return "SBA"
  if (value === "osce" || value === "osce station") return "OSCE"
  if (value === "short answer" || value === "short") return "Short Answer"
  if (value === "picture test" || value === "picture") return "Picture Test"
  if (value === "steeplechase") return "Steeplechase"
  return String(format || "MCQ").trim()
}

function parseBoolean(value: unknown): boolean | null {
  if (typeof value === "boolean") return value
  if (typeof value === "number" && (value === 0 || value === 1)) return value === 1
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase()
    if (normalized === "true" || normalized === "t" || normalized === "1") return true
    if (normalized === "false" || normalized === "f" || normalized === "0") return false
  }
  return null
}

export function createQuestionFingerprint(questionText: string, format: string): string {
  const normalized = `${format.toUpperCase()}:${questionText.trim().toLowerCase().replace(/\s+/g, " ")}`
  return createHash("sha256").update(normalized).digest("hex")
}

export interface ValidateQuestionOptions {
  /**
   * Allows AI-generated questions in image-required formats (Picture Test,
   * Steeplechase) to validate without an image_bank_id. The API route pairs
   * them with real specimen-bank images after generation. Bank-sourced
   * questions always require a real image_bank_id.
   */
  allowMissingImage?: boolean
}

/**
 * Strict Validation Engine for Medical Questions
 * Enforces format expectations and rejects malformed questions without guessing or fixing correctness.
 */
export function validateQuestion(raw: any, expectedFormat: string, opts?: ValidateQuestionOptions): ValidatedQuestion | null {
  if (!raw || typeof raw !== "object") return null
  const format = normalizeQuizFormat(expectedFormat || raw.format || "MCQ")
  const allowMissingImage = opts?.allowMissingImage === true

  const questionText = typeof raw.question === "string" ? raw.question.trim() : typeof raw.question_text === "string" ? raw.question_text.trim() : ""
  if (!questionText || questionText.length < 5) return null

  const fingerprint = createQuestionFingerprint(questionText, format)

  if (format === "SBA") {
    let options: string[] = []
    if (Array.isArray(raw.options)) {
      options = raw.options.map((o: any) => String(o).trim()).filter(Boolean)
    } else if (raw.options && typeof raw.options === "object") {
      options = Object.values(raw.options).map((o: any) => String(o).trim()).filter(Boolean)
    }

    // Nigerian MBBS SBA is "Best of Five" (A-E); accept 4 or 5 distinct options.
    if (options.length < 4 || options.length > 5) return null

    let rawCorrect = typeof raw.correct_answer === "string" ? raw.correct_answer.trim() : ""
    if (!rawCorrect) return null

    // Check if correct_answer matches option letter e.g., "A", "Option A", "Choice B"
    const cleanKey = rawCorrect.replace(/^(option|choice)\s*/i, "").replace(/[\):.]/g, "").trim().toUpperCase()
    let matchedCorrect = rawCorrect

    if (["A", "B", "C", "D", "E"].includes(cleanKey)) {
      const idx = cleanKey.charCodeAt(0) - 65
      if (options[idx]) {
        matchedCorrect = options[idx]
      }
    } else if (/^[0-4]$/.test(cleanKey)) {
      const idx = parseInt(cleanKey, 10)
      if (options[idx]) {
        matchedCorrect = options[idx]
      }
    }

    // Must match one of the options exactly
    const exactMatch = options.find((opt) => opt === matchedCorrect) || options.find((opt) => opt.toLowerCase() === matchedCorrect.toLowerCase())
    if (!exactMatch) {
      return null // Reject question rather than guessing or picking options[0]
    }

    return {
      id: raw.id,
      question: questionText,
      options,
      correct_answer: exactMatch,
      explanation: typeof raw.explanation === "string" && raw.explanation.trim() ? raw.explanation.trim() : "No explanation provided.",
      image_bank_id: raw.image_bank_id || null,
      difficulty: raw.difficulty || "medium",
      high_yield_weight: Number(raw.high_yield_weight) || 1.0,
      provenance: raw.provenance || { source: "validated" },
      question_fingerprint: fingerprint,
      format: "SBA",
      topic: raw.topic,
      subtopic: raw.subtopic
    }
  }

  if (format === "MCQ") {
    const rawTf = raw.tf_options || raw.tfOptions
    if (!Array.isArray(rawTf) || rawTf.length < 4 || rawTf.length > 5) return null

    const validTf: TFStatement[] = []
    for (const item of rawTf) {
      if (!item || typeof item !== "object") return null
      const statement = typeof item.statement === "string" ? item.statement.trim() : ""
      if (!statement) return null
      const answer = parseBoolean(item.answer)
      if (answer === null) return null
      validTf.push({ statement, answer })
    }

    const summaryAnswer = validTf
      .map((opt, idx) => `${String.fromCharCode(65 + idx)}: ${opt.answer ? "True" : "False"}`)
      .join(", ")

    return {
      id: raw.id,
      question: questionText,
      options: [],
      correct_answer: typeof raw.correct_answer === "string" && raw.correct_answer.trim() ? raw.correct_answer.trim() : summaryAnswer,
      explanation: typeof raw.explanation === "string" && raw.explanation.trim() ? raw.explanation.trim() : "No explanation provided.",
      tf_options: validTf,
      image_bank_id: raw.image_bank_id || null,
      difficulty: raw.difficulty || "medium",
      high_yield_weight: Number(raw.high_yield_weight) || 1.0,
      provenance: raw.provenance || { source: "validated" },
      question_fingerprint: fingerprint,
      format: "MCQ",
      topic: raw.topic,
      subtopic: raw.subtopic
    }
  }

  if (format === "Short Answer") {
    const correctAnswer = typeof raw.correct_answer === "string" ? raw.correct_answer.trim() : ""
    if (!correctAnswer) return null

    return {
      id: raw.id,
      question: questionText,
      options: [],
      correct_answer: correctAnswer,
      explanation: typeof raw.explanation === "string" && raw.explanation.trim() ? raw.explanation.trim() : "Model rubric & clinical guidance provided above.",
      image_bank_id: raw.image_bank_id || null,
      difficulty: raw.difficulty || "medium",
      high_yield_weight: Number(raw.high_yield_weight) || 1.0,
      provenance: raw.provenance || { source: "validated" },
      question_fingerprint: fingerprint,
      format: "Short Answer",
      topic: raw.topic,
      subtopic: raw.subtopic
    }
  }

  if (format === "OSCE") {
    const rawSubQs = raw.sub_questions || raw.subQuestions
    if (!Array.isArray(rawSubQs) || rawSubQs.length < 2 || rawSubQs.length > 5) return null

    const validSubQs: SubQuestion[] = []
    for (const sq of rawSubQs) {
      if (!sq || typeof sq !== "object") return null
      const q = typeof sq.question === "string" ? sq.question.trim() : ""
      const exp = typeof sq.expected_answer === "string" ? sq.expected_answer.trim() : typeof sq.answer === "string" ? sq.answer.trim() : ""
      if (!q || !exp) return null
      validSubQs.push({
        id: sq.id,
        question: q,
        expected_answer: exp,
        explanation: typeof sq.explanation === "string" ? sq.explanation.trim() : undefined
      })
    }

    return {
      id: raw.id,
      question: questionText,
      options: [],
      correct_answer: typeof raw.correct_answer === "string" && raw.correct_answer.trim() ? raw.correct_answer.trim() : "OSCE Station Evaluation Key",
      explanation: typeof raw.explanation === "string" && raw.explanation.trim() ? raw.explanation.trim() : "Overall station clinical performance rubric.",
      sub_questions: validSubQs,
      image_bank_id: raw.image_bank_id || null,
      difficulty: raw.difficulty || "medium",
      high_yield_weight: Number(raw.high_yield_weight) || 1.0,
      provenance: raw.provenance || { source: "validated" },
      question_fingerprint: fingerprint,
      format: "OSCE",
      topic: raw.topic,
      subtopic: raw.subtopic
    }
  }

  if (format === "Picture Test" || format === "Steeplechase") {
    const imageBankId = typeof raw.image_bank_id === "string" ? raw.image_bank_id.trim() : ""
    const correctAnswer = typeof raw.correct_answer === "string" ? raw.correct_answer.trim() : ""
    if ((!imageBankId && !allowMissingImage) || !correctAnswer) return null

    return {
      id: raw.id,
      question: questionText,
      options: Array.isArray(raw.options)
        ? raw.options.map((option: unknown) => String(option).trim()).filter(Boolean)
        : [],
      correct_answer: correctAnswer,
      explanation: typeof raw.explanation === "string" && raw.explanation.trim() ? raw.explanation.trim() : "No explanation provided.",
      image_bank_id: imageBankId || null,
      difficulty: raw.difficulty || "medium",
      high_yield_weight: Number(raw.high_yield_weight) || 1.0,
      provenance: raw.provenance || { source: "validated" },
      question_fingerprint: fingerprint,
      format,
      topic: raw.topic,
      subtopic: raw.subtopic
    }
  }

  return null
}
