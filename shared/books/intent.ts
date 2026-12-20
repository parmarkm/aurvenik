export type BookIntent = { action: 'chart' | 'account' | 'period' | 'periods' | 'history' | 'opening' | 'journal' | 'entries' | 'reverse' | 'lock' | 'trial'; fields?: Record<string, string> }
