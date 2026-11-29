// PROTOTYPE, throwaway (#17): the prototype's own bar, not part of any design: variant, what is open, last input, frames
import { Component, inject, signal } from '@angular/core'
import type { Open, Keys } from './proto'
import { Proto, VARIANT_NAME } from './proto'

@Component({
  selector: 'app-switcher',
  template: `
    @if (bFolded()) {
      <button class="pill" (click)="bFolded.set(false)" title="Show the prototype bar">{{ proto.variant() }} ▴</button>
    } @else {
      <div class="pill">
        <button (click)="proto.goToVariant({ step: -1 })" title="Previous variant ([)">◀</button>
        <span class="name">{{ proto.variant() }} <small>{{ variantName[proto.variant()] }}</small></span>
        <button (click)="proto.goToVariant({ step: 1 })" title="Next variant (])">▶</button>
        <span class="sep"></span>
        @for (item of openList; track item.open) {
          <button [class.on]="proto.open() === item.open" (click)="toggle({ open: item.open })">{{ item.label }}</button>
        }
        <span class="sep"></span>
        @for (item of keysList; track item.keys) {
          <button [class.on]="proto.keys() === item.keys" (click)="proto.keys.set(item.keys)" [title]="'Last input: ' + item.label">{{ item.label }}</button>
        }
        <span class="sep"></span>
        <button [class.on]="proto.bFrames" (click)="toggleFrames()" title="Every screen size at once">Frames</button>
        <button (click)="bFolded.set(true)" title="Fold the bar">▾</button>
      </div>
    }
  `,
  styles: `
    :host { position: fixed; left: 50%; bottom: calc(8px + env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 3000; max-width: calc(100vw - 16px); }
    .pill { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 4px; padding: 4px 8px; border: 2px solid #ffd200; border-radius: 22px; background: #111; color: #ffd200; font: 600 13px/1.2 system-ui, sans-serif; box-shadow: 0 4px 16px rgb(0 0 0 / 50%); }
    button { border: 0; border-radius: 12px; padding: 4px 8px; background: transparent; color: #ffd200; font: inherit; cursor: pointer; }
    button.on { background: #ffd200; color: #111; }
    .name small { font-weight: 400; opacity: 0.8; }
    .sep { width: 1px; height: 18px; background: #ffd20066; }
    @media (max-width: 599.98px) { .name small, .sep { display: none; } }
  `,
})
export class Switcher {
  readonly proto = inject(Proto)
  readonly variantName = VARIANT_NAME
  readonly bFolded = signal(innerWidth < 600)
  readonly openList: Array<{ open: Open, label: string }> = [
    { open: 'bed', label: 'Bed' },
    { open: 'setup', label: 'Setup' },
    { open: 'consultation', label: 'Consult' },
    { open: 'phone', label: 'Phone' },
  ]

  readonly keysList: Array<{ keys: Keys, label: string }> = [
    { keys: 'wasd', label: 'WASD' },
    { keys: 'arrows', label: '←↑→' },
    { keys: 'pointer', label: 'Tap' },
  ]

  toggle (_: { open: Open }): void {
    this.proto.open.set(this.proto.open() === _.open ? '' : _.open)
  }

  toggleFrames (): void {
    const url = new URL(location.href)
    url.searchParams.set('frames', this.proto.bFrames ? '0' : '1')
    location.assign(url)
  }
}
