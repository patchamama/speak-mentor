/** Models without a native JSON mode may wrap the object in a Markdown fence. */
export function stripCodeFence(text: string): string {
  const fenced = text.trim().match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  return fenced ? fenced[1] : text
}

/** Local models often add reasoning or prose around the JSON object. */
export function extractJsonObject(text: string): string {
  const body = text.replace(/<think>[\s\S]*?<\/think>/gi, '')
  const start = body.indexOf('{')
  const end = body.lastIndexOf('}')
  return start >= 0 && end > start ? body.slice(start, end + 1) : stripCodeFence(body)
}
