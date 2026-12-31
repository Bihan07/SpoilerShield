# SpoilerShield

**Enjoy the story. Not the spoilers.**

SpoilerShield is an AI-powered spoiler protection system that helps users browse online discussions without accidentally encountering spoilers for movies and TV shows.

It combines a React dashboard, a Chrome browser extension, a FastAPI backend, and Google's Gemini AI to analyse online content based on the user's exact viewing progress.

## Features

- **Personalised Watchlist:** Add movies and TV shows and specify the latest season and episode watched.
- **AI-Powered Classification:** Uses Google Gemini to classify content into three categories:
  - **SAFE:** Content does not reveal information beyond the user's watched progress.
  - **POTENTIAL SPOILER:** Content may contain spoilers or its chronology is uncertain.
  - **MAJOR SPOILER:** Content reveals significant plot developments beyond the user's watched progress.
- **Real-Time Reddit Protection:** Automatically detects and analyses relevant Reddit posts and comments.
- **Automatic Content Blurring:** Protects content while it is being analysed.
- **User-Controlled Revealing:** Allows users to review potential spoilers and explicitly reveal hidden major spoilers.
- **Fail-Closed Protection:** Uncertain content remains protected if AI analysis fails or the backend is unavailable.
- **Dynamic Content Detection:** Detects changes to Reddit content and prevents outdated analysis results from being applied.
- **Analysis Queue and Batching:** Uses request queuing, batching, caching and rate limiting to manage AI requests efficiently.
- **Activity Tracking:** Records analysis activity and provides statistics through the dashboard.

## How It Works

1. Users add their favourite movies and TV shows to the dashboard's Watchlist.
2. They specify the latest season and episode they have watched.
3. The Chrome extension detects relevant posts and comments while browsing Reddit.
4. Detected content is initially blurred and sent to the FastAPI backend.
5. The backend uses Google Gemini to analyse the content against the user's viewing progress.
6. The extension applies the appropriate protection based on the classification.
7. Users can monitor statistics and review detection history through the dashboard.

## System Architecture


```mermaid
flowchart TB
    subgraph CLIENTS[" "]
        direction LR
        DASH["React Dashboard<br/>React · Vite · Tailwind CSS"]
        EXT["Chrome Extension<br/>JavaScript · Manifest V3"]
    end

    API["FastAPI Backend<br/>Settings · Analysis · Queue · Cache"]

    subgraph SERVICES[" "]
        direction LR
        DB[("SQLite local dev · PostgreSQL deployed<br/>Activity · Statistics")]
        AI["Google Gemini API<br/>AI Classification"]
    end

    DASH -->|"Settings & Viewing Progress"| API
    EXT -->|"Analysis Requests & Results"| API

    API -->|"Store & Retrieve Activity"| DB
    API <-->|"Classification Requests & Results"| AI

    classDef component fill:#1b1b1f,stroke:#a1a1aa,color:#f4f4f5,stroke-width:1.5px
    classDef backend fill:#252529,stroke:#d4d4d8,color:#ffffff,stroke-width:2px

    class DASH,EXT,DB,AI component
    class API backend

    style CLIENTS fill:transparent,stroke:transparent
    style SERVICES fill:transparent,stroke:transparent

    linkStyle default stroke:#a1a1aa,stroke-width:1.5px,color:#d4d4d8
```

Both clients share one backend, so dashboard settings determine what the extension protects against.


## Technology Stack

| Component | Technologies |
|---|---|
| Frontend | React, Vite, JavaScript, Tailwind CSS |
| Backend | Python, FastAPI, Pydantic |
| Database | SQLite for local development; PostgreSQL for deployed judge accounts |
| AI | Google Gemini API |
| Browser Extension | Chrome Extension APIs, JavaScript, HTML, CSS |
| Version Control | Git, GitHub |

## Project Structure

```text
SpoilerShield/
│
├── apps/
│   └── extension/       # Chrome extension
│
├── backend/             # FastAPI backend and AI analysis
│
├── dashboard/           # React dashboard
│
├── data/                # Project reference data
│
├── docs/                # Project documentation
│
├── .gitignore
└── README.md
```

