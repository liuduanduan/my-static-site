/**
 * 密码哈希：Cloudflare Workers 原生 WebCrypto PBKDF2-HMAC-SHA256。
 * 参数：600,000 次迭代、16 字节随机盐、32 字节输出（OWASP 推荐基线）。
 * 选择原因：hash-wasm 的 Argon2id 在真实 Worker 中触发
 * “Wasm code generation disallowed by embedder”，不能用于该运行环境。
 */
import { constantTimeEqual, randomToken } from './tokens'

export const PASSWORD_PARAMETERS = Object.freeze({
  algorithm: 'PBKDF2-HMAC-SHA256',
  iterations: 600_000,
  saltLengthBytes: 16,
  hashLengthBytes: 32,
})

// 不存在账号登录时仍执行同参数派生，降低基于响应时间的账号枚举风险。
export const DUMMY_PASSWORD_HASH = '$pbkdf2-sha256$i=600000$6e4a73eedba813ce6d4c7ce57aadaba5$621e73a90529cfab87516fcd55ed549d08259c9c28fb9e92b5814518801fffd7'

const encoder = new TextEncoder()

function withPepper(password: string, pepper?: string) {
  return pepper ? `${password}${pepper}` : password
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('')
}

async function derive(password: string, saltHex: string, iterations: number, pepper?: string) {
  const salt = new Uint8Array(saltHex.match(/.{2}/g)?.map((b) => parseInt(b, 16)) ?? [])
  const key = await crypto.subtle.importKey(
    'raw', encoder.encode(withPepper(password, pepper)), 'PBKDF2', false, ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    key,
    PASSWORD_PARAMETERS.hashLengthBytes * 8,
  )
  return toHex(bits)
}

export async function hashPassword(password: string, pepper?: string): Promise<string> {
  const salt = randomToken(PASSWORD_PARAMETERS.saltLengthBytes)
  const hash = await derive(password, salt, PASSWORD_PARAMETERS.iterations, pepper)
  return `$pbkdf2-sha256$i=${PASSWORD_PARAMETERS.iterations}$${salt}$${hash}`
}

export async function verifyPassword(
  password: string,
  encodedHash: string,
  pepper?: string,
): Promise<boolean> {
  const match = /^\$pbkdf2-sha256\$i=(\d+)\$([a-f0-9]{32})\$([a-f0-9]{64})$/.exec(encodedHash)
  if (!match) return false
  const iterations = Number(match[1])
  if (iterations < 100_000 || iterations > 2_000_000) return false
  try {
    const candidate = await derive(password, match[2]!, iterations, pepper)
    return constantTimeEqual(candidate, match[3]!)
  } catch {
    return false
  }
}
