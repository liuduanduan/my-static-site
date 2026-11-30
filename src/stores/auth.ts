import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  fetchCurrentUser, login, logout, register,
  type AuthUser, type LoginPayload, type RegisterPayload, type RegisterResult,
} from '@/api/auth'
import { ApiError } from '@/api/client'
import { turnstileToken } from '@/utils/turnstile'

function withTurnstile<T extends object>(payload: T): T {
  const token = turnstileToken()
  return token ? { ...payload, turnstileToken: token } : { ...payload }
}

export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthUser | null>(null)
  const loaded = ref(false)
  let inflight: Promise<void> | null = null

  const isAuthenticated = computed(() => user.value !== null)
  const isAdmin = computed(() => user.value?.role === 'admin')

  async function load() {
    try {
      const result = await fetchCurrentUser()
      user.value = result.user
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        user.value = null
      } else {
        console.warn('[auth] failed to load current user', error)
      }
    } finally {
      loaded.value = true
    }
  }

  /** 页面初始化与路由守卫共用同一次 /me 请求，避免重复调用。 */
  function ensureLoaded(): Promise<void> {
    if (loaded.value) return Promise.resolve()
    if (!inflight) {
      inflight = load().finally(() => { inflight = null })
    }
    return inflight
  }

  function setUser(next: AuthUser) {
    user.value = next
    loaded.value = true
  }

  function clearUser() {
    user.value = null
    loaded.value = true
  }

  async function signIn(payload: LoginPayload) {
    const result = await login(withTurnstile(payload))
    setUser(result.user)
    return result
  }

  async function signUp(payload: RegisterPayload): Promise<RegisterResult> {
    const result = await register(withTurnstile(payload))
    setUser(result.user)
    return result
  }

  async function signOut() {
    try {
      await logout()
    } catch (error) {
      // 会话已失效（401）时同样清理本地状态；网络错误交还调用方提示。
      if (!(error instanceof ApiError)) throw error
    } finally {
      clearUser()
    }
  }

  return {
    user, loaded, isAuthenticated, isAdmin,
    ensureLoaded, setUser, clearUser, signIn, signUp, signOut,
  }
})
