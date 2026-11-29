import { Component, inject } from '@angular/core'
import { MatIconModule } from '@angular/material/icon'
import { Game } from './game.service'
import { SceneView } from './scene-view'

@Component({
  imports: [MatIconModule, SceneView],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  protected readonly game = inject(Game)
}
