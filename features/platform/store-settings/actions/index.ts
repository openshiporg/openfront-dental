'use server';

import { keystoneClient } from '@/features/dashboard/lib/keystoneClient';
import { revalidatePath } from 'next/cache';
import { normalizeStoreLogoColor } from '../lib/store-logo';
import { sanitizeStoreLogoSvg } from '@/features/keystone/utils/storeLogo';

// The logo lives on the practice settings record (practiceSettings).
export async function getStoreSettings() {
  const query = `
    query GetStoreLogo {
      practiceSettings {
        id
        logoIcon
        logoColor
      }
    }
  `;

  const response = await keystoneClient(query);

  if (!response.success) {
    return { success: false, error: response.error };
  }

  return { success: true, data: response.data?.practiceSettings || null };
}

export async function updateStoreSettings(settingsId: string, data: {
  logoIcon?: string;
  logoColor?: string;
}) {
  // Sanitize SVG before saving to prevent XSS attacks
  const sanitizedData = {
    ...data,
    logoIcon: data.logoIcon ? sanitizeStoreLogoSvg(data.logoIcon) : undefined,
    logoColor:
      data.logoColor === undefined ? undefined : normalizeStoreLogoColor(data.logoColor),
  };

  // If SVG sanitization failed (returned empty string), reject the update
  if (data.logoIcon && !sanitizedData.logoIcon) {
    return { success: false, error: 'Invalid SVG format' };
  }

  const mutation = `
    mutation UpdateStoreLogo($id: ID!, $data: PracticeSettingsUpdateInput!) {
      updatePracticeSettings(where: { id: $id }, data: $data) {
        id
        logoIcon
        logoColor
      }
    }
  `;

  const response = await keystoneClient(mutation, { id: settingsId, data: sanitizedData });

  if (!response.success) {
    return { success: false, error: response.error };
  }

  revalidatePath('/', 'layout');

  return { success: true, data: response.data?.updatePracticeSettings };
}
