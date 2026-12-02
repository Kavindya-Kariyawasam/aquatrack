# AquaTrack

AquaTrack is a role-based swimming team management system built for the University of Moratuwa team.

## Tech Stack

- Next.js (App Router) with TypeScript
- MongoDB with Mongoose
- JWT authentication via HTTP-only cookies
- Tailwind CSS UI with reusable components
- Google Gemini integration for training set generation

## Core Features

- Authentication and account approval workflow
- Role-based access for swimmer, coach, and admin
- Profile management and swimmer event preferences
- Timing and progress tracking
- Attendance with leave request approval flow
- Team and statistics dashboards
- Announcement publishing, status updates, and editing
- Training set posting, generation, and private set requests
- Past meet results from static CSV data, plus an admin import for results
  pasted from the team's "Results Log" sheet (stored in the database, not in
  this public repository)
- Admin-only finance page for income, expenses and notes
- Notifications in the app and by email, sent by coaches and admins
- Password reset with a code sent by email
- Timing export (CSV) for coaches and admins, matching the columns of the
  team's "Time Trials" sheet

## Project Setup

1. Install dependencies

```bash
npm install
```

2. Create local environment file

```bash
cp .env.example .env.local
```

3. Configure environment variables

```env
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_long_random_secret_min_32_chars
GOOGLE_AI_API_KEY=your_google_ai_api_key
NEXT_PUBLIC_APP_URL=http://localhost:3000
ALLOWED_EMAIL_DOMAIN=
ALLOWED_EMAIL_EXCEPTIONS=
SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASS=
SMTP_FROM=
```

4. Run development server

```bash
npm run dev
```

5. Validate production readiness locally

```bash
npm run lint
npm run build
```

## Scripts

```bash
npm run dev
npm run build
npm run start
npm run lint
npm run admin:bootstrap -- --email captain@uom.lk --password StrongPass123 --name "Team Captain"
```

## Role Access Summary

- Swimmer:
  - Track timings and progress
  - View assigned/public training sets
  - Submit attendance leave requests
  - View announcements and team stats (based on settings)

- Coach:
  - Manage attendance and training sets
  - Record timings for any swimmer and export all timings
  - Post and edit announcements
  - View team and stats pages
  - Manage swimmer set requests

- Admin:
  - All coach permissions
  - User approval and role assignment
  - System settings management

## Email Setup

Password reset codes and email notifications need these variables. Set them in
`.env.local` for development and in Vercel Project Settings for the live app,
then redeploy.

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=team-account@gmail.com
SMTP_PASS=google_app_password
SMTP_FROM=team-account@gmail.com
```

For Gmail, use an App Password (Google Account > Security > 2-Step
Verification), not the normal account password. Gmail limits how many people an
account can email each day.

Without these settings, notifications still work inside the app. In development
the reset code is printed in the terminal.

## Notifications

- Coaches and admins send them from Notifications, in the app, by email or both.
- The app also notifies people by itself, in the app only, about new
  announcements, leave requests, leave decisions and private training sets.

## Password Reset

- The code has 8 digits, works for 15 minutes and allows 5 tries.
- A new code can be requested once a minute.

## Entering Times

- Type times as `m:ss.hh` (`1:05.32`) or `ss.hh` (`26.45`).
- `1.05` means 1.05 seconds, not 1 minute 5 seconds. The app rejects times that
  are faster than humanly possible for the event.

### Copying timings into the Time Trials sheet

1. Open Progress as a coach or admin and choose **Export timings (CSV)**.
2. Copy Date, Trial / meet and Swimmer into columns A to C.
3. Copy Event and Time into columns F and G, and Notes into column J.
4. Leave Gender, Faculty, Seconds and PB? alone. They are formulas in the sheet.

The export contains every timing, so copy only the new rows.

## Practice Schedule

A new installation starts with swimming on Monday, Tuesday and Thursday. An
existing installation keeps the schedule saved in its database; an admin can
change it under Attendance > Weekly Practice Schedule.

## Main App Routes

- Public:
  - /login
  - /register
  - /forgot-password
  - /reset-password

- Protected:
  - /dashboard
  - /profile
  - /progress
  - /training
  - /attendance
  - /stats
  - /past-results
  - /announcements
  - /team
  - /admin
  - /finance (admin only)
  - /notifications

## Initial Admin Bootstrap

After setting environment variables and running npm install:

```bash
npm run admin:bootstrap -- --email captain@uom.lk --password StrongPass123 --name "Team Captain"
```

Behavior:

- If user already exists, role is updated to admin.
- If user does not exist, a new admin account is created.

## Deployment (Vercel)

1. Push the repository to GitHub.
2. Import the project into Vercel.
3. Add all required environment variables in Vercel Project Settings.
4. Do not commit .env.local.
5. Deploy and verify critical flows (login, dashboard, role-protected actions).

## Security Notes

- Secrets are safe from source exposure if kept only in Vercel environment variables and never committed.
- API authorization is enforced server-side using JWT and role checks.
- UI hiding alone is not trusted for security; server routes still validate permissions.
- Login and register routes include request rate limiting.
- Passwords are hashed with bcrypt.

## Ownership and Usage Notice

- Project owner: Nexivo Labs (GitHub organization)
- Original creator account: kavinyda-kariyawasam
- Copyright (c) 2026 Nexivo Labs. All rights reserved.

Source visibility does not grant permission to copy, reuse, redistribute, rebrand, or create derivative commercial/academic products from this codebase without explicit written permission from Nexivo Labs.

If you need usage rights, integration rights, or collaboration approval, contact
Nexivo Labs first.
