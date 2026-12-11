import { ADVANCE } from './advance'
import { DEEP_FREEZE } from './deep-freeze'
import { APPOINTMENT, CONSULTATION, PATIENT } from './fixture'
import type { Appointment, GameState, Notification } from './game-state'
import { NEW_GAME } from './game-state'
import { REMOVE_NOTIFICATION } from './notification'
import { RESTORE, RESTORE_BLOCKER, TRASH_AGENDA_EVENT, TRASH_AGENDA_EVENT_BLOCKER } from './trash'

const HOUR_MS = 3_600_000
const DAY_MS = 24 * HOUR_MS
const SEED_COUNT = 200
// Friday 2027-01-01 08:00
const START = NEW_GAME()
// Monday 2027-01-04 09:00, the only Opening hour: a Patient booking again from the next day takes it
const MONDAY_9 = Date.UTC(2027, 0, 4, 9)
// Ada (Sore throat, a Medicine Patient) came at 06:00 and left; Ben (Indigestion) is waiting; Cleo (Mild stress, Strain 1) comes at 11:00
const ADA_PAST = APPOINTMENT({ patientId: 'patient-1', at: START.now - 2 * HOUR_MS, bArrived: true })
const BEN_NOW = APPOINTMENT({ patientId: 'patient-2', at: START.now, bArrived: true })
const BEN_EARLIER = APPOINTMENT({ patientId: 'patient-2', at: START.now - DAY_MS, bArrived: true })
const CLEO_UPCOMING = APPOINTMENT({ patientId: 'patient-3', at: START.now + 3 * HOUR_MS })
const DAY = DEEP_FREEZE<GameState>({
  ...START,
  seed: 2027,
  openingHours: { ...START.openingHours, mon: [9] },
  patientList: [
    PATIENT({ id: 'patient-1', ailmentId: 'sore-throat' }),
    PATIENT({ id: 'patient-2', ailmentId: 'indigestion' }),
    PATIENT({ id: 'patient-3', ailmentId: 'mild-stress', strain: 1 }),
  ],
  appointmentList: [BEN_EARLIER, ADA_PAST, BEN_NOW, CLEO_UPCOMING],
  consultationList: [CONSULTATION({ patientId: 'patient-2' })],
})

// the input for an Agenda event: its Patient and hour
function EVENT_OF (v: Appointment): { patientId: string, at: number } {
  return { patientId: v.patientId, at: v.at }
}

