import { Alert } from '../ui/alert'

export function FormErrorBanner({ message }: { message: string }) {
  return <Alert className="mb-4">{message}</Alert>
}
