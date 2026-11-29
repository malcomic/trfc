import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'

export const JOIN_ANCHOR = 'join'

/** Public program pages send join CTAs to Find my program (no direct enroll/checkout). */
export function useProgramJoin(_program?: unknown) {
  const navigate = useNavigate()

  const join = useCallback(() => {
    navigate('/find-my-program')
  }, [navigate])

  return { join }
}
