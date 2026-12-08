import type { VoiceProvider } from '@/components/library/store/services/tenantApi';

/**
 * The speech services a project can bring its own key for (backend docs/voice, checked 2026-12-08). One list: the Voice tab
 * reads it for every card, and the mint-docs guide /chatbot-voice copies the same steps. Change a step here and there together.
 */
export type VoiceCard = {
	id: VoiceProvider;
	name: string;
	/** What it does for the bot. */
	does: string;
	hear: boolean;
	speak: boolean;
	/** Where the key is made. */
	keyUrl: string;
	steps: string[];
	/** Azure also needs the region of the Speech resource. */
	region?: boolean;
	/** A line on what's good or different about it. */
	note: string;
	/** A placeholder shaped like the key. */
	placeholder: string;
};

export const VOICE_CARDS: VoiceCard[] = [
	{
		id: 'openai',
		name: 'OpenAI',
		does: 'Hears and speaks',
		hear: true,
		speak: true,
		keyUrl: 'https://platform.openai.com/api-keys',
		steps: ['Sign in to the OpenAI platform.', 'Open API keys and choose Create new secret key.', 'Copy the key now — it is shown once.', 'Add some billing credit under Settings → Billing, or calls are refused.'],
		note: 'Clear voices and good hearing in many languages. The same key can run the chat AI too.',
		placeholder: 'sk-…',
	},
	{
		id: 'elevenlabs',
		name: 'ElevenLabs',
		does: 'Hears and speaks',
		hear: true,
		speak: true,
		keyUrl: 'https://elevenlabs.io/app/settings/api-keys',
		steps: ['Sign in to ElevenLabs.', 'Open your profile → API keys and choose Create API key.', 'Allow it Text to Speech, Speech to Text and read access to Voices.', 'Copy the key.'],
		note: 'The most natural-sounding voices, and a big library to pick from.',
		placeholder: 'sk_…',
	},
	{
		id: 'deepgram',
		name: 'Deepgram',
		does: 'Hears and speaks',
		hear: true,
		speak: true,
		keyUrl: 'https://console.deepgram.com/signup?jump=keys',
		steps: ['Sign up (new accounts get free credit) and open your project.', 'Go to API Keys and choose Create a New API Key.', 'Give it the Member role and copy the key.'],
		note: 'Very fast hearing. Its spoken voices are English.',
		placeholder: 'Your Deepgram key',
	},
	{
		id: 'groq',
		name: 'Groq',
		does: 'Hears only',
		hear: true,
		speak: false,
		keyUrl: 'https://console.groq.com/keys',
		steps: ['Sign in to the Groq console.', 'Open API Keys and choose Create API Key.', 'Copy the key.'],
		note: 'Cheap, quick hearing. Pair it with another service for the voice.',
		placeholder: 'gsk_…',
	},
	{
		id: 'google',
		name: 'Google Cloud',
		does: 'Hears and speaks',
		hear: true,
		speak: true,
		keyUrl: 'https://console.cloud.google.com/apis/credentials',
		steps: [
			'Pick or create a project in the Google Cloud console and make sure billing is on.',
			'In APIs & Services → Library, enable “Cloud Speech-to-Text API” and “Cloud Text-to-Speech API”.',
			'Open Credentials → Create credentials → API key.',
			'Restrict the key to those two APIs, then copy it.',
		],
		note: 'Strong Bangla and many other languages.',
		placeholder: 'AIza…',
	},
	{
		id: 'azure',
		name: 'Azure AI Speech',
		does: 'Hears and speaks',
		hear: true,
		speak: true,
		region: true,
		keyUrl: 'https://portal.azure.com',
		steps: [
			'In the Azure portal choose Create a resource and search for “Speech”.',
			'Pick a region (for example eastus) and the free F0 tier, then create it.',
			'Open the resource → Keys and Endpoint.',
			'Copy KEY 1 and the Location / Region, and paste both here.',
		],
		note: 'Natural Bangla voices. Needs the region as well as the key.',
		placeholder: 'Your Azure key',
	},
	{
		id: 'cartesia',
		name: 'Cartesia',
		does: 'Hears and speaks',
		hear: true,
		speak: true,
		keyUrl: 'https://play.cartesia.ai/keys',
		steps: ['Sign in to Cartesia.', 'Open API Keys and choose New.', 'Copy the key.'],
		note: 'Very low delay between a question and the spoken answer.',
		placeholder: 'sk_car_…',
	},
	{
		id: 'assemblyai',
		name: 'AssemblyAI',
		does: 'Hears only',
		hear: true,
		speak: false,
		keyUrl: 'https://www.assemblyai.com/dashboard',
		steps: ['Sign in to AssemblyAI.', 'Open your dashboard and copy the API key.'],
		note: 'Accurate, a little slower than the others because it works through a queue.',
		placeholder: 'Your AssemblyAI key',
	},
];

export const cardOf = (id: string) => VOICE_CARDS.find(c => c.id === id);
