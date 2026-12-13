import { createRoot } from 'react-dom/client'
import '@fontsource-variable/dm-sans'
import './styles.css'
import './menu.css'
import './cart.css'
import './panels.css'
import './responsive.css'
import { StaffGate } from './StaffGate'
import { App } from './App'

createRoot(document.getElementById('root')!).render(<StaffGate><App/></StaffGate>)
