import { Component, inject, viewChild } from '@angular/core'
import { MatIconModule } from '@angular/material/icon'
import { Game } from './game.service'
import { MOVE_CODE_LIST, SceneView } from './scene-view'

// a focused text or number field keeps every game key (spec #19, Ignored keys)
const TEXT_FIELD_SELECTOR = 'input:not([type]), input[type=text], input[type=search], input[type=number], textarea'

@Component({
  imports: [MatIconModule, SceneView],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
  host: {
    '(document:keydown)': 'onKeyDown($event)',
    '(document:keyup)': 'onKeyUp($event)',
    '(window:blur)': 'onBlur()',
  },
})
export class App {
  protected readonly game = inject(Game)
  private readonly sceneView = viewChild.required(SceneView)

  // the app's one keyboard handler; Esc runs the spec's Esc order, and later tickets add their steps before and after cancelling the walk
  protected onKeyDown (event: KeyboardEvent): void {
    const bInTextField = event.target instanceof Element && event.target.matches(TEXT_FIELD_SELECTOR)
    // Ctrl, Alt and Meta keep their browser shortcuts (Alt+Left goes back, Ctrl+D bookmarks)
    const bGameKey = !bInTextField && !event.ctrlKey && !event.altKey && !event.metaKey
    if (bGameKey && MOVE_CODE_LIST.includes(event.code)) {
      event.preventDefault()
      this.sceneView().heldCodeSet.add(event.code)
    } else if (bGameKey && event.code === 'Escape') {
      this.sceneView().cancelWalk()
    }
  }

  protected onKeyUp (event: KeyboardEvent): void {
    this.sceneView().heldCodeSet.delete(event.code)
  }

  // a key released while the window had no focus never sends its keyup
  protected onBlur (): void {
    this.sceneView().heldCodeSet.clear()
  }
}
