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
 * @param _ - The same input as REMOVE_NOTIFICATION
 * @param _.state - The current state
 * @param _.now - The game time, in game milliseconds
 * @param _.id - The Notification's id
 * @returns The reason, or '' when it can
 * @example
 * ```typescript
 * REMOVE_NOTIFICATION_BLOCKER({ state, now, id: 'notification-1' }) // returns 'Not read yet' while it is unread
 * ```
 */
export function REMOVE_NOTIFICATION_BLOCKER (_: { state: GameState, now: number, id: string }): string {
  const notification = _.state.notificationList.find(each => each.id === _.id)
  return !IS_SET(notification) ? 'No such Notification' : notification.bRead ? '' : 'Not read yet'
}

/**
 * Moves a read Notification out of the drawer into the Trash, where RESTORE can put it back until it is erased.
 * @param _ - The state, the time and the Notification
 * @param _.state - The current state, never mutated
 * @param _.now - The game time, in game milliseconds: when it is trashed
 * @param _.id - The Notification's id
 * @returns A new state, or the same state when REMOVE_NOTIFICATION_BLOCKER gives a reason
 * @example
 * ```typescript
 * REMOVE_NOTIFICATION({ state, now, id: 'notification-1' }).trashList.at(-1)?.id // returns 'notification-1'
 * ```
 */
export function REMOVE_NOTIFICATION (_: { state: GameState, now: number, id: string }): GameState {
  const notification = _.state.notificationList.find(each => each.id === _.id)
  return REMOVE_NOTIFICATION_BLOCKER(_) === '' && IS_SET(notification)
    ? {
        ..._.state,
        notificationList: _.state.notificationList.filter(each => each !== notification),
        trashList: [..._.state.trashList, { id: notification.id, trashedAt: _.now, kind: 'notification', notification }],
      }
    : _.state
}
