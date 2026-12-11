import { Component, computed, inject } from '@angular/core'
import { MatProgressBarModule } from '@angular/material/progress-bar'
import { GET_OBJECT_ENTRY_LIST, IS_SET } from 'cme-utils'
import { MAX_REPUTATION } from './game/consultation'
import { GET_KNOWLEDGE_STANDING, SPECIALITY_NAME } from './game/knowledge'
import { Game } from './game.service'

// the Smartphone's Career: each Speciality's Rank title, its Knowledge with a bar to the next unlock, and its Reputation with a bar, none for Alchemy;
// the bar runs from the last step reached (spec #19, Knowledge, unlocks and Rank titles)
@Component({
  selector: 'app-career-app',
  imports: [MatProgressBarModule],
  template: `
    <h2>Career</h2>
    @for (line of lineList(); track line.speciality) {
      <section>
        <h3>{{ line.name }}<small>{{ line.rank }}</small></h3>
        <div class="row"><span>Knowledge {{ line.knowledge }}</span><small>{{ line.next }}</small></div>
        <mat-progress-bar mode="determinate" [value]="line.knowledgePercent" [attr.aria-label]="line.name + ' Knowledge'" />
        @if (line.reputation !== null) {
          <div class="row"><span>Reputation {{ line.reputation }}</span><small>of {{ maxReputation }}</small></div>
          <mat-progress-bar mode="determinate" [value]="line.reputation * 100 / maxReputation" [attr.aria-label]="line.name + ' Reputation'" />
        }
      </section>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; padding-bottom: 12px; }
    h2 { font: var(--mat-sys-title-large); margin: 8px 16px; }
    section { display: flex; flex-direction: column; gap: 6px; padding: 8px 16px 12px; }
    h3 { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; margin: 0; font: var(--mat-sys-title-medium); }
    .row { display: flex; justify-content: space-between; gap: 8px; font: var(--mat-sys-body-medium); }
    small { color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-small); }
  `,
})
export class CareerApp {
  private readonly game = inject(Game)
  protected readonly maxReputation = MAX_REPUTATION
  protected readonly lineList = computed(() => {
    const state = this.game.state()
    return GET_OBJECT_ENTRY_LIST(state.knowledge).map(([speciality, knowledge]) => {
      const { rankTitle, lastStep, nextStep } = GET_KNOWLEDGE_STANDING({ speciality, knowledge })

      return {
        speciality,
        name: SPECIALITY_NAME[speciality],
        rank: rankTitle,
        knowledge,
        next: IS_SET(nextStep) ? `Next unlock at Knowledge ${nextStep}` : 'Everything unlocked',
        knowledgePercent: IS_SET(nextStep) ? (knowledge - lastStep) * 100 / (nextStep - lastStep) : 100,
        reputation: speciality === 'alchemy' ? null : state.reputation[speciality],
      }
    })
  })
}
