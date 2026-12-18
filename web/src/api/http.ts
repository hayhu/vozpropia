// Minimal fetch wrapper: same-origin only, typed JSON, Spanish errors.

export class ApiError extends Error {
  readonly status: number
  readonly detail: unknown
  readonly code: string | null
  readonly retryAfter: number | null

  constructor(status: number, message: string, detail: unknown = null, retryAfter: number | null = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
    this.retryAfter = retryAfter
    this.code =
      detail && typeof detail === 'object' && 'code' in detail && typeof detail.code === 'string'
        ? detail.code
        : null
  }
}

const STATUS_MESSAGES: Record<number, string> = {
  400: 'La petición no es válida.',
  403: 'El motor ha rechazado la operación.',
  404: 'No se ha encontrado el recurso.',
  409: 'Conflicto con el estado actual del motor.',
  413: 'El archivo es demasiado grande.',
  415: 'Formato de archivo no admitido.',
  422: 'Faltan datos o no son válidos.',
  429: 'Demasiados intentos seguidos. Espera un poco y vuelve a probar.',
  500: 'El motor ha tenido un error interno.',
  502: 'Error de comunicación con el motor.',
  503: 'El motor no está disponible ahora mismo.',
}

/** Extracts a human message from a FastAPI-style `detail`. */
export function detailMessage(detail: unknown): string | null {
  if (!detail) return null
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    const parts = detail
      .map((d) => (d && typeof d === 'object' && 'msg' in d ? String(d.msg) : null))
      .filter((m): m is string => Boolean(m))
    return parts.length ? parts.join(' · ') : null
  }
  if (typeof detail === 'object') {
    if ('message' in detail && typeof detail.message === 'string') return detail.message
    if ('error' in detail && typeof detail.error === 'string') return detail.error
    if ('detail' in detail) return detailMessage(detail.detail)
  }
  return null
}

async function toError(res: Response): Promise<ApiError> {
  let body: unknown = null
  try {
    body = await res.json()
  } catch {
    body = null
  }
  const detail = body && typeof body === 'object' && 'detail' in body ? body.detail : body
  const retryHeader = res.headers.get('Retry-After')
  const retryAfter = retryHeader && /^\d+$/.test(retryHeader) ? Number(retryHeader) : null
  const message = detailMessage(detail) ?? STATUS_MESSAGES[res.status] ?? `Error ${res.status}`
  return new ApiError(res.status, message, detail, retryAfter)
}

export async function request(path: string, init?: RequestInit): Promise<Response> {
  let res: Response
  try {
    res = await fetch(path, { credentials: 'same-origin', ...init })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new ApiError(
      0,
      'No se puede conectar con VozPropia. Comprueba que start.ps1 sigue en marcha.',
    )
  }
  if (!res.ok) throw await toError(res)
  return res
}

export async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await request(path, { signal, headers: { Accept: 'application/json' } })
  return (await res.json()) as T
}

export async function sendJson<T>(
  method: 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
): Promise<T> {
  const res = await request(path, {
    method,
    headers:
      body === undefined
        ? { Accept: 'application/json' }
        : { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (res.status === 204) return undefined as T
  const text = await res.text()
  return (text ? JSON.parse(text) : null) as T
}

export async function postForm<T>(path: string, form: FormData, signal?: AbortSignal): Promise<T> {
  const res = await request(path, { method: 'POST', body: form, signal })
  return (await res.json()) as T
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message
  if (err instanceof Error) return err.message
  return 'Ha ocurrido un error inesperado.'
}
