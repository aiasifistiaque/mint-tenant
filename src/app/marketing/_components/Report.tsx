'use client';

import { FC, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import NextLink from 'next/link';
import { Badge, Box, Button, Flex, Grid, Input, Link, Progress, Text } from '@chakra-ui/react';
import { Eye } from 'lucide-react';
import { PromptDialog } from '@/components/library';
import { DataTable, Dropdown, EmptyState, Panel, StatTile, TableSkeleton } from '@/components/library/cl';
import { projectHref } from '@/components/library/config/lib/constants/panel';
import GuideLink from '@/components/library/tenant/GuideLink';
import { useCreateMarketingCampaignMutation, useGetCampaignPeopleQuery, useMoveMarketingCampaignMutation, useSteerMarketingCampaignMutation } from '@/components/library/store/services/marketingApi';
import type { CampaignReport, MarketingView } from '@/components/library/store/services/marketingApi';
import SeeEmail from '../_email/SeeEmail';
import { fromLocal, listOf, money, moneys, num, people, plural, share, toLocal, when } from '../_lib/format';
import { ChannelIcon, DELIVERY, Note, PERSON, Pager, StatusBadge, failed, label, ok } from './ui';

/** A campaign once it's scheduled (backend docs/marketing/EMAIL_SMS.md E17, ES-07, ES-13): undo, move, pause, and how it did. */

/** Counts down to its start, for the minute they can undo it in. */
const useSecondsTo = (at: string | null) => {
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		if (!at) return;
		const t = setInterval(() => setNow(Date.now()), 500);
		return () => clearInterval(t);
	}, [at]);
	return at ? Math.max(0, Math.ceil((new Date(at).getTime() - now) / 1000)) : 0;
};

const People: FC<{ c: CampaignReport }> = ({ c }) => {
	const [state, setState] = useState('');
	const [page, setPage] = useState(1);
	const { data, refetch } = useGetCampaignPeopleQuery({ id: c._id, state, page });
	const n = c.counts;
	// The report above asks every few seconds while it sends; the list follows whenever a number there moved.
	const moved = Object.values(n).join();
	const seen = useRef(moved);
	useEffect(() => {
		if (seen.current === moved) return;
		seen.current = moved;
		refetch();
	}, [moved, refetch]);
	const isMail = c.channel === 'email';
	const items = [
		{ value: '', label: `Everyone (${num(n.people)})` },
		...(
			[
				['sent', 'Sent', n.sent],
				['delivered', 'Delivered', n.delivered],
				['undelivered', 'Not delivered', n.undelivered],
				['failed', 'Failed', n.failed],
				['unsure', 'Not sure', n.unsure],
				['skipped', 'Left out', n.skipped],
				['opened', 'Opened', n.opened],
				['clicked', isMail ? 'Clicked a link' : 'Opened a link', n.clicked],
				['stopped', isMail ? 'Unsubscribed' : 'Stopped', n.stopped],
			] as [string, string, number][]
		)
			.filter(([, , k]) => k > 0)
			.map(([value, l, k]) => ({ value, label: `${l} (${num(k)})` })),
	];
	return (
		<Panel
			flush
			title='People'
			actions={
				<Box w='190px'>
					<Dropdown
						size='sm'
						value={state}
						onChange={v => {
							setState(v);
							setPage(1);
						}}
						items={items}
					/>
				</Box>
			}>
			{!data ? (
				<TableSkeleton rows={3} />
			) : !data.doc.length ? (
				<EmptyState title='Nobody here' />
			) : (
				<DataTable
					rows={data.doc}
					rowKey={r => r._id}
					columns={[
						{
							key: 'name',
							label: 'Name',
							render: r => (
								<Link asChild>
									<NextLink href={projectHref(`/marketing/contacts/${r.contact}`)}>{r.name || 'No name'}</NextLink>
								</Link>
							),
						},
						isMail ? { key: 'email', label: 'Email', render: r => r.email } : { key: 'phone', label: 'Phone', render: r => r.phone },
						{
							key: 'state',
							label: 'What happened',
							render: r => (
								<Flex gap={2} align='center'>
									<Badge size='sm' colorPalette={(r.delivery ? DELIVERY[r.delivery] : PERSON[r.state]).color}>
										{(r.delivery ? DELIVERY[r.delivery] : PERSON[r.state]).label}
									</Badge>
									<Text fontSize='inherit' color='fg.muted' truncate title={r.reason}>
										{[r.opened && 'opened it', r.clicked && (isMail ? 'clicked a link' : 'opened a link'), r.stopped && (isMail ? 'unsubscribed' : 'stopped your SMS'), r.reason].filter(Boolean).join(', ')}
									</Text>
								</Flex>
							),
						},
					]}
				/>
			)}
			{data && <Pager page={data.page} limit={data.limit} total={data.total} onPage={setPage} />}
		</Panel>
	);
};

