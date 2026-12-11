import type { ElementRef } from '@angular/core'
import { afterRenderEffect, Component, computed, inject, input, linkedSignal, signal, viewChild } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatButtonToggleModule } from '@angular/material/button-toggle'
import { MatIconModule } from '@angular/material/icon'
import { IS_SET } from 'cme-utils'
import { AILMENT_BY_ID } from './game/ailment'
import { FIND_RETURN_HOUR } from './game/booking'
import { COME_BACK_LATER, DIAGNOSE, END_CONSULTATION, FIND_CONSULTATION_APPOINTMENT, GET_NAMEABLE_AILMENT_ID_LIST, GET_RESULT_CARD, GET_SHOWN_MOVE_ID_LIST, GET_TRANSCRIPT, GET_TREAT_REMEDY_ID_LIST, GET_TREAT_TECHNIQUE_ID_LIST, GO_TO_CONSULTATION_STEP, MAKE_MOVE, TREAT, WILL_COME_BACK } from './game/consultation'
import type { ConsultationStep, Outcome } from './game/game-state'
import { SPECIALITY_NAME } from './game/knowledge'
import type { MoveKind } from './game/move'
import { MOVE_BY_ID, MOVE_KIND_LIST } from './game/move'
import { GET_TREATMENT_NAME, REMEDY_BY_ID, TECHNIQUE_BY_ID } from './game/treatment'
import { Game } from './game.service'
import { FORMAT_GAME_DATE, FORMAT_GAME_DAY, FORMAT_GAME_TIME } from './game-time'

// each Move kind's name, on the toggle, and icon, on the PC's lines
const LOOK_BY_KIND: Record<MoveKind, { name: string, icon: string }> = {
  ask: { name: 'Ask', icon: 'help' },
  examine: { name: 'Examine', icon: 'stethoscope' },
  talk: { name: 'Talk', icon: 'forum' },
}
const SPECIALITY_LIST = ['medicine', 'psychology'] as const
const OUTCOME_NAME: Record<Outcome, string> = { right: 'Right', partial: 'Partial', wrong: 'Wrong' }

// a move as the result card shows it: +2, ±0, −4
function SIGNED (v: number): string {
  return v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '±0'
}

