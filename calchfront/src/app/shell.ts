import { Component, inject } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { App } from './app'
import { NEW_GAME } from './game/game-state'
import { Game } from './game.service'

// the app shell: the game once the Save is read, or the screens that block it, another tab or a Save that can't be read, and the "can't save" banner (spec #19, Save)
@Component({
  selector: 'app-root',
  imports: [App, MatButtonModule],
  template: `
    @if (game.status() === 'playing') {
      <app-game />
      @if (game.bSaveFailed()) {
        <p class="banner" role="alert">This browser can't save the game: use Export in Settings</p>
      }
    } @else if (game.status() === 'other-tab') {
      <div class="blocker" role="alertdialog" aria-labelledby="blocker-text">
        <p id="blocker-text">calchimi is open in another tab</p>
        <button mat-flat-button type="button" (click)="game.start()">Play here</button>
      </div>
    } @else if (game.status() === 'unreadable') {
      <div class="blocker" role="alertdialog" aria-labelledby="blocker-text">
        <p id="blocker-text">This save comes from another version of calchimi</p>
        <div class="actions">
          <button mat-button type="button" (click)="game.exportUnreadable()">Export it</button>
          <button mat-flat-button type="button" (click)="game.play(newGame())">Restart</button>
        </div>
      </div>
    }
  `,
  styles: `
    .banner {
      position: fixed;
      top: calc(64px + env(safe-area-inset-top));
      left: 50%;
      transform: translateX(-50%);
      width: max-content;
      max-width: calc(100% - 32px - env(safe-area-inset-left) - env(safe-area-inset-right));
      margin: 0;
      padding: 8px 16px;
      box-sizing: border-box;
      border-radius: 12px;
      background: var(--mat-sys-error-container);
      color: var(--mat-sys-on-error-container);
      font: var(--mat-sys-body-medium);
      text-align: center;
    }
    .blocker {
      position: fixed;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 24px;
      padding: env(safe-area-inset-top) 24px env(safe-area-inset-bottom);
      background: var(--mat-sys-surface);
      color: var(--mat-sys-on-surface);
      font: var(--mat-sys-title-large);
      text-align: center;
    }
    .actions { display: flex; gap: 12px; }
  `,
})
export class Shell {
  protected readonly game = inject(Game)
  protected readonly newGame = NEW_GAME
}
