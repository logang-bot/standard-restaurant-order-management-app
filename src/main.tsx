import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/cormorant-garamond/index.css'
import '@fontsource-variable/jost/index.css'
import './index.css'
import App from './App.tsx'
import { installDesktopBehavior } from './lib/desktopBehavior'
import { installPressOrigin } from './lib/pressOrigin'
import { applySavedTheme } from './lib/theme'

applySavedTheme()
installDesktopBehavior({ allowReload: import.meta.env.DEV })
installPressOrigin()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
