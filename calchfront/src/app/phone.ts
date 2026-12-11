import { CdkTrapFocus } from '@angular/cdk/a11y'
import type { ElementRef } from '@angular/core'
import { afterRenderEffect, Component, computed, inject, input, viewChild } from '@angular/core'
import { MatBadgeModule } from '@angular/material/badge'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { IS_SET } from 'cme-utils'
import { AgendaApp } from './agenda-app'
import { CareerApp } from './career-app'
import { BACKGROUND_LIST } from './game/background'
import { PLANT_BY_ID, RESOURCE_BY_ID } from './game/plant'
import { SETUP_BY_ID } from './game/process'
import { GET_STOCK_NAME } from './game/stock'
import { REMEDY_BY_ID } from './game/treatment'
import type { PhoneScreen } from './game.service'
import { Game } from './game.service'
import { FORMAT_GAME_DATE, FORMAT_GAME_TIME } from './game-time'
import { GET_NOTIFICATION_LINE_LIST, NotificationDrawer } from './notification-drawer'
import { SettingsApp } from './settings-app'
import { ShopApp } from './shop-app'
import { TrashApp } from './trash-app'

// the screen classes (spec #19, HUD and panels): narrow under 600 px wide, short under 480 px high, wide otherwise
export type ScreenClass = 'narrow' | 'short' | 'wide'

// the home screen's apps: each later app joins when its ticket lands
const APP_LIST: Array<{ screen: PhoneScreen, name: string, icon: string }> = [
  { screen: 'stock', name: 'Stock', icon: 'inventory_2' },
  { screen: 'shop', name: 'Shop', icon: 'storefront' },
  { screen: 'agenda', name: 'Agenda', icon: 'event' },
  { screen: 'trash', name: 'Trash', icon: 'delete' },
  { screen: 'career', name: 'Career', icon: 'school' },
  { screen: 'settings', name: 'Settings', icon: 'settings' },
]
// the Stock app's groups, in order; a Seed's id is its plant's, and a Setup is counted until installed
const STOCK_KIND_LIST = [
  { name: 'Remedies', idList: Object.keys(REMEDY_BY_ID) },
  { name: 'Resources', idList: Object.keys(RESOURCE_BY_ID) },
  { name: 'Seeds', idList: Object.keys(PLANT_BY_ID) },
  { name: 'Setups', idList: Object.keys(SETUP_BY_ID) },
]
// everything in the phone that takes the focus is a button
const FOCUSABLE_SELECTOR = 'button:not([disabled])'
// px down the screen that make a drag from the status bar a swipe
const SWIPE_PX = 24

