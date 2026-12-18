import { pieceCode } from '../../shared/transfer'
import { planCode } from '../../shared/planCode'

// Code 39 characters alternate five bars with four spaces. Three elements are wide.
const patterns: Record<string, string> = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn',
  '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw',
  '8': 'wnnwnnwnn', '9': 'nnwwnnwnn', P: 'nnwnwnnwn', U: 'wwnnnnnnw', '*': 'nwnnwnwnn',
}

// 68 mm at 96 CSS pixels per inch. A full-size narrow element lands on
// one pixel. Even the longest plan number leaves 25 clear units at each end.
const minimumWidth = 257

function encode(code: string) {
  const bars: { x: number; width: number }[] = []
  let x = 0
  for (const symbol of '*' + code + '*') {
    for (const [index, element] of [...patterns[symbol]].entries()) {
      const width = element === 'w' ? 3 : 1
      if (index % 2 === 0) bars.push({ x, width })
      x += width
    }
    x += 1 // One narrow space between symbols
  }
  const span = x - 1
  const ticketWidth = Math.max(minimumWidth, span + 50)
  return { bars, ticketWidth, quiet: (ticketWidth - span) / 2 }
}

export function PlanBarcode({ number, piece }: { number: number; piece?: number }) {
  const code = piece === undefined ? planCode(number) : pieceCode(number, piece)
  const { bars, ticketWidth, quiet } = encode(code)
  return <svg xmlns="http://www.w3.org/2000/svg" className="plan-barcode" role="img"
    aria-label={(piece ? 'Transfer piece ' : 'Batch plan barcode ') + code} viewBox={'0 0 ' + ticketWidth + ' 64'}
    style={{ display: 'block', width: '68mm', maxWidth: '100%', height: 'auto', marginInline: 'auto', breakInside: 'avoid' }}>
    <rect width="100%" height="100%" fill="white"/>
    <g fill="black" shapeRendering="crispEdges">
      {bars.map(bar => <rect key={bar.x} x={bar.x + quiet} y={3} width={bar.width} height={42}/>)}
    </g>
    <text x="50%" y={60} textAnchor="middle" fill="black" fontFamily="monospace"
      fontSize={13} letterSpacing={1.6}>{code}</text>
  </svg>
}
