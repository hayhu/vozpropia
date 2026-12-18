import type { ConsentInput, Relationship } from '../api/types'

export interface ConsentDraft {
  ownerName: string
  relationship: Relationship | null
  note: string
  accepted: boolean
}

export const EMPTY_CONSENT: ConsentDraft = { ownerName: '', relationship: null, note: '', accepted: false }

export function consentProblems(d: ConsentDraft): string[] {
  const out: string[] = []
  if (!d.ownerName.trim()) out.push('Indica el nombre del titular de la voz.')
  if (!d.relationship) out.push('Indica si es tu voz o si tienes autorización.')
  if (d.relationship === 'authorized' && d.note.trim().length < 10)
    out.push('Describe la autorización del titular (quién, cuándo y cómo la dio).')
  if (!d.accepted) out.push('Debes aceptar el compromiso de uso responsable.')
  return out
}

export function toConsentInput(d: ConsentDraft, profileId: string, voiceName: string): ConsentInput {
  return {
    profile_id: profileId,
    voice_name: voiceName,
    owner_name: d.ownerName.trim(),
    relationship: d.relationship ?? 'self',
    authorization_note: d.relationship === 'authorized' ? d.note.trim() : '',
    accepted_terms: d.accepted,
  }
}

export const attestationBasis = (r: Relationship) => (r === 'self' ? 'own_voice' : 'speaker_permission')
