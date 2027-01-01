'use client';

import { FC, useState } from 'react';
import NextLink from 'next/link';
import { Box, Flex, Grid, Link, SegmentGroup, Skeleton, Text } from '@chakra-ui/react';
import { ErrorState, Panel, StatTile } from '@/components/library/cl';
import { projectHref } from '@/components/library/config/lib/constants/panel';
import { ColumnChart } from '@/components/library/dashboard/charts';
import { useGetMarketingDashboardQuery } from '@/components/library/store/services/marketingApi';
import type { Campaign, MarketingView } from '@/components/library/store/services/marketingApi';
import Calendar from './_components/Calendar';
import { NewCampaign, whenOf } from './_components/campaigns';
import { ChannelIcon, LinkButton, MarketingPage, Note, StatusBadge } from './_components/ui';
import { errorText, money, moneys, num, people, share } from './_lib/format';

/** Marketing's dashboard (backend docs/marketing/EMAIL_SMS.md §6, ES-08): what needs doing, how it's going, what's coming. */

/** Against the same number of days before: "Up 12%, was 1,200". */
const change = (now: number, before: number, show: (n: number) => string = num) => {
	if (!before) return now ? `Was ${show(0)} before` : 'None yet';
	const p = Math.round(((now - before) / before) * 100);
	return p === 0 ? 'Same as before' : `${p > 0 ? 'Up' : 'Down'} ${num(Math.abs(p))}%, was ${show(before)}`;
};

const Row: FC<{ c: Campaign; tz: string }> = ({ c, tz }) => (
	<Link asChild display='block' px={4} py={2.5} borderBottomWidth='1px' borderColor='border.muted' _last={{ borderBottomWidth: 0 }} _hover={{ textDecoration: 'none', bg: 'bg.subtle' }}>
		<NextLink href={projectHref(`/marketing/campaigns/${c._id}`)}>
			<Flex justify='space-between' gap={3} align='center'>
				<Box color='fg.muted'>
					<ChannelIcon channel={c.channel} />
				</Box>
				<Box minW={0} flex={1}>
					<Text fontSize='13px' fontWeight='500' truncate>
						{c.name}
					</Text>
					<Text fontSize='12px' color='fg.muted' truncate>
						{whenOf(c, tz)}
						{c.startedAt ? `, ${num(c.counts.sent)} sent${c.counts.clicked ? `, ${share(c.counts.clicked, c.counts.sent)} opened a link` : ''}` : c.estimate ? `, ${people(c.estimate.people)}` : ''}
					</Text>
				</Box>
				<StatusBadge status={c.status} />
			</Flex>
		</NextLink>
	</Link>
);

const Empty: FC<{ children: React.ReactNode }> = ({ children }) => (
	<Text fontSize='13px' color='fg.muted' px={4} py={4}>
		{children}
	</Text>
);

const TILES = 'repeat(auto-fit, minmax(165px, 1fr))';
const Kind: FC<{ channel: 'sms' | 'email'; children: React.ReactNode }> = ({ channel, children }) => (
	<Flex align='center' gap={2} mb={-1} color='fg.muted'>
		<ChannelIcon channel={channel} />
		<Text as='h2' fontSize='13px' fontWeight='600' color='fg'>
			{children}
		</Text>
	</Flex>
);

/** Before the first campaign: the two things to do. */
const Start: FC<{ view: MarketingView; contacts: number }> = ({ view, contacts }) => (
	<Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap={4}>
		<Panel title='1. Add your contacts'>
			<Text fontSize='13px' color='fg.muted' mb={4}>
				{contacts ? `You have ${num(contacts)}. Add more whenever you like.` : 'From Excel, from a page here like Customers, or one at a time.'}
			</Text>
			{view.can.write && (
				<LinkButton href={contacts ? '/marketing/contacts' : '/marketing/contacts?import=1'} variant={contacts ? 'outline' : 'solid'}>
					{contacts ? 'Open Contacts' : 'Import a list'}
				</LinkButton>
			)}
		</Panel>
		<Panel title={`2. Write your first ${view.channels.sms && view.channels.email ? 'campaign' : view.channels.email ? 'email' : 'SMS'}`}>
			<Text fontSize='13px' color='fg.muted' mb={4}>
				Choose who gets it, write it, and send it now or later. {view.channels.sms && 'You see the cost first.'}
			</Text>
			{view.can.write && (
				<Flex gap={2} wrap='wrap'>
					{view.channels.email && (
						<LinkButton href='/marketing/campaigns/new?channel=email' variant={contacts ? 'solid' : 'outline'}>
							Write an email
						</LinkButton>
					)}
					{view.channels.sms && (
						<LinkButton href='/marketing/campaigns/new?channel=sms' variant={contacts && !view.channels.email ? 'solid' : 'outline'}>
							Write an SMS
						</LinkButton>
					)}
				</Flex>
			)}
		</Panel>
	</Grid>
);

