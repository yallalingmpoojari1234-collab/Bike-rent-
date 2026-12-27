import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  BookingRecord,
  Currency,
  PaymentMethod,
} from '../types/rental';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  await ensureUserProfile(result.user);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function ensureUserProfile(
  user: User,
  preferredCurrency: Currency = 'INR',
): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: (user.displayName || user.email?.split('@')[0] || 'Rider').slice(0, 100),
        preferredCurrency,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updatePreferredCurrency(
  userId: string,
  displayName: string,
  preferredCurrency: Currency,
): Promise<void> {
  const path = `users/${userId}`;
  const ref = doc(db, 'users', userId);
  try {
    await updateDoc(ref, {
      displayName: displayName.slice(0, 100) || 'Rider',
      preferredCurrency,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export type NewBookingPayload = Omit<BookingRecord, 'id' | 'createdAt' | 'updatedAt'>;

export async function createBooking(
  userId: string,
  bookingId: string,
  payload: NewBookingPayload,
): Promise<BookingRecord> {
  const path = `users/${userId}/bookings/${bookingId}`;
  const ref = doc(db, 'users', userId, 'bookings', bookingId);
  try {
    await setDoc(ref, {
      ...payload,
      userId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      ...payload,
      id: bookingId,
      userId,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchUserBookings(userId: string): Promise<BookingRecord[]> {
  const path = `users/${userId}/bookings`;
  try {
    const q = query(
      collection(db, 'users', userId, 'bookings'),
      orderBy('createdAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<BookingRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function payBookingBalance(
  userId: string,
  booking: BookingRecord,
  method: Exclude<PaymentMethod, 'pay_at_pickup'>,
  paymentReference: string,
): Promise<void> {
  const path = `users/${userId}/bookings/${booking.id}`;
  const ref = doc(db, 'users', userId, 'bookings', booking.id);
  try {
    await updateDoc(ref, {
      status: 'confirmed',
      paymentStatus: 'paid',
      paymentMethod: method,
      paymentReference: paymentReference.slice(0, 64),
      amountPaid: booking.totalPayable,
      amountDue: 0,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateBookingLifecycleStatus(
  userId: string,
  bookingId: string,
  nextStatus: 'active' | 'completed',
): Promise<void> {
  const path = `users/${userId}/bookings/${bookingId}`;
  const ref = doc(db, 'users', userId, 'bookings', bookingId);
  try {
    await updateDoc(ref, {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelBooking(
  userId: string,
  booking: BookingRecord,
): Promise<void> {
  const path = `users/${userId}/bookings/${booking.id}`;
  const ref = doc(db, 'users', userId, 'bookings', booking.id);
  const nextPaymentStatus = booking.paymentStatus === 'paid' ? 'refunded' : 'pending_pickup';
  try {
    await updateDoc(ref, {
      status: 'cancelled',
      paymentStatus: nextPaymentStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
