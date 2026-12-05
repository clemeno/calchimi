import { Component, computed, DestroyRef, inject } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatButtonToggleModule } from '@angular/material/button-toggle'
import { MatIconModule } from '@angular/material/icon'
import { GET_OBJECT_ENTRY_LIST, IS_SET } from 'cme-utils'
import { PLANT_BY_ID } from './game/plant'
import { SETUP_BY_ID } from './game/process'
import { CHECKOUT, CHECKOUT_BLOCKER, GET_BUY_REASON, GET_CART_TOTAL, PRICE_BY_ID } from './game/shop'
import { GET_STOCK_NAME } from './game/stock'
import { Game } from './game.service'
import { FORMAT_GAME_DURATION, FORMAT_GAME_TIME } from './game-time'

const SEED_ID_LIST = Object.keys(PLANT_BY_ID).filter(id => IS_SET(PRICE_BY_ID[id]))
const SETUP_ID_LIST = Object.keys(SETUP_BY_ID).filter(id => IS_SET(PRICE_BY_ID[id]))

// 'Peppermint seed ×2, Still ×1'
function CONTENTS_TEXT (v: Record<string, number>): string {
  return GET_OBJECT_ENTRY_LIST(v).map(([id, count]) => `${GET_STOCK_NAME(id)} ×${count}`).join(', ')
}

// the Smartphone's Shop: tabs Seeds / Setups / Orders, and a cart bar whose Pay is grayed out with its reason (spec #19, Smartphone behavior)
@Component({
  selector: 'app-shop-app',
  imports: [MatButtonModule, MatButtonToggleModule, MatIconModule],
  template: `
    <h2>Shop</h2>
    <mat-button-toggle-group class="tabs" aria-label="Shop" hideSingleSelectionIndicator [value]="tab()" (change)="tab.set($event.value)">
      <mat-button-toggle value="seeds">Seeds</mat-button-toggle>
      <mat-button-toggle value="setups">Setups</mat-button-toggle>
      <mat-button-toggle value="orders">Orders</mat-button-toggle>
    </mat-button-toggle-group>
    <div class="list">
      @if (tab() === 'orders') {
        @for (order of orderList(); track $index) {
          <div class="row"><span>{{ order.text }}<small>arrives at {{ order.time }}{{ order.left === '' ? '' : ', in ' + order.left }}</small></span></div>
        }
        @if (parcelCount() > 0) {
          <div class="row"><span>{{ parcelCount() }} {{ parcelCount() === 1 ? 'Parcel' : 'Parcels' }} at the front door</span></div>
        }
        @if (orderList().length === 0 && parcelCount() === 0) {
          <p class="row">Nothing on its way.</p>
        }
      } @else {
        @for (item of itemList(); track item.id) {
          <div class="row" [class.blocked]="item.reason !== ''">
            <span>{{ item.name }}<small>{{ item.price }} Coins{{ item.reason === '' ? '' : ' · ' + item.reason }}</small></span>
            @if (item.count > 0) {
              <button mat-icon-button type="button" [attr.aria-label]="'One fewer ' + item.name" (click)="add({ itemId: item.id, step: -1 })"><mat-icon>remove</mat-icon></button>
              <output>{{ item.count }}</output>
            }
            @if (item.reason === '') {
              <button mat-icon-button type="button" [attr.aria-label]="'Add ' + item.name" (click)="add({ itemId: item.id, step: 1 })"><mat-icon>add_shopping_cart</mat-icon></button>
            }
          </div>
        }
      }
    </div>
    @if (tab() !== 'orders') {
      <div class="cart">
        <span>{{ total() }} Coins<small>{{ coins() }} in hand</small></span>
        @if (payBlocker() !== '') {
          <span class="reason">{{ payBlocker() }}</span>
        }
        <button mat-flat-button type="button" [disabled]="payBlocker() !== ''" (click)="pay()">Pay</button>
      </div>
    }
  `,
  styles: `
    :host { flex: 1; display: flex; flex-direction: column; }
    h2 { font: var(--mat-sys-title-large); margin: 8px 16px; }
    .tabs { margin: 0 16px 8px; align-self: stretch; }
    .tabs mat-button-toggle { flex: 1; }
    .list { flex: 1; }
    .row { display: flex; align-items: center; gap: 4px; margin: 0; padding: 4px 8px 4px 16px; min-height: 44px; font: var(--mat-sys-body-medium); }
    .row > span { flex: 1; display: flex; flex-direction: column; min-width: 0; }
    small { font: var(--mat-sys-body-small); color: var(--mat-sys-on-surface-variant); }
    .blocked > span { opacity: 0.6; }
    output { min-width: 2ch; text-align: center; font: var(--mat-sys-title-medium); }
    .cart { position: sticky; bottom: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; padding: 8px 16px; border-top: 1px solid var(--mat-sys-outline-variant); background: var(--mat-sys-surface-container); }
    .cart > span:first-child { flex: 1; display: flex; flex-direction: column; font: var(--mat-sys-title-medium); }
    .reason { font: var(--mat-sys-body-small); color: var(--mat-sys-on-surface-variant); }
  `,
})
export class ShopApp {
  private readonly game = inject(Game)
  protected readonly tab = this.game.shopTab
  protected readonly coins = computed(() => this.game.state().coins)
  protected readonly total = computed(() => GET_CART_TOTAL(this.game.cart()))
  protected readonly payBlocker = computed(() => CHECKOUT_BLOCKER({ state: this.game.state(), now: this.game.clock(), cart: this.game.cart() }))
  protected readonly parcelCount = computed(() => this.game.state().parcelList.length)
  protected readonly itemList = computed(() => {
    const state = this.game.state()
    const cart = this.game.cart()
    return (this.tab() === 'setups' ? SETUP_ID_LIST : SEED_ID_LIST).map(id => ({ id, name: GET_STOCK_NAME(id), price: PRICE_BY_ID[id] ?? 0, reason: GET_BUY_REASON({ state, cart, id }), count: cart[id] ?? 0 }))
  })

  // the countdown follows the clock
  protected readonly orderList = computed(() => this.game.state().orderList.map(order => ({
    text: CONTENTS_TEXT(order.contents),
    time: FORMAT_GAME_TIME(order.arrivesAt),
    left: FORMAT_GAME_DURATION(order.arrivesAt - this.game.clock()),
  })))

  constructor () {
    // the next opening starts on Seeds again
    inject(DestroyRef).onDestroy(() => { this.game.shopTab.set('seeds') })
  }

  // a line at 0 leaves the cart
  protected add (_: { itemId: string, step: number }): void {
    this.game.cart.update(cart => Object.fromEntries(GET_OBJECT_ENTRY_LIST({ ...cart, [_.itemId]: (cart[_.itemId] ?? 0) + _.step }).filter(([, count]) => count > 0)))
  }

  // a paid cart empties, and the Orders tab shows it on its way
  protected pay (): void {
    const state = this.game.state()
    this.game.state.set(CHECKOUT({ state, now: this.game.now, cart: this.game.cart() }))
    if (this.game.state() !== state) {
      this.game.cart.set({})
      this.tab.set('orders')
    }
  }
}
