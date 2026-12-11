# Architects Office

Projects, client approvals, change logging, time recording, planning and regulation checkers, and Party Wall notices for a small architecture practice. It runs in the browser with nothing to install, and as an Android app.

**Open the app in a browser:** https://enquiries-eng.github.io/architects-office/ (once GitHub Pages is switched on, see below)

**Download the Android app:** https://github.com/enquiries-eng/architects-office/releases/latest/download/ArchitectsOffice.apk

Until the shared database is connected, the app runs in **demo mode**. Data stays on the device, and these demo logins are available:

| Login | Password | Role |
|---|---|---|
| `manager` | `manager` | Manager: sees everything |
| `sam` | `worker` | Staff: on projects 001 and 003 |
| `priya` | `worker` | Staff: on projects 002 and 003 |

## What it does

### Logins and permissions
- Every user logs in with a username and password.
- **Managers** see every project, every tab, the accounts folders, profitability reports, and the Users page.
- **Staff** see only the projects they are on, and only the areas a manager has ticked for them. The ticks cover checklist, brief, research, concept, design, review, revisions, approvals, planning pack, submissions, correspondence, documents, checkers, party wall, time and creating new projects.
- Accounts, fees, hourly cost rates and the accounts folders are hidden from staff. In shared mode the database enforces this, not just the screens.

### Projects
- The opening screen lists the projects you have access to: all of them for a manager, or the ones you are assigned to for staff.
- **New project** allocates the next number (`YY-NNN`, for example `26-004`). Enter the client and their address, the project address, the council, the type and size, and a description.
- From that it creates:
  - **document folders**: Survey, Existing drawings, Research, Concept, Proposed drawings, Planning, Building regulations, Party wall, Correspondence, Photos, Reports and statements, Approvals and sign-offs. Managers also get Accounts, Fee proposals and invoices, Contracts and appointment, and Timesheets.
  - **a checklist** for the stages: appointment, survey booked and complete, existing drawings, research, concept, scheme prepared, senior review, customer sign-off, planning prepared, validated and decided, party wall, building regs prepared, submitted and signed off, and delivery. Words in the description add items. For example, *listed*, *conservation*, *flats*, *loft*, *steel* and *basement* add the matching items, and major schemes add S106, BNG and SuDS.
  - **a timeline** sized to the project, using the statutory 8- or 13-week planning period and the 5-week full plans period.

### Shared work and change logging
- Everyone on a project sees the same brief, research, concept and design work, reviews, drawings, approvals, submissions, correspondence and files.
- Every change is recorded in the project's **Change log**, with who made it and when. The overview shows recent work by the team.
- In shared mode, changes appear on other people's screens live.

