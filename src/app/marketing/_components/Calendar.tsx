'use client';

import { FC, useMemo, useState } from 'react';
import NextLink from 'next/link';
import { Box, Button, Flex, Grid, IconButton, Link, SegmentGroup, Text } from '@chakra-ui/react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { EmptyState, ErrorState, Panel } from '@/components/library/cl';
import { projectHref } from '@/components/library/config/lib/constants/panel';
import { useGetMarketingCalendarQuery, useMoveMarketingCampaignMutation } from '@/components/library/store/services/marketingApi';
import type { CalendarEntry, Channel, MarketingView } from '@/components/library/store/services/marketingApi';
import { addDays, dayOf, errorText, fromLocal, num, time, toLocal, when } from '../_lib/format';
import { ChannelIcon, STATUS, StatusBadge, failed, ok } from './ui';

/**
 * The marketing calendar (backend docs/marketing/EMAIL_SMS.md §6, ES-08), in the business's time zone: everything sent,
 * going out and planned. A project with one channel sees statuses in colour; with both, SMS and email each have a colour,
 * and a draft is dashed. A campaign that hasn't started can be dragged to another day and keeps its time. A grid on
 * a computer, a list of days on a phone. Also small, on the dashboard.
 */

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();
const words = (day: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options }).format(new Date(`${day}T00:00:00Z`));
const monthStart = (day: string) => `${day.slice(0, 7)}-01`;
const shiftMonth = (day: string, n: number) => {
	const d = new Date(`${monthStart(day)}T00:00:00Z`);
	d.setUTCMonth(d.getUTCMonth() + n);
	return d.toISOString().slice(0, 10);
};
const movable = (c: CalendarEntry) => c.status === 'draft' || c.status === 'scheduled';

const TONE: Record<Channel, string> = { sms: 'teal', email: 'purple' };
/** What needs someone keeps its own colour. */
const toneOf = (c: CalendarEntry, both?: boolean) => (both && !['paused', 'stopped'].includes(c.status) ? TONE[c.channel] : STATUS[c.status].color);

const Entry: FC<{ c: CalendarEntry; tz: string; drag?: boolean; both?: boolean }> = ({ c, tz, drag, both }) => (
	<Link
		asChild
		display='block'
		colorPalette={toneOf(c, both)}
		borderWidth='1px'
		borderStyle={both && c.status === 'draft' ? 'dashed' : 'solid'}
		borderColor={both && c.status === 'draft' ? 'colorPalette.emphasized' : 'transparent'}
		bg={both && c.status === 'draft' ? 'transparent' : 'colorPalette.subtle'}
		color='colorPalette.fg'
		borderRadius='4px'
		px={1.5}
		py='2px'
		fontSize='11.5px'
		lineHeight='1.4'
		cursor={drag ? 'grab' : 'pointer'}
		_hover={{ textDecoration: 'none', bg: 'colorPalette.muted' }}>
		<NextLink
			href={projectHref(`/marketing/campaigns/${c._id}`)}
			draggable={drag}
			title={`${c.name}, ${c.channel === 'email' ? 'email' : 'SMS'}, ${STATUS[c.status].label.toLowerCase()}, ${when(c.at, tz)}`}
			onDragStart={e => {
				e.dataTransfer.setData('text/campaign', c._id);
				e.dataTransfer.effectAllowed = 'move';
			}}>
			<Flex as='span' align='center' gap={1} minW={0} fontSize='inherit'>
				{both && <ChannelIcon channel={c.channel} size={11} />}
				<Text as='span' display='block' fontSize='inherit' truncate>
					{time(c.at, tz)} {c.name}
				</Text>
			</Flex>
		</NextLink>
	</Link>
);

