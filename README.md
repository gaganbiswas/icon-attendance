# ICON Attendance

Employee attendance with photo and location. Organisations register, a super admin adds employees, and employees clock in and out from their phone.

- `server/`: API (Node 24, Fastify, PostgreSQL)
- `mobile/`: app for Android, iOS and web (Expo SDK 58)

## Run it

PostgreSQL comes from `../icon-services` (`docker compose up -d` there). This app uses its own databases on that server, `icon_attendance` and `icon_attendance_test`, with its own login role.

```sh
cd server && npm install && npm run setup   # first time: creates the databases and server/.env
npm run dev                                 # API on port 4100, applies migrations at start

cd mobile && npm install && npx expo start  # press a for Android, i for iOS, w for web
```

A phone must be on the same Wi-Fi and have an Expo Go that supports SDK 58. The app finds the API on the computer running Expo; set `EXPO_PUBLIC_API_URL` to use another address (needed for installed builds).

Tests: `cd server && npm test`. They wipe `icon_attendance_test`.

## Attendance rules

| Situation | Result |
| --- | --- |
| Worked the employee's minimum hours | Present (green) |
| Worked the half-day hours, but not the minimum | Half day (green/orange) |
| Worked less than that, or did not come | Absent (orange) |
| Never clocked out (after 16 hours) | Absent, marked "missed clock-out", until corrected |
| Arrived within the grace time | On time; those minutes are not held against the minimum hours |
| Arrived after the grace time | Marked late |
| Worked on a holiday or week off | Counted as overtime; the day off stays paid |

- Someone still clocked in is reminded by a phone notification 10 minutes, 1 hour and 3 hours after their shift ends, and an hour before the 16-hour cutoff.
- Time comes from the server, never the phone. Dates use the organisation's timezone.
- A night shift belongs to the day it started.
- Changed working hours apply from a chosen date, and changed grace or half-day rules from today, so earlier days keep their result.
- Manual edits need a reason, and the original times are kept in `attendance_edits`.
- Paid days = present + half days × 0.5 + holidays + week offs + leave other than unpaid.

## Email

