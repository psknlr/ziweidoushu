# ZiXi on Cloudflare — zixi.impf.ai

The Worker `zixi` serves the web app (`apps/web`) at <https://zixi.impf.ai>, passes its sign-in on to the
TaoChronos account console, passes a signed-in person's questions on to TaoChronos's model relay — counted against
their questions for the day ([Questions a day and invitations](#questions-a-day-and-invitations)) — and keeps two
things: those counts with the invitations, and the conversation history of a signed-in person who chose to keep it
in their account. Everything else of a person's stays in the browser.

## What it does

| Request | Answered by |
|---|---|
| any file of the build (`/`, `/assets/…`, `/sw.js`, `/manifest.webmanifest`, the icons) | Cloudflare's static assets, directly, with the headers in `_headers`. No Worker request |
| `/auth/…`, `/account`, `/account/…` | the Worker, which passes the request to the console Worker `taochronos-console` over the service binding `CONSOLE`; except `/auth/pass`, which answers 404 `not_here` (the relay's pass is the Worker's to ask for: below) |
| `/index.html` | the Worker, with the entry page itself (see below) |
| `/api/me/…` | the Worker: a signed-in person's conversation history (see [Conversation history](#conversation-history)) |
| `/api/chat`, `/api/promo`, `/api/promo/claim` | the Worker: a question to the model, counted first; the person's day and their invitation (see [Questions a day and invitations](#questions-a-day-and-invitations)) |
| anything else | 404 (the app has one page and routes by query, not by path). Any other `/api/…` answers 404 too |

**Sign-in.** The console answers only requests of its own origin and keeps a session in host-only cookies, so the
page calls `/auth/…` on this origin and the Worker forwards it, the way TaoChronos's own site does. To the console go
`Content-Type`, `Accept`, `Origin`, `Sec-Fetch-*`, `User-Agent`, `Accept-Language`, the visitor's address and country
as Cloudflare set them, and of the cookies only `__Host-tcs` (session) and `__Host-tcb` (browser binding) — never
`Authorization`, never another cookie. Back come the status, the body, `Content-Type`, `Retry-After` and those two
cookies, with `Cache-Control: no-store`. Only `GET` and `POST`, bodies up to 64 KiB. If the console cannot be
reached: 503 with `Retry-After: 10`. Without the binding: 404 `{"error":"accounts_off"}`, and the site still serves.

**`/index.html`.** The app's service worker fetches `index.html` and keeps it as its offline page. Cloudflare's file
serving answers `/index.html` with a redirect to `/`, and a redirected response cannot be used as a page later (an
offline reload then fails). So this one name is routed to the Worker, which returns the page at `/` with status 200.

**The app's service worker must leave `/auth/…` and `/account…` to the network.** These answers are per person and
change at sign-in and sign-out; one kept in the service worker's cache would be served after the session ended.
`Cache-Control: no-store` does not prevent that: a service worker's cache does not read it.

## Conversation history

A signed-in person can keep their conversations in their account, so that they are there on their other devices
and after a browser is cleared. They are asked with their first question (**Keep in my account** or **Opt out:
this device only**; either answer sends the question, and nothing is uploaded before they choose), and the same
choice is a switch under **You** → **Settings** → **Conversation history**, with **Sync now** and **Delete history
from my account**. The page keeps its own copy of every conversation and works from it; the account's copy is what
the exchange keeps in step (`apps/web/src/lib/history-sync.ts`).

**Where it is kept.** In a Durable Object class of this Worker, `UserHistory` (binding `HISTORY`): one object per
person, named after their account id, each with its own SQLite database. The Worker names the object from the
session the console confirmed, never from anything the page sent, so nobody's request can reach another person's
history. Kept: the conversations (questions, answers and thinking, and the chart or plan details attached to a
question), and for a deleted conversation its id and the time for 180 days, so that the person's other devices
delete it too. Not kept here: the nutrition profile, the food log, memory, saved charts, settings. The history is
not end-to-end encrypted: whoever administers the Cloudflare account can read it. Deleting the TaoChronos account
does not delete it (this Worker is not told): the person deletes it here first.

**What a request must have** before it reaches anybody's store, in this order: both bindings (`CONSOLE` and
`HISTORY`; else 404 `history_off`); `GET`, `PUT` or `DELETE`; if the browser says where the request comes from
(`Sec-Fetch-Site`, `Origin`), this site itself (else 403 `origin`); the header `X-Zixi-User` naming the person the
page means (else 400 `user`); the address under its limit of 600 requests a minute (binding `HISTORY_LIMIT`; else
429); a body of at most 2 MiB (else 413); a session the console confirms (else 401 `sign_in`; the console's answer
is remembered for a minute, and forgotten when the person signs in or out through this site); and that session
being the named person's (else 409 `user`: the browser's session became someone else's in another tab). If the
console or the store fails: 503 with `Retry-After: 10`. Every answer carries `Cache-Control: no-store`.

**The API** (`src/history.ts`):

| Request | Answer |
|---|---|
| `GET /api/me/sync?since=<n>` | what changed after change number `n`: ids, times, sizes, no text; and how much the account holds |
| `GET /api/me/conversation?id=<id>` | `{ updated, conversation }`, or 404 `not_found` |
| `PUT /api/me/conversation?id=<id>` with `{ updated, conversation }` | kept if newer than the copy (or the tombstone) there: `{ stored, updated, seq, usage }` (`seq`: the change number of what the account holds for that id now) |
| `DELETE /api/me/conversation?id=<id>&updated=<ms>` | deleted if the deletion is newer than the copy there |
| `DELETE /api/me/conversations?updated=<ms>[&scope=<list>]` | every conversation (of that list) last changed before `updated` |

The newest copy of a conversation wins, by the time it was last changed (the page's clock, in milliseconds; a time
more than a day ahead of the Worker's clock is refused with 400 `updated` and the Worker's own time as `now`, so
that a page whose clock is wrong can say so). Limits: 2 MiB a conversation, 2,000 conversations and 64 MiB an
account (507 `quota` beyond). A device shows the newest 200 it has room for. A write of several statements (a
conversation's pieces and its row, "delete everything") is one transaction of the object's storage: kept whole or
not at all. If the address limiter itself fails, the request goes on (the failure is logged as `history limit`);
the zone's own limit on `/api/` still stands.

A conversation's id travels in the query, never in the path: the zone's edge rules (below) refuse any path that
contains `wp-`, and an id (a time and random letters) contains it about once in 1,300.

**Trying it locally.** `npx wrangler dev` runs the Worker with its history store (`.wrangler/state`); without a
console bound, `/api/me/…` answers 404 `history_off`. To exercise the whole exchange, bind a stand-in console as a
second Worker (`wrangler dev -c wrangler.toml -c <console>.toml`) that answers `/auth/me` for a cookie you choose.

## Questions a day and invitations

**The rule.** A signed-in person may ask ZiXi **3 questions a day**. Each **new** person who joins through their
invitation link adds **2 a day for the rest of that calendar month**; from the 1st of the next month it starts
again from 3. Days and months are **Beijing time** (UTC+8): the day's count starts again at 00:00 there. A TaoChronos
**super VIP** (`tier` `super_vip` in the console's `/auth/me`) has no daily number. The numbers are the Worker's
variables `PROMO_BASE` (3), `PROMO_PER_REFERRAL` (2) and `PROMO_NEW_DAYS` (7) in `wrangler.toml`.

**What counts as a question.** One question the person sends, whatever it takes to answer it: the page names every
question (`X-Tao-Turn`) and every request of it carries that name — the second request when the model spent the
first on thinking, the write-on when an answer stops at the output limit, **Continue** and **Retry** later the same
day — and a name is counted once a day. A request the relay refuses or cannot answer, or that never reaches it, is
given back. A question asked when the day's are used up is refused before anything is sent on (429 below), and
costs nothing.

**What counts as a new person.** An account the console made at most 7 days before it accepts the invitation (the
console's own record, `GET /account` → `user.created`), accepting one invitation in its life, and not its own. The
invitation counts for its sender in the month it is accepted.

**How it reaches the person.** Their link is `https://zixi.impf.ai/?invite=<code>` (8 letters and digits, one code
for each person, kept for good). The page that opens it keeps the code in the browser (30 days) and takes it out of
the address; once that browser is signed in — a new account or not — the page tells the site (`POST
/api/promo/claim`), which decides, and the page says what it decided. The page says the numbers all the time: under
the message box (*今日剩余 2/3 次提问 · 每邀请一位新用户注册,本月每天 +2 次 · 邀请好友*), above it when they are used
up (what happened, when it starts again, how to have more), in the refused question's answer, and under **You** →
**邀请好友** (*Invite friends*: today's and this month's numbers, the link with **Copy** and **Share**, the rules in full).
Under the link is its QR code, and **保存图片** / **分享图片** (*Save image* / *Share image*) give a picture to send:
ZiXi's logo, the slogan 知己，悦活, the code, *扫码注册，每天免费提问 3 次*, and the site's address
(`apps/web/src/lib/qr-card.ts`; the code is made in the page by `qrcode-generator`, MIT, and the link is sent nowhere).
Signed out, the line says what signing in gives, or that a friend's invitation is waiting.

**Where it is kept.** In one Durable Object of this Worker, `ZixiPromo` (binding `PROMO`, migration `v2`), named
`promo`, with its own SQLite database (`src/promo.ts`): each person's code; each accepted invitation (who, invited by
whom, the month, when); and the questions counted today (person, day, question name — a person's earlier days are
deleted when they ask again). One object for everyone, so that a question is admitted or refused atomically and a
code is unique. It is reached only by the Worker. **Never rename or remove the class or its migration**: a new class
starts empty, and every invitation would be forgotten.

**The API.** The same checks as the history's come first (see [Conversation history](#conversation-history): both
bindings, else 404 `chat_off` / `promo_off`; this site's own page; `X-Zixi-User`; the address limit; a session the
console confirms and that is the named person's).

| Request | Answer |
|---|---|
| `POST /api/chat`, `X-Tao-Turn: <name>`, the chat body | the relay's answer, streamed, with the day's numbers as `X-Zixi-Limit`, `X-Zixi-Used`, `X-Zixi-Left` (`none` for no number) and `X-Zixi-Referrals`; or 429 `{"error":{"type":"zixi_quota"},"quota":{…}}` with `Retry-After` until the day starts again; 400 `turn` without a name; 413 over 2 MB |
| `GET /api/promo` | `{ used, limit, left, base, perReferral, referrals, resetsAt, day, month, tier, invite }` |
| `POST /api/promo/claim` with `{ code }` | `{ ok: true, month }`, or `{ ok: false, error }` with `unknown_code`, `self`, `already` or `not_new` |

**The model call.** For a question it admits, the Worker asks the console for the relay's pass for this session
(`POST /auth/pass`, as the page did before; kept until two minutes before it ends) and sends the chat request to the
relay with it: over the service binding `RELAY` to `taochronos-relay` when the deploy found that Worker in the
account, else to `RELAY_URL` (`https://chat-api.impf.ai`). It passes on the browser's own headers the relay judges a
request by (`Origin`, `Referer`, `User-Agent`, `Accept-Language`, `Sec-Fetch-*`, `Sec-Ch-Ua*`, the address and
country Cloudflare set) and nothing else of the browser: never a cookie. The relay keeps its own limits on top (its
daily number of calls per account). The page never sees the pass, and `/auth/pass` is not passed on from here, so a
page cannot reach the relay without being counted.

TaoChronos counts its own site's questions too (3 a UTC day, more for its invitations: its
`docs/adr/0049-questions-a-day-and-invitations.md`). ZiXi's questions are not counted twice: when the relay has that
count (its `QuestionBook` class is in the account), `deploy.sh` binds `RELAY` to the relay's entry for ZiXi
(`entrypoint = "Zixi"`), which only a service binding reaches and which leaves ZiXi's questions to ZiXi's own count.
A call to the relay's address with `Origin: https://zixi.impf.ai` from anywhere else is counted by TaoChronos's rules.
The two sites' allowances and invitations are separate: an invitation to ZiXi gives nothing on `chat.impf.ai`, and the
other way round.

## The New Year edition

**The rule.** Every account has **one free annual report for 2027, once, ever**: a new month, device, profile, school or a
deleted report does not bring it back. While the campaign is on, each new person who accepts someone's invitation gives
them, besides the 2 questions a day above, **2 reading credits**, which do not end with the month. A credit buys one
in-depth reading of the report: one topic, one month or one passage. A super VIP writes without a number, and keeps the
free report and the credits for later. None of it touches the questions a day.

**How one is written.** The page sends birth details and a question, never a placement. The Worker checks who asks and
their tier (asked of the console afresh), the ledger reserves the report or a credit, and the person's own object writes
it in its alarm, so that a closed page changes nothing: the engine's facts (`packages/core/src/newyear/facts.ts`) → what
is looked up for this person → Tao-R1 over the relay → the reading of its answer (`report.ts`, `group.ts`) → the page. The
result is stored first and charged second. What fails or never becomes a text is given back.

**What is looked up first** (`workOf` in `src/newyear-jobs.ts`), and put before the model with the year's facts: the rest
of the birth chart (`background.ts`; only for a birth time known exactly, and not for a group), the notes of ZiXi's own
library that fit these placements and the question (`newYearLookup` in `@ziwei/knowledge`: by the exact star, palace, ten
god or planet, not by likeness of words), and the passages of the old books beside the ones each fact carries
(`classicsNear`). They are background: a sentence about 2027 still rests on the year's facts. A lookup that fails never
keeps a text from being written.

**Every finished text is shown.** The answer is read with tolerance (`loose.ts`: prose, a fence, a cut end, a field of the
wrong shape). What is missing or doubtful is asked for again by its place, twice at most; whatever then still is so stays
so, and the text goes to the person. Three things can be left of a slip:

| The slip | What becomes of it |
|---|---|
| a part missing, empty, short or misshapen; an unknown evidence id; one action too few | mended where the evidence allows, otherwise left out of the page without an empty heading |
| a name, date or combination the chart does not bear out; something the reader never said; a promise; agreement called likelier; a book named and not cited | the sentence **stays**, and is listed under the text (`unsure`) |
| illness, death or divorce foretold; meeting, marrying or parting promised; guaranteed money; body, treatment or diet; words "quoted" from an old book that are not in it; a verdict on a group; love for someone under 18 or at work | the **sentence** is taken out, the rest stays, and the page says how many were (`left`) |

A text shorter than the least (`short`), or one whose time ran out, is shown as well and **costs nothing** (`uncounted`):
the ledger gives the free report or the credit back. Only an answer with next to nothing in it ends without a text.

**How long it may be.** As long as it needs: the prompt and the check set no most, only a least that catches a stub. One
call to Tao-R1 does have a limit (the relay's 32,768 tokens, thinking included; 6 minutes here), so an answer that stops at
it or breaks off is kept (`ny_draft`) and written on from its last finished part, with the least thinking the model does,
in the next alarm when this one has run for 8 minutes. A reply that was all thinking is asked for again without it. When
the relay's pass ends first, the text waits for the page's next look at the job, which brings a new one. A text that is
still unfinished when its time ends is shown for what it is, and not counted.

**What is checked of a sentence** (`packages/core/src/newyear/claims.ts`; what follows from it is in the table above). The stars, palaces, transformations, ten gods,
pillars, houses, signs and dates it names are in the evidence it was given, and named together only where one fact
holds them together. What it says of the reader's life comes from the reader. It promises nothing, calls no agreement
between the traditions likelier, and says nothing of a body, an illness, a treatment or a diet (a sentence that sends the
reader to a doctor may).

**The three read together** (`combined: true`; `threads.ts`). Each tradition is read on its own, by its own calendar. For
each of six parts of life the engine lays side by side which way each one points, in eight plain directions that are
ZiXi's own and said to be so, and whether they keep the same pace. The model explains that and never judges it; it is
never counted or scored. An approximate time is computed across its range (30, 60 or 120 minutes either side), and only
what every chart in it shares is used.

**Love and health** are sections for whoever asks for them (`love: "single" | "together" | "unsaid"`, `health: true`), and
the names those two parts of life then go by (`relationships`, `routines`). Love asks how things are and never who; it
promises no meeting, marriage or parting, and is neither offered to nor accepted for someone under 18. Health keeps to
rest, energy, pace and habits; the page itself, not the model, says that it is no medical advice. Questions about illness,
medicine, weight or danger are turned away as before (`outOfScope`).

**Several people** (`type: "group"`; `group.ts`): a couple, a family, friends or a team, two to six. The request holds a
letter and birth details for each, never a name, and `agreed: true` for everyone but the first, who is the one who asks; a
request without it is refused. Someone under 18 has a place in a family only, never the first, and is not read for work,
money or love. Nobody is scored or ranked. Love is a chapter of a couple's reading; at work, and wherever someone under 18
reads along, there is no word of it. A part on rest is there only for a person whose own box was ticked, since everyone
reads it. The birth details go when the text is written, the text after 24 hours, and one person can be taken out of it
later (`withoutMember`; the page drops the server's copy first).

**The zodiac layer.** The sign of a birth is the BaZi year branch seen the folk way (`newyear/zodiac.ts`): it comes from the
chart's own year pillar, never from the calendar year, so it changes at the Start of Spring; a birth between January 1 and the
later of that year's two turning days is told both dates. It is one fact (`bz.zodiac`) with no direction of its own, at most
`ZODIAC_CAP` of a fact's weight, and one name with the year branch (`ledger.ts`), so that it is never counted beside it. The
general readings of the twelve signs (`almanac.ts`) are ZiXi's own words, marked `folk_almanac` (`provenance.ts`), and are
open to anyone on the page; no model writes them. They are for 2027: another year needs its own.

**The day a text is written for** (`timeline.ts`). It is the day the job was made. A period that is over on that day is said
as past and weighs next to nothing; the others weigh by how prominent they are and how much of the year they still hold for.
`checkTimeline` refuses facts whose periods contradict each other, before anything is written.

**The last look** (`lint.ts`, `lexicon.ts`). Codes such as `q3`, doubled headings and stutters are mended in place. A sentence
said twice in different parts, a caveat said over and over and a threat beside an almanac's name are faults with their place:
the model is asked again for those parts, twice at most, and then an exact repeat goes only where other sentences remain. None
of it can keep a finished text from being shown.

**Quotations.** A quotation and its two renderings are one thing, locked in `classics-lock.ts`. A passage that speaks of a
condition says what it asks for and whether the chart meets it (`CONDITION`).

**Where it is kept.** The ledger is in `ZixiPromo` beside the invitations (`src/newyear-ledger.ts`: account ids, job ids,
digests; no birth date, question or text). The job is in `ZixiNewYear` (binding `NEWYEAR`, migration `v4`), one object a
person: the birth details until the job ends, the result for 24 hours. The lasting copy is the person's, in their browser.

| Request | Answer |
|---|---|
| `GET /api/newyear` | `{ year, campaignOn, generationOn, perReferral, combined, group }`, for anyone |
| `GET /api/promo` | as above, and `newYear: { gift, report, hasReport, unlimited, earned, held, spent, available, combined, group, pending, … }` |
| `POST /api/newyear/read` | `{ outcome, job, balance }`: 202 `ok`; 200 `reuse`, `gift_unavailable`, `report_required`, `invite_required`; 409 `id_conflict`, `profile_changed`; 429 `busy`; 503 `generation_off`; 422 `out_of_scope` |
| `GET /api/newyear/jobs/{id}` | `pending`, `completed` (with the result for a day, then `gone`) or `released` with the reason; 404 for anyone else |
| `DELETE /api/newyear/jobs/{id}` | drops the server's copy; `?report=1` gives the report up for good |

**The switches** are variables in `wrangler.toml`, each `"on"` or off: `NEWYEAR_CAMPAIGN` (new invitations earn credits),
`NEWYEAR_GRANTS` (credits are written), `NEWYEAR_GENERATION` (reports and readings are written). Turning any of them off
keeps every balance and saved report.

**What the later editions cost** is a setting too: `NEWYEAR_COMBINED` and `NEWYEAR_GROUP`, each `"free"`, `"free:N"` (the
first free, then N earned credits each), `"N"` or `"off"`. With `NEWYEAR_COMBINED = "free"` the free annual report is the
combined one, and an account that already had the earlier one may have it written anew, once. Readings bought with money
buy in-depth readings only, whatever these say. What a job cost is in `ny_more`, beside the table that was there; no row of
an existing ledger changes. The rules are held by `test/newyear-editions.test.ts`.

**If something looks wrong**, turn `NEWYEAR_GRANTS` and `NEWYEAR_GENERATION` off, deploy, and look at the ledger:
`NewYearLedger.audit()` names balances below zero and awards without their invitation. Both lists are empty when it is right.
The rules are held by `test/newyear-entitlements.test.ts` (the design's 29 cases, 122 steps) and `test/newyear.test.ts`.

### Paid New Year readings on the web

Only enable a service authorized under the [merchant rules](https://aipay.alipay.com/docs/vibe-pay/nowpay/rules.html).
The production Web Worker offers one reading for ¥9.9, three for ¥19.9, five for ¥29.9 and twenty for ¥99.9.
A signed-in customer needs an existing annual report. Keep a local backup. Deleting the report prevents
further readings against it. The annual report is free. SVIP accounts have no need to buy. Invitation credits
take priority. A paid submission requires explicit consent and a matching profile.

* Keep the TaoChronos wallet in `inspect`. Its private comparison remains available to the test account.
  That endpoint only calls `charge.query` and `quota.query`. Never enable TaoChronos on a reading product.
* New Year checkout is independently guarded by `ZIXI_NY_PAY_MODE` and `ZIXI_NY_SET_SHA256`. The digest pins
  the exact ordered list of four comma-separated IDs (1, 3, 5, 20) from the existing encrypted bindings
  (comparison entries C, B, primary, A). A missing or changed configuration fails closed. No IDs or keys in git.
  For a sales pause, use `drain` to keep existing balances and pending operations working. Never rotate the
  bindings while there are balances or unsettled requests. The public edition status indicates configuration
  only. Actual offers require fresh signed checks of the count, unit, amount, price and availability.
* The web client asks the signed-in account's `newyear:<user>` object for status or a checkout link.
  No return URL or local state grants entitlement. Verify the customer's balance directly with Alipay.
  The jobs object stores a valid answer before requesting one debit, pins the chosen product and request
  number, and releases the result only on confirmed success. A lost response is reconciled by the same
  request number. Do not start a second debit for a pending job. A pending result is retained for recovery.
  Once available, it expires from the server after 24 hours. There is no client-facing debit endpoint.

## Question packs (Vibe Pay)

Five packs of **TaoChronos** questions, paid with Alipay's 即刻收 and spent on `chat.impf.ai` with Tao-R1. They are not a
ZiXi membership: `src/count-pack.ts` changes no limit, credit or tier here. **Checkout is off** until `ZIXI_PAY_MODE` is set;
the page then lists the packs as not on sale yet (web only; the installed apps show nothing).

| Pack | Price (CNY) | Per question |
|---|---|---|
| 5 | 9.9 | 1.98 |
| 20 | 19.9 | 1.00 |
| 35 | 29.9 | 0.85 |
| 75 | 59.9 | 0.80 |
| 120 | 100 | 0.83 |

`ZIXI_PAY_TIERS` in `wrangler.toml` holds these. An option of the Alipay product is sold only when its number **and** its
price are one of them; anything else is never shown. To open checkout:

1. In Alipay, the product (billing `QUANTITY`, unit `COUNT`) with exactly these five options, enabled, and the app allowed the five
   methods in `src/alipay.ts`. Its description says what is sold: questions to Tao-R1 about classical texts, nothing else.
2. In Cloudflare, as **secrets** of the Worker `zixi` (never in this repository, never `VITE_…`): `ALIPAY_APP_ID`, `ALIPAY_PRIVATE_KEY`,
   `ALIPAY_PUBLIC_KEY`, `ZIXI_PAY_PRODUCT_ID`, `ZIXI_PAY_TEST_USER` (one account id), and `ZIXI_PAY_MODE` = `inspect`.
3. Signed in as that account, read the panel: `missing` and `unexpected` must be empty. Then `ZIXI_PAY_MODE` = `live`.
4. To stop selling, `drain`: no new sale, and what was bought can still be spent.

TaoChronos must be able to spend them first (its relay binds the class `ZixiPayments` of this Worker). **Never rename the
class or the Worker.**

### TaoChronos points

`chat.impf.ai` sells points and spends them on questions. Its relay reaches them through the class `ZixiPayments`, naming the
unit `POINT`; no HTTP route here does. They use the merchant account and keys the New Year readings have, a product of their own,
and the same journal: one request number for one top-up and one for one answer, a debit never repeated, only looked up.
How often a person topped up is the points Alipay granted them in all, divided by the points of one top-up, so **never change the
points of the option once it has sold**: another amount is another product. Bonus points are TaoChronos's own and kept in its relay.

1. In Alipay, one product: billing `QUANTITY`, unit `POINT`, exactly one option: 50 points for 9.9. Never one of the New Year four:
   with one of those, nothing is sold.
2. In Cloudflare, one secret of the Worker `zixi`: `TAO_POINTS_PRODUCT_ID`. Saving it opens top-ups. A product whose
   points or price are not `TAO_POINTS_TOPUP`, or with a second option, is never sold.
3. To pause, `TAO_POINTS_MODE = "drain"`.

## Everyday questions from the app

**The rule.** In the installed app (Android, iOS), a signed-in person's *everyday* questions go from the phone
straight to ZiXi's model provider: not through this Worker, not through TaoChronos's relay, and **not counted**
against the day's questions. They are shown under the model's name with a mark, *MiniMax-M3 · Direct*. Everyday
means life and planning, a Tarot spread, and a general food question. Everything else stays on Tao-R1 through
`/api/chat`, counted as above: chart readings, a nutrition question answered from the person's own plan (profile,
targets, today's log), anything the router marks medical or a possible crisis, and anything with a word about the
body, being unwell, care or despair (`KEEP_IN_CLOUD` in `apps/web/src/lib/direct-model.ts`; when in doubt, Tao-R1).
In a browser nothing changes: every question goes through `/api/chat`.

**How the app gets the key.** It is not in the APK or the IPA. After sign-in, the page inside the app asks this
Worker for it, `GET /api/direct`, and keeps the answer in memory only (never in storage, a backup or the hand-over
from the package copy), asking again at every start. The Worker answers only when:

1. the secret `DIRECT_KEY` is set and `DIRECT_BASE` is an https address (else 404 `direct_off`, and the app sends
   everything to Tao-R1, as before);
2. the request's `User-Agent` carries the installed app's mark, `ZiXiApp/<version> android` or `… ios` (else 404
   `app_only`: a browser never gets the key);
3. the same checks as the history's: this site's own page, `X-Zixi-User`, the address limit, a session the console
   confirms that is the named person's (else 403, 400, 429, 401 or 409 as there; 404 `accounts_off` without CONSOLE).

The answer is `{ base, model, label, key }` with `Cache-Control: no-store` (tests: `test/direct.test.ts`).

**Setting it up.** Make a key at the provider for ZiXi alone, **with a spending limit** set at the provider: this
key is handed to every signed-in app user's phone, so anyone signed in who takes the app apart can read it and use
it until it is changed, and nothing here counts or caps what is spent with it. Then set it on the Worker, in the
Cloudflare dashboard: **Workers & Pages → zixi → Settings → Variables and Secrets → Add**, type **Secret**, name
`DIRECT_KEY`, the key as the value, **Deploy**. Or from `cloud/zixi`:

```bash
npx wrangler secret put DIRECT_KEY
```

It takes effect at once, without a release: phones pick it up at their next start. The site's deploy (`wrangler
deploy`) keeps the secret. Never put the key in `wrangler.toml`, the repository or a chat.

**Changing it.** Put a new key in `DIRECT_KEY` and revoke the old one at the provider. A phone whose key the
provider refuses (401, 403) asks this Worker again once and asks its question again with the new key. Another
provider or model: `DIRECT_BASE` (an OpenAI-compatible address, https), `DIRECT_MODEL` and `DIRECT_LABEL` (the name
its answers are shown under) in `wrangler.toml`; a host other than `api.minimax.io` must also be added to
`connect-src` in `_headers`, and must allow cross-origin requests (CORS) from `https://zixi.impf.ai`.

**Turning it off.** Delete `DIRECT_KEY`. Phones stop at their next start, or at their next question once the old
key is revoked; their everyday questions go to Tao-R1 again, counted.

**When the provider fails.** The answer says so and offers **Retry**, which asks Tao-R1; the phone's next questions
go to Tao-R1 for ten minutes before it tries the provider again.

## Files

| File | What |
|---|---|
| `wrangler.toml` | the Worker: its name, the hostname (a custom domain), the static assets, which paths run the Worker first, the history's Durable Object class and its rate limit |
| `src/worker.ts` | the Worker (tests: `test/worker.test.ts`, run with `npx vitest run cloud` from the repository root) |
| `src/history.ts` | a person's history store and its API (tests: `test/history.test.ts`, over `node:sqlite`) |
| `src/promo.ts` | questions a day and invitations: the rules, their store and its API (tests: `test/promo.test.ts`, the store over `node:sqlite` and the Worker's routes) |
| `src/newyear.ts`, `src/newyear-ledger.ts`, `src/newyear-jobs.ts` | the New Year edition: its routes, who may have what, and the writing (tests: `test/newyear*.test.ts`) |
| `src/count-pack.ts`, `src/alipay.ts` | question packs: checkout and debits (tests: `test/count-pack.test.ts`, `test/alipay.test.ts`) |
| `test/direct.test.ts` | `GET /api/direct`, which hands the model provider to signed-in app users ([Everyday questions from the app](#everyday-questions-from-the-app)) |
| `_headers` | response headers of the static files: caching, the security headers, the Content-Security-Policy |
| `deploy.sh` | copies `_headers` into the build, adds the `CONSOLE` and `RELAY` bindings when the account has the console and the relay, deploys, checks the site |
| `check.sh` | asks the live site, the console and the relay which of the steps below are done; reads only, needs no token |
| `package.json`, `package-lock.json` | the exact wrangler the deploy runs (`npm ci --ignore-scripts`, then `npx --no`) |

## Deploying

`.github/workflows/deploy-zixi.yml` runs on every push to `main` and by hand (Actions → Deploy ZiXi → Run workflow;
a manual run deploys the branch it is run on). It tests the Worker, builds the app with `VITE_BASE=/`, and runs
`deploy.sh`.

It needs two repository secrets (Settings → Secrets and variables → Actions):

| Secret | Value |
|---|---|
| `CLOUDFLARE_API_TOKEN` | an API token of the account that holds the zone `impf.ai`, from the template **Edit Cloudflare Workers** (used here: Account · Workers Scripts · Edit, Account · Account Settings · Read, Zone `impf.ai` · Workers Routes · Edit). The token TaoChronos deploys with is enough |
| `CLOUDFLARE_ACCOUNT_ID` | that account's id |

Until both are set the job passes, skips the deploy, and says so in a warning and in its summary.

**The first deploy** creates the Worker `zixi` and its custom domain: Cloudflare adds the DNS record of
`zixi.impf.ai` and issues its certificate. This takes a few minutes; `deploy.sh` waits up to ten for the site to
answer. The name must have **no DNS record of your own** beforehand (Cloudflare → `impf.ai` → DNS → Records): with
one the deploy fails and says so — delete the record and run the workflow again.

The deploy also creates the Durable Object classes `UserHistory` (the migration `v1` in `wrangler.toml`) and
`ZixiPromo` (`v2`) and the rate limit `HISTORY_LIMIT` (it limits every `/api/…` request); none needs anything set up
in the dashboard, and all are part of the Worker's own upload, which the token's permissions above cover. **Never
rename or remove a class or its migration**: a new class starts empty, and removing one deletes every person's
history, or every invitation.

`deploy.sh` then checks that the page is served by Cloudflare with its headers, that `/sw.js` and `/index.html`
answer 200, and — as warnings, not failures — that `/auth/me` reaches the console, that the console accepts this
origin, that `/api/me/sync` and `/api/promo` ask for a sign-in (401 `sign_in`), and that `/auth/pass` is not passed
on (404).

## Sign-in: what TaoChronos must have first

Sign-in and the default model service work only once all of these are done on the TaoChronos side. None of them
blocks the site itself.

1. **The console is deployed** (Worker `taochronos-console`) before ZiXi is, and so is the relay (Worker
   `taochronos-relay`). `deploy.sh` binds each only if it exists; if one was missing, run this workflow again
   afterwards (without the relay's binding the Worker reaches the relay at `RELAY_URL`, through the zone). The same
   for the relay's entry for ZiXi: deploy TaoChronos's relay first (its `QuestionBook` and `Zixi` came together); a
   ZiXi deployed before it binds the relay's default entry, with a warning, and its people's questions are then also
   held to TaoChronos's 3 a day until this workflow runs again.
2. **The console accepts this origin**: `CONSOLE_ORIGIN` in TaoChronos's `cloud/console/wrangler.toml` lists
   `https://zixi.impf.ai`, and its Platform workflow has deployed that (it runs when the change reaches `main`).
   Otherwise every `POST /auth/…` here answers 403 `{"error":"origin"}`, and so does the Worker's own request for
   the relay's pass (every question then answers 503).
3. **Turnstile lists this hostname**: Cloudflare dashboard → Turnstile → the console's widget → Settings → Hostname
   management → Add hostname → `zixi.impf.ai` (or `impf.ai`, which covers every subdomain). A dashboard step; no
   workflow does it. Until then the widget on the sign-in form says *"Unable to connect to website"*, the browser
   console shows `[Cloudflare Turnstile] Error: 110200` (hostname not on the widget's list), the form says in words
   that the human check is not set up for this site, and nobody can sign in.
4. **The relay accepts this origin**: `ALLOWED_ORIGINS` in TaoChronos's `relay/wrangler.toml` lists it, deployed by
   its Relay workflow (it runs when the change reaches `main`). The Worker passes the page's `Origin` on, so the
   relay checks the same origin as when the page called it itself.
5. **The edge rule accepts this origin**: `origins` in TaoChronos's `security/rules.yaml` lists it **and the rules
   have been applied** — Actions → security → Run workflow → `apply`. A push does not apply them. This matters only
   while the Worker has no `RELAY` binding and reaches the relay through the zone: until then Cloudflare blocks
   those calls before they reach the relay, with a 403 page, and every question answers with that 403.

## Checking

`bash cloud/zixi/check.sh` asks the live services and prints, step by step, what is done and what is left (the
steps are those of [`docs/deploy-zixi.md`](../../docs/deploy-zixi.md), the owner's tutorial). By hand:

```bash
curl -sI https://zixi.impf.ai/ | grep -iE '^(HTTP|server|cache-control|content-security-policy)'
curl -s -o /dev/null -w '%{http_code}\n' https://zixi.impf.ai/index.html   # 200, not 307
curl -s -w ' %{http_code}\n' https://zixi.impf.ai/auth/me
#   {"error":"session",…} 401   the console answers (nobody is signed in)
#   {"error":"accounts_off"} 404   deployed without the console: step 1
curl -s -w ' %{http_code}\n' -X POST -H 'Origin: https://zixi.impf.ai' -H 'Content-Type: application/json' \
  -d '{}' https://zixi.impf.ai/account/sessions/end-others
#   {"error":"session",…} 401   the console accepts this origin
#   {"error":"origin"} 403      step 2
curl -s -w ' %{http_code}\n' https://zixi.impf.ai/api/promo
#   {"error":"sign_in"} 401     the questions a day are set up (404 promo_off: deployed without the console)
curl -s https://zixi.impf.ai/auth/config   # "turnstile": the widget's site key, or null when Turnstile is off
curl -s -w ' %{http_code}\n' -X POST -H 'Origin: https://zixi.impf.ai' -H 'Content-Type: application/json' \
  -d '{}' https://chat-api.impf.ai/v1/chat/completions
#   {"error":{…,"type":"sign_in"}} 401          the relay and the edge rule accept this origin (the Worker's calls)
#   {"error":{…,"type":"forbidden_origin"}} 403  step 4
#   an HTML page, 403                            step 5
```

The Turnstile hostname (step 3) shows only in a browser: start a sign-in on the site.

Locally: `npm ci --ignore-scripts` here, build the app, then `npx wrangler dev` serves the build with these headers
on `http://localhost:8787` (no console is bound: `/auth/…` answers 404).

## The headers

`_headers` applies to the static files only; the Worker sets its own on what it answers. The entry page, the service
worker and the manifest are revalidated on every visit (`no-cache`); files under `/assets/` carry a content hash in
their names and are cached for a year.

The Content-Security-Policy allows the build's own script and stylesheet, images from this origin, `data:` and
`blob:`, connections to this origin (questions go to `/api/chat`, and the Worker passes them on to the relay), to Open-Meteo
(`https://api.open-meteo.com`, `https://geocoding-api.open-meteo.com`) and to the model provider the installed app asks
everyday questions of (`https://api.minimax.io`: only a page in the app that was given the key asks it, see
[Everyday questions from the app](#everyday-questions-from-the-app)) and to no other host,
the service worker and the manifest, and Cloudflare Turnstile (`https://challenges.cloudflare.com`, as script and
frame). It allows no inline or evaluated script, no injected `<style>`, no plugin, no `<base>`, no form posted
elsewhere, no framing of the site. The site answers with TaoChronos's default service only (it has no settings
for a model of one's own). The two Open-Meteo hosts serve the personal plan's optional live weather: nothing is
sent to them until a person switches live weather on, and then only the place name they typed and that place's
coordinates rounded to two decimals, without credentials or a referrer (`apps/web/src/lib/weather.ts`).
Open-Meteo's free service is for non-commercial use and its data is CC BY 4.0, credited where a reading is shown;
a commercial deployment needs their paid plan or another source, or the two hosts removed here, which leaves the
hand-described weather working. Cloudflare's Web Analytics
beacon, where the zone injects it, is refused by this policy as well: that shows as one "Refused to load the
script" line in the console and changes nothing for the visitor.

It was checked in Chromium against a real build, served both by a small static server applying these rules and by
`wrangler dev` (the Workers runtime, which parses this file): the page renders, clicking through every view
(every button and tab, with a chart cast) raises no policy violation, the service worker installs and controls the
page, an offline reload shows the app, and a Turnstile widget (Cloudflare's test site key) renders and returns a
token.
Each thing the policy is meant to refuse was tried and was refused. When the app starts loading something new — a
font, an image host, a frame — add it here first; the browser console names what was refused ("Refused to …").

## Things to know

- The zone's edge rules and settings (TaoChronos's `security/rules.yaml`) apply to this hostname as to every host
  of `impf.ai`: HTTPS only, and requests for paths that look like scanner probes are blocked before they reach the
  site — any path containing `/.` (except `/.well-known/`) or `wp-`, or ending in `.php`, `.bak`, `.sql`, `.old`
  and the like. Do not publish a file with such a name.
- The zone also limits requests to `/api/…` to 240 in ten seconds per address (TaoChronos's `security/rules.yaml`,
  `tc-api-burst`). The page paces its history exchange well under that (60 in ten seconds), and tries again by
  itself when it is told to wait; a question is a request or three.
- A page loaded before this version asks for `/auth/pass` itself, which now answers 404: its questions fail until
  it reloads (the service worker brings the new version at the next visit).
- The app's optional interpretation gateway (`/api/interpret`) is not part of this Worker. Give its address at build
  time with the repository variable `ZIWEI_GATEWAY_URL`, as for the GitHub Pages build.
- Sign-in mail and the passkey dialog are the console's: they carry the TaoChronos name, and the mail links to the
  console's own address.
