'use client';

import { FC, ReactNode, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Badge, Box, Button, Checkbox, Flex, Grid, Input, Skeleton, Switch, Text } from '@chakra-ui/react';
import { Clock, Send } from 'lucide-react';
import { PromptDialog } from '@/components/library';
import { EmptyState, Panel } from '@/components/library/cl';
import { projectHref } from '@/components/library/config/lib/constants/panel';
import GuideLink from '@/components/library/tenant/GuideLink';
import {
	useCheckMarketingCampaignQuery,
	useCreateMarketingCampaignMutation,
	useDeleteMarketingCampaignMutation,
	useGetMarketingGroupsQuery,
	useSaveMarketingCampaignMutation,
	useSaveSavedMessageMutation,
	useSendMarketingCampaignMutation,
	useSteerMarketingCampaignMutation,
	useTestMarketingCampaignMutation,
	useWhoGetsCampaignQuery,
} from '@/components/library/store/services/marketingApi';
import type { Campaign, MarketingView, Who } from '@/components/library/store/services/marketingApi';
import { addDays, dayOf, errorText, fromLocal, hour, money, nextOpen, num, people, plural, toLocal, when } from '../_lib/format';
import GroupPicker from './GroupPicker';
import MessageEditor, { PhonePreview, usePreviewPerson } from './MessageEditor';
import { Choice, LinkButton, Note, Steps, failed, help, label, ok } from './ui';

/**
 * Writing a campaign (backend docs/marketing/EMAIL_SMS.md E5, ES-07): Who, Message, When, Check and send. It's kept as
 * a draft from the first step on and saved as they type; the last step is the server's own count of people, SMS and
 * cost, with whatever is in the way linked to its step.
 */

const STEPS = ['Who', 'Message', 'When', 'Check and send'];
const PLACE = { who: 0, message: 1, when: 2, setup: -1 } as const;
type Draft = Pick<Campaign, 'name' | 'text' | 'everyone' | 'groups' | 'exclude' | 'skipRecent' | 'at'>;

/** Why some of them don't get it, in words. */
const Reasons: FC<{ who: Who }> = ({ who }) => {
	const rows: [number, string][] = [
		[who.off, 'stopped your messages'],
		[who.none, 'haven’t agreed to get them'],
		[who.nophone, 'have no phone number'],
		[who.abroad, 'have a number in a country you don’t send to'],
		[who.recent, 'got an SMS in the last 24 hours'],
	];
	const some = rows.filter(([n]) => n > 0);
	if (!some.length) return null;
	return (
		<Box mt={2}>
			<Text fontSize='12px' color='fg.muted'>
				Left out:
			</Text>
			{some.map(([n, t]) => (
				<Text key={t} fontSize='12px' color='fg.muted'>
					{num(n)} {t}
				</Text>
			))}
		</Box>
	);
};

const Row: FC<{ name: string; children: ReactNode; onEdit?: () => void }> = ({ name, children, onEdit }) => (
	<Flex justify='space-between' gap={4} py={3} borderBottomWidth='1px' borderColor='border.muted' align='flex-start'>
		<Box minW={0} flex='1'>
			<Text fontSize='12px' color='fg.muted'>
				{name}
			</Text>
			<Box fontSize='14px'>{children}</Box>
		</Box>
		{onEdit && (
			<Button size='xs' variant='ghost' onClick={onEdit}>
				Change
			</Button>
		)}
	</Flex>
);

