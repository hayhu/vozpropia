// Local consent register kept by the VozPropia server (data/consents.json).
import { getJson, sendJson } from './http'
import type { ConsentInput, ConsentRecord, ServerInfo } from './types'

export const listConsents = (signal?: AbortSignal) => getJson<ConsentRecord[]>('/api/consents', signal)

export const createConsent = (input: ConsentInput) =>
  sendJson<ConsentRecord>('POST', '/api/consents', input)

export const deleteConsent = (profileId: string) =>
  sendJson<void>('DELETE', `/api/consents/${encodeURIComponent(profileId)}`)

export const getServerInfo = (signal?: AbortSignal) => getJson<ServerInfo>('/api/info', signal)