const Calendar: FC<{ view: MarketingView; small?: boolean }> = ({ view, small }) => {
	const tz = view.business.timeZone;
	const both = view.channels.sms && view.channels.email;
	const today = dayOf(Date.now(), tz);
	const [mode, setMode] = useState<'month' | 'week'>('month');
	const [at, setAt] = useState(today);
	const [over, setOver] = useState('');
	const [move] = useMoveMarketingCampaignMutation();
	const first = mode === 'month' ? monthStart(at) : at;
	const start = addDays(first, -weekday(first));
	const days = useMemo(() => {
		if (mode === 'week') return Array.from({ length: 7 }, (_, i) => addDays(start, i));
		const last = addDays(shiftMonth(at, 1), -1);
		const count = Math.ceil((weekday(monthStart(at)) + Number(last.slice(8))) / 7) * 7;
		return Array.from({ length: count }, (_, i) => addDays(start, i));
	}, [mode, start, at]);
	const { data, error, refetch } = useGetMarketingCalendarQuery({ from: fromLocal(`${days[0]}T00:00`, tz), to: fromLocal(`${addDays(days[days.length - 1], 1)}T00:00`, tz) });
	const by = useMemo(() => {
		const map = new Map<string, CalendarEntry[]>();
		for (const c of data?.doc || []) {
			const d = dayOf(c.at, tz);
			map.set(d, [...(map.get(d) || []), c]);
		}
		map.forEach(list => list.sort((a, b) => a.at.localeCompare(b.at)));
		return map;
	}, [data, tz]);
	const step = (n: number) => setAt(mode === 'month' ? shiftMonth(at, n) : addDays(at, n * 7));
	const drop = async (id: string, day: string) => {
		const c = data?.doc.find(x => x._id === id);
		if (!c || !movable(c) || dayOf(c.at, tz) === day) return;
		try {
			const r = await move({ id, at: fromLocal(`${day}T${toLocal(c.at, tz).slice(11)}`, tz) }).unwrap();
			ok(`Moved to ${when(r.sendAt || r.at, tz)}`);
		} catch (e) {
			failed(e);
		}
	};
	const inMonth = (d: string) => mode === 'week' || d.slice(0, 7) === at.slice(0, 7);
	const max = small ? 2 : mode === 'week' ? 50 : 4;
	const listed = days.filter(d => inMonth(d) && by.has(d));
	const title = mode === 'month' ? words(monthStart(at), { month: 'long', year: 'numeric' }) : `${words(days[0], { day: 'numeric', month: 'short' })} to ${words(days[6], { day: 'numeric', month: 'short', year: 'numeric' })}`;

	return (
		<Panel
			flush
			data-testid='marketing-calendar'
			title={
				<Flex align='center' gap={1}>
					<IconButton size='xs' variant='ghost' aria-label={mode === 'month' ? 'Previous month' : 'Previous week'} onClick={() => step(-1)}>
						<ChevronLeft size={16} />
					</IconButton>
					<Text minW='130px' textAlign='center' aria-live='polite'>
						{title}
					</Text>
					<IconButton size='xs' variant='ghost' aria-label={mode === 'month' ? 'Next month' : 'Next week'} onClick={() => step(1)}>
						<ChevronRight size={16} />
					</IconButton>
				</Flex>
			}
			actions={
				<>
					{!days.includes(today) || !inMonth(today) ? (
						<Button size='xs' px={3} variant='outline' onClick={() => setAt(today)}>
							Today
						</Button>
					) : null}
					{small ? (
						<Link asChild fontSize='12px' color='fg.muted'>
							<NextLink href={projectHref('/marketing/calendar')}>Open calendar</NextLink>
						</Link>
					) : (
						<SegmentGroup.Root size='xs' value={mode} onValueChange={e => setMode(e.value as any)}>
							<SegmentGroup.Indicator />
							<SegmentGroup.Items
								items={[
									{ value: 'month', label: 'Month' },
									{ value: 'week', label: 'Week' },
								]}
							/>
						</SegmentGroup.Root>
					)}
				</>
			}>
			{error ? (
				<ErrorState error={error} message={errorText(error)} onRetry={refetch} />
			) : (
				<>
					<Box display={{ base: 'none', md: 'block' }}>
						<Grid templateColumns='repeat(7, minmax(0, 1fr))' borderBottomWidth='1px' borderColor='border.muted'>
							{WEEKDAYS.map(d => (
								<Text key={d} fontSize='12px' color='fg.muted' px={2} py={1.5}>
									{d}
								</Text>
							))}
						</Grid>
						<Grid templateColumns='repeat(7, minmax(0, 1fr))'>
							{days.map((d, i) => {
								const list = by.get(d) || [];
								const open = d >= today && view.can.write;
								return (
									<Box
										key={d}
										role='group'
										className='group'
										data-day={d}
										minH={small ? '76px' : mode === 'week' ? '320px' : '112px'}
										px={1.5}
										py={1.5}
										borderBottomWidth={i < days.length - 7 ? '1px' : 0}
										borderRightWidth={i % 7 < 6 ? '1px' : 0}
										borderColor='border.muted'
										bg={over === d ? 'bg.muted' : undefined}
										onDragOver={e => {
											if (!open || !e.dataTransfer.types.includes('text/campaign')) return;
											e.preventDefault();
											setOver(d);
										}}
										onDragLeave={() => setOver(o => (o === d ? '' : o))}
										onDrop={e => {
											e.preventDefault();
											setOver('');
											drop(e.dataTransfer.getData('text/campaign'), d);
										}}>
										<Flex justify='space-between' align='center' h='22px' mb={1}>
											<Flex
												align='center'
												justify='center'
												minW='22px'
												h='22px'
												px={1}
												fontSize='12px'
												borderRadius='full'
												bg={d === today ? 'fg' : undefined}
												color={d === today ? 'bg' : inMonth(d) ? 'fg' : 'fg.subtle'}
												fontWeight={d === today ? '600' : '400'}>
												{Number(d.slice(8))}
											</Flex>
											{open && !small && (
												<IconButton asChild size='2xs' variant='ghost' opacity={0} _groupHover={{ opacity: 1 }} _focusVisible={{ opacity: 1 }} aria-label={`New campaign on ${words(d, { day: 'numeric', month: 'long' })}`}>
													<NextLink href={projectHref(`/marketing/campaigns/new?day=${d}`)}>
														<Plus size={13} />
													</NextLink>
												</IconButton>
											)}
										</Flex>
										<Flex direction='column' gap='3px'>
											{list.slice(0, list.length > max ? max - 1 : max).map(c => (
												<Entry key={c._id} c={c} tz={tz} both={both} drag={!small && view.can.write && movable(c) && (c.status === 'draft' || view.can.send)} />
											))}
											{list.length > max && (
												<Link asChild fontSize='11.5px' color='fg.muted' px={1.5}>
													{small ? (
														<NextLink href={projectHref('/marketing/calendar')}>{num(list.length - max + 1)} more</NextLink>
													) : (
														<button
															type='button'
															onClick={() => {
																setAt(d);
																setMode('week');
															}}>
															{num(list.length - max + 1)} more
														</button>
													)}
												</Link>
											)}
										</Flex>
									</Box>
								);
							})}
						</Grid>
					</Box>
					<Box display={{ base: 'block', md: 'none' }}>
						{listed.map(d => (
							<Box key={d} px={4} py={3} borderBottomWidth='1px' borderColor='border.muted'>
								<Text fontSize='12px' fontWeight='600' mb={1.5}>
									{d === today ? 'Today' : words(d, { weekday: 'short', day: 'numeric', month: 'short' })}
								</Text>
								<Flex direction='column' gap={2}>
									{by.get(d)!.map(c => (
										<Link key={c._id} asChild _hover={{ textDecoration: 'none' }}>
											<NextLink href={projectHref(`/marketing/campaigns/${c._id}`)}>
												<Flex justify='space-between' gap={3} w='full'>
													<Flex align='center' gap={2} minW={0}>
														{both && (
															<Box color={`${TONE[c.channel]}.fg`}>
																<ChannelIcon channel={c.channel} />
															</Box>
														)}
														<Text fontSize='13px' truncate>
															{time(c.at, tz)} {c.name}
														</Text>
													</Flex>
													<StatusBadge status={c.status} />
												</Flex>
											</NextLink>
										</Link>
									))}
								</Flex>
							</Box>
						))}
						{data && !listed.length && <EmptyState title='Nothing here' description={mode === 'month' ? 'No campaigns this month.' : 'No campaigns this week.'} />}
					</Box>
					{both && (
						<Flex gap={4} px={4} py={2.5} borderTopWidth='1px' borderColor='border.muted' fontSize='12px' color='fg.muted' wrap='wrap'>
							{(['email', 'sms'] as const).map(k => (
								<Flex key={k} align='center' gap={1.5}>
									<Box color={`${TONE[k]}.fg`}>
										<ChannelIcon channel={k} size={13} />
									</Box>
									{k === 'email' ? 'Email' : 'SMS'}
								</Flex>
							))}
							<Flex align='center' gap={1.5} display={{ base: 'none', md: 'flex' }}>
								<Box w='16px' h='11px' borderWidth='1px' borderStyle='dashed' borderColor='border.emphasized' borderRadius='3px' />
								Draft
							</Flex>
						</Flex>
					)}
				</>
			)}
		</Panel>
	);
};

export default Calendar;
