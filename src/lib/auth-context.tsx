import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'

export type DistanceUnit = 'km' | 'mi'

export interface AuthUser {
  id: string
  email: string
  name: string
  accountType: 'company' | 'person'
  companyName: string | null
  vatNumber: string | null
  firstName: string | null
  lastName: string | null
  distanceUnit: DistanceUnit
  /** Null until a link sent to the address was opened. */
  emailVerifiedAt: Date | null
  /** Days before a deadline to send a reminder; null is never. */
  deadlineNoticeDays: number | null
  createdAt: Date | null
}

const AuthContext = createContext<AuthUser | null>(null)

export function useAuth() {
  return useContext(AuthContext)
}

export function useDistanceUnit(): DistanceUnit {
  const user = useContext(AuthContext)
  return user?.distanceUnit === 'mi' ? 'mi' : 'km'
}

export function AuthProvider({
  user,
  children,
}: {
  user: AuthUser | null
  children: ReactNode
}) {
  return <AuthContext.Provider value={user}>{children}</AuthContext.Provider>
}