// a waiting Patient's Consultation (spec #19, HUD and panels): their card, the chat so far, then the step's buttons, or the result card;
// it all lives in GameState, so closing the panel keeps it. The buttons take their height, up to 62%, scrolling their chips;
// the chat takes the rest and scrolls, down to 96 px, below which the buttons give way on short screens
@Component({
  selector: 'app-patient-panel',
  imports: [MatButtonModule, MatButtonToggleModule, MatIconModule],
  template: `
    @if (patient(); as patient) {
      <div class="card">
        <p><b>{{ patient.firstName }}, {{ patient.age }}</b><small>{{ arrivalText() }} · visit {{ visitNumber() }}</small></p>
        @if (pastList().length > 0) {
          <button mat-icon-button type="button" aria-label="Past Consultations" [attr.aria-expanded]="bHistory()" (click)="bHistory.set(!bHistory())"><mat-icon>history</mat-icon></button>
        }
      </div>
      @if (bHistory()) {
        <ol class="history" aria-label="Past Consultations">
          @for (past of pastList(); track $index) {
            <li>{{ past }}</li>
          }
        </ol>
      }
    }
    <div #transcript class="transcript" role="log" aria-label="Consultation">
      @for (line of lineList(); track $index) {
        <p class="line" [class]="line.who">
          @if (line.kind; as kind) {
            <mat-icon aria-hidden="false" [attr.aria-label]="look[kind].name">{{ look[kind].icon }}</mat-icon>
          }
          <span>{{ line.text }}</span>
        </p>
      }
    </div>
    <div #composer class="composer">
      @switch (step()) {
        @case ('talk') {
          <mat-button-toggle-group aria-label="Move kind" hideSingleSelectionIndicator [value]="kind()" (change)="kind.set($event.value)">
            @for (group of moveGroupList(); track group.kind) {
              <mat-button-toggle [value]="group.kind">{{ look[group.kind].name }} {{ group.moveList.length }}</mat-button-toggle>
            }
          </mat-button-toggle-group>
          <div class="chips">
            @for (move of moveList(); track move.id) {
              <button mat-stroked-button type="button" disabledInteractive [disabled]="move.bUsed" (click)="makeMove(move.id)">
                @if (move.bUsed) {
                  <mat-icon aria-hidden="false" aria-label="Used">check</mat-icon>
                }
                {{ move.name }}
              </button>
            }
          </div>
          <div class="actions">
            <button mat-flat-button type="button" (click)="goTo('diagnose')">Diagnose<mat-icon iconPositionEnd>arrow_forward</mat-icon></button>
          </div>
        }
        @case ('diagnose') {
          <div class="ailments">
            @for (group of ailmentGroupList(); track group.name) {
              <span class="label">{{ group.name }}</span>
              <div class="chips">
                @for (ailment of group.ailmentList; track ailment.id) {
                  <button mat-stroked-button type="button" (click)="diagnose(ailment.id)">{{ ailment.name }}</button>
                }
              </div>
            }
          </div>
          <div class="actions">
            <button mat-button type="button" (click)="goTo('talk')"><mat-icon>arrow_back</mat-icon>Back to Moves</button>
          </div>
        }
        @case ('treat') {
          <div class="scroll">
            @for (remedy of remedyList(); track remedy.id) {
              <button mat-stroked-button type="button" class="treatment" (click)="treat(remedy.id)">
                <span class="name">{{ remedy.name }} <span class="count">×{{ remedy.count }}</span></span>
                <span>Traditionally used for {{ remedy.useText }}</span>
                <span class="caution">Cautions: {{ remedy.cautionText }}</span>
              </button>
            } @empty {
              <p class="text">No Remedy in Stock.</p>
            }
            @for (technique of techniqueList(); track technique.id) {
              <button mat-stroked-button type="button" class="treatment" (click)="treat(technique.id)">
                <span class="name">{{ technique.name }}</span>
                <span>Can help with {{ technique.helpText }}</span>
              </button>
            }
            <button mat-stroked-button type="button" class="treatment" (click)="comeBackLater()"><span class="name">Come back later</span></button>
            <p class="text small">This game is not medical advice. If you're struggling, talk to a doctor or someone you trust.</p>
          </div>
          <div class="actions">
            <button mat-button type="button" (click)="goTo('diagnose')"><mat-icon>arrow_back</mat-icon>Change Diagnosis</button>
          </div>
        }
        @case ('outcome') {
          @if (resultCard(); as card) {
            <div class="scroll">
              <p class="text outcome" [class]="card.outcome">{{ card.outcomeName }} · {{ card.coinText }}</p>
              <p class="text">It was {{ card.ailmentText }}</p>
              <p class="text">
                Diagnosis: {{ card.diagnosisName }}
                <span class="mark" [class.wrong]="!card.bRightDiagnosis">
                  <mat-icon aria-hidden="true">{{ card.bRightDiagnosis ? 'check' : 'close' }}</mat-icon>{{ card.bRightDiagnosis ? 'right' : 'wrong' }}
                </span>
              </p>
              <p class="text">Treatment: {{ card.treatmentName }}</p>
              @for (line of card.changeTextList; track line) {
                <p class="text small">{{ line }}</p>
              }
              <p class="text">{{ returnText() }}</p>
            </div>
          } @else {
            <div class="scroll">
              <p class="text outcome">Come back later</p>
              <p class="text">{{ returnText() }}</p>
            </div>
          }
          <div class="actions">
            <button mat-flat-button type="button" (click)="done()">Done</button>
          </div>
        }
      }
    </div>
  `,
  styles: `
    :host { flex: 1; min-height: 0; display: flex; flex-direction: column; }
    .card { padding: 4px 8px 8px 16px; display: flex; align-items: center; justify-content: space-between; }
    .card p { margin: 0; display: flex; flex-direction: column; font: var(--mat-sys-title-medium); }
    .history { flex: none; max-height: 30%; overflow-y: auto; margin: 0; padding: 0 16px 8px 40px; font: var(--mat-sys-body-medium); color: var(--mat-sys-on-surface-variant); }
    small { font: var(--mat-sys-body-small); color: var(--mat-sys-on-surface-variant); }
    .transcript { flex: 1 1 0; min-height: 96px; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; padding: 8px 16px; }
    .line { margin: 0; max-width: 85%; display: flex; gap: 6px; align-items: flex-start; padding: 8px 12px; border-radius: 18px; font: var(--mat-sys-body-large); overflow-wrap: anywhere; }
    .line mat-icon { flex: none; font-size: 18px; width: 18px; height: 18px; margin-top: 3px; }
    .patient { align-self: flex-start; background: var(--mat-sys-surface-container-high); border-bottom-left-radius: 4px; }
    .pc { align-self: flex-end; background: var(--mat-sys-primary-container); color: var(--mat-sys-on-primary-container); border-bottom-right-radius: 4px; }
    .note { align-self: center; background: var(--mat-sys-tertiary-container); color: var(--mat-sys-on-tertiary-container); font: var(--mat-sys-label-large); }
    .composer { flex: 0 1 auto; min-height: 0; max-height: 62%; display: flex; flex-direction: column; border-top: 1px solid var(--mat-sys-outline-variant); background: var(--mat-sys-surface-container-low); }
    mat-button-toggle-group { flex: none; margin: 8px 16px 0; }
    mat-button-toggle { flex: 1; }
    .ailments { min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 4px; padding: 8px 0; }
    .ailments > * { flex: none; }
    .label { padding: 0 16px; font: var(--mat-sys-label-large); color: var(--mat-sys-on-surface-variant); }
    .chips { min-height: 0; overflow-y: auto; display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 16px; }
    .chips button { --mat-button-outlined-container-height: 32px; --mat-button-outlined-horizontal-padding: 12px; border-radius: 8px; height: auto; min-height: 32px; white-space: normal; }
    .chips mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .actions { flex: none; display: flex; justify-content: flex-end; padding: 8px 16px; }
    .scroll { min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; padding: 8px 16px; }
    .scroll > * { flex: none; }
    .treatment { height: auto; padding: 8px 12px; border-radius: 8px; justify-content: flex-start; text-align: start; white-space: normal; overflow-wrap: anywhere; }
    .treatment span { display: block; }
    .treatment .name { font: var(--mat-sys-title-small); }
    .treatment .count { display: inline; color: var(--mat-sys-on-surface-variant); }
    .caution, .wrong { color: var(--mat-sys-error); }
    .text { margin: 0; font: var(--mat-sys-body-large); overflow-wrap: anywhere; }
    .small { font: var(--mat-sys-body-small); color: var(--mat-sys-on-surface-variant); }
    .outcome { font: var(--mat-sys-title-medium); }
    .right { color: var(--mat-sys-primary); }
    .mark { display: inline-flex; align-items: center; vertical-align: bottom; }
    .mark mat-icon { font-size: 18px; width: 18px; height: 18px; }
  `,
})
export class PatientPanel {
  readonly patientId = input.required<string>()
  private readonly game = inject(Game)
  protected readonly look = LOOK_BY_KIND
  protected readonly patient = computed(() => this.game.state().patientList.find(patient => patient.id === this.patientId()))
  private readonly consultation = computed(() => this.game.state().consultationList.find(consultation => consultation.patientId === this.patientId()))
  protected readonly step = computed(() => this.consultation()?.step)
  // the Appointment they came for
  private readonly appointment = computed(() => FIND_CONSULTATION_APPOINTMENT({ state: this.game.state(), patientId: this.patientId() }))
  // past Agenda events can go to the Trash, so the count comes from their past Consultations
  protected readonly visitNumber = computed(() => (this.patient()?.pastConsultationList.length ?? 0) + 1)
  // the past Consultations, oldest first, numbered by the list: a Come back later one doesn't give the Ailment away
  protected readonly pastList = computed(() => (this.patient()?.pastConsultationList ?? []).map(past => IS_SET(past.treatmentId) && IS_SET(past.outcome)
    ? `${FORMAT_GAME_DATE(past.at)} · ${AILMENT_BY_ID[past.ailmentId]?.name ?? past.ailmentId} · ${GET_TREATMENT_NAME(past.treatmentId)} · ${OUTCOME_NAME[past.outcome]}`
    : `${FORMAT_GAME_DATE(past.at)} · Come back later`))

