// PROTOTYPE, throwaway (#17): content shared by every variant; only where it sits and how it is laid out differs
import { afterRenderEffect, booleanAttribute, Component, computed, ElementRef, inject, input, signal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatButtonToggleModule } from '@angular/material/button-toggle'
import { MatDividerModule } from '@angular/material/divider'
import { MatIconModule } from '@angular/material/icon'
import { MatListModule } from '@angular/material/list'
import { MatSliderModule } from '@angular/material/slider'
import { AILMENT_LIST, BED, NOT_ADVICE, PATIENT, REMEDY_IN_STOCK_LIST, SETUP, TECHNIQUE_LIST } from './data'
import { GET_AILMENT_NAME, GET_TREATMENT_AILMENT_ID_LIST, Proto } from './proto'

const KIND_ICON = { Ask: 'help', Examine: 'stethoscope', Talk: 'forum', note: 'edit_note' }

@Component({
  selector: 'app-panel-header',
  imports: [MatButtonModule, MatIconModule],
  template: `
    <div class="title">
      <span class="name">{{ title() }}</span>
      @if (subtitle()) { <span class="sub">{{ subtitle() }}</span> }
    </div>
    <ng-content />
    <button mat-icon-button aria-label="Close (Esc)" title="Close (Esc)" (click)="proto.open.set('')"><mat-icon>close</mat-icon></button>
  `,
  styles: `
    :host { display: flex; align-items: center; gap: 8px; padding: 8px 8px 8px 16px; }
    .title { flex: 1; display: flex; flex-direction: column; min-width: 0; }
    .name { font: var(--mat-sys-title-large); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .sub { font: var(--mat-sys-body-small); color: var(--mat-sys-on-surface-variant); }
  `,
})
export class PanelHeader {
  readonly proto = inject(Proto)
  readonly title = input('')
  readonly subtitle = input('')
}

@Component({
  selector: 'app-transcript',
  imports: [MatIconModule],
  template: `
    @for (line of proto.transcript(); track $index) {
      <div class="line" [class]="line.who" [class.no]="line.bNo" [class.note]="line.kind === 'note'">
        @if (line.kind) { <mat-icon class="kind" [title]="line.kind">{{ kindIcon[line.kind] }}</mat-icon> }
        <span>{{ line.text }}</span>
      </div>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 6px; overflow-y: auto; padding: 12px 16px; }
    .line { display: flex; gap: 6px; align-items: flex-start; font: var(--mat-sys-body-large); }
    .kind { font-size: 18px; width: 18px; height: 18px; margin-top: 3px; color: var(--mat-sys-primary); }
    .no { color: var(--mat-sys-on-surface-variant); }
    :host(.bubbles) .line { max-width: 85%; padding: 8px 12px; border-radius: 18px; }
    :host(.bubbles) .patient { align-self: flex-start; background: var(--mat-sys-surface-container-high); border-bottom-left-radius: 4px; }
    :host(.bubbles) .pc { align-self: flex-end; background: var(--mat-sys-primary-container); color: var(--mat-sys-on-primary-container); border-bottom-right-radius: 4px; }
    :host(.bubbles) .note { align-self: center; background: var(--mat-sys-tertiary-container); }
    :host(.lines) .pc { color: var(--mat-sys-primary); font-weight: 500; }
    :host(.lines) .patient { padding-left: 24px; }
  `,
  host: { '[class]': 'look()' },
})
export class Transcript {
  readonly proto = inject(Proto)
  readonly look = input<'bubbles' | 'lines'>('lines')
  readonly kindIcon = KIND_ICON
  private readonly host = inject(ElementRef<HTMLElement>)

  constructor () {
    // keep the newest line in view
    afterRenderEffect(() => {
      this.proto.transcript()
      this.host.nativeElement.scrollTop = this.host.nativeElement.scrollHeight
    })
  }
}

@Component({
  selector: 'app-patient-card',
  imports: [MatIconModule, MatButtonModule],
  template: `
    <div class="who">
      <div class="avatar">{{ patient.name[0] }}</div>
      <div class="id">
        <span class="name">{{ patient.name }}, {{ patient.age }}</span>
        <span class="sub">Appointment 11:00 · visit {{ patient.visit }}</span>
      </div>
      @if (compact()) {
        <button mat-icon-button [attr.aria-label]="bPast() ? 'Hide past visits' : 'Show past visits'" (click)="bPast.set(!bPast())"><mat-icon>{{ bPast() ? 'expand_less' : 'history' }}</mat-icon></button>
      }
    </div>
    @if (!compact() || bPast()) {
      <div class="past">
        <span class="label">Past visits</span>
        @for (visit of patient.pastVisitList; track visit.date) {
          <div class="visit"><span>{{ visit.date }}</span><span>{{ visit.ailment }}</span><span>{{ visit.treatment }}</span><span class="outcome">{{ visit.outcome }}</span></div>
        }
      </div>
    }
  `,
  styles: `
    :host { display: block; padding: 8px 16px; }
    .who { display: flex; align-items: center; gap: 12px; }
    .avatar { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: #d97a3a; color: white; font: var(--mat-sys-title-medium); flex: none; }
    .id { flex: 1; display: flex; flex-direction: column; }
    .name { font: var(--mat-sys-title-medium); }
    .sub, .label { font: var(--mat-sys-body-small); color: var(--mat-sys-on-surface-variant); }
    .past { margin-top: 8px; display: flex; flex-direction: column; gap: 4px; }
    .visit { display: flex; flex-wrap: wrap; gap: 4px 12px; font: var(--mat-sys-body-medium); }
    .outcome { color: var(--mat-sys-tertiary); }
  `,
})
export class PatientCard {
  readonly compact = input(false, { transform: booleanAttribute })
  readonly bPast = signal(false)
  readonly patient = PATIENT
}

