import type { Block, Row } from './types';

/** Copied parts of an email: kept by the browser, so they can be pasted in another email, in another tab too. */

/** `said`: what was put in the computer's own clipboard with it. Something else there was copied later. */
export type Clip = ({ kind: 'block'; block: Block } | { kind: 'row'; row: Row }) & { said?: string };
const KEY = 'mint-email-part';

export const keepClip = (clip: Clip, said: string) => {
	try {
		localStorage.setItem(KEY, JSON.stringify(clip));
		navigator.clipboard?.writeText(said).then(
			() => localStorage.setItem(KEY, JSON.stringify({ ...clip, said })),
			() => undefined
		);
		return true;
	} catch {
		return false;
	}
};
export const readClip = (): Clip | null => {
	try {
		const c = JSON.parse(localStorage.getItem(KEY) || 'null');
		if (c?.kind === 'block' && typeof c.block?.type === 'string') return c;
		if (c?.kind === 'row' && Array.isArray(c.row?.columns)) return c;
	} catch {
		// nothing usable
	}
	return null;
};
