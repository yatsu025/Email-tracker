# Email Tracker

Send emails from your own Gmail (or any SMTP/IMAP) account and see exactly what happens to each one:
**sent, opened, link clicked, replied, bounced.** Includes a live **preview** that shows how your email will look and which links will be tracked, before you send it.

Stack: Node.js + Express, React (Vite), PostgreSQL (Supabase works great), nodemailer, imapflow, mailparser.

---

## 1. How it works (the simple story)

1. **Sending.** The app logs in to your email account over SMTP and sends your email.
2. **Opens.** A tiny invisible image is added to the email. It lives on *your* server. When the person's email app loads it, your server writes down "opened".
3. **Clicks.** Every link is swapped for a link to your server. When someone clicks, your server writes down "clicked" and sends them to the real website. The real address comes **only from your database**, so nobody can misuse the link to redirect people elsewhere.
4. **Replies and bounces.** Every few minutes the app reads your inbox over IMAP and matches replies (and "delivery failed" notices) to the emails you sent.

Because step 2 and 3 need the person's email app to reach your server, your computer needs a **public address**. That is what the tunnel in step 5 below is for.

## 2. Project layout

```
email-tracker/
  server/
    .env                 your private settings (fill in once)
    src/
      index.js           starts everything
      app.js             Express app and routes wiring
      config.js          reads and validates .env
      db/                schema.sql, migrations, SQL queries
      routes/            auth, accounts, emails, tracking (open/click), system
      services/          message builder, mailer, IMAP reader, reply matcher, tunnel check
      middleware/        sign-in session, rate limit, error handler
      lib/               crypto, validation, logger, errors
    test/                automated tests
  client/src/            React dashboard (pages, components, styles)
```

## 3. One-time setup

### Step 1: Install Node.js
Install **Node.js 20 or newer** from https://nodejs.org. Check with `node -v`.

### Step 2: Install the project
Open a terminal in this folder and run:
```
npm run setup
```

### Step 3: Create the database (Supabase, free)
1. Create a project at https://supabase.com.
2. Click **Connect** at the top, choose **Session pooler**, and copy the connection string.
3. Replace `[YOUR-PASSWORD]` (with the brackets) by your database password. Use a password with only letters and numbers to avoid problems.

The tables are created automatically the first time the server starts.

### Step 4: Fill in `server/.env`
Open `server/.env`. Every `PASTE_...` value must be replaced:

| Setting | What to put |
|---|---|
| `DATABASE_URL` | The string from Step 3 |
| `DATABASE_SSL` | `true` for Supabase |
| `ENCRYPTION_KEY` | Run `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and paste the result |
| `APP_USERNAME` / `APP_PASSWORD` | The login for the dashboard. Choose your own |
| `PUBLIC_URL` | The tunnel address from Step 5 |

The server tells you in plain words if something is missing or still a placeholder.

### Step 5: Get a public address (Cloudflare tunnel, free)
**Use Cloudflare instead of free ngrok.** Free ngrok can show a warning page to browser-like visitors (this can include Gmail's image loader), which silently breaks open tracking.

1. Install: `winget install --id Cloudflare.cloudflared` (Windows). Open a **new** terminal afterwards.
2. Run: `cloudflared tunnel --url http://localhost:4000`
3. It prints an address like `https://random-words.trycloudflare.com`. Copy **only that address**.
4. Put it in `server/.env`: `PUBLIC_URL=https://random-words.trycloudflare.com` (no slash at the end, nothing else on the line).
5. Keep that terminal open. If you restart it, the address changes: update `.env` and restart the server.

### Step 6: Get a Gmail App Password
1. Turn on 2-Step Verification: https://myaccount.google.com/security
2. Create an App Password: https://myaccount.google.com/apppasswords
3. In Gmail settings, make sure **IMAP is enabled**.

## 4. Run it

```
npm run dev
```
Open **http://localhost:5173** and sign in with `APP_USERNAME` / `APP_PASSWORD`.

(To run the production build instead: `npm run build`, then `npm start`, and open http://localhost:4000.)

## 5. Try the whole flow

1. **Accounts** page: enter your Gmail address, host `smtp.gmail.com` port `587`, IMAP `imap.gmail.com` port `993`, and the App Password. Click **Test connection**, then **Save account**.
2. **Compose** page: pick the account, enter **another address you own**, a subject, and a message that contains a link such as `https://yash025.vercel.app`.
3. Look at the **Preview** panel. It shows the email exactly as it will look (desktop or mobile) and the **Tracked links** tab shows every link and what it becomes. Looking at the preview never counts as an open or click.
4. Check the green **Tracking is ready** banner. If it is orange, follow what it says before sending.
5. Click **Send email**.
6. Open the email in the other inbox (allow images) and click the link.
7. Reply from the other inbox, then on the **Dashboard** click **Check replies now**.
8. Click the row to see the full timeline.

> Test only with your own addresses. Do not send to strangers or bulk lists. Never send to the same Gmail you send from, because that message appears in your own inbox.

## 6. Tests

```
npm test
```
Runs unit tests (message building, link rewriting, reply and bounce detection, validation, encryption, config checks, tunnel check). To also run the **end-to-end tests** (real database + a fake SMTP server), give it an **empty throw-away** Postgres database:
```
set TEST_DATABASE_URL=postgresql://user:password@localhost:5432/testdb      (Windows cmd)
$env:TEST_DATABASE_URL="postgresql://user:password@localhost:5432/testdb"   (PowerShell)
npm test
```
The test **deletes the data** in that database. Never point it at your real one.

## 7. Security

- Account passwords are encrypted with AES-256-GCM and are never sent back to the browser.
- Dashboard sign-in uses a signed, HTTP-only cookie. Sign-in attempts and sending are rate limited.
- Only `/t/open/...`, `/t/click/...` and `/t/ping` are public. Everything else needs sign-in.
- Click redirects only go to addresses stored in the database.
- Typed text is HTML-escaped in plain-text mode. The preview runs in a sandboxed frame.
- Never share or commit `server/.env`.

## 8. Limits of email tracking (please read)

- **Opens are not exact.** Gmail loads images through its own proxy, Apple Mail may pre-load images, and some apps block images.
- **Clicks can be inflated** by security scanners that open links automatically.
- **Out-of-office replies are ignored.** Bounces are matched from "Mail Delivery Subsystem" messages and can arrive minutes later.
- The inbox check looks at the last 7 days of the INBOX folder.
- Many hosting providers **block SMTP**. For example, Railway disables it on its Free, Trial and Hobby plans. Run this app on your own computer (with the tunnel), or on a host that allows outgoing SMTP.

## 9. Troubleshooting

| Problem | Fix |
|---|---|
| Server stops with "Configuration problem" | The message names the setting. Fix it in `server/.env` |
| "PUBLIC_URL must be only the address" | Put just `https://something.trycloudflare.com`, nothing else |
| "Could not connect to the database" | Check `DATABASE_URL` (Session pooler string, real password) and `DATABASE_SSL=true` |
| Orange banner: "warning page" | You are using free ngrok. Switch to the Cloudflare tunnel (Step 5) |
| Orange banner: "cannot be reached" | The tunnel is not running, or the address in `.env` is old |
| Opens stay at 0 but clicks work | The email app blocks images, or loads them through a proxy. Allow images and try another inbox |
| "SMTP login failed" | Use the 16-letter App Password with 2-Step Verification on |
| Replies not showing | Enable IMAP in Gmail, wait up to 3 minutes, or click **Check replies now** |
