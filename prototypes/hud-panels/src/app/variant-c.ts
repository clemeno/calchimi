// PROTOTYPE, throwaway (#17): C, bottom sheet. MatBottomSheet without a backdrop on every screen, the scene visible above;
// the Consultation is a mat-stepper (Talk, Diagnose, Treat, Outcome) with the Moves in three columns, an accordion on phones.
import { NgTemplateOutlet } from '@angular/common'
import { Component, computed, effect, inject, untracked } from '@angular/core'
import type { MatBottomSheetRef } from '@angular/material/bottom-sheet'
import { MatBottomSheet } from '@angular/material/bottom-sheet'
import { MatButtonModule } from '@angular/material/button'
import { MatExpansionModule } from '@angular/material/expansion'
import { MatIconModule } from '@angular/material/icon'
import { MatStepperModule } from '@angular/material/stepper'
import { MOVE_KIND_LIST, SYMPTOM_LIST } from './data'
import { AilmentPick, BedBody, PanelHeader, PatientCard, ResultCard, SetupBody, TreatmentPick, Transcript } from './bits'
import { Hud } from './hud'
import type { Step } from './proto'
import { Proto } from './proto'

const STEP_LIST: Step[] = ['talk', 'diagnose', 'treat', 'result']

@Component({
  selector: 'app-moves-c',
  imports: [NgTemplateOutlet, MatButtonModule, MatIconModule, MatExpansionModule],
  template: `
    @if (proto.bNarrow()) {
      <mat-accordion displayMode="flat">
        @for (group of groupList; track group.kind; let first = $first) {
          <mat-expansion-panel [expanded]="first">
            <mat-expansion-panel-header>{{ group.kind }} · {{ group.symptomList.length }}</mat-expansion-panel-header>
            <ng-container *ngTemplateOutlet="list; context: { $implicit: group.symptomList }" />
          </mat-expansion-panel>
        }
      </mat-accordion>
    } @else {
      @for (group of groupList; track group.kind) {
        <div class="column">
          <span class="label">{{ group.kind }} · {{ group.symptomList.length }}</span>
          <ng-container *ngTemplateOutlet="list; context: { $implicit: group.symptomList }" />
        </div>
      }
    }
    <ng-template #list let-symptomList>
      <div class="list">
        @for (symptom of symptomList; track symptom.id) {
          <button mat-button class="move" [disabled]="asked().has(symptom.id)" (click)="proto.ask({ id: symptom.id })">
            <mat-icon>{{ asked().has(symptom.id) ? 'check' : 'chevron_right' }}</mat-icon>{{ symptom.name }}
          </button>
        }
      </div>
    </ng-template>
  `,
  styles: `
    :host { display: flex; gap: 8px; min-height: 0; overflow-y: auto; }
    .column { flex: 1; display: flex; flex-direction: column; min-height: 0; min-width: 0; }
    .column .list { overflow-y: auto; }
    .label { font: var(--mat-sys-label-large); color: var(--mat-sys-on-surface-variant); padding: 4px 8px; }
    .list { display: flex; flex-direction: column; }
    .move { justify-content: flex-start; --mat-button-text-container-height: 32px; }
    .move mat-icon { font-size: 18px; width: 18px; height: 18px; }
    mat-accordion { flex: 1; }
  `,
})
export class MovesC {
  readonly proto = inject(Proto)
  readonly groupList = MOVE_KIND_LIST.map(kind => ({ kind, symptomList: SYMPTOM_LIST.filter(symptom => symptom.kind === kind) }))
  readonly asked = computed(() => new Set(this.proto.askedIdList()))
}

@Component({
  selector: 'app-consult-c',
  imports: [MatButtonModule, MatIconModule, MatStepperModule, PatientCard, Transcript, MovesC, AilmentPick, TreatmentPick, ResultCard],
  template: `
    <div class="top">
      <app-patient-card compact />
      <button mat-icon-button aria-label="Close (Esc)" (click)="proto.open.set('')"><mat-icon>close</mat-icon></button>
    </div>
    <mat-stepper linear [selectedIndex]="index()" (selectedIndexChange)="proto.step.set(stepList[$event])" animationDuration="0ms" [labelPosition]="proto.bNarrow() ? 'bottom' : 'end'">
      <mat-step label="Talk" [completed]="true">
        <div class="talk">
          <app-transcript look="lines" />
          <app-moves-c />
        </div>
      </mat-step>
      <mat-step label="Diagnose" [completed]="proto.diagnosisId() !== ''"><app-ailment-pick /></mat-step>
      <mat-step label="Treat" [completed]="proto.treatmentId() !== ''"><app-treatment-pick /></mat-step>
      <mat-step label="Outcome"><app-result-card /></mat-step>
    </mat-stepper>
  `,
  styles: `
    :host { display: flex; flex-direction: column; height: 100%; min-height: 0; }
    .top { display: flex; align-items: center; padding-right: 8px; }
    app-patient-card { flex: 1; }
    mat-stepper { flex: 1; min-height: 0; display: flex; flex-direction: column; background: transparent; }
    .talk { display: grid; grid-template-columns: minmax(260px, 1fr) minmax(420px, 1.6fr); gap: 8px; height: 100%; min-height: 0; }
    .talk > * { min-height: 0; }
    app-ailment-pick, app-treatment-pick, app-result-card { height: 100%; min-height: 0; }
    @media (max-width: 899.98px) {
      .talk { display: flex; flex-direction: column; }
      app-transcript { flex: none; max-height: 22dvh; }
      app-moves-c { flex: 1; }
    }
  `,
})
export class ConsultC {
  readonly proto = inject(Proto)
  readonly stepList = STEP_LIST
  readonly index = computed(() => STEP_LIST.indexOf(this.proto.step()))
}

@Component({
  selector: 'app-panel-c',
  imports: [PanelHeader, BedBody, SetupBody, ConsultC],
  template: `
    @switch (proto.open()) {
      @case ('bed') { <app-panel-header title="Bed 2" subtitle="Garden" /><app-bed-body /> }
      @case ('setup') { <app-panel-header title="Teapot" subtitle="Laboratory" /><app-setup-body /> }
      @case ('consultation') { <app-consult-c /> }
    }
  `,
  styles: ':host { display: flex; flex-direction: column; height: 100%; min-height: 0; }',
})
export class PanelC {
  readonly proto = inject(Proto)
}

@Component({
  selector: 'app-variant-c',
  imports: [Hud],
  template: '<div class="scene" [class.lift]="bPanel()" [class.lift-tall]="proto.open() === \'consultation\'"></div><app-hud layout="C" />',
  styles: ':host { position: absolute; inset: 0; }',
})
export class VariantC {
  readonly proto = inject(Proto)
  readonly bPanel = computed(() => ['bed', 'setup', 'consultation'].includes(this.proto.open()))
  private readonly sheet = inject(MatBottomSheet)
  private sheetRef: MatBottomSheetRef | null = null

  constructor () {
    effect(() => {
      const open = this.proto.open()
      untracked(() => {
        this.sheetRef?.dismiss()
        this.sheetRef = ['bed', 'setup', 'consultation'].includes(open)
          ? this.sheet.open(PanelC, { hasBackdrop: false, disableClose: true, panelClass: ['c-sheet', `c-sheet-${open}`], autoFocus: false })
          : null
      })
    })
  }
}
