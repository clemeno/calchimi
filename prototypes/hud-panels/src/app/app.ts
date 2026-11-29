// PROTOTYPE, throwaway (#17): "How do the HUD and panels fit every screen?"
// Three variants on ?variant= (A side sheet, B dialog, C bottom sheet), each with its HUD placement, object panels,
// Consultation layout and Smartphone placement. ?open= bed | setup | consultation | phone, ?app= a Smartphone screen,
// ?keys= wasd | arrows | pointer, ?frames=1 shows six screen sizes at once. Keys: [ ] variant, WASD / arrows set the
// prompt's key, F / Enter open the Consultation, Esc, Q / ! the Smartphone, E / \ its Back (#9, #10).
import { Component, inject } from '@angular/core'
import { MatIconRegistry } from '@angular/material/icon'
import { Frames } from './frames'
import { Phone } from './phone'
import type { Screen } from './proto'
import { Proto } from './proto'
import { Switcher } from './switcher'
import { VariantA } from './variant-a'
import { VariantB } from './variant-b'
import { VariantC } from './variant-c'

const MOVE_CODE_LIST = ['KeyW', 'KeyA', 'KeyS', 'KeyD']
const ARROW_CODE_LIST = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']
const APP_SCREEN_LIST: Screen[] = ['drawer', 'stock', 'shop', 'agenda', 'trash', 'settings', 'career']

@Component({
  selector: 'app-root',
  imports: [VariantA, VariantB, VariantC, Phone, Switcher, Frames],
  template: `
    @if (proto.bFrames) {
      <app-frames />
    } @else {
      @switch (proto.variant()) {
        @case ('A') { <app-variant-a /> }
        @case ('B') { <app-variant-b /> }
        @case ('C') { <app-variant-c /> }
      }
      @if (proto.open() === 'phone') { <app-phone /> }
    }
    @if (proto.bBar) { <app-switcher /> }
  `,
  host: { '(document:keydown)': 'onKey($event)', '(document:pointerdown)': 'onPointer($event)' },
})
export class App {
  readonly proto = inject(Proto)

  constructor () {
    inject(MatIconRegistry).setDefaultFontSetClass('material-symbols-outlined')
  }

  onPointer (event: PointerEvent): void {
    if ((event.target as HTMLElement).closest('app-switcher') === null) {
      this.proto.keys.set('pointer')
    }
  }

  onKey (event: KeyboardEvent): void {
    const target = event.target as HTMLElement
    const bField = target.closest('input, textarea, [contenteditable]') !== null
    const bControl = target.closest('button, a, select, [role="tab"], mat-slider') !== null
    const open = this.proto.open()
    const screen = this.proto.screen()
    const code = event.code
    if (!bField) {
      if (code === 'BracketLeft' || code === 'BracketRight') {
        this.proto.goToVariant({ step: code === 'BracketLeft' ? -1 : 1 })
      } else if (open !== 'phone' && MOVE_CODE_LIST.includes(code)) {
        this.proto.keys.set('wasd')
      } else if (open !== 'phone' && ARROW_CODE_LIST.includes(code)) {
        this.proto.keys.set('arrows')
      } else if (open === '' && (code === 'KeyF' || ((code === 'Enter' || code === 'NumpadEnter') && !bControl))) {
        this.proto.open.set('consultation')
      } else if (code === 'Escape') {
        // #10: in the phone, apps go home and home locks; else close a panel; else bring out the phone on Settings
        if (open === 'phone') {
          this.proto.screen.set(screen === 'home' ? 'locked' : 'home')
        } else if (open !== '') {
          this.proto.open.set('')
        } else {
          this.proto.holdPhone({ screen: 'settings' })
        }
      } else if (code === 'KeyQ' || code === 'Slash') {
        if (open === 'phone') {
          this.proto.open.set('')
        } else {
          this.proto.holdPhone({ screen: 'home' })
        }
      } else if (open === 'phone' && (code === 'KeyE' || code === 'Backslash' || code === 'NumpadMultiply')) {
        if (APP_SCREEN_LIST.includes(screen)) {
          this.proto.screen.set('home')
        } else if (screen === 'home') {
          this.proto.screen.set('locked')
        } else {
          this.proto.open.set('')
        }
      }
    }
  }
}
