import type { Env } from '../types/env'

interface EmailMessage {
  to: string
  subject: string
  text: string
}

/** Resend 独立邮件服务层。未配置时返回未发送，不写令牌日志。 */
export async function sendEmail(env: Env, message: EmailMessage): Promise<{ sent: boolean }> {
  if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL) return { sent: false }
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.RESEND_FROM_EMAIL,
        to: [message.to],
        subject: message.subject,
        text: message.text,
      }),
    })
    return { sent: response.ok }
  } catch {
    return { sent: false }
  }
}

export function sendVerificationEmail(env: Env, email: string, token: string) {
  const url = `${env.APP_ORIGIN}/verify-email?token=${encodeURIComponent(token)}`
  return sendEmail(env, {
    to: email,
    subject: 'Verify your SOLVE ONE email',
    text: `Verify your email within 24 hours:\n${url}`,
  })
}

export function sendPasswordResetEmail(env: Env, email: string, token: string) {
  const url = `${env.APP_ORIGIN}/reset-password?token=${encodeURIComponent(token)}`
  return sendEmail(env, {
    to: email,
    subject: 'Reset your SOLVE ONE password',
    text: `Reset your password within 1 hour. If you did not request this, ignore this email:\n${url}`,
  })
}
