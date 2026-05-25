import { FormEvent, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function Login() {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    const { error } = await signIn(email, password)
    setLoading(false)
    if (error) setError(error)
    else navigate('/dashboard')
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      {/* Editorial left panel */}
      <div className="hidden lg:flex flex-col justify-between p-12 border-r border-border bg-card/30">
        <div className="font-display text-3xl font-medium tracking-tight">
          Smart<span className="text-primary italic">Portfel</span>
        </div>
        <div className="space-y-6">
          <p className="font-display text-5xl font-medium tracking-tight leading-[1.1]">
            Twój portfel,<br />
            <span className="italic text-primary">zrozumiany</span> na nowo.
          </p>
          <p className="text-muted-foreground max-w-md">
            Importuj transakcje z banków i maklerów. Pozwól AI ocenić twoją strategię,
            dywersyfikację i odchylenia od planu.
          </p>
        </div>
        <p className="text-xs text-muted-foreground font-mono uppercase tracking-widest">
          Aplikacja nie stanowi rekomendacji inwestycyjnej.
        </p>
      </div>

      {/* Form */}
      <div className="flex items-center justify-center p-8">
        <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-6">
          <div className="space-y-2">
            <h1 className="font-display text-3xl font-medium tracking-tight">Zaloguj się</h1>
            <p className="text-sm text-muted-foreground">
              Nie masz konta?{' '}
              <Link to="/signup" className="text-primary hover:underline">
                Zarejestruj się
              </Link>
            </p>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Hasło</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>
          </div>

          {error && (
            <div className="text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-md px-3 py-2">
              {error}
            </div>
          )}

          <Button type="submit" disabled={loading} className="w-full" size="lg">
            {loading ? 'Logowanie…' : 'Zaloguj się'}
          </Button>
        </form>
      </div>
    </div>
  )
}
