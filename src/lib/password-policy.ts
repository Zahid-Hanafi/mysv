export interface PasswordRuleCheck {
  key: 'minLength' | 'uppercase' | 'number' | 'symbol'
  label: string
  passed: boolean
}

export interface PasswordValidationResult {
  valid: boolean
  checks: PasswordRuleCheck[]
  error: string | null
}

export const PASSWORD_MIN_LENGTH = 8

export function evaluatePasswordRules(password: string): PasswordRuleCheck[] {
  return [
    {
      key: 'minLength',
      label: `Min ${PASSWORD_MIN_LENGTH} characters`,
      passed: password.length >= PASSWORD_MIN_LENGTH,
    },
    {
      key: 'uppercase',
      label: '1 uppercase letter (A–Z)',
      passed: /[A-Z]/.test(password),
    },
    {
      key: 'number',
      label: '1 number (0–9)',
      passed: /[0-9]/.test(password),
    },
    {
      key: 'symbol',
      label: '1 symbol (!@#$%^&*)',
      passed: /[^A-Za-z0-9]/.test(password),
    },
  ]
}

export function validatePasswordStrength(password: string): PasswordValidationResult {
  const checks = evaluatePasswordRules(password)
  const failed = checks.filter((c) => !c.passed)

  if (failed.length === 0) {
    return { valid: true, checks, error: null }
  }

  return {
    valid: false,
    checks,
    error: `Password does not meet security requirements: ${failed.map((f) => f.label).join(', ')}.`,
  }
}
