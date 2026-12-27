# Security Specification - Parasitology Exam System

## Data Invariants
1. A Question must have a valid category from the allowed list.
2. Users can only read their own exam results.
3. Only verified admins can manage (CRUD) questions.
4. Admins are defined in the `/admins` collection.

## The Dirty Dozen Payloads (Rejection Tests)
1. **Unauthenticated Write**: Trying to create a question without being signed in.
2. **Non-Admin Question Create**: Trying to create a question as a regular user.
3. **Invalid Question Category**: Creating a question with category "Virus".
4. **ID Poisoning**: Creating a question with a 2KB junk string as ID.
5. **PII Leak**: A user trying to 'list' exam results of other users.
6. **Shadow Update**: Updating a question with a 'ghost field' like `isVerified: true`.
7. **Score Spoofing**: A user trying to update their own `score` field in an old result. (Results should be immutable or strictly controlled).
8. **Admin Bypass**: Trying to add self to `/admins` collection.
9. **Empty Answer**: Creating a question with an empty string for `answer`.
10. **Huge Data**: Trying to save a 500KB string in the `answer` field.
11. **Timestamp Spoof**: Creating a question with a client-side `createdAt` timestamp from 1990.
12. **Relational Sync**: Trying to save an exam result for a userId that doesn't match the authenticated UID.