const Dashboard: FC<{ view: MarketingView }> = ({ view }) => {
	const tz = view.business.timeZone;
	const [days, setDays] = useState(30);
	const { data: d, error, isLoading, isFetching, refetch } = useGetMarketingDashboardQuery(days, { pollingInterval: 60_000, skipPollingIfUnfocused: true, refetchOnMountOrArgChange: true });
	if (isLoading) return <Skeleton h='320px' />;
	if (!d) return <ErrorState error={error} message={errorText(error)} onRetry={refetch} />;
	const both = d.channels.sms && d.channels.email;
	const balances = d.balances.filter(b => b.amount !== null);
	return (
		<>
			{d.attention.map(a => (
				<Note
					key={a.text}
					tone={a.kind === 'asked' ? 'info' : 'warning'}
					action={
						a.href === '/marketing/settings' && !view.can.setup ? undefined : (
							<LinkButton href={a.href} size='xs' variant='outline'>
								{a.action}
							</LinkButton>
						)
					}>
					{a.text}
				</Note>
			))}
			{d.fresh && <Start view={view} contacts={d.contacts} />}
			{!d.fresh && (
				<>
					<Flex justify='flex-end'>
						<SegmentGroup.Root size='xs' value={String(days)} onValueChange={e => setDays(Number(e.value))}>
							<SegmentGroup.Indicator />
							<SegmentGroup.Items items={[7, 30, 90].map(n => ({ value: String(n), label: `${n} days` }))} />
						</SegmentGroup.Root>
					</Flex>
					{d.channels.email && (
						<>
							{both && <Kind channel='email'>Email</Kind>}
							<Grid templateColumns={TILES} gap={3} opacity={isFetching ? 0.7 : 1} data-testid='tiles-email'>
								<StatTile label='Emails sent' value={num(d.now.emails)} hint={change(d.now.emails, d.before.emails)} />
								<StatTile label='Opened' value={num(d.now.opened)} hint={d.now.emails ? `About ${share(d.now.opened, d.now.emails)} of those sent` : change(0, 0)} />
								<StatTile label='Clicked a link' value={num(d.now.mailClicked)} hint={d.now.emails ? `${share(d.now.mailClicked, d.now.emails)} of those sent` : change(0, 0)} />
								<StatTile label='Unsubscribed' value={num(d.now.unsubscribed)} hint={d.now.emails ? `${share(d.now.unsubscribed, d.now.emails)} of those sent` : change(0, 0)} />
								<StatTile label='People you can email' value={num(d.mailReach)} hint={`${num(d.now.added)} added in ${days} days`} href={projectHref('/marketing/contacts')} />
							</Grid>
						</>
					)}
					{d.channels.sms && (
						<>
							{both && <Kind channel='sms'>SMS</Kind>}
					<Grid templateColumns={TILES} gap={3} opacity={isFetching ? 0.7 : 1} data-testid='tiles-sms'>
						<StatTile label='SMS sent' value={num(d.now.messages)} hint={change(d.now.messages, d.before.messages)} />
						{d.now.delivered + d.now.undelivered > 0 && <StatTile label='Delivered' value={num(d.now.delivered)} hint={d.now.undelivered ? `${num(d.now.undelivered)} didn’t arrive` : 'None failed to arrive'} />}
						<StatTile label='Opened a link' value={num(d.now.clicked)} hint={d.now.messages ? `${share(d.now.clicked, d.now.messages)} of those sent` : change(0, 0)} />
						<StatTile label='Stopped your SMS' value={num(d.now.stopped)} hint={d.now.messages ? `${share(d.now.stopped, d.now.messages)} of those sent` : change(0, 0)} />
						<StatTile label='Spent' value={money(d.now.costs[0]?.amount || 0, d.now.costs[0]?.currency)} hint={d.now.costs.length > 1 ? `and ${moneys(d.now.costs.slice(1))}` : new Set([...d.now.costs, ...d.before.costs].map(c => c.currency)).size > 1 ? `Was ${moneys(d.before.costs)}` : change(d.now.costs[0]?.amount || 0, d.before.costs[0]?.amount || 0, n => money(n, (d.now.costs[0] || d.before.costs[0])?.currency))} />
						<StatTile label='People you can text' value={num(d.reach)} hint={`${num(d.now.added)} added in ${days} days`} href={projectHref('/marketing/contacts')} />
						{balances.map(b => (
							<StatTile key={b.gateway} label='SMS balance' value={money(b.amount || 0, b.currency)} hint={b.name} />
						))}
					</Grid>
						</>
					)}
					<Grid templateColumns={{ base: 'minmax(0, 1fr)', lg: both ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)' }} gap={4}>
						{d.channels.email && (
							<Panel title='Emails sent each day'>
								<ColumnChart points={d.series.map(s => ({ key: s.day, value: s.emails }))} interval='day' format={num} title='Emails sent each day' height={180} />
							</Panel>
						)}
						{d.channels.sms && (
							<Panel title='SMS sent each day'>
								<ColumnChart points={d.series.map(s => ({ key: s.day, value: s.messages }))} interval='day' format={num} title='SMS sent each day' height={180} />
							</Panel>
						)}
					</Grid>
				</>
			)}
			<Grid templateColumns={{ base: '1fr', xl: 'minmax(0, 1.6fr) minmax(0, 1fr)' }} gap={4} alignItems='start'>
				<Calendar view={view} small />
				<Flex direction='column' gap={4} minW={0}>
					<Panel flush title='Coming up'>
						{d.open.length ? d.open.map(c => <Row key={c._id} c={c} tz={tz} />) : <Empty>Nothing is scheduled.</Empty>}
					</Panel>
					{!d.fresh && (
						<Panel flush title='Last campaigns'>
							{d.last.length ? d.last.map(c => <Row key={c._id} c={c} tz={tz} />) : <Empty>Nothing sent yet.</Empty>}
						</Panel>
					)}
				</Flex>
			</Grid>
			{(d.links.length > 0 || d.groups.length > 0) && (
				<Grid templateColumns={{ base: '1fr', md: 'repeat(auto-fit, minmax(300px, 1fr))' }} gap={4} alignItems='start'>
					{d.links.length > 0 && (
						<Panel flush title='Links people opened most' subtitle='From your last campaigns'>
							{d.links.map(l => (
								<Flex key={`${l.id}${l.url}`} justify='space-between' gap={3} px={4} py={2.5} borderBottomWidth='1px' borderColor='border.muted' _last={{ borderBottomWidth: 0 }}>
									<Box minW={0}>
										<Text fontSize='13px' truncate title={l.url}>
											{l.url.replace(/^https?:\/\//, '')}
										</Text>
										<Text fontSize='12px' color='fg.muted' truncate>
											{l.campaign}
										</Text>
									</Box>
									<Text fontSize='13px' whiteSpace='nowrap'>
										{people(l.people)}
									</Text>
								</Flex>
							))}
						</Panel>
					)}
					{d.groups.length > 0 && (
						<Panel flush title='Groups that open your links' subtitle='From your last campaigns'>
							{d.groups.map(g => (
								<Flex key={g._id} justify='space-between' gap={3} px={4} py={2.5} borderBottomWidth='1px' borderColor='border.muted' _last={{ borderBottomWidth: 0 }}>
									<Text fontSize='13px' truncate>
										{g.name}
									</Text>
									<Text fontSize='13px' whiteSpace='nowrap'>
										{share(g.clicked, g.sent)}{' '}
										<Text as='span' color='fg.muted' fontSize='12px'>
											of {num(g.sent)}
										</Text>
									</Text>
								</Flex>
							))}
						</Panel>
					)}
				</Grid>
			)}
		</>
	);
};

export default function MarketingDashboardPage() {
	return (
		<MarketingPage title='Marketing' path='marketing' guide='marketing-dashboard' actions={view => <NewCampaign view={view} />}>
			{view => <Dashboard view={view} />}
		</MarketingPage>
	);
}
