import * as XLSX from 'xlsx'

// ---------------------------------------------------------------------------
// Typy
// ---------------------------------------------------------------------------

export type TxType =
  | 'buy'
  | 'sell'
  | 'dividend'
  | 'deposit'
  | 'withdrawal'
  | 'fee'
  | 'split'
  | 'other'

export interface ParsedTransaction {
  external_id: string
  transaction_time: string // ISO
  transaction_date: string // YYYY-MM-DD
  type: TxType
  ticker: string | null
  asset_class: string | null
  quantity: number | null
  price: number | null
  currency: string
  fee: number
  source_broker: 'xtb'
  raw_row: Record<string, unknown>
}

export interface XtbParseResult {
  open: ParsedTransaction[]
  closedBuys: ParsedTransaction[]
  closedSells: ParsedTransaction[]
  cash: ParsedTransaction[]
  meta: {
    accountId: string | null
    accountCurrency: string | null
    accountHolder: string | null
    balance: number | null
    equity: number | null
  }
  skipped: { reason: string; row: unknown }[]
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function detectAssetClass(symbol: string | null | undefined): string {
  if (!symbol) return 'unknown'
  const suffix = symbol.split('.').pop()?.toUpperCase()
  const map: Record<string, string> = {
    PL: 'stock_pl',
    US: 'stock_us',
    UK: 'stock_uk_or_etf',
    CH: 'stock_ch',
    NL: 'stock_nl',
    DE: 'stock_de',
    FR: 'stock_fr',
    IT: 'stock_it',
    ES: 'stock_es',
  }
  return suffix ? map[suffix] ?? 'other' : 'other'
}

function detectCurrency(symbol: string | null | undefined): string {
  if (!symbol) return 'PLN'
  const suffix = symbol.split('.').pop()?.toUpperCase()
  const map: Record<string, string> = {
    PL: 'PLN',
    US: 'USD',
    UK: 'GBP',
    CH: 'CHF',
    NL: 'EUR',
    DE: 'EUR',
    FR: 'EUR',
    IT: 'EUR',
    ES: 'EUR',
  }
  return suffix ? map[suffix] ?? 'PLN' : 'PLN'
}

function toIsoDate(v: unknown): string | null {
  if (!v) return null
  if (v instanceof Date) return v.toISOString()
  if (typeof v === 'string') {
    const d = new Date(v)
    if (!isNaN(d.getTime())) return d.toISOString()
  }
  if (typeof v === 'number') {
    // Excel serial date fallback (1900 epoch)
    const epoch = new Date(Date.UTC(1899, 11, 30))
    return new Date(epoch.getTime() + v * 86400000).toISOString()
  }
  return null
}

function toNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  if (typeof v === 'number') return v
  if (typeof v === 'string') {
    const cleaned = v.replace(/\s/g, '').replace(',', '.')
    const n = parseFloat(cleaned)
    return isNaN(n) ? null : n
  }
  return null
}

/**
 * Find the row index that contains the column headers by scanning for a row
 * that starts (after empty cells) with a known header word.
 */
function findHeaderRow(rows: unknown[][], firstHeader: string): number {
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const row = rows[i]
    if (!row) continue
    for (const cell of row) {
      if (typeof cell === 'string' && cell.trim() === firstHeader) return i
      if (typeof cell === 'string' && cell.trim() !== '') break // first non-empty wasn't header
    }
  }
  return -1
}

/**
 * Build a {headerName: columnIndex} map from a header row, ignoring empties.
 */
function headerMap(row: unknown[]): Record<string, number> {
  const map: Record<string, number> = {}
  row.forEach((cell, idx) => {
    if (typeof cell === 'string' && cell.trim()) {
      map[cell.trim()] = idx
    }
  })
  return map
}

// ---------------------------------------------------------------------------
// Main entry
// ---------------------------------------------------------------------------

