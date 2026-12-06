/**
 * MedHaven Quiz Engine
 *
 * Public entry point re-exporting the core validation engine, plus the
 * question bank selection and AI generation modules.
 */
export {
  createQuestionFingerprint,
  normalizeQuizFormat,
  validateQuestion,
  type TFStatement,
  type SubQuestion,
  type ValidatedQuestion,
  type ValidateQuestionOptions,
} from "./quiz-engine-core"

export { selectBankQuestions, type BankSelectionParams, type BankSelectionResult } from "./quiz-bank"
export { generateAIQuestionsBatch, type AIGenerationOptions } from "./quiz-ai"
