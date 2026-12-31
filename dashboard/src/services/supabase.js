import { createClient } from '@supabase/supabase-js'

let supabaseClient = null

export function getSupabaseClient() {
  if (supabaseClient) {
    return supabaseClient
  }

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
  const supabasePublishableKey =
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error(
      'Missing Supabase configuration. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in dashboard/.env.',
    )
  }

  supabaseClient = createClient(supabaseUrl, supabasePublishableKey)
  return supabaseClient
}

export async function getSupabaseAccessToken(expectedUserId) {
  const { data, error } = await getSupabaseClient().auth.getSession()
  if (error) {
    throw new Error(`Could not retrieve the Supabase session: ${error.message}`)
  }

  const session = data.session
  const accessToken = session?.access_token
  if (!accessToken) {
    throw new Error('No authenticated Supabase session is available.')
  }
  if (!expectedUserId || session.user?.id !== expectedUserId) {
    throw new Error(
      'The authenticated user changed before the request could be sent. Please retry.',
    )
  }

  return accessToken
}
