import { useEffect, useState } from 'react'
import { checkHealth } from './api'

export type HealthState = 'checking' | 'online' | 'offline'

export function useApiHealth(intervalMs = 15000): HealthState {
  const [state, setState] = useState<HealthState>('checking')

  useEffect(() => {
    const controller = new AbortController()
    const poll = async () => {
      const ok = await checkHealth(controller.signal)
      if (!controller.signal.aborted) setState(ok ? 'online' : 'offline')
    }
    void poll()
    const timer = window.setInterval(poll, intervalMs)
    return () => {
      controller.abort()
      window.clearInterval(timer)
    }
  }, [intervalMs])

  return state
}