### Time recording and profitability
- **Clock in** to a project and **clock out** when you move on. Clocking into another project closes the first one automatically, and logging out clocks you out. The running clock shows in the header.
- Each clock-in records which stage you are working on, so you can see where the hours go.
- Managers can add or remove time by hand.
- **Reports** (managers only) show hours, staff cost (hours × each person's hourly cost), fee, invoiced amount, margin, and fee per hour worked for every project. They also show the **average hours per stage by project type**, to check whether pricing matches reality.
- Each project's **Accounts** tab records the fee, invoices (with 14-day due dates) and expenses.

### Design stages
- **Brief**: the client's design brief, with every edit logged.
- **Research**: planning history, constraints, existing drawings and discoveries on site.
- **Concept** and **Design**: options and work items, each with a status and attached files.
- **Review**: feedback from the client or a senior member of staff, with actions to tick off.
- **Revisions**: a drawing register with P/T/C/A revision codes, who changed what and why, and a printable issue sheet. A new revision can raise a sign-off request automatically.
- **Approvals**: client and senior sign-offs. Each records the decision, method, date, comments and an on-screen signature, and can be printed.
- **Planning pack**: the council's validation requirements ticked off one by one before submission.
- **Submissions**: planning, householder, listed building, prior approval, LDC, conditions, non-material amendment and Building Regs. Each logs the submitted, validated, decision-due and decision dates, plus every council reply, and flags overdue decisions.
- **Correspondence**: every letter, email, call and meeting, with copies kept in the Correspondence folder.

### Providers and subcontractors
- Per project: contractors, subcontractors (by trade), structural engineers, building control, party wall surveyors, QS, principal designer, ecologists, SAP assessors and more.
- Each provider records the scope of work, the quote, the date appointed, insurance and its expiry, and attached quotes and certificates. The app flags expired insurance.
- **From another project** reuses a provider's details.

### Utilities and statutory authorities
- Applications for water supply, sewer connections (section 106), build-over agreements, electricity, gas, telecoms, highways, scaffold and skip licences, street naming and the Environment Agency.
- Each application records the provider, reference, status, applied date, quote and its expiry, works date and completion. Common West Midlands providers are suggested.
- The app flags expired quotes, and any enquiry with no response after 21 days.

### Forms and certificates
Templates fill in from the project and the practice details (Settings), then you complete them, save them, **mark them issued** and print them. Every change is logged.
- **Appointment contract**: services (survey, planning, Building Regs, construction drawings, party wall, contract administration, PCC inspections) with a fee for each, extra-work rate, payment terms and pay-less wording, client duties under CDM and Building Regulations Part 2A, copyright licence, liability cap and PI insurance, termination, adjudication, and a 14-day cancellation right and form when the client is a consumer.
- **Party wall**: awards (agreed surveyor, and two surveyors with a third surveyor selected); section 1, 3 and 6 notices; acknowledgement and reply; letter of consent; section 4 counter notice; section 10(4) request to appoint a surveyor; appointment of a surveyor; section 8 notice of entry; and a schedule of condition.
- **Contract administration**:
  - **Interim certificates**, numbered automatically. Each works out the retention and deducts the earlier issued certificates. Retention defaults to 5%, and 2.5% after practical completion.
  - **Practical completion**, which sets the end of the rectification period and adds a reminder to the overview.
  - **Making good defects**.
  - **Final certificate**, showing the balance due either way.
- **Professional consultant's certificate**: stage inspection dates, consultant and PI details, and the 6-year liability date. Most lenders want the UK Finance form itself, so use this as the record and transfer the details to it.

The wording is the practice's own plain English, not a copy of any published standard form (JCT, RIBA or UK Finance). Have it checked by a solicitor or your professional body before first use.

### Today
- The opening screen starts with **Today**: everything that needs doing across your projects, most urgent first. That covers overdue invoices, party wall replies and surveyor deadlines, council decisions due or overdue, sign-offs still waiting, utility enquiries to chase, insurance expiring, proposals with no answer, open snags, rectification periods ending, Land Registry titles still to check, and a backup reminder.
- **Single-user mode** (Settings) hides the team features when it's just you.

### Messages and client requests
- **Messages**: anyone on the team can send a direct message to anyone else, optionally about a project. Messages show on the recipient's opening screen with an unread count in the header, and only the sender and recipient can read them.
- **Client requests**: the client sends questions, comments or changes from the portal. They appear on the opening screen of everyone on the project, marked **Needs your decision** for managers, and in the project's **Client requests** tab.
  1. The team can reply to the client (the client sees the reply in the portal) or add team-only notes.
  2. A manager decides: **Quote additional fee** (hours × rate, or a set fee, plus VAT), **No extra fee**, or **Close**.
  3. The client sees the fee in the portal and **approves it with a signature**, or declines or asks a question.
  4. The manager **instructs the team to proceed**, choosing who does the work. The instruction arrives as a message on their opening screen, and the client is told the work is going ahead.
  5. The person doing the work marks it **done**. The manager is told, and the client sees "Completed".
- Each project's **Messages** tab shows everything said on the project, newest first: team messages you sent or received about it (with whether they've been read), client portal conversations and fee approvals, and emails, letters, calls and meetings from Correspondence. Filter by type, search, or print / save it as a PDF record.
- Approved additional fees are added to the fee agreed and appear as a stage on the **Invoices** tab, ready to invoice.

