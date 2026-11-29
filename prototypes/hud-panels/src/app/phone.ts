// PROTOTYPE, throwaway (#17): the Smartphone (#10, #12): a modal overlay shaped like a phone. Its content is the same in
// every variant; where it sits and how it fits a phone-sized screen differ.
import { Component, computed, inject, signal } from '@angular/core'
import { ARRAY_SUM, IS_AN_ARRAY_AND_NOT_EMPTY } from 'cme-utils'
import { MatBadgeModule } from '@angular/material/badge'
import { MatButtonModule } from '@angular/material/button'
import { MatDividerModule } from '@angular/material/divider'
import { MatIconModule } from '@angular/material/icon'
import { MatListModule } from '@angular/material/list'
import { MatProgressBarModule } from '@angular/material/progress-bar'
import { MatSlideToggleModule } from '@angular/material/slide-toggle'
import { MatTabsModule } from '@angular/material/tabs'
import { AGENDA_DAY_LIST, BACKGROUND_LIST, CAREER_LIST, COINS, NOTIFICATION_LIST, NOW, OPENING_HOURS, ORDER_LIST, SHOP_SEED_LIST, SHOP_SETUP_LIST, STOCK_GROUP_LIST, TRASH_LIST } from './data'
import type { Screen } from './proto'
import { Proto } from './proto'

const APP_LIST: Array<{ screen: Screen, name: string, icon: string }> = [
  { screen: 'stock', name: 'Stock', icon: 'inventory_2' },
  { screen: 'shop', name: 'Shop', icon: 'storefront' },
  { screen: 'agenda', name: 'Agenda', icon: 'event' },
  { screen: 'career', name: 'Career', icon: 'workspace_premium' },
  { screen: 'trash', name: 'Trash', icon: 'delete' },
  { screen: 'settings', name: 'Settings', icon: 'settings' },
]

