import { useEffect, useState } from 'react'

/** The current time, refreshed every 10 s; never earlier than `loadedAt`, so new rows read as new. */
export function useNow(loadedAt = 0): Date {
  const [tick, setTick] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setTick(Date.now()), 10_000)
    return () => clearInterval(timer)
  }, [])
  return new Date(Math.max(tick, loadedAt))
}
