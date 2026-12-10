import type { DatabaseAdapter } from '../db/connection.js';
import { DeezerProvider } from './deezerProvider.js';
import { InternetArchiveProvider } from './internetArchiveProvider.js';
import { JamendoProvider } from './jamendoProvider.js';
import { LocalUploadProvider } from './localUploadProvider.js';
import type { MusicProviderAdapter, ProviderHealth } from './types.js';

const localUpload = new LocalUploadProvider();
const deezer = new DeezerProvider();
const internetArchive = new InternetArchiveProvider();
const jamendo = new JamendoProvider();

export const providerAdapters: MusicProviderAdapter[] = [
  localUpload,
  deezer,
  internetArchive,
  jamendo,
];

export function getProviderAdapter(providerId: string): MusicProviderAdapter | undefined {
  return providerAdapters.find((p) => p.id === providerId);
}

export async function syncProvidersHealth(db: DatabaseAdapter): Promise<ProviderHealth[]> {
  const healths = await Promise.all(providerAdapters.map((p) => p.getHealth()));
  const now = new Date().toISOString();

  for (const h of healths) {
    await db.run(
      `INSERT INTO providers (id, name, adapter_type, enabled, config_status, requires_env_keys, license_policy, last_checked_at, last_error)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         adapter_type = excluded.adapter_type,
         config_status = excluded.config_status,
         requires_env_keys = excluded.requires_env_keys,
         license_policy = excluded.license_policy,
         last_checked_at = excluded.last_checked_at,
         last_error = excluded.last_error`,
      [
        h.providerId,
        h.name,
        h.adapterType,
        h.enabled ? 1 : 0,
        h.configStatus,
        JSON.stringify(h.requiresEnvKeys),
        h.licensePolicy,
        now,
        h.lastError ?? null,
      ],
    );
  }
  return healths;
}
