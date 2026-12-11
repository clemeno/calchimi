import { ADVANCE } from './advance'
import { DEEP_FREEZE } from './deep-freeze'
import { APPOINTMENT } from './fixture'
import type { GameState, Notification } from './game-state'
import { NEW_GAME } from './game-state'
import { READ_NOTIFICATION, READ_NOTIFICATION_BLOCKER, REMOVE_NOTIFICATION, REMOVE_NOTIFICATION_BLOCKER } from './notification'

const HOUR_MS = 3_600_000
const START = NEW_GAME()
const ALL_DAY = Array.from(Array(24).keys())
// one read before, so the new ones number on from it
const EARLIER: Notification = { id: 'notification-1', kind: 'parcel-delivered', at: START.now - HOUR_MS, bRead: true, patientId: null }
const UNREAD: Notification = { id: 'notification-2', kind: 'patient-arrived', at: START.now, bRead: false, patientId: 'patient-1' }
// one read, one not
const TWO = DEEP_FREEZE<GameState>({ ...START, notificationList: [EARLIER, UNREAD], notificationCount: 2 })

describe('ADVANCE: Notifications', () => {
  it('notifies an Appointment booked, unread, when it is booked', () => {
    const state = DEEP_FREEZE<GameState>({
      ...START,
      seed: 2027,
      bOpenToPublic: true,
      nextRequestAt: START.now,
      openingHours: { mon: ALL_DAY, tue: ALL_DAY, wed: ALL_DAY, thu: ALL_DAY, fri: ALL_DAY, sat: ALL_DAY, sun: ALL_DAY },
      notificationList: [EARLIER],
      notificationCount: 1,
    })

    expect(ADVANCE({ state, now: START.now }).notificationList).toEqual([
      EARLIER,
      { id: 'notification-2', kind: 'appointment-booked', at: START.now, bRead: false, patientId: 'patient-1' },
    ])
  })

  it('notifies each Patient arriving, at their Appointment hour', () => {
    const state = DEEP_FREEZE<GameState>({
      ...START,
      appointmentList: [
        APPOINTMENT({ patientId: 'patient-1', at: START.now + 2 * HOUR_MS }),
        APPOINTMENT({ patientId: 'patient-2', at: START.now + HOUR_MS }),
      ],
      notificationList: [EARLIER],
      notificationCount: 1,
    })

    expect(ADVANCE({ state, now: START.now + 2 * HOUR_MS }).notificationList).toEqual([
      EARLIER,
      { id: 'notification-2', kind: 'patient-arrived', at: START.now + HOUR_MS, bRead: false, patientId: 'patient-2' },
      { id: 'notification-3', kind: 'patient-arrived', at: START.now + 2 * HOUR_MS, bRead: false, patientId: 'patient-1' },
    ])
  })

  it('notifies each Parcel delivered, at its arrival, in time order with the other Notifications', () => {
    const state = DEEP_FREEZE<GameState>({
      ...START,
      orderList: [{ contents: { peppermint: 1 }, arrivesAt: START.now + 1.5 * HOUR_MS }],
      appointmentList: [
        APPOINTMENT({ patientId: 'patient-1', at: START.now + HOUR_MS }),
        APPOINTMENT({ patientId: 'patient-2', at: START.now + 2 * HOUR_MS }),
      ],
    })

    expect(ADVANCE({ state, now: START.now + 2 * HOUR_MS }).notificationList).toEqual([
      { id: 'notification-1', kind: 'patient-arrived', at: START.now + HOUR_MS, bRead: false, patientId: 'patient-1' },
      { id: 'notification-2', kind: 'parcel-delivered', at: START.now + 1.5 * HOUR_MS, bRead: false, patientId: null },
      { id: 'notification-3', kind: 'patient-arrived', at: START.now + 2 * HOUR_MS, bRead: false, patientId: 'patient-2' },
    ])
  })
})

describe('READ_NOTIFICATION', () => {
  it('marks it read, and only it', () => {
    expect(READ_NOTIFICATION({ state: TWO, id: 'notification-2' }).notificationList).toEqual([EARLIER, { ...UNREAD, bRead: true }])
  })

  it('is blocked for a missing or read Notification, with the reason, and changes nothing', () => {
    const idList = ['notification-3', 'notification-1']

    expect(idList.map(id => ({ reason: READ_NOTIFICATION_BLOCKER({ state: TWO, id }), bSame: READ_NOTIFICATION({ state: TWO, id }) === TWO }))).toEqual([
      { reason: 'No such Notification', bSame: true },
      { reason: 'Already read', bSame: true },
    ])
  })
})

describe('REMOVE_NOTIFICATION', () => {
  it('moves a read Notification to the Trash, and only it', () => {
    const { notificationList, trashList } = REMOVE_NOTIFICATION({ state: TWO, now: START.now, id: 'notification-1' })

    expect({ notificationList, trashList }).toEqual({ notificationList: [UNREAD], trashList: [{ id: 'notification-1', trashedAt: START.now, kind: 'notification', notification: EARLIER }] })
  })

  it('is blocked for a missing or unread Notification, with the reason, and changes nothing', () => {
    const inputList = ['notification-3', 'notification-2'].map(id => ({ state: TWO, now: START.now, id }))

    expect(inputList.map(input => ({ reason: REMOVE_NOTIFICATION_BLOCKER(input), bSame: REMOVE_NOTIFICATION(input) === TWO }))).toEqual([
      { reason: 'No such Notification', bSame: true },
      { reason: 'Not read yet', bSame: true },
    ])
  })
})