## Installation and Setup

### Prerequisites

Make sure you have the following installed:

- Python 3.10 or later
- Node.js and npm
- Google Chrome
- Git
- Google Gemini API key

### 1. Clone the Repository

```bash
git clone https://github.com/Bihan07/SpoilerShield.git
cd SpoilerShield
```

### 2. Set Up the Backend

Open a terminal:

```bash
cd backend
```

Create and activate a virtual environment.

**Windows PowerShell:**

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
```

Install the dependencies:

```bash
pip install -r requirements.txt
```

Configure the environment variables using the provided `.env.example` file. Add your Gemini API key to the backend `.env` file.

Local development continues to use `backend/state/settings.json` and
`backend/state/activity.sqlite3`. For deployed accounts, configure the backend
environment with `APP_ENV=production`, `STORAGE_BACKEND=postgres`, and a
backend-only `DATABASE_URL`. The PostgreSQL schema is initialized idempotently
at startup. New users start with empty settings and activity; local SQLite and
JSON data are not imported.

Start the backend:

```bash
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

The backend will be available at:

`http://127.0.0.1:8000`

### 3. Set Up the Dashboard

Open a separate terminal:

```bash
cd dashboard
npm install
```

Configure the dashboard environment variables:

```env
VITE_USE_MOCK_API=false
VITE_API_BASE_URL=http://localhost:8000
```

Production builds always use the authenticated API rather than mock data. Set
`VITE_API_BASE_URL` to the deployed FastAPI URL in the production build
environment.

Start the dashboard:

```bash
npm run dev
```

Open the local URL displayed in the terminal.

### 4. Load the Chrome Extension

1. Open Google Chrome.
2. Navigate to `chrome://extensions/`.
3. Enable **Developer mode**.
4. Click **Load unpacked**.
5. Select the `apps/extension` folder inside the SpoilerShield project.
6. Ensure the backend is running.
7. In the dashboard's **Connect Chrome extension** section, generate a pairing
   code and enter it in the extension popup.
8. Open Reddit and test the spoiler protection.

For deployment, set `API_BASE_URL` in `apps/extension/background.js` to the
deployed FastAPI URL and add that API origin to `host_permissions` in
`apps/extension/manifest.json`. Keep the permission limited to the exact API
origin, then reload and redistribute the extension.

## API Endpoints

The FastAPI backend provides endpoints for communication between the dashboard, extension and backend.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/settings` | Retrieve protection settings |
| POST | `/settings` | Update protected shows and viewing progress |
| POST | `/analyze` | Analyse individual content |
| POST | `/analyze/batch` | Analyse multiple content items |
| GET | `/activity` | Retrieve activity history |
| GET | `/stats` | Retrieve dashboard statistics |
| POST | `/extension/pairing-codes` | Generate an authenticated, temporary extension pairing code |
| POST | `/extension/pair` | Exchange a one-time pairing code for an extension credential |
| GET | `/extension/devices` | List the authenticated user's paired extensions |
| DELETE | `/extension/devices/{device_id}` | Revoke one of the authenticated user's extensions |

## Important Notes

- A valid Google Gemini API key is required for AI-powered classification.
- Keep API keys and other secrets in local environment files. Never commit them to GitHub.
- Extension pairing codes expire after five minutes and are single-use. Generate a separate code for each extension installation.
- If AI analysis cannot confidently establish that content is safe, SpoilerShield uses a fail-closed approach and keeps the content protected.
- The current browser extension focuses on Reddit posts and comments.

## Future Scope

- Extend spoiler protection to YouTube comments and X.
- Introduce multilingual spoiler classification.
- Improve detection of indirect and subtle spoilers.
- Add custom spoiler sensitivity and protection rules.
- Expand support to additional browsers and mobile platforms.

## Team

- Bihan Chatterjee
- Shanaya Bali

---

**SpoilerShield — Enjoy the story. Not the spoilers.**