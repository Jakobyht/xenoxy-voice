// The same projection is shown before consent and sent to the text model.
// Coach output is context only. A generated line may have been interrupted.
export function transcript(session) {
  const turns = []
  const questions = new Map()
  for (const r of session.replies || []) {
    if (!Number.isInteger(r.after) || !r.text) continue
    const list = questions.get(r.after) || []
    list.push({ role: 'coach', text: r.text })
    questions.set(r.after, list)
  }
  for (const [index, { id, text, nameHint }] of session.words.entries()) {
    turns.push(...(questions.get(index) || []), { role: 'user', id, text, ...(nameHint?{nameHint}:{}) })
  }
  turns.push(...(questions.get(session.words.length) || []))
  return turns
}
