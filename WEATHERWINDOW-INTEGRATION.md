# WeatherWindow planner integration
From repository root, with Node 22 and existing team backend .env (DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, JWT_SECRET, PORT=3000):

    npm ci
    node backend/scripts/createUsrTbl.js
    node backend/src/server.js

In another terminal from root:

    cd login-screen/frontend
    npm ci
    npm test
    npm run build
    npm run dev

Use existing registered accounts. Enter activity fields and coordinates (e.g. Gainesville 29.6516, -82.3248), request suggestions, select a time, create activity, invite a second registered account. Sign in as that account and click Load / refresh activities and invitations, accept or decline. Sign back in as organizer and refresh. Verify duplicate and self-invitations fail. No email delivery; invitations are stored in MySQL. Times display in browser timezone; database scheduled_at is treated as UTC, matching existing controller. Existing algorithm returns top three hourly start times, not activity-specific or date-filtered results. NWS coverage applies. Existing backend environment is required; do not commit secrets.
