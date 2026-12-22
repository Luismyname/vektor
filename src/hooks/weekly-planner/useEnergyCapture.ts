import { useCallback, useRef } from 'react'
import { useEnergyPopover } from '../../hooks/useEnergyPopover'

interface UseEnergyCaptureProps {
  userId: string
  source: 'task' | 'habit' | 'obligation'
  relatedId: string
  labels: {
    start: string
    finish: string
  }
  onSaveStart?: (energy: number) => Promise<{ id?: string } | null>
  onSaveFinish?: (energy: number, impactId?: string) => Promise<void>
}

interface UseEnergyCaptureReturn {
  openEnergyPopover: (phase: 'start' | 'finish', triggerRef?: { current: HTMLElement | null }) => void
  impactIdRef: React.RefObject<string | null>
}

export function useEnergyCapture({ userId, source, relatedId, labels, onSaveStart, onSaveFinish }: UseEnergyCaptureProps): UseEnergyCaptureReturn {
  const { openEnergyPopover } = useEnergyPopover()
  const impactIdRef = useRef<string | null>(null)

  const openEnergyPopoverHandler = useCallback((phase: 'start' | 'finish', triggerRef?: { current: HTMLElement | null }) => {
    if (!userId) return

    openEnergyPopover({
      value: null,
      label: phase === 'start' ? labels.start : labels.finish,
      triggerRef,
      onSave: async (energy: number) => {
        if (phase === 'start') {
          if (onSaveStart) {
            const result = await onSaveStart(energy)
            impactIdRef.current = result?.id || null
          }
        } else if (onSaveFinish) {
          await onSaveFinish(energy, impactIdRef.current || undefined)
          impactIdRef.current = null
        }
      },
    })
  }, [userId, source, relatedId, labels, openEnergyPopover, onSaveStart, onSaveFinish])

  return {
    openEnergyPopover: openEnergyPopoverHandler,
    impactIdRef,
  }
}