/** The last step: as the server counts it. */
const CheckStep: FC<{ view: MarketingView; id: string; draft: Draft; go: (step: number) => void; onSent: () => void }> = ({ view, id, draft, go, onSent }) => {
	const tz = view.business.timeZone;
	const { data: check, isFetching, error, refetch } = useCheckMarketingCampaignQuery(id, { refetchOnMountOrArgChange: true });
	const [typed, setTyped] = useState('');
	const [send, sending] = useSendMarketingCampaignMutation();
	const [steer, asking] = useSteerMarketingCampaignMutation();
	const [asked, setAsked] = useState(false);
	if (error) return <Note tone='error' action={<Button size='xs' variant='outline' onClick={refetch}>Try again</Button>}>{errorText(error)}</Note>;
	if (!check || isFetching) return <Skeleton h='260px' />;
	const { who, sms } = check;
	const blocked = check.problems.length > 0;
	const later = !check.when.now || check.when.moved;
	const submit = async () => {
		try {
			await send({ id, at: draft.at, ...(check.typeNumber && { people: Number(typed) }) }).unwrap();
			onSent();
		} catch (e: any) {
			failed(e);
			refetch();
		}
	};
	return (
		<Box>
			{check.problems.map(p => (
				<Box key={p.text} mb={2}>
					<Note
						tone='error'
						action={
							p.step === 'setup' ? (
								view.can.setup ? (
									<LinkButton href='/marketing/settings' size='xs' variant='outline'>
										Open settings
									</LinkButton>
								) : undefined
							) : (
								<Button size='xs' variant='outline' onClick={() => go(PLACE[p.step])}>
									Fix it
								</Button>
							)
						}>
						{p.text}
					</Note>
				</Box>
			))}
			<Row name='Who' onEdit={() => go(0)}>
				<Text fontWeight='600'>{people(who.reach)}</Text>
				<Reasons who={who} />
			</Row>
			<Row name='Message' onEdit={() => go(1)}>
				<Text whiteSpace='pre-wrap' lineClamp={4}>
					{draft.text || 'Nothing written yet'}
				</Text>
			</Row>
			<Row name='When' onEdit={() => go(2)}>
				<Text>{later ? when(check.when.sendAt, tz) : 'As soon as you press Send'}</Text>
				{check.when.moved && (
					<Text fontSize='12px' color='orange.fg'>
						Moved into your sending hours, {check.when.hours}.
					</Text>
				)}
				{who.reach > 0 && dayOf(check.when.endsAt, tz) !== dayOf(check.when.sendAt, tz) && (
					<Text fontSize='12px' color='fg.muted'>
						It takes until about {when(check.when.endsAt, tz)}, sending only in your sending hours.
					</Text>
				)}
			</Row>
			<Row name='Cost'>
				<Text>
					{plural(sms.parts, 'SMS', 'SMS')}
					{sms.price > 0 && `, about ${money(sms.cost, sms.currency)}`}
				</Text>
				{sms.balance && sms.balance.amount !== null && (
					<Text fontSize='12px' color={sms.enough === false ? 'red.fg' : 'fg.muted'}>
						Your balance is {money(sms.balance.amount, sms.currency)}.{sms.enough === false && ` That’s not enough. Recharge ${view.sms?.name || 'your gateway'} first, or it pauses partway.`}
					</Text>
				)}
			</Row>
			{check.notes.map(n => (
				<Box key={n} mt={3}>
					<Note tone='warning'>{n}</Note>
				</Box>
			))}
			{view.can.send ? (
				<Box mt={5}>
					{check.typeNumber && !blocked && (
						<Box mb={4}>
							<Text as='label' {...label} display='block' {...({ htmlFor: 'type-number' } as any)}>
								That’s a lot of people. Type {who.reach} to send it
							</Text>
							<Input id='type-number' size='sm' w='160px' inputMode='numeric' value={typed} onChange={e => setTyped(e.target.value.replace(/\D/g, ''))} />
						</Box>
					)}
					<Button px={5} loading={sending.isLoading} disabled={blocked || (check.typeNumber && Number(typed) !== who.reach)} onClick={submit}>
						{later ? <Clock size={15} /> : <Send size={15} />}
						{later ? `Schedule for ${people(who.reach)}` : `Send to ${people(who.reach)}`}
					</Button>
					<Text {...help}>{later ? 'You can move it or cancel it until it starts.' : 'You have a minute to undo it.'}</Text>
				</Box>
			) : (
				<Box mt={5}>
					{asked ? (
						<Note tone='success'>Asked. Whoever can send campaigns gets a notification.</Note>
					) : (
						<>
							<Button
								px={5}
								loading={asking.isLoading}
								disabled={blocked}
								onClick={() =>
									steer({ id, to: 'ask' })
										.unwrap()
										.then(() => setAsked(true), failed)
								}>
								Ask to send it
							</Button>
							<Text {...help}>Your role can prepare campaigns, not send them.</Text>
						</>
					)}
				</Box>
			)}
		</Box>
	);
};

