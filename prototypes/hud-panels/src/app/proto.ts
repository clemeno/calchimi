// PROTOTYPE, throwaway (#17): one service holds everything the variants share: URL state, the Consultation, the keys
import { BreakpointObserver } from '@angular/cdk/layout'
import { computed, effect, inject, Injectable, signal } from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { map } from 'rxjs'
import type { MoveKind } from './data'
import { AILMENT_LIST, NO_LINE_BY_KIND, NOTIFICATION_LIST, PATIENT, REMEDY_IN_STOCK_LIST, SYMPTOM_LIST, TECHNIQUE_LIST } from './data'

export type Variant = 'A' | 'B' | 'C'
export type Open = '' | 'bed' | 'setup' | 'consultation' | 'phone'
export type Screen = 'locked' | 'home' | 'drawer' | 'stock' | 'shop' | 'agenda' | 'trash' | 'settings' | 'career'
export type Step = 'talk' | 'diagnose' | 'treat' | 'result'
export type Keys = 'wasd' | 'arrows' | 'pointer'
export type Outcome = 'Right' | 'Partial' | 'Wrong'

export interface Line { who: 'patient' | 'pc', text: string, kind?: MoveKind | 'note', bNo?: boolean }

export const VARIANT_LIST: Variant[] = ['A', 'B', 'C']
export const VARIANT_NAME: Record<Variant, string> = {
  A: 'Side sheet, scene stays live',
  B: 'Dialog over a dimmed scene',
  C: 'Bottom sheet, stepper',
}

const params = new URLSearchParams(location.search)
function pick<T extends string> (_: { key: string, list: readonly T[], fallback: T }): T {
  const value = params.get(_.key) as T
  return _.list.includes(value) ? value : _.fallback
}

const ailmentById = new Map(AILMENT_LIST.map(ailment => [ailment.id, ailment]))
const symptomById = new Map(SYMPTOM_LIST.map(symptom => [symptom.id, symptom]))

// a Treatment's Ailments, for a Remedy or a Technique
export function GET_TREATMENT_AILMENT_ID_LIST (_: { id: string }): string[] {
  const remedy = REMEDY_IN_STOCK_LIST.find(item => item.id === _.id)
  const technique = TECHNIQUE_LIST.find(item => item.id === _.id)
  return remedy?.useList.flatMap(use => use.ailmentIdList) ?? technique?.ailmentIdList ?? []
}

export function GET_AILMENT_NAME (_: { id: string }): string {
  return ailmentById.get(_.id)?.name ?? _.id
}

@Injectable({ providedIn: 'root' })
export class Proto {
  readonly variant = signal(pick<Variant>({ key: 'variant', list: VARIANT_LIST, fallback: 'A' }))
  readonly open = signal(pick<Open>({ key: 'open', list: ['', 'bed', 'setup', 'consultation', 'phone'], fallback: '' }))
  readonly screen = signal(pick<Screen>({ key: 'app', list: ['locked', 'home', 'drawer', 'stock', 'shop', 'agenda', 'trash', 'settings', 'career'], fallback: 'home' }))
  readonly keys = signal(pick<Keys>({ key: 'keys', list: ['wasd', 'arrows', 'pointer'], fallback: 'wasd' }))
  readonly bBar = params.get('bar') !== '0'
  readonly bFrames = params.get('frames') === '1'

  // the Consultation: what the PC asked, named and gave
  readonly askedIdList = signal<string[]>(['headache', 'constant-worry', 'tired'])
  // ?step= starts further on, with a wrong Diagnosis and a partial Treatment already chosen
  readonly step = signal(pick<Step>({ key: 'step', list: ['talk', 'diagnose', 'treat', 'result'], fallback: 'talk' }))
  readonly diagnosisId = signal(['treat', 'result'].includes(this.step()) ? 'mild-stress' : '')
  readonly treatmentId = signal(this.step() === 'result' ? 'lemon-balm-infusion' : '')

  readonly unreadCount = signal(NOTIFICATION_LIST.filter(item => item.bUnread).length)
  readonly backgroundIndex = signal(0)

  private readonly breakpoints = inject(BreakpointObserver)
  // phone-sized in either direction: narrower than 600 px, or shorter than 480 px
  readonly bNarrow = toSignal(this.breakpoints.observe('(max-width: 599.98px)').pipe(map(state => state.matches)), { initialValue: innerWidth < 600 })
  readonly bShort = toSignal(this.breakpoints.observe('(max-height: 479.98px)').pipe(map(state => state.matches)), { initialValue: innerHeight < 480 })

  readonly trueAilment = ailmentById.get(PATIENT.trueAilmentId)!

