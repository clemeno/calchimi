import { DEEP_FREEZE } from './deep-freeze'
import { APPOINTMENT, CONSULTATION } from './fixture'
import type { GameState } from './game-state'
import { NEW_GAME } from './game-state'
import { GET_NEXT_EVENT_AT, GET_WAKE_AT, SLEEP, SLEEP_BLOCKER } from './sleep'

const HOUR_MS = 3_600_000

describe('SLEEP', () => {
  it('applies everything due on the way, in time order, and keeps what comes later', () => {
    const start = NEW_GAME()
    const lateOrder = { contents: { sage: 1 }, arrivesAt: start.now + 8 * HOUR_MS }
    const state = DEEP_FREEZE<GameState>({
      ...start,
      setupList: [{ id: 'drying-rack', batch: { processId: 'drying', outputId: 'dried-peppermint', quantity: 2, endsAt: start.now + HOUR_MS } }, { id: 'teapot', batch: null }],
      orderList: [
        { contents: { peppermint: 1 }, arrivesAt: start.now + 2 * HOUR_MS },
        { contents: { chamomile: 2 }, arrivesAt: start.now + 3 * HOUR_MS },
        lateOrder,
      ],
    })
    const { stock, knowledge, setupList, orderList, parcelList } = SLEEP({ state, now: state.now, until: state.now + 4 * HOUR_MS })

    expect({ stock, alchemy: knowledge.alchemy, setupList, orderList, parcelList }).toEqual({
      stock: { 'dried-peppermint': 2 },
      alchemy: 1,
      setupList: [{ id: 'drying-rack', batch: null }, { id: 'teapot', batch: null }],
      orderList: [lateOrder],
      parcelList: [{ contents: { peppermint: 1 } }, { contents: { chamomile: 2 } }],
    })
  })

  it('wakes up to 24 h ahead, and is blocked otherwise with the reason, changing nothing', () => {
    const state = DEEP_FREEZE(NEW_GAME())
    const inputList = [state.now + 24 * HOUR_MS, state.now, state.now + 24 * HOUR_MS + 1].map(until => ({ state, now: state.now, until }))

    expect(inputList.map(input => [SLEEP_BLOCKER(input), SLEEP(input) === state])).toEqual([['', false], ['Pick a time after now', true], ['Up to 24 h ahead', true]])
  })

  it('is blocked while a Patient waits, with the reason, changing nothing', () => {
    const state = DEEP_FREEZE<GameState>({ ...NEW_GAME(), consultationList: [CONSULTATION({ patientId: 'patient-1' })] })
    const input = { state, now: state.now, until: state.now + HOUR_MS }

    expect([SLEEP_BLOCKER(input), SLEEP(input) === state]).toEqual(['A Patient is waiting', true])
  })

  it('ends early when a Patient arrives, who then waits; the later Appointments stay to come', () => {
    const start = NEW_GAME()
    const state = DEEP_FREEZE<GameState>({
      ...start,
      appointmentList: [APPOINTMENT({ patientId: 'patient-1', at: start.now + 5 * HOUR_MS }), APPOINTMENT({ patientId: 'patient-2', at: start.now + 3 * HOUR_MS })],
    })
    const { now, consultationList, appointmentList } = SLEEP({ state, now: state.now, until: state.now + 8 * HOUR_MS })

    expect({ now, waitingPatientIdList: consultationList.map(consultation => consultation.patientId), bArrivedList: appointmentList.map(appointment => appointment.bArrived) }).toEqual({
      now: start.now + 3 * HOUR_MS,
      waitingPatientIdList: ['patient-2'],
      bArrivedList: [false, true],
    })
  })

  it('ends early for a Patient booked during the Sleep: a request at 09:00 books 11:00', () => {
    const start = NEW_GAME()
    const allDay = Array.from(Array(24).keys())
    const state = DEEP_FREEZE<GameState>({
      ...start,
      seed: 1,
      bOpenToPublic: true,
      nextRequestAt: start.now + HOUR_MS,
      openingHours: { mon: allDay, tue: allDay, wed: allDay, thu: allDay, fri: allDay, sat: allDay, sun: allDay },
    })
    const { now, consultationList } = SLEEP({ state, now: state.now, until: state.now + 24 * HOUR_MS })

    expect({ now: new Date(now).toISOString().slice(0, 16), waitingPatientIdList: consultationList.map(consultation => consultation.patientId) }).toEqual({ now: '2027-01-01T11:00', waitingPatientIdList: ['patient-1'] })
  })

  it('ends early for an Emergency, at its arrival', () => {
    const start = NEW_GAME()
    const at = start.now + 3 * HOUR_MS + 30 * 60_000
    // Medicine 3 and Pharmacy 3 allow Minor cuts and grazes; the next ISO week's draw comes after the Sleep
    const state = DEEP_FREEZE<GameState>({
      ...start,
      seed: 2027,
      bOpenToPublic: true,
      knowledge: { ...start.knowledge, medicine: 3, pharmacy: 3 },
      emergencyAtList: [at],
      nextEmergencyWeekAt: Date.UTC(2027, 0, 4),
    })
    const { now, consultationList } = SLEEP({ state, now: state.now, until: state.now + 24 * HOUR_MS })

    expect({ now, waitingPatientIdList: consultationList.map(consultation => consultation.patientId) }).toEqual({ now: at, waitingPatientIdList: ['patient-1'] })
  })

  it('does not wake for a Parcel: it ends at the chosen time, with the Parcel at the door', () => {
    const state = DEEP_FREEZE({ ...NEW_GAME(), orderList: [{ contents: { peppermint: 1 }, arrivesAt: NEW_GAME().now + 2 * HOUR_MS }] })
    const { now, orderList, parcelList } = SLEEP({ state, now: state.now, until: state.now + 6 * HOUR_MS })

    expect({ now, orderList, parcelList }).toEqual({ now: state.now + 6 * HOUR_MS, orderList: [], parcelList: [{ contents: { peppermint: 1 } }] })
  })
})

