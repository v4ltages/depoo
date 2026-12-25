/**
 * REGISTRATION=public lets anyone create an account. Anything else is
 * private: accounts are created on the server, with `npm run register`.
 */
export function isRegistrationOpen(): boolean {
  return process.env.REGISTRATION?.trim().toLowerCase() === 'public'
}
