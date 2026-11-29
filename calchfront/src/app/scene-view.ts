import { Component, DestroyRef, ElementRef, inject } from '@angular/core'
import { Color, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, Texture, WebGLRenderer } from 'three'
import { Game } from './game.service'

// past 1.5 device pixels per CSS pixel, 4K screens and phones pay for pixels nobody sees
const MAX_PIXEL_RATIO = 1.5
const SKY_COLOR = 0x9cc6e8
const GROUND_COLOR = 0x7fae5a

// the one component that owns the canvas and the render loop, which drives game time (ADR 0001)
@Component({
  selector: 'app-scene-view',
  template: '',
  styles: ':host { position: absolute; inset: 0; } :host > canvas { display: block; }',
})
export class SceneView {
  constructor () {
    const game = inject(Game)
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement

    const renderer = new WebGLRenderer({ antialias: true })
    host.append(renderer.domElement)

    const scene = new Scene()
    scene.background = new Color(SKY_COLOR)
    scene.add(new HemisphereLight(0xffffff, GROUND_COLOR, 3))
    const ground = new Mesh(new PlaneGeometry(40, 40), new MeshStandardMaterial({ color: GROUND_COLOR }))
    ground.rotation.x = -Math.PI / 2
    scene.add(ground)

    const camera = new PerspectiveCamera(50, 1, 0.1, 200)
    camera.position.set(0, 6, 12)
    camera.lookAt(0, 0, 0)

    // browser zoom, the UI scale (spec #19), changes devicePixelRatio along with the CSS size
    const resizeObserver = new ResizeObserver(() => {
      const { clientWidth, clientHeight } = host
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO))
      renderer.setSize(clientWidth, clientHeight)
      camera.aspect = clientWidth / clientHeight
      camera.updateProjectionMatrix()
    })
    resizeObserver.observe(host)

    let lastTime: number | undefined
    renderer.setAnimationLoop(time => {
      game.tick(time - (lastTime ?? time))
      lastTime = time
      renderer.render(scene, camera)
    })

    inject(DestroyRef).onDestroy(() => {
      renderer.setAnimationLoop(null)
      resizeObserver.disconnect()
      scene.traverse(object => {
        if (object instanceof Mesh) {
          object.geometry.dispose()
          for (const material of [object.material].flat()) {
            for (const value of Object.values(material)) {
              if (value instanceof Texture) {
                value.dispose()
              }
            }
            material.dispose()
          }
        }
      })
      renderer.dispose()
      renderer.domElement.remove()
    })
  }
}