@Component({
  selector: 'app-result-card',
  imports: [MatButtonModule, MatIconModule],
  template: `
    <div class="head" [class]="proto.treatmentId() === 'later' ? 'Later' : proto.outcome()">
      @if (proto.treatmentId() === 'later') {
        <span class="outcome">Come back later</span>
      } @else {
        <span class="outcome">{{ proto.outcome() }}</span>
        <span class="coins">+{{ proto.coinsEarned() }} Coins</span>
      }
    </div>
    <dl>
      <dt>It was</dt><dd>{{ proto.trueAilment.name }} ({{ proto.trueAilment.speciality }})</dd>
      <dt>Diagnosis</dt><dd>{{ diagnosisName() }} @if (bRightDiagnosis()) { <mat-icon>check</mat-icon> } @else { <mat-icon>close</mat-icon> }</dd>
      @if (proto.treatmentId() !== 'later') { <dt>Treatment</dt><dd>{{ proto.treatmentName() }}</dd> }
    </dl>
    @for (line of proto.changeList(); track line) { <div class="change">{{ line }}</div> }
    <div class="back">{{ backLine() }}</div>
    <button mat-flat-button (click)="proto.finish()">Done</button>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 8px; padding: 16px; }
    .head { display: flex; align-items: baseline; justify-content: space-between; padding: 12px 16px; border-radius: 12px; }
    .Right { background: #c8f0cf; } .Partial { background: #fbe7b0; } .Wrong { background: #f8c9c4; } .Later { background: var(--mat-sys-surface-container-high); }
    .outcome { font: var(--mat-sys-headline-small); }
    .coins { font: var(--mat-sys-title-medium); }
    dl { display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; margin: 0; }
    dt { color: var(--mat-sys-on-surface-variant); }
    dd { margin: 0; display: flex; align-items: center; gap: 4px; }
    dd mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .change { font: var(--mat-sys-body-medium); }
    .back { font: var(--mat-sys-title-small); }
    button { align-self: flex-end; }
  `,
})
export class ResultCard {
  readonly proto = inject(Proto)
  readonly diagnosisName = computed(() => GET_AILMENT_NAME({ id: this.proto.diagnosisId() }))
  readonly bRightDiagnosis = computed(() => this.proto.diagnosisId() === this.proto.trueAilment.id)
  readonly backLine = computed(() => this.proto.outcome() === 'Right' && this.proto.treatmentId() !== 'later' ? 'Won\'t need to come back' : `Back on ${PATIENT.backOn}`)
}

@Component({
  selector: 'app-ailment-pick',
  imports: [MatButtonModule],
  template: `
    @for (group of groupList; track group.name) {
      <div class="group">
        <span class="label">{{ group.name }}</span>
        <div class="list">
          @for (ailment of group.ailmentList; track ailment.id) {
            <button mat-stroked-button [class.chosen]="proto.diagnosisId() === ailment.id" (click)="proto.diagnose({ id: ailment.id })">{{ ailment.name }}</button>
          }
        </div>
      </div>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 12px; padding: 12px 16px; overflow-y: auto; }
    .label { font: var(--mat-sys-label-large); color: var(--mat-sys-on-surface-variant); }
    .list { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 6px; }
    .chosen { background: var(--mat-sys-secondary-container); }
  `,
})
export class AilmentPick {
  readonly proto = inject(Proto)
  readonly groupList = (['Medicine', 'Psychology'] as const).map(name => ({ name, ailmentList: AILMENT_LIST.filter(ailment => ailment.speciality === name) }))
}