`server/.env` uses Gmail (`smtp.gmail.com`, port 587). Set `SMTP_USER` to the Gmail address, `SMTP_PASSWORD` to a Google app password, and `EMAIL_FROM` to the same address, or employees will not receive their passwords. For local testing without real email, use Mailpit: `SMTP_HOST=127.0.0.1`, `SMTP_PORT=1025`, no user or password (inbox: http://localhost:8025).

## Host on the VPS, beside icon-services

icon-services already runs on the VPS in `/root/apps/icon`. Attendance becomes one more container that uses its PostgreSQL and its Caddy (HTTPS). Its data stays separate: own database, own login, own photo volume.

The address used here is `attendance.iconinfosys.co.in`. Replace `<ANGLE_BRACKETS>` with your values.

### 1. DNS

In the Rediff DNS panel add: type **CNAME**, name `attendance`, value `service.iconinfosys.co.in`. Wait until this prints the VPS IP:

```bash
dig +short attendance.iconinfosys.co.in | tail -1
```

### 2. Copy the server to the VPS (on the Mac)

```bash
cd ~/Documents/Websites/icon-attendance
ssh root@<VPS_IP> mkdir -p /root/apps/attendance
rsync -av --exclude node_modules --exclude .env --exclude storage server/ root@<VPS_IP>:/root/apps/attendance/
```

### 3. Create the database and settings (on the VPS)

Run this block **once**, in one terminal session. It generates the passwords, creates the database and writes `.env`:

```bash
cd /root/apps/icon
alias dc='docker compose -f deploy/production/compose.yml --env-file deploy/production/.env'
dc ps        # postgres and edge must be running
```

```bash
DB_PASSWORD=$(openssl rand -hex 24)
dc exec -T postgres psql -U icon -d icon_service \
  -c "CREATE ROLE icon_attendance LOGIN PASSWORD '$DB_PASSWORD'" \
  -c "CREATE DATABASE icon_attendance OWNER icon_attendance"

umask 077
cat > /root/apps/attendance/.env <<EOF
PORT=4100
DATABASE_URL=postgresql://icon_attendance:$DB_PASSWORD@postgres:5432/icon_attendance
PHOTO_SECRET=$(openssl rand -hex 32)
STORAGE_DIR=./storage
TRUST_PROXY=true
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=<you@gmail.com>
SMTP_PASSWORD=<gmail app password>
EMAIL_FROM="ICON Attendance <you@gmail.com>"
EOF
nano /root/apps/attendance/.env      # fill in the three email lines
```

### 4. Start it (on the VPS)

```bash
cd /root/apps/attendance
docker compose up -d --build
docker compose ps                    # "healthy" after about 30 seconds
docker compose logs                  # "ICON Attendance API on ..."
```

The tables are created at the first start.

### 5. Give it an HTTPS address

**On the Mac**, add this to the end of `icon-services/deploy/production/Caddyfile`:

```
{$ATTENDANCE_DOMAIN:attendance.iconinfosys.co.in} {
	import tls_{$CADDY_TLS_MODE}
	import security
	request_body {
		max_size 10MB
	}
	reverse_proxy attendance-api:4100
}
```

```bash
cd ~/Documents/Websites/icon-services
git add deploy/production/Caddyfile
git commit -m "Serve the attendance API"
git push
```

**On the VPS**, install it like any icon-services update (section 11 of its `docs/production/production.md`; take the backup described there first). `git pull` also brings in any other icon-services changes you have pushed. Use a tag that is not in use yet:

```bash
cd /root/apps/icon
grep IMAGE_TAG deploy/production/.env          # the current tag, remember it
git pull
IMAGE_TAG=<NEW_TAG> API_DOMAIN=api.iconinfosys.co.in PORTAL_DOMAIN=service.iconinfosys.co.in \
  ORGANIZATION_CODE=ICON deploy/production/build-images.sh
sed -i 's/^IMAGE_TAG=.*/IMAGE_TAG=<NEW_TAG>/' deploy/production/.env
dc run --rm migrate
dc up -d
```

The other sites are unavailable for a few seconds during the restart. If something is wrong, put the old tag back in `deploy/production/.env` and run `dc up -d`.

### 6. Check it

```bash
curl https://attendance.iconinfosys.co.in/health      # {"ok":true}
```

The certificate can take a minute; `dc logs edge` shows the progress.

### 7. Nightly backup (on the VPS)

The icon-services backup does **not** include attendance. `backup.sh` saves its database and photos to the same folder, encrypted with the same key (section 10 of the icon-services guide creates that key):

```bash
/root/apps/attendance/backup.sh                       # try it once
echo '45 2 * * * root /root/apps/attendance/backup.sh >> /root/apps/backups/attendance.log 2>&1' > /etc/cron.d/attendance-backup
ls -lh /root/apps/backups/attendance-*
```

Copy the backup folder off the VPS regularly.

### 8. Build the phone app (on the Mac)

Create `mobile/eas.json`:

```json
{
  "build": {
    "preview": {
      "distribution": "internal",
      "android": { "buildType": "apk" },
      "env": { "EXPO_PUBLIC_API_URL": "https://attendance.iconinfosys.co.in" }
    }
  }
}
```

```bash
cd ~/Documents/Websites/icon-attendance/mobile
npx eas-cli login                                      # free account from expo.dev
EAS_NO_VCS=1 npx eas-cli build -p android --profile preview
```

It ends with a link to an APK that employees can install. iPhone builds need a paid Apple Developer account.

Then open the app, choose **Register your organisation**, and add an employee with your own email to check that mail arrives.

### Updating later

Repeat step 2, then on the VPS:

```bash
cd /root/apps/attendance && docker compose up -d --build
```

Database changes are applied at start. If the app itself changed, build a new APK (step 8).

### If something goes wrong

| Problem | What to do |
| --- | --- |
| `network icon_default ... could not be found` | icon-services is not running. Start it with `dc up -d` |
| `attendance-api` keeps restarting | `docker compose logs` in `/root/apps/attendance` names the problem, usually `DATABASE_URL` |
| `502` from the address | The attendance container is not running: `docker compose ps` |
| Certificate error | DNS does not point at the VPS yet. Check `dc logs edge` |
| Employees get no email | `docker compose logs` shows `Email could not be sent`. Check the Gmail address and app password |

> **Never run `docker compose down -v`** in `/root/apps/attendance`. The `-v` deletes all clock-in photos.