  readonly transcript = computed<Line[]>(() => {
    const lineList: Line[] = PATIENT.openingIdList.map(id => ({ who: 'patient', text: symptomById.get(id)!.line }))
    for (const id of this.askedIdList()) {
      const symptom = symptomById.get(id)!
      const bShown = this.trueAilment.symptomIdList.includes(id) || PATIENT.traitIdList.includes(id)
      const noLine = id === 'pregnant' ? 'No, I\'m not pregnant.' : id === 'daisy-allergy' ? 'No allergies.' : NO_LINE_BY_KIND[symptom.kind]
      lineList.push({ who: 'pc', text: symptom.name.endsWith('?') ? symptom.name : `${symptom.name}?`, kind: symptom.kind })
      lineList.push({ who: 'patient', text: bShown ? symptom.line : noLine, bNo: !bShown })
    }
    if (this.diagnosisId() !== '') {
      lineList.push({ who: 'pc', text: `Diagnosis: ${GET_AILMENT_NAME({ id: this.diagnosisId() })}`, kind: 'note' })
    }
    if (this.treatmentId() !== '') {
      lineList.push({ who: 'pc', text: this.treatmentId() === 'later' ? 'Come back later' : `Treatment: ${this.treatmentName()}`, kind: 'note' })
    }
    return lineList
  })

  readonly treatmentName = computed(() => {
    const id = this.treatmentId()
    return REMEDY_IN_STOCK_LIST.find(item => item.id === id)?.name ?? TECHNIQUE_LIST.find(item => item.id === id)?.name ?? ''
  })

  readonly outcome = computed<Outcome>(() => {
    const id = this.treatmentId()
    const remedy = REMEDY_IN_STOCK_LIST.find(item => item.id === id)
    const bCaution = remedy !== undefined && (PATIENT.age < remedy.minAge || (remedy.cautionList.includes('daisy-family allergy') && PATIENT.traitIdList.includes('daisy-allergy')))
    const treatedIdList = GET_TREATMENT_AILMENT_ID_LIST({ id })
    const bRight = treatedIdList.includes(this.trueAilment.id)
    const bShares = treatedIdList.some(ailmentId => ailmentById.get(ailmentId)!.symptomIdList.some(symptomId => this.trueAilment.symptomIdList.includes(symptomId)))
    return bCaution ? 'Wrong' : bRight ? 'Right' : bShares ? 'Partial' : 'Wrong'
  })

  // the result card's change lines, merged by Speciality
  readonly changeList = computed(() => {
    const bRightDiagnosis = this.diagnosisId() === this.trueAilment.id
    const outcome = this.outcome()
    const bTechnique = TECHNIQUE_LIST.some(item => item.id === this.treatmentId())
    const step = { Right: 2, Partial: 0, Wrong: -4 }
    const psychology = { knowledge: bRightDiagnosis ? 2 : 1, reputation: bRightDiagnosis ? 2 : -4 }
    const treatment = { knowledge: 1, reputation: step[outcome] }
    function sign (_: { n: number }): string {
      return _.n > 0 ? `+${_.n}` : _.n < 0 ? `−${-_.n}` : '±0'
    }
    const lineList = bTechnique
      ? [`Psychology Knowledge ${sign({ n: psychology.knowledge + treatment.knowledge })}, Reputation ${sign({ n: psychology.reputation + treatment.reputation })}`]
      : [`Psychology Knowledge ${sign({ n: psychology.knowledge })}, Reputation ${sign({ n: psychology.reputation })}`, `Pharmacy Knowledge ${sign({ n: treatment.knowledge })}, Reputation ${sign({ n: treatment.reputation })}`]
    return this.treatmentId() === 'later' ? [] : lineList
  })

  readonly coinsEarned = computed(() => ({ Right: 8, Partial: 4, Wrong: 0 })[this.outcome()] * (this.treatmentId() === 'later' ? 0 : 1))

  constructor () {
    effect(() => {
      const url = new URL(location.href)
      url.searchParams.set('variant', this.variant())
      url.searchParams.set('open', this.open())
      url.searchParams.set('app', this.screen())
      url.searchParams.set('keys', this.keys())
      url.searchParams.set('step', this.step())
      history.replaceState(null, '', url)
    })
  }

  ask (_: { id: string }): void {
    if (!this.askedIdList().includes(_.id)) {
      this.askedIdList.update(list => [...list, _.id])
    }
  }

  diagnose (_: { id: string }): void {
    this.diagnosisId.set(_.id)
    this.step.set('treat')
  }

  treat (_: { id: string }): void {
    this.treatmentId.set(_.id)
    this.step.set('result')
  }

  // the result card's Done: the Patient leaves; the prototype starts the same Consultation again
  finish (): void {
    this.askedIdList.set(['headache', 'constant-worry', 'tired'])
    this.diagnosisId.set('')
    this.treatmentId.set('')
    this.step.set('talk')
    this.open.set('')
  }

  goToVariant (_: { step: number }): void {
    const index = (VARIANT_LIST.indexOf(this.variant()) + _.step + VARIANT_LIST.length) % VARIANT_LIST.length
    const url = new URL(location.href)
    url.searchParams.set('variant', VARIANT_LIST[index])
    location.assign(url)
  }

  // the Smartphone: held from the belt; any object panel closes (#10)
  holdPhone (_: { screen: Screen }): void {
    this.screen.set(_.screen)
    this.open.set('phone')
  }
}