### Fee proposals and invoices (managers only)
- **Fee proposals** work out hours for each service from the time similar projects actually took (when staff have clocked time), or from starting estimates, at your hourly rate. Edit, print or email the proposal.
  - **Accepted** records the fee and drafts the appointment contract with those fees filled in.
- **Invoices** are raised from the fee stages in the appointment contract, plus any extra lines.
  - Each invoice is numbered across all projects (INV-0001…) when issued, has a due date from your payment terms, and is emailed as a PDF.
  - Overdue invoices are chased 1, 7 and 14 days after the due date: automatically when direct email is set up and turned on in Settings, otherwise with one click.
- The project overview shows **fees billed v. time spent**: fee agreed, invoiced, paid, and the cost of the hours worked.

### Site visits
- Record each visit with the stage inspected, notes, photos (the phone camera opens directly) and items to be put right. Print or email the report with the photos included.
- Stage inspections fill in the professional consultant's certificate. Open items make the **schedule of defects**, and issuing it dates the making good certificate.

### Client portal
- Turn it on per project to give the client a private link.
- The client sees progress and stages, key dates, the drawing register, issued documents and files you choose to share. They can **approve or ask for changes** with a signature, which is recorded in the change log as "Client (portal)".
- The client never sees fees, internal notes, neighbours' details or anything not shared.
- In demo mode the link only works in your own browser. With the shared database it works anywhere: deploy the `portal-file` function (see set-up).

### Email
- An **Email** button sits next to Print on every form and certificate, Party Wall notice, approval and drawing issue sheet. **Write email** on Correspondence sends anything else, with project files attached if you want.
- Documents are attached as **A4 PDFs with real, searchable text**. The project's contacts (client, providers, adjoining owners) are offered as one-click recipients, and the subject and message are filled in for you.
- Every email is filed in the project's **Correspondence**, with the PDF saved in the Correspondence folder.
- **Sending straight from the app** needs the shared database and the email set-up below.
- Without that set-up, **Open in email app** is used:
  - On a phone, or in the Android app, it opens the share sheet with the PDF attached.
  - On a computer, it saves the PDF and opens your email program with the address, subject and message filled in, ready for you to attach the PDF.

### Planning submissions
- Each submission records the council reference, the Planning Portal reference and the case officer, with a link to that council's planning search and a button to copy the reference.
- Decisions due within a week, or overdue, appear on Today. **Email case officer** writes the chasing email for you.

### Backup
- **Settings → Download backup** saves everything (projects, records, users, settings and every file) as one zip. Today reminds you if it's been over a week.
- In demo mode you can restore from a backup. With the shared database, keep downloading the zip weekly, and consider Supabase's own daily backups (paid plans).

### Checkers
- **NDSS**: checks each dwelling's gross internal area against its bedroom, bedspace and storey count, plus built-in storage, bedroom areas and widths (2.75 m for the main double), bedspace totals and ceiling height (2.3 m over 75% of the GIA). It takes any number of units and prints a schedule.
- **Validation list**: the national list plus the local lists for **Sandwell** (codes M1 to M17, from the September 2023 checklist) and **Walsall** (codes LV8 to LV30, from the March 2024 guide). **Dudley**, **Birmingham** (which adds the NDSS Residential Standards Statement and CIL) and **Wolverhampton** use the shared Black Country triggers and link to each council's current list.
- **Building Regulations**: tick the work involved to see which Approved Documents (A to T, and Regulation 7) are likely to apply, with the reasons. It also flags higher-risk buildings and competent person schemes.

### Party wall notices
- Adjoining owners record the **Land Registry title number**, tenure and the date the title was checked, with a link to HM Land Registry. Unchecked titles are flagged.
- Record adjoining owners, then raise **section 1, 3 or 6** notices.
- The app works out the service date (posted notices allow 2 working days, skipping bank holidays), the 14-day reply date, the earliest start (1 or 2 months), and the 12-month lapse date.
- It flags deemed disputes, early start dates and the section 10(4) 10-day deadline.
- **Print notice** produces the notice and an acknowledgement form for the adjoining owner. In the Android app it shares the notice as a file instead.

## Limits

