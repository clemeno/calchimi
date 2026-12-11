import { NEW_GAME } from './game-state'

describe('NEW_GAME', () => {
  it('starts on 2027-01-01 at 08:00 UTC with 30 Coins, an empty Stock and nothing on order', () => {
    const { now, coins, stock, orderList, parcelList } = NEW_GAME()

    expect({ now, coins, stock, orderList, parcelList }).toEqual({ now: Date.parse('2027-01-01T08:00:00Z'), coins: 30, stock: {}, orderList: [], parcelList: [] })
  })

  it('draws a 32-bit unsigned seed', () => {
    const { seed } = NEW_GAME()

    expect(Number.isInteger(seed) && 0 <= seed && seed < 2 ** 32).toBe(true)
  })

  it('plants peppermint, chamomile and lemon balm in Beds 1 to 3, and leaves Beds 4 to 6 empty', () => {
    const { bedList } = NEW_GAME()

    expect(bedList.map(bed => [bed.id, bed.plant?.plantId ?? null])).toEqual([
      ['bed-1', 'peppermint'],
      ['bed-2', 'chamomile'],
      ['bed-3', 'lemon-balm'],
      ['bed-4', null],
      ['bed-5', null],
      ['bed-6', null],
    ])
  })

  it('starts closed to the public, with no Opening hours, Patients or Appointments, every Reputation at 0, and the first week of Emergencies drawn from the start', () => {
    const { now, bOpenToPublic, openingHours, reputation, patientList, appointmentList, nextRequestAt, emergencyAtList, nextEmergencyWeekAt } = NEW_GAME()

    expect({ bOpenToPublic, openingHours, reputation, patientList, appointmentList, nextRequestAt, emergencyAtList, bFirstWeekAtStart: nextEmergencyWeekAt === now }).toEqual({
      bOpenToPublic: false,
      openingHours: { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] },
      reputation: { pharmacy: 0, medicine: 0, psychology: 0 },
      patientList: [],
      appointmentList: [],
      nextRequestAt: null,
      emergencyAtList: [],
      bFirstWeekAtStart: true,
    })
  })

  it('installs the Drying rack and the Teapot, free, with every Knowledge at 0', () => {
    const { setupList, knowledge } = NEW_GAME()

    expect({ setupList, knowledge }).toEqual({
      setupList: [{ id: 'drying-rack', batch: null }, { id: 'teapot', batch: null }],
      knowledge: { alchemy: 0, pharmacy: 0, medicine: 0, psychology: 0 },
    })
  })
})
