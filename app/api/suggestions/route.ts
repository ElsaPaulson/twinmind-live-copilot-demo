import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

type IncomingSuggestion = { type?: string; title?: string; preview?: string; why_now?: string };

function extractJson(text: string) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('Model did not return JSON.');
  return JSON.parse(text.slice(start, end + 1));
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { apiKey, model, prompt, transcriptContext, previousSuggestions, temperature } = body;
    if (!apiKey) return NextResponse.json({ error: 'Missing Groq API key.' }, { status: 400 });

    const userContent = `Recent transcript context:\n${transcriptContext || '(No transcript yet)'}\n\nOlder suggestions to avoid repeating:\n${previousSuggestions || '(None)'}`;

    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: model || 'openai/gpt-oss-120b',
        temperature: temperature ?? 0.45,
        max_completion_tokens: 900,
        messages: [
          { role: 'system', content: prompt },
          { role: 'user', content: userContent },
        ],
      }),
    });

    const data = await res.json();
    if (!res.ok) return NextResponse.json({ error: data?.error?.message || 'Suggestion generation failed.' }, { status: res.status });

    const raw = data.choices?.[0]?.message?.content || '';
    const parsed = extractJson(raw);
    const suggestions = (parsed.suggestions || []).slice(0, 3).map((s: IncomingSuggestion, index: number) => ({
      id: crypto.randomUUID(),
      type: s.type || 'talking_point',
      title: s.title || `Suggestion ${index + 1}`,
      preview: s.preview || 'Use this moment to clarify the current point.',
      why_now: s.why_now || '',
    }));

    while (suggestions.length < 3) {
      suggestions.push({
        id: crypto.randomUUID(),
        type: 'clarification',
        title: 'Clarify the goal',
        preview: 'Ask what decision or outcome the group wants from this part of the discussion.',
        why_now: 'Fallback suggestion because the model returned fewer than 3 items.',
      });
    }

    return NextResponse.json({ suggestions });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unknown error.' }, { status: 500 });
  }
}
