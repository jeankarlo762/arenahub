import { useState, useEffect } from 'react'
import { Clock, User } from 'lucide-react'
import type { CurrentBooking } from '../../types/court'

interface CourtOccupancyBannerProps {
  booking: CurrentBooking | null
  // Called when the countdown for the current booking hits zero, so the
  // parent can re-check occupancy right away instead of waiting for the
  // next scheduled poll.
  onExpire?: () => void
}

function timeToSeconds(t: string): number {
  const [h, m] = t.split(':').map(Number)
  return h * 3600 + m * 60
}

function formatCountdown(seconds: number): string {
  if (seconds <= 0) return '0 min'
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  if (h > 0) return `${h}h ${m}min`
  if (m > 0) return `${m}min ${s}s`
  return `${s}s`
}

export function CourtOccupancyBanner({ booking, onExpire }: CourtOccupancyBannerProps) {
  const [remaining, setRemaining] = useState(0)

  // Recompute the countdown whenever the booking prop changes (new poll result).
  useEffect(() => {
    if (!booking) {
      setRemaining(0)
      return
    }
    const now = new Date()
    const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds()
    const startSec = timeToSeconds(booking.startTime)
    let endSec = timeToSeconds(booking.endTime)
    // Booking crosses midnight (e.g. 23:00–01:00): if we're still on the start
    // day, push the end time into the next day before computing the remaining time.
    if (endSec <= startSec && nowSec >= startSec) endSec += 86400
    setRemaining(Math.max(0, endSec - nowSec))
  }, [booking])

  // Countdown tick every second
  useEffect(() => {
    if (!booking) return
    const tickId = setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          // Rebuscar para ver se ainda está ocupada
          onExpire?.()
          return 0
        }
        return prev - 1
      })
    }, 1_000)
    return () => clearInterval(tickId)
  }, [booking, onExpire])

  if (!booking) return null

  return (
    <div className="flex items-center gap-3 bg-tone-red-bg border border-border rounded-xl px-4 py-3">
      <div className="w-2 h-2 bg-tone-red-solid rounded-full animate-pulse shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 text-tone-red-fg text-xs font-semibold uppercase tracking-wide mb-0.5">
          <span>Ocupada agora</span>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1 text-sm text-fg font-medium">
            <User size={13} className="text-fg-muted" />
            <span className="truncate">{booking.customerName}</span>
          </div>
          <div className="flex items-center gap-1 text-sm text-tone-red-fg font-semibold tabular-nums">
            <Clock size={13} />
            <span>{formatCountdown(remaining)} restante</span>
          </div>
        </div>
      </div>
      <div className="text-xs text-fg-muted shrink-0">
        {booking.startTime} – {booking.endTime}
      </div>
    </div>
  )
}