// the held Smartphone: modal over the scene, which keeps running behind it; the app's keyboard handler drives its keys
@Component({
  selector: 'app-phone',
  imports: [AgendaApp, CareerApp, CdkTrapFocus, MatBadgeModule, MatButtonModule, MatIconModule, NotificationDrawer, SettingsApp, ShopApp, TrashApp],
  template: `
    <div class="scrim"></div>
    @if (screenClass() === 'wide') {
      <button mat-fab type="button" class="toggle" aria-label="Put the Smartphone away" [title]="'Put away (' + toggleKey() + ')'" [matBadge]="game.unreadCount()" [matBadgeHidden]="game.unreadCount() === 0" (click)="go('holstered')"><mat-icon>smartphone</mat-icon></button>
    }
    <div #device class="device" [class]="screenClass()" cdkTrapFocus>
      <div class="screen" [class.wallpaper]="bWallpaper()" [style.background]="bWallpaper() ? background() : null">
        <!-- the drawer's handle, unlocked: a tap, a swipe down, or Select on it as the topmost focus stop -->
        <button type="button" class="status" [disabled]="!bDrawerReachable()" [attr.aria-label]="'Notifications, ' + game.unreadCount() + ' unread'" title="Notifications" (click)="go('drawer')" (pointerdown)="onStatusDown($event)" (pointerup)="onStatusUp($event)">
          <span>{{ time() }}</span>
          <span class="icons">
            @if (game.unreadCount() > 0) {
              <mat-icon>notifications</mat-icon><span class="count">{{ game.unreadCount() }}</span>
            }
            <mat-icon>signal_cellular_alt</mat-icon><mat-icon>battery_5_bar</mat-icon>
          </span>
        </button>
        <div class="content">
          @switch (game.phoneScreen()) {
            @case ('locked') {
              <button type="button" class="locked" (click)="go('home')">
                <span class="clock">{{ time() }}</span>
                <span class="date">{{ date() }}</span>
                <span class="unread">
                  @for (line of unreadLineList(); track line.id) {
                    <span class="notification"><mat-icon>{{ line.icon }}</mat-icon><span><b>{{ line.title }}</b><small>{{ line.detail }}</small></span><small>{{ line.when }}</small></span>
                  }
                </span>
                <span class="hint">Tap to unlock</span>
              </button>
            }
            @case ('home') {
              <div class="home">
                @for (app of appList; track app.screen) {
                  <button type="button" class="app" (click)="go(app.screen)"><span class="icon"><mat-icon>{{ app.icon }}</mat-icon></span>{{ app.name }}</button>
                }
              </div>
            }
            @case ('drawer') {
              <app-notification-drawer />
            }
            @case ('stock') {
              <h2>Stock</h2>
              @for (group of stockGroupList(); track group.name) {
                <h3>{{ group.name }}</h3>
                @for (item of group.itemList; track item.id) {
                  <div class="row"><span>{{ item.name }}</span><b>×{{ item.count }}</b></div>
                }
              } @empty {
                <p class="row">Nothing in stock yet.</p>
              }
            }
            @case ('shop') {
              <app-shop-app />
            }
            @case ('agenda') {
              <app-agenda-app />
            }
            @case ('trash') {
              <app-trash-app />
            }
            @case ('career') {
              <app-career-app />
            }
            @case ('settings') {
              <app-settings-app />
            }
          }
        </div>
        @if (game.phoneScreen() !== 'locked') {
          <div class="nav">
            @if (game.phoneScreen() === 'home') {
              <button mat-icon-button type="button" aria-label="Lock" [title]="'Lock (' + backKey() + ')'" (click)="go('locked')"><mat-icon>lock</mat-icon></button>
            } @else {
              <button mat-icon-button type="button" aria-label="Back" [title]="'Back (' + backKey() + ')'" (click)="go('home')"><mat-icon>arrow_back</mat-icon></button>
            }
            <button mat-button type="button" [title]="'Put away (' + toggleKey() + ')'" (click)="go('holstered')"><mat-icon>keyboard_arrow_down</mat-icon>Put away</button>
          </div>
        }
      </div>
    </div>
  `,
  styles: `
    :host { position: fixed; inset: 0; z-index: 1100; }
    .scrim { position: absolute; inset: 0; background: rgb(0 0 0 / 35%); }
    .toggle { position: absolute; right: calc(16px + env(safe-area-inset-right)); bottom: calc(16px + env(safe-area-inset-bottom)); }

    .device { position: absolute; padding: 10px; border-radius: 44px; background: #15161a; box-shadow: 0 20px 60px rgb(0 0 0 / 50%); box-sizing: border-box; }
    /* beside the corner button; the width follows the height, never the content: aspect-ratio let a long line widen it */
    .device.wide { --height: min(88dvh, 820px); height: var(--height); width: calc(var(--height) * 9 / 19.5); right: calc(96px + env(safe-area-inset-right)); bottom: calc(16px + env(safe-area-inset-bottom)); }
    /* held sideways */
    .device.short { left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(94vw, 900px); height: 92dvh; }
    /* the phone's own screen, with no bezel */
    .device.narrow { inset: 0; padding: 0; border-radius: 0; }
    .device.narrow .screen { border-radius: 0; padding-top: env(safe-area-inset-top); padding-bottom: env(safe-area-inset-bottom); }

    .screen { width: 100%; height: 100%; border-radius: 34px; overflow: hidden; display: flex; flex-direction: column; background: var(--mat-sys-surface); box-sizing: border-box; }
    .wallpaper { color: white; text-shadow: 0 1px 3px rgb(0 0 0 / 40%); }
    .status { display: flex; justify-content: space-between; align-items: center; padding: 10px 22px 6px; font: var(--mat-sys-label-large); flex: none; border: 0; background: transparent; color: inherit; text-shadow: inherit; cursor: pointer; touch-action: none; }
    .status:disabled { cursor: default; }
    .status:focus-visible { outline: 2px solid currentcolor; outline-offset: -2px; }
    .count { margin: 0 6px 0 2px; }
    .icons { display: flex; gap: 4px; align-items: center; }
    .icons mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .content { flex: 1; overflow-y: auto; min-height: 0; display: flex; flex-direction: column; }
    .nav { flex: none; display: flex; justify-content: space-around; align-items: center; padding: 2px 0 6px; border-top: 1px solid var(--mat-sys-outline-variant); background: var(--mat-sys-surface-container); }
    .wallpaper .nav { background: rgb(0 0 0 / 25%); border: 0; --mat-icon-button-icon-color: white; --mat-button-text-label-text-color: white; }

    .locked, .app { border: 0; background: transparent; color: inherit; cursor: pointer; }
    .locked:focus-visible, .app:focus-visible { outline: 2px solid currentcolor; outline-offset: 2px; }
    .locked { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 32px 16px; text-shadow: inherit; }
    .clock { font: 300 72px/1 Roboto, sans-serif; }
    .date { font: var(--mat-sys-title-medium); }
    .hint { margin-top: auto; opacity: 0.8; font: var(--mat-sys-label-medium); }
    .unread { align-self: stretch; display: flex; flex-direction: column; gap: 8px; margin-top: 16px; }
    .notification { display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-radius: 16px; background: rgb(0 0 0 / 30%); text-align: start; font: var(--mat-sys-body-medium); }
    .notification > span { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .notification small { opacity: 0.85; font: var(--mat-sys-body-small); }

    .home { display: grid; grid-template-columns: repeat(auto-fill, minmax(76px, 1fr)); gap: 16px 8px; padding: 24px 16px; }
    /* sideways, the apps sit in one row */
    .short .home { grid-template-columns: repeat(6, 1fr); }
    .app { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 4px; border-radius: 12px; font: var(--mat-sys-label-medium); text-shadow: inherit; }
    .app .icon { width: 56px; height: 56px; border-radius: 16px; display: grid; place-items: center; background: rgb(255 255 255 / 90%); color: #234; text-shadow: none; }

    h2 { font: var(--mat-sys-title-large); margin: 8px 16px; }
    h3 { font: var(--mat-sys-label-large); color: var(--mat-sys-on-surface-variant); margin: 12px 16px 4px; }
    .row { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin: 0; padding: 6px 16px; min-height: 36px; font: var(--mat-sys-body-medium); }
  `,
})
export class Phone {
  readonly screenClass = input.required<ScreenClass>()
  // what the Toggle and Back keys type on this keyboard layout, for the buttons' tooltips
  readonly toggleKey = input('Q')
  readonly backKey = input('E')
  protected readonly game = inject(Game)
  private readonly device = viewChild.required<ElementRef<HTMLElement>>('device')
  protected readonly appList = APP_LIST
  protected readonly time = computed(() => FORMAT_GAME_TIME(this.game.clock()))
  protected readonly date = computed(() => FORMAT_GAME_DATE(this.game.clock()))
  protected readonly background = computed(() => BACKGROUND_LIST.find(background => background.id === this.game.state().backgroundId)?.gradient ?? null)
  protected readonly bWallpaper = computed(() => ['locked', 'home'].includes(this.game.phoneScreen()))
  // the status bar opens the drawer once unlocked
  protected readonly bDrawerReachable = computed(() => !['locked', 'drawer'].includes(this.game.phoneScreen()))
  protected readonly unreadLineList = computed(() => GET_NOTIFICATION_LINE_LIST({ state: this.game.state(), now: this.game.clock() }).filter(line => !line.bRead))
  // where a drag on the status bar began, null when none is
  private swipeFromY: number | null = null
  protected readonly stockGroupList = computed(() => {
    const { stock } = this.game.state()
    return STOCK_KIND_LIST
      .map(kind => ({ name: kind.name, itemList: kind.idList.map(id => ({ id, name: GET_STOCK_NAME(id), count: stock[id] ?? 0 })).filter(item => item.count > 0) }))
      .filter(group => group.itemList.length > 0)
  })

