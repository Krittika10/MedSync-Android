# PulseQuill Web

A React + Vite web client intended to complement the existing MedSync Android app and use the same Firebase project.

## Included in this first web foundation

- Email/password sign-in and patient/doctor registration.
- Patient appointment requests.
- Doctor appointment acceptance/rejection and treatment completion.
- Admin dashboard view, gated by an admin role in the user profile.
- Firebase Realtime Database integration using the existing `Users` and `Appointments` top-level nodes.
- Responsive layout.

## Run locally

1. Install Node.js 20 or later.
2. From this directory run `npm install`.
3. Copy `.env.example` to `.env.local`.
4. In Firebase Console, register a **Web app** in the same Firebase project used by Android.
5. Copy the web app config values into `.env.local`. Set `VITE_FIREBASE_DATABASE_URL` to the exact Realtime Database URL shown in Firebase Console.
6. Enable Email/Password in Firebase Authentication.
7. Review and deploy `database.rules.json` in Realtime Database → Rules.
8. Run `npm run dev`; create a production build with `npm run build`.

## Admin provisioning

Do not register an admin through the public signup form. The public form only offers patient and doctor roles. Create the first admin using a trusted server-side process (for example, Firebase Admin SDK in a one-time local script or a protected Cloud Function) and set the user's custom claim `admin: true`. Also set `Users/{uid}/role` to `admin` using that trusted process. Never put service-account credentials or admin passwords in this repository or browser code.

The UI currently checks the profile role to show the admin view; production access control must additionally enforce the custom claim in Firebase Security Rules and provision it server-side. A profile value alone is not a security boundary.

## Important compatibility and security notes

- This first web foundation adds `doctorId` and `patientName` to newly created appointments. The current Android app primarily identifies a doctor by `doctorName`; existing records may therefore need a one-time migration before the web doctor portal can reliably list them.
- The provided rules intentionally protect records using authenticated UIDs and admin custom claims. Review these rules against every Android write path before deploying them: the existing Android app may not yet write `doctorId`, and its profile/appointment flows must be updated to match.
- Firebase client configuration is not a secret, but database rules are essential. Never commit service-account JSON, private keys, passwords, or admin credentials.
- This is a project foundation, not a production-ready clinical system. Before real patient use, add doctor verification, consent and privacy notices, audit logs, server-side validation, data retention controls, backups, rate limiting, and a security review. Do not use real patient data during development.

## Existing Android project

The Android app remains in the repository root. The web client is isolated in `web/` and does not modify Android source files.