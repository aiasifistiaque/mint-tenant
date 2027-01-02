import { useCallback, useState } from 'react';
import { useMakeEmailPictureMutation } from '@/components/library/store/services/marketingApi';
import type { PictureChange } from '@/components/library/store/services/marketingApi';
import type { EmailDoc, Row } from './types';

/**
 * Pictures as emails need them (backend docs/marketing/EMAIL_SMS.md §23): the media library keeps WebP, which Outlook on
 * Windows doesn't show, so what's picked or dropped gets a JPEG or PNG copy of its own.
 */

const ODD = /\.(webp|avif)($|\?)/i;
export const isOdd = (src?: string) => !!src && ODD.test(src);

export const usePictures = () => {
	const [make] = useMakeEmailPictureMutation();
	const [busy, setBusy] = useState(0);
	const run = useCallback(async <T,>(work: Promise<T>) => {
		setBusy(n => n + 1);
		try {
			return await work;
		} finally {
			setBusy(n => n - 1);
		}
	}, []);
	const fromFile = useCallback(
		(file: File) => {
			const body = new FormData();
			body.append('image', file);
			return run(make(body).unwrap().then(r => r.url));
		},
		[make, run]
	);
	const changed = useCallback((src: string, change: PictureChange) => run(make({ src, ...change }).unwrap().then(r => r.url)), [make, run]);
	/** A copy for email where one is needed; the picture as it is when that can't be made. */
	const forEmail = useCallback((src: string) => (isOdd(src) ? run(make({ src }).unwrap().then(r => r.url, () => src)) : Promise.resolve(src)), [make, run]);
	return { busy: busy > 0, fromFile, changed, forEmail };
};

/** Every picture of a design that Outlook may not show. */
export const oddOnes = (doc: EmailDoc): string[] => [...new Set((JSON.stringify(doc.rows).match(/"https:\/\/[^"]+"/g) || []).map(s => JSON.parse(s) as string).filter(isOdd))];
/** …and the design with their copies in their place. */
export const swapPictures = (doc: EmailDoc, to: Map<string, string>): EmailDoc => {
	const swap = (v: any): any => (typeof v === 'string' ? to.get(v) ?? v : Array.isArray(v) ? v.map(swap) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'href' ? x : swap(x)])) : v);
	return { ...doc, rows: swap(doc.rows) as Row[] };
};
