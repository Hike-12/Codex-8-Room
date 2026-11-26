import { createRoot } from 'react-dom/client'
import { App } from './components/App'
import '@fontsource-variable/space-grotesk'
import './styles.css'

const root = document.getElementById('root')
if (!root) throw new Error('The app root is missing.')
createRoot(root).render(<App />)
