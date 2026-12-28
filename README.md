<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/depoo-logo-dark.png">
    <img src="public/depoo-logo.png" width="320" alt="Depoo">
  </picture>
</p>

<h3 align="center">Fleet maintenance records for every business</h3>

<p align="center">
  Know what every vehicle needs next: inspections, insurance, service, repairs and costs.<br>
  Self-hostable · open source · made in Estonia
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-a3402a" alt="License: AGPL-3.0"></a>
  <img src="https://img.shields.io/badge/status-alpha-211d1b" alt="Status: alpha">
  <img src="https://img.shields.io/badge/languages-English%20%7C%20Eesti-6b625b" alt="Languages: English and Estonian">
</p>

<p align="center">
  <a href="#why-depoo">Why Depoo</a> ·
  <a href="#features">Features</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="#running-depoo">Running Depoo</a> ·
  <a href="#development">Development</a>
</p>

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/fleet-dark.png">
  <img src="docs/images/fleet-light.png" alt="The fleet page: how many vehicles are overdue, due soon, being serviced or ready, and a list of what needs attention">
</picture>

## Why Depoo

A small company with ten vans rarely needs GPS tracking or a sales call. It needs to know that the inspection on one van runs out in two weeks, that another pulls to the left when it brakes, and what the third has cost this year.

That usually lives in a spreadsheet, a folder of receipts and one person's head. Large fleet systems solve it, along with a hundred other things, at a price per vehicle and on someone else's servers.

Depoo is the part in between: **a clear logbook for every vehicle**, without the rest.

- **Your data stays with you.** It runs on your own server. No tracking and no outside services.
- **It says what to do next.** The first page lists what is overdue, due soon or broken.
- **You can leave any time.** Import from a spreadsheet, export everything to Excel or OpenDocument, files included.

_Depoo_ is the Estonian word for a depot: the place every vehicle returns to, gets checked at, and leaves from ready for the road.

## Features

- **Deadlines** by date, mileage or both: inspection, insurance, tachograph, ADR, vehicle tax, warranty, lease end and your own.
- **Service plan** that works out the next service from the last one, every so many kilometres or months.
- **Service and repair records** with dates, mileage, costs and receipts.
- **Email reminders** 7 or 30 days before a deadline, and once more when it has passed.
- **Issues** with a severity and status, from first report to repair.
- **Costs** per vehicle by month, quarter or year: repairs, insurance and leasing together.
- **Files**: photos, invoices and PDFs, encrypted before they are stored.
- **Import and export** with Excel, OpenDocument and CSV, or export everything at once with all files.
- **On any device**: phone and computer, light and dark, kilometres and miles, keyboard and screen reader.

<table>
  <tr>
    <td width="74%"><img src="docs/images/vehicle.png" alt="A vehicle page with its deadlines, costs and latest records"></td>
    <td width="26%"><img src="docs/images/phone-fleet.png" alt="The fleet page on a phone"></td>
  </tr>
</table>

## Getting started

