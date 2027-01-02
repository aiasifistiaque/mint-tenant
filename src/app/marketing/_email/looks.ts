import { toneOf, lookOf } from './draw';
import type { Brand, EmailSettings } from './types';

/** Looks for the whole email in one click (backend docs/marketing/EMAIL_SMS.md §23): made from the brand's colour, or of their own. */

export type Theme = { key: string; name: string; settings: EmailSettings };

/** What a look changes: the rest (width, letter size) stays as it was. */
const PARTS = ['font', 'headingFont', 'radius', 'page', 'card', 'text', 'heading', 'link', 'button', 'buttonText'] as const;

export const themesFor = (brand: Brand): Theme[] => {
	const look = lookOf({}, brand);
	const tint = toneOf('soft', look)!;
	return [
		{ key: 'brand', name: 'Your brand', settings: {} },
		{ key: 'clean', name: 'Clean', settings: { page: '#ffffff', card: '#ffffff' } },
		{ key: 'tint', name: 'Light tint', settings: { page: tint, card: '#ffffff' } },
		{ key: 'bold', name: 'In your colour', settings: { page: brand.button, card: '#ffffff' } },
		{ key: 'night', name: 'Night', settings: { page: '#0b1120', card: '#151d2e', text: '#cbd5e1', heading: '#ffffff', link: '#93c5fd', button: '#ffffff', buttonText: '#111827' } },
		{ key: 'paper', name: 'Paper', settings: { page: '#efe9dc', card: '#fffdf7', text: '#44403c', heading: '#292524', link: '#9a3412', button: '#292524', buttonText: '#fffdf7', font: 'serif', headingFont: 'serif', radius: 2 } },
		{ key: 'ink', name: 'Black and white', settings: { page: '#ffffff', card: '#ffffff', text: '#3f3f46', heading: '#000000', link: '#000000', button: '#000000', buttonText: '#ffffff', radius: 0 } },
		{ key: 'sun', name: 'Warm', settings: { page: '#fff1e0', card: '#ffffff', text: '#57392a', heading: '#7c2d12', link: '#c2410c', button: '#c2410c', buttonText: '#ffffff', radius: 24, font: 'friendly', headingFont: 'friendly' } },
		{ key: 'leaf', name: 'Fresh', settings: { page: '#e8f5ec', card: '#ffffff', text: '#3f4f45', heading: '#14532d', link: '#15803d', button: '#15803d', buttonText: '#ffffff', radius: 10 } },
		{ key: 'plum', name: 'Plum', settings: { page: '#f3eefc', card: '#ffffff', text: '#4b4458', heading: '#3b0764', link: '#7e22ce', button: '#7e22ce', buttonText: '#ffffff', radius: 30, headingFont: 'serif' } },
	];
};

export const withTheme = (settings: EmailSettings, theme: Theme): EmailSettings => ({ ...settings, ...Object.fromEntries(PARTS.map(k => [k, undefined])), ...theme.settings });
export const isTheme = (settings: EmailSettings, theme: Theme) => PARTS.every(k => (settings[k] ?? '') === (theme.settings[k] ?? ''));
