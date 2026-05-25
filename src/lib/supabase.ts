import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Brak zmiennych środowiskowych VITE_SUPABASE_URL lub VITE_SUPABASE_ANON_KEY. Sprawdź plik .env.',
  )
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
})

// Typed shape of the investment profile stored in the `profiles` table.
export type StrategyType = 'defensive' | 'balanced' | 'aggressive'
export type InvestmentGoal = 'retirement' | 'wealth' | 'capital_protection' | 'income' | 'other'

export interface Profile {
  user_id: string
  strategy_type: StrategyType | null
  risk_level: number | null
  horizon_years: number | null
  goal: InvestmentGoal | null
  target_allocation: Record<string, number> | null
  onboarded: boolean
  created_at: string
  updated_at: string
}
