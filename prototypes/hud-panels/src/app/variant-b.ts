// PROTOTYPE, throwaway (#17): B, dialog. MatDialog centred over a dimmed scene; full screen on phones and short screens.
// The Consultation is a three-pane desk (Patient | transcript | Moves) that folds into tabs on phones.
import { NgTemplateOutlet } from '@angular/common'
import { Component, computed, effect, inject, signal, untracked } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import type { MatDialogRef } from '@angular/material/dialog'
import { MatDialog } from '@angular/material/dialog'
import { MatIconModule } from '@angular/material/icon'
import { MatListModule } from '@angular/material/list'
import { MatTabsModule } from '@angular/material/tabs'
import { MOVE_KIND_LIST, SYMPTOM_LIST } from './data'
import { AilmentPick, BedBody, PanelHeader, PatientCard, ResultCard, SetupBody, TreatmentPick, Transcript } from './bits'
import { Hud } from './hud'
import { Proto } from './proto'

@Component({
  selector: 'app-moves-b',
  imports: [MatTabsModule, MatListModule, MatIconModule],
  template: `
    <mat-tab-group mat-stretch-tabs animationDuration="0ms">
      @for (group of groupList; track group.kind) {
        <mat-tab [label]="group.kind + ' ' + group.symptomList.length">
          <mat-action-list>
            @for (symptom of group.symptomList; track symptom.id) {
              <button mat-list-item [disabled]="asked().has(symptom.id)" (click)="proto.ask({ id: symptom.id })">
                @if (asked().has(symptom.id)) { <mat-icon matListItemIcon>check</mat-icon> }
                <span matListItemTitle>{{ symptom.name }}</span>
              </button>
            }
          </mat-action-list>
        </mat-tab>
      }
    </mat-tab-group>
  `,
  styles: `
    :host { display: block; min-height: 0; }
    mat-tab-group { height: 100%; }
    mat-action-list { --mat-list-list-item-one-line-container-height: 40px; }
  `,
})
export class MovesB {
  readonly proto = inject(Proto)
  readonly groupList = MOVE_KIND_LIST.map(kind => ({ kind, symptomList: SYMPTOM_LIST.filter(symptom => symptom.kind === kind) }))
  readonly asked = computed(() => new Set(this.proto.askedIdList()))
}

