# The database: viewing it, understanding it, cleaning it

The whole database is **one file**: `whish-course-server/data/app.db` (SQLite).
There is no database server or password: anyone who can open the file can read it, so keep copies private.

> You may also see `app.db-wal` and `app.db-shm` next to it. They hold the most recent changes while the app is running. **Never copy `app.db` alone while the app runs.** Make a backup copy instead (`npm run backup`), which is always complete.

---

## 1. Open it on your PC

### Option A — DB Browser for SQLite (simplest)
1. Install (PowerShell): `winget install DBBrowserForSQLite.DBBrowserForSQLite`, or download it from sqlitebrowser.org.
2. **Open Database Read Only…** (the arrow next to *Open Database*) → choose `whish-course-server\data\app.db`.
   Read-only is safest while the site is running.
3. The tabs:
   - **Database Structure:** every table and its columns, with the `REFERENCES` text showing how tables are linked.
   - **Browse Data:** pick a table in the drop-down to see its rows, and filter any column by typing in the box under its header.
   - **Execute SQL:** run your own questions (examples below), then press ▶ or F5.

### Option B — DBeaver Community (shows the relationship diagram)
1. Install: `winget install dbeaver.dbeaver`
2. **Database → New Database Connection → SQLite** → Path: `…\whish-course-server\data\app.db` → Finish. Let it download the driver.
3. Expand the connection → **Tables** → double-click a table → the **ER Diagram** tab shows its links.
   For the whole picture, right-click **Tables → View Diagram**.

### Option C — inside VS Code
Install the extension **SQLite Viewer** (by Florian Klampfer) and click `app.db` in the file explorer. It's read-only, so you can't break anything.

### Safe habits
- **Look, don't edit.** Change data through the website (Studio). It checks rules, keeps the audit log and handles related rows. Editing rows by hand can, for example, leave a customer enrolled in a deleted course.
- If you must edit by hand: stop the app, run `npm run backup`, make the change, then start the app.
- To look at a moment in time without any risk, open a file from `data/backups/` instead.

---

## 2. Tables and how they connect

```mermaid
erDiagram
  users ||--o{ courses : "creates (created_by)"
  courses ||--o{ lessons : "has"
  users ||--o{ enrollments : "is enrolled"
  courses ||--o{ enrollments : "has students"
  users ||--o{ payments : "pays"
  courses ||--o{ payments : "is paid for"
  payments |o--o| enrollments : "unlocks (payment_id)"
  courses ||--o{ access_codes : "unlocked by"
  access_codes |o--o| enrollments : "unlocks (code_id)"
  users |o--o{ access_codes : "redeems (redeemed_by)"
  users ||--o{ lesson_progress : "watches"
  lessons ||--o{ lesson_progress : "is watched"
  users |o--o{ reviews : "writes (customer review)"
  courses ||--o{ reviews : "receives"
  courses ||--o{ course_views : "is viewed"
  users |o--o{ audit_log : "does (action history)"
```
*The diagram draws itself on GitHub and in VS Code's Markdown preview (Ctrl+Shift+V).*

| Table | One row = | Key columns |
|---|---|---|
| `users` | a person who can sign in | `email`, `name`, `role` (customer / employee / admin), `is_active`; `password_hash` is never the real password |
| `courses` | a course | `title`, `price_cents` (2500 = $25.00), `status` (draft / review / published / archived), `created_by` → users |
| `lessons` | a video in a course | `course_id` → courses, `position` (order), `youtube_id`, `aspect_ratio` (0.5625 = vertical phone video), `is_preview` (1 = free to watch) |
| `enrollments` | "this person owns this course" | `user_id`, `course_id`, `source` (payment / code / admin / free); one row per person per course |
| `payments` | one Whish checkout attempt | `status` (pending / success / failed), `amount_cents`, `external_id` (Whish's reference) |
| `access_codes` | a one-time code you generated | `code`, `course_id`, `note` (e.g. who paid), `redeemed_by` / `redeemed_at` (empty = not used yet), `revoked` |
| `lesson_progress` | how far a person got in a lesson | `position_seconds`, `completed_at` |
| `reviews` | a star rating + comment | `rating` 1–5, `comment`; **either** `user_id` (written by a customer) **or** `author_name` + `added_by` (added by staff on someone's behalf) |
| `course_views` | one visitor viewing a course page on one day | used for the conversion numbers on the dashboard; visitors are anonymised |
| `audit_log` | an important action | who (`user_id`), what (`action`, e.g. `code.redeem`, `review.add`), when |
| `settings` | a site setting | the YouTube channel connection (encrypted) |

Prices are stored in **cents** (whole numbers) so totals never get rounding errors. Times are stored in **UTC**: Lebanon is UTC+2 (UTC+3 in summer).

---

## 3. Useful questions (paste into *Execute SQL*)

```sql
-- Who owns which course, and how they got it
SELECT u.name, u.email, c.title, e.source, e.created_at
FROM enrollments e JOIN users u ON u.id = e.user_id JOIN courses c ON c.id = e.course_id
ORDER BY e.created_at DESC;

-- Codes not used yet
SELECT a.code, c.title, a.note, a.created_at
FROM access_codes a JOIN courses c ON c.id = a.course_id
WHERE a.redeemed_at IS NULL AND a.revoked = 0;

-- Revenue per course (successful Whish payments + amounts recorded on redeemed codes)
SELECT c.title,
  (SELECT IFNULL(SUM(amount_cents),0) FROM payments p WHERE p.course_id = c.id AND p.status = 'success') / 100.0 AS whish,
  (SELECT IFNULL(SUM(amount_cents),0) FROM access_codes a WHERE a.course_id = c.id AND a.redeemed_at IS NOT NULL) / 100.0 AS codes
FROM courses c;

-- All reviews with who wrote them
SELECT c.title, COALESCE(r.author_name, u.name) AS name, r.rating, r.comment,
       CASE WHEN r.user_id IS NULL THEN 'added by staff' ELSE 'customer' END AS source
FROM reviews r JOIN courses c ON c.id = r.course_id LEFT JOIN users u ON u.id = r.user_id;
```

---

## 4. Remove the demo data (start empty)

The demo data (`npm run seed`) lives only in **your PC's** database. The server on Google Cloud starts empty.
To empty your PC's database as well:

```bash
cd whish-course-server
# stop the app first (Ctrl+C in the terminal running npm run dev)
npm run clear-data -- --yes
npm run create-admin -- you@example.com "Your Name" "a-long-strong-password"
```

- It **writes a backup first** (`data/backups/before-clear-….db`). To undo, stop the app and copy that file over `data/app.db`.
- It removes **all** users, courses, lessons, payments, codes, reviews and statistics, including the test courses you made yourself.
- It **keeps** the YouTube channel connection. Videos on YouTube aren't touched.

---

## 5. The live database (Google Cloud)

You don't connect to the live database over the internet; that would mean exposing it. Instead you **download a backup copy** and open it with the tools above. The steps are in [DEPLOY.md → *Look at the live database*](../DEPLOY.md#look-at-the-live-database). In short: run a backup on the server, then use *Download file* in the browser SSH window.

To put a database **onto** the server (e.g. replace it with a cleaned copy), see DEPLOY.md step 8.
