import { ArrowLeft } from '@keyline-icons/react'
import {
  createFileRoute,
  Link,
  redirect,
  useRouter,
} from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { db } from '#/db/index'
import { vehicles } from '#/db/schema'
import VehicleForm, {
  formToSubmit,
  vehicleToForm,
} from '#/components/VehicleForm'
import { withDeadlineData } from '#/lib/deadline-data'
import { saveVehicle } from '#/lib/vehicle-save'
import { useDistanceUnit } from '#/lib/auth-context'
import { useLocale } from '#/lib/dates'
import { updateVehicleSchema, vehicleIdSchema } from '#/lib/schemas/vehicle'
import { eq } from 'drizzle-orm'
import { useTranslation } from 'react-i18next'

const checkAuth = createServerFn({ method: 'GET' }).handler(async () => {
  const { useAppSession } = await import('#/lib/session.server')
  const session = await useAppSession()
  return session.data.userId ?? null
})

const getVehicle = createServerFn({ method: 'GET' })
  .validator(vehicleIdSchema)
  .handler(async ({ data: id }) => {
    const { useAppSession } = await import('#/lib/session.server')
    const session = await useAppSession()
    if (!session.data.userId) return null

    const vehicle = await db.query.vehicles.findFirst({
      where: eq(vehicles.id, id),
    })

    if (!vehicle || vehicle.userId !== session.data.userId) return null
    return withDeadlineData(vehicle)
  })

const updateVehicle = createServerFn({ method: 'POST' })
  .validator(updateVehicleSchema)
  .handler(async ({ data }) => {
    const { useAppSession } = await import('#/lib/session.server')
    const session = await useAppSession()
    if (!session.data.userId) throw new Error('Not authenticated')
    const { id, ...payload } = data
    await saveVehicle(session.data.userId, payload, id)
    return { success: true }
  })

export const Route = createFileRoute('/vehicles/$vehicleId_/edit')({
  validateSearch: (search: Record<string, unknown>): { focus?: string } => {
    const focus =
      typeof search.focus === 'string' && /^[a-zA-Z-]{1,40}$/.test(search.focus)
        ? search.focus
        : undefined
    return focus ? { focus } : {}
  },
  beforeLoad: async ({ params }) => {
    const userId = await checkAuth()
    if (!userId) throw redirect({ to: '/login' })

    const parsedId = vehicleIdSchema.safeParse(params.vehicleId)
    if (!parsedId.success) throw redirect({ to: '/' })

    const vehicle = await getVehicle({ data: parsedId.data })
    if (!vehicle) throw redirect({ to: '/' })

    return { vehicle }
  },
  component: EditVehiclePage,
})

function EditVehiclePage() {
  const { vehicle } = Route.useRouteContext()
  const { focus } = Route.useSearch()
  const router = useRouter()
  const { t } = useTranslation()
  const unit = useDistanceUnit()
  const locale = useLocale()
  const vehicleId = String(vehicle.id)

  return (
    <VehicleForm
      mode="edit"
      focus={focus}
      fallbackName={vehicle.name}
      description={t('meta.edit', { name: vehicle.name })}
      defaultValues={vehicleToForm(vehicle, unit, locale)}
      history={{
        lastService: vehicle.lastService,
        kmPerDay: vehicle.kmPerDay,
        odometerKm: vehicle.odometerKm,
      }}
      back={
        <Link
          to="/vehicles/$vehicleId"
          params={{ vehicleId }}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground no-underline transition hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t('vehicleDetail.backToVehicle')}
        </Link>
      }
      renderCancel={(className) => (
        <Link
          to="/vehicles/$vehicleId"
          params={{ vehicleId }}
          className={className}
        >
          {t('common.cancel')}
        </Link>
      )}
      onSave={async (value) => {
        await updateVehicle({
          data: { id: vehicle.id, ...formToSubmit(value, unit, vehicle) },
        })
        await router.navigate({
          to: '/vehicles/$vehicleId',
          params: { vehicleId },
        })
      }}
    />
  )
}
