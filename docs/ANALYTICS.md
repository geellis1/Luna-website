# Site Analytics setup

The private dashboard at **lunacivicstrategies.com/analytics** shows form submissions, live activity, traffic sources, clicks and page views. It has its own password, isn't linked from the site, and asks search engines not to list it.

- **Form submissions** come from a small store, Upstash Redis, that `api/contact.ts` writes to. New ones appear within about 5 seconds.
- **Everything else** comes from Google Analytics 4 (GA4), refreshed every 60 seconds.

Each part works on its own. Until something is set up, its panel says "Not connected yet", and the public site isn't affected.

---

## Setup

All the values go in Vercel: **luna-website → Settings → Environment Variables**.

### 1. Create the GA4 property

1. In [Google Analytics](https://analytics.google.com), go to **Admin → Create → Property**. Name it "Luna website" and choose Central Time.
2. Add a **Web** data stream for `https://www.lunacivicstrategies.com`.
3. **Important:** in the stream, open **Enhanced measurement → gear icon → Page views → Show advanced settings** and turn off **Page changes based on browser history events**. The site sends its own page views, so leaving this on counts them twice.
4. Copy the stream's **Measurement ID** (`G-…`) and, from **Admin → Property details**, the **Property ID** (a number).

### 2. Create the service account and give it access

This is how the dashboard reads the numbers.

1. In [Google Cloud](https://console.cloud.google.com), create a project, for example "Luna analytics".
2. Under **APIs & Services → Library**, find **Google Analytics Data API** and click **Enable**.
3. Under **IAM & Admin → Service Accounts**, create an account named `luna-dashboard`. It needs no roles.
4. Open it, then **Keys → Add key → Create new key → JSON**. A file downloads. Treat it like a password.
5. Back in Google Analytics, go to **Admin → Property access management → + → Add users**. Add the service account's email address (it ends in `.iam.gserviceaccount.com`) as a **Viewer**.

### 3. Create the store

In Vercel: **Storage → Create Database → Upstash for Redis**. The free plan is enough. Connect it to the luna-website project, for Production and Preview. Vercel adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` for you.

### 4. Add the variables

| Name | Value | Environments |
|---|---|---|
| `GA4_MEASUREMENT_ID` | the `G-…` ID | **Production only**, so preview visits aren't counted |
| `GA4_PROPERTY_ID` | the number | Production, Preview |
| `GA4_SERVICE_ACCOUNT_JSON` | the whole contents of the JSON file | Production, Preview |
| `DASHBOARD_PASSWORD` | a long random password | Production, Preview |

To make a password:

```bash
openssl rand -base64 24
```

### 5. Redeploy

Variables only apply to new deployments: **Deployments → ⋯ on the latest Production one → Redeploy**. Then open `/analytics` and sign in.

---

## Tagging outreach links

For visits to show up by source and campaign, every link you send out needs tags. Use lowercase and hyphens, and always spell a source the same way.

| Where | Link |
|---|---|
| Email signature | `https://www.lunacivicstrategies.com/?utm_source=email-signature&utm_medium=email` |
| Newsletter | `https://www.lunacivicstrategies.com/?utm_source=newsletter&utm_medium=email&utm_campaign=NAME` |
| Personal outreach email | `https://www.lunacivicstrategies.com/contact?utm_source=outreach&utm_medium=email&utm_campaign=NAME` |
| LinkedIn post | `https://www.lunacivicstrategies.com/?utm_source=linkedin&utm_medium=social&utm_campaign=NAME` |
| Slide deck or handout | `https://www.lunacivicstrategies.com/?utm_source=EVENT&utm_medium=print&utm_campaign=NAME` |

Replace `NAME` with the campaign, such as `2027-session`. Never tag links between pages of the site itself: that would overwrite how the visitor really arrived.

---

## Good to know

- **"Today" fills in slowly.** Google can take a day or two to finish counting. The Live panel is close to immediate.
- **Live has no traffic sources.** Google doesn't offer them in its live data. A new form submission does show its source right away.
- **"People on the site now"** means the last 5 minutes.
- **A form submission's source** is the visitor's first visit in the last 90 days from that browser, by tags or referring site. A later visit with a known source replaces an earlier "direct".
- **What's stored about a submission:** name, organization, interests, source and pages. Not the email address, phone number or message. Entries are deleted after about 13 months.
- **Some visitors won't be counted** by Google Analytics, because ad blockers stop it. Form submissions are always counted.
- **Changing `DASHBOARD_PASSWORD`** (then redeploying) signs everyone out.
- **Social links:** the site has none yet. When some are added, clicks on them are counted automatically and appear under Clicks.

## Testing locally

`npm run dev` serves pages only, so the dashboard can't sign in there. Use:

```bash
npx vercel dev
```

The first run asks you to log in to Vercel and link the project. It reads `.env`, so copy `.env.example` to `.env` first and fill it in. Leave `GA4_MEASUREMENT_ID` empty unless you want your test visits counted. Then:

1. Open `/?utm_source=test&utm_medium=email&utm_campaign=local`, go to Contact and send the form. **This sends a real email** if `RESEND_API_KEY` is set.
2. Open `/analytics` and sign in with `DASHBOARD_PASSWORD`. The submission is there with source `test / email`. Local and preview submissions are kept apart from the live site's.
