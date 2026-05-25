import { useAuth } from '@/contexts/AuthContext'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'

export function Settings() {
  const { user, profile } = useAuth()
  return (
    <div className="px-10 py-10 max-w-3xl space-y-6">
      <header className="space-y-2">
        <p className="font-mono uppercase tracking-widest text-xs text-muted-foreground">Ustawienia</p>
        <h1 className="font-display text-4xl font-medium tracking-tight">Konto i profil</h1>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Konto</CardTitle>
          <CardDescription>{user?.email}</CardDescription>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Profil inwestycyjny</CardTitle>
          <CardDescription>Edycja w pełnym onboardingu (krok 2 budowy).</CardDescription>
        </CardHeader>
        <CardContent>
          <pre className="text-xs text-muted-foreground overflow-auto">
            {JSON.stringify(profile, null, 2)}
          </pre>
        </CardContent>
      </Card>
    </div>
  )
}
