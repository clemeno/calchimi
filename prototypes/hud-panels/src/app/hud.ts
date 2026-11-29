// PROTOTYPE, throwaway (#17): the HUD is Coins, the "[F] …" prompt and the Smartphone button; each variant places them
import { Component, computed, inject, input } from '@angular/core'
import { MatBadgeModule } from '@angular/material/badge'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { COINS } from './data'
import type { Variant } from './proto'
import { Proto } from './proto'

@Component({
  selector: 'app-hud',
  imports: [MatButtonModule, MatIconModule, MatBadgeModule],
  template: `
    <div class="coins" title="Coins"><mat-icon>toll</mat-icon>{{ coins }}</div>
    @if (proto.open() === '') {
      <button class="prompt" (click)="proto.open.set('consultation')">
        @if (keyLabel()) { <kbd>{{ keyLabel() }}</kbd> } @else { <mat-icon>touch_app</mat-icon> }
        <span>Maya <small>Patient</small></span>
      </button>
    }
    <button mat-fab class="phone" aria-label="Smartphone (Q)" title="Smartphone (Q)" [matBadge]="proto.unreadCount()" [matBadgeHidden]="proto.unreadCount() === 0" matBadgeColor="warn"
      (click)="proto.open() === 'phone' ? proto.open.set('') : proto.holdPhone({ screen: 'home' })">
      <mat-icon>smartphone</mat-icon>
    </button>
  `,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; --pad: 16px; }
    :host > * { pointer-events: auto; position: absolute; }
    .coins { display: flex; align-items: center; gap: 6px; padding: 6px 14px 6px 10px; border-radius: 999px; background: rgb(0 0 0 / 55%); color: white; font: var(--mat-sys-title-medium); }
    .coins mat-icon { color: #ffd54a; }
    .prompt { display: flex; align-items: center; gap: 10px; padding: 8px 16px 8px 8px; border: 0; border-radius: 999px; background: rgb(0 0 0 / 62%); color: white; font: var(--mat-sys-title-medium); cursor: pointer; left: 50%; transform: translateX(-50%); white-space: nowrap; }
    .prompt small { opacity: 0.7; font: var(--mat-sys-body-small); margin-left: 4px; }
    kbd { min-width: 28px; padding: 2px 8px; border-radius: 6px; background: white; color: black; font: 600 15px/24px Roboto, sans-serif; text-align: center; box-shadow: 0 2px 0 #999; }
    .phone { z-index: 2; }

    /* A: corners. Coins top-left, the Smartphone bottom-right, the prompt under the PC */
    :host(.A) .coins { top: calc(var(--pad) + env(safe-area-inset-top)); left: calc(var(--pad) + env(safe-area-inset-left)); }
    :host(.A) .phone { bottom: calc(var(--pad) + env(safe-area-inset-bottom)); right: calc(var(--pad) + env(safe-area-inset-right)); }
    :host(.A) .prompt { bottom: calc(22% + env(safe-area-inset-bottom)); }

    /* B: one cluster top-right, the prompt under the PC */
    :host(.B) .coins { top: calc(var(--pad) + 8px + env(safe-area-inset-top)); right: calc(var(--pad) + 72px + env(safe-area-inset-right)); }
    :host(.B) .phone { top: calc(var(--pad) + env(safe-area-inset-top)); right: calc(var(--pad) + env(safe-area-inset-right)); }
    :host(.B) .prompt { bottom: calc(22% + env(safe-area-inset-bottom)); }

    /* C: a belt strip at the bottom edge, everything in thumb reach */
    :host(.C) .coins { bottom: calc(var(--pad) + 8px + env(safe-area-inset-bottom)); left: calc(var(--pad) + env(safe-area-inset-left)); }
    :host(.C) .phone { bottom: calc(var(--pad) + env(safe-area-inset-bottom)); right: calc(var(--pad) + env(safe-area-inset-right)); }
    :host(.C) .prompt { bottom: calc(var(--pad) + 8px + env(safe-area-inset-bottom)); }
  `,
  host: { '[class]': 'layout()' },
})
export class Hud {
  readonly proto = inject(Proto)
  readonly layout = input<Variant>('A')
  readonly coins = COINS
  // the key that matches the movement keys last used; none after a tap or a click (#9)
  readonly keyLabel = computed(() => ({ wasd: 'F', arrows: 'Enter', pointer: '' })[this.proto.keys()])
}