@Component({
  selector: 'app-phone',
  imports: [MatButtonModule, MatIconModule, MatListModule, MatTabsModule, MatSlideToggleModule, MatProgressBarModule, MatDividerModule, MatBadgeModule],
  template: `
    <div class="scrim"></div>
    @if (fit() !== 'full') {
      <button mat-fab class="toggle" [class]="proto.variant()" aria-label="Put the Smartphone away (Q)" title="Put away (Q)" (click)="proto.open.set('')"
        [matBadge]="proto.unreadCount()" [matBadgeHidden]="proto.unreadCount() === 0" matBadgeColor="warn"><mat-icon>smartphone</mat-icon></button>
    }
    <div class="device" [class]="proto.variant() + ' ' + fit()">
      <div class="screen" [class.wallpaper]="bWallpaper()" [style.background]="bWallpaper() ? background() : null">
        <button class="status" (click)="proto.screen.set('drawer')" aria-label="Notifications">
          <span>{{ now.time }}</span>
          <span class="icons">
            @if (proto.unreadCount() > 0) { <span class="unread">{{ proto.unreadCount() }}</span> }
            <mat-icon>signal_cellular_alt</mat-icon><mat-icon>battery_5_bar</mat-icon>
          </span>
        </button>
        <div class="content">
          @switch (proto.screen()) {
            @case ('locked') {
              <button class="locked" (click)="proto.screen.set('home')">
                <span class="clock">{{ now.time }}</span>
                <span class="date">{{ now.date }} {{ now.weekday }}</span>
                @for (item of unreadList(); track item.text) { <span class="peek"><mat-icon>{{ item.icon }}</mat-icon>{{ item.text }}</span> }
                <span class="hint">Tap to unlock</span>
              </button>
            }
            @case ('home') {
              <div class="home">
                @for (app of appList; track app.screen) {
                  <button class="app" (click)="proto.screen.set(app.screen)"><span class="icon"><mat-icon>{{ app.icon }}</mat-icon></span>{{ app.name }}</button>
                }
              </div>
            }
            @case ('drawer') {
              <h2>Notifications</h2>
              <mat-list>
                @for (item of notificationList(); track item.text) {
                  <mat-list-item [class.read]="!item.bUnread" (click)="readNotification({ text: item.text, icon: item.icon })">
                    <mat-icon matListItemIcon>{{ item.icon }}</mat-icon>
                    <span matListItemTitle>{{ item.text }}</span>
                    <span matListItemLine>{{ item.when }}</span>
                    @if (!item.bUnread) { <button mat-button matListItemMeta (click)="$event.stopPropagation(); removeNotification({ text: item.text })">Remove</button> }
                  </mat-list-item>
                }
              </mat-list>
            }
            @case ('stock') {
              <h2>Stock</h2>
              @for (group of stockGroupList; track group.name) {
                <h3>{{ group.name }}</h3>
                @for (item of group.itemList; track item.name) { <div class="row"><span>{{ item.name }}</span><b>×{{ item.count }}</b></div> }
              }
            }
            @case ('shop') {
              <mat-tab-group class="shop" mat-stretch-tabs animationDuration="0ms" [selectedIndex]="shopTab()" (selectedIndexChange)="shopTab.set($event)">
                <mat-tab label="Seeds">
                  @for (item of seedList; track item.name) {
                    <div class="row" [class.locked-item]="item.lock">
                      <span>{{ item.name }} Seed @if (item.lock) { <small>{{ item.lock }}</small> }</span>
                      <button mat-stroked-button [disabled]="item.lock !== ''" (click)="cart.update((list) => [...list, item])">{{ item.price }}</button>
                    </div>
                  }
                </mat-tab>
                <mat-tab label="Setups">
                  @for (item of setupList; track item.name) {
                    <div class="row" [class.locked-item]="item.lock">
                      <span>{{ item.name }} @if (item.lock) { <small>{{ item.lock }}</small> }</span>
                      <button mat-stroked-button [disabled]="item.lock !== ''" (click)="cart.update((list) => [...list, item])">{{ item.price }}</button>
                    </div>
                  }
                </mat-tab>
                <mat-tab label="Orders">
                  @for (order of orderList; track order.what) { <div class="row"><span>{{ order.what }}<small>Arrives {{ order.arrives }}</small></span></div> }
                </mat-tab>
              </mat-tab-group>
              <div class="cart">
                <span>Cart: {{ cart().length }} · {{ cartTotal() }} of {{ coins }} Coins @if (cartTotal() > coins) { <small>Not enough Coins</small> }</span>
                <button mat-flat-button [disabled]="cart().length === 0 || cartTotal() > coins" (click)="cart.set([])">Pay</button>
              </div>
            }
            @case ('agenda') {
              <h2>Agenda</h2>
              @for (day of agendaDayList; track day.day) {
                <h3>{{ day.day }}</h3>
                @for (event of day.eventList; track event.time) {
                  <div class="row" [class.done]="event.state === 'done'"><span><b>{{ event.time }}</b> {{ event.what }}</span><small class="state">{{ event.state }}</small></div>
                }
              }
            }
            @case ('trash') {
              <h2>Trash</h2>
              @for (item of trashList; track item.what) {
                <div class="row"><span>{{ item.what }}<small>Removed {{ item.removed }} · erased {{ item.erased }}</small></span><button mat-button>Restore</button></div>
              }
            }
            @case ('settings') {
              <h2>Settings</h2>
              <h3>Background</h3>
              <div class="swatches">
                @for (gradient of backgroundList; track gradient; let index = $index) {
                  <button class="swatch" [class.on]="index === proto.backgroundIndex()" [style.background]="gradient" [attr.aria-label]="'Background ' + (index + 1)" (click)="proto.backgroundIndex.set(index)"></button>
                }
              </div>
              <div class="row"><span>Open to the public</span><mat-slide-toggle checked aria-label="Open to the public" /></div>
              <h3>Opening hours</h3>
              @for (day of openingHours; track day.day) {
                <div class="row"><span><b>{{ day.day }}</b> {{ day.periodList.join(', ') || 'Closed' }}</span><button mat-icon-button aria-label="Edit"><mat-icon>edit</mat-icon></button></div>
              }
              <mat-divider />
              <div class="buttons"><button mat-stroked-button>Export</button><button mat-stroked-button>Import</button><button mat-stroked-button class="danger">Restart</button></div>
            }
            @case ('career') {
              <h2>Career</h2>
              @for (item of careerList; track item.speciality) {
                <div class="career">
                  <div class="row"><b>{{ item.speciality }}</b><span>{{ item.title }}</span></div>
                  <small>Knowledge {{ item.knowledge }} · next unlock at {{ item.next }}</small>
                  <mat-progress-bar [value]="item.knowledge / item.next * 100" />
                  @if (item.reputation >= 0) {
                    <small>Reputation {{ item.reputation }} / 100</small>
                    <mat-progress-bar [value]="item.reputation" />
                  }
                </div>
              }
            }
          }
        </div>
        @if (proto.screen() !== 'locked') {
          <div class="nav">
            @if (proto.screen() === 'home') {
              <button mat-icon-button aria-label="Lock" title="Lock (E)" (click)="proto.screen.set('locked')"><mat-icon>lock</mat-icon></button>
            } @else {
              <button mat-icon-button aria-label="Back" title="Back (E)" (click)="proto.screen.set('home')"><mat-icon>arrow_back</mat-icon></button>
            }
            <button mat-icon-button aria-label="Put away" title="Put away (Q)" (click)="proto.open.set('')"><mat-icon>keyboard_arrow_down</mat-icon></button>
          </div>
        }
      </div>
    </div>
  `,
  styles: `
    :host { position: fixed; inset: 0; z-index: 1100; }
    .scrim { position: absolute; inset: 0; background: rgb(0 0 0 / 35%); }
    .toggle { position: absolute; }
    .toggle.A, .toggle.C { right: calc(16px + env(safe-area-inset-right)); bottom: calc(16px + env(safe-area-inset-bottom)); }
    .toggle.B { right: calc(16px + env(safe-area-inset-right)); top: calc(16px + env(safe-area-inset-top)); }

    .device { position: absolute; padding: 10px; border-radius: 44px; background: #15161a; box-shadow: 0 20px 60px rgb(0 0 0 / 50%); box-sizing: border-box; }
    /* the width follows the height, never the content: aspect-ratio would let a long line widen the phone */
    .device.portrait { --height: min(88dvh, 820px); height: var(--height); width: calc(var(--height) * 9 / 19.5); }
    .device.A.portrait { right: calc(96px + env(safe-area-inset-right)); bottom: 16px; }
    .device.B.portrait { left: 50%; top: 50%; transform: translate(-50%, -50%); }
    .device.C.portrait { left: 50%; bottom: 0; transform: translateX(-50%); border-radius: 44px 44px 0 0; padding-bottom: 0; }
    .device.C.portrait .screen { border-radius: 34px 34px 0 0; }
    .device.portrait.short { --height: 94dvh; bottom: 3dvh; }
    .device.landscape { left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(94vw, 900px); height: 92dvh; }
    .device.full { inset: 0; padding: 0; border-radius: 0; }
    .device.full .screen { border-radius: 0; padding-top: env(safe-area-inset-top); padding-bottom: env(safe-area-inset-bottom); }

    .screen { width: 100%; height: 100%; border-radius: 34px; overflow: hidden; display: flex; flex-direction: column; background: var(--mat-sys-surface); box-sizing: border-box; }
    .wallpaper { color: white; }
    .status { display: flex; justify-content: space-between; align-items: center; padding: 10px 22px 6px; border: 0; background: transparent; color: inherit; font: var(--mat-sys-label-large); cursor: pointer; flex: none; }
    .icons { display: flex; gap: 4px; align-items: center; }
    .icons mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .unread { background: #e5484d; color: white; border-radius: 999px; padding: 0 6px; font: var(--mat-sys-label-small); line-height: 16px; }
    .content { flex: 1; overflow-y: auto; min-height: 0; display: flex; flex-direction: column; }
    .nav { flex: none; display: flex; justify-content: space-around; padding: 2px 0 6px; border-top: 1px solid var(--mat-sys-outline-variant); background: var(--mat-sys-surface-container); }
    .wallpaper .nav { background: rgb(0 0 0 / 25%); border: 0; color: white; }

    .locked { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 32px 16px; border: 0; background: transparent; color: inherit; cursor: pointer; }
    .clock { font: 300 72px/1 Roboto, sans-serif; }
    .date { font: var(--mat-sys-title-medium); margin-bottom: 16px; }
    .peek { display: flex; gap: 8px; align-items: center; width: 100%; padding: 10px 12px; border-radius: 16px; background: rgb(255 255 255 / 18%); font: var(--mat-sys-body-medium); text-align: left; }
    .hint { margin-top: auto; opacity: 0.7; font: var(--mat-sys-label-medium); }

    .home { display: grid; grid-template-columns: repeat(auto-fill, minmax(76px, 1fr)); gap: 16px 8px; padding: 24px 16px; }
    .app { display: flex; flex-direction: column; align-items: center; gap: 6px; border: 0; background: transparent; color: inherit; font: var(--mat-sys-label-medium); cursor: pointer; }
    .app .icon { width: 56px; height: 56px; border-radius: 16px; display: grid; place-items: center; background: rgb(255 255 255 / 90%); color: #234; }

    h2 { font: var(--mat-sys-title-large); margin: 8px 16px; }
    h3 { font: var(--mat-sys-label-large); color: var(--mat-sys-on-surface-variant); margin: 12px 16px 4px; }
    .row { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 6px 16px; min-height: 36px; font: var(--mat-sys-body-medium); }
    .row small, .row span small { display: block; color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-small); }
    .locked-item > span { opacity: 0.5; }
    .done { opacity: 0.55; }
    .state { text-transform: capitalize; }
    .read { opacity: 0.6; }
    .shop { flex: 1; min-height: 0; }
    .cart { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 16px; background: var(--mat-sys-surface-container-high); }
    .cart small { display: block; color: var(--mat-sys-error); }
    .swatches { display: flex; flex-wrap: wrap; gap: 10px; padding: 4px 16px; }
    .swatch { width: 40px; height: 40px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; }
    .swatch.on { border-color: var(--mat-sys-primary); outline: 2px solid white; outline-offset: -4px; }
    .buttons { display: flex; flex-wrap: wrap; gap: 8px; padding: 12px 16px; }
    .danger { color: var(--mat-sys-error); }
    .career { display: flex; flex-direction: column; gap: 4px; padding: 8px 0 12px; }
    .career small, .career mat-progress-bar { margin: 0 16px; width: auto; }
    .career small { color: var(--mat-sys-on-surface-variant); }

    /* the landscape phone (C on short screens) lays its home screen out in one row */
    .landscape .home { grid-template-columns: repeat(6, 1fr); }
  `,
})
export class Phone {
  readonly proto = inject(Proto)
  readonly now = NOW
  readonly coins = COINS
  readonly appList = APP_LIST
  readonly stockGroupList = STOCK_GROUP_LIST
  readonly seedList = SHOP_SEED_LIST
  readonly setupList = SHOP_SETUP_LIST
  readonly orderList = ORDER_LIST
  readonly agendaDayList = AGENDA_DAY_LIST
  readonly trashList = TRASH_LIST
  readonly openingHours = OPENING_HOURS
  readonly careerList = CAREER_LIST
  readonly backgroundList = BACKGROUND_LIST

