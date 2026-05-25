import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { useAuth } from '@/contexts/AuthContext'

export function Dashboard() {
  const { profile, user } = useAuth()

  return (
    <div className="px-10 py-10 space-y-8 max-w-7xl">
      <header className="space-y-2">
        <p className="font-mono uppercase tracking-widest text-xs text-muted-foreground">
          Dashboard
        </p>
        <h1 className="font-display text-4xl font-medium tracking-tight">
          Dzień dobry<span className="italic text-primary">.</span>
        </h1>
        <p className="text-muted-foreground text-sm">{user?.email}</p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader>
            <CardDescription>Wartość portfela</CardDescription>
            <CardTitle className="tabular">— zł</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Zaimportuj transakcje, by zobaczyć dane.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>Zmiana (30 dni)</CardDescription>
            <CardTitle className="tabular">— %</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>Liczba pozycji</CardDescription>
            <CardTitle className="tabular">0</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Twój profil</CardTitle>
          <CardDescription>Można edytować w Ustawieniach</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <dt className="text-muted-foreground text-xs uppercase tracking-wider">Strategia</dt>
              <dd className="mt-1">{profile?.strategy_type ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs uppercase tracking-wider">Ryzyko</dt>
              <dd className="mt-1 tabular">{profile?.risk_level ?? '—'} / 10</dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs uppercase tracking-wider">Horyzont</dt>
              <dd className="mt-1 tabular">{profile?.horizon_years ?? '—'} lat</dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs uppercase tracking-wider">Cel</dt>
              <dd className="mt-1">{profile?.goal ?? '—'}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground italic">
        SmartPortfel nie stanowi rekomendacji inwestycyjnej.
      </p>
    </div>
  )
}
