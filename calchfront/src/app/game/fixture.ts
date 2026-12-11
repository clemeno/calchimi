import type { Appointment, Consultation } from './game-state'

// test helpers: state parts with their defaults, so a new field takes one default here rather than an edit in every spec

/**
 * Test helper: an Appointment, not arrived and not an Emergency unless given.
 * @param _ - Its Patient and hour, and any field to change
 * @returns The Appointment
 * @example
 * ```typescript
 * APPOINTMENT({ patientId: 'patient-1', at: START.now, bArrived: true })
 * ```
 */
export function APPOINTMENT (_: Pick<Appointment, 'patientId' | 'at'> & Partial<Appointment>): Appointment {
  return { bArrived: false, bEmergency: false, ..._ }
}

/**
 * Test helper: a Consultation, on the Talk step with nothing said, used or named unless given.
 * @param _ - Its Patient, and any field to change
 * @returns The Consultation
 * @example
 * ```typescript
 * CONSULTATION({ patientId: 'patient-1', diagnosisId: 'indigestion', step: 'treat' })
 * ```
 */
export function CONSULTATION (_: Pick<Consultation, 'patientId'> & Partial<Consultation>): Consultation {
  return { complaintIdList: [], moveIdList: [], diagnosisId: null, treatmentId: null, step: 'talk', ..._ }
}