@Component({
  selector: 'app-treatment-pick',
  imports: [MatButtonModule, MatListModule, MatDividerModule],
  template: `
    <span class="label">Remedies in Stock @if (proto.diagnosisId()) { · for {{ diagnosisName() }} first }</span>
    <mat-action-list>
      @for (remedy of remedyList(); track remedy.id) {
        <button mat-list-item (click)="proto.treat({ id: remedy.id })">
          <span matListItemTitle>{{ remedy.name }} ×{{ remedy.count }}</span>
          <span matListItemLine>Traditionally used for: {{ remedy.uses }}</span>
          <span matListItemLine class="caution">{{ remedy.cautions }}</span>
        </button>
      }
    </mat-action-list>
    <mat-divider />
    <span class="label">Techniques</span>
    <mat-action-list>
      @for (technique of techniqueList; track technique.id) {
        <button mat-list-item (click)="proto.treat({ id: technique.id })">
          <span matListItemTitle>{{ technique.name }}</span>
          <span matListItemLine>Can help with: {{ technique.helps }}</span>
        </button>
      }
    </mat-action-list>
    <button mat-stroked-button class="later" (click)="proto.treat({ id: 'later' })">Come back later</button>
    <p class="note">{{ notAdvice }}</p>
  `,
  styles: `
    :host { display: flex; flex-direction: column; overflow-y: auto; padding: 8px 0; }
    .label { font: var(--mat-sys-label-large); color: var(--mat-sys-on-surface-variant); padding: 8px 16px 0; }
    .caution { color: var(--mat-sys-error) !important; }
    .later { margin: 8px 16px; align-self: flex-start; }
    .note { font: var(--mat-sys-body-small); color: var(--mat-sys-on-surface-variant); padding: 0 16px; }
  `,
})
export class TreatmentPick {
  readonly proto = inject(Proto)
  readonly notAdvice = NOT_ADVICE
  readonly diagnosisName = computed(() => GET_AILMENT_NAME({ id: this.proto.diagnosisId() }))
  readonly remedyList = computed(() => {
    const diagnosisId = this.proto.diagnosisId()
    const rowList = REMEDY_IN_STOCK_LIST.map(remedy => ({
      id: remedy.id,
      name: remedy.name,
      count: remedy.count,
      bFor: GET_TREATMENT_AILMENT_ID_LIST({ id: remedy.id }).includes(diagnosisId),
      uses: remedy.useList.map(use => `${use.ailmentIdList.map(id => GET_AILMENT_NAME({ id })).join(', ')} (${use.how})`).join('; '),
      cautions: [`Not under ${remedy.minAge}`, ...remedy.cautionList].join('; '),
    }))
    return [...rowList.filter(row => row.bFor), ...rowList.filter(row => !row.bFor)]
  })

  readonly techniqueList = TECHNIQUE_LIST.map(technique => ({ ...technique, helps: technique.ailmentIdList.map(id => GET_AILMENT_NAME({ id })).join(', ') }))
}

@Component({
  selector: 'app-bed-body',
  imports: [MatButtonModule, MatIconModule],
  template: `
    <div class="plant"><mat-icon>local_florist</mat-icon><div><b>{{ bed.plant }}</b><br>{{ bed.state }}</div></div>
    <p>Gives {{ bed.gives }}. {{ bed.regrows }} after harvest.</p>
    <div class="actions">
      <button mat-stroked-button>Pull up</button>
      <button mat-flat-button>Harvest</button>
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 8px; padding: 8px 16px 16px; }
    .plant { display: flex; gap: 12px; align-items: center; font: var(--mat-sys-body-large); }
    .plant mat-icon { color: #c9a400; transform: scale(1.4); }
    .actions { display: flex; gap: 8px; justify-content: flex-end; }
  `,
})
export class BedBody {
  readonly bed = BED
}

@Component({
  selector: 'app-setup-body',
  imports: [MatButtonModule, MatButtonToggleModule, MatSliderModule],
  template: `
    <span class="label">{{ setup.process }} · {{ setup.duration }} · up to {{ setup.capacity }} per Batch</span>
    <mat-button-toggle-group vertical [value]="inputIndex()" (change)="inputIndex.set($event.value)" aria-label="Resource">
      @for (input of setup.inputList; track input.name; let index = $index) {
        <mat-button-toggle [value]="index">{{ input.name }} ×{{ input.count }} → {{ input.makes }}</mat-button-toggle>
      }
    </mat-button-toggle-group>
    <span class="label">Quantity: {{ quantity() }}</span>
    <mat-slider min="1" [max]="maxQuantity()" step="1" discrete [disabled]="maxQuantity() < 2">
      <input matSliderThumb [value]="quantity()" (valueChange)="quantity.set($event)" aria-label="Quantity">
    </mat-slider>
    <div class="actions"><button mat-flat-button>Start Batch: ready at 11:10</button></div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 8px; padding: 8px 16px 16px; }
    .label { font: var(--mat-sys-label-large); color: var(--mat-sys-on-surface-variant); }
    mat-button-toggle-group { width: 100%; }
    mat-slider { width: 100%; }
    .actions { display: flex; justify-content: flex-end; }
  `,
})
export class SetupBody {
  readonly setup = SETUP
  readonly inputIndex = signal(0)
  readonly quantity = signal(1)
  readonly maxQuantity = computed(() => Math.min(SETUP.capacity, SETUP.inputList[this.inputIndex()].count))
}
