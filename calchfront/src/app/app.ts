import { BreakpointObserver } from '@angular/cdk/layout'
import { afterRenderEffect, Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import type { MatBottomSheetRef } from '@angular/material/bottom-sheet'
import { MatBottomSheet } from '@angular/material/bottom-sheet'
import { MatBadgeModule } from '@angular/material/badge'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { MatSidenavContainer, MatSidenavModule } from '@angular/material/sidenav'
import { IS_SET } from 'cme-utils'
import { map } from 'rxjs'
import type { PhoneScreen } from './game.service'
import { Game, SLEEP_FADE_MS } from './game.service'
import type { PanelSheetData } from './panel'
import { GET_TARGET_NAME, Panel } from './panel'
import type { ScreenClass } from './phone'
import { Phone } from './phone'
import { MOVE_CODE_LIST, SceneView } from './scene-view'

// a focused text or number field keeps every game key (spec #19, Ignored keys)
const TEXT_FIELD_SELECTOR = 'input:not([type]), input[type=text], input[type=search], input[type=number], textarea'
// Enter on a focused control acts on the control
const CONTROL_SELECTOR = 'button, a[href], input, select, textarea, [contenteditable], [role=button]'
// Select opens the faced object's panel, or presses the focused button in the Smartphone; Toggle and Back are the Smartphone's, for each hand (spec #19)
const SELECT_CODE_LIST = ['KeyF', 'Enter', 'NumpadEnter']
const TOGGLE_CODE_LIST = ['KeyQ', 'Slash']
const BACK_CODE_LIST = ['KeyE', 'Backslash', 'NumpadMultiply']
// in the Smartphone, these movement keys move the focus back, the others forward
const FOCUS_BACK_CODE_LIST = ['KeyW', 'KeyA', 'ArrowUp', 'ArrowLeft']
// where Esc and Back take the held Smartphone from each screen; from an app, both go home (spec #19, Smartphone behavior)
const ESCAPE_SCREEN: Partial<Record<PhoneScreen, PhoneScreen>> = { locked: 'home', home: 'locked' }
const BACK_SCREEN: Partial<Record<PhoneScreen, PhoneScreen>> = { locked: 'holstered', home: 'locked' }
// narrow under 600 px wide, short under 480 px high, wide otherwise
const NARROW_QUERY = '(max-width: 599.98px)'
const SHORT_QUERY = '(max-height: 479.98px)'

// the movement keys used last, WASD / ZQSD on the left hand or the arrows on the right, or a click or a tap
type Hand = 'left' | 'right' | 'pointer'

function SCREEN_CLASS (_: { bNarrow: boolean, bShort: boolean }): ScreenClass {
  return _.bNarrow ? 'narrow' : _.bShort ? 'short' : 'wide'
}

@Component({
  imports: [MatBadgeModule, MatButtonModule, MatIconModule, MatSidenavModule, Panel, Phone, SceneView],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
  host: {
    '(document:keydown)': 'onKeyDown($event)',
    '(document:keyup)': 'onKeyUp($event)',
    '(document:pointerdown)': 'hand.set("pointer")',
    '(window:blur)': 'onBlur()',
  },
})
export class App {
  protected readonly game = inject(Game)
  protected readonly sleepFadeMs = SLEEP_FADE_MS
  private readonly sceneView = viewChild.required(SceneView)
  private readonly phone = viewChild(Phone)
  private readonly sheet = inject(MatBottomSheet)
  private sheetRef: MatBottomSheetRef<Panel> | null = null
  protected readonly hand = signal<Hand>(matchMedia('(pointer: coarse)').matches ? 'pointer' : 'left')
  // what each physical key types on this keyboard layout, where the browser tells
  private readonly layoutMap = signal<ReadonlyMap<string, string>>(new Map())
  protected readonly screenClass = toSignal(
    inject(BreakpointObserver).observe([NARROW_QUERY, SHORT_QUERY]).pipe(map(state => SCREEN_CLASS({ bNarrow: state.breakpoints[NARROW_QUERY] ?? false, bShort: state.breakpoints[SHORT_QUERY] ?? false }))),
    { initialValue: SCREEN_CLASS({ bNarrow: matchMedia(NARROW_QUERY).matches, bShort: matchMedia(SHORT_QUERY).matches }) }
  )

  // wide and short screens show the panel in the side sheet; narrow ones in a bottom sheet
  protected readonly bSide = computed(() => IS_SET(this.game.panelTarget()) && this.screenClass() !== 'narrow')
  // the Consultation's side sheet is wider
  protected readonly bConsultation = computed(() => this.game.panelTarget()?.kind === 'patient')
  private readonly sidenavContainer = viewChild.required(MatSidenavContainer)
  private readonly bSheet = computed(() => IS_SET(this.game.panelTarget()) && this.screenClass() === 'narrow')
  protected readonly sheetHeight = signal(0)
  // "[F] Peppermint bed": hidden while a panel is open
  protected readonly prompt = computed(() => {
    const target = this.game.facingTarget()
    const hand = this.hand()
    const key = hand === 'pointer' ? '' : hand === 'right' ? 'Enter' : this.keyLabel('KeyF')
    const bShown = IS_SET(target) && !IS_SET(this.game.panelTarget()) && this.game.phoneScreen() === 'holstered'
    return bShown ? { key, name: GET_TARGET_NAME({ state: this.game.state(), target }) } : null
  })

  constructor () {
    this.readLayoutMap().catch((error: unknown) => { console.warn('the keyboard layout is unknown: the key labels stay QWERTY', error) })
    // the wall calendar has no panel: reaching it, or F or Enter facing it, brings out the Smartphone on the Agenda; first, so the sheet never opens for it
    effect(() => {
      if (this.game.panelTarget()?.kind === 'calendar') {
        untracked(() => { this.holdPhone('agenda') })
      }
    })
    effect(() => {
      const bSheet = this.bSheet()
      untracked(() => { this.toggleSheet(bSheet) })
    })
    // the side sheet sets the scene's margin from its width only as it opens: a click from an object to a Patient changes the width while open
    afterRenderEffect(() => {
      this.bConsultation()
      this.sidenavContainer().updateContentMargins()
    })
  }

  // the app's one keyboard handler; Esc runs the spec's Esc order, and later tickets add their steps before and after cancelling the walk
  protected onKeyDown (event: KeyboardEvent): void {
    const bInTextField = event.target instanceof Element && event.target.matches(TEXT_FIELD_SELECTOR)
    const bOnControl = event.target instanceof Element && IS_SET(event.target.closest(CONTROL_SELECTOR))
    // Ctrl, Alt and Meta keep their browser shortcuts (Alt+Left goes back, Ctrl+D bookmarks)
    const bGameKey = !bInTextField && !event.ctrlKey && !event.altKey && !event.metaKey
    if (bGameKey && this.game.phoneScreen() !== 'holstered') {
      this.onPhoneKey(event)
    } else if (bGameKey && MOVE_CODE_LIST.includes(event.code)) {
      event.preventDefault()
      this.sceneView().heldCodeSet.add(event.code)
      this.hand.set(event.code.startsWith('Arrow') ? 'right' : 'left')
    } else if (bGameKey && event.code === 'Escape') {
      this.onEscape()
    } else if (bGameKey && TOGGLE_CODE_LIST.includes(event.code)) {
      event.preventDefault()
      this.holdPhone('home')
    } else if (bGameKey && SELECT_CODE_LIST.includes(event.code) && (event.code === 'KeyF' || !bOnControl)) {
      event.preventDefault()
      this.openFacing()
    }
  }

  // the held Smartphone takes every game key: the movement keys move the focus, Select presses, Esc, Back and Toggle move between its screens
  private onPhoneKey (event: KeyboardEvent): void {
    const { code } = event
    const screen = this.game.phoneScreen()
    const bPhoneKey = [...MOVE_CODE_LIST, ...SELECT_CODE_LIST, ...TOGGLE_CODE_LIST, ...BACK_CODE_LIST, 'Escape'].includes(code)
    if (bPhoneKey) {
      event.preventDefault()
    }
    if (MOVE_CODE_LIST.includes(code)) {
      this.phone()?.moveFocus(FOCUS_BACK_CODE_LIST.includes(code) ? -1 : 1)
    } else if (SELECT_CODE_LIST.includes(code)) {
      this.phone()?.select()
    } else if (code === 'Escape') {
      this.game.phoneScreen.set(ESCAPE_SCREEN[screen] ?? 'home')
    } else if (BACK_CODE_LIST.includes(code)) {
      this.game.phoneScreen.set(BACK_SCREEN[screen] ?? 'home')
    } else if (TOGGLE_CODE_LIST.includes(code)) {
      this.game.phoneScreen.set('holstered')
    }
  }

  // the corner button: hold the Smartphone, unlocked to home, or put it away
  protected togglePhone (): void {
    if (this.game.phoneScreen() === 'holstered') {
      this.holdPhone('home')
    } else {
      this.game.phoneScreen.set('holstered')
    }
  }

  // the held Smartphone is modal: the PC stops, and any open panel closes
  private holdPhone (screen: PhoneScreen): void {
    this.sceneView().cancelWalk()
    this.sceneView().heldCodeSet.clear()
    this.game.panelTarget.set(null)
    this.game.phoneScreen.set(screen)
  }

  // what a physical key types on this keyboard layout, its QWERTY letter elsewhere
  protected keyLabel (code: string): string {
    return this.layoutMap().get(code)?.toUpperCase() ?? code.replace(/^Key/, '')
  }

  protected onKeyUp (event: KeyboardEvent): void {
    // macOS sends no keyup for a key released while Cmd is down: Cmd's own keyup forgets them all
    if (event.key === 'Meta') {
      this.sceneView().heldCodeSet.clear()
    } else {
      this.sceneView().heldCodeSet.delete(event.code)
    }
  }

  // a key released while the window had no focus never sends its keyup
  protected onBlur (): void {
    this.sceneView().heldCodeSet.clear()
  }

  // F, Enter or the prompt open the panel of the object the PC faces; they do nothing while a panel is open
  protected openFacing (): void {
    if (!IS_SET(this.game.panelTarget())) {
      this.game.panelTarget.set(this.game.facingTarget())
    }
  }

  // Esc closes the open panel, else cancels the walk, else holds the Smartphone on Settings
  private onEscape (): void {
    if (IS_SET(this.game.panelTarget())) {
      this.game.panelTarget.set(null)
    } else if (this.sceneView().bWalking) {
      this.sceneView().cancelWalk()
    } else {
      this.holdPhone('settings')
    }
  }

  private async readLayoutMap (): Promise<void> {
    // the Keyboard API is Chromium-only, so the DOM types lack it
    const { keyboard } = navigator as Navigator & { keyboard?: { getLayoutMap: () => Promise<ReadonlyMap<string, string>> } }
    const layoutMap = await keyboard?.getLayoutMap()
    if (IS_SET(layoutMap)) {
      this.layoutMap.set(layoutMap)
    }
  }

  // no backdrop and no dimming; the app's Esc order closes it, not Material's
  private toggleSheet (bSheet: boolean): void {
    if (bSheet && !IS_SET(this.sheetRef)) {
      const data: PanelSheetData = { onHeight: v => { this.sheetHeight.set(v) } }
      this.sheetRef = this.sheet.open(Panel, { data, hasBackdrop: false, disableClose: true, autoFocus: false, panelClass: 'panel-sheet' })
    } else if (!bSheet && IS_SET(this.sheetRef)) {
      this.sheetRef.dismiss()
      this.sheetRef = null
      this.sheetHeight.set(0)
    }
  }
}
