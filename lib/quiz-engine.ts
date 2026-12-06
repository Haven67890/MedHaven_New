/**
 * Barrel module: the quiz engine is split into focused modules so the
 * existing "@/lib/quiz-engine" import path keeps working unchanged.
 *
 * - quiz-engine-core: format normalization, fingerprints, strict validation
 * - quiz-bank: deterministic question_bank selection with fallbacks
 * - quiz-ai: bounded Groq AI generation with framework-driven budgets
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

export {
  selectBankQuestions,
  type BankSelectionParams,
  type BankSelectionResult,
} from "./quiz-bank"

export {
  generateAIQuestionsBatch,
  type AIGenerationOptions,
} from "./quiz-ai"
