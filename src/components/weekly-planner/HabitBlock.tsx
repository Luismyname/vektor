import { useState, useRef, type CSSProperties, type DragEvent, type KeyboardEvent, type ChangeEvent } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { useEnergyCapture } from '../../hooks/weekly-planner/useEnergyCapture'
import { saveEnergyAtTaskStart } from '../../services/energy'
import { recordHabitImpact } from '../../services/energy-impact-engine'
import { parseTime } from '../../services/weekly-planner'
import type { Habit } from '../../types'
import ActivityContextMenu from './ActivityContextMenu'
import WeeklyBlockModal from './WeeklyBlockModal'

interface PlannerEntry {
  id: string
  start_time: string
  end_time: string
  status: string
  energy_level?: number | null
}

interface HabitBlockProps {
  entry: PlannerEntry
  habit?: Habit
  onStatusChange: (entry: PlannerEntry, status: string) => void
  onDragStart: (event: DragEvent<HTMLElement>, entry: PlannerEntry) => void
  onDurationChange: (entry: PlannerEntry, duration: number) => void
  onDelete: (entryId: string) => void
  onTaskUpdate?: (taskId: string, updates: Partial<Habit>) => void | Promise<void>
  userId: string
  onStartTask?: (entry: PlannerEntry, habit: Habit) => void
}

// Nombres visibles para los estados persistidos del bloque.
const STATUS_LABELS: Record<string, string> = { scheduled: 'Programado', completed: 'Completado', failed: 'Fallido', moved: 'Movido' }

// Dibuja el bloque de hábito y expone controles de duración, estado y borrado.
export default function HabitBlock({ entry, habit, onStatusChange, onDragStart, onDurationChange, onDelete, onTaskUpdate, userId, onStartTask }: HabitBlockProps) {
  const { user } = useAuth()
  const { openEnergyPopover: openEnergyPopoverHandler } = useEnergyCapture({
    userId,
    source: 'habit',
    relatedId: habit.id,
    labels: {
      start: 'Energía inicial',
      finish: 'Energía al finalizar',
    },
    onSaveStart: async (energy) => {
      const { error } = await saveEnergyAtTaskStart(user.id, energy)
      if (error) throw error
      const impact = await recordHabitImpact(user.id, habit.id, 'start', energy)
      if (impact.error) throw impact.error
      return { id: impact.data?.id }
    },
    onSaveFinish: async (energy, impactId) => {
      const impact = await recordHabitImpact(user.id, habit.id, 'finish', energy, impactId || undefined)
      if (impact.error) throw impact.error
    },
  })
  const articleRef = useRef<HTMLElement>(null)
  const statusTriggerRef = useRef<HTMLSelectElement>(null)
  
  const [isEditing, setIsEditing] = useState(false)
  const [showModal, setShowModal] = useState(false)
  const [showContextMenu, setShowContextMenu] = useState(false)
  const [title, setTitle] = useState(habit?.title || '')
  const [description, setDescription] = useState(habit?.description || '')
  
  if (!habit) return null
  
  const startTime = parseTime(entry.start_time)
  const endTime = parseTime(entry.end_time)
  const startHour = startTime.hours
  const duration = Math.max((endTime.hours * 60 + endTime.minutes) - (startHour * 60 + startTime.minutes), 30)

  async function saveTask() {
    const nextTitle = title.trim()
    if (!nextTitle) return
    await onTaskUpdate(habit.id, { title: nextTitle, description: description.trim() })
    setIsEditing(false)
  }

  const changeStatus = (status: string) => {
    onStatusChange(entry, status)
    if (!['completed', 'failed', 'moved'].includes(status)) return

    openEnergyPopoverHandler('finish', articleRef)
  }

  const handleStatusChange = (event: ChangeEvent<HTMLSelectElement>) => {
    event.stopPropagation()
    changeStatus(event.target.value)
  }

  const handleActivityKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      setShowContextMenu(true)
    }
  }

  return (
    <>
      <article ref={articleRef} style={{ '--start-hour': startHour, '--block-height': `${Math.round(duration / 60 * 48)}px` } as CSSProperties & { '--start-hour': number; '--block-height': string }} className={`weekly-block weekly-habit-block status-${entry.status}`} draggable onDragStart={(event) => onDragStart(event, entry)} onClick={() => setShowContextMenu(true)} onKeyDown={handleActivityKeyDown} role="button" tabIndex={0} aria-label={`Acciones de hábito ${habit.title}`} aria-haspopup="menu" aria-expanded={showContextMenu}>
        <strong>{habit.title}</strong>
        <span>{entry.start_time.slice(0, 5)} - {entry.end_time.slice(0, 5)}</span>
        <button type="button" onClick={() => onDelete(entry.id)} className="delete-block-button" aria-label="Eliminar hábito">Eliminar</button>
      </article>
      <ActivityContextMenu
        open={showContextMenu}
        label={habit.title}
        anchorRef={articleRef}
        showStartAction
        onClose={() => setShowContextMenu(false)}
        onStart={() => onStartTask?.(entry, habit)}
        onComplete={() => changeStatus('completed')}
        onEnergy={() => openEnergyPopoverHandler(entry.status === 'scheduled' ? 'start' : 'finish', articleRef)}
        onEdit={() => setShowModal(true)}
        onDelete={() => onDelete(entry.id)}
      />
      {showModal && <WeeklyBlockModal title={habit.title} description={habit.description} start={entry.start_time.slice(0, 5)} end={entry.end_time.slice(0, 5)} status={entry.status} statusLabel={STATUS_LABELS[entry.status]} onClose={() => setShowModal(false)}>
        {isEditing ? <div className="weekly-task-edit">
          <input value={title} onChange={(event: ChangeEvent<HTMLInputElement>) => setTitle(event.target.value)} aria-label="Título del hábito" />
          <textarea value={description} onChange={(event: ChangeEvent<HTMLTextAreaElement>) => setDescription(event.target.value)} rows={3} aria-label="Descripción del hábito" />
          <div className="weekly-modal-actions"><button type="button" onClick={saveTask}>Guardar</button><button type="button" onClick={() => setIsEditing(false)}>Cancelar</button></div>
        </div> : <div className="weekly-modal-actions"><button type="button" onClick={() => setIsEditing(true)}>Editar</button></div>}
        <label className="weekly-modal-field">Duración
          <select value={duration} onChange={(event: ChangeEvent<HTMLSelectElement>) => onDurationChange(entry, Number(event.target.value))} aria-label={`Duración de ${habit.title}`}>
            <option value="30">30 min</option><option value="60">60 min</option><option value="90">90 min</option><option value="120">120 min</option>
          </select>
        </label>
        <label className="weekly-modal-field">Estado
          <select ref={statusTriggerRef} value={String(entry.status)} onChange={handleStatusChange} aria-label={`Estado de ${habit.title}`}>
            {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <button type="button" className="weekly-clear-button" onClick={() => onDelete(entry.id)}>Eliminar hábito</button>
      </WeeklyBlockModal>}
    </>
  )
}