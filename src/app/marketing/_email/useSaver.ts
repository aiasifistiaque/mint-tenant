import { useCallback, useEffect, useRef, useState } from 'react';
import type { Mail, State } from './store';

/**
 * Saves a design a second and a half after the last change (backend docs/marketing/EMAIL_SMS.md E9). One save at a time; what
 * changes meanwhile goes next. When someone else saved it since, it waits for the person to choose whose to keep.
 */

export type Store = {
	/** Rejects with the API's answer; 409 `changed` when it isn't the one we opened any more. */
	save: (mail: Mail) => Promise<unknown>;
	/** Takes the saved one's place whatever it is now. */
	overwrite: (mail: Mail) => Promise<unknown>;
	/** The one that's saved now. */
	latest: () => Promise<Mail>;
};
export type Saving = 'saved' | 'waiting' | 'saving' | 'error' | 'changed';

const WAIT_MS = 1500;
const AGAIN_MS = 8000;

export const useSaver = (state: State, store: Store) => {
	const [status, setStatus] = useState<Saving>('saved');
	const [message, setMessage] = useState('');
	const now = useRef({ state, store });
	now.current = { state, store };
	const saved = useRef(state.revision);
	const busy = useRef(false);
	const held = useRef(false);
	const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

	const run = useCallback(async (over = false): Promise<void> => {
		clearTimeout(timer.current);
		const { state: at, store: to } = now.current;
		if (busy.current || (!over && (held.current || at.revision === saved.current))) return;
		busy.current = true;
		setStatus('saving');
		let wait = WAIT_MS;
		try {
			await (over ? to.overwrite : to.save)(at.mail);
			saved.current = at.revision;
			held.current = false;
			setMessage('');
			setStatus(now.current.state.revision === at.revision ? 'saved' : 'waiting');
		} catch (e: any) {
			setMessage(e?.data?.message || 'We couldn’t reach the server. Trying again.');
			if (e?.data?.code === 'changed') held.current = true;
			setStatus(held.current ? 'changed' : 'error');
			// What the server refuses is sent again once it's changed; a lost connection is tried again.
			wait = typeof e?.status === 'number' && e.status < 500 && now.current.state.revision === at.revision ? 0 : AGAIN_MS;
		} finally {
			busy.current = false;
			if (wait && !held.current && now.current.state.revision !== saved.current) timer.current = setTimeout(() => run(), wait);
		}
	}, []);

	useEffect(() => {
		if (state.revision === saved.current || held.current) return;
		if (!busy.current) {
			setStatus('waiting');
			clearTimeout(timer.current);
			timer.current = setTimeout(() => run(), WAIT_MS);
		}
	}, [state.revision, run]);

	useEffect(() => {
		const warn = (e: BeforeUnloadEvent) => {
			if (now.current.state.revision !== saved.current) e.preventDefault();
		};
		window.addEventListener('beforeunload', warn);
		return () => {
			window.removeEventListener('beforeunload', warn);
			// Going to another page of the panel: what's typed goes along.
			run();
		};
	}, [run]);

	return {
		status,
		message,
		now: () => run(),
		/** Saves what isn't saved yet, for before leaving; false when it couldn't. */
		settle: async () => {
			for (let i = 0; i < 150 && now.current.state.revision !== saved.current && !held.current; i++) {
				if (busy.current) await new Promise(r => setTimeout(r, 100));
				else {
					const tried = now.current.state.revision;
					await run();
					if (saved.current < tried) break;
				}
			}
			return now.current.state.revision === saved.current;
		},
		keepMine: () => run(true),
		/** The design in the editor is the saved one again (its revision starts from 0). */
		loaded: () => {
			saved.current = 0;
			held.current = false;
			setMessage('');
			setStatus('saved');
		},
	};
};