describe('TRASH_AGENDA_EVENT', () => {
  it('a past event: only cleans up the list, into the Trash', () => {
    const { appointmentList, patientList, trashList } = TRASH_AGENDA_EVENT({ state: DAY, now: START.now, ...EVENT_OF(ADA_PAST) })

    expect({ appointmentList, patientList, trashList: trashList.map(item => [item.kind, item.trashedAt, item.kind === 'agenda-event' ? item.appointment : null]) }).toEqual({
      appointmentList: [BEN_EARLIER, BEN_NOW, CLEO_UPCOMING],
      patientList: DAY.patientList,
      trashList: [['agenda-event', START.now, ADA_PAST]],
    })
  })

  it('an upcoming Appointment of a Medicine Patient: cancels it, the hour freed, and they don\'t come', () => {
    const state = DEEP_FREEZE<GameState>({ ...DAY, patientList: DAY.patientList.map(patient => patient.id === 'patient-3' ? { ...patient, ailmentId: 'common-cold', strain: 0 } : patient) })
    const cancelled = DEEP_FREEZE<GameState>(TRASH_AGENDA_EVENT({ state, now: START.now, ...EVENT_OF(CLEO_UPCOMING) }))
    const { consultationList } = ADVANCE({ state: cancelled, now: CLEO_UPCOMING.at + HOUR_MS })

    expect({ appointmentList: cancelled.appointmentList, patientList: cancelled.patientList, waitingPatientIdList: consultationList.map(consultation => consultation.patientId) }).toEqual({
      appointmentList: [BEN_EARLIER, ADA_PAST, BEN_NOW],
      patientList: state.patientList,
      waitingPatientIdList: ['patient-2'],
    })
  })

  it('an upcoming Appointment of a Psychology Patient: Strain +1 then a drift, and they book again from the next day, their Ailment re-picked', () => {
    const state = DEEP_FREEZE<GameState>({ ...DAY, knowledge: { ...DAY.knowledge, psychology: 14 } })
    const cancelledList = Array.from(Array(SEED_COUNT).keys(), seed => TRASH_AGENDA_EVENT({ state: DEEP_FREEZE<GameState>({ ...state, seed }), now: START.now, ...EVENT_OF(CLEO_UPCOMING) }))
    const cleoList = cancelledList.map(cancelled => cancelled.patientList[2])

    expect({
      strainSet: new Set(cleoList.map(cleo => cleo.strain)),
      ailmentIdSet: new Set(cleoList.map(cleo => cleo.ailmentId)),
      bBookedAgain: cancelledList.every(cancelled => cancelled.appointmentList.at(-1)?.patientId === 'patient-3' && cancelled.appointmentList.at(-1)?.at === MONDAY_9),
      bNoReputation: cancelledList.every(cancelled => cancelled.reputation === state.reputation),
    }).toEqual({ strainSet: new Set([1, 2, 3]), ailmentIdSet: new Set(['mild-stress', 'trouble-sleeping', 'worry']), bBookedAgain: true, bNoReputation: true })
  })

  it('never books a cancelled Psychology Patient again into the hour it frees', () => {
    const cleoOnMonday = APPOINTMENT({ patientId: 'patient-3', at: MONDAY_9 })
    const state = DEEP_FREEZE<GameState>({ ...DAY, openingHours: { ...DAY.openingHours, mon: [9, 10] }, appointmentList: [cleoOnMonday] })
    const { appointmentList } = TRASH_AGENDA_EVENT({ state, now: START.now, ...EVENT_OF(cleoOnMonday) })

    expect(appointmentList).toEqual([APPOINTMENT({ patientId: 'patient-3', at: MONDAY_9 + HOUR_MS })])
  })

  it('is blocked for a Patient already waiting or a missing event, with the reason, changing nothing; a waiting Patient\'s earlier Appointment can go', () => {
    const inputList = [BEN_NOW, APPOINTMENT({ patientId: 'patient-1', at: START.now }), BEN_EARLIER].map(appointment => ({ state: DAY, now: START.now, ...EVENT_OF(appointment) }))

    expect(inputList.map(input => [TRASH_AGENDA_EVENT_BLOCKER(input), TRASH_AGENDA_EVENT(input) === DAY])).toEqual([
      ['A Patient is waiting', true],
      ['No such Agenda event', true],
      ['', false],
    ])
  })
})

