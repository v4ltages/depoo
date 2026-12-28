import { isVatNumber, normalizeVat } from '#/lib/vat'
import { z } from 'zod'

export const ACCOUNT_TYPES = ['company', 'person'] as const
export type AccountType = (typeof ACCOUNT_TYPES)[number]

const email = z
  .string()
  .trim()
  .min(1, { error: 'validation.required' })
  // The longest address that can exist.
  .max(254, { error: 'validation.invalidEmail' })
  .pipe(
    z
      .email({ error: 'validation.invalidEmail' })
      .transform((value) => value.toLowerCase()),
  )

const nameField = z.string().trim().max(200, { error: 'validation.tooLong' })

const vatNumber = z
  .string()
  .max(40, { error: 'validation.invalidVat' })
  .transform(normalizeVat)

/** bcrypt ignores everything after this many bytes. */
const MAX_PASSWORD_BYTES = 72

const password = z
  .string()
  .min(8, { error: 'validation.passwordMinLength' })
  .refine(
    (value) => new TextEncoder().encode(value).length <= MAX_PASSWORD_BYTES,
    { error: 'validation.passwordTooLong' },
  )

// All name fields are always present so the form can switch type freely;
// which ones are required depends on the account type.
const accountFields = {
  accountType: z.enum(ACCOUNT_TYPES),
  companyName: nameField,
  vatNumber,
  firstName: nameField,
  lastName: nameField,
}

const REQUIRED_BY_TYPE = {
  company: ['companyName'],
  person: ['firstName', 'lastName'],
} as const satisfies Record<AccountType, ReadonlyArray<string>>

type AccountFields = {
  accountType: AccountType
  companyName: string
  /** Optional: empty when there is none. */
  vatNumber: string
  firstName: string
  lastName: string
}

function checkFieldsForType(value: AccountFields, ctx: z.RefinementCtx) {
  if (
    value.accountType === 'company' &&
    value.vatNumber &&
    !isVatNumber(value.vatNumber)
  ) {
    ctx.addIssue({
      code: 'custom',
      path: ['vatNumber'],
      message: 'validation.invalidVat',
    })
  }
  for (const key of REQUIRED_BY_TYPE[value.accountType]) {
    if (!value[key]) {
      ctx.addIssue({
        code: 'custom',
        path: [key],
        message: 'validation.required',
      })
    }
  }
}

// Mirrors the database CHECK: fields that don't belong to the type are null.
export function toAccountColumns(value: AccountFields) {
  const isCompany = value.accountType === 'company'
  return {
    accountType: value.accountType,
    companyName: isCompany ? value.companyName : null,
    vatNumber: (isCompany && value.vatNumber) || null,
    firstName: isCompany ? null : value.firstName,
    lastName: isCompany ? null : value.lastName,
  }
}

export const loginSchema = z.object({
  email,
  // Above the sign-up limit, so older long passwords keep working.
  password: z
    .string()
    .min(1, { error: 'validation.required' })
    .max(1000, { error: 'validation.badCredentials' }),
})

export const registerSchema = z
  .object({ ...accountFields, email, password })
  .superRefine(checkFieldsForType)

export const registerFormSchema = z
  .object({
    ...accountFields,
    email,
    password,
    confirmPassword: z.string(),
  })
  .superRefine((value, ctx) => {
    checkFieldsForType(value, ctx)
    if (value.confirmPassword !== value.password) {
      ctx.addIssue({
        code: 'custom',
        path: ['confirmPassword'],
        message: 'validation.passwordMismatch',
      })
    }
  })

const currentPassword = z
  .string()
  .min(1, { error: 'validation.required' })
  .max(1000, { error: 'validation.wrongPassword' })

export const changePasswordSchema = z.object({
  currentPassword,
  newPassword: password,
})

export const changePasswordFormSchema = z
  .object({
    currentPassword,
    newPassword: password,
    repeatPassword: z.string(),
  })
  .refine((value) => value.repeatPassword === value.newPassword, {
    path: ['repeatPassword'],
    error: 'validation.passwordMismatch',
  })

export const forgotPasswordSchema = z.object({ email })

/** The secret part of a link sent by email; the server checks it. */
const linkToken = z.string().max(200, { error: 'validation.linkExpired' })

export const linkSchema = z.object({ token: linkToken })

export const resetPasswordSchema = z.object({
  token: linkToken,
  newPassword: password,
})

export const newPasswordFormSchema = z
  .object({ newPassword: password, repeatPassword: z.string() })
  .refine((value) => value.repeatPassword === value.newPassword, {
    path: ['repeatPassword'],
    error: 'validation.passwordMismatch',
  })

export const accountDetailsSchema = z
  .object(accountFields)
  .superRefine(checkFieldsForType)

export const changeEmailSchema = z.object({ email, password: currentPassword })

/** One row in the list of signed-in devices. */
export const deviceIdSchema = z.uuid({ error: 'validation.invalidId' })

export const deleteAccountSchema = z.object({ password: currentPassword })

export type AccountDetails = z.output<typeof accountDetailsSchema>
export type ChangeEmailInput = z.output<typeof changeEmailSchema>
export type LoginInput = z.input<typeof loginSchema>
export type RegisterFormInput = z.input<typeof registerFormSchema>
