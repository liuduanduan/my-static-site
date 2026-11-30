/** 密码学安全随机令牌、SHA-256 哈希与常量时间字符串比较。 */

const encoder = new TextEncoder()

export function randomToken(bytes = 32): string {
  const value = crypto.getRandomValues(new Uint8Array(bytes))
  return Array.from(value, (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

export function constantTimeEqual(a: string, b: string): boolean {
  const left = encoder.encode(a)
  const right = encoder.encode(b)
  if (left.length !== right.length) return false
  let diff = 0
  for (let i = 0; i < left.length; i++) diff |= left[i]! ^ right[i]!
  return diff === 0
}

export function isTestMode(env: { APP_ENV: string; AUTH_TEST_MODE?: string }): boolean {
  return env.APP_ENV !== 'production' && env.AUTH_TEST_MODE === 'true'
}