> [!WARNING]
> Depoo is in alpha. It works, but things still change between versions. Keep [backups](#backups).

You need [Docker](https://docs.docker.com/get-docker/). It runs Depoo and its PostgreSQL database.

1. Get the code and copy the example settings:

   ```bash
   git clone https://github.com/v4ltages/depoo.git
   cd depoo
   cp .env.example .env
   ```

2. Fill in the passwords and secrets in `.env`. The file explains each one and how to make it.

3. Create the database tables, then start Depoo. The first time takes a few minutes:

   ```bash
   docker compose run --rm app npm run db:push
   docker compose up -d
   ```

4. Create your account, for a `company` or a `person`. This prints your password:

   ```bash
   docker compose exec app npm run register company name@example.com "Company Ltd"
   docker compose exec app npm run register person name@example.com Mari Tamm
   ```

5. Sign in at <http://localhost:3000>.

If a required setting is missing, Depoo does not start. `docker compose logs app` says which one.

<details>
<summary>Without Docker for the app</summary>

You need [Node.js](https://nodejs.org) 22.12 or newer and a PostgreSQL database, set as `DATABASE_URL` in `.env`. `docker compose up -d db` starts only the database.

```bash
npm install
npm run db:push
npm run build
npm start
```

Then create your account as in step 4, in a second terminal.

In all commands, leave out `docker compose exec app`. Uploaded files are in the `uploads` folder.

</details>

## Running Depoo

### Putting it online

Depoo only accepts connections from the same computer. Put it online with [Caddy](https://caddyserver.com), [nginx](https://nginx.org) or any other reverse proxy with HTTPS, and set `TRUST_PROXY=true` in `.env`.

With Caddy, this is the whole configuration:

```
depoo.example.com {
  reverse_proxy 127.0.0.1:3000
}
```

With nginx, put this in the `server` block that has your domain and certificate:

```nginx
client_max_body_size 26m;

location / {
  proxy_pass http://127.0.0.1:3000;
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}
```

Any other proxy has to do the same: add the visitor's address to `X-Forwarded-For` and let uploads of up to 26 MB through.

HTTPS is required: without it, browsers do not keep the login, except on `localhost`.

> [!CAUTION]
> `npm run dev` is only for working on the code. Never make it reachable from the internet or your office network.

### Who can sign up

`REGISTRATION` in `.env` decides. Run `docker compose up -d` after changing it.

| Value               | Who can create an account                                  |
| ------------------- | ---------------------------------------------------------- |
| `private` (default) | Nobody on the site. You create the accounts on the server. |
| `public`            | Anyone who can open the site.                              |

To add someone to a private Depoo, run `npm run register` on the server, as you did for [your own account](#getting-started), and pass on the password it prints. Accounts are separate: each one only sees its own vehicles.

### Email

Optional. With it, people can reset a forgotten password themselves, and get reminders of deadlines. Fill in the email section of `.env`, set `APP_URL` to the address people open, then try it:

```bash
docker compose up -d
docker compose exec app npm run test-email name@example.com
```

Reminders go to addresses that were confirmed with the link sent after signing up. Everyone chooses 7 days, 30 days or none under _Password and account_. Depoo checks once an hour while it runs, from 7:00 in the time zone set as `TZ` in `.env`.

### Forgotten password

With [email](#email) set up, use _Forgot password?_ on the sign-in page. Without it, on the server, in the Depoo folder:

```bash
docker compose exec app npm run reset-password name@example.com
```

It prints a new random password to pass on, and signs the account out everywhere. Without an email it lists the accounts.

### Your own pages

Save a Markdown file in [`docs/pages`](docs/pages/README.md) and Depoo shows it as a page: `docs/pages/terms.md` is at `/terms`, and `terms.et.md` is the same page in Estonian. Use it for a privacy notice, terms or contact details. Depoo links to your pages on the sign-in page and in the account menu.

Everything there is public. Git ignores your files in that folder, so they stay out of the code and an update does not touch them. That also means only your own [backups](#backups) have a copy.

### Backups

A full backup is the database, the uploaded files, the settings and your own pages:

```bash
mkdir -p backups
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' > backups/depoo.sql
docker compose cp app:/app/uploads backups/
cp .env backups/depoo.env
cp -r docs/pages backups/
```

Then move the `backups` folder to another computer, somewhere safe: it holds your passwords. With S3 storage, back up the bucket instead of `uploads`.

**Do not lose the `.env` file.** Without its `STORAGE_ENCRYPTION_KEY`, uploaded files cannot be opened again.

The exports under _Import and export_ are not a backup: they hold one account, and Depoo cannot restore files from them.

<details>
<summary>Restoring a backup</summary>

On a server where Depoo has no data yet, with the `backups` folder in the Depoo folder:

```bash
cp backups/depoo.env .env
cp -r backups/pages docs/
docker compose up -d --wait db
docker compose exec -T db sh -c 'psql -q -U "$POSTGRES_USER" "$POSTGRES_DB"' < backups/depoo.sql
docker compose up -d
docker compose cp backups/uploads/. app:/app/uploads
docker compose exec -u root app chown -R node:node uploads
```

</details>

### Updating

Make a backup, then:

```bash
git pull
docker compose build
docker compose run --rm app npm run db:push
docker compose up -d
```

If `db:push` warns that data will be lost, stop and check before you answer yes.

### File storage

Files are kept on the server, in the Docker volume `uploads`, unless you choose S3-compatible storage. Everything is encrypted first (AES-256-GCM), and files are only served after a login and ownership check.

<details>
<summary>All storage settings</summary>

| Variable                                   | Default        | Meaning                                                            |
| ------------------------------------------ | -------------- | ------------------------------------------------------------------ |
| `STORAGE_ENCRYPTION_KEY`                   | –              | 32 random bytes: `openssl rand -base64 32`. Required.              |
| `STORAGE_DRIVER`                           | `local`        | `local` (this server's disk) or `s3`                               |
| `UPLOAD_DIR`                               | `./uploads`    | Folder for `local`, without Docker                                 |
| `S3_BUCKET`                                | –              | Bucket name. Keep the bucket private.                              |
| `S3_REGION`                                | `eu-central-1` | Region                                                             |
| `S3_ENDPOINT`                              | AWS            | Other services, e.g. Hetzner `https://fsn1.your-objectstorage.com` |
| `S3_FORCE_PATH_STYLE`                      | `false`        | `true` for MinIO, Garage and similar                               |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | –              | Credentials                                                        |
| `S3_PREFIX`                                | `documents/`   | Folder inside the bucket                                           |

</details>

### Security

- Ten wrong passwords for an account from one address pause login for 15 minutes.
- A login lasts 7 days. Signing out ends it on that device; changing the password ends it on all others.
- _Password and account_ lists the signed-in devices, to sign out one or all of them.
- A password reset link works once, for an hour, and signs the account out everywhere.
- An account can be deleted with everything in it, under _Password and account_.

### Privacy and GDPR

If you run Depoo for a business, you are responsible for the personal data in it. Depoo helps you meet the GDPR, but cannot do it for you. This is a starting point, not legal advice.

**What Depoo keeps:** the name, email, password (hashed) and, if given, VAT number of each account, the browser, type of device and last use of each sign-in, and what people enter: vehicles, records, issues and files. Files can hold personal data too, such as names on invoices. Its cookies are only for the login and the language.

**What people can do themselves:** correct their name and email, download everything in their account (under _Import and export_), and delete it.

**What is up to you:**

- **Privacy notice.** Fill in the template ([English](docs/privacy-notice.md), [Estonian](docs/privacy-notice.et.md)) and save it as `docs/pages/privacy.md` or `docs/pages/privacy.et.md`. Depoo shows it at `/privacy` and links to it. Do this before you set `REGISTRATION=public`. See [Your own pages](#your-own-pages).
- **Agreements.** Your hosting, email and S3 providers handle the data for you, so you need a data processing agreement with each.
- **Backups.** A deleted account stays in older backups. Decide how long you keep them, and after restoring one, delete those accounts again.
- **Logs.** Your reverse proxy may keep visitors' IP addresses. Set how long.
- **Leaks.** If personal data gets out, you may have to report it to your data protection authority within 72 hours.

## Development

```bash
docker compose up -d db   # only the database
npm install
npm run db:push  # create or update its tables
npm run dev      # http://localhost:3000, reloads on changes
npm run lint     # code rules, including no hardcoded colours
npm run format   # formatting
```

Depoo is built with [TanStack Start](https://tanstack.com/start) and React, [Drizzle](https://orm.drizzle.team) with PostgreSQL, [Tailwind CSS](https://tailwindcss.com) and [Base UI](https://base-ui.com).

| Where              | What                                                                          |
| ------------------ | ----------------------------------------------------------------------------- |
| `src/routes`       | Pages                                                                         |
| `src/components`   | Interface                                                                     |
| `src/lib`          | Logic, server code and input checks                                           |
| `src/db/schema.ts` | Database tables                                                               |
| `src/locales`      | Wording. Every text exists in English and Estonian.                           |
| `docs/DESIGN.md`   | [Design guidelines](docs/DESIGN.md): read these before changing the interface |

## Use of AI

Much of the code, texts and documentation of Depoo was written with AI (Claude), directed and reviewed by its contributors. Like all software, it can contain mistakes: if you find one, please [open an issue](https://github.com/v4ltages/depoo/issues).

## License

Copyright © 2026 [v4ltages](https://github.com/v4ltages)

Depoo is free software under version 3 of the [GNU Affero General Public License](LICENSE) (`AGPL-3.0-only`), without any warranty. You may use, change and share it, also in a business. If you give others a changed version, or let them use it over a network, you must offer them its source code: change the link in `src/lib/source.ts` to yours.

The logo is not covered by the AGPL, and one of the status icons has an additional term. Both are explained in [BRANDING.md](BRANDING.md).
