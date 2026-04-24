export type TranscriptChunk = {
  id: string;
  text: string;
  timestamp: string;
};

export type Suggestion = {
  id: string;
  type: string;
  title: string;
  preview: string;
  why_now?: string;
};

export type SuggestionBatch = {
  id: string;
  timestamp: string;
  suggestions: Suggestion[];
};

export type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
};

export type AppSettings = {
  groqApiKey: string;
  suggestionModel: string;
  transcriptionModel: string;
  liveSuggestionPrompt: string;
  detailPrompt: string;
  chatPrompt: string;
  liveContextChunks: number;
  detailContextChunks: number;
  refreshSeconds: number;
  suggestionTemperature: number;
  chatTemperature: number;
};
