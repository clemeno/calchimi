import type { ApplicationConfig } from '@angular/core'
import { inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core'
import { MatIconRegistry } from '@angular/material/icon'
import { provideRouter } from '@angular/router'
import { routes } from './app.routes'

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    // Material Symbols, not the older Material Icons font
    provideAppInitializer(() => { inject(MatIconRegistry).setDefaultFontSetClass('material-symbols-outlined') }),
  ],
}
