import { useState, useRef, DragEvent, ChangeEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Upload, FileSpreadsheet, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { parseXtbFile, summarize, type XtbParseResult, type ParsedTransaction } from '@/lib/xtb-parser'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { formatCurrency } from '@/lib/utils'

type Phase = 'idle' | 'parsing' | 'previewing' | 'importing' | 'done' | 'error'

export function Import() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)

  const [phase, setPhase] = useState<Phase>('idle')
  const [fileName, setFileName] = useState<string | null>(null)
  const [parseResult, setParseResult] = useState<XtbParseResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [importStats, setImportStats] = useState<{ inserted: number; duplicates: number } | null>(
    null,
  )
  const [dragOver, setDragOver] = useState(false)

  function reset() {
    setPhase('idle')
    setFileName(null)
    setParseResult(null)
    setError(null)
    setImportStats(null)
  }

  async function handleFile(file: File) {
    setError(null)
    setFileName(file.name)
    setPhase('parsing')

    try {
      const result = await parseXtbFile(file)
      setParseResult(result)
      setPhase('previewing')
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Nieznany błąd parsowania')
      setPhase('error')
    }
  }

  function onPick(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    if (f) handleFile(f)
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setDragOver(false)
    const f = e.dataTransfer.files?.[0]
    if (f) handleFile(f)
  }

  async function runImport() {
    if (!parseResult || !user) return
    setPhase('importing')
    setError(null)

    const all: ParsedTransaction[] = [
      ...parseResult.open,
      ...parseResult.closedBuys,
      ...parseResult.closedSells,
      ...parseResult.cash,
    ]

    // Map to DB rows
    const rows = all.map((t) => ({
      user_id: user.id,
      external_id: t.external_id,
      transaction_time: t.transaction_time,
      transaction_date: t.transaction_date,
      type: t.type,
      ticker: t.ticker,
      asset_class: t.asset_class,
      quantity: t.quantity,
      price: t.price,
      currency: t.currency,
      fee: t.fee,
      source_broker: t.source_broker,
      raw_row: t.raw_row,
    }))

    // Wstawiaj batchami po 500 dla bezpieczeństwa
    const BATCH = 500
    let inserted = 0
    for (let i = 0; i < rows.length; i += BATCH) {
      const chunk = rows.slice(i, i + BATCH)
      const { data, error } = await supabase
        .from('transactions')
        .upsert(chunk, {
          onConflict: 'user_id,source_broker,external_id',
          ignoreDuplicates: true,
        })
        .select('id')
      if (error) {
        setError(error.message)
        setPhase('error')
        return
      }
      inserted += data?.length ?? 0
    }

    setImportStats({ inserted, duplicates: rows.length - inserted })
    setPhase('done')
  }

  // ----- RENDER ------------------------------------------------------------

  return (
    <div className="px-10 py-10 max-w-5xl space-y-8">
      <header className="space-y-2">
        <p className="font-mono uppercase tracking-widest text-xs text-muted-foreground">Import</p>
        <h1 className="font-display text-4xl font-medium tracking-tight">
          Wczytaj wyciąg z brokera
        </h1>
        <p className="text-muted-foreground max-w-2xl">
          Aktualnie obsługujemy <span className="text-foreground">XTB</span> (plik Excel z xStation
          → Historia → Eksport). Inne brokery dojdą w kolejnych krokach.
        </p>
      </header>

      {phase === 'idle' && (
        <DropZone
          dragOver={dragOver}
          setDragOver={setDragOver}
          onDrop={onDrop}
          onPick={() => inputRef.current?.click()}
        />
      )}

      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls"
        onChange={onPick}
        className="hidden"
      />

      {phase === 'parsing' && (
        <div className="flex items-center gap-3 text-muted-foreground py-12">
          <Loader2 className="w-5 h-5 animate-spin" />
          Parsowanie pliku <span className="font-mono text-xs">{fileName}</span>…
        </div>
      )}

      {phase === 'error' && (
        <Card className="border-destructive/50">
          <CardHeader>
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-destructive" />
              <CardTitle className="text-xl">Błąd</CardTitle>
            </div>
            <CardDescription>{error}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" onClick={reset}>
              Spróbuj ponownie
            </Button>
          </CardContent>
        </Card>
      )}

      {(phase === 'previewing' || phase === 'importing') && parseResult && (
        <Preview
          result={parseResult}
          fileName={fileName}
          importing={phase === 'importing'}
          onImport={runImport}
          onCancel={reset}
        />
      )}

      {phase === 'done' && importStats && parseResult && (
        <DoneCard
          stats={importStats}
          result={parseResult}
          onAnother={reset}
          onGoDashboard={() => navigate('/portfolio')}
        />
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Subcomponents
// ---------------------------------------------------------------------------

function DropZone({
  dragOver,
  setDragOver,
  onDrop,
  onPick,
}: {
  dragOver: boolean
  setDragOver: (v: boolean) => void
  onDrop: (e: DragEvent<HTMLDivElement>) => void
  onPick: () => void
}) {
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        setDragOver(true)
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={onDrop}
      onClick={onPick}
      className={`
        relative cursor-pointer rounded-xl border-2 border-dashed
        transition-colors p-16 flex flex-col items-center justify-center gap-4 text-center
        ${dragOver ? 'border-primary bg-primary/5' : 'border-border bg-card/30 hover:border-primary/50 hover:bg-card/50'}
      `}
    >
      <div className="w-14 h-14 rounded-full bg-primary/10 text-primary flex items-center justify-center">
        <Upload className="w-6 h-6" />
      </div>
      <div>
        <p className="font-display text-xl">Upuść plik tutaj</p>
        <p className="text-sm text-muted-foreground mt-1">
          lub kliknij, by wybrać plik <span className="font-mono">.xlsx</span> z XTB
        </p>
      </div>
      <Badge variant="muted" className="mt-2">
        Plik jest parsowany lokalnie w przeglądarce — nie wysyłamy go na serwer
      </Badge>
    </div>
  )
}

function Preview({
  result,
  fileName,
  importing,
  onImport,
  onCancel,
}: {
  result: XtbParseResult
  fileName: string | null
  importing: boolean
  onImport: () => void
  onCancel: () => void
}) {
  const s = summarize(result)
  const totalTx =
    result.open.length + result.closedBuys.length + result.closedSells.length + result.cash.length

  const totalDividends = s.cashByType.dividend?.amount ?? 0
  const totalDeposits = s.cashByType.deposit?.amount ?? 0
  const totalWithdrawals = s.cashByType.withdrawal?.amount ?? 0

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <FileSpreadsheet className="w-5 h-5 text-primary" />
              <div>
                <CardTitle className="text-xl">Plik rozpoznany jako XTB</CardTitle>
                <CardDescription className="font-mono text-xs">{fileName}</CardDescription>
              </div>
            </div>
            <Badge variant="primary">XTB</Badge>
          </div>
        </CardHeader>
        <CardContent>
          {result.meta.accountHolder && (
            <dl className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <Meta label="Właściciel" value={result.meta.accountHolder} />
              <Meta label="Konto" value={result.meta.accountId ?? '—'} mono />
              <Meta label="Waluta konta" value={result.meta.accountCurrency ?? '—'} />
              <Meta
                label="Equity"
                value={
                  result.meta.equity != null
                    ? formatCurrency(result.meta.equity, result.meta.accountCurrency ?? 'PLN')
                    : '—'
                }
              />
            </dl>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatTile label="Otwarte pozycje" value={result.open.length} />
        <StatTile label="Zamknięte pozycje" value={result.closedBuys.length} />
        <StatTile label="Unikalne tickery" value={s.uniqueTickers} />
        <StatTile label="Operacje gotówkowe" value={result.cash.length} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Operacje gotówkowe – podsumowanie</CardTitle>
          <CardDescription>Sumy w walucie konta (PLN)</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
            <Meta label="Dywidendy" value={formatCurrency(totalDividends)} success />
            <Meta label="Wpłaty" value={formatCurrency(totalDeposits)} />
            <Meta label="Wypłaty" value={formatCurrency(totalWithdrawals)} />
          </dl>
        </CardContent>
      </Card>

      {result.skipped.length > 0 && (
        <Card className="border-border/50">
          <CardHeader>
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-muted-foreground" />
              <CardTitle className="text-base">
                Pominięto {result.skipped.length} wierszy
              </CardTitle>
            </div>
            <CardDescription>
              Najczęściej: wewnętrzne operacje (Stock sale/purchase, transfer, fractional shares),
              short positions. Nie wpływają na rekonstrukcję portfela.
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      <p className="text-xs text-muted-foreground italic">
        Przy ponownym imporcie tego samego pliku duplikaty zostaną automatycznie pominięte
        (deduplikacja po identyfikatorach z XTB).
      </p>

      <div className="flex gap-3">
        <Button size="lg" onClick={onImport} disabled={importing}>
          {importing ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Importowanie {totalTx} transakcji…
            </>
          ) : (
            `Importuj ${totalTx} transakcji`
          )}
        </Button>
        <Button size="lg" variant="ghost" onClick={onCancel} disabled={importing}>
          Anuluj
        </Button>
      </div>
    </div>
  )
}

function DoneCard({
  stats,
  result,
  onAnother,
  onGoDashboard,
}: {
  stats: { inserted: number; duplicates: number }
  result: XtbParseResult
  onAnother: () => void
  onGoDashboard: () => void
}) {
  return (
    <Card className="border-success/40">
      <CardHeader>
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-success" />
          <CardTitle className="text-2xl">Gotowe</CardTitle>
        </div>
        <CardDescription>
          Z {result.open.length} otwartych pozycji, {result.closedBuys.length} zamkniętych i{' '}
          {result.cash.length} operacji gotówkowych:
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-4 text-sm">
          <div>
            <span className="text-muted-foreground">Dodano: </span>
            <span className="tabular text-success font-medium">{stats.inserted}</span>
          </div>
          <div>
            <span className="text-muted-foreground">Pominięto duplikaty: </span>
            <span className="tabular">{stats.duplicates}</span>
          </div>
        </div>
        <div className="flex gap-3">
          <Button onClick={onGoDashboard}>Zobacz portfel</Button>
          <Button variant="ghost" onClick={onAnother}>
            Wczytaj kolejny plik
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function StatTile({ label, value }: { label: string; value: number | string }) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="tabular text-3xl">{value}</CardTitle>
      </CardHeader>
    </Card>
  )
}

function Meta({
  label,
  value,
  mono,
  success,
}: {
  label: string
  value: string
  mono?: boolean
  success?: boolean
}) {
  return (
    <div>
      <dt className="text-muted-foreground text-xs uppercase tracking-wider">{label}</dt>
      <dd
        className={`mt-1 ${mono ? 'font-mono text-sm' : ''} ${success ? 'text-success' : ''}`}
      >
        {value}
      </dd>
    </div>
  )
}
