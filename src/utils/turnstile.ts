/**
 * 本地开发专用：后端在 AUTH_TEST_MODE=true 时要求提交测试 Turnstile 令牌。
 * 该值仅在开发构建中读取；生产构建不会携带，也不会绕过服务端真实校验。
 */
export function turnstileToken(): string | undefined {
  if (!import.meta.env.DEV) return undefined
  const value: unknown = import.meta.env.VITE_TURNSTILE_TEST_TOKEN
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}
