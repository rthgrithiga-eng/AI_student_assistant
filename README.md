# AI Student Assistant

A responsive static single-page application for organizing student notes, tasks, study sessions, quizzes, and profile information.

## Run locally

From this folder, start any static server, for example:

```powershell
python -m http.server 8080
```

Then open `http://localhost:8080`.

## Local-only storage

The app stores demo accounts and application data in browser `localStorage`. It is intended for demonstration only:

- Password hashes are stored locally, but this is not production authentication.
- Browser data can be cleared or modified by the user.
- No AI API key or private credential is included.
- Quiz questions come from a local demo question bank.

No framework or package installation is required.
