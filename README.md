# Email Tracker: Send Emails and See What Happens to Them

A small web app where you connect your own email account, send emails, and watch what happens to each one: **delivered or bounced, opened, link clicked, replied**.

It is built with **Node.js + Express** (backend), **React + Vite** (frontend), **PostgreSQL** (database), **nodemailer** (sending), **imapflow + mailparser** (reading the inbox).

## What it can do

| Feature | Status |
|---|---|
| Connect email accounts (SMTP + IMAP) with a "Test connection" button, list and remove accounts | Done |
| Passwords stored encrypted (AES-256-GCM), never sent back to the browser | Done |
| Send plain text or HTML email, status saved (queued / sent / failed) with Message-ID | Done |
| Open tracking (invisible 1x1 image) | Done |
| Click tracking (links rewritten, 302 redirect, no open redirect) | Done |
| Reply detection over IMAP (every few minutes) | Done |
| Bounce detection (mailer-daemon messages) | Done (bonus) |
| Dashboard: totals, rates, email list, full timeline per email | Done |

---

## How it works (the simple story)

Imagine you send a letter:

1. **Sending.** The app logs in to your email account (SMTP, like a post office) and sends your email.
2. **Opens.** Before sending, the app adds a tiny invisible picture to the email. The picture lives on *your server*. When the person opens the email, their email app asks your server for the picture. Your server writes down "opened" and sends back a 1-pixel transparent image.
3. **Clicks.** Every link in the email is swapped for a link to your server. When someone clicks, your server writes down "clicked" and immediately sends them to the real website. The real web address is kept in **your database**, never read from the link, so nobody can abuse your server to jump to bad websites.
4. **Replies.** Every few minutes the app logs in to your inbox (IMAP) and reads new messages. A reply carries a hidden label (`In-Reply-To` / `References`) containing the Message-ID of your original email. The app matches the label and marks the email "replied".

## Project layout

```
email-tracker/
  server/   Express API, tracking endpoints, IMAP checker, database setup
  client/   React dashboard (Vite)
  README.md
```

Important server files: `src/routes/track.js` (pixel + click), `src/services/mailer.js` (sending + link rewriting), `src/services/imap.js` (replies + bounces), `src/crypto.js` (encryption), `src/schema.sql` (tables, created automatically).

---

## Step-by-step setup (from a fresh computer)

### Step 1: Install Node.js
Install **Node.js 20 or newer** (LTS) from https://nodejs.org. Check it by running `node -v` in a terminal.

### Step 2: Get a database
You need a PostgreSQL database. The easiest free way is Supabase:
1. Create a free account at https://supabase.com and make a new project.
2. Click the **Connect** button at the top of the project page.
3. Choose **Session pooler** and copy the connection string. Replace `[YOUR-PASSWORD]` with your database password. This is your `DATABASE_URL`.

Already have a local PostgreSQL? Use its address instead and set `DATABASE_SSL=false`.

The tables are **created automatically** the first time the server starts. You do not need to run any SQL.

### Step 3: Get a Gmail App Password (for testing)
Use your own test Gmail account.
1. Turn on **2-Step Verification**: https://myaccount.google.com/security
2. Create an App Password: https://myaccount.google.com/apppasswords
3. Copy the 16-letter password. You will paste it into the app later (without spaces).

Gmail settings: SMTP `smtp.gmail.com` port `587`, IMAP `imap.gmail.com` port `993`. These are already filled in the form.

### Step 4: Install the project
In the project folder run:
```
npm run setup
```

### Step 5: Fill in the settings
1. Open the `server` folder. Copy `.env.example` and name the copy `.env`.
2. Fill in each value:

| Setting | What to write |
|---|---|
| `DATABASE_URL` | From Step 2 |
| `DATABASE_SSL` | `true` for Supabase, `false` for local Postgres |
| `ENCRYPTION_KEY` | Run `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and paste the result. **Keep it safe.** If you lose it, saved account passwords cannot be decrypted |
| `PUBLIC_URL` | Your public address (see Step 6) |
| `APP_USERNAME` / `APP_PASSWORD` | The login your browser will ask for when you open the dashboard |
| `POLL_MINUTES` | How often to check for replies (default 3) |

### Step 6: Make your server reachable from the internet
Tracking only works if the person's email app can reach your server. `localhost` does **not** work. Use a tunnel:

- **ngrok**: install it, then run `ngrok http 4000`
- or **cloudflared**: run `cloudflared tunnel --url http://localhost:4000`

