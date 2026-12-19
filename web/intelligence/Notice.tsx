import { useIntelligence } from './useIntelligence'

// Mounted inside Workspaces only. No polling, notifications or overlays on the sales screen.
export function Notice({ fallback }: { fallback: string }) {
  const { data, failed } = useIntelligence()
  if (failed || data?.stale) return <>{fallback}</>
  const count = data?.snapshot?.signals.filter(item => item.urgent).length
  if (!count) return <>{fallback}</>
  return <>{count} urgent {count === 1 ? 'check' : 'checks'} · Production and materials</>
}
