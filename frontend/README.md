# MFG ERP Frontend

Next.js App Router frontend for Meldima MFG ERP.

## Setup

1. Download the prepared Lottie package linked in the ChatGPT conversation.
2. Extract the ZIP into this `frontend/` folder. It already contains:
   - `public/animations/mfg-erp-desktop.json`
   - `public/animations/mfg-erp-mobile.json`
3. Install and start:

```bash
npm install
npm run dev
```

4. Configure `.env.local`:

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:4000/api/v1
```

5. Start the backend separately from the `backend/` folder.

## Authentication integration

The login form calls `POST /auth/login`, keeps the returned access/refresh tokens in sessionStorage, and routes successful users to `/dashboard`. The email remember option stores only the email address in localStorage. Logout calls `POST /auth/logout`.

The backend currently exposes login, refresh and logout auth endpoints. Password reset and employee invitation activation are not implemented end-to-end in the backend yet. The forgot-password page therefore explains the current limitation instead of pretending to send an email.

## Lottie integration

Desktop is 1440x900 and mobile is 390x844. The prepared JSON removes embedded demo credential text and decorative controls. Real HTML input fields and buttons are layered over the animation and wired to the backend login endpoint.
