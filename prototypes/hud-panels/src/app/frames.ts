// PROTOTYPE, throwaway (#17): the same variant and state at six screen sizes, each in a scaled iframe
import { Component, computed, inject } from '@angular/core'
import { DomSanitizer } from '@angular/platform-browser'
import { Proto } from './proto'

// each frame is shown at about the same area, so a phone is not a speck next to a 4K screen
const SHOWN_AREA = 230000

const FRAME_LIST = [
  { name: '4K desktop at 100%', width: 3840, height: 2160 },
  { name: '4K at 150% / QHD', width: 2560, height: 1440 },
  { name: 'Laptop', width: 1366, height: 768 },
  { name: 'Tablet, portrait', width: 820, height: 1180 },
  { name: 'Phone, portrait', width: 390, height: 844 },
  { name: 'Phone, landscape', width: 844, height: 390 },
].map(frame => ({ ...frame, scale: Math.sqrt(SHOWN_AREA / (frame.width * frame.height)) }))

@Component({
  selector: 'app-frames',
  template: `
    @for (frame of frameList; track frame.name) {
      <figure [style.width.px]="frame.width * frame.scale" [style.height.px]="frame.height * frame.scale + 24">
        <figcaption>{{ frame.name }} · {{ frame.width }} × {{ frame.height }} CSS px</figcaption>
        <iframe [src]="src()" [title]="frame.name" [style.width.px]="frame.width" [style.height.px]="frame.height" [style.transform]="'scale(' + frame.scale + ')'"></iframe>
      </figure>
    }
  `,
  styles: `
    :host { position: absolute; inset: 0; overflow: auto; display: flex; flex-wrap: wrap; align-content: flex-start; gap: 24px; padding: 16px 16px 96px; background: #2b2d33; box-sizing: border-box; }
    figure { margin: 0; position: relative; overflow: hidden; }
    figcaption { color: #eee; font: 500 13px/24px system-ui, sans-serif; }
    iframe { border: 0; transform-origin: 0 0; background: white; display: block; }
  `,
})
export class Frames {
  readonly proto = inject(Proto)
  private readonly sanitizer = inject(DomSanitizer)
  readonly frameList = FRAME_LIST
  readonly src = computed(() => {
    const url = new URL(location.href)
    url.searchParams.set('variant', this.proto.variant())
    url.searchParams.set('open', this.proto.open())
    url.searchParams.set('app', this.proto.screen())
    url.searchParams.set('keys', this.proto.keys())
    url.searchParams.set('step', this.proto.step())
    url.searchParams.set('frames', '0')
    url.searchParams.set('bar', '0')
    return this.sanitizer.bypassSecurityTrustResourceUrl(url.toString())
  })
}