  constructor () {
    // each new screen takes the focus, on its content before the status bar, so the movement keys and Tab start inside the phone
    afterRenderEffect(() => {
      this.game.phoneScreen()
      const device = this.device().nativeElement
      const focused = document.activeElement
      // the status bar disables itself once it opened the drawer
      if (!device.contains(focused) || !(focused?.matches(FOCUSABLE_SELECTOR) ?? false)) {
        (device.querySelector<HTMLElement>(`.content ${FOCUSABLE_SELECTOR}`) ?? device.querySelector<HTMLElement>(FOCUSABLE_SELECTOR))?.focus()
      }
    })
  }

  // the movement keys: back (-1) or forward (1) through the phone's buttons, wrapping around
  moveFocus (step: number): void {
    const list = [...this.device().nativeElement.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)]
    const index = list.findIndex(each => each === document.activeElement)
    const next = index < 0 && step < 0 ? list.length - 1 : (index + step + list.length) % list.length
    list[next]?.focus()
  }

  // the Select keys press the focused button
  select (): void {
    const focused = document.activeElement
    if (focused instanceof HTMLElement && this.device().nativeElement.contains(focused)) {
      focused.click()
    }
  }

  // a drag that leaves the status bar still ends on it
  protected onStatusDown (event: PointerEvent): void {
    this.swipeFromY = event.clientY
    if (event.currentTarget instanceof Element) {
      event.currentTarget.setPointerCapture(event.pointerId)
    }
  }

  // a swipe down opens the drawer: a finger's drag fires no click
  protected onStatusUp (event: PointerEvent): void {
    if (this.bDrawerReachable() && IS_SET(this.swipeFromY) && event.clientY - this.swipeFromY > SWIPE_PX) {
      this.go('drawer')
    }
    this.swipeFromY = null
  }

  protected go (screen: PhoneScreen): void {
    this.game.phoneScreen.set(screen)
  }
}
