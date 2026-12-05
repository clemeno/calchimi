import { Component, computed, inject, input } from '@angular/core'
import { Game } from './game.service'

// a waiting Patient's panel: the header names them, and this shows their age; #32 turns it into the Consultation
@Component({
  selector: 'app-patient-panel',
  template: `
    @if (patient(); as patient) {
      <p>{{ patient.age }} years old</p>
    }
  `,
  styles: `
    :host { display: block; }
    p { margin: 8px 16px 16px; font: var(--mat-sys-body-large); }
  `,
})
export class PatientPanel {
  readonly patientId = input.required<string>()
  private readonly game = inject(Game)
  protected readonly patient = computed(() => this.game.state().patientList.find(patient => patient.id === this.patientId()))
}
