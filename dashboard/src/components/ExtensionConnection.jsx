import { useEffect, useState } from 'react'
import {
  generateExtensionPairingCode,
  getExtensionDevices,
  revokeExtensionDevice,
} from '../services/api'

function formatDate(value) {
  if (!value) return 'Never'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Unknown' : date.toLocaleString()
}

function ExtensionConnection({ userId }) {
  const [devices, setDevices] = useState([])
  const [isLoadingDevices, setIsLoadingDevices] = useState(true)
  const [isGenerating, setIsGenerating] = useState(false)
  const [revokingDeviceId, setRevokingDeviceId] = useState(null)
  const [pairingCode, setPairingCode] = useState('')
  const [expiresAt, setExpiresAt] = useState('')
  const [now, setNow] = useState(Date.now())
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let isMounted = true

    async function loadDevices() {
      try {
        setIsLoadingDevices(true)
        const nextDevices = await getExtensionDevices(userId)
        if (isMounted) setDevices(nextDevices)
      } catch (loadError) {
        if (isMounted) {
          setError(loadError.message || 'Could not load paired extensions.')
        }
      } finally {
        if (isMounted) setIsLoadingDevices(false)
      }
    }

    loadDevices()
    return () => {
      isMounted = false
    }
  }, [userId])

  useEffect(() => {
    if (!expiresAt) return undefined
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [expiresAt])

  const codeExpired =
    !expiresAt || Date.parse(expiresAt) <= now
  const activeDevices = devices.filter((device) => !device.revokedAt)

  async function handleGenerateCode() {
    setIsGenerating(true)
    setError('')
    setNotice('')
    try {
      const response = await generateExtensionPairingCode(userId)
      setPairingCode(response.pairingCode)
      setExpiresAt(response.expiresAt)
      setNow(Date.now())
      setNotice('Enter this code in the SpoilerShield Chrome extension.')
    } catch (generateError) {
      setError(generateError.message || 'Could not generate a pairing code.')
    } finally {
      setIsGenerating(false)
    }
  }

  async function handleRevoke(deviceId) {
    setRevokingDeviceId(deviceId)
    setError('')
    setNotice('')
    try {
      await revokeExtensionDevice(deviceId, userId)
      setDevices((current) =>
        current.map((device) =>
          device.deviceId === deviceId
            ? { ...device, revokedAt: new Date().toISOString() }
            : device,
        ),
      )
      setNotice('Extension disconnected. Its credential can no longer be used.')
    } catch (revokeError) {
      setError(revokeError.message || 'Could not revoke this extension.')
    } finally {
      setRevokingDeviceId(null)
    }
  }

  return (
    <section className="rounded-lg border border-[#292929] bg-[#111111] p-4 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-sm font-bold text-white">Connect Chrome extension</h3>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#a7a7a7]">
            Generate a temporary code and enter it in the extension popup. Each
            paired installation uses this dashboard account&apos;s protected shows.
          </p>
        </div>
        <button
          type="button"
          onClick={handleGenerateCode}
          disabled={isGenerating}
          className="inline-flex shrink-0 items-center justify-center rounded-md bg-[#FEFE2F] px-3 py-2 text-xs font-bold text-black transition-colors hover:bg-[#f1f12b] disabled:cursor-wait disabled:opacity-60"
        >
          {isGenerating
            ? 'Generating…'
            : pairingCode && !codeExpired
              ? 'Generate another code'
              : 'Generate pairing code'}
        </button>
      </div>

      {pairingCode && (
        <div className="mt-4 rounded-md border border-[#393916] bg-[#151508] p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#FEFE2F]">
            Temporary pairing code
          </p>
          <p
            className={`mt-1 font-mono text-xl font-bold tracking-[0.16em] ${
              codeExpired ? 'text-[#888888] line-through' : 'text-white'
            }`}
            aria-live="polite"
          >
            {pairingCode}
          </p>
          <p className="mt-1 text-[10px] text-[#a7a7a7]">
            {codeExpired
              ? 'This code has expired. Generate another to connect.'
              : `Expires ${formatDate(expiresAt)}.`}
          </p>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 text-xs text-rose-300">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-3 text-xs text-emerald-300">
          {notice}
        </p>
      )}

      <div className="mt-4 border-t border-[#292929] pt-3">
        <h4 className="text-xs font-semibold text-white">
          Paired installations
        </h4>
        {isLoadingDevices ? (
          <p className="mt-2 text-xs text-[#888888]">Loading extensions…</p>
        ) : activeDevices.length === 0 ? (
          <p className="mt-2 text-xs text-[#888888]">No active extensions.</p>
        ) : (
          <ul className="mt-2 divide-y divide-[#242424]">
            {activeDevices.map((device) => (
              <li
                key={device.deviceId}
                className="flex flex-col gap-2 py-2 sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="text-[11px] text-[#b8b8b8]">
                  Connected {formatDate(device.createdAt)}
                  <span className="block text-[10px] text-[#777777]">
                    Last used {formatDate(device.lastUsedAt)}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => handleRevoke(device.deviceId)}
                  disabled={revokingDeviceId === device.deviceId}
                  className="w-fit rounded-md border border-[#555555] px-2.5 py-1.5 text-[10px] font-semibold text-[#dddddd] transition-colors hover:border-rose-400 hover:text-rose-300 disabled:cursor-wait disabled:opacity-60"
                >
                  {revokingDeviceId === device.deviceId
                    ? 'Disconnecting…'
                    : 'Revoke'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

export default ExtensionConnection
