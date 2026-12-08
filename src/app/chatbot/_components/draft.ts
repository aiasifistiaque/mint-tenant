import type { ChatbotBubble, ChatbotInput, ChatbotProvider, ChatbotSettings, ChatbotSource } from '@/components/library/store/services/tenantApi';

/** What the page edits before Save: the saved settings, plus a new key typed in (never the saved one). */
export type Draft = {
	live: boolean;
	provider: ChatbotProvider;
	model: string;
	name: string;
	greeting: string;
	instructions: string;
	fallback: string;
	collectLeads: boolean;
	pauseHours: number;
	dailyLimit: number;
	sources: ChatbotSource[];
	websites: string[];
	bubble: ChatbotBubble;
	apiKey: string;
	clearKey: boolean;
};

/** `ownKey: false` = Mint's own AI (Qwen on Mint's RunPod endpoint): no key to add, Mint runs it. */
export const PROVIDERS: { value: ChatbotProvider; label: string; keyFrom: string; keyHint: string; ownKey?: false }[] = [
	{ value: 'runpod', label: 'Mint AI', keyFrom: '', keyHint: '', ownKey: false },
	{ value: 'anthropic', label: 'Claude (Anthropic)', keyFrom: 'https://console.anthropic.com/settings/keys', keyHint: 'sk-ant-…' },
	{ value: 'openai', label: 'ChatGPT (OpenAI)', keyFrom: 'https://platform.openai.com/api-keys', keyHint: 'sk-…' },
	{ value: 'gemini', label: 'Gemini (Google)', keyFrom: 'https://aistudio.google.com/app/apikey', keyHint: 'AIza…' },
];

/** Suggested model names for the providers Mint doesn't list (any model name the provider knows works). */
export const MODEL_HINT: Record<ChatbotProvider, string> = {
	anthropic: 'claude-haiku-5-5',
	openai: 'gpt-5-mini',
	gemini: 'gemini-2.5-flash',
	// Mint AI: Mint's own Qwen on RunPod (no project key)
	runpod: 'Qwen/Qwen3-8B',
};

export const fromSettings = (s?: ChatbotSettings | null): Draft => ({
	live: !!s?.live,
	provider: s?.provider || 'anthropic',
	model: s?.model || MODEL_HINT[s?.provider || 'anthropic'],
	name: !s?.name || s.name.toLowerCase() === 'assistant' ? 'Hades' : s.name,
	greeting: s?.greeting ?? '',
	instructions: s?.instructions ?? '',
	fallback: s?.fallback ?? '',
	collectLeads: s?.collectLeads ?? true,
	pauseHours: s?.pauseHours ?? 12,
	dailyLimit: s?.dailyLimit ?? 500,
	sources: (s?.sources || []).map(x => ({
		route: x.route,
		label: x.label || '',
		fields: x.fields || [],
		limit: x.limit || 100,
		mode: x.mode || 'all',
		records: x.records || [],
	})),
	websites: s?.websites || [],
	bubble: {
		show: s?.bubble?.show ?? true,
		color: s?.bubble?.color || '#111111',
		position: s?.bubble?.position === 'left' ? 'left' : 'right',
		label: s?.bubble?.label ?? '',
		openAfter: s?.bubble?.openAfter ?? 0,
		icon: s?.bubble?.icon ?? '',
		font: s?.bubble?.font ?? '',
		radius: s?.bubble?.radius ?? 'square',
	},
	apiKey: '',
	clearKey: false,
});

/** The body PUT /chatbot and the demo chat take: a key only when one was typed. */
export const toInput = (d: Draft, { forTry = false } = {}): ChatbotInput => {
	const { apiKey, clearKey, ...rest } = d;
	const body: ChatbotInput = { ...rest, pauseHours: Number(rest.pauseHours) || 0, dailyLimit: Math.max(1, Math.round(Number(rest.dailyLimit) || 1)) };
	if (apiKey.trim()) body.apiKey = apiKey.trim();
	else if (clearKey && !forTry) body.clearKey = true;
	return body;
};

/** Whether the picked AI needs the project's own API key (Mint AI doesn't). */
export const needsKey = (provider: ChatbotProvider) => PROVIDERS.find(p => p.value === provider)?.ownKey !== false;

export const same = (a: Draft, b: Draft) => JSON.stringify(a) === JSON.stringify(b);
