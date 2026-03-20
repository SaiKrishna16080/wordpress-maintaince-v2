# WP Maintenance Report Generator — v2

A complete WordPress site management and report generation tool.
Manage all your client sites, track plugin versions, get maintenance reminders,
and generate professional reports — all from one place.

---

## What's New in v2

| Feature | v1 | v2 |
|---|---|---|
| Excel upload | ✅ Every session | ✅ One-time only |
| Data persistence | ❌ Lost on refresh | ✅ Saved in browser |
| Dashboard with all sites | ❌ | ✅ |
| Maintenance cycle per site | ❌ | ✅ 1 month, 2 months, etc. |
| Overdue / due soon notifications | ❌ | ✅ |
| Session history per site | ❌ | ✅ |
| Revert wrong entries | ❌ | ✅ One click |
| Add / edit sites inside app | ❌ | ✅ |
| Full JSON backup / restore | ❌ | ✅ |
| Export to Excel anytime | ❌ | ✅ |

---

## Project Structure

```
wp-maintenance-v2/
├── index.html
├── README.md
└── src/
    ├── styles/
    │   └── main.css
    ├── utils/
    │   ├── storage.js        ← localStorage + JSON/Excel export + revert
    │   ├── fileParser.js     ← Excel/CSV parsing
    │   ├── pdfGenerator.js   ← PDF export
    │   └── docxGenerator.js  ← DOCX export (matches client template)
    └── components/
        ├── app.js            ← Main controller, routing, modals
        ├── dashboard.js      ← Site cards, stats, notifications
        ├── history.js        ← Session history, revert UI
        ├── pluginTable.js    ← Plugin update table
        └── taskPanel.js      ← Maintenance tasks checklist
```

---

## First-Time Setup

1. Open `index.html` in browser (or serve locally)
2. You land on **Import & Export** screen
3. Download the Excel template → fill in your real sites & plugins
4. Upload the filled Excel → data saves permanently
5. You're ready — no more uploading needed

---

## Monthly Workflow

1. Open the app → Dashboard shows which sites are overdue / due soon
2. Click **Maintain** on a site
3. Plugin list pre-loads with current versions as old versions
4. Toggle which plugins you updated → enter new version
5. Fill hours worked, WP version, notes
6. Click **Generate Report** → PDF or DOCX downloads
7. Plugin versions auto-update in the master data
8. A snapshot is saved → you can revert if anything was entered wrong

---

## Excel Template Format

### Clients sheet
| client_name | website_url | contact_email | wp_version | cycle | cycle_unit |
|---|---|---|---|---|---|
| My Client | example.com | admin@example.com | 6.7.1 | 1 | month |

`cycle` = number, `cycle_unit` = `month` or `week`

### Plugins sheet
| client_name | plugin_name | current_version | category | last_updated |
|---|---|---|---|---|
| My Client | Yoast SEO | 22.1 | SEO | 2026-02-15 |

---

## How to Run

```bash
# Option 1 — open directly
double-click index.html

# Option 2 — local server
python3 -m http.server 8080
# then open http://localhost:8080
```

---

## GitHub Pages Deployment

Same as v1 — push to GitHub, enable Pages on the `main` branch.
```
https://YOUR_USERNAME.github.io/wp-maintenance-report/
```
