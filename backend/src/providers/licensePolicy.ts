import type { LicenseCheckResult } from './types.js';

const CC_LICENSE_PATTERNS: { match: RegExp; name: string; isPublicDomain?: boolean }[] = [
  { match: /creativecommons\.org\/publicdomain\/zero/i, name: 'CC0 1.0 Public Domain', isPublicDomain: true },
  { match: /creativecommons\.org\/publicdomain\/mark/i, name: 'Public Domain Mark 1.0', isPublicDomain: true },
  { match: /creativecommons\.org\/licenses\/by-nc-nd/i, name: 'Creative Commons BY-NC-ND' },
  { match: /creativecommons\.org\/licenses\/by-nc-sa/i, name: 'Creative Commons BY-NC-SA' },
  { match: /creativecommons\.org\/licenses\/by-nc/i, name: 'Creative Commons BY-NC' },
  { match: /creativecommons\.org\/licenses\/by-nd/i, name: 'Creative Commons BY-ND' },
  { match: /creativecommons\.org\/licenses\/by-sa/i, name: 'Creative Commons BY-SA' },
  { match: /creativecommons\.org\/licenses\/by/i, name: 'Creative Commons BY' },
];

export function verifyCreativeCommonsOrDirectLicense(input: {
  licenseUrl?: string | null;
  licenseName?: string | null;
  allowDownloadFlag?: boolean;
  copyrightStatus?: LicenseCheckResult['copyrightStatus'];
}): LicenseCheckResult {
  if (input.copyrightStatus === 'suspended' || input.copyrightStatus === 'pending_review') {
    return {
      allowedToStream: false,
      allowedToDownload: false,
      licenseName: input.licenseName || 'Restricted',
      licenseUrl: input.licenseUrl || null,
      copyrightStatus: input.copyrightStatus,
      requiresAttribution: true,
      reason: `Track status is ${input.copyrightStatus}`,
    };
  }

  if (input.copyrightStatus === 'artist_owned' || input.copyrightStatus === 'licensed_catalog') {
    return {
      allowedToStream: true,
      allowedToDownload: Boolean(input.allowDownloadFlag),
      licenseName:
        input.licenseName ||
        (input.copyrightStatus === 'artist_owned'
          ? 'Artist Direct Distribution License'
          : 'MUNICTRIS Licensed Catalog'),
      licenseUrl: input.licenseUrl || null,
      copyrightStatus: input.copyrightStatus,
      requiresAttribution: true,
    };
  }

  const url = (input.licenseUrl || '').trim();
  for (const rule of CC_LICENSE_PATTERNS) {
    if (rule.match.test(url)) {
      return {
        allowedToStream: true,
        allowedToDownload: input.allowDownloadFlag !== false,
        licenseName: input.licenseName || rule.name,
        licenseUrl: url,
        copyrightStatus: rule.isPublicDomain ? 'public_domain' : 'verified_cc',
        requiresAttribution: !rule.isPublicDomain,
      };
    }
  }

  return {
    allowedToStream: false,
    allowedToDownload: false,
    licenseName: input.licenseName || 'Unverified License',
    licenseUrl: url || null,
    copyrightStatus: 'pending_review',
    requiresAttribution: true,
    reason: 'No recognized Creative Commons, Public Domain, or verified artist distribution license URL.',
  };
}
