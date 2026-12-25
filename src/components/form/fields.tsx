import { Eye, EyeOff } from '@keyline-icons/react'
import { fieldErrorMessage } from '#/lib/zod-issues'
import { useState } from 'react'
import type { ComponentProps, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { FieldError, Input, Select, Textarea, labelClass } from '../ui/input'

interface StringFieldApi {
  state: { value: string; meta: { errors: readonly unknown[] } }
  handleChange: (value: string) => void
  handleBlur: () => void
}

/** Label, control, hint and error, with ids `<id>-hint` and `<id>-error`. */
export function Field({
  id,
  label,
  hint,
  error,
  className,
  children,
}: {
  id: string
  label: string
  /** Point the control's `aria-describedby` at `<id>-hint`. */
  hint?: string
  error?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      <FieldError id={`${id}-error`} message={error} />
    </div>
  )
}

type BoundProps<T extends 'input' | 'select' | 'textarea'> = {
  field: StringFieldApi
  label: string
  hint?: string
  className?: string
} & Omit<ComponentProps<T>, 'value' | 'onChange' | 'onBlur' | 'className'>

/** Connects a control to a TanStack Form field. */
function useBound(
  field: StringFieldApi,
  props: { id?: string; name?: string },
  hint?: string,
) {
  const { t } = useTranslation()
  const error = fieldErrorMessage(field.state.meta.errors, t)
  const id = props.id ?? props.name ?? ''
  return {
    error,
    id,
    control: {
      id,
      value: field.state.value,
      onChange: (event: { target: { value: string } }) =>
        field.handleChange(event.target.value),
      onBlur: field.handleBlur,
      'aria-invalid': error ? true : undefined,
      'aria-describedby':
        [hint && `${id}-hint`, error && `${id}-error`]
          .filter(Boolean)
          .join(' ') || undefined,
    },
  }
}

export function TextField({
  field,
  label,
  hint,
  className,
  type,
  ...input
}: BoundProps<'input'>) {
  const { t } = useTranslation()
  const [revealed, setRevealed] = useState(false)
  const { id, error, control } = useBound(field, input, hint)
  const isPassword = type === 'password'

  return (
    <Field
      id={id}
      label={label}
      hint={hint}
      error={error}
      className={className}
    >
      {isPassword ? (
        <div className="relative">
          <Input
            {...input}
            {...control}
            type={revealed ? 'text' : 'password'}
            className="pr-11"
          />
          <button
            type="button"
            onClick={() => setRevealed((current) => !current)}
            aria-label={
              revealed ? t('auth.hidePassword') : t('auth.showPassword')
            }
            aria-pressed={revealed}
            className="absolute inset-y-0 right-0 inline-flex w-10 cursor-pointer items-center justify-center rounded text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset [&>svg]:size-4"
          >
            {revealed ? (
              <EyeOff aria-hidden="true" />
            ) : (
              <Eye aria-hidden="true" />
            )}
          </button>
        </div>
      ) : (
        <Input {...input} {...control} type={type} />
      )}
    </Field>
  )
}

export function SelectField({
  field,
  label,
  hint,
  className,
  children,
  ...select
}: BoundProps<'select'>) {
  const { id, error, control } = useBound(field, select, hint)
  return (
    <Field
      id={id}
      label={label}
      hint={hint}
      error={error}
      className={className}
    >
      <Select {...select} {...control}>
        {children}
      </Select>
    </Field>
  )
}

export function TextAreaField({
  field,
  label,
  hint,
  className,
  ...textarea
}: BoundProps<'textarea'>) {
  const { id, error, control } = useBound(field, textarea, hint)
  return (
    <Field
      id={id}
      label={label}
      hint={hint}
      error={error}
      className={className}
    >
      <Textarea {...textarea} {...control} />
    </Field>
  )
}
