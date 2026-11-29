// PROTOTYPE, throwaway (#17): A, side sheet. MatSidenav in side mode on wide screens, so the scene shrinks beside it
// and stays live; MatBottomSheet without a backdrop on phones. The Consultation reads like a chat.
import { Component, computed, effect, inject, signal, untracked } from '@angular/core'
import type { MatBottomSheetRef } from '@angular/material/bottom-sheet'
import { MatBottomSheet } from '@angular/material/bottom-sheet'
import { MatButtonModule } from '@angular/material/button'
import { MatButtonToggleModule } from '@angular/material/button-toggle'
import { MatIconModule } from '@angular/material/icon'
import { MatSidenavModule } from '@angular/material/sidenav'
import type { MoveKind } from './data'
import { MOVE_KIND_LIST, SYMPTOM_LIST } from './data'
import { AilmentPick, BedBody, PanelHeader, PatientCard, ResultCard, SetupBody, TreatmentPick, Transcript } from './bits'
import { Hud } from './hud'
import { Proto } from './proto'

@Component({
  selector: 'app-consult-a',
  imports: [MatButtonModule, MatButtonToggleModule, MatIconModule, PanelHeader, PatientCard, Transcript, AilmentPick, TreatmentPick, ResultCard],
  template: `
    <app-panel-header title="Consultation" subtitle="Consultation room" />
    <app-patient-card compact />
    <app-transcript look="bubbles" />
    <div class="composer" [class]="proto.step()">
      @switch (proto.step()) {
        @case ('talk') {
          <mat-button-toggle-group [value]="kind()" (change)="kind.set($event.value)" aria-label="Move kind" hideSingleSelectionIndicator>
            @for (item of kindList; track item) { <mat-button-toggle [value]="item">{{ item }} {{ countByKind[item] }}</mat-button-toggle> }
          </mat-button-toggle-group>
          <div class="chips">
            @for (symptom of moveList(); track symptom.id) {
              <button mat-stroked-button class="chip" [disabled]="asked().has(symptom.id)" (click)="proto.ask({ id: symptom.id })">
                @if (asked().has(symptom.id)) { <mat-icon>check</mat-icon> }{{ symptom.name }}
              </button>
            }
          </div>
          <div class="actions"><button mat-flat-button (click)="proto.step.set('diagnose')">Diagnose<mat-icon iconPositionEnd>arrow_forward</mat-icon></button></div>
        }
        @case ('diagnose') {
          <app-ailment-pick />
          <div class="actions"><button mat-button (click)="proto.step.set('talk')"><mat-icon>arrow_back</mat-icon>Back to Moves</button></div>
        }
        @case ('treat') {
          <app-treatment-pick />
          <div class="actions"><button mat-button (click)="proto.step.set('diagnose')"><mat-icon>arrow_back</mat-icon>Change Diagnosis</button></div>
        }
        @case ('result') { <app-result-card /> }
      }
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; height: 100%; min-height: 0; }
    app-transcript { flex: 1 1 30%; min-height: 96px; }
    .composer { flex: 0 1 auto; display: flex; flex-direction: column; min-height: 0; max-height: 62%; border-top: 1px solid var(--mat-sys-outline-variant); background: var(--mat-sys-surface-container-low); }
    .composer.treat, .composer.diagnose { max-height: 70%; }
    mat-button-toggle-group { margin: 8px 16px 0; flex: none; }
    mat-button-toggle { flex: 1; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 16px; overflow-y: auto; min-height: 0; }
    .chip { --mat-button-outlined-container-height: 32px; --mat-button-outlined-horizontal-padding: 12px; border-radius: 8px; }
    .chip mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .actions { display: flex; justify-content: flex-end; padding: 8px 16px calc(8px + env(safe-area-inset-bottom)); flex: none; }
    app-ailment-pick, app-treatment-pick { min-height: 0; }
  `,
})
export class ConsultA {
  readonly proto = inject(Proto)
  readonly kindList = MOVE_KIND_LIST
  readonly kind = signal<MoveKind>('Ask')
  readonly countByKind = Object.fromEntries(MOVE_KIND_LIST.map(kind => [kind, SYMPTOM_LIST.filter(symptom => symptom.kind === kind).length]))
  readonly moveList = computed(() => SYMPTOM_LIST.filter(symptom => symptom.kind === this.kind()))
  readonly asked = computed(() => new Set(this.proto.askedIdList()))
}

@Component({
  selector: 'app-panel-a',
  imports: [PanelHeader, BedBody, SetupBody, ConsultA],
  template: `
    @switch (proto.open()) {
      @case ('bed') { <app-panel-header title="Bed 2" subtitle="Garden" /><app-bed-body /> }
      @case ('setup') { <app-panel-header title="Teapot" subtitle="Laboratory" /><app-setup-body /> }
      @case ('consultation') { <app-consult-a /> }
    }
  `,
  styles: ':host { display: flex; flex-direction: column; height: 100%; min-height: 0; }',
})
export class PanelA {
  readonly proto = inject(Proto)
}

@Component({
  selector: 'app-variant-a',
  imports: [MatSidenavModule, Hud, PanelA],
  template: `
    <mat-sidenav-container [hasBackdrop]="false">
      <mat-sidenav position="end" mode="side" disableClose [opened]="bSide()" [class.wide]="proto.open() === 'consultation'">
        @if (bSide()) { <app-panel-a /> }
      </mat-sidenav>
      <mat-sidenav-content>
        <div class="scene" [class.lift]="bSheet()" [class.lift-tall]="bSheet() && proto.open() === 'consultation'"></div>
        <app-hud layout="A" />
      </mat-sidenav-content>
    </mat-sidenav-container>
  `,
  styles: `
    :host, mat-sidenav-container { position: absolute; inset: 0; }
    mat-sidenav-container { background: transparent; }
    mat-sidenav { width: clamp(320px, 26vw, 440px); border-left: 1px solid var(--mat-sys-outline-variant); }
    mat-sidenav.wide { width: clamp(380px, 34vw, 600px); }
    mat-sidenav-content { position: relative; overflow: hidden; }
  `,
})
export class VariantA {
  readonly proto = inject(Proto)
  private readonly sheet = inject(MatBottomSheet)
  private sheetRef: MatBottomSheetRef | null = null
  readonly bPanel = computed(() => ['bed', 'setup', 'consultation'].includes(this.proto.open()))
  readonly bSide = computed(() => this.bPanel() && !this.proto.bNarrow())
  readonly bSheet = computed(() => this.bPanel() && this.proto.bNarrow())

  constructor () {
    // phones get a bottom sheet instead of the side sheet
    effect(() => {
      const bSheet = this.bSheet()
      const open = this.proto.open()
      untracked(() => {
        this.sheetRef?.dismiss()
        this.sheetRef = bSheet ? this.sheet.open(PanelA, { hasBackdrop: false, disableClose: true, panelClass: ['a-sheet', `a-sheet-${open}`], autoFocus: false }) : null
      })
    })
  }
}