  // folded again for each Patient: the panel stays when another Patient is picked
  protected readonly bHistory = linkedSignal({ source: this.patientId, computation: () => false })

  // 'Appointment 10:00', or 'Emergency'
  protected readonly arrivalText = computed(() => {
    const appointment = this.appointment()
    return appointment?.bEmergency === true ? 'Emergency' : `Appointment ${IS_SET(appointment) ? FORMAT_GAME_TIME(appointment.at) : ''}`
  })

  protected readonly lineList = computed(() => GET_TRANSCRIPT({ state: this.game.state(), patientId: this.patientId() }))
  // the shown Moves by kind, the empty kinds left out; a used one stays, disabled with a check
  protected readonly moveGroupList = computed(() => {
    const usedIdList = this.consultation()?.moveIdList ?? []
    const moveList = GET_SHOWN_MOVE_ID_LIST({ state: this.game.state() }).map(id => MOVE_BY_ID[id]).filter(IS_SET).map(move => ({ ...move, bUsed: usedIdList.includes(move.id) }))
    return MOVE_KIND_LIST.map(kind => ({ kind, moveList: moveList.filter(move => move.kind === kind) })).filter(group => group.moveList.length > 0)
  })

  // Ask always has Moves: the trait Moves
  protected readonly kind = signal<MoveKind>('ask')
  protected readonly moveList = computed(() => this.moveGroupList().find(group => group.kind === this.kind())?.moveList ?? [])
  // the Ailments the PC can name, by Speciality: no ruling out, no hint
  protected readonly ailmentGroupList = computed(() => {
    const ailmentList = GET_NAMEABLE_AILMENT_ID_LIST({ state: this.game.state() }).map(id => AILMENT_BY_ID[id]).filter(IS_SET)
    return SPECIALITY_LIST.map(speciality => ({ name: SPECIALITY_NAME[speciality], ailmentList: ailmentList.filter(ailment => ailment.speciality === speciality) }))
  })

