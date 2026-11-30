export interface ScoredTFStatement {
  answer: boolean
}

export interface ScoredQuestion {
  tf_options?: ScoredTFStatement[] | null
  sub_questions?: unknown[] | null
}

export interface QuizScore {
  score: number
  total: number
}

export function scoreTrueFalseQuestions(
  questions: ScoredQuestion[],
  answers: Record<string, boolean>
): QuizScore {
  let score = 0
  let total = 0

  questions.forEach((question, questionIndex) => {
    if (!Array.isArray(question.tf_options)) return
    question.tf_options.forEach((statement, statementIndex) => {
      total += 1
      const answer = answers[`${questionIndex}_${statementIndex}`]
      if (answer === undefined) return
      score += answer === statement.answer ? 1 : -1
    })
  })

  return { score, total }
}

export function scoreGradedSubQuestions(
  questions: ScoredQuestion[],
  gradedAnswers: Record<string, boolean>
): QuizScore {
  let score = 0
  let total = 0

  questions.forEach((question, questionIndex) => {
    if (!Array.isArray(question.sub_questions)) return
    question.sub_questions.forEach((_, subQuestionIndex) => {
      total += 1
      if (gradedAnswers[`${questionIndex}_${subQuestionIndex}`] === true) {
        score += 1
      }
    })
  })

  return { score, total }
}

export function scoreSelectedAnswers(
  answers: Record<number, { correct: boolean }>
): number {
  return Object.values(answers).filter((answer) => answer.correct).length
}
