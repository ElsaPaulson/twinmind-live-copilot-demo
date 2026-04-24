'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Mic, MicOff, RefreshCw, Send, Settings, Sparkles, X } from 'lucide-react';
import { DEFAULT_CHAT_PROMPT, DEFAULT_DETAIL_PROMPT, DEFAULT_LIVE_SUGGESTION_PROMPT } from './lib/prompts';
import type { AppSettings, ChatMessage, Suggestion, SuggestionBatch, TranscriptChunk } from './lib/types';

const defaultSettings: AppSettings = {
  groqApiKey: '',
  suggestionModel: 'openai/gpt-oss-120b',
  transcriptionModel: 'whisper-large-v3',
  liveSuggestionPrompt: DEFAULT_LIVE_SUGGESTION_PROMPT,
  detailPrompt: DEFAULT_DETAIL_PROMPT,
  chatPrompt: DEFAULT_CHAT_PROMPT,
  liveContextChunks: 8,
  detailContextChunks: 24,
  refreshSeconds: 30,
  suggestionTemperature: 0.45,
  chatTemperature: 0.35,
};

function now() {
  return new Date().toISOString();
}

function readableTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function transcriptText(chunks: TranscriptChunk[], count: number) {
  return chunks.slice(-count).map((c) => `[${readableTime(c.timestamp)}] ${c.text}`).join('\n');
}

function previousSuggestionText(batches: SuggestionBatch[]) {
  return batches.slice(0, 5).flatMap((b) => b.suggestions.map((s) => `${s.type}: ${s.title} - ${s.preview}`)).join('\n');
}

