import { ArrowLeft } from '@keyline-icons/react'
import {
  createFileRoute,
  Link,
  redirect,
  useRouter,
} from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { desc, eq } from 'drizzle-orm'
import { db } from '#/db/index'
import { vehicles } from '#/db/schema'
import VehicleForm, {
  emptyVehicleForm,
  formToSubmit,
} from '#/components/VehicleForm'
import { saveVehicle } from '#/lib/vehicle-save'
import { useDistanceUnit } from '#/lib/auth-context'
import { vehicleFormSchema } from '#/lib/schemas/vehicle'
import { useTranslation } from 'react-i18next'

const checkAuth = createServerFn({ method: 'GET' }).handler(async () => {
  const { useAppSession } = await import('#/lib/session.server')
  const session = await useAppSession()
  return session.data.userId ?? null
})

/** Country of the vehicle added last: a fleet is usually in one country. */
const getLastCountry = createServerFn({ method: 'GET' }).handler(async () => {
  const { useAppSession } = await import('#/lib/session.server')
  const session = await useAppSession()
  if (!session.data.userId) return null
  const last = await db.query.vehicles.findFirst({
    where: eq(vehicles.userId, session.data.userId),
    orderBy: desc(vehicles.createdAt),
    columns: { country: true },
  })
  return last?.country ?? null
})

const createVehicle = createServerFn({ method: 'POST' })
  .validator(vehicleFormSchema)
  .handler(async ({ data }) => {
    const { useAppSession } = await import('#/lib/session.server')
    const session = await useAppSession()
    if (!session.data.userId) throw new Error('Not authenticated')
    const id = await saveVehicle(session.data.userId, data)
    return { id }
  })

export const Route = createFileRoute('/vehicles/new')({
  beforeLoad: async () => {
    const userId = await checkAuth()
    if (!userId) throw redirect({ to: '/login' })
  },
  loader: () => getLastCountry(),
  component: NewVehiclePage,
})

function NewVehiclePage() {
  const router = useRouter()
  const { t, i18n } = useTranslation()
  // The first vehicle: an Estonian interface suggests Estonia.
  const country =
    Route.useLoaderData() ?? (i18n.language.startsWith('et') ? 'EE' : '')
  const unit = useDistanceUnit()

  return (
    <VehicleForm
      mode="new"
      fallbackName={t('vehicleForm.add')}
      description={t('meta.new')}
      defaultValues={emptyVehicleForm(country)}
      back={
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground no-underline transition hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t('common.backToFleet')}
        </Link>
      }
      renderCancel={(className) => (
        <Link to="/" className={className}>
          {t('common.cancel')}
        </Link>
      )}
      onSave={async (value) => {
        const { id } = await createVehicle({
          data: formToSubmit(value, unit),
        })
        await router.navigate({
          to: '/vehicles/$vehicleId',
          params: { vehicleId: id },
        })
      }}
    />
  )
}