Copy the `https://...` address it shows and put it in `PUBLIC_URL` (no slash at the end). The address changes every time you restart a free tunnel, so update `.env` and restart the server when it does.

### Step 7: Run the app
Open **two** terminals in the project folder.

Terminal 1 (server):
```
npm run dev:server
```
Terminal 2 (dashboard):
```
npm run dev:client
```
Open http://localhost:5173. Your browser asks for the `APP_USERNAME` and `APP_PASSWORD`.

### Step 8: Try the whole flow
1. **Accounts** tab: fill in your Gmail details, click **Test connection**, then **Save account**.
2. **Compose** tab: send an email to **another address you own**. Include a link, for example `https://example.com`.
3. Open the email in that other inbox. If you see "Show images", allow them. This records an **open**.
4. Click the link. This records a **click**.
5. Reply to the email from that other inbox.
6. **Dashboard** tab: click **Check replies now** (or wait a few minutes). You will see opens, clicks and the reply, plus the timeline when you click the row.

> Test only with your own accounts. Do not send to real strangers or bulk lists, because that can get your account blocked.

## Run as one app (production)

```
npm run setup
npm run build
npm start
```
The server then also serves the dashboard on port 4000. On a host like Render or Railway use `npm run setup && npm run build` as the build command and `npm start` as the start command, set the same variables from Step 5 (with `PUBLIC_URL` = your hosting address), and keep the service always on. Free plans that "sleep" will miss reply checks and slow down tracking.

## Security notes

- Account passwords are encrypted with AES-256-GCM using `ENCRYPTION_KEY`. API responses never include passwords.
- The dashboard and API are protected by a login (HTTP Basic). Only the two tracking addresses (`/t/open/...`, `/t/click/...`) are public, because they must be.
- Click redirects use **only URLs saved in the database**. Adding `?url=...` to a tracking link does nothing.
- Never commit `.env`. It is listed in `.gitignore`.
- Use HTTPS (ngrok, cloudflared and hosting platforms provide it) so the dashboard login is not sent in clear text.

## Known limitations of tracking (please read)

- **Opens are never 100% accurate.** Gmail loads images through its own proxy, so you will not see the real recipient IP and repeat opens may be cached. Apple Mail can pre-load images, which looks like an open even if nobody read the email. Some email apps block images, so real opens are missed.
- **Clicks can be inflated** by security scanners that open links automatically.
- **Replies:** an automatic "out of office" answer also counts as a reply. If a mail server rewrites the Message-ID, the app falls back to matching sender + subject.
- **Bounces** are detected from "Mail Delivery Subsystem" / mailer-daemon messages in the inbox, which can arrive minutes later.
- The inbox check looks at the last 7 days of the INBOX folder only.
- Your own opening of the email (for example in a Sent folder) can count as an open.

## Troubleshooting

| Problem | Fix |
|---|---|
| Server stops with "Missing environment variable" | A value in `server/.env` is empty. Compare it with `.env.example` |
| "ENCRYPTION_KEY must be exactly 64 hex characters" | Generate it with the command in Step 5 |
| "Could not connect to the database" | Check `DATABASE_URL` and `DATABASE_SSL`. With Supabase use the **Session pooler** string |
| "SMTP login failed" / "IMAP login failed" | Use the Gmail **App Password**, not your normal password, with 2-Step Verification on |
| "server cannot be reached" | Check host and port (587 for SMTP, 993 for IMAP) and your internet |
| Sent fine but no opens or clicks | `PUBLIC_URL` is `localhost` or the tunnel address changed. Fix it and restart the server |
| Gmail IMAP is not working | In Gmail settings, make sure IMAP is enabled |
| Email landed in spam | Normal for new test senders. Check the Spam folder and mark "Not spam" |
