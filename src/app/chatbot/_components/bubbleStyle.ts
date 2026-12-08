import type { ChatbotBubbleFont, ChatbotBubbleIcon, ChatbotBubbleRadius } from '@/components/library/store/services/tenantApi';

/** The choices for the chat button's look (backend routes-public/chat.ts has the same list: change both). */
export const ICONS: { value: ChatbotBubbleIcon; label: string; svg: string }[] = [
	{ value: '', label: 'Hades mark', svg: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>' },
	{ value: 'bubble', label: 'Speech bubble', svg: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>' },
	{ value: 'round', label: 'Round bubble', svg: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>' },
	{ value: 'dots', label: 'Bubble with dots', svg: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 10h.01M12 10h.01M16 10h.01"/>' },
	{ value: 'sparkle', label: 'Sparkle', svg: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 17l.8 2.2L22 20l-2.2.8L19 23l-.8-2.2L16 20l2.2-.8z"/>' },
	{ value: 'headset', label: 'Headset', svg: '<path d="M3 14v-2a9 9 0 0 1 18 0v2"/><path d="M21 15a2 2 0 0 1-2 2h-1v-5h3zM3 15a2 2 0 0 0 2 2h1v-5H3z"/><path d="M18 17v1a3 3 0 0 1-3 3h-2"/>' },
	{ value: 'smile', label: 'Smile', svg: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>' },
	{ value: 'help', label: 'Question mark', svg: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>' },
];

export const FONTS: { value: ChatbotBubbleFont; label: string; css: string }[] = [
	{ value: '', label: 'Mint default', css: '"Inter Tight", system-ui, sans-serif' },
	{ value: 'system', label: 'System', css: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
	{ value: 'serif', label: 'Serif', css: 'Georgia, "Times New Roman", serif' },
	{ value: 'rounded', label: 'Rounded', css: 'ui-rounded, "SF Pro Rounded", Nunito, system-ui, sans-serif' },
	{ value: 'mono', label: 'Mono', css: 'ui-monospace, SFMono-Regular, Menlo, monospace' },
];

/** Corner radius in px for the chat box, the button, and a message. */
export const RADII: { value: ChatbotBubbleRadius; label: string; box: number; button: number }[] = [
	{ value: 'square', label: 'Square', box: 0, button: 0 },
	{ value: 'slight', label: 'Slightly rounded', box: 8, button: 6 },
	{ value: 'rounded', label: 'Rounded', box: 18, button: 12 },
	{ value: 'pill', label: 'Very round', box: 24, button: 999 },
];
