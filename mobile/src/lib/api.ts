import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

function baseUrl() {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL.replace(/\/$/, '');
  // Development: the API runs on the same computer as Expo.
  const host = Platform.OS === 'web' ? window.location.hostname : Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host ?? 'localhost'}:4100`;
}
export const API_URL = baseUrl();

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let token: string | null = null;
let onSignedOut = () => {};
export const setToken = (value: string | null) => { token = value; };
export const setSignedOutHandler = (fn: () => void) => { onSignedOut = fn; };

export async function api<T = { ok: true }>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: object): Promise<T> {
  const usedToken = token;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    const res = await fetch(API_URL + path, {
      method, signal: controller.signal, body: body && JSON.stringify(body),
      headers: { ...(body && { 'Content-Type': 'application/json' }), ...(usedToken && { Authorization: `Bearer ${usedToken}` }) },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401 && usedToken && usedToken === token) onSignedOut();
      throw new ApiError(res.status, data.error ?? 'Something went wrong. Please try again.');
    }
    return data;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.');
  } finally {
    clearTimeout(timer);
  }
}

export const message = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong.');

/** Saves the month's workbook: a browser download on web, the share sheet on phones. */
export async function downloadExcel(month: string) {
  const url = `${API_URL}/admin/export?month=${month}`;
  const headers = { Authorization: `Bearer ${token}` };
  const name = `attendance-${month}.xlsx`;
  if (Platform.OS === 'web') {
    const res = await fetch(url, { headers });
    if (!res.ok) throw new ApiError(res.status, 'The Excel file could not be created.');
    const href = URL.createObjectURL(await res.blob());
    const link = document.createElement('a');
    link.href = href;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(href), 10_000);
    return;
  }
  const file = await File.downloadFileAsync(url, new File(Paths.cache, name), { headers, idempotent: true });
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', UTI: 'org.openxmlformats.spreadsheetml.sheet', dialogTitle: name,
  });
}
