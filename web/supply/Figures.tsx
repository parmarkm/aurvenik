const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
export const price = (amount: number) => rupees.format(amount / 100)

export function Figures({ values }: { values: Record<string, string | number> }) {
  return <dl className="supply-figures">
    {Object.entries(values).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
  </dl>
}
