import { getAssessmentFormatSpec } from "./assessment-formats"
import { normalizeQuizFormat, validateQuestion, type ValidatedQuestion } from "./quiz-engine-core"

export interface AIGenerationOptions {
  courseCodeTitle: string
  topic: string
  format: string
  count: number
  groundingContext?: string
  blueprintContext?: string
  existingFingerprints?: Set<string>
}

const SBA_INSTRUCTION = `Generate Single Best Answer (SBA) questions in professional medical school examination style (MBBS finals / University exam format):

1. TARGET SBA STYLE DISTRIBUTION:
   - 60-70% Concise Knowledge, Concept & Direct Application SBAs testing core principles, mechanisms, definitions, classifications, anatomy, physiology, pathology, pharmacology, drug selection, indications, contraindications, complications, first-line/next-best investigations, diagnosis, management, radiological findings, clinical distinctions, important exceptions, comparisons, and common examination traps. Use natural medical-school examination constructions such as "Concerning...", "Regarding...", "Which of the following is true?", "Which of the following is NOT...", "...except", "All of the following...". Difficulty must stem from challenging medical concepts and plausible distractors - NOT from artificially long stems.
   - 20-25% Short Clinical-Application SBAs: focused clinical scenarios (1-2 sentences).
   - 10-15% Longer Clinical Vignettes (3-4 sentences), only where detailed context genuinely drives decision-making.

2. STYLE:
   - Adapt wording and emphasis to the specific course.
   - Do NOT convert straightforward knowledge questions into long patient stories. Retain clinically meaningful biodata only when it affects diagnosis, risk stratification, drug selection, investigation, management, or prognosis.

3. STRUCTURE REQUIREMENTS:
   Return a JSON object with a "questions" key containing an array of objects.
   Each object MUST have:
   - "question": string (the question stem)
   - "options": array of EXACTLY 5 distinct, plausible strings (Nigerian MBBS "Best of Five" style, options A through E)
   - "correct_answer": string (MUST match one of the strings inside "options" EXACTLY, or be a letter A-E)
   - "explanation": string (thorough rationale)`

const OPH500_MCQ_INSTRUCTION = `SPECIAL INSTRUCTION FOR UNIVERSITY OF JOS OPHTHALMOLOGY (OPH500) MCQs:
Generate 500L MBBS Ophthalmology MCQs strictly matching the historical University of Jos examination pattern:
1. Use direct, concise, pathology-heavy academic stems ("Concerning diabetic retinopathy:", "In myopia:", "Causes of corneal scarring include:", "Possible risk factors for glaucoma include:").
2. Provide EXACTLY 4 to 5 independently judgeable True/False statements per stem in "tf_options". Each statement must be unambiguously True or False based on current verified medical knowledge.
3. Emphasize core exam topics: diabetic retinopathy, thyroid eye disease, cataract, refractive errors, pterygium, trachoma, glaucoma, xerophthalmia, vitamin A deficiency, corneal scarring/ulcer, chemical eye injuries, ocular trauma, sympathetic ophthalmia, ocular anaesthesia, retinoblastoma, lid swellings, ophthalmia neonatorum, slit lamp, ocular anatomy and physiology, pupillary reactions, visual acuity, Snellen chart, tear film, hyphema, bacterial conjunctivitis, crystalline lens anatomy, acute iridocyclitis, hypertensive retinopathy, sickle cell retinopathy, strabismus, ptosis, HIV ocular manifestations, avoidable blindness, Vision 2020, congenital nasolacrimal duct obstruction, ocular laser, direct ophthalmoscopy, ocular pharmacology.
4. Generate fresh, original questions. Do NOT copy historical past paper text.

Return a JSON object with a "questions" key containing an array of objects.
Each object MUST have:
- "question": string (concise stem)
- "tf_options": array of 4 to 5 objects with {"statement": string, "answer": boolean}
- "correct_answer": string summary (e.g., "A: True, B: False, C: True, D: False, E: True")
- "explanation": string (thorough medical rationale for each statement)`

const OPH500_SHORT_ANSWER_INSTRUCTION = `SPECIAL INSTRUCTION FOR UNIVERSITY OF JOS OPHTHALMOLOGY (OPH500) SHORT ANSWER / ESSAY:
Generate undergraduate Ophthalmology essay/short answer questions using the structured academic examination format of University of Jos past papers. Use concise, structured multi-part queries (e.g., "[Topic]: (a) definition, (b) clinical presentation/features, (c) principles of treatment and prevention").

Return a JSON object with a "questions" key containing an array of objects.
Each object MUST have:
- "question": string (structured query prompt including mark allocation hint)
- "correct_answer": string (ground-truth expected clinical answer key & key terms)
- "explanation": string (structured clinical grading rubric and rationale)`