export default function Home() {
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [showSettings, setShowSettings] = useState(true);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [transcript, setTranscript] = useState<TranscriptChunk[]>([]);
  const [suggestionBatches, setSuggestionBatches] = useState<SuggestionBatch[]>([]);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [typedQuestion, setTypedQuestion] = useState('');

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem('meeting-copilot-settings');
    if (saved) setSettings({ ...defaultSettings, ...JSON.parse(saved) });
  }, []);

  useEffect(() => {
    localStorage.setItem('meeting-copilot-settings', JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chat]);

  const canUseApi = useMemo(() => settings.groqApiKey.trim().length > 5, [settings.groqApiKey]);

  async function transcribeAudio(blob: Blob) {
    if (blob.size < 1000) return null;
    const form = new FormData();
    form.append('audio', blob, 'chunk.webm');
    form.append('apiKey', settings.groqApiKey);
    form.append('model', settings.transcriptionModel);

    const res = await fetch('/api/transcribe', { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Transcription failed.');
    const text = String(data.text || '').trim();
    if (!text) return null;
    const chunk: TranscriptChunk = { id: crypto.randomUUID(), text, timestamp: now() };
    setTranscript((prev) => [...prev, chunk]);
    return chunk;
  }

  async function generateSuggestions(updatedTranscript = transcript) {
    if (!canUseApi) {
      setError('Please paste your Groq API key in Settings first.');
      setShowSettings(true);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey: settings.groqApiKey,
          model: settings.suggestionModel,
          prompt: settings.liveSuggestionPrompt,
          transcriptContext: transcriptText(updatedTranscript, settings.liveContextChunks),
          previousSuggestions: previousSuggestionText(suggestionBatches),
          temperature: settings.suggestionTemperature,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Suggestion generation failed.');
      const batch: SuggestionBatch = { id: crypto.randomUUID(), timestamp: now(), suggestions: data.suggestions };
      setSuggestionBatches((prev) => [batch, ...prev]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAudioBlob(blob: Blob) {
    try {
      const chunk = await transcribeAudio(blob);
      if (chunk) {
        const updated = [...transcriptRef.current, chunk];
        transcriptRef.current = updated;
        await generateSuggestions(updated);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown transcription error.');
    }
  }

  const transcriptRef = useRef<TranscriptChunk[]>([]);
  useEffect(() => { transcriptRef.current = transcript; }, [transcript]);

  async function startMic() {
    if (!canUseApi) {
      setError('Please paste your Groq API key in Settings first.');
      setShowSettings(true);
      return;
    }
    setError('');
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    streamRef.current = stream;
    const recorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
    recorderRef.current = recorder;
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) void handleAudioBlob(event.data);
    };
    recorder.start(settings.refreshSeconds * 1000);
    setRecording(true);
  }

  function stopMic() {
    recorderRef.current?.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    recorderRef.current = null;
    streamRef.current = null;
    setRecording(false);
  }

  async function manualRefresh() {
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.requestData();
    } else {
      await generateSuggestions();
    }
  }

  async function askChat(content: string, promptOverride?: string) {
    if (!content.trim()) return;
    if (!canUseApi) {
      setError('Please paste your Groq API key in Settings first.');
      setShowSettings(true);
      return;
    }

    const userMsg: ChatMessage = { id: crypto.randomUUID(), role: 'user', content, timestamp: now() };
    setChat((prev) => [...prev, userMsg]);
    setTypedQuestion('');
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey: settings.groqApiKey,
          model: settings.suggestionModel,
          systemPrompt: promptOverride || settings.chatPrompt,
          transcriptContext: transcriptText(transcript, promptOverride ? settings.detailContextChunks : settings.liveContextChunks),
          chatHistory: chat,
          userMessage: content,
          temperature: settings.chatTemperature,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Chat failed.');
      const assistantMsg: ChatMessage = { id: crypto.randomUUID(), role: 'assistant', content: data.answer, timestamp: now() };
      setChat((prev) => [...prev, assistantMsg]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown chat error.');
    } finally {
      setBusy(false);
    }
  }

  function clickSuggestion(s: Suggestion) {
    const message = `Expand this live suggestion:\nType: ${s.type}\nTitle: ${s.title}\nPreview: ${s.preview}\nWhy now: ${s.why_now || ''}`;
    void askChat(message, settings.detailPrompt);
  }

  function exportSession() {
    const payload = { exportedAt: now(), transcript, suggestionBatches, chat };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meeting-copilot-session-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="app">
      <header className="topbar">
        <div className="logo"><div className="logoMark"><Sparkles size={18} /></div> Live Meeting Copilot</div>
        <div className="topActions">
          {error && <span className="subtle" style={{ color: '#991b1b' }}>{error}</span>}
          <button className="btn" onClick={manualRefresh} disabled={busy}><RefreshCw size={16} /> Refresh</button>
          <button className="btn" onClick={exportSession}><Download size={16} /> Export</button>
          <button className="btn" onClick={() => setShowSettings(true)}><Settings size={16} /> Settings</button>
          {recording ? (
            <button className="btn danger" onClick={stopMic}><MicOff size={16} /> Stop</button>
          ) : (
            <button className="btn primary" onClick={startMic}><Mic size={16} /> Start mic</button>
          )}
        </div>
      </header>

      <section className="grid">
        <Panel title="Transcript" subtitle={recording ? `Recording: chunks every ${settings.refreshSeconds}s` : 'Mic is stopped'}>
          {transcript.length === 0 ? <div className="empty">Start the mic. Transcript chunks will appear here every ~30 seconds.</div> : transcript.map((chunk) => (
            <div className="transcriptLine" key={chunk.id}>
              <div className="timestamp">{readableTime(chunk.timestamp)}</div>
              <div>{chunk.text}</div>
            </div>
          ))}
          <div ref={transcriptEndRef} />
        </Panel>

        <Panel title="Live suggestions" subtitle="Newest batch stays on top; exactly 3 per refresh">
          {suggestionBatches.length === 0 ? <div className="empty">Suggestions will appear after the first transcript chunk or manual refresh.</div> : suggestionBatches.map((batch) => (
            <div className="batch" key={batch.id}>
              <p className="batchHeader">Batch generated at {readableTime(batch.timestamp)}</p>
              {batch.suggestions.map((s) => (
                <button className="card" key={s.id} onClick={() => clickSuggestion(s)}>
                  <div className="cardTop"><h3>{s.title}</h3><span className="badge">{s.type.replaceAll('_', ' ')}</span></div>
                  <p>{s.preview}</p>
                </button>
              ))}
            </div>
          ))}
        </Panel>

        <Panel title="Chat" subtitle="Click a suggestion or ask directly">
          <div className="chatLog">
            {chat.length === 0 && <div className="empty">Clicked suggestions and typed questions will create one continuous chat.</div>}
            {chat.map((m) => (
              <div className={`msg ${m.role}`} key={m.id}>
                <div className="timestamp">{readableTime(m.timestamp)}</div>
                {m.content}
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>
          <form className="chatInput" onSubmit={(e) => { e.preventDefault(); void askChat(typedQuestion); }}>
            <input value={typedQuestion} onChange={(e) => setTypedQuestion(e.target.value)} placeholder="Ask about the meeting..." />
            <button className="btn primary" disabled={busy || !typedQuestion.trim()}><Send size={16} /></button>
          </form>
        </Panel>
      </section>

      {showSettings && (
        <div className="settingsBackdrop">
          <div className="settings">
            <div className="settingsHeader">
              <div><strong>Settings</strong><div className="subtle">Paste your Groq key. It is stored only in this browser localStorage.</div></div>
              <button className="btn" onClick={() => setShowSettings(false)}><X size={16} /> Close</button>
            </div>
            <div className="settingsBody">
              <div className="field"><label>Groq API key</label><input type="password" value={settings.groqApiKey} onChange={(e) => setSettings({ ...settings, groqApiKey: e.target.value })} placeholder="gsk_..." /></div>
              <div className="two">
                <div className="field"><label>Suggestion/chat model</label><input value={settings.suggestionModel} onChange={(e) => setSettings({ ...settings, suggestionModel: e.target.value })} /></div>
                <div className="field"><label>Transcription model</label><input value={settings.transcriptionModel} onChange={(e) => setSettings({ ...settings, transcriptionModel: e.target.value })} /></div>
              </div>
              <div className="two">
                <div className="field"><label>Live context chunks</label><input type="number" value={settings.liveContextChunks} onChange={(e) => setSettings({ ...settings, liveContextChunks: Number(e.target.value) })} /></div>
                <div className="field"><label>Expanded answer context chunks</label><input type="number" value={settings.detailContextChunks} onChange={(e) => setSettings({ ...settings, detailContextChunks: Number(e.target.value) })} /></div>
              </div>
              <div className="two">
                <div className="field"><label>Refresh seconds</label><input type="number" value={settings.refreshSeconds} onChange={(e) => setSettings({ ...settings, refreshSeconds: Number(e.target.value) })} /></div>
                <div className="field"><label>Suggestion temperature</label><input type="number" step="0.05" value={settings.suggestionTemperature} onChange={(e) => setSettings({ ...settings, suggestionTemperature: Number(e.target.value) })} /></div>
              </div>
              <div className="field"><label>Live suggestion prompt</label><textarea value={settings.liveSuggestionPrompt} onChange={(e) => setSettings({ ...settings, liveSuggestionPrompt: e.target.value })} /></div>
              <div className="field"><label>Detailed answer on-click prompt</label><textarea value={settings.detailPrompt} onChange={(e) => setSettings({ ...settings, detailPrompt: e.target.value })} /></div>
              <div className="field"><label>Direct chat prompt</label><textarea value={settings.chatPrompt} onChange={(e) => setSettings({ ...settings, chatPrompt: e.target.value })} /></div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function Panel({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="panel">
      <div className="panelHeader"><div><h2>{title}</h2><div className="subtle">{subtitle}</div></div></div>
      <div className="content">{children}</div>
    </div>
  );
}
