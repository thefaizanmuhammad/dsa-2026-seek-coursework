import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'

const isAdmin =
  ['/admin', '/admin/'].includes(location.pathname) &&
  ['localhost', '127.0.0.1'].includes(location.hostname)
const root = createRoot(document.getElementById('root')!)
if (import.meta.env.VITE_PUBLIC_DEMO !== 'true' && isAdmin) {
  root.render(<p role="status">Loading…</p>)
  import('./Admin')
    .then(({ default: Admin }) =>
      root.render(
        <StrictMode>
          <Admin />
        </StrictMode>,
      ),
    )
    .catch(() =>
      root.render(
        <p role="alert">
          Administration is unavailable. <a href="/">Back to library</a>
        </p>,
      ),
    )
} else
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