describe('GET_NEXT_EVENT_AT', () => {
  const start = NEW_GAME()
  const order = { contents: { peppermint: 1 }, arrivesAt: start.now + 2 * HOUR_MS }
  const batch = { processId: 'drying', outputId: 'dried-peppermint', quantity: 1, endsAt: start.now + 3 * HOUR_MS }
  // Chamomile is ready 10 h after planting
  const sownBedList = start.bedList.map(bed => bed.id === 'bed-4' ? { ...bed, plant: { plantId: 'chamomile', plantedAt: start.now, harvestedAt: null } } : bed)

  it('finds a Batch finishing, a plant becoming ready, a Parcel arriving or a Patient arriving, and nothing when the plants are ready and nothing is on its way', () => {
    const stateList = [
      { ...start, orderList: [order] },
      { ...start, setupList: [{ id: 'drying-rack', batch }] },
      { ...start, bedList: sownBedList },
      { ...start, appointmentList: [APPOINTMENT({ patientId: 'patient-1', at: start.now - HOUR_MS, bArrived: true }), APPOINTMENT({ patientId: 'patient-2', at: start.now + 4 * HOUR_MS })] },
      start,
    ].map(state => DEEP_FREEZE<GameState>(state))

    expect(stateList.map(state => GET_NEXT_EVENT_AT({ state, now: start.now }))).toEqual([start.now + 2 * HOUR_MS, start.now + 3 * HOUR_MS, start.now + 10 * HOUR_MS, start.now + 4 * HOUR_MS, null])
  })

  it('lets Sleep wake at the first event, with only that one applied', () => {
    const state = DEEP_FREEZE<GameState>({ ...start, orderList: [order], setupList: [{ id: 'drying-rack', batch }], bedList: sownBedList })
    const until = GET_NEXT_EVENT_AT({ state, now: state.now }) ?? state.now
    const slept = SLEEP({ state, now: state.now, until })

    expect({ now: slept.now, parcelCount: slept.parcelList.length, batch: slept.setupList[0]?.batch }).toEqual({ now: start.now + 2 * HOUR_MS, parcelCount: 1, batch })
  })
})

describe('GET_WAKE_AT', () => {
  it('finds the next time a full hour comes, later today or tomorrow, never now', () => {
    const now = Date.UTC(2027, 0, 1, 8, 10)

    expect([9, 23, 8, 3].map(hour => new Date(GET_WAKE_AT({ now, hour })).toISOString().slice(0, 16))).toEqual(['2027-01-01T09:00', '2027-01-01T23:00', '2027-01-02T08:00', '2027-01-02T03:00'])
  })
})
