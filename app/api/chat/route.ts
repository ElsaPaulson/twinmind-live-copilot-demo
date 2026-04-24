import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { apiKey, model, systemPrompt, transcriptContext, chatHistory, userMessage, temperature } = body;
    if (!apiKey) return NextResponse.json({ error: 'Missing Groq API key.' }, { status: 400 });

    const contextMessage = `Meeting transcript context:\n${transcriptContext || '(No transcript yet)'}`;
    const history = Array.isArray(chatHistory) ? chatHistory.slice(-12).map((m) => ({ role: m.role, content: m.content })) : [];

    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: model || 'openai/gpt-oss-120b',
        temperature: temperature ?? 0.35,
        max_completion_tokens: 1400,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: contextMessage },
          ...history,
          { role: 'user', content: userMessage },
        ],
      }),
    });

    const data = await res.json();
    if (!res.ok) return NextResponse.json({ error: data?.error?.message || 'Chat generation failed.' }, { status: res.status });

    return NextResponse.json({ answer: data.choices?.[0]?.message?.content || '' });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unknown error.' }, { status: 500 });
  }
}