  readonly notificationList = signal(NOTIFICATION_LIST.map(item => ({ ...item })))
  readonly unreadList = computed(() => this.notificationList().filter(item => item.bUnread))
  readonly cart = signal<Array<{ name: string, price: number }>>([])
  readonly cartTotal = computed(() => {
    const priceList = this.cart().map(item => item.price)
    return IS_AN_ARRAY_AND_NOT_EMPTY(priceList) ? ARRAY_SUM(priceList) : 0
  })

  readonly shopTab = signal(0)
  readonly background = computed(() => BACKGROUND_LIST[this.proto.backgroundIndex()])
  readonly bWallpaper = computed(() => ['locked', 'home'].includes(this.proto.screen()))

  // phone-sized screens: full screen in every variant when narrow; when short, A keeps the portrait phone, B fills, C turns it
  readonly fit = computed(() => {
    const variant = this.proto.variant()
    const bShort = this.proto.bShort()
    return this.proto.bNarrow() || (bShort && variant === 'B') ? 'full' : bShort && variant === 'C' ? 'landscape' : bShort ? 'portrait short' : 'portrait'
  })

  // selecting a Notification reads it and opens its app (#10)
  readNotification (_: { text: string, icon: string }): void {
    this.notificationList.update(list => list.map(item => item.text === _.text ? { ...item, bUnread: false } : item))
    this.proto.unreadCount.set(this.unreadList().length)
    const screen: Screen = _.icon === 'package_2' ? 'shop' : ['school', 'workspace_premium'].includes(_.icon) ? 'career' : 'agenda'
    this.shopTab.set(2)
    this.proto.screen.set(screen)
  }

  removeNotification (_: { text: string }): void {
    this.notificationList.update(list => list.filter(item => item.text !== _.text))
  }
}
