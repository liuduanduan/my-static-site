import { ApiError } from './client'

export type UploadKind = 'avatar' | 'problem_image' | 'solution_evidence'

export interface UploadResult {
  upload: {
    id: string
    kind: UploadKind
    url: string
    mimeType: string
    sizeBytes: number
  }
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))
  return match?.[1] ? decodeURIComponent(match[1]) : null
}

/** 图片上传必须使用 multipart/form-data，因此不经过 JSON API Client。 */
export async function uploadImage(file: File, kind: UploadKind): Promise<UploadResult> {
  const form = new FormData()
  form.set('kind', kind)
  form.set('file', file)
  const headers: Record<string, string> = { Accept: 'application/json' }
  const csrf = readCookie('solve_one_csrf')
  if (csrf) headers['X-CSRF-Token'] = csrf

  const response = await fetch('/api/uploads', {
    method: 'POST',
    body: form,
    headers,
    credentials: 'include',
  })
  const text = await response.text()
  let data: unknown = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = null
  }
  if (!response.ok) {
    const payload = (data as { error?: { code?: string; message?: string } } | null)?.error
    throw new ApiError(
      response.status,
      payload?.code ?? 'UPLOAD_FAILED',
      payload?.message ?? response.statusText,
    )
  }
  return data as UploadResult
}