/**
 * Generates questions using bounded Groq AI calls with strict validation and
 * fingerprint duplicate suppression. Batch size, token budget, and timeout
 * come from the assessment format framework.
 */
export async function generateAIQuestionsBatch(
  options: AIGenerationOptions
): Promise<ValidatedQuestion[]> {
  const apiKey = process.env.GROQ_API_KEY
  if (!apiKey) {
    throw new Error("GROQ_API_KEY configuration missing on server")
  }

  const model = process.env.GROQ_MODEL || "openai/gpt-oss-20b"
  const canonicalFormat = normalizeQuizFormat(options.format)
  const spec = getAssessmentFormatSpec(canonicalFormat)
  const countToGenerate = Math.min(Math.max(options.count, 1), spec.aiBatchSize)
  const existingFingerprints = options.existingFingerprints || new Set<string>()
  const isOphthalmology = /OPH500|OPH\s*500|ophthalmology/i.test(options.courseCodeTitle || "") || /OPH500|ophthalmology/i.test(options.blueprintContext || "")

  let formatInstruction = ""
  if (canonicalFormat === "SBA") {
    formatInstruction = SBA_INSTRUCTION
  } else if (canonicalFormat === "MCQ" && isOphthalmology) {
    formatInstruction = OPH500_MCQ_INSTRUCTION
  } else if (canonicalFormat === "Short Answer" && isOphthalmology) {
    formatInstruction = OPH500_SHORT_ANSWER_INSTRUCTION
  } else {
    // MCQ (generic), OSCE, Picture Test, Steeplechase, and future formats
    // take their instruction from the assessment format framework. This
    // fixes the previously-missing Picture Test / Steeplechase instructions
    // that made AI mode always fail for those formats.
    formatInstruction = spec.aiFormatInstruction
  }

  let systemPrompt = `You are a top-tier medical professor and board exam creator. Generate exactly ${countToGenerate} questions.
You MUST return ONLY valid JSON matching the format structure. Do NOT wrap in markdown backticks or include raw conversational text.

${formatInstruction}`

  if (options.groundingContext) {
    systemPrompt += `\n\nMedHaven Material Reference:\n${options.groundingContext}`
  }

  if (options.blueprintContext) {
    systemPrompt += `\n\nExam Blueprint & Style Patterns:\n${options.blueprintContext}`
  }

  const userPrompt = `Generate ${countToGenerate} ${canonicalFormat} questions for:
Course: ${options.courseCodeTitle}
Topic: ${options.topic}`

  // Timeout sized by the format framework to fail fast and trigger bank
  // fallback cleanly (previously hard-coded 15s).
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), spec.aiTimeoutMs)

  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ],
        response_format: { type: "json_object" },
        temperature: 0.6,
        max_tokens: spec.aiMaxTokens
      })
    })

    clearTimeout(timeoutId)

    if (!res.ok) {
      const errText = await res.text()
      console.error(`Groq AI request failed with status ${res.status}:`, errText)
      throw new Error(`AI Provider HTTP Error ${res.status}`)
    }

    const data = await res.json()
    const content = data.choices?.[0]?.message?.content
    if (!content) {
      throw new Error("AI returned empty completion content")
    }

    let parsed: any
    try {
      parsed = JSON.parse(content)
    } catch (e) {
      throw new Error("AI output was not valid JSON")
    }

    let rawQuestions: any[] = []
    if (Array.isArray(parsed)) {
      rawQuestions = parsed
    } else if (parsed && typeof parsed === "object") {
      if (Array.isArray(parsed.questions)) rawQuestions = parsed.questions
      else {
        const found = Object.values(parsed).find((val) => Array.isArray(val))
        if (found) rawQuestions = found as any[]
      }
    }

    // Image-required formats (Picture Test, Steeplechase) are paired with
    // real specimen-bank images by the API route after generation, so AI
    // output may legitimately omit image_bank_id.
    const allowMissingImage = spec.requiresImage

    const validatedBatch: ValidatedQuestion[] = []
    for (const item of rawQuestions) {
      const vq = validateQuestion(item, canonicalFormat, { allowMissingImage })
      if (vq) {
        if (!existingFingerprints.has(vq.question_fingerprint!)) {
          existingFingerprints.add(vq.question_fingerprint!)
          if (isOphthalmology) {
            vq.provenance = {
              source: "ai_generated",
              reference_style: "University of Jos Ophthalmology past questions",
              reference_course: "OPH500",
              model,
              generated_at: new Date().toISOString()
            }
          } else {
            vq.provenance = {
              source: "ai_generated",
              model,
              generated_at: new Date().toISOString()
            }
          }
          validatedBatch.push(vq)
        }
      }
    }

    return validatedBatch
  } catch (err: any) {
    clearTimeout(timeoutId)
    console.warn("AI generation batch failed or timed out:", err?.message || err)
    throw err
  }
}
