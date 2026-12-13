import { BookOpen, ChartNoAxesCombined, ChefHat, Package, Settings, Sparkles, Store } from 'lucide-react'
import { logoUrl } from './branding/logos'
import type { Section } from '../shared/settings'
import './navigation.css'

const destinations = [
  ['Point of sale', Store, 'Counter'],
  ['Menu items', BookOpen, 'Items'],
  ['Recipes', ChefHat, 'Recipes'],
  ['Batches', Package, 'Batches'],
  ['Sales', ChartNoAxesCombined, 'Sales'],
] as const
export type Page = typeof destinations[number][0] | Section
type Props = { page: Page; go: (page: Page) => void; ask: () => void }

export function isSettings(page: Page): page is Section {
  return page === 'general' || page === 'receipt' || page === 'branding' || page === 'ai'
}

function MainNavigation({ page, go }: Omit<Props, 'ask'>) {
  return <nav aria-label="Main">
    {destinations.map(([name, Icon, compact]) =>
      <button key={name} aria-label={name} aria-pressed={page === name} onClick={() => go(name)}>
        <Icon/><span className="nav-full">{name}</span><span className="nav-compact">{compact}</span>
      </button>)}
    <button aria-pressed={isSettings(page)} onClick={() => go(isSettings(page) ? page : 'general')}>
      <Settings/> Settings
    </button>
  </nav>
}

function CounterBrand({ logo }: { logo: string }) {
  if (logo === 'aurvenik') return <div className="brand"><img src="/brand.svg" alt=""/>Aurvenik</div>
  return <div className="brand">
    {logo === 'none' ? 'Aurvenik' : <img className="business-logo" src={logoUrl(logo)} alt="Primary logo"/>}
  </div>
}

export function Header({ page, go, ask, logo }: Props & { logo: string }) {
  return <header className="app-header">
    <CounterBrand logo={logo}/>
    <MainNavigation page={page} go={go}/>
    <div className="header-end">
      <span className="local-label"><span/>Local demo</span>
      <button className="ask" onClick={ask}><Sparkles/> Ask AI</button>
    </div>
  </header>
}
