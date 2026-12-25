import { and, eq, isNotNull, or } from 'drizzle-orm'
import { db } from '#/db/index'
import { deadlineNotices, users, vehicles } from '#/db/schema'
import { formatDistance, getLocale } from '#/lib/dates'
import { loadDeadlineData } from '#/lib/deadline-data'
import {
  deadlineInfo,
  deadlineName,
  deadlinesOf,
  noticeStage,
  relativeDeadline,
  urgencyOf,
} from '#/lib/deadlines'
import { sendRemindersEmail } from '#/lib/emails.server'
import { i18n, pickLang } from '#/lib/i18n'
import { appUrl, isMailEnabled } from '#/lib/mail.server'

const MINUTE = 60_000
/** Nobody wants these at night: from this hour on, in the server's time. */
const FIRST_HOUR = 7

type Recipient = Pick<
  typeof users.$inferSelect,
  'id' | 'email' | 'language' | 'distanceUnit' | 'deadlineNoticeDays'
>

/**
 * Emails one person when a deadline has come near or passed since the last
 * time. The message lists everything that needs attention, not only the news.
 */
async function remind(user: Recipient): Promise<void> {
  if (user.deadlineNoticeDays === null) return
  const lang = pickLang(user.language)
  const locale = getLocale(lang)
  const t = i18n.getFixedT(lang)
  const unit = user.distanceUnit === 'mi' ? 'mi' : 'km'

  const fleet = await db.query.vehicles.findMany({
    where: eq(vehicles.userId, user.id),
  })
  const data = await loadDeadlineData(fleet)
  const due = fleet.flatMap((vehicle) =>
    deadlinesOf({ ...vehicle, ...data.get(vehicle.id) }).flatMap((deadline) => {
      const info = deadlineInfo(deadline, vehicle.odometerKm)
      const stage = noticeStage(deadline, info, user.deadlineNoticeDays ?? 0)
      return stage ? [{ vehicle, deadline, info, stage }] : []
    }),
  )
  if (due.length === 0) return

  // Noted before sending: with two servers running, only one gets the row.
  const news = await db
    .insert(deadlineNotices)
    .values(
      due.map(({ vehicle, deadline, stage }) => ({
        vehicleId: vehicle.id,
        kind: deadline.kind,
        label: deadline.label ?? '',
        due: `${deadline.date ?? ''}|${deadline.km ?? ''}`,
        stage,
      })),
    )
    .onConflictDoNothing()
    .returning()
  if (news.length === 0) return

  due.sort((a, b) => urgencyOf(a.info) - urgencyOf(b.info))
  try {
    await sendRemindersEmail(
      user.email,
      lang,
      due.map(({ vehicle, deadline, info, stage }) => ({
        title: `${vehicle.name} (${vehicle.licensePlate})`,
        detail: deadlineName(deadline, t),
        due: relativeDeadline(info, t, (km) =>
          formatDistance(km, locale, unit),
        ),
        url: appUrl(`/vehicles/${vehicle.id}`),
        urgent: stage === 'overdue',
      })),
    )
  } catch (err) {
    // Not sent after all: forget it, so the next round tries again.
    await db
      .delete(deadlineNotices)
      .where(
        or(
          ...news.map((row) =>
            and(
              eq(deadlineNotices.vehicleId, row.vehicleId),
              eq(deadlineNotices.kind, row.kind),
              eq(deadlineNotices.label, row.label),
              eq(deadlineNotices.due, row.due),
              eq(deadlineNotices.stage, row.stage),
            ),
          ),
        ),
      )
    throw err
  }
}

/** One round over everyone who wants reminders and confirmed their address. */
export async function sendDueReminders(): Promise<void> {
  const recipients = await db.query.users.findMany({
    where: and(
      isNotNull(users.deadlineNoticeDays),
      isNotNull(users.emailVerifiedAt),
    ),
    columns: {
      id: true,
      email: true,
      language: true,
      distanceUnit: true,
      deadlineNoticeDays: true,
    },
  })
  for (const user of recipients) {
    try {
      await remind(user)
    } catch (err) {
      const { code, message } = err as Error & { code?: string }
      console.error(`[reminders] Could not send: ${code ?? ''} ${message}`)
    }
  }
}

/** Checks every hour while the server runs. Called by server.mjs. */
export function startReminders(): void {
  if (!isMailEnabled()) return
  const round = async () => {
    try {
      if (new Date().getHours() >= FIRST_HOUR) await sendDueReminders()
    } catch (err) {
      console.error(`[reminders] ${(err as Error).message}`)
    }
    // Set after the round, so a slow one never overlaps the next.
    setTimeout(() => void round(), 60 * MINUTE).unref()
  }
  // unref: waiting for the next round must not keep a stopped server alive.
  setTimeout(() => void round(), MINUTE).unref()
}
