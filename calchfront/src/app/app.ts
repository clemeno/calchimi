import { BreakpointObserver } from '@angular/cdk/layout'
import { Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import type { MatBottomSheetRef } from '@angular/material/bottom-sheet'
import { MatBottomSheet } from '@angular/material/bottom-sheet'
import { MatIconModule } from '@angular/material/icon'
import { MatSidenavModule } from '@angular/material/sidenav'
import { IS_SET } from 'cme-utils'
import { map } from 'rxjs'
import { Game } from './game.service'
import type { PanelSheetData } from './panel'
import { GET_TARGET_NAME, Panel } from './panel'
import { MOVE_CODE_LIST, SceneView } from './scene-view'

// a focused text or number field keeps every game key (spec #19, Ignored keys)
const TEXT_FIELD_SELECTOR = 'input:not([type]), input[type=text], input[type=search], input[type=number], textarea'
// Enter on a focused control acts on the control
const CONTROL_SELECTOR = 'button, a[href], input, select, textarea, [contenteditable], [role=button]'
const OPEN_CODE_LIST = ['KeyF', 'Enter', 'NumpadEnter']
// the screen classes (spec #19, HUD and panels): narrow under 600 px wide, short under 480 px high, wide otherwise
const NARROW_QUERY = '(max-width: 599.98px)'
const SHORT_QUERY = '(max-height: 479.98px)'

type ScreenClass = 'narrow' | 'short' | 'wide'
// the movement keys used last, WASD / ZQSD on the left hand or the arrows on the right, or a click or a tap
type Hand = 'left' | 'right' | 'pointer'

function SCREEN_CLASS (_: { bNarrow: boolean, bShort: boolean }): ScreenClass {
  return _.bNarrow ? 'narrow' : _.bShort ? 'short' : 'wide'
}

@Component({
  imports: [MatIconModule, MatSidenavModule, Panel, SceneView],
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
  private readonly sceneView = viewChild.required(SceneView)
  private readonly sheet = inject(MatBottomSheet)
  private sheetRef: MatBottomSheetRef<Panel> | null = null
  protected readonly hand = signal<Hand>(matchMedia('(pointer: coarse)').matches ? 'pointer' : 'left')
  // what the physical F key types on this keyboard layout, where the browser tells
  private readonly fLabel = signal('F')
  private readonly screenClass = toSignal(
    inject(BreakpointObserver).observe([NARROW_QUERY, SHORT_QUERY]).pipe(map(state => SCREEN_CLASS({ bNarrow: state.breakpoints[NARROW_QUERY] ?? false, bShort: state.breakpoints[SHORT_QUERY] ?? false }))),
    { initialValue: SCREEN_CLASS({ bNarrow: matchMedia(NARROW_QUERY).matches, bShort: matchMedia(SHORT_QUERY).matches }) }
  )

  // wide and short screens show the panel in the side sheet; narrow ones in a bottom sheet
  protected readonly bSide = computed(() => IS_SET(this.game.panelTarget()) && this.screenClass() !== 'narrow')
  private readonly bSheet = computed(() => IS_SET(this.game.panelTarget()) && this.screenClass() === 'narrow')
  protected readonly sheetHeight = signal(0)
  // "[F] Peppermint bed": hidden while a panel is open
  protected readonly prompt = computed(() => {
    const target = this.game.facingTarget()
    const hand = this.hand()
    const key = hand === 'pointer' ? '' : hand === 'right' ? 'Enter' : this.fLabel()
    return IS_SET(target) && !IS_SET(this.game.panelTarget()) ? { key, name: GET_TARGET_NAME({ state: this.game.state(), target }) } : null
  })

  constructor () {
    this.readKeyLabel().catch((error: unknown) => { console.warn('the keyboard layout is unknown: the F label stays QWERTY', error) })
    effect(() => {
      const bSheet = this.bSheet()
      untracked(() => { this.toggleSheet(bSheet) })
    })
  }

  // the app's one keyboard handler; Esc runs the spec's Esc order, and later tickets add their steps before and after cancelling the walk
  protected onKeyDown (event: KeyboardEvent): void {
    const bInTextField = event.target instanceof Element && event.target.matches(TEXT_FIELD_SELECTOR)
    const bOnControl = event.target instanceof Element && IS_SET(event.target.closest(CONTROL_SELECTOR))
    // Ctrl, Alt and Meta keep their browser shortcuts (Alt+Left goes back, Ctrl+D bookmarks)
    const bGameKey = !bInTextField && !event.ctrlKey && !event.altKey && !event.metaKey
    if (bGameKey && MOVE_CODE_LIST.includes(event.code)) {
      event.preventDefault()
      this.sceneView().heldCodeSet.add(event.code)
      this.hand.set(event.code.startsWith('Arrow') ? 'right' : 'left')
    } else if (bGameKey && event.code === 'Escape') {
      this.onEscape()
    } else if (bGameKey && OPEN_CODE_LIST.includes(event.code) && (event.code === 'KeyF' || !bOnControl)) {
      event.preventDefault()
      this.openFacing()
    }
  }

  protected onKeyUp (event: KeyboardEvent): void {
    this.sceneView().heldCodeSet.delete(event.code)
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

  // Esc closes the open panel, else cancels the walk
  private onEscape (): void {
    if (IS_SET(this.game.panelTarget())) {
      this.game.panelTarget.set(null)
    } else {
      this.sceneView().cancelWalk()
    }
  }

  private async readKeyLabel (): Promise<void> {
    // the Keyboard API is Chromium-only, so the DOM types lack it
    const { keyboard } = navigator as Navigator & { keyboard?: { getLayoutMap: () => Promise<ReadonlyMap<string, string>> } }
    const layoutMap = await keyboard?.getLayoutMap()
    this.fLabel.set(layoutMap?.get('KeyF')?.toUpperCase() ?? 'F')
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
