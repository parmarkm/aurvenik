import { catalog } from '../shared/catalog'

export function Photo({ id, name }: { id: string; name: string }) {
  const index = catalog.findIndex(p => p.id === id && p.name === name)
  if (index < 0) {
    const initials = name.split(' ').slice(0, 2).map(word => Array.from(word)[0]).join('')
    return <span aria-hidden="true" className="photo custom-photo">{initials}</span>
  }
  const x = (index % 3) * 50
  const y = Math.floor(index / 3) * 100 / 3
  return <span aria-hidden="true" className="photo">
    <span style={{ backgroundPosition: x + '% ' + y + '%' }}/>
  </span>
}
