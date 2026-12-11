import { ADVANCE } from './advance'
import { DEEP_FREEZE } from './deep-freeze'
import type { GameState } from './game-state'
import { NEW_GAME } from './game-state'

const HOUR_MS = 3_600_000
const START = NEW_GAME()

describe('ADVANCE', () => {
  it('returns the same object when nothing is due', () => {
    const state = DEEP_FREEZE<GameState>({ ...START, appointmentList: [{ patientId: 'patient-1', at: START.now + HOUR_MS, bArrived: false, bEmergency: false }] })

    expect(ADVANCE({ state, now: state.now + 60_000 })).toBe(state)
  })

  it('makes each Patient a waiting Patient at the start of their Appointment hour, in arrival order, once', () => {
    const state = DEEP_FREEZE<GameState>({
      ...START,
      // booked in another order than they come, after one who came already
      appointmentList: [
        { patientId: 'patient-1', at: START.now - HOUR_MS, bArrived: true, bEmergency: false },
        { patientId: 'patient-2', at: START.now + 2 * HOUR_MS, bArrived: false, bEmergency: false },
        { patientId: 'patient-3', at: START.now + HOUR_MS, bArrived: false, bEmergency: false },
        { patientId: 'patient-4', at: START.now + 3 * HOUR_MS, bArrived: false, bEmergency: false },
      ],
    })
    const { consultationList, appointmentList } = ADVANCE({ state, now: START.now + 2 * HOUR_MS })

    expect({ waitingPatientIdList: consultationList.map(consultation => consultation.patientId), bArrivedList: appointmentList.map(appointment => appointment.bArrived) }).toEqual({
      waitingPatientIdList: ['patient-3', 'patient-2'],
      bArrivedList: [true, true, true, false],
    })
  })
})
