# Copilot Instructions for TwinMind Live Copilot

This is a small Next.js app with a single client page and three local API proxy routes.

- `app/page.tsx` is the main UI. It is a `'use client'` component that manages microphone recording, transcript chunks, suggestion batches, chat state, and browser `localStorage` settings.
- `app/api/transcribe/route.ts`, `app/api/suggestions/route.ts`, and `app/api/chat/route.ts` are server-side API routes that forward requests to Groq endpoints.
- `app/lib/prompts.ts` contains the default prompt templates used for live suggestions, expanded suggestion detail, and chat.
- `app/lib/types.ts` defines shared TypeScript shapes for `TranscriptChunk`, `Suggestion`, `SuggestionBatch`, `ChatMessage`, and `AppSettings`.

## Architecture and flow

1. User pastes a Groq API key into Settings and starts the microphone.
2. The browser records audio chunks every `settings.refreshSeconds` seconds using `MediaRecorder`.
3. Each audio chunk is uploaded to `/api/transcribe` and converted into transcript text.
4. The transcript is appended locally and passed into `/api/suggestions` to generate exactly 3 live suggestions.
5. Clicking a suggestion sends a prompt to `/api/chat` using the expanded detail prompt. Direct typed questions also go to `/api/chat`.
6. The app stores user settings in `localStorage` under `meeting-copilot-settings`.

## Key conventions

- No `.env` is required. The Groq API key is entered in-browser and proxied through the Next.js API routes.
- Suggestions are expected to be returned as JSON from the model and parsed by `extractJson` in `app/api/suggestions/route.ts`.
- The app enforces exactly 3 suggestions per batch and adds fallback suggestions if the model returns fewer.
- `previousSuggestions` is passed to the suggestions route to reduce repetition across batches.
- `chatHistory` is trimmed to the last 12 messages before being forwarded to the model.
- `settings.suggestionModel` and `settings.chatPrompt` are used for both suggestion and chat generation, while transcription uses `settings.transcriptionModel`.

## Developer workflow

- Install: `npm install`
- Run locally: `npm run dev`
- Build: `npm run build`
- Serve build: `npm run start`
- Lint: `npm run lint`

## Important files

- `README.md` — app overview and run instructions.
- `app/page.tsx` — everything UI-related, including mic lifecycle, local state, and fetch code.
- `app/api/transcribe/route.ts` — sends audio to Groq transcription.
- `app/api/suggestions/route.ts` — builds live suggestion prompt and parses JSON output.
- `app/api/chat/route.ts` — builds chat completions with transcript context.
- `app/lib/prompts.ts` — editable prompt defaults used by the UI.
- `app/lib/types.ts` — shared data models.

## Notes for agents

- Avoid adding unrelated backend structure; this repo is intentionally minimal and expects a single Next.js app.
- If changing the suggestion prompt shape, update both the UI settings and the server-side parser in `app/api/suggestions/route.ts`.
- Keep the existing fetch endpoints (`/api/transcribe`, `/api/suggestions`, `/api/chat`) stable unless the whole client/server contract is revised.
- The UI stores settings persistently in browser `localStorage`; changes to settings should preserve that behavior.

Please review this file and let me know if any execution details or edge cases should be added.