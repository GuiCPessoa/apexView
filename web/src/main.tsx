import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// fonte servida pelo próprio site (e não pelo Google): a imagem dos stories sai com as letras certas
import '@fontsource/titillium-web/400.css'
import '@fontsource/titillium-web/600.css'
import '@fontsource/titillium-web/700.css'
import '@fontsource/titillium-web/700-italic.css'
import '@fontsource/titillium-web/900.css'
import './index.css'
import { Analytics } from '@vercel/analytics/react'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <Analytics />
  </StrictMode>,
)
