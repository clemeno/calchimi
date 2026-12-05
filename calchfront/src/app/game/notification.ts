import { IS_SET } from 'cme-utils'
import type { GameState } from './game-state'

// the Notifications' rules (spec #19, Notifications); ADVANCE makes them

/**
 * Why a Notification can't be marked read.
 * @param _ - The state and the Notification
 * @param _.state - The current state
 * @param _.id - The Notification's id
 * @returns The reason, or '' when it can
 * @example
 * ```typescript
 * READ_NOTIFICATION_BLOCKER({ state: NEW_GAME(), id: 'notification-1' }) // returns 'No such Notification'
 * ```
 */
export function READ_NOTIFICATION_BLOCKER (_: { state: GameState, id: string }): string {
  const notification = _.state.notificationList.find(each => each.id === _.id)
  return !IS_SET(notification) ? 'No such Notification' : notification.bRead ? 'Already read' : ''
}

/**
 * Marks a Notification read, when the player selects it; it stays, dimmed, until removed.
 * @param _ - The state and the Notification
 * @param _.state - The current state, never mutated
 * @param _.id - The Notification's id
 * @returns A new state, or the same state when READ_NOTIFICATION_BLOCKER gives a reason
 * @example
 * ```typescript
 * READ_NOTIFICATION({ state, id: 'notification-1' }).notificationList[0].bRead // returns true
 * ```
 */
export function READ_NOTIFICATION (_: { state: GameState, id: string }): GameState {
  return READ_NOTIFICATION_BLOCKER(_) === ''
    ? { ..._.state, notificationList: _.state.notificationList.map(each => each.id === _.id ? { ...each, bRead: true } : each) }
    : _.state
}

/**
 * Why a Notification can't be removed: only read ones can, one by one.
 * @param _ - The state and the Notification
 * @param _.state - The current state
 * @param _.id - The Notification's id
 * @returns The reason, or '' when it can
 * @example
 * ```typescript
 * REMOVE_NOTIFICATION_BLOCKER({ state, id: 'notification-1' }) // returns 'Not read yet' while it is unread
 * ```
 */
export function REMOVE_NOTIFICATION_BLOCKER (_: { state: GameState, id: string }): string {
  const notification = _.state.notificationList.find(each => each.id === _.id)
  return !IS_SET(notification) ? 'No such Notification' : notification.bRead ? '' : 'Not read yet'
}

/**
 * Takes a read Notification out of the drawer, for good.
 * @param _ - The state and the Notification
 * @param _.state - The current state, never mutated
 * @param _.id - The Notification's id
 * @returns A new state, or the same state when REMOVE_NOTIFICATION_BLOCKER gives a reason
 * @example
 * ```typescript
 * REMOVE_NOTIFICATION({ state, id: 'notification-1' }).notificationList.length // returns 0 when it was the only one
 * ```
 */
export function REMOVE_NOTIFICATION (_: { state: GameState, id: string }): GameState {
  // for good: #36 sends it to the Trash instead
  return REMOVE_NOTIFICATION_BLOCKER(_) === '' ? { ..._.state, notificationList: _.state.notificationList.filter(each => each.id !== _.id) } : _.state
}
