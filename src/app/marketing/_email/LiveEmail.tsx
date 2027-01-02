'use client';

import { FC, useEffect, useMemo, useRef, useState } from 'react';
import { Box } from '@chakra-ui/react';
import { darkened } from './dark';
import { drawEmail } from './draw';
import type { Brand, EmailDoc } from './types';

const TAGS = /\{\{([^{}|<>]{1,80})(?:\|([^{}<>]{0,200}))?\}\}/g;

/** The email itself, as it's sent, at a phone's or a computer's width and in dark mode: follows what's typed, and can't be changed here. */
const LiveEmail: FC<{ doc: EmailDoc; brand: Brand; dark?: boolean; width?: number | string; title: string }> = ({ doc, brand, dark, width = 375, title }) => {
	const frame = useRef<HTMLIFrameElement>(null);
	const [ready, setReady] = useState(false);
	const html = useMemo(() => {
		const sent = drawEmail(doc, brand).replace(TAGS, (_m, _key, otherwise) => otherwise || '');
		return dark ? darkened(sent) : sent;
	}, [doc, brand, dark]);
	useEffect(() => {
		const to = frame.current?.contentDocument;
		if (!ready || !to) return;
		// Put in its place rather than loaded again: it stays scrolled where it was.
		const at = to.scrollingElement?.scrollTop || 0;
		const from = new DOMParser().parseFromString(html, 'text/html');
		to.documentElement.replaceWith(to.adoptNode(from.documentElement));
		if (to.scrollingElement) to.scrollingElement.scrollTop = at;
	}, [html, ready]);
	return (
		<Box as='span' display='block' h='full'>
			{/* No scripts, and links don't open: it's for looking. */}
			<iframe ref={frame} title={title} sandbox='allow-same-origin' srcDoc='<!doctype html><html><body></body></html>' onLoad={() => setReady(true)} style={{ display: 'block', width, maxWidth: '100%', height: '100%', border: 0, margin: '0 auto', background: dark ? '#111' : '#fff' }} />
		</Box>
	);
};

export default LiveEmail;
