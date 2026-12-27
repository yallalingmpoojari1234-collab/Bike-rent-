# Rideline Firestore Security Specification

## 1. Data Invariants
1. **Strict Ownership & PII Isolation**: Every `/users/{userId}` document and `/users/{userId}/bookings/{bookingId}` document contains personal data (name, phone, emergency contact, driving license metadata) and can only be read, listed, created, or updated by `request.auth.uid == userId` (with `email_verified == true` for writes) or the verified bootstrapped admin email (`yallalingmpoojari1234@gmail.com` with `email_verified == true`).
2. **No Raw Media Blobs**: Verification photos (license front, license back, live selfie) are never written to Firestore; only bounded metadata flags (`licenseFrontCaptured`, `licenseBackCaptured`, `selfieCaptured`, `licenseMediaKey`) are stored.
3. **Immutable Identity & Timestamps**: `uid`, `userId`, `bookingCode`, `bikeId`, and `createdAt` cannot change after creation. `createdAt` and `updatedAt` must equal `request.time`.
4. **Verification Gate**: A booking cannot be created unless `licenseFrontCaptured == true`, `licenseBackCaptured == true`, `selfieCaptured == true`, and `selfieConfirmedMatch == true`.
5. **Financial Integrity**: `totalPayable >= 0`, `amountPaid >= 0`, `amountDue >= 0`, `amountPaid + amountDue == totalPayable` (within numeric tolerance), and `durationHours` is strictly between `6` and `336`.
6. **Terminal State Locking**: Once a booking reaches `completed` or `cancelled`, non-admin users cannot perform any further updates on that document.
7. **Action-Based Updates Only**: Owners may only execute explicitly enumerated transitions:
   - `payBalance`: `reserved` + `pending_pickup` -> `confirmed` + `paid` (updates `paymentStatus`, `paymentMethod`, `paymentReference`, `amountPaid`, `amountDue`, `status`, `updatedAt`).
   - `startRide`: `confirmed` -> `active` (updates `status`, `updatedAt`).
   - `completeRide`: `active` -> `completed` (updates `status`, `updatedAt`).
   - `cancelBooking`: `reserved` or `confirmed` -> `cancelled` (updates `status`, `paymentStatus`, `updatedAt`).
8. **No Delete**: Booking history records are audit records and cannot be deleted by clients (`allow delete: if false`).

## 2. Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. **Cross-User Read**: User B attempts `get /users/{userA}/bookings/{bookingId}`.
2. **Cross-User List**: User B attempts `list /users/{userA}/bookings`.
3. **Identity Spoof on Create**: User A creates `/users/{userA}/bookings/b1` with `userId: "userB"`.
4. **Unverified Email Write**: User A with `email_verified: false` attempts to create a booking.
5. **Shadow Field Injection**: User A creates a booking containing `"isVerifiedByStaff": true`.
6. **Missing License/Selfie**: User A creates a booking with `selfieCaptured: false` or `licenseFrontCaptured: false`.
7. **Raw Base64 Blob Injection**: User A injects a 50KB base64 string into `licenseMediaKey` (fails `maxLength` and `pattern`).
8. **Forged Timestamp**: User A creates a booking with `createdAt` set to a past client date instead of `request.time`.
9. **ID Poisoning**: User A creates a booking at `/users/{userA}/bookings/<200-char-invalid-id>`.
10. **Terminal State Tampering**: User A updates a `cancelled` or `completed` booking back to `confirmed`.
11. **Financial Tampering**: User A modifies `totalPayable` or `baseAmount` during a `payBalance` update.
12. **Unauthenticated Access**: Anonymous/unauthenticated client reads or writes any document in `/users`.

## 3. Verification Matrix
- `DRAFT_firestore.rules` is checked with `@firebase/eslint-plugin-security-rules`.
- Every collection in `firebase-blueprint.json` has an explicit match block.
- All single-document operations enforce `isValidId()`.
- Global default-deny catch-all is placed at the top of `match /databases/{database}/documents`.
