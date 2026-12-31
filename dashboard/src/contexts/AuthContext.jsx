import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react'

const AuthContext = createContext(null)

let anonymousSessionPromise = null

async function loadSupabaseClient() {
  const { getSupabaseClient } = await import('../services/supabase')
  return getSupabaseClient()
}

function getOrCreateAnonymousSession(supabase) {
  if (!anonymousSessionPromise) {
    anonymousSessionPromise = (async () => {
      const { data, error } = await supabase.auth.getSession()
      if (error) throw error
      if (data.session) return data.session

      const {
        data: signInData,
        error: signInError,
      } = await supabase.auth.signInAnonymously()
      if (signInError) throw signInError
      if (!signInData.session || !signInData.user) {
        throw new Error('Supabase did not return an authenticated session.')
      }

      return signInData.session
    })().finally(() => {
      anonymousSessionPromise = null
    })
  }

  return anonymousSessionPromise
}

function getAuthErrorMessage(error) {
  const detail =
    error instanceof Error && error.message
      ? error.message
      : 'Please check your Supabase configuration and try again.'
  return `Could not establish an anonymous session. ${detail}`
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const establishSession = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const supabase = await loadSupabaseClient()
      const nextSession = await getOrCreateAnonymousSession(supabase)
      setSession(nextSession)
      setUser(nextSession.user)
    } catch (authError) {
      setSession(null)
      setUser(null)
      setError(getAuthErrorMessage(authError))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let isMounted = true
    let sessionEventVersion = 0
    let subscription

    async function initializeSession() {
      try {
        const supabase = await loadSupabaseClient()
        if (!isMounted) return

        const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
          if (!isMounted) return

          if (event === 'INITIAL_SESSION' && !nextSession) {
            return
          }

          sessionEventVersion += 1
          setSession(nextSession)
          setUser(nextSession?.user ?? null)
          if (nextSession) {
            setError(null)
          } else {
            setError(
              'Your anonymous session is no longer available. Retry to create a new session.',
            )
          }
          setLoading(false)
        })
        subscription = data.subscription

        const initialSessionEventVersion = sessionEventVersion
        try {
          const nextSession = await getOrCreateAnonymousSession(supabase)
          if (!isMounted || sessionEventVersion !== initialSessionEventVersion) {
            return
          }
          setSession(nextSession)
          setUser(nextSession.user)
          setError(null)
          setLoading(false)
        } catch (authError) {
          if (!isMounted || sessionEventVersion !== initialSessionEventVersion) {
            return
          }
          setSession(null)
          setUser(null)
          setError(getAuthErrorMessage(authError))
          setLoading(false)
        }
      } catch (authError) {
        if (!isMounted) return
        setError(getAuthErrorMessage(authError))
        setLoading(false)
      }
    }

    void initializeSession()

    return () => {
      isMounted = false
      subscription?.unsubscribe()
    }
  }, [])

  const retry = useCallback(() => {
    void establishSession()
  }, [establishSession])

  return (
    <AuthContext.Provider value={{ session, user, loading, error, retry }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider.')
  }
  return context
}