export async function parseXtbFile(file: File): Promise<XtbParseResult> {
  const buffer = await file.arrayBuffer()
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true })

  const result: XtbParseResult = {
    open: [],
    closedBuys: [],
    closedSells: [],
    cash: [],
    meta: {
      accountId: null,
      accountCurrency: null,
      accountHolder: null,
      balance: null,
      equity: null,
    },
    skipped: [],
  }

  // Heurystyka identyfikacji XTB – obecność tych sheetów
  const requiredSheets = ['CLOSED POSITION HISTORY', 'CASH OPERATION HISTORY']
  const hasRequired = requiredSheets.every((s) =>
    wb.SheetNames.some((sn) => sn.trim() === s.trim()),
  )
  if (!hasRequired) {
    throw new Error(
      'Plik nie wygląda na wyciąg z XTB. Oczekiwane arkusze: ' + requiredSheets.join(', '),
    )
  }

  // ---------- META: konto, balance ----------
  // Pierwszy sheet zwykle zawiera "Name and surname", "Account", "Currency", "Balance", "Equity"
  const firstSheet = wb.Sheets[wb.SheetNames[0]]
  const firstRows = XLSX.utils.sheet_to_json<unknown[]>(firstSheet, { header: 1, defval: null }) as unknown[][]
  for (let i = 0; i < Math.min(firstRows.length, 15); i++) {
    const row = firstRows[i] ?? []
    const next = firstRows[i + 1] ?? []
    row.forEach((cell, idx) => {
      if (typeof cell !== 'string') return
      const label = cell.trim()
      const value = next[idx]
      if (label === 'Name and surname' && typeof value === 'string') result.meta.accountHolder = value
      if (label === 'Account' && value != null) result.meta.accountId = String(value)
      if (label === 'Currency' && typeof value === 'string') result.meta.accountCurrency = value
      if (label === 'Balance' && typeof value === 'number') result.meta.balance = value
      if (label === 'Equity' && typeof value === 'number') result.meta.equity = value
    })
  }

  // ---------- OPEN POSITION ----------
  const openSheetName = wb.SheetNames.find((n) => n.startsWith('OPEN POSITION'))
  if (openSheetName) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[openSheetName], {
      header: 1,
      defval: null,
    }) as unknown[][]
    const headerIdx = findHeaderRow(rows, 'Position')
    if (headerIdx >= 0) {
      const cols = headerMap(rows[headerIdx])
      for (let i = headerIdx + 1; i < rows.length; i++) {
        const row = rows[i]
        if (!row || typeof row[cols['Position']] !== 'number') continue
        const positionId = String(row[cols['Position']])
        const symbol = (row[cols['Symbol']] as string) ?? null
        const type = (row[cols['Type']] as string)?.toUpperCase()
        const volume = toNumber(row[cols['Volume']])
        const openTime = toIsoDate(row[cols['Open time']])
        const openPrice = toNumber(row[cols['Open price']])
        const commission = toNumber(row[cols['Commission']]) ?? 0

        if (type === 'SELL') {
          result.skipped.push({ reason: 'short position (SELL) – nieobsługiwane w MVP', row })
          continue
        }
        if (!openTime || volume == null || openPrice == null) {
          result.skipped.push({ reason: 'brak kluczowych danych w OPEN POSITION', row })
          continue
        }

        result.open.push({
          external_id: `xtb_open_${positionId}`,
          transaction_time: openTime,
          transaction_date: openTime.slice(0, 10),
          type: 'buy',
          ticker: symbol,
          asset_class: detectAssetClass(symbol),
          quantity: volume,
          price: openPrice,
          currency: detectCurrency(symbol),
          fee: commission,
          source_broker: 'xtb',
          raw_row: { sheet: 'OPEN POSITION', position_id: positionId },
        })
      }
    }
  }

  // ---------- CLOSED POSITION HISTORY ----------
  const closedSheetName = wb.SheetNames.find((n) => n.trim() === 'CLOSED POSITION HISTORY')
  if (closedSheetName) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[closedSheetName], {
      header: 1,
      defval: null,
    }) as unknown[][]
    const headerIdx = findHeaderRow(rows, 'Position')
    if (headerIdx >= 0) {
      const cols = headerMap(rows[headerIdx])
      for (let i = headerIdx + 1; i < rows.length; i++) {
        const row = rows[i]
        if (!row || typeof row[cols['Position']] !== 'number') continue
        const positionId = String(row[cols['Position']])
        const symbol = (row[cols['Symbol']] as string) ?? null
        const type = (row[cols['Type']] as string)?.toUpperCase()
        const volume = toNumber(row[cols['Volume']])
        const openTime = toIsoDate(row[cols['Open time']])
        const openPrice = toNumber(row[cols['Open price']])
        const closeTime = toIsoDate(row[cols['Close time']])
        const closePrice = toNumber(row[cols['Close price']])
        const commission = toNumber(row[cols['Commission']]) ?? 0

        if (type === 'SELL') {
          result.skipped.push({ reason: 'short position w CLOSED – nieobsługiwane w MVP', row })
          continue
        }
        if (!openTime || !closeTime || volume == null) {
          result.skipped.push({ reason: 'brak kluczowych danych w CLOSED', row })
          continue
        }

        const assetClass = detectAssetClass(symbol)
        const currency = detectCurrency(symbol)

        // BUY (open)
        result.closedBuys.push({
          external_id: `xtb_closed_${positionId}_buy`,
          transaction_time: openTime,
          transaction_date: openTime.slice(0, 10),
          type: 'buy',
          ticker: symbol,
          asset_class: assetClass,
          quantity: volume,
          price: openPrice,
          currency,
          fee: commission / 2,
          source_broker: 'xtb',
          raw_row: { sheet: 'CLOSED POSITION', position_id: positionId, side: 'open' },
        })

        // SELL (close)
        result.closedSells.push({
          external_id: `xtb_closed_${positionId}_sell`,
          transaction_time: closeTime,
          transaction_date: closeTime.slice(0, 10),
          type: 'sell',
          ticker: symbol,
          asset_class: assetClass,
          quantity: volume,
          price: closePrice,
          currency,
          fee: commission / 2,
          source_broker: 'xtb',
          raw_row: { sheet: 'CLOSED POSITION', position_id: positionId, side: 'close' },
        })
      }
    }
  }

  // ---------- CASH OPERATION HISTORY ----------
  const cashSheetName = wb.SheetNames.find((n) => n.trim() === 'CASH OPERATION HISTORY')
  if (cashSheetName) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[cashSheetName], {
      header: 1,
      defval: null,
    }) as unknown[][]
    const headerIdx = findHeaderRow(rows, 'ID')
    if (headerIdx >= 0) {
      const cols = headerMap(rows[headerIdx])
      const SKIP_TYPES = new Set([
        'Stock sale',
        'Stock purchase',
        'close trade',
        'fractional shares',
        'transfer', // ambiguous – often stock transfer, not cash
      ])
      const TYPE_MAP: Record<string, TxType> = {
        DIVIDENT: 'dividend',
        'Withholding Tax': 'fee',
        deposit: 'deposit',
        'IKZE Deposit': 'deposit',
        withdrawal: 'withdrawal',
        'Free-funds Interest': 'other',
        'Free-funds Interest Tax': 'fee',
      }

      for (let i = headerIdx + 1; i < rows.length; i++) {
        const row = rows[i]
        if (!row || typeof row[cols['ID']] !== 'number') continue
        const id = String(row[cols['ID']])
        const opType = (row[cols['Type']] as string)?.trim()
        const time = toIsoDate(row[cols['Time']])
        const symbol = (row[cols['Symbol']] as string) ?? null
        const amount = toNumber(row[cols['Amount']])
        const comment = (row[cols['Comment']] as string) ?? ''

        if (!opType || SKIP_TYPES.has(opType)) {
          if (opType) result.skipped.push({ reason: `pominięty typ cash: ${opType}`, row })
          continue
        }
        const txType = TYPE_MAP[opType]
        if (!txType || !time || amount == null) {
          result.skipped.push({ reason: `nieznany cash op: ${opType}`, row })
          continue
        }

        result.cash.push({
          external_id: `xtb_cash_${id}`,
          transaction_time: time,
          transaction_date: time.slice(0, 10),
          type: txType,
          ticker: symbol,
          asset_class: symbol ? detectAssetClass(symbol) : null,
          quantity: null,
          price: null,
          currency: 'PLN', // CASH OPERATION amounts są w walucie konta (PLN)
          fee: 0,
          source_broker: 'xtb',
          raw_row: {
            sheet: 'CASH OPERATION',
            op_type: opType,
            amount,
            comment,
          },
        })
      }
    }
  }

  return result
}

export function summarize(r: XtbParseResult) {
  const totalCashByType = r.cash.reduce<Record<string, { count: number; amount: number }>>(
    (acc, t) => {
      const key = t.type
      const amt = ((t.raw_row as Record<string, unknown>).amount as number) ?? 0
      acc[key] = acc[key] ?? { count: 0, amount: 0 }
      acc[key].count++
      acc[key].amount += amt
      return acc
    },
    {},
  )
  return {
    openCount: r.open.length,
    closedPairs: r.closedBuys.length,
    cashCount: r.cash.length,
    skipped: r.skipped.length,
    cashByType: totalCashByType,
    uniqueTickers: new Set(
      [...r.open, ...r.closedBuys].map((t) => t.ticker).filter(Boolean),
    ).size,
  }
}
