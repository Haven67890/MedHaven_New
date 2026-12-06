import { normalizeQuizFormat, validateQuestion, type ValidatedQuestion } from "./quiz-engine-core"

export interface BankSelectionParams {
  course_id: string
  topic?: string
  subtopic?: string
  format: string
  count: number
  user_id?: string
  exclude_ids?: string[]
  exclude_fingerprints?: Set<string>
}

export interface BankSelectionResult {
  questions: ValidatedQuestion[]
  match_level: "exact_topic" | "subtopic" | "course_level" | "broad_fallback"
  is_partial: boolean
  total_found: number
}

export async function selectBankQuestions(
  supabase: any,
  params: BankSelectionParams
): Promise<BankSelectionResult> {
  const { course_id, topic, subtopic, format: requestedFormat, count, user_id, exclude_ids = [], exclude_fingerprints } = params
  const format = normalizeQuizFormat(requestedFormat)
  const targetCount = Math.min(Math.max(count, 1), 30)

  const historyExcludedSet = new Set<string>(exclude_ids)
  const historyFingerprintsSet = new Set<string>()
  if (user_id) {
    try {
      const { data: history } = await supabase
        .from("user_question_history")
        .select("question_id, question_bank:question_bank(question_fingerprint)")
        .eq("user_id", user_id)
      if (history && history.length > 0) {
        history.forEach((h: any) => {
          if (h.question_id) historyExcludedSet.add(h.question_id)
          if (h.question_bank?.question_fingerprint) {
            historyFingerprintsSet.add(h.question_bank.question_fingerprint)
          }
        })
      }
    } catch (err) {
      console.warn("Could not fetch user question history for exclusion:", err)
    }
  }

  let selectedQuestions: ValidatedQuestion[] = []
  let matchLevel: "exact_topic" | "subtopic" | "course_level" | "broad_fallback" = "exact_topic"

  const fetchCandidates = async (queryModifier: (query: any) => any) => {
    let query = supabase
      .from("question_bank")
      .select("*")
      .eq("status", "active")
      .ilike("format", format)
    query = queryModifier(query)

    const { data, error } = await query
      .order("high_yield_weight", { ascending: false })
      .limit(50)

    if (error || !data) {
      console.error("Error querying question_bank:", error)
      return []
    }

    const validList: ValidatedQuestion[] = []
    for (const item of data) {
      if (historyExcludedSet.has(item.id)) continue
      if (item.question_fingerprint) {
        if (historyFingerprintsSet.has(item.question_fingerprint)) continue
        if (exclude_fingerprints?.has(item.question_fingerprint)) continue
      }
      const vq = validateQuestion(item, format)
      if (vq) validList.push(vq)
    }
    return validList
  }

  if (topic && topic.trim() && topic !== "General Course Review") {
    const trimmedTopic = topic.trim()
    const exactMatches = await fetchCandidates((q) =>
      q.eq("course_id", course_id).ilike("topic", `%${trimmedTopic}%`)
    )
    for (const q of exactMatches) {
      if (!selectedQuestions.some((s) => s.id === q.id || s.question_fingerprint === q.question_fingerprint)) {
        selectedQuestions.push(q)
        historyExcludedSet.add(q.id!)
      }
      if (selectedQuestions.length >= targetCount) break
    }
  }

  if (selectedQuestions.length < targetCount && subtopic && subtopic.trim()) {
    matchLevel = "subtopic"
    const subMatches = await fetchCandidates((q) =>
      q.eq("course_id", course_id).ilike("subtopic", `%${subtopic.trim()}%`)
    )
    for (const q of subMatches) {
      if (!selectedQuestions.some((s) => s.id === q.id || s.question_fingerprint === q.question_fingerprint)) {
        selectedQuestions.push(q)
        historyExcludedSet.add(q.id!)
      }
      if (selectedQuestions.length >= targetCount) break
    }
  }

  if (selectedQuestions.length < targetCount) {
    if (selectedQuestions.length === 0) matchLevel = "course_level"
    const courseMatches = await fetchCandidates((q) => q.eq("course_id", course_id))
    for (const q of courseMatches) {
      if (!selectedQuestions.some((s) => s.id === q.id || s.question_fingerprint === q.question_fingerprint)) {
        selectedQuestions.push(q)
        historyExcludedSet.add(q.id!)
      }
      if (selectedQuestions.length >= targetCount) break
    }
  }

  if (selectedQuestions.length < targetCount) {
    if (selectedQuestions.length === 0) matchLevel = "broad_fallback"
    const broadMatches = await fetchCandidates((q) => q)
    for (const q of broadMatches) {
      if (!selectedQuestions.some((s) => s.id === q.id || s.question_fingerprint === q.question_fingerprint)) {
        selectedQuestions.push(q)
        historyExcludedSet.add(q.id!)
      }
      if (selectedQuestions.length >= targetCount) break
    }
  }

  const isPartial = selectedQuestions.length < targetCount

  return {
    questions: selectedQuestions.slice(0, targetCount),
    match_level: matchLevel,
    is_partial: isPartial,
    total_found: selectedQuestions.length
  }
}
