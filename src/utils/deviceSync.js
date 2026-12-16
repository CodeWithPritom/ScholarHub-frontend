/**
 * deviceSync.js — Silent Background Device Synchronization
 * 
 * Ensures every authenticated user has a registered device entry in `user_devices`.
 * Solves the gap where users logging in via Supabase Email Confirmation links
 * bypass the Auth.jsx device registration flow, causing AI features to fail
 * with "Unregistered device" errors.
 * 
 * This module is designed to be called from App.jsx's onAuthStateChange listener
 * and runs silently in the background without interrupting the user experience.
 */

import { toast } from 'sonner';
import { supabase } from '../supabaseClient';
import { BASE_URL, fetchWithTimeout } from './api';
import { getSessionAccessTokenSafe } from './workspaceCache';

/** localStorage key for device ID — must match Auth.jsx and ResearchPage.jsx */
const DEVICE_ID_KEY = 'scholarhub_device_id';

const SYNC_COOLDOWN_MS = 5 * 60 * 1000;
const FRESH_LOGIN_DEDUP_MS = 3000;

/** Shared in-flight promise and session cooldown cache */
let _syncPromise = null;
let _lastSyncedKey = '';
let _lastSyncedAt = 0;
let _lastFreshLoginAt = 0;
let _lastSyncedResult = null;

export function resetDeviceSyncCache() {
  _syncPromise = null;
  _lastSyncedKey = '';
  _lastSyncedAt = 0;
  _lastFreshLoginAt = 0;
  _lastSyncedResult = null;
}

/**
 * Gets or generates a stable device ID from localStorage.
 * @returns {string} The device ID (UUID v4)
 */
export function getOrCreateDeviceId() {
  let deviceId = localStorage.getItem(DEVICE_ID_KEY);
  if (!deviceId) {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      deviceId = crypto.randomUUID();
    } else {
      // Fallback UUID v4 generator for non-secure contexts
      deviceId = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
        const r = Math.random() * 16 | 0;
        const v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
      });
    }
    localStorage.setItem(DEVICE_ID_KEY, deviceId);
  }
  return deviceId;

}

/**
 * Derives a human-readable device name from the User-Agent string.
 * Mirrors the logic in Auth.jsx for consistency.
 * @returns {string} Device name label
 */
function getDeviceName() {
  const ua = window.navigator.userAgent;
  if (ua.includes('Mobi') || ua.includes('Android')) return 'Mobile Device';
  if (ua.includes('Windows')) return 'Windows PC';
  if (ua.includes('Mac')) return 'Mac';
  if (ua.includes('Linux')) return 'Linux PC';
  return 'Unknown Device';
}

/**
 * Ensures the current device is registered via server-side Tiered Multi-Session enforcement
 * (Free: 2, Starter: 3, Pro/Lab Pro: 4) with smooth oldest-device eviction and SESSION_EVICTED detection.
 *
 * @param {string} userId - The authenticated user's UUID
 * @param {{ freshLogin?: boolean }} [options]
 * @returns {Promise<{synced: boolean, deviceId: string, tier?: string, maxDevices?: number, evictedOldest?: boolean, evicted?: boolean}>}
 */
export async function ensureDeviceIsRegistered(userId, options = {}) {
  if (!userId) return { synced: false, deviceId: null };

  const deviceId = getOrCreateDeviceId();
  const syncKey = `${userId}:${deviceId}`;
  const isFreshLogin = Boolean(options?.freshLogin);
  const now = Date.now();

  if (
    _lastSyncedResult &&
    _lastSyncedKey === syncKey &&
    !isFreshLogin &&
    now - _lastSyncedAt < SYNC_COOLDOWN_MS
  ) {
    return _lastSyncedResult;
  }

  if (
    _lastSyncedResult &&
    _lastSyncedKey === syncKey &&
    isFreshLogin &&
    now - _lastFreshLoginAt < FRESH_LOGIN_DEDUP_MS
  ) {
    return _lastSyncedResult;
  }

  // Coalesce concurrent callers into one network request
  if (_syncPromise) {
    return _syncPromise;
  }

  _syncPromise = (async () => {
    try {
      const token = await getSessionAccessTokenSafe();
      if (!token) {
        return { synced: false, deviceId };
      }

      const res = await fetchWithTimeout(
        `${BASE_URL}/api/auth/device/sync`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            device_id: deviceId,
            device_name: getDeviceName(),
            fresh_login: isFreshLogin,
          }),
        },
        12000
      );

      const data = await res.json().catch(() => ({}));

      if (res.status === 401 && (data?.detail?.code === 'SESSION_EVICTED' || data?.code === 'SESSION_EVICTED')) {
        resetDeviceSyncCache();
        toast.info('You were signed out because your account was opened on another device.');
        await supabase.auth.signOut().catch(() => {});
        return { synced: false, evicted: true, deviceId };
      }

      if (!res.ok) {
        console.warn('[DeviceSync] Server device sync notice:', data?.detail || res.status);
        return { synced: false, deviceId };
      }

      if (data?.evicted_oldest) {
        toast.info(
          `Signed in on this device. Your oldest inactive session was signed out (${data?.max_devices || 2}-device limit).`
        );
      }

      const result = {
        synced: Boolean(data?.synced),
        deviceId,
        tier: data?.tier,
        maxDevices: data?.max_devices,
        evictedOldest: Boolean(data?.evicted_oldest),
      };
      if (result.synced) {
        _lastSyncedKey = syncKey;
        _lastSyncedAt = Date.now();
        if (isFreshLogin) _lastFreshLoginAt = _lastSyncedAt;
        _lastSyncedResult = result;
      }
      return result;
    } catch (err) {
      console.warn('[DeviceSync] Network fallback during device sync:', err?.message || err);
      return { synced: false, deviceId };
    } finally {
      _syncPromise = null;
    }
  })();

  return _syncPromise;
}

/**
 * Automatically clears all old registered devices for a user and registers the current device
 * as the new occupied active device. Called during Password Reset / Password Recovery flow.
 * 
 * @param {string} userId - The authenticated user's UUID
 * @returns {Promise<{success: boolean, deviceId: string}>}
 */
export async function handlePasswordResetDeviceOverride(userId) {
  if (!userId) return { success: false, deviceId: null };

  const deviceId = getOrCreateDeviceId();

  try {
    console.log('[DeviceSync] Password Reset Device Override Triggered for User:', userId);

    // Step 1: Delete all previous registered devices for this user
    const { error: deleteError } = await supabase
      .from('user_devices')
      .delete()
      .eq('user_id', userId);

    if (deleteError) {
      console.warn('[DeviceSync] Error clearing old devices on password reset:', deleteError.message);
    } else {
      console.log('[DeviceSync] ✓ Cleared all previous active device sessions for user.');
    }

    // Step 2: Register current device as the new primary occupied device
    const { error: insertError } = await supabase
      .from('user_devices')
      .insert({
        user_id: userId,
        device_id: deviceId,
        device_name: getDeviceName()
      });

    if (insertError) {
      if (insertError.code === '23505') {
        // Unique constraint violation - already registered
        return { success: true, deviceId };
      }
      console.error('[DeviceSync] Failed to register current device on password reset:', insertError.message);
      return { success: false, deviceId };
    }

    console.log('[DeviceSync] ✓ Password Reset Device Override Complete! Occupied current device:', deviceId.substring(0, 8) + '...');
    return { success: true, deviceId };
  } catch (err) {
    console.error('[DeviceSync] Unexpected error during password reset device override:', err);
    return { success: false, deviceId };
  }
}