  // the Remedies in Stock, the ones used for the Diagnosis first, with how each is taken and its Cautions
  protected readonly remedyList = computed(() => {
    const state = this.game.state()
    return GET_TREAT_REMEDY_ID_LIST({ state, patientId: this.patientId() }).map(id => REMEDY_BY_ID[id]).filter(IS_SET).map(remedy => ({
      id: remedy.id,
      name: remedy.name,
      count: state.stock[remedy.id] ?? 0,
      useText: remedy.useList.map(use => `${use.ailmentIdList.map(id => AILMENT_BY_ID[id]?.name ?? id).join(', ')} (${use.how})`).join('; '),
      cautionText: [`not under ${remedy.caution.minAge}`, ...remedy.caution.bPregnancy ? ['pregnancy'] : [], ...remedy.caution.bDaisyAllergy ? ['daisy-family allergy'] : []].join(', '),
    }))
  })

  // the known Techniques, with what each can help with
  protected readonly techniqueList = computed(() => GET_TREAT_TECHNIQUE_ID_LIST({ state: this.game.state() }).map(id => TECHNIQUE_BY_ID[id]).filter(IS_SET).map(technique => ({
    id: technique.id,
    name: technique.name,
    helpText: technique.ailmentIdList.map(id => AILMENT_BY_ID[id]?.name ?? id).join(', '),
  })))

  // the result card, in words
  protected readonly resultCard = computed(() => {
    const card = GET_RESULT_CARD({ state: this.game.state(), patientId: this.patientId() })
    const ailment = AILMENT_BY_ID[card?.ailmentId ?? '']
    return IS_SET(card) && IS_SET(ailment)
      ? {
          outcome: card.outcome,
          outcomeName: OUTCOME_NAME[card.outcome],
          coinText: card.coins > 0 ? `+${card.coins} Coins` : 'no Coins',
          ailmentText: `${ailment.name} (${SPECIALITY_NAME[ailment.speciality]})`,
          diagnosisName: AILMENT_BY_ID[card.diagnosisId]?.name ?? card.diagnosisId,
          bRightDiagnosis: card.bRightDiagnosis,
          treatmentName: GET_TREATMENT_NAME(card.treatmentId),
          changeTextList: card.changeList.map(change => `${SPECIALITY_NAME[change.speciality]}: Knowledge +${change.knowledge} · Reputation ${SIGNED(change.reputation)}`),
        }
      : null
  })

  // the card's last line: the hour Done books, as it stands now, if they come back
  protected readonly returnText = computed(() => {
    const state = this.game.state()
    const at = FIND_RETURN_HOUR({ state, now: this.game.clock() })
    return !WILL_COME_BACK({ state, patientId: this.patientId() })
      ? 'Won\'t need to come back'
      : IS_SET(at) ? `Back on ${FORMAT_GAME_DAY(at)} at ${FORMAT_GAME_TIME(at)}` : 'No free Opening hour within 7 days: won\'t come back'
  })

  private readonly transcript = viewChild.required<ElementRef<HTMLElement>>('transcript')
  private readonly composer = viewChild.required<ElementRef<HTMLElement>>('composer')
  // on a new line only, so a player scrolling back up stays there
  private readonly lineCount = computed(() => this.lineList().length)

  constructor () {
    afterRenderEffect(() => {
      this.lineCount()
      const element = this.transcript().nativeElement
      element.scrollTop = element.scrollHeight
    })
    // a new step swaps the buttons: the focus, lost with the pressed one, goes to the new step's first
    let bFirst = true
    afterRenderEffect(() => {
      this.step()
      if (!bFirst && document.activeElement === document.body) {
        this.composer().nativeElement.querySelector('button')?.focus()
      }
      bFirst = false
    })
  }

  protected makeMove (v: string): void {
    this.game.state.update(state => MAKE_MOVE({ state, patientId: this.patientId(), moveId: v }))
  }

  protected goTo (v: ConsultationStep): void {
    this.game.state.update(state => GO_TO_CONSULTATION_STEP({ state, patientId: this.patientId(), step: v }))
  }

  protected diagnose (v: string): void {
    this.game.state.update(state => DIAGNOSE({ state, patientId: this.patientId(), ailmentId: v }))
  }

  protected treat (v: string): void {
    this.game.state.update(state => TREAT({ state, patientId: this.patientId(), treatmentId: v, now: this.game.now }))
  }

  protected comeBackLater (): void {
    this.game.state.update(state => COME_BACK_LATER({ state, patientId: this.patientId() }))
  }

  // the Patient leaves, so the panel closes
  protected done (): void {
    this.game.state.update(state => END_CONSULTATION({ state, patientId: this.patientId(), now: this.game.now }))
    this.game.panelTarget.set(null)
  }
}
