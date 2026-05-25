import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'

/**
 * Placeholder onboarding - full multi-step flow ships in Step 2.
 * For now we let the user mark themselves as onboarded with a single click
 * so the rest of the app is reachable for testing.
 */
export function Onboarding() {
  const { user, refreshProfile } = useAuth()
  const navigate = useNavigate()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function quickComplete() {
    if (!user) return
    setSaving(true)
    setError(null)
    const { error } = await supabase.from('profiles').upsert({
      user_id: user.id,
      onboarded: true,
      strategy_type: 'balanced',
      risk_level: 5,
      horizon_years: 10,
      goal: 'wealth',
      target_allocation: { defensive: 30, balanced: 40, aggressive: 30 },
    })
    setSaving(false)
    if (error) setError(error.message)
    else {
      await refreshProfile()
      navigate('/dashboard')
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-8 py-16 space-y-8">
      <div className="space-y-3">
        <p className="font-mono uppercase tracking-widest text-xs text-primary">Krok 1 z N</p>
        <h1 className="font-display text-4xl font-medium tracking-tight">Witaj w SmartPortfel</h1>
        <p className="text-muted-foreground">
          Pełny onboarding profilu inwestycyjnego pojawi się w kroku 2 budowy.
          Na razie kliknij poniżej, by ustawić profil domyślny i przejść dalej.
        </p>
      </div>

      <div className="rounded-lg border border-border bg-card/60 p-6 space-y-3">
        <h2 className="font-display text-xl">Profil domyślny (do edycji później)</h2>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <dt className="text-muted-foreground">Strategia</dt>
          <dd>Umiarkowana</dd>
          <dt className="text-muted-foreground">Poziom ryzyka</dt>
          <dd className="tabular">5 / 10</dd>
          <dt className="text-muted-foreground">Horyzont</dt>
          <dd>10 lat</dd>
          <dt className="text-muted-foreground">Cel</dt>
          <dd>Budowa majątku</dd>
        </dl>
      </div>

      {error && (
        <div className="text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-md px-3 py-2">
          {error}
        </div>
      )}

      <Button onClick={quickComplete} disabled={saving} size="lg">
        {saving ? 'Zapisywanie…' : 'Ustaw profil i przejdź dalej'}
      </Button>
    </div>
  )
}
