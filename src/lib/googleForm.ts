import { monetization, type GoogleFormPayload } from '../config/monetization'

export function googleFormBody(payload: GoogleFormPayload): URLSearchParams {
  const { fields, source } = monetization.googleForm
  const body = new URLSearchParams()
  body.set(fields.email, payload.email)
  body.set(fields.type, payload.type)
  body.set(fields.source, source)
  body.set(fields.name, payload.name ?? '')
  body.set(fields.company, payload.company ?? '')
  body.set(fields.interest, payload.interest ?? '')
  body.set(fields.message, payload.message ?? '')
  return body
}

export async function submitGoogleForm(payload: GoogleFormPayload): Promise<boolean> {
  const url = monetization.googleForm.formResponseUrl.trim()
  if (!url) return false
  await fetch(url, {
    method: 'POST',
    mode: 'no-cors',
    body: googleFormBody(payload),
  })
  return true
}
