/**
 * 密码哈希：Cloudflare Workers 原生 WebCrypto PBKDF2-HMAC-SHA256。
 *
 * v2（当前）：100,000 次迭代、16 字节随机盐、32 字节输出。
 * 10 万是 Cloudflare Workers 对 PBKDF2 迭代次数的硬上限
 * （超过会报 "iteration counts above 100000 are not supported"），
 * 免费计划无法提高，因此选择平台允许的最大值。
 *
 * v1（历史）：600,000 次迭代的 `$pbkdf2-sha256$i=...` 格式仍可识别与校验；
 * 在不限制迭代次数的运行环境（Node 测试）中可正常使用，在 Workers 生产
 * 环境会因平台上限而校验失败，需用户重设密码。
 * 选择 WebCrypto 而非 hash-wasm 的原因：Argon2id WASM 在真实 Worker 中
 * 触发 "Wasm code generation disallowed by embedder"。
 */
import { constantTimeEqual, randomToken } from './tokens'

export const PASSWORD_PARAMETERS = Object.freeze({
  algorithm: 'PBKDF2-HMAC-SHA256',
  version: 'pbkdf2-sha256-v2',
  iterations: 100_000,
  saltLengthBytes: 16,
  hashLengthBytes: 32,
})

/** Workers 平台允许的最大 PBKDF2 迭代次数（只用于提示与检测，不做静默降级）。 */
export const PLATFORM_MAX_ITERATIONS = 100_000

// 不存在账号登录时仍执行同参数派生，降低基于响应时间的账号枚举风险。
export const DUMMY_PASSWORD_HASH =
  '$pbkdf2-sha256-v2$i=100000$00000000000000000000000000000000$fddd7b0f889f71c04f7cf28f5292718162f8056cb2c4d0286c7390359a3567c2'

const encoder = new TextEncoder()
const V2_PATTERN = /^\$pbkdf2-sha256-v2\$i=(\d+)\$([a-f0-9]{32})\$([a-f0-9]{64})$/
const V1_PATTERN = /^\$pbkdf2-sha256\$i=(\d+)\$([a-f0-9]{32})\$([a-f0-9]{64})$/

/** 生产环境必须配置 Pepper；缺失时显式失败，绝不退化为无 Pepper 哈希。 */
export class PasswordConfigError extends Error {
  constructor() {
    super('PASSWORD_PEPPER is required in production')
    this.name = 'PasswordConfigError'
  }
}

export function passwordPepper(env: { PASSWORD_PEPPER?: string; APP_ENV?: string }): string | undefined {
  if (env.APP_ENV === 'production' && !env.PASSWORD_PEPPER) {
    throw new PasswordConfigError()
  }
  return env.PASSWORD_PEPPER
}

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
  return `$${PASSWORD_PARAMETERS.version}$i=${PASSWORD_PARAMETERS.iterations}$${salt}$${hash}`
}

/** 校验密码，兼容 v2 与历史 v1 格式。 */
export async function verifyPassword(
  password: string,
  encodedHash: string,
  pepper?: string,
): Promise<boolean> {
  const match = V2_PATTERN.exec(encodedHash) ?? V1_PATTERN.exec(encodedHash)
  if (!match) return false
  const iterations = Number(match[1])
  if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > 2_000_000) return false
  try {
    const candidate = await derive(password, match[2]!, iterations, pepper)
    return constantTimeEqual(candidate, match[3]!)
  } catch {
    // Workers 会拒绝超过 100,000 的迭代次数；此类历史哈希在此环境无法校验。
    return false
  }
}

/** 该哈希是否需要用当前参数重新生成（登录成功后按需升级）。 */
export function passwordNeedsRehash(encodedHash: string): boolean {
  return !encodedHash.startsWith(`$${PASSWORD_PARAMETERS.version}$i=${PASSWORD_PARAMETERS.iterations}$`)
}
