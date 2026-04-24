import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const audio = form.get('audio');
    const apiKey = String(form.get('apiKey') || '');
    const model = String(form.get('model') || 'whisper-large-v3');

    if (!apiKey) return NextResponse.json({ error: 'Missing Groq API key.' }, { status: 400 });
    if (!(audio instanceof Blob)) return NextResponse.json({ error: 'Missing audio blob.' }, { status: 400 });

    const groqForm = new FormData();
    groqForm.append('file', audio, 'chunk.webm');
    groqForm.append('model', model);
    groqForm.append('response_format', 'json');
    groqForm.append('language', 'en');
    groqForm.append('temperature', '0');

    const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: groqForm,
    });

    const data = await res.json();
    if (!res.ok) return NextResponse.json({ error: data?.error?.message || 'Transcription failed.' }, { status: res.status });

    return NextResponse.json({ text: data.text || '' });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unknown error.' }, { status: 500 });
  }
}