const Report: FC<{ view: MarketingView; c: CampaignReport }> = ({ view, c }) => {
	const router = useRouter();
	const tz = view.business.timeZone;
	const isMail = c.channel === 'email';
	const [seeing, setSeeing] = useState(false);
	const [steer, steering] = useSteerMarketingCampaignMutation();
	const [move, moving] = useMoveMarketingCampaignMutation();
	const [create, copying] = useCreateMarketingCampaignMutation();
	const [asking, setAsking] = useState<'stop' | 'move' | null>(null);
	const [at, setAt] = useState('');
	const seconds = useSecondsTo(c.status === 'scheduled' ? c.sendAt : null);
	const soon = c.status === 'scheduled' && seconds <= 75;
	const n = c.counts;
	const names = { any: view.smsAccounts.length > 1 ? 'the gateway' : view.smsAccounts[0]?.name || 'your gateway', telling: listOf(view.smsAccounts.filter(a => a.reports).map(a => a.name)) || 'one of your gateways' };
	const finished = n.sent + n.failed + n.unsure + n.skipped;
	const act = async (to: 'cancel' | 'pause' | 'resume', done?: string) => {
		try {
			const r = await steer({ id: c._id, to }).unwrap();
			setAsking(null);
			if (r.status === 'draft') router.replace(projectHref(`/marketing/campaigns/${c._id}?step=3`));
			if (done) ok(done);
		} catch (e) {
			failed(e);
		}
	};
	const copy = async () => {
		try {
			const r = await create({ copyOf: c._id }).unwrap();
			router.push(projectHref(`/marketing/campaigns/${r._id}`));
		} catch (e) {
			failed(e);
		}
	};
	const button = (text: string, onClick: () => void, props: any = {}) => (
		<Button key={text} size='sm' px={3} variant='outline' disabled={steering.isLoading} onClick={onClick} {...props}>
			{text}
		</Button>
	);
	return (
		<>
			<Panel
				title={
					<Flex align='center' gap={2}>
						<Box color='fg.muted'>
							<ChannelIcon channel={c.channel} size={16} />
						</Box>
						{c.name}
						<StatusBadge status={c.status} />
					</Flex>
				}
				subtitle={
					c.status === 'scheduled'
						? `${soon ? 'Going out in a moment' : `Goes out ${when(c.sendAt, tz)}`}${c.scheduledBy ? `, scheduled by ${c.scheduledBy}` : ''}`
						: c.startedAt
							? `Started ${when(c.startedAt, tz)}${c.finishedAt ? `, finished ${when(c.finishedAt, tz)}` : ''}`
							: c.sendAt
								? `Was due ${when(c.sendAt, tz)}`
								: ''
				}
				actions={
					<>
						<GuideLink section={isMail ? 'marketing-email-report' : 'marketing-report'} />
						{view.can.send && c.status === 'scheduled' && !soon && [button('Move', () => (setAt(toLocal(c.sendAt!, tz)), setAsking('move'))), button('Cancel sending', () => act('cancel', 'Cancelled. It’s a draft again.'))]}
						{view.can.send && c.status === 'sending' && [button('Pause', () => act('pause')), button('Stop', () => setAsking('stop'), { colorPalette: 'red', variant: 'ghost' })]}
						{view.can.send && c.status === 'paused' && [button('Carry on', () => act('resume'), { variant: 'solid' }), c.startedAt ? button('Stop', () => setAsking('stop'), { colorPalette: 'red', variant: 'ghost' }) : button('Back to draft', () => act('cancel'))]}
						{view.can.write && ['sent', 'stopped'].includes(c.status) && button('Send a copy', copy, { loading: copying.isLoading })}
					</>
				}>
				<Flex direction='column' gap={4}>
					{soon && (
						<Note
							action={
								view.can.send && seconds > 0 ? (
									<Button size='sm' px={4} loading={steering.isLoading} onClick={() => act('cancel', 'Undone. Nothing was sent.')}>
										Undo
									</Button>
								) : undefined
							}>
							{seconds > 0 ? `It starts in ${seconds} second${seconds === 1 ? '' : 's'}. Changed your mind?` : 'Starting…'}
						</Note>
					)}
					{c.status === 'paused' && (
						<Note tone='warning' action={<GuideLink section='marketing-paused' label='What to do' />}>
							{c.reason || 'It’s paused.'} {c.startedAt && n.people > finished ? `${people(n.people - finished)} still to go.` : ''}
						</Note>
					)}
					{c.status === 'stopped' && c.reason && <Note>{c.reason}</Note>}
					{c.waiting && <Note tone='warning'>{c.reason}</Note>}
					{c.status === 'sending' && (
						<Box>
							<Text fontSize='13px' mb={1.5}>
								{num(finished)} of {num(n.people)}. You can close this page, it carries on.
							</Text>
							<Progress.Root value={n.people ? (finished / n.people) * 100 : null} size='sm'>
								<Progress.Track>
									<Progress.Range />
								</Progress.Track>
							</Progress.Root>
						</Box>
					)}
					{isMail ? (
						<Flex justify='space-between' align='center' gap={3} wrap='wrap'>
							<Box minW={0}>
								<Text fontSize='14px' fontWeight='600'>
									{c.subject}
								</Text>
								<Text fontSize='12px' color='fg.muted'>
									{[c.from && `From ${c.from.name ? `${c.from.name} <${c.from.address}>` : c.from.address}`, c.preview].filter(Boolean).join('. ')}
								</Text>
							</Box>
							<Button size='sm' px={3} variant='outline' onClick={() => setSeeing(true)}>
								<Eye size={14} />
								See the email
							</Button>
						</Flex>
					) : (
						<Text fontSize='14px' whiteSpace='pre-wrap' lineHeight='1.6' borderLeftWidth='2px' borderColor='border.emphasized' pl={3}>
							{c.text}
						</Text>
					)}
					{c.estimate && !c.startedAt && (
						<Text fontSize='13px' color='fg.muted'>
							{isMail ? `${people(c.estimate.people)}. The last one goes out about ${when(c.estimate.endsAt, tz)}.` : `${people(c.estimate.people)}, ${plural(c.estimate.parts, 'SMS', 'SMS')}, about ${moneys(c.estimate.costs || [{ currency: c.currency, amount: c.estimate.cost }])}`}
						</Text>
					)}
				</Flex>
			</Panel>

			{c.startedAt && (
				<>
					<Grid templateColumns='repeat(auto-fit, minmax(150px, 1fr))' gap={3}>
						<StatTile label='Sent' value={num(n.sent)} hint={`of ${people(n.people)}`} />
						{c.reports !== 'none' && <StatTile label='Delivered' value={num(n.delivered)} hint={n.undelivered ? `${num(n.undelivered)} didn’t arrive` : `${share(n.delivered, n.sent)} of those sent`} />}
						{isMail && <StatTile label='Opened' value={num(n.opened)} hint={`About ${share(n.opened, n.sent)} of those sent`} />}
						<StatTile label={isMail ? 'Clicked a link' : 'Opened a link'} value={c.links.length ? num(n.clicked) : 'No link'} hint={c.links.length ? `${share(n.clicked, n.sent)} of those sent` : 'Add one next time to see who’s interested'} />
						<StatTile label={isMail ? 'Unsubscribed' : 'Stopped your SMS'} value={num(n.stopped)} hint={share(n.stopped, n.sent)} />
						<StatTile label='Didn’t go' value={num(n.failed + n.unsure)} hint={n.unsure ? `${num(n.unsure)} not sure` : n.failed ? 'See why below' : c.status === 'sent' ? 'Everything went out' : 'None so far'} />
						{!isMail && <StatTile label='Cost' value={c.costs[0]?.amount ? money(c.costs[0].amount, c.costs[0].currency) : num(n.parts)} hint={[c.costs[1]?.amount && `and ${moneys(c.costs.slice(1))}`, plural(n.parts, 'SMS', 'SMS')].filter(Boolean).join(', ')} />}
					</Grid>
					<Text fontSize='12px' color='fg.muted'>
						{isMail
							? 'Opened is about right, never exact: some inboxes open every email by themselves, and others hide it. Clicks are sure.'
							: `Sent means ${names.any} took the SMS. ${c.reports === 'none' ? 'It doesn’t tell us whether each phone got it.' : c.reports === 'all' ? 'Delivered means the phone network says it arrived. That can take some minutes, and more if a phone is off.' : `Delivered means the phone network says it arrived. Only ${names.telling} tells us that, so the others stay at Sent.`}`}
					</Text>
				</>
			)}
			{c.links.some(l => l.people) && (
				<Panel flush title='Links'>
					<DataTable
						rows={c.links}
						rowKey={l => l.url}
						columns={[
							{ key: 'url', label: 'Link', render: l => <Text fontSize='inherit' title={l.url}>{l.url}</Text> },
							{ key: 'people', label: 'People', numeric: true, render: l => num(l.people) },
							{ key: 'clicks', label: 'Clicks', numeric: true, render: l => num(l.clicks) },
						]}
					/>
				</Panel>
			)}
			{c.reasons.length > 0 && (
				<Panel flush title='Why some didn’t get it'>
					<DataTable
						rows={c.reasons}
						rowKey={r => `${r.state}${r.reason}`}
						columns={[
							{
								key: 'state',
								label: '',
								width: '110px',
								render: r => (
									<Badge size='sm' colorPalette={r.state === 'undelivered' ? DELIVERY.undelivered.color : PERSON[r.state].color}>
										{r.state === 'undelivered' ? DELIVERY.undelivered.label : PERSON[r.state].label}
									</Badge>
								),
							},
							{ key: 'reason', label: 'Why', render: r => <Text fontSize='inherit' whiteSpace='normal'>{r.reason}{r.state === 'unsure' ? ' We don’t send it again, so nobody gets it twice.' : ''}</Text> },
							{ key: 'people', label: 'People', numeric: true, render: r => num(r.people) },
						]}
					/>
				</Panel>
			)}
			{n.people > 0 && <People c={c} />}

			{isMail && <SeeEmail id={c._id} open={seeing} onClose={() => setSeeing(false)} sent={!!c.startedAt} />}
			<PromptDialog open={asking === 'stop'} onClose={() => setAsking(null)} tone='warning' title='Stop this campaign?' description={`${people(n.people - finished)} haven’t got it yet, and won’t. The ones already sent can’t be taken back.`} confirmLabel='Stop it' loading={steering.isLoading} onConfirm={() => act('cancel', 'Stopped.')} />
			<PromptDialog
				open={asking === 'move'}
				onClose={() => setAsking(null)}
				tone='default'
				title='Move it to another time'
				description={`${tz.replace(/_/g, ' ')} time.${isMail ? '' : ' Outside your sending hours it waits for the next morning.'}`}
				confirmLabel='Move'
				loading={moving.isLoading}
				disabled={!at}
				onConfirm={() =>
					move({ id: c._id, at: fromLocal(at, tz) })
						.unwrap()
						.then(r => {
							setAsking(null);
							ok(`Moved to ${when(r.sendAt, tz)}`);
						}, failed)
				}>
				<Text as='label' {...label} display='block' {...({ htmlFor: 'move-at' } as any)}>
					Day and time
				</Text>
				<Input id='move-at' size='sm' type='datetime-local' value={at} onChange={e => setAt(e.target.value)} />
			</PromptDialog>
		</>
	);
};

export default Report;
