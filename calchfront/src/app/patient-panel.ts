import type { ElementRef } from '@angular/core'
import { afterRenderEffect, Component, computed, inject, input, signal, viewChild } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatButtonToggleModule } from '@angular/material/button-toggle'
import { MatIconModule } from '@angular/material/icon'
import { IS_SET } from 'cme-utils'
import { AILMENT_BY_ID } from './game/ailment'
import { DIAGNOSE, GET_NAMEABLE_AILMENT_ID_LIST, GET_SHOWN_MOVE_ID_LIST, GET_TRANSCRIPT, GO_TO_CONSULTATION_STEP, MAKE_MOVE } from './game/consultation'
import type { ConsultationStep } from './game/game-state'
import { SPECIALITY_NAME } from './game/knowledge'
import type { MoveKind } from './game/move'
import { MOVE_BY_ID, MOVE_KIND_LIST } from './game/move'
import { Game } from './game.service'
import { FORMAT_GAME_TIME } from './game-time'

// each Move kind's name, on the toggle, and icon, on the PC's lines
const LOOK_BY_KIND: Record<MoveKind, { name: string, icon: string }> = {
  ask: { name: 'Ask', icon: 'help' },
  examine: { name: 'Examine', icon: 'stethoscope' },
  talk: { name: 'Talk', icon: 'forum' },
}
const SPECIALITY_LIST = ['medicine', 'psychology'] as const

// a waiting Patient's Consultation (spec #19, HUD and panels): their card, the chat so far, then the step's buttons; it all lives in GameState,
// so closing the panel keeps it; the Treat step's choices come with #33. The buttons take their height, up to 62%, scrolling their chips;
// the chat takes the rest and scrolls, down to 96 px, below which the buttons give way on short screens
@Component({
  selector: 'app-patient-panel',
  imports: [MatButtonModule, MatButtonToggleModule, MatIconModule],
  template: `
    @if (patient(); as patient) {
      <p class="card"><b>{{ patient.firstName }}, {{ patient.age }}</b><small>Appointment {{ appointmentTime() }} · visit {{ visitNumber() }}</small></p>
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
          <div class="actions">
            <button mat-button type="button" (click)="goTo('diagnose')"><mat-icon>arrow_back</mat-icon>Change Diagnosis</button>
          </div>
        }
      }
    </div>
  `,
  styles: `
    :host { flex: 1; min-height: 0; display: flex; flex-direction: column; }
    .card { margin: 0; padding: 4px 16px 8px; display: flex; flex-direction: column; font: var(--mat-sys-title-medium); }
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
  `,
})
export class PatientPanel {
  readonly patientId = input.required<string>()
  private readonly game = inject(Game)
  protected readonly look = LOOK_BY_KIND
  protected readonly patient = computed(() => this.game.state().patientList.find(patient => patient.id === this.patientId()))
  private readonly consultation = computed(() => this.game.state().consultationList.find(consultation => consultation.patientId === this.patientId()))
  protected readonly step = computed(() => this.consultation()?.step)
  // their Appointments begun, this one last
  private readonly arrivedList = computed(() => this.game.state().appointmentList.filter(appointment => appointment.patientId === this.patientId() && appointment.bArrived))
  protected readonly visitNumber = computed(() => this.arrivedList().length)
  protected readonly appointmentTime = computed(() => { const at = this.arrivedList().at(-1)?.at; return IS_SET(at) ? FORMAT_GAME_TIME(at) : '' })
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
}
