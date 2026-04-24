# Live Meeting Copilot

TwinMind-style assessment app: mic transcription on the left, live suggestions in the middle, and continuous chat on the right.

## Features

- Start/stop microphone recording
- Audio chunking every ~30 seconds using `MediaRecorder`
- Groq Whisper Large V3 transcription
- Exactly 3 live suggestions per refresh using `openai/gpt-oss-120b`
- Newest suggestion batch appears first, old batches remain visible
- Click a suggestion to expand it in the right-side chat panel
- Direct typed chat questions
- Settings screen for Groq API key, models, prompts, context windows, refresh interval, and temperature
- Session export as JSON with transcript, suggestion batches, chat history, and timestamps

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000, paste your Groq API key in Settings, and start the mic.

## Deploy

Deploy to Vercel, Netlify, or Replit. No server environment variable is required because the evaluator pastes their own Groq API key in the app Settings screen.

## Notes

The Groq API key is saved only in browser localStorage for convenience. It is sent to this app's Next.js API routes only to proxy the Groq request and avoid browser CORS issues.
