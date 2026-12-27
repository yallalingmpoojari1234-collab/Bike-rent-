import type { VerificationMediaSet } from '../types/rental';

const DB_NAME = 'rideline_verification_media_v1';
const STORE_NAME = 'media';
const DB_VERSION = 1;

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveVerificationMedia(
  mediaKey: string,
  media: VerificationMediaSet,
): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(media, mediaKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (error) {
    console.warn('Could not cache verification photos in local IndexedDB:', error);
  }
}

export async function loadVerificationMedia(
  mediaKey: string,
): Promise<VerificationMediaSet | null> {
  try {
    const db = await openMediaDb();
    const result = await new Promise<VerificationMediaSet | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(mediaKey);
      req.onsuccess = () => resolve(req.result as VerificationMediaSet | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result ?? null;
  } catch (error) {
    console.warn('Could not read verification photos from IndexedDB:', error);
    return null;
  }
}

export function compressImageFileToDataUrl(
  file: File,
  maxWidth = 960,
  quality = 0.78,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file could not be decoded as an image.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function captureVideoFrameToDataUrl(
  video: HTMLVideoElement,
  mirrorHorizontal = false,
  maxWidth = 960,
  quality = 0.8,
): string {
  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 480;
  const scale = vw > maxWidth ? maxWidth / vw : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(vw * scale));
  canvas.height = Math.max(1, Math.round(vh * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize camera capture buffer.');
  }
  if (mirrorHorizontal) {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}