@Component({
  selector: 'app-consult-b',
  imports: [NgTemplateOutlet, MatButtonModule, MatIconModule, MatTabsModule, PanelHeader, PatientCard, Transcript, MovesB, AilmentPick, TreatmentPick, ResultCard],
  template: `
    <app-panel-header title="Consultation" [subtitle]="bFull() ? 'Maya, 34 · visit 2' : 'Consultation room'">
      <div class="steps">
        @for (item of stepList; track item.step; let index = $index) {
          <span [class.on]="item.step === proto.step()">{{ index + 1 }}. {{ item.label }}</span>
        }
      </div>
    </app-panel-header>
    @if (bFull()) {
      <mat-tab-group class="body" mat-stretch-tabs animationDuration="0ms" [selectedIndex]="tab()" (selectedIndexChange)="tab.set($event)">
        <mat-tab label="Patient"><app-patient-card /></mat-tab>
        <mat-tab label="Transcript"><app-transcript look="lines" /></mat-tab>
        <mat-tab [label]="paneLabel()">
          <div class="pane">
            @if (proto.step() === 'talk') { <div class="last">{{ lastLine() }}</div> }
            <ng-container *ngTemplateOutlet="pane" />
          </div>
        </mat-tab>
      </mat-tab-group>
    } @else {
      <div class="body desk">
        <app-patient-card />
        <app-transcript look="lines" />
        <div class="pane"><ng-container *ngTemplateOutlet="pane" /></div>
      </div>
    }
    <ng-template #pane>
      @switch (proto.step()) {
        @case ('talk') { <app-moves-b /> }
        @case ('diagnose') { <app-ailment-pick /> }
        @case ('treat') { <app-treatment-pick /> }
        @case ('result') { <app-result-card /> }
      }
    </ng-template>
    <div class="footer">
      @if (proto.step() === 'talk') { <button mat-flat-button (click)="proto.step.set('diagnose'); tab.set(2)">Diagnose</button> }
      @if (proto.step() === 'diagnose') { <button mat-button (click)="proto.step.set('talk')">Back to Moves</button> }
      @if (proto.step() === 'treat') { <button mat-button (click)="proto.step.set('diagnose')">Change Diagnosis</button> }
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; height: 100%; min-height: 0; }
    .steps { display: flex; gap: 12px; font: var(--mat-sys-label-large); color: var(--mat-sys-on-surface-variant); }
    .steps .on { color: var(--mat-sys-primary); }
    .body { flex: 1; min-height: 0; }
    .desk { display: grid; grid-template-columns: minmax(200px, 1fr) minmax(280px, 2fr) minmax(280px, 1.6fr); border-top: 1px solid var(--mat-sys-outline-variant); }
    .desk > * { min-height: 0; border-right: 1px solid var(--mat-sys-outline-variant); }
    .desk > :last-child { border-right: 0; }
    .pane { display: flex; flex-direction: column; height: 100%; min-height: 0; }
    .pane > :not(.last) { flex: 1; min-height: 0; }
    .last { flex: none; padding: 8px 16px; background: var(--mat-sys-surface-container-high); font: var(--mat-sys-body-large); }
    .footer { display: flex; justify-content: flex-end; gap: 8px; padding: 8px 16px calc(8px + env(safe-area-inset-bottom)); border-top: 1px solid var(--mat-sys-outline-variant); }
    .footer:empty { display: none; }
    @media (max-width: 899.98px) { .steps { display: none; } }
  `,
})
export class ConsultB {
  readonly proto = inject(Proto)
  readonly bFull = computed(() => this.proto.bNarrow() || this.proto.bShort())
  readonly tab = signal(2)
  readonly stepList = [{ step: 'talk', label: 'Talk' }, { step: 'diagnose', label: 'Diagnose' }, { step: 'treat', label: 'Treat' }, { step: 'result', label: 'Outcome' }]
  readonly paneLabel = computed(() => ({ talk: 'Moves', diagnose: 'Diagnose', treat: 'Treat', result: 'Outcome' })[this.proto.step()])
  readonly lastLine = computed(() => `Maya: ${this.proto.transcript().filter(line => line.who === 'patient').at(-1)?.text ?? ''}`)
}

@Component({
  selector: 'app-panel-b',
  imports: [PanelHeader, BedBody, SetupBody, ConsultB],
  template: `
    @switch (proto.open()) {
      @case ('bed') { <app-panel-header title="Bed 2" subtitle="Garden" /><app-bed-body /> }
      @case ('setup') { <app-panel-header title="Teapot" subtitle="Laboratory" /><app-setup-body /> }
      @case ('consultation') { <app-consult-b /> }
    }
  `,
  styles: ':host { display: flex; flex-direction: column; height: 100%; min-height: 0; }',
})
export class PanelB {
  readonly proto = inject(Proto)
}

@Component({
  selector: 'app-variant-b',
  imports: [Hud],
  template: '<div class="scene"></div><app-hud layout="B" />',
  styles: ':host { position: absolute; inset: 0; }',
})
export class VariantB {
  readonly proto = inject(Proto)
  private readonly dialog = inject(MatDialog)
  private dialogRef: MatDialogRef<PanelB> | null = null

  constructor () {
    effect(() => {
      const open = this.proto.open()
      const bFull = this.proto.bNarrow() || this.proto.bShort()
      untracked(() => {
        this.dialogRef?.close()
        this.dialogRef = null
        if (['bed', 'setup', 'consultation'].includes(open)) {
          const bConsult = open === 'consultation'
          const size = bFull
            ? { width: '100vw', height: '100dvh', maxWidth: '100vw', maxHeight: '100dvh', panelClass: 'b-full' }
            : { width: bConsult ? 'min(1280px, 94vw)' : 'min(520px, 92vw)', height: bConsult ? 'min(860px, 90dvh)' : undefined, maxWidth: '94vw', maxHeight: '90dvh' }
          this.dialogRef = this.dialog.open(PanelB, { ...size, disableClose: true, autoFocus: false })
          // a click on the dimmed scene closes the panel; Esc is handled in one place, the app root
          this.dialogRef.backdropClick().subscribe(() => this.proto.open.set(''))
        }
      })
    })
  }
}
