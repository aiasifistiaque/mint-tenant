'use client';

import { FC, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Box, BoxProps } from '@chakra-ui/react';
import { drawEmail } from './draw';
import type { Brand, EmailDoc } from './types';

/** A person's details, as someone we know nothing of sees them. */
const TAGS = /\{\{([^{}|<>]{1,80})(?:\|([^{}<>]{0,200}))?\}\}/g;

/**
 * A design as a picture of itself: the real email, made smaller to fit. In a shadow root, so its styles and the panel's stay
 * apart without a frame for each of twenty-four cards. `tall`: cut off at that many px.
 */
const EmailView: FC<{ doc: EmailDoc; brand: Brand; tall?: number; label?: string; /** A section, not a whole email: no footer under it. */ section?: boolean } & BoxProps> = ({ doc, brand, tall, label, section, ...props }) => {
	const outer = useRef<HTMLDivElement>(null);
	const host = useRef<HTMLDivElement>(null);
	const [size, setSize] = useState({ scale: 0, height: 0 });
	const html = useMemo(() => drawEmail(doc, brand, { sketch: true, part: section }).replace(TAGS, (_m, _key, otherwise) => otherwise || '…'), [doc, brand, section]);
	const width = (doc.settings.width || 600) + 24;
	useLayoutEffect(() => {
		const el = host.current;
		if (!el) return;
		const root = el.shadowRoot || el.attachShadow({ mode: 'open' });
		// Nothing of the panel's own type comes in: its thin letters would make bold ones thin too.
		root.innerHTML = `<div style="all:initial;display:block;">${html}</div>`;
	}, [html]);
	useEffect(() => {
		const measure = () => {
			if (!outer.current || !host.current) return;
			const scale = Math.min(1, outer.current.clientWidth / width);
			setSize({ scale, height: host.current.offsetHeight * scale });
		};
		measure();
		const watch = new ResizeObserver(measure);
		if (outer.current) watch.observe(outer.current);
		if (host.current) watch.observe(host.current);
		return () => watch.disconnect();
	}, [width]);
	return (
		<Box ref={outer} role='img' aria-label={label || 'The email'} overflow='hidden' position='relative' h={`${tall ? tall : size.height}px`} bg={brand.page} {...props}>
			<div ref={host} inert style={{ position: 'absolute', left: '50%', top: 0, width, transform: `translateX(-50%) scale(${size.scale})`, transformOrigin: 'top center', visibility: size.scale ? 'visible' : 'hidden', pointerEvents: 'none' }} />
		</Box>
	);
};

export default EmailView;
