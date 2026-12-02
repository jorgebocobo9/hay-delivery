# Part 2: Client scenarios

## 1. Customers see "Thank you", but some requests never reach the staff

The customer sees "Thank you" because it's the response, but the request can still get lost somewhere in the process. The request goes from the browser to the server, then to the database, and then something has to get it to the staff. It can fail at any of those steps.

To find where it's getting lost, I'd start with the logs: the web server, load balancer and API gateway logs. Using the time the customer submitted, I'd convert it to UTC and search a window of about 5 minutes either side, in case their device clock is slightly off.

If the request reached the server, I'd check the database table directly to see whether the submission was actually saved, and compare its created timestamp to when the request arrived. If the row is missing, I'd check whether the database rejected it and the app ignored the error. If it was saved, the problem is after the database, so I'd check the background worker logs and the email service or Slack.

The fix depends on which step failed:

- **The database didn't save it:** stop returning a success response. The customer should only see "Thank you" after the save actually succeeds.
- **It saved, but the notification never triggered:** send the alert only after the save is committed, and put notifications on a retry queue so a temporary failure doesn't lose them.
- **The notification bounced or was dropped:** check the sending domain's email authentication (SPF, DKIM and DMARC), so the messages aren't rejected or sent to spam, and add a backup view where staff can see every request, so they never depend on the email alone.

To catch it quickly next time, I'd set up automated alerts on the failure states and monitor the dead letter queue, so failed notifications are seen right away instead of when a customer complains.

## 2. Leads dropped by half, but traffic looks the same

I'd start by checking the technical submission pipeline from the inside out: the database and server logs first, then work backward to the browser UI and the quality of the ad traffic.

I go in that order because it moves from the fastest checks that I have the most control over to the slowest ones I control the least.

**Database and server logs (is the backend fine or broken?)** I'd compare this week's numbers against last week's:

- High POST volume but few database rows: requests are arriving but not being saved.
- A spike in 400/422 errors: validation is rejecting real visitors.
- A spike in 500/504 errors: the server or database is failing or timing out.
- Database rows match last week but CRM leads dropped: the backend is fine, and the sync to the CRM is what broke.

**Browser and form.** If the backend is healthy, I'd test as a visitor in an incognito window with devtools open, switching between desktop and mobile screen sizes:

- Check the console tab for JavaScript errors.
- Watch the network tab when I click submit.
- On mobile, look for overlapping elements covering the form or the button.
- Test autofill and edge-case inputs.

**Ad traffic.** If both the backend and the form work, the same total traffic is probably hiding a change in who is visiting. I'd check the ad platforms (Google Ads, Meta Ads) and analytics for:

- A change in the device split, for example more mobile visitors than before.
- A change in campaign placement, where the ads are now shown somewhere that brings lower-quality visitors.
- A change in geo or audience targeting.
- A mismatch between the ad and its landing page, or a broken UTM or ad link.
- Bot or spam traffic replacing real ad visitors, so the total stays the same while real visitors drop.

## 3. Daily 5 PM email of missed calls that weren't returned

**Getting the call data.** I'd get the raw calls from the business phone system in two ways:

- Real-time webhooks for each call.
- An API backfill/sync as a safety net, in case a webhook is missed.

**Knowing whether a missed call was called back.**

- Normalize the phone numbers first, so the same number in different formats matches.
- Find the missed calls that haven't been returned.
- For each one, check for a callback (an outbound call to that number afterwards) or a later inbound call from them that was answered.
- Edge case: repeat missed calls from the same number should show once, not once per call.

**Running it at 5 PM.** Either a managed cloud scheduler, or a background job queue with repeatable jobs. I'd schedule it in the store's own timezone, not UTC, so it still goes out at 5 PM local time when daylight saving time changes.

**Knowing it ran every day.** I'd set up an external heartbeat monitor and have the script ping it only at the very end, after the email is sent. If the scheduler never fires, the server is down, the database hangs, or the script exits early without an error, the monitor never gets the ping and alerts me. That catches the silent failures.

As a bonus safeguard, I'd send the email every day even when there are 0 missed calls, so the owner notices right away if it doesn't arrive.

## 4. Claude suggests turning off Row Level Security

I'd push back and not disable RLS.

Turning off RLS exposes every customer's sensitive data, and lets anyone with browser dev tools read, modify or wipe the whole table, because the public key is in every visitor's browser. That means:

- a mass data leak
- an opening for attackers
- data destruction
- legal and compliance violations

Instead, I'd find the real cause:

1. Confirm the data actually exists.
2. Read the error to see which layer is blocking: `42501 permission denied` means a missing grant, while empty results with no error mean RLS is filtering the rows.
3. Inspect the request's auth context (is the user actually signed in, and with which role?).
4. Impersonate the user in SQL to test the policy directly.
5. Audit the policy itself.
6. Check whether the caller should really be server-side code using the service role. That's only for trusted server-side work, never a way to get around the policy.

I've already guarded against this in this repo. CLAUDE.md has the rule: "Never disable RLS or add a broad `select` policy to 'fix' a query. Stop and ask instead." A rule doesn't guarantee Claude follows it, so I also read every migration myself before applying it, and `npm run check:rls` would fail if RLS were ever turned off or loosened.
