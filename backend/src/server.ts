import { logger } from './shared/config/logger'
import './shared/config/timezone'
import 'dotenv/config'
import { env } from './shared/config/env'
import { prisma } from './shared/config/database'
import { initObservability } from './shared/config/observability'
import { buildApp } from './app'
import { startReminderScheduler } from './services/reminder.service'
import { startRotatingOrdersScheduler } from './services/rotating.service'
import { startBookingOrdersScheduler } from './services/booking-order.service'
import { startTenantExpiryScheduler } from './services/tenant-expiry.service'
import { startRentalBookingScheduler } from './services/rental-booking.service'
import { startCrmSupportSync, stopCrmSupportSync } from './services/crm-support-sync.service'
import { startSiteLeadRetry, stopSiteLeadRetry } from './services/crm-lead-forward.service'

initObservability()

async function start() {
  const app = await buildApp()
  process.on('SIGTERM', async () => {
    stopCrmSupportSync()
    stopSiteLeadRetry()
    await app.close()
    await prisma.$disconnect()
    process.exit(0)
  })
  try {
    await app.listen({ port: env.PORT, host: '0.0.0.0' })
    logger.info(`Server running on http://localhost:${env.PORT}`)
    startReminderScheduler()
    startRotatingOrdersScheduler()
    startBookingOrdersScheduler()
    startTenantExpiryScheduler()
    startRentalBookingScheduler()
    startCrmSupportSync()
    startSiteLeadRetry()
  } catch (err) {
    app.log.error(err)
    await prisma.$disconnect()
    process.exit(1)
  }
}

process.on('SIGINT', async () => {
  await prisma.$disconnect()
  process.exit(0)
})

start()
