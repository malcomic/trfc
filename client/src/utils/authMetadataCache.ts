import { getCaptainDirectory, type CaptainDirectoryEntry } from '../api/captains'
import { getPolicy, getPublicPrivacySettings, type PolicyDocument, type PolicySlug, type PublicPrivacySettings } from '../api/policies'
import { getZones, type Zone } from '../api/zones'

let privacySettingsPromise: Promise<PublicPrivacySettings> | null = null
const policyPromises = new Map<PolicySlug, Promise<PolicyDocument>>()
let captainsPromise: Promise<CaptainDirectoryEntry[]> | null = null
let zonesPromise: Promise<Zone[]> | null = null

/** Cached public privacy settings; failed fetches clear the cache so a retry can succeed. */
export function getCachedPrivacySettings(): Promise<PublicPrivacySettings> {
  if (!privacySettingsPromise) {
    privacySettingsPromise = getPublicPrivacySettings().catch((err) => {
      privacySettingsPromise = null
      throw err
    })
  }
  return privacySettingsPromise
}

/** Cached published policy document by slug. */
export function getCachedPolicy(slug: PolicySlug): Promise<PolicyDocument> {
  const existing = policyPromises.get(slug)
  if (existing) return existing
  const next = getPolicy(slug).catch((err) => {
    policyPromises.delete(slug)
    throw err
  })
  policyPromises.set(slug, next)
  return next
}

/** Cached captain directory for the registration picker. */
export function getCachedCaptainDirectory(): Promise<CaptainDirectoryEntry[]> {
  if (!captainsPromise) {
    captainsPromise = getCaptainDirectory().catch((err) => {
      captainsPromise = null
      throw err
    })
  }
  return captainsPromise
}

/** Cached zone list for registration questions. */
export function getCachedZones(): Promise<Zone[]> {
  if (!zonesPromise) {
    zonesPromise = getZones().catch((err) => {
      zonesPromise = null
      throw err
    })
  }
  return zonesPromise
}

/** Warm registration form metadata in the background before redirecting from onboarding. */
export function prefetchRegisterMetadata(): void {
  void getCachedPrivacySettings().catch(() => undefined)
  void getCachedPolicy('privacy-members').catch(() => undefined)
  void getCachedCaptainDirectory().catch(() => undefined)
  void getCachedZones().catch(() => undefined)
}

/** Clear cached promises (used in unit tests). */
export function clearAuthMetadataCache(): void {
  privacySettingsPromise = null
  policyPromises.clear()
  captainsPromise = null
  zonesPromise = null
}
