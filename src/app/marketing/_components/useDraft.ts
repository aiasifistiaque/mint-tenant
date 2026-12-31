import { useEffect, useRef, useState } from 'react';
import { projectHref } from '@/components/library/config/lib/constants/panel';
import { useCreateMarketingCampaignMutation, useGetCampaignDraftQuery, useLazyGetCampaignDraftQuery, useSaveMarketingCampaignMutation } from '@/components/library/store/services/marketingApi';
import type { Campaign, CampaignDraft, CampaignInput, Channel } from '@/components/library/store/services/marketingApi';
import type { EmailDoc } from '../_email/types';
import { failed } from './ui';

/**
 * A campaign as it's written (backend docs/marketing/EMAIL_SMS.md E5): made on the first Next, then saved as they type,
 * one save at a time and always the newest. An email's subject, preview and design go with the `rev` they were read
 * with. Changed by someone else meanwhile, saving waits until the person picks whose to keep.
 */

export type Draft = Pick<Campaign, 'name' | 'text' | 'everyone' | 'groups' | 'exclude' | 'skipRecent' | 'at'>;
/** `design`: undefined until it's read, null while there's none. */
export type DraftMail = { subject: string; preview: string; design: EmailDoc | null | undefined };

const WAIT_MS = 900;

export const useDraft = (channel: Channel, campaign: Campaign | null | undefined, first: Draft) => {
	const isMail = channel === 'email';
	const [id, setId] = useState(campaign?._id || '');
	const [draft, setDraft] = useState(first);
	const [mail, setMail] = useState<DraftMail>({ subject: campaign?.subject || '', preview: campaign?.preview || '', design: campaign ? undefined : null });
	const [saved, setSaved] = useState(true);
	const [conflict, setConflict] = useState('');
	const [create] = useCreateMarketingCampaignMutation();
	const [save] = useSaveMarketingCampaignMutation();
	const [read] = useLazyGetCampaignDraftQuery();
	const { data: now, error: unread, refetch } = useGetCampaignDraftQuery(id, { skip: !id || !isMail, refetchOnMountOrArgChange: true });

	const at = useRef({ id, draft, mail, rev: campaign?.rev || 0, dirty: false, mailDirty: false, busy: false, conflict: false });

	const take = (c: CampaignDraft, all: boolean) => {
		const a = at.current;
		a.rev = c.rev || 0;
		a.mail = { subject: c.subject || '', preview: c.preview || '', design: c.design || null };
		setMail(a.mail);
		if (all) {
			a.draft = { ...a.draft, name: c.name };
			setDraft(a.draft);
		}
	};
	// Back from the designer, or changed in another window: what's saved now, unless something here isn't saved yet.
	useEffect(() => {
		const a = at.current;
		if (!now || a.busy || a.mailDirty || a.conflict) return;
		if (a.mail.design === undefined || (now.rev || 0) > a.rev) take(now, !a.dirty);
	}, [now]);

	const body = (withMail: boolean): CampaignInput => {
		const { draft: d, mail: m, rev } = at.current;
		if (!isMail) return d;
		const { text: _none, ...rest } = d;
		return { ...rest, ...(withMail && { subject: m.subject, preview: m.preview, ...(m.design && { design: m.design }), rev }) };
	};
	const queue = useRef<Promise<string>>(Promise.resolve(id));
	const persist = (): Promise<string> => {
		queue.current = queue.current
			.catch(() => '')
			.then(async () => {
				const a = at.current;
				if (a.conflict) throw { data: { message: 'Choose whose email to keep first.' } };
				if (!a.dirty && a.id) return a.id;
				const withMail = isMail && a.mailDirty;
				a.dirty = false;
				a.mailDirty = false;
				a.busy = true;
				try {
					const c = a.id ? await save({ id: a.id, body: body(withMail) }).unwrap() : await create({ channel, ...body(true) }).unwrap();
					if (withMail || !a.id) a.rev = c.rev || 0;
					if (!a.id) {
						a.id = c._id;
						setId(c._id);
						// Its own address from now on, without starting the page over.
						window.history.replaceState(null, '', projectHref(`/marketing/campaigns/${c._id}`));
					}
					if (!a.dirty) setSaved(true);
					return c._id;
				} catch (e: any) {
					a.dirty = true;
					a.mailDirty = a.mailDirty || withMail;
					if (e?.data?.code === 'changed') {
						a.conflict = true;
						setConflict(e.data.message);
					}
					throw e;
				} finally {
					a.busy = false;
				}
			});
		return queue.current;
	};
	const touched = () => {
		at.current.dirty = true;
		setSaved(false);
	};
	const set = (patch: Partial<Draft>) => {
		at.current.draft = { ...at.current.draft, ...patch };
		touched();
		setDraft(at.current.draft);
	};
	const write = (patch: Partial<DraftMail>) => {
		at.current.mail = { ...at.current.mail, ...patch };
		at.current.mailDirty = true;
		touched();
		setMail(at.current.mail);
	};
	useEffect(() => {
		// A campaign nobody has gone a step into isn't a draft yet.
		if (saved || !id || conflict) return;
		const t = setTimeout(() => persist().catch(e => e?.data?.code !== 'changed' && failed(e)), WAIT_MS);
		return () => clearTimeout(t);
	}, [draft, mail, id, conflict]);
	useEffect(() => {
		const warn = (e: BeforeUnloadEvent) => {
			if (at.current.dirty && at.current.id) e.preventDefault();
		};
		window.addEventListener('beforeunload', warn);
		return () => {
			window.removeEventListener('beforeunload', warn);
			if (at.current.dirty && at.current.id && !at.current.conflict) persist().catch(() => null);
		};
	}, []);

	/** Their email or mine, once someone else changed it. */
	const settle = async (mine: boolean) => {
		try {
			const c = await read(id).unwrap();
			const a = at.current;
			a.conflict = false;
			if (mine) a.rev = c.rev || 0;
			else {
				a.mailDirty = false;
				take(c, false);
			}
			setConflict('');
			await persist();
		} catch (e) {
			failed(e);
		}
	};

	return {
		id,
		draft,
		mail,
		saved,
		conflict,
		settle,
		set,
		write,
		persist,
		unread: unread && mail.design === undefined ? unread : null,
		reread: refetch,
		/** Before it's deleted: nothing more to save. */
		drop: () => {
			at.current.dirty = false;
		},
	};
};
