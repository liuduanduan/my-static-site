import { request } from './client'

export interface AuthUser {
  id: string
  username: string
  displayName: string
  email: string
  avatarUrl: string | null
  bio: string | null
  location?: string | null
  role: 'user' | 'moderator' | 'admin'
  status?: 'active' | 'suspended'
  reputation: number
  locale: string
  emailVerifiedAt: string | null
  createdAt: string
}

export interface AuthSession {
  id: string
  userAgent: string | null
  createdAt: string
  expiresAt: string
  current: boolean
}

export interface LoginPayload {
  identifier: string
  password: string
  turnstileToken?: string
}

export interface RegisterPayload {
  username: string
  email: string
  password: string
  displayName?: string
  turnstileToken?: string
}

export interface RegisterResult {
  user: AuthUser
  emailSent: boolean
}

export function fetchCurrentUser(): Promise<{ user: AuthUser }> {
  return request<{ user: AuthUser }>('/api/auth/me')
}

export function login(payload: LoginPayload): Promise<{ user: AuthUser }> {
  return request<{ user: AuthUser }>('/api/auth/login', { method: 'POST', body: payload })
}

export function register(payload: RegisterPayload): Promise<RegisterResult> {
  return request<RegisterResult>('/api/auth/register', { method: 'POST', body: payload })
}

export function logout(): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' })
}

export function fetchSessions(): Promise<{ sessions: AuthSession[] }> {
  return request('/api/auth/sessions')
}

export function revokeSession(id: string): Promise<{ ok: boolean }> {
  return request(`/api/auth/sessions/${id}`, { method: 'DELETE' })
}

export function verifyEmail(token: string): Promise<{ ok: boolean }> {
  return request('/api/auth/verify-email', { method: 'POST', body: { token } })
}

export function resendVerification(email: string, turnstileToken?: string): Promise<{ ok: boolean }> {
  return request('/api/auth/resend-verification', {
    method: 'POST',
    body: turnstileToken ? { email, turnstileToken } : { email },
  })
}

export function forgotPassword(email: string, turnstileToken?: string): Promise<{ ok: boolean }> {
  return request('/api/auth/forgot-password', {
    method: 'POST',
    body: turnstileToken ? { email, turnstileToken } : { email },
  })
}

export function resetPassword(token: string, password: string): Promise<{ ok: boolean }> {
  return request('/api/auth/reset-password', { method: 'POST', body: { token, password } })
}