describe('RESTORE', () => {
  it('puts a removed Notification back as it was', () => {
    const notificationList: Notification[] = [
      { id: 'notification-1', kind: 'parcel-delivered', at: START.now - HOUR_MS, bRead: true, patientId: null },
      { id: 'notification-2', kind: 'patient-arrived', at: START.now, bRead: false, patientId: 'patient-2' },
    ]
    const state = DEEP_FREEZE<GameState>({ ...START, notificationList, notificationCount: 2 })
    const removed = DEEP_FREEZE<GameState>(REMOVE_NOTIFICATION({ state, now: START.now, id: 'notification-1' }))
    const restored = RESTORE({ state: removed, now: START.now + HOUR_MS, id: 'notification-1' })

    expect({ notificationList: restored.notificationList, trashList: restored.trashList }).toEqual({ notificationList, trashList: [] })
  })

  it('puts a past event back in the list; a waiting Patient\'s earlier one leaves their current Appointment theirs', () => {
    const trashed = DEEP_FREEZE<GameState>(TRASH_AGENDA_EVENT({ state: DAY, now: START.now, ...EVENT_OF(BEN_EARLIER) }))
    const restored = DEEP_FREEZE<GameState>(RESTORE({ state: trashed, now: START.now, id: trashed.trashList[0].id }))

    expect({ appointmentList: new Set(restored.appointmentList), trashList: restored.trashList, current: TRASH_AGENDA_EVENT_BLOCKER({ state: restored, now: START.now, ...EVENT_OF(BEN_NOW) }) }).toEqual({
      appointmentList: new Set(DAY.appointmentList),
      trashList: [],
      current: 'A Patient is waiting',
    })
  })

  it('books a cancelled Appointment again at its hour, in place of the Appointment its Patient booked since; their Strain stays', () => {
    const cancelled = DEEP_FREEZE<GameState>(TRASH_AGENDA_EVENT({ state: DAY, now: START.now, ...EVENT_OF(CLEO_UPCOMING) }))
    const restored = RESTORE({ state: cancelled, now: START.now + HOUR_MS, id: cancelled.trashList[0].id })

    expect({ appointmentList: restored.appointmentList, patientList: restored.patientList, trashList: restored.trashList, reputation: restored.reputation }).toEqual({
      appointmentList: [BEN_EARLIER, ADA_PAST, BEN_NOW, CLEO_UPCOMING],
      patientList: cancelled.patientList,
      trashList: [],
      reputation: DAY.reputation,
    })
  })

  it('is blocked for a cancelled Appointment whose hour has passed or is taken, a Patient waiting or come since, or nothing in the Trash, with the reason, changing nothing', () => {
    const cancelled = DEEP_FREEZE<GameState>(TRASH_AGENDA_EVENT({ state: DAY, now: START.now, ...EVENT_OF(CLEO_UPCOMING) }))
    const { id } = cancelled.trashList[0]
    const taken = DEEP_FREEZE<GameState>({ ...cancelled, appointmentList: [...cancelled.appointmentList, APPOINTMENT({ patientId: 'patient-4', at: CLEO_UPCOMING.at })] })
    const waiting = DEEP_FREEZE<GameState>({ ...cancelled, consultationList: [...cancelled.consultationList, CONSULTATION({ patientId: 'patient-3' })] })
    const past = { at: START.now + HOUR_MS, ailmentId: 'mild-stress', treatmentId: 'breathing-exercise', outcome: 'right' as const }
    const cameSince = DEEP_FREEZE<GameState>({ ...cancelled, patientList: cancelled.patientList.map(patient => patient.id === 'patient-3' ? { ...patient, strain: 0, pastConsultationList: [past] } : patient) })
    const inputList = [
      { state: cancelled, now: CLEO_UPCOMING.at, id },
      { state: taken, now: START.now, id },
      { state: waiting, now: START.now, id },
      { state: cameSince, now: START.now + 2 * HOUR_MS, id },
      { state: cancelled, now: START.now, id: 'notification-9' },
    ]

    expect(inputList.map(input => [RESTORE_BLOCKER(input), RESTORE(input) === input.state])).toEqual([
      ['Its hour has passed', true],
      ['Its hour is taken', true],
      ['A Patient is waiting', true],
      ['Came since it was cancelled', true],
      ['Not in the Trash', true],
    ])
  })
})

describe('ADVANCE: the Trash', () => {
  it('erases items 30 game days after they were trashed, and keeps the others', () => {
    const readList: Notification[] = [1, 2].map(number => ({ id: `notification-${number}`, kind: 'parcel-delivered', at: START.now, bRead: true, patientId: null }))
    const read = DEEP_FREEZE<GameState>({ ...START, notificationList: readList, notificationCount: 2 })
    const trashed = DEEP_FREEZE<GameState>(REMOVE_NOTIFICATION({ state: read, now: START.now, id: 'notification-1' }))
    const kept = REMOVE_NOTIFICATION({ state: trashed, now: START.now + HOUR_MS, id: 'notification-2' })
    const state = DEEP_FREEZE<GameState>(kept)

    expect({
      bSameBefore: ADVANCE({ state, now: START.now + 30 * DAY_MS - 1 }) === state,
      trashList: ADVANCE({ state, now: START.now + 30 * DAY_MS }).trashList,
    }).toEqual({ bSameBefore: true, trashList: [kept.trashList[1]] })
  })
})
