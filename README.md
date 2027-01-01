# SpoilerShield

### Enjoy the story. Not the spoilers.

**An AI-powered spoiler protection system that lets you browse online discussions without ruining your favourite movies and TV shows.**

[Live Dashboard](https://spoiler-shield-silk.vercel.app/) · [Backend Health](https://spoilershield-backend.onrender.com/health)

---

## Getting Started

Follow these steps to test SpoilerShield.

### Step 1: Open the Live Dashboard

Visit the [SpoilerShield Dashboard](https://spoiler-shield-silk.vercel.app/).

- The application automatically creates an anonymous user session.
- No email or password registration is required.
- Add the movies or TV shows you want to protect.
- Enter the latest season and episode you have watched.
- Your watchlist and viewing progress will be saved to your individual account.

**Note:** The Render backend may sleep when inactive. Opening the dashboard automatically wakes it up, but the first load may take a little longer. If the backend shows as unavailable, please wait a minute and reload the dashboard.Google Chrome is recommended for the best experience.

### Step 2: Download the Chrome Extension

1. Open the [SpoilerShield GitHub Repository](https://github.com/Bihan07/SpoilerShield).
2. Click the green **Code** button.
3. Select **Download ZIP**.
4. Extract the downloaded ZIP file to a location on your computer.

### Step 3: Install the Extension

1. Open Google Chrome.
2. Navigate to `chrome://extensions/`.
3. Enable **Developer mode** using the toggle in the top-right corner.
4. Click **Load unpacked**.
5. Navigate to the extracted SpoilerShield project folder.
6. Select the `apps/extension` folder.
7. The SpoilerShield extension should now appear in your installed extensions.

### Step 4: Connect Your Dashboard and Extension

1. Return to the SpoilerShield dashboard.
2. Locate the extension connection section.
3. Click the option to generate a pairing code.
4. Click the SpoilerShield extension icon in Chrome.
5. Enter the pairing code in the extension popup.
6. Complete the pairing process.

**Note:** Pairing codes are temporary, single-use codes that expire after five minutes.

### Step 5: Test Spoiler Protection

1. Open [Reddit](https://www.reddit.com/) in Google Chrome.
2. Browse posts and comments as you normally would.
3. SpoilerShield automatically detects relevant content and initially hides it while AI analysis takes place.
4. SAFE content becomes visible.
5. POTENTIAL_SPOILER content is flagged for review.
6. MAJOR_SPOILER content remains hidden until you explicitly reveal it.

You can also pause or resume spoiler protection using the extension popup.

---

## 1. Overview

Have you ever encountered a major plot twist while browsing Reddit before watching the episode yourself?

SpoilerShield aims to solve this problem.

SpoilerShield is an AI-powered spoiler protection platform that analyses online content against a user's exact movie or TV show viewing progress. It combines a web dashboard, a Chrome extension, a FastAPI backend, Google Gemini AI, and persistent database storage to identify and protect users from potential spoilers.

Users maintain a personalised watchlist, while the Chrome extension automatically detects and analyses Reddit posts and comments. Content is initially hidden while being analysed and is displayed or kept protected according to its spoiler classification.

Each user receives an independent anonymous session, allowing multiple users to use SpoilerShield without sharing their watchlists or detection history.

## 2. Key Features

- **Personalised Watchlist:** Add movies and TV shows and specify the latest season and episode watched.
- **AI-Powered Spoiler Detection:** Uses Google Gemini to analyse content against individual viewing progress.
- **Three-Level Classification:**
  - SAFE – Content can be displayed.
  - POTENTIAL_SPOILER – Content may contain spoilers and can be reviewed.
  - MAJOR_SPOILER – Significant potential spoilers remain hidden until explicitly revealed.
- **Automatic Content Blurring:** Hides detected content while analysis is taking place.
- **Reddit Integration:** Detects and analyses Reddit posts and comments while browsing.
- **Independent User Accounts:** Automatically creates separate anonymous sessions for users.
- **Secure Extension Pairing:** Connects browser extensions to individual dashboard accounts using temporary, one-time pairing codes.
- **Persistent Activity History:** Stores detection history and statistics in PostgreSQL in production.
- **Fail-Closed Protection:** Uncertain results remain protected if AI analysis fails or times out.
- **Dynamic Content Detection:** Handles newly loaded or changed content without applying outdated analysis results.
- **Analysis Optimisation:** Uses queuing, batching, caching, and rate limiting to manage AI requests efficiently.

## 3. How It Works

1. A user opens the SpoilerShield dashboard.
2. The application creates an independent anonymous user session.
3. The user adds protected shows and updates their latest watched episode.
4. The user generates a temporary extension pairing code.
5. The Chrome extension is paired with that user's dashboard account.
6. When the user browses Reddit, the extension detects relevant posts and comments.
7. Content is initially blurred and sent to the backend for analysis.
8. The backend retrieves the user's protected shows and viewing progress.
9. Google Gemini analyses the content and returns a classification.
10. The extension applies the appropriate protection.
11. Detection activity and statistics are saved for that user.

## 4. Spoiler Classification

| Classification | Behaviour |
|---|---|
| SAFE | Content is displayed normally. |
| POTENTIAL_SPOILER | Content is flagged for user review. |
| MAJOR_SPOILER | Content remains hidden until the user chooses to reveal it. |

SpoilerShield follows a fail-closed approach: when the system cannot confidently establish that content is safe, it avoids exposing potentially harmful content.

## 5. System Architecture

```mermaid id="s2485w"
flowchart TD
    USER["User"]

    subgraph CLIENT["Client Applications"]
        DASH["React Dashboard"]
        EXT["Chrome Extension"]
    end

    AUTH["Supabase Anonymous Authentication"]

    API["FastAPI Backend"]

    subgraph SERVICES["Backend Services"]
        CLASSIFIER["Gemini Classification"]
        PAIRING["Extension Pairing"]
        STORAGE["User-Based Storage"]
    end

    DB[("Supabase PostgreSQL")]

    USER --> DASH
    DASH --> AUTH
    AUTH --> API

    DASH -->|"Watchlist and Progress"| API
    EXT -->|"Pairing and Analysis"| API

    API --> PAIRING
    API --> CLASSIFIER
    API --> STORAGE

    STORAGE --> DB
    CLASSIFIER -->|"Classification Result"| API
    API -->|"Protection Decision"| EXT
```

The dashboard and extension communicate through a shared FastAPI backend. Supabase anonymous authentication identifies users, while user-specific storage keeps watchlists, activity, and extension credentials separate.

## 6. Technology Stack

| Component | Technologies |
|---|---|
| Dashboard | React, Vite, JavaScript, Tailwind CSS |
| Backend | Python, FastAPI, Pydantic |
| AI Classification | Google Gemini API |
| Authentication | Supabase Anonymous Authentication |
| Production Database | PostgreSQL |
| Local Development Storage | SQLite and JSON |
| Browser Extension | Chrome Extension APIs, JavaScript, HTML, CSS |
| Deployment | Vercel, Render, Supabase |
| Version Control | Git and GitHub |

## 7. Live Deployment

| Component | URL |
|---|---|
| Web Dashboard | [https://spoiler-shield-silk.vercel.app/](https://spoiler-shield-silk.vercel.app/) |
| Backend API | [https://spoilershield-backend.onrender.com](https://spoilershield-backend.onrender.com) |
| Backend Health Check | [https://spoilershield-backend.onrender.com/health](https://spoilershield-backend.onrender.com/health) |

The dashboard is deployed on Vercel, the FastAPI backend on Render, and PostgreSQL is used for persistent production storage.

## 8. Getting Started Locally

### Prerequisites

- Python 3.10 or later
- Node.js and npm
- Google Chrome
- Git
- Google Gemini API key
- Supabase project

### Step 1: Clone the Repository

```bash id="lf47op"
git clone https://github.com/Bihan07/SpoilerShield.git
cd SpoilerShield
```

### Step 2: Configure the Backend

```bash id="qrdiz6"
cd backend
python -m venv .venv
```

Activate the virtual environment on Windows PowerShell:

```powershell id="6suuas"
.venv\Scripts\Activate.ps1
```

Install dependencies:

```bash id="1l3tk6"
pip install -r requirements.txt
```

Create a `.env` file inside the `backend` folder using `.env.example` as a template.

Configure the required variables:

```env id="5jkz78"
CLASSIFIER_MODE=gemini
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-2.5-flash
GEMINI_TIMEOUT_SECONDS=15
GEMINI_MAX_CALLS_PER_MINUTE=30
GEMINI_CACHE_TTL_SECONDS=3600

APP_ENV=development
STORAGE_BACKEND=sqlite

SUPABASE_URL=https://your-project-ref.supabase.co
```

For local development, SQLite and JSON storage are used.

For production PostgreSQL deployment, configure:

```env id="9fghcu"
APP_ENV=production
STORAGE_BACKEND=postgres
DATABASE_URL=your_postgresql_connection_string
```

Keep database credentials and API keys private. Never commit your `.env` file.

Start the backend:

```bash id="1blrzz"
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Backend address:

`http://127.0.0.1:8000`

Health check:

`http://127.0.0.1:8000/health`

### Step 3: Configure the Dashboard

Open another terminal:

```bash id="me71zd"
cd dashboard
npm install
```

Create a `.env` file inside the `dashboard` folder:

```env id="6clput"
VITE_API_BASE_URL=http://localhost:8000
VITE_USE_MOCK_API=false

VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
```

Use your own Supabase project URL and publishable key.

Start the dashboard:

```bash id="8xkcl3"
npm run dev
```

Open the local URL shown in the terminal, usually:

`http://localhost:5173`

### Step 4: Load the Chrome Extension

1. Open Google Chrome.
2. Navigate to `chrome://extensions/`.
3. Enable **Developer mode**.
4. Select **Load unpacked**.
5. Choose the `apps/extension` folder from the cloned repository.
6. Open the dashboard and locate the extension connection section.
7. Generate a pairing code.
8. Open the SpoilerShield extension popup.
9. Enter the pairing code to connect the extension.
10. Open Reddit and test spoiler protection.

**Local development note:** The committed extension is configured for the deployed backend. To test against a locally running backend, update the API base URL in `apps/extension/background.js` and its corresponding host permission in `apps/extension/manifest.json` to use your local API origin. Reload the extension after making the changes.

## 9. Independent User Sessions

SpoilerShield uses Supabase anonymous authentication to provide independent user sessions without requiring users to register with an email address or password.

Each user receives their own identity and isolated application data.

This includes:

- Protected shows and viewing progress.
- Detection activity and statistics.
- Paired browser extension credentials.

Extension pairing uses temporary, single-use codes that expire after five minutes.

This design allows multiple judges or users to evaluate the application independently.

## 10. API Endpoints

The FastAPI backend exposes the following endpoints:

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Check backend availability |
| GET | `/settings` | Retrieve protected shows and viewing progress |
| POST | `/settings` | Update user settings |
| POST | `/analyze` | Analyse individual content |
| POST | `/analyze/batch` | Analyse multiple content items |
| GET | `/activity` | Retrieve detection history |
| GET | `/stats` | Retrieve activity statistics |
| POST | `/extension/pairing-codes` | Generate a temporary pairing code |
| POST | `/extension/pair` | Pair an extension using a one-time code |
| GET | `/extension/devices` | List paired extensions |
| DELETE | `/extension/devices/{device_id}` | Revoke a paired extension |

Authenticated endpoints require the appropriate user access token.

## 11. Project Structure

```text id="mic3bh"
SpoilerShield/
|
|-- apps/
|   |-- extension/
|       |-- background.js
|       |-- content.js
|       |-- manifest.json
|       |-- popup/
|
|-- backend/
|   |-- main.py
|   |-- auth.py
|   |-- schemas.py
|   |-- routes/
|   |-- services/
|   |-- tests/
|   |-- .env.example
|
|-- dashboard/
|   |-- src/
|   |-- public/
|   |-- package.json
|   |-- .env.example
|
|-- data/
|-- docs/
|-- .gitignore
|-- README.md
```

## 12. Security and Reliability

- API keys and database credentials are kept in backend environment variables.
- The Gemini API key is never placed in the browser extension or dashboard.
- Dashboard API requests use authenticated user sessions.
- User data is isolated using authenticated user identities.
- Extension pairing codes are temporary and single-use.
- Extension permissions are restricted to the required API origin and supported websites.
- Uncertain AI classifications fail closed to protect users from accidental spoilers.

## 13. Future Scope

- Expand protection to YouTube comments and X.
- Add support for additional streaming and discussion platforms.
- Improve detection of indirect, subtle, and context-dependent spoilers.
- Introduce multilingual spoiler detection.
- Add custom spoiler sensitivity settings.
- Expand browser compatibility.

## 14. Team

**SpoilerShield Team**

- Bihan Chatterjee
- Shanaya Bali

---

**SpoilerShield — Enjoy the story. Not the spoilers.**