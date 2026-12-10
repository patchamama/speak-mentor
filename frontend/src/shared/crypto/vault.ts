import { t } from '@/i18n'
// One master password opens every secret stored encrypted in localStorage.
// The password and the decrypted values live only in the in-memory unlock store;
// the one exception is the reminder under HINT_KEY.
import { useSettingsStore, type RemoteProviderId } from '@/stores/settingsStore'
import { useStorageStore } from '@/stores/storageStore'
import { useUnlockStore } from '@/stores/unlockStore'
import { DecryptError, decryptSecret, encryptSecret, type EncryptedSecret } from './secret'

export type SecretId = RemoteProviderId | 'github' | `connection:${string}`

const CONNECTION_PREFIX = 'connection:'

const isConnection = (id: SecretId): id is `connection:${string}` => id.startsWith(CONNECTION_PREFIX)

export function secretName(id: SecretId): string {
  if (!isConnection(id)) return id
  const connectionId = id.slice(CONNECTION_PREFIX.length)
  return useSettingsStore.getState().connections.find((c) => c.id === connectionId)?.name ?? id
}

export const MIN_PASSWORD_LENGTH = 6

/** Only the last characters of the master password are persisted, as a reminder. */
export const HINT_KEY = 'speak-mentor-password-hint'
const HINT_LENGTH = 3

export function getPasswordHint(): string | null {
  return localStorage.getItem(HINT_KEY)
}

export function listStoredSecrets(): { id: SecretId; envelope: EncryptedSecret }[] {
  const providers = Object.entries(useSettingsStore.getState().remoteProviders).flatMap(
    ([id, entry]) =>
      entry?.encryptedApiKey
        ? [{ id: id as SecretId, envelope: entry.encryptedApiKey }]
        : [],
  )
  const connections = useSettingsStore.getState().connections.flatMap((c) =>
    c.encryptedApiKey
      ? [{ id: `${CONNECTION_PREFIX}${c.id}` as SecretId, envelope: c.encryptedApiKey }]
      : [],
  )
  const keys = [...providers, ...connections]
  const github = useStorageStore.getState().github
  return github ? [...keys, { id: 'github', envelope: github.encryptedToken }] : keys
}

function keepInMemory(id: SecretId, value: string): void {
  const unlock = useUnlockStore.getState()
  if (id === 'github') unlock.setGitHubToken(value)
  else if (isConnection(id)) unlock.setConnectionKey(id.slice(CONNECTION_PREFIX.length), value)
  else unlock.setDecryptedKey(id, value)
}

/**
 * Decrypts everything the password opens. Throws when secrets exist and it opens
 * none of them; `failed` lists secrets encrypted with a different password.
 */
export async function unlockVault(password: string): Promise<{ failed: SecretId[] }> {
  const secrets = listStoredSecrets()
  const results = await Promise.allSettled(
    secrets.map(({ envelope }) => decryptSecret(envelope, password)),
  )
  const failed: SecretId[] = []
  results.forEach((result, i) => {
    if (result.status === 'rejected') failed.push(secrets[i].id)
  })
  if (secrets.length > 0 && failed.length === secrets.length) throw new DecryptError()
  results.forEach((result, i) => {
    if (result.status === 'fulfilled') keepInMemory(secrets[i].id, result.value)
  })
  localStorage.setItem(HINT_KEY, password.slice(-HINT_LENGTH))
  useUnlockStore.getState().setMasterPassword(password)
  return { failed }
}

export async function sealSecret(plaintext: string): Promise<EncryptedSecret> {
  const password = useUnlockStore.getState().masterPassword
  if (!password) throw new Error(t('Introduce primero la clave maestra.'))
  return encryptSecret(plaintext, password)
}

/** Re-encrypts a secret saved with another password under the master password. */
export async function migrateSecret(id: SecretId, oldPassword: string): Promise<void> {
  const secret = listStoredSecrets().find((s) => s.id === id)
  if (!secret) return
  const value = await decryptSecret(secret.envelope, oldPassword)
  const envelope = await sealSecret(value)
  if (id === 'github') {
    const { github, setGitHub } = useStorageStore.getState()
    if (github) setGitHub({ ...github, encryptedToken: envelope })
  } else if (isConnection(id)) {
    const { connections, saveConnection } = useSettingsStore.getState()
    const connection = connections.find((c) => `${CONNECTION_PREFIX}${c.id}` === id)
    if (connection) saveConnection({ ...connection, encryptedApiKey: envelope })
  } else {
    useSettingsStore.getState().updateRemoteProvider(id, { encryptedApiKey: envelope })
  }
  keepInMemory(id, value)
}
