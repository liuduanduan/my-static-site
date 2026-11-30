export interface LoginFormValues {
  identifier: string
  password: string
}

export interface RegisterFormValues {
  email: string
  username: string
  password: string
  confirmPassword: string
}

export type RegisterField = keyof RegisterFormValues

/** 返回 i18n key 或 null。与后端校验规则保持一致。 */
export function validateLogin(values: LoginFormValues): string | null {
  if (!values.identifier.trim()) return 'auth.validation.identifierRequired'
  if (!values.password) return 'auth.validation.passwordRequired'
  return null
}

export function validateRegister(values: RegisterFormValues): Partial<Record<RegisterField, string>> {
  const errors: Partial<Record<RegisterField, string>> = {}
  const email = values.email.trim()
  const username = values.username.trim()
  const password = values.password

  if (!email) errors.email = 'auth.validation.emailRequired'
  else if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'auth.validation.emailInvalid'
  }

  if (!username) errors.username = 'auth.validation.usernameRequired'
  else if (!/^[A-Za-z0-9_]{3,32}$/.test(username)) errors.username = 'auth.validation.usernameInvalid'

  if (!password) errors.password = 'auth.validation.passwordRequired'
  else if (password.length < 12) errors.password = 'auth.validation.passwordTooShort'
  else if (password.length > 128) errors.password = 'auth.validation.passwordTooLong'
  else if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    errors.password = 'auth.validation.passwordWeak'
  }

  if (!values.confirmPassword) errors.confirmPassword = 'auth.validation.confirmRequired'
  else if (values.confirmPassword !== password) errors.confirmPassword = 'auth.validation.passwordMismatch'

  return errors
}