- The validation lists for Dudley, Birmingham and Wolverhampton use shared triggers, not each council's own codes. Check the council's current list before submitting. Every council revises its list from time to time.
- The NDSS check doesn't adjust for headroom under 1.5 m or wardrobe allowances. The Building Regs screening is a guide; Building Control has the final say.
- Party wall timings assume first class post. Notice wording follows the Act's requirements, but have notices checked before serving them on a contentious job.
- In demo mode, files are stored in the browser on that device only.
- In shared mode, a manager can't reset another person's password from the app. Use the Supabase dashboard (Authentication → Users), or the person changes it under Settings.

## Setting up the shared database (Supabase)

1. Create a free account at https://supabase.com and make a **new project**. Choose the London region.
2. Open **SQL Editor → New query**, paste the whole of [`supabase/schema.sql`](supabase/schema.sql), and press **Run**.
3. Open **Authentication → Sign In / Providers → Email** and switch **Confirm email** off. Staff log in with usernames, not real inboxes.
4. Open **Project settings → API** and copy the **Project URL** and the **anon public** key.
5. Either:
   - put them in [`src/config.js`](src/config.js) and push, so the website and the Android app both connect automatically; or
   - on each device, open the login screen, tap **Connection settings** and paste them in.
6. Create the first account, which becomes the **manager**. Easiest: in Supabase, open **Authentication → Users → Add user** and enter `yourname@architects-office.local` with a password. Then log in to the app as `yourname`.
7. As manager, open **Users → Add user** for each member of staff, then add them to projects from each project's overview.

### Sending email from the app (optional)

1. Create a free account at https://resend.com. Add and **verify your practice's domain** by adding the DNS records it gives you, then create an **API key** with sending access.
2. In Supabase, open **Edge Functions → Deploy a new function → Via editor**. Name it `send-email`, paste in [`supabase/functions/send-email/index.ts`](supabase/functions/send-email/index.ts), and deploy it. Leave JWT verification on.
3. In **Edge Functions → Secrets**, add `RESEND_API_KEY` (your key) and `EMAIL_FROM` (for example `Your Practice <office@yourpractice.co.uk>`, on the verified domain).
4. In the app, as manager, open **Settings → Email**, tick **Direct sending is set up**, and make sure the practice email is filled in, because replies go there. Optionally tick **Send a copy of every email to the practice email**.

Only signed-in staff with an active account can send. The function refuses everyone else.

### Client portal downloads (optional)

Deploy [`supabase/functions/portal-file/index.ts`](supabase/functions/portal-file/index.ts) as a function named `portal-file`, the same way as `send-email`, with JWT verification on. It needs no extra secrets. Without it, the portal still shows progress, documents and approvals, but clients can't download shared files.

The anon key is designed to be public. What each person can see is enforced by the row-level security rules in `schema.sql`.

## Development

```bash
npm install
npm test          # rules: dates, NDSS, party wall, Building Regs, validation, checklists
npm run build     # builds dist/ (Android), docs/ (GitHub Pages) and single/ (one-file version)
npx serve docs    # or any static server
```

Plain JavaScript modules bundled with esbuild, with no framework, laid out like SiteDraw:

- `src/rules/`: the rules, with no browser code. Dates and bank holidays, NDSS, Party Wall Act timings and notice text, Building Regs screening, council validation lists, and checklist and timeline generation.
- `src/data/`: the demo store (`local.js`) and the Supabase store (`supabase.js`) behind the same interface, plus permissions.
- `src/ui/`: the project screens and checkers. `src/app.js` holds the shell, login, project list, users, reports and the clock.
- `supabase/schema.sql`: tables, project numbering, row-level security, file storage and live updates.

### Publishing

Each push to `main` runs `.github/workflows/check-and-build.yml`. It:

1. runs the tests,
2. builds the web app and publishes `docs/` to the `gh-pages` branch,
3. builds a debug Android APK and publishes it as `ArchitectsOffice.apk` on the **latest** release, so the download link above always gets the newest build.

Switch on GitHub Pages once: **Settings → Pages → Deploy from a branch → `gh-pages` / root**.