const Composer: FC<{ view: MarketingView; campaign?: Campaign | null; startAt?: number }> = ({ view, campaign, startAt }) => {
	const router = useRouter();
	const tz = view.business.timeZone;
	const query = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search);
	const [step, setStep] = useState(() => startAt ?? Math.min(3, Math.max(0, Number(query?.get('step')) || 0)));
	const [id, setId] = useState(campaign?._id || '');
	const [draft, setDraft] = useState<Draft>(() => {
		// From the calendar: a day already picked.
		const day = /^\d{4}-\d\d-\d\d$/.test(query?.get('day') || '') ? query!.get('day')! : '';
		const group = query?.get('group');
		return {
			name: campaign?.name || '',
			text: campaign?.text || '',
			everyone: campaign?.everyone || false,
			groups: campaign?.groups || (group ? [group] : []),
			exclude: campaign?.exclude || [],
			skipRecent: campaign?.skipRecent ?? view.rules.skipRecent,
			at: campaign?.at || (day ? fromLocal(`${day}T${String(Math.max(view.rules.from, Math.min(10, view.rules.to - 1))).padStart(2, '0')}:00`, tz) : null),
		};
	});
	const [saved, setSaved] = useState(true);
	const [leaveOut, setLeaveOut] = useState(!!campaign?.exclude.length);
	const [testing, setTesting] = useState(false);
	const [to, setTo] = useState('');
	const [deleting, setDeleting] = useState(false);
	const [naming, setNaming] = useState<string | null>(null);
	const person = usePreviewPerson();
	const { data: groups } = useGetMarketingGroupsQuery();
	const [create] = useCreateMarketingCampaignMutation();
	const [save] = useSaveMarketingCampaignMutation();
	const [remove, removing] = useDeleteMarketingCampaignMutation();
	const [test, testSending] = useTestMarketingCampaignMutation();
	const [saveMessage, savingMessage] = useSaveSavedMessageMutation();
	const { data: who, isFetching: counting } = useWhoGetsCampaignQuery({ everyone: draft.everyone, groups: draft.groups, exclude: draft.exclude, skipRecent: draft.skipRecent }, { skip: !draft.everyone && !draft.groups.length });

	/* Saving: one at a time, always the newest. */
	const latest = useRef(draft);
	latest.current = draft;
	const idRef = useRef(id);
	const dirty = useRef(false);
	const queue = useRef<Promise<string>>(Promise.resolve(id));
	const persist = (): Promise<string> => {
		queue.current = queue.current
			.catch(() => '')
			.then(async () => {
				if (!dirty.current && idRef.current) return idRef.current;
				dirty.current = false;
				try {
					const c = idRef.current ? await save({ id: idRef.current, body: latest.current }).unwrap() : await create(latest.current).unwrap();
					if (!idRef.current) {
						idRef.current = c._id;
						setId(c._id);
						// Its own address from now on, without starting the page over.
						window.history.replaceState(null, '', projectHref(`/marketing/campaigns/${c._id}`));
					}
					if (!dirty.current) setSaved(true);
					return c._id;
				} catch (e) {
					dirty.current = true;
					throw e;
				}
			});
		return queue.current;
	};
	const set = (patch: Partial<Draft>) => {
		dirty.current = true;
		setSaved(false);
		setDraft(d => ({ ...d, ...patch }));
	};
	useEffect(() => {
		// A campaign nobody has gone a step into isn't a draft yet.
		if (saved || !id) return;
		const t = setTimeout(() => persist().catch(failed), 900);
		return () => clearTimeout(t);
	}, [draft, id]);
	useEffect(() => {
		const warn = (e: BeforeUnloadEvent) => {
			if (dirty.current && idRef.current) e.preventDefault();
		};
		window.addEventListener('beforeunload', warn);
		return () => {
			window.removeEventListener('beforeunload', warn);
			if (dirty.current && idRef.current) persist().catch(() => null);
		};
	}, []);

	const go = async (n: number) => {
		try {
			await persist();
			setStep(n);
			window.scrollTo?.({ top: 0 });
		} catch (e) {
			failed(e);
		}
	};

	const chosen = draft.everyone || draft.groups.length > 0;
	const local = draft.at ? toLocal(draft.at, tz) : '';
	const open = local ? nextOpen(local, view.rules) : '';
	const past = !!draft.at && new Date(draft.at).getTime() < Date.now();
	const today = dayOf(Date.now(), tz);
	const quick = [
		{ label: 'This evening, 6 pm', at: `${today}T18:00` },
		{ label: 'Tomorrow, 10 am', at: `${addDays(today, 1)}T10:00` },
		{ label: 'Tomorrow, 6 pm', at: `${addDays(today, 1)}T18:00` },
	].filter(q => new Date(fromLocal(q.at, tz)).getTime() > Date.now() + 5 * 60000 && nextOpen(q.at, view.rules) === q.at);
	const reach = chosen ? who : undefined;

	if (groups && !groups.everyone.people)
		return (
			<Panel>
				<EmptyState title='Add some contacts first' description='A campaign needs people to go to. Import a list, or bring them in from a page here.' action={<LinkButton href='/marketing/contacts'>Open Contacts</LinkButton>} />
			</Panel>
		);

	return (
		<Grid templateColumns={{ base: '1fr', lg: 'minmax(0, 1fr) 320px' }} gap={4} alignItems='start'>
			<Panel
				title={<Steps steps={STEPS} step={step} onPick={go} />}
				actions={<GuideLink section={['marketing-who', 'marketing-message', 'marketing-when', 'marketing-check'][step]} />}>
				{step === 0 && (
					<Flex direction='column' gap={5}>
						<Box>
							<Text {...label}>Who gets it?</Text>
							<Flex direction='column' gap={2} role='radiogroup'>
								<Choice on={draft.everyone} onPick={() => set({ everyone: true })} title='Everyone' text='All your contacts who can get SMS.' aside={groups && <Text fontSize='13px' color='fg.muted'>{num(groups.everyone.sms)}</Text>} />
								<Choice on={!draft.everyone} onPick={() => set({ everyone: false })} title='Some groups' text='Someone in two groups still gets it once.' />
							</Flex>
						</Box>
						{!draft.everyone && (
							<Box>
								<Text {...label}>Choose the groups</Text>
								<GroupPicker value={draft.groups} onChange={v => set({ groups: v, exclude: draft.exclude.filter(x => !v.includes(x)) })} count='sms' />
								{groups && !groups.doc.length && (
									<LinkButton href='/marketing/groups' size='xs' variant='outline' mt={2}>
										Make a group
									</LinkButton>
								)}
							</Box>
						)}
						{!!groups?.doc.length &&
							(leaveOut ? (
								<Box>
									<Text {...label}>Leave out people in</Text>
									<GroupPicker value={draft.exclude} onChange={v => set({ exclude: v })} hide={draft.everyone ? [] : draft.groups} count='sms' />
								</Box>
							) : (
								<Button size='xs' variant='ghost' alignSelf='flex-start' onClick={() => setLeaveOut(true)}>
									Leave a group out
								</Button>
							))}
						<Flex justify='space-between' align='flex-start' gap={4}>
							<Box>
								<Text fontSize='13px' fontWeight='600'>
									Leave out people who got an SMS in the last 24 hours
								</Text>
								<Text {...help}>So nobody gets too many from you.</Text>
							</Box>
							<Switch.Root size='sm' checked={draft.skipRecent} onCheckedChange={e => set({ skipRecent: !!e.checked })} aria-label='Leave out people who got an SMS in the last 24 hours'>
								<Switch.HiddenInput />
								<Switch.Control />
							</Switch.Root>
						</Flex>
					</Flex>
				)}

				{step === 1 && (
					<Flex direction='column' gap={4}>
						<MessageEditor view={view} value={draft.text} onChange={text => set({ text })} person={person} rows={8} />
						<Text {...help} mt={0}>
							Paste a web address and it becomes a short link. You’ll see how many people opened it.
						</Text>
						<Flex gap={2} wrap='wrap'>
							<Button size='sm' px={3} variant='outline' disabled={!draft.text.trim()} onClick={() => setTesting(true)}>
								<Send size={14} />
								Send me a test
							</Button>
							<Button size='sm' px={3} variant='ghost' disabled={!draft.text.trim()} onClick={() => setNaming('')}>
								Save this message
							</Button>
						</Flex>
					</Flex>
				)}

				{step === 2 && (
					<Flex direction='column' gap={4}>
						<Box>
							<Text {...label}>When should it go out?</Text>
							<Flex direction='column' gap={2} role='radiogroup'>
								<Choice on={!draft.at} onPick={() => set({ at: null })} title='Now' text='As soon as you press Send. You have a minute to undo it.' />
								<Choice on={!!draft.at} onPick={() => !draft.at && set({ at: fromLocal(quick[0]?.at || `${addDays(today, 1)}T${String(view.rules.from).padStart(2, '0')}:00`, tz) })} title='Later' text='Pick a day and a time.' />
							</Flex>
						</Box>
						{draft.at && (
							<Box>
								<Flex gap={2} wrap='wrap' mb={3}>
									{quick.map(q => (
										<Button key={q.at} size='xs' px={3} variant='outline' borderColor={local === q.at ? 'fg.muted' : 'border'} onClick={() => set({ at: fromLocal(q.at, tz) })}>
											{q.label}
										</Button>
									))}
								</Flex>
								<Flex gap={3} wrap='wrap'>
									<Box>
										<Text as='label' {...label} display='block' {...({ htmlFor: 'send-day' } as any)}>
											Day
										</Text>
										<Input id='send-day' type='date' size='sm' w='170px' min={today} value={local.slice(0, 10)} onChange={e => e.target.value && set({ at: fromLocal(`${e.target.value}T${local.slice(11)}`, tz) })} />
									</Box>
									<Box>
										<Text as='label' {...label} display='block' {...({ htmlFor: 'send-time' } as any)}>
											Time
										</Text>
										<Input id='send-time' type='time' size='sm' w='140px' value={local.slice(11)} onChange={e => e.target.value && set({ at: fromLocal(`${local.slice(0, 10)}T${e.target.value}`, tz) })} />
									</Box>
								</Flex>
								<Text {...help}>
									{tz.replace(/_/g, ' ')} time.{view.rules.to - view.rules.from < 24 && ` SMS only go out from ${hour(view.rules.from)} to ${view.rules.to === 24 ? 'midnight' : hour(view.rules.to)}.`}
								</Text>
							</Box>
						)}
						{past ? (
							<Note tone='error'>That time has passed. Pick another.</Note>
						) : (
							draft.at && open !== local && <Note tone='warning'>That’s outside your sending hours. It goes out {when(fromLocal(open, tz), tz)} instead.</Note>
						)}
						{!draft.at && nextOpen(toLocal(Date.now(), tz), view.rules) !== toLocal(Date.now(), tz) && (
							<Note tone='warning'>It’s outside your sending hours now. It goes out {when(fromLocal(nextOpen(toLocal(Date.now(), tz), view.rules), tz), tz)}.</Note>
						)}
					</Flex>
				)}

				{step === 3 && id && <CheckStep view={view} id={id} draft={draft} go={go} onSent={() => router.replace(projectHref(`/marketing/campaigns/${id}?sent=1`))} />}

				<Flex justify='space-between' align='center' gap={3} mt={6} pt={4} borderTopWidth='1px' borderColor='border.muted'>
					<Flex gap={3} align='center'>
						{step > 0 && (
							<Button size='sm' px={4} variant='outline' onClick={() => go(step - 1)}>
								Back
							</Button>
						)}
						{id && (
							<Text fontSize='12px' color='fg.muted'>
								{saved ? 'Draft saved' : 'Saving…'}
							</Text>
						)}
					</Flex>
					<Flex gap={2}>
						{id && (
							<Button size='sm' variant='ghost' colorPalette='red' onClick={() => setDeleting(true)}>
								Delete draft
							</Button>
						)}
						{step < 3 && (
							<Button size='sm' px={4} disabled={(step === 0 && !chosen) || (step === 1 && !draft.text.trim()) || (step === 2 && past)} onClick={() => go(step + 1)}>
								Next
							</Button>
						)}
					</Flex>
				</Flex>
			</Panel>

			<Flex direction='column' gap={4} position={{ lg: 'sticky' }} top={0}>
				<Panel title='Campaign name'>
					<Input size='sm' aria-label='Campaign name' value={draft.name} maxLength={120} placeholder='Only you see this' onChange={e => set({ name: e.target.value })} />
				</Panel>
				{step < 3 && (
					<Panel title='Who gets it'>
						{!chosen ? (
							<Text fontSize='13px' color='fg.muted'>
								Choose who gets it to see how many people that is.
							</Text>
						) : !reach ? (
							<Skeleton h='28px' w='120px' />
						) : (
							<Box opacity={counting ? 0.5 : 1} data-testid='who-count'>
								<Text fontSize='20px' fontWeight='600'>
									{people(reach.reach)}
								</Text>
								<Reasons who={reach} />
							</Box>
						)}
					</Panel>
				)}
				<Box display={{ base: step === 1 || step === 3 ? 'block' : 'none', lg: 'block' }}>
					<PhonePreview view={view} text={draft.text} person={person} />
				</Box>
			</Flex>

			<PromptDialog
				open={testing}
				onClose={() => setTesting(false)}
				tone='default'
				title='Send yourself a test'
				description='One real SMS, exactly as people get it. It costs the same as any other.'
				confirmLabel='Send test'
				loading={testSending.isLoading}
				disabled={!to.trim()}
				onConfirm={async () => {
					try {
						const r = await test({ id: await persist(), to }).unwrap();
						ok(r.message);
						setTesting(false);
					} catch (e) {
						failed(e);
					}
				}}>
				<Input size='sm' type='tel' aria-label='Your mobile number' value={to} placeholder={view.country.code === 'BD' ? '01712 345678' : 'Your mobile number'} onChange={e => setTo(e.target.value)} />
			</PromptDialog>
			<PromptDialog
				open={naming !== null}
				onClose={() => setNaming(null)}
				tone='default'
				title='Save this message'
				description='Use it again in another campaign.'
				confirmLabel='Save'
				loading={savingMessage.isLoading}
				disabled={!naming?.trim()}
				onConfirm={() =>
					saveMessage({ name: naming || '', text: draft.text })
						.unwrap()
						.then(() => {
							ok('Message saved');
							setNaming(null);
						}, failed)
				}>
				<Input size='sm' aria-label='Name' value={naming || ''} maxLength={80} placeholder='A name, like Friday offer' onChange={e => setNaming(e.target.value)} />
			</PromptDialog>
			<PromptDialog
				open={deleting}
				onClose={() => setDeleting(false)}
				title='Delete this draft?'
				description='It hasn’t been sent to anyone.'
				confirmLabel='Delete'
				loading={removing.isLoading}
				onConfirm={() => {
					dirty.current = false;
					remove(id)
						.unwrap()
						.then(() => router.push(projectHref('/marketing/campaigns')), failed);
				}}
			/>
		</Grid>
	);
};

export default Composer;
