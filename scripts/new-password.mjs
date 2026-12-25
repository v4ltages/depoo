import { randomInt } from 'node:crypto'

/** 20 letters and digits, without look-alikes such as 0 and O. */
export function newPassword() {
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789'
  const pick = () => letters[randomInt(letters.length)]
  return Array.from({ length: 4 }, () =>
    Array.from({ length: 5 }, pick).join(''),
  ).join('-')
}
