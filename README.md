# Fenerbahçe Fan Hub

Fan app for Fenerbahçe SK supporters: live matches, statistics, a prediction league, a squad builder and push notifications, installable on the phone as a PWA.

[![Live Demo](https://img.shields.io/badge/Live_Demo-Visit_Site-yellow?style=for-the-badge)](https://omerkalay.com/fenerbahce-fan-hub/)

**Live Site:** https://omerkalay.com/fenerbahce-fan-hub/

![Version](https://img.shields.io/badge/version-2.72.2-blue)
![Status](https://img.shields.io/badge/status-active-success)
![React](https://img.shields.io/badge/React-19.2.0-blue)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue)
![Firebase](https://img.shields.io/badge/Firebase-Auth_+_Cloud_Functions-orange)

## What's New in v2.72.2

- **Steadier Match Day** - The score is right again a few seconds after the phone wakes up, and each match starts with a fresh prediction (v2.72.2)
- **Surer Results** - A shootout only ends with a clear winner, and a corrected result puts points, notifications and open cards right everywhere (v2.72.1)
- **Predicted Eleven** - Once the lineup is out, the card shows how many starters a fan got right, with faces; a tap puts the eleven on the pitch with how many fans picked each player
- **Score Predictions** - What fans predicted in plain rows with club crests
- **Home Screen** - Opponent analysis stays on top until kickoff, and both predictions come right under the lineups
- **Closing Days** - When transfer windows close in Türkiye and 12 other countries, kept up to date by itself

<details>
<summary>Previous: v2.71.0 – v2.71.1</summary>

- **Private Predictions** - The public tables no longer hold which matches a fan predicted (v2.71.1)
- **Safer Cup Nights** - Missing, early or corrected answers about a cup match no longer give wrong points, and a corrected result corrects them
- **Every Goal Told** - Goals scored close together each get their own notification, and a result notification that was refused is sent again
- **Live From Kickoff** - The score starts by itself on every page, and a finished match moves to the played ones with its penalties
- **Notification Settings** - They follow the permission of the browser, and signing out without a connection stops the notifications too
- **Sent Notifications** - Administrators see every notification sent and who it reached
- **Numbered Fans** - Fans without a name on their account each have a number of their own

</details>

<details>
<summary>Previous: v2.70.0 – v2.70.1</summary>

- **Clearer Home Screen** - Everything about the match sits right under the match card, with the reactions first while it is played and last night's results together the next morning
- **Opponents** - Our record against all 87 clubs met since 2016, each opening every match with its scorers
- **Steadier Match Nights** - One wrong or late answer no longer ends a match, takes a goal back or settles predictions, and a missed result is counted the next morning
- **Injury and Suspension List** - Player photos, with the reason and the state in one row
- **Values First** - Market and squad values right under the name on player and club cards
- **Lighter Site** - Smaller pictures and fonts, and the administrator's windows load only for administrators

</details>

<details>
<summary>Previous: v2.5.0 – v2.69.2</summary>

- **v2.69.0** - Larger text, smoother swipes, steadier windows, match leaders
- **v2.68.0** - Matches of the week, last season's same matches, European away map
- **v2.67.0** - The club's 120th year crest until the end of the season
- **v2.66.0** - The year in review, coaches, match odds, points for the title
- **v2.65.0** - UEFA club ranking, contracts, saved points, fixture difficulty
- **v2.64.0** - Fan list for administrators, lineups under the match card
- **v2.63.0** - New lineup card, photos of all Süper Lig players, market value history
- **v2.62.0** - Cup predictions, penalty shootouts
- **v2.61.0** - Live cup scores, recent starts in Kadro Kur, clearer text
- **v2.60.0** - Player and club cards for the other clubs
- **v2.59.0** - Confirmed transfers, statistics in tabs, opponent's best and worst sides
- **v2.58.0** - Place in the league, dropped points
- **v2.57.0** - Penalty table, home, away and big clubs' tables
- **v2.56.0** - Swipes inside sections, steadier windows
- **v2.55.0** - Market values, app-like windows and tabs, European nights
- **v2.54.0** - Season report on the home screen
- **v2.53.0** - Former players and European goals in İstatistikler
- **v2.52.0** - Next match and Süper Kupa in Fikstür
- **v2.51.0** - League rankings, keepers and play-off opponents
- **v2.50.0** - Player search and the last eleven in Kadro Kur
- **v2.49.0** - New match card
- **v2.48.0** - European chances, streaks
- **v2.47.0** - Player photos on the statistics page
- **v2.46.0** - Opponent player photos
- **v2.45.0** - Match leaders, opponent's last eleven, 90-minute predictions
- **v2.44.0** - Title and top-four chances, national team matches
- **v2.43.0** - Simpler league tables with team profiles, squad appearances
- **v2.42.0** - Half-season report, player comparison, points race
- **v2.41.0** - Friendlies, past meetings with the opponent
- **v2.40.0** - Page swipes, full-screen shares, shot map, real player positions
- **v2.39.0** - Notification list, live rival scores and tables, fan profiles, offline opening
- **v2.38.0** - Fan polls, season-end prediction, home screen install
- **v2.36.0** - Flat design, match reactions, remaining fixtures and what-if table
- **v2.34.0** - Player pages
- **v2.32.0** - Simpler Kadro Kur
- **v2.31.0** - Automatic card and suspension tracking
- **v2.27.0** - 24-hour photo and link shares
- **v2.25.0** - İlk 11 predictions
- **v2.23.0** - Live match alerts
- **v2.22.0** - Score predictions, Tahmin Ligi and opponent analysis
- **v2.21.0** - Player of the match vote
- **v2.19.0** - Champions League night look
- **v2.17.0** - Targeted notifications
- **v2.14.0** - Match centre
- **v2.13.0** - Verified lineups and admin panel
- **v2.12.0** - Türkiye Kupası and the European journey
- **v2.9.0** - Google sign-in
- **v2.8.0** - İstatistikler tab
- **v2.7.0** - TypeScript migration
- **v2.5.0** - Fikstür tab

</details>

## Features

### Home Screen (Pano)
- **Match Card**: Countdown, live score, goals, red cards and the final result of the current match
- **Match Centre**: Events, statistics and lineups, with a shot map, substitutions, player ratings and match leaders when the data has them
- **Full-Time Card**: The result as a picture to share
- **Around the Match**: "Who will win?" poll, score and İlk 11 predictions, opponent analysis with match odds, changes in the lineup, ready-made reactions during the match, and a 24-hour player of the match vote
- **League and Europe Windows**: Süper Lig table (overall, home, away and big clubs), matches of the week, remaining fixtures with their difficulty, what-if table, title and top-four chances with the points needed, squad values; in Europe, Fener's route, league phase, bracket, chances, club and country ranking
- **Live Rivals**: Scores of the title rivals and what they do to the table while they play
- **When There Is Something to Show**: 24-hour photo and link shares, fan polls, transfers, birthdays, national team matches, half-season, season and year reports

### Fixtures (Fikstür)
- Current season and the two before it, with opponent search and home, away and competition filters
- Süper Lig, Türkiye Kupası and Süper Kupa (from 2026/27), European matches with their qualifiers, and friendlies
- Match centre for finished matches that ESPN covers

### Statistics (İstatistikler)
- **Oyuncular**: Goal and assist rankings for Fenerbahçe, the league and Europe, player of the match awards, appearances and player search, for three seasons
- **Takım**: Recent form, points race, the same matches last season, coaches' records, our record against every opponent, streaks, where the European goals were scored from and a map of the European away matches
- **Lig**: Fenerbahçe's place in each statistic, dropped and saved points, penalties and goalkeepers
- **Kadro**: Injuries, suspensions and card risk, transfers, contracts, squad value and former players

### Prediction League (Tahmin Ligi)
- Score predictions for league, European and domestic cup matches, İlk 11 predictions for league and European matches, and a season-end prediction, with season and monthly tables, badges and fan profiles
- An exact score is worth 3 points and the right result 1; only the first 90 minutes and stoppage time count
- Individual predictions are visible only to the fan who made them

### Squad Builder (Kadro Kur)
- Ten formations, drag and drop or tap to place and swap, undo, and the last starting eleven in one tap
- Starts in the last five league and European matches, plus injury and suspension marks, while picking players
- Save the lineup as an İlk 11 prediction, share it or download it as a picture

### Player and Club Cards
- Tap a player or a club on almost any screen for season numbers, recent matches, market value over time and squad
- Compare two Fenerbahçe players side by side

### Notifications
- Match day and reminders 3 hours, 1 hour, 30 minutes and 15 minutes before kickoff
- Goals, disallowed goals, red cards, kickoff, half time and full time
- Injuries and suspensions, transfers, rivals' dropped points, goals for national teams, prediction reminders and results, new shares and announcements
- Every fan chooses their own in **Ayarlar → Bildirimler** after Google sign-in; the bell in the header lists the recent ones

### App
- Installable PWA with swipes between pages, pull-down windows and an unread count on the icon
- Opens without a connection, with the last saved match, fixtures, league table and squad
- Night look before Champions League, Europa League and Conference League matches; moving, still or plain background; normal or larger text

### Administration (Yönetim)
- **Site**: Health of the data jobs, and live or saved data for fixtures, standings and statistics
- **İlk 11**: Review, build, publish or remove the starting eleven
- **Oyuncular**: Injuries and doubts by hand; league cards and suspensions are counted automatically and can be corrected
- **Taraftarlar**: Usage numbers, and the list of fans with their notifications, votes and predictions
- Shares, fan polls and notifications start from the buttons on the home screen, and **Geçmiş bildirimler** lists what was sent and who got it

## Tech Stack

- **Frontend**: React 19, TypeScript 5.9, Vite 5, Tailwind CSS 4
- **Backend**: Firebase Cloud Functions (Node.js 22, `europe-west1`)
- **Database**: Firebase Realtime Database
- **Auth and Push**: Firebase Authentication (Google) and Firebase Cloud Messaging
- **PWA**: Workbox through `vite-plugin-pwa`
- **Hosting**: GitHub Pages

### Data Sources

| Source | Used for |
|--------|----------|
| ESPN (no key) | League and European fixtures, live scores, lineups, events, standings and statistics |
| SofaScore (RapidAPI key) | Match schedule, Turkish cups including their live score, squad, ratings, photos and market values |
| Wikidata (no key) | Players who wore both shirts, new coaches, cities of European away matches, and ids for player photos |
| FIFA and TFF (no key) | Opening and closing days of the transfer windows |

## Architecture

```
GitHub Pages (React PWA)
   │
   ├── ESPN                   fixtures, standings and statistics, read by the browser
   ├── Realtime Database      public sports data and the fan's own records, read-only
   └── Cloud Functions /api   cached data, images and every write
          │
          ├── Realtime Database
          └── ESPN, SofaScore, Wikidata, FIFA, TFF, Firebase Cloud Messaging
```

- Browsers never write to the database. Votes, predictions, reactions and settings go through the API, which checks the Google sign-in.
- Sports data under `cache` is public. A fan's own records are readable only by that fan, and `ops` (drafts, locks, health and audit records) only by the server.
- A failed provider call keeps the last good data.

### Scheduled Functions

| Function | Schedule | What it does |
|----------|----------|--------------|
| `dailyDataRefreshEurope` | 06:00 Istanbul (03:00 UTC) | Refreshes fixtures, squad, statistics, photos and the other cached data, then cleans up old records |
| `updateLiveMatchEurope` | Every minute | Lineups from 90 minutes before kickoff, the live match from 30 minutes before, and national team matches |
| `checkMatchNotificationsEurope` | Every minute | Sends the match reminders that are due |
| `reconcileTopicSyncEurope` | Every 5 minutes | Keeps announcement subscriptions in step, removes expired shares and polls, checks health and sends squad and rival news |

### API

Base address: `https://europe-west1-YOUR-PROJECT.cloudfunctions.net/api`

| Endpoint | Method | Access |
|----------|--------|--------|
| `/next-match`, `/next-3-matches`, `/match-status`, `/live-match` | GET | Public |
| `/cup-fixtures?seasonStartYear=YYYY`, `/uefa-journey?seasonStartYear=YYYY` | GET | Public |
| `/match-summary/:matchId`, `/standings` | GET | Public |
| `/squad?include=former`, `/opponent-players/:espnTeamId` | GET | Public |
| `/player-image/:id`, `/team-image/:id`, `/health` | GET | Public |
| `/reminder` | GET, POST, DELETE | Signed in |
| `/poll-vote`, `/motm-vote`, `/fan-poll-vote` | POST | Signed in |
| `/score-prediction`, `/xi-prediction`, `/rank-prediction` | POST | Signed in |
| `/match-reaction`, `/share-reaction` | POST | Signed in |
| `/share-image/:id` | GET | Signed in |
| `/refresh` | GET | `x-admin-key` header |
| `/admin/*` | Several | Administrator claim |

### Live Matches

- ESPN is read every minute for Süper Lig and European matches. The scheduled match is accepted only when teams and kickoff time agree.
- ESPN does not cover the Turkish cups, so their score, goals, cards and substitutions come from SofaScore every few minutes, within a request limit per match. These matches have no live statistics, and their lineup is published by hand.
- An automatic starting eleven needs 11 complete players on both sides in two checks in a row, and automatic publishing stays off until an administrator turns it on. A lineup published by hand is never overwritten.

### SofaScore Requests

The daily refresh needs two or three requests. Opponent, ranking and league photos, squad values and live cup scores share the rest of the monthly RapidAPI quota, and each stops at its own reserve. All photo and squad steps leave 100 requests for every Turkish cup match before the renewal. Our own squad photos and crests are renewed every 30 days, and photos and squads already stored are not requested again every day.

## Project Structure

```
fenerbahce-fan-hub/
├── functions/
│   ├── handlers/       # HTTP endpoints, sign-in checks and rate limits
│   ├── schedulers/     # The four scheduled functions
│   ├── services/       # ESPN, SofaScore and Wikidata access, caches, pushes, predictions
│   ├── utils/          # Pure helpers
│   ├── constants/      # ESPN competitions
│   └── scripts/        # Administrator claim script
├── src/
│   ├── components/     # Screens and windows: admin, clubs, match-lineups, player, statistics, uefa
│   ├── contexts/       # Sign-in, data source and player card state
│   ├── data/           # Formations
│   ├── dev/            # Live match simulator, left out of production builds
│   ├── hooks/          # Data loading and interaction hooks
│   ├── services/       # ESPN, backend, administration and analytics clients
│   ├── theme/          # Backgrounds, crests and European night looks
│   └── utils/          # Pure helpers
├── public/             # Icons, link preview and push service worker template
├── rules/              # Database rules tests
├── scripts/            # Service worker generation and build checks
├── docs/               # Region migration record
└── database.rules.json # Realtime Database rules
```

Tests sit next to the files they cover.

## Installation & Setup

### Prerequisites

- Node.js 22 and npm 10 or newer
- A Firebase project with Google sign-in, Realtime Database, Cloud Functions and Cloud Messaging
- A RapidAPI key for SofaScore
- Java 21 for the database rules tests

### Frontend

```bash
git clone https://github.com/omerkalay/fenerbahce-fan-hub.git
cd fenerbahce-fan-hub
npm install
```

Create a `.env` file:

```env
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
VITE_FIREBASE_MEASUREMENT_ID=...
VITE_FIREBASE_DATABASE_URL=...
VITE_BACKEND_ORIGIN=https://europe-west1-YOUR-PROJECT.cloudfunctions.net
```

The public Web Push key is in `src/utils/notificationHelpers.ts` and the allowed web addresses are in `functions/config.js`; change both for your own project.

```bash
npm run dev
```

In development, `?mockLive=second-half` opens the live match simulator and `?adminStatusPreview=1` opens the player status editor. Neither writes to Firebase.

### Cloud Functions

```bash
npm install --prefix functions
firebase functions:secrets:set RAPIDAPI_KEY
firebase functions:secrets:set RAPIDAPI_HOST
firebase functions:secrets:set ADMIN_REFRESH_KEY
firebase deploy --only functions
firebase deploy --only database
```

Optional packages are left out on purpose, so picture compression uses the WebAssembly build of sharp.

Fill the cache once after the first deploy:

```bash
curl -H "x-admin-key: YOUR_ADMIN_REFRESH_KEY" https://europe-west1-YOUR-PROJECT.cloudfunctions.net/api/refresh
```

### Administrator

No endpoint can grant administrator access. The account must be a verified Google account. Run this in `functions/` with Application Default Credentials, then sign out and back in:

```bash
npm run admin:claim -- FIREBASE_AUTH_UID
```

Add `--remove` to take the access back.

## Testing & Quality

| Command | Description |
|---------|-------------|
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint, no warnings allowed |
| `npm run test` | Vitest in watch mode |
| `npm run test:run` | All frontend and functions tests once |
| `npm run test:rules` | Database rules tests in the local emulator |
| `npm run build` | Production build, checked for leftover development code |
| `npm run check` | All of the above except watch mode |

GitHub Actions runs the type check, lint, tests, rules tests and build on every pull request and every push to `main`.

## Deployment

- **Frontend**: A push to `main` that passes every check is published to GitHub Pages.
- **Functions and rules**: Deployed by hand with the Firebase CLI, only when `functions/` or `database.rules.json` changed. When a release changes both sides, the functions go first.

## Contributing

This is a personal fan project. Suggestions and feedback are welcome!

## License

Copyright © 2025-2027 omerkalay. All rights reserved. The source is public for viewing only; please ask before using any of it. See [LICENSE](LICENSE).

This is an unofficial fan project, not affiliated with or endorsed by Fenerbahçe SK. The Fenerbahçe name and crest, player photos and other third-party material belong to their respective owners.

## Credits

- **Data**: ESPN, SofaScore (RapidAPI), Wikidata, FIFA, TFF
- **Design Inspiration**: Modern sports apps
- **Icons**: Lucide React
- **Team**: Fenerbahçe SK

---

Made with passion for Fenerbahçe fans

**v2.72.2** | January 2027
