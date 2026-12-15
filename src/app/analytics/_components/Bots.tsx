'use client';

import { FC, useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Box, Button, Flex, Grid, Skeleton, Text } from '@chakra-ui/react';
import { useGetAnalyticsBotHitsQuery, useGetAnalyticsBotsQuery } from '@/components/library';
import { DataTable, Dropdown, EmptyState, ErrorState, Panel, StatTile, TableSkeleton } from '@/components/library/cl';
import type { Column } from '@/components/library/cl';
import { BarList, ColumnChart } from '@/components/library/dashboard/charts';
import GuideLink from '@/components/library/tenant/GuideLink';
import type { AnalyticsBotHit, AnalyticsBotKind, AnalyticsBotRow, AnalyticsBots, AnalyticsRange } from '@/components/library/store/services/tenantApi';
import { ago, flag, number } from './format';

/**
 * Analytics → Bots (docs/multi-tenancy WO-61): search engines indexing the
 * site, AI crawlers, SEO tools, link previews and the scripts and cloud
 * servers that pose as browsers — kept out of every other number on
 * Analytics and shown here instead. Hits come from track.js (bots that run
 * the page), the mint-edge Worker, and robots.txt / sitemap.xml / Mint's head.
 */

export const KINDS: Record<AnalyticsBotKind, { label: string; color: string; hint: string }> = {
	search: { label: 'Search engines', color: 'green', hint: 'Google, Bing, Apple, Yandex… indexing your pages' },
	ai: { label: 'AI crawlers', color: 'purple', hint: 'ChatGPT, Claude, Perplexity, Common Crawl…' },
	seo: { label: 'SEO tools', color: 'blue', hint: 'Ahrefs, Semrush, Moz…' },
	preview: { label: 'Link previews', color: 'cyan', hint: 'Facebook, WhatsApp, X, Slack building a link card' },
	monitor: { label: 'Monitors & speed tests', color: 'teal', hint: 'Uptime checks, Lighthouse, PageSpeed' },
	automation: { label: 'Scripts & automated browsers', color: 'orange', hint: 'Headless Chrome, curl, Python…' },
	cloud: { label: 'Cloud servers', color: 'red', hint: 'A “browser” on Google Cloud, AWS, Azure… — not a person' },
	other: { label: 'Other bots', color: 'gray', hint: 'Says it is a bot' },
};

const VIA: Record<string, string> = {
	script: 'Ran the page',
	edge: 'Cloudflare',
	robots: 'robots.txt',
	sitemap: 'Sitemap',
	head: 'Page head',
};

const KIND_ITEMS = [{ value: '', label: 'Every kind' }, ...Object.entries(KINDS).map(([value, k]) => ({ value, label: k.label }))];

/** The API sends the share as a percentage already (73.3). */
const pct = (v: number) => `${v}%`;

const KindBadge: FC<{ kind: AnalyticsBotKind }> = ({ kind }) => (
	<Badge
		size='xs'
		variant='subtle'
		colorPalette={KINDS[kind]?.color || 'gray'}>
		{KINDS[kind]?.label || kind}
	</Badge>
);

/** Verified = its address really belongs to the search engine it names (reverse DNS, then forward). */
const Verified: FC<{ row: Pick<AnalyticsBotRow, 'verified' | 'unverified'> }> = ({ row }) => (
	<>
		{row.verified > 0 && (
			<Badge
				size='xs'
				colorPalette='green'
				title='Its address belongs to the search engine it names'>
				Verified
			</Badge>
		)}
		{row.unverified > 0 && (
			<Badge
				size='xs'
				colorPalette='red'
				title='Hits that use the name of a search engine from an address that isn’t theirs — someone posing as it'>
				{row.verified ? `${number(row.unverified)} not verified` : 'Not verified'}
			</Badge>
		)}
	</>
);

const Muted: FC<{ children: React.ReactNode; mono?: boolean }> = ({ children, mono }) => (
	<Text
		fontSize='11.5px'
		color='fg.muted'
		fontFamily={mono ? 'mono' : undefined}
		truncate
		maxW='260px'>
		{children}
	</Text>
);

const botColumns: Column<AnalyticsBotRow>[] = [
	{
		key: 'bot',
		label: 'Bot',
		render: b => (
			<Box minW='170px'>
				<Flex
					align='center'
					gap={1.5}>
					<Text
						fontSize='13px'
						fontWeight='500'
						truncate
						maxW='220px'>
						{b.name}
					</Text>
					<Verified row={b} />
				</Flex>
				<Muted>{[b.isp, b.country && `${flag(b.countryCode)} ${b.country}`].filter(Boolean).join(' · ') || ' '}</Muted>
			</Box>
		),
	},
	{ key: 'kind', label: 'Kind', render: b => <KindBadge kind={b.kind} /> },
	{
		key: 'via',
		label: 'Seen by',
		render: b => <Muted>{(b.via || []).map(v => VIA[v] || v).join(', ') || '—'}</Muted>,
	},
	{
		key: 'last',
		label: 'Last page',
		render: b => (
			<Box maxW='240px'>
				<Text
					fontSize='13px'
					fontFamily='mono'
					truncate>
					{b.lastPath || '—'}
				</Text>
				<Muted>{ago(b.lastSeen)}</Muted>
			</Box>
		),
	},
	{ key: 'pages', label: 'Pages', numeric: true, render: b => number(b.pages) },
	{ key: 'hits', label: 'Hits', numeric: true, render: b => number(b.hits) },
];

const indexColumns: Column<AnalyticsBots['indexed'][number]>[] = [
	{
		key: 'path',
		label: 'Page',
		render: r => (
			<Text
				fontSize='13px'
				fontFamily='mono'
				truncate
				maxW='360px'>
				{r.path || '/'}
			</Text>
		),
	},
	{ key: 'bots', label: 'Crawled by', render: r => <Muted>{r.bots.join(', ')}</Muted> },
	{ key: 'last', label: 'Last crawled', render: r => <Text fontSize='13px'>{ago(r.lastCrawled)}</Text> },
	{ key: 'hits', label: 'Crawls', numeric: true, render: r => number(r.hits) },
];

const hitColumns: Column<AnalyticsBotHit>[] = [
	{
		key: 'when',
		label: 'When',
		render: h => (
			<Text
				fontSize='13px'
				whiteSpace='nowrap'
				title={new Date(h.createdAt).toLocaleString()}>
				{ago(h.createdAt)}
			</Text>
		),
	},
	{
		key: 'bot',
		label: 'Bot',
		render: h => (
			<Box minW='150px'>
				<Flex
					align='center'
					gap={1.5}>
					<Text
						fontSize='13px'
						fontWeight='500'
						truncate
						maxW='200px'>
						{h.bot.name}
					</Text>
					{h.bot.verified === true && (
						<Badge
							size='xs'
							colorPalette='green'>
							Verified
						</Badge>
					)}
					{h.bot.verified === false && (
						<Badge
							size='xs'
							colorPalette='red'>
							Not verified
						</Badge>
					)}
				</Flex>
				<KindBadge kind={h.bot.kind} />
			</Box>
		),
	},
	{
		key: 'page',
		label: 'Page',
		render: h => (
			<Box maxW='280px'>
				<Text
					fontSize='13px'
					fontFamily='mono'
					truncate>
					{h.path || '—'}
				</Text>
				<Muted>{[VIA[h.bot.via || 'script'] || h.bot.via, h.bot.status && h.bot.status >= 300 ? `status ${h.bot.status}` : ''].filter(Boolean).join(' · ')}</Muted>
			</Box>
		),
	},
	{
		key: 'from',
		label: 'From',
		render: h => (
			<Box maxW='220px'>
				<Text
					fontSize='13px'
					truncate>
					{h.isp || h.org || '—'}
				</Text>
				<Muted mono>{[h.ip, h.country && `${flag(h.countryCode)} ${h.country}`].filter(Boolean).join(' · ') || ' '}</Muted>
			</Box>
		),
	},
];

const Hits: FC<{ range: AnalyticsRange; bots: AnalyticsBotRow[]; bot: string; setBot: (v: string) => void }> = ({ range, bots, bot, setBot }) => {
	const [kind, setKind] = useState('');
	const [page, setPage] = useState(1);
	useEffect(() => setPage(1), [bot, kind, range.from, range.to]);
	const { data, isLoading, isFetching, isError, refetch } = useGetAnalyticsBotHitsQuery({ ...range, bot, kind, page });
	const rows = data?.rows || [];
	const botItems = useMemo(() => [{ value: '', label: 'Every bot' }, ...bots.map(b => ({ value: b.name, label: b.name }))], [bots]);

	return (
		<Panel
			title='Every hit'
			subtitle='Each page a bot asked for, newest first'
			actions={<GuideLink section='bot-hits' />}
			flush>
			<Flex
				gap={2}
				p={3}
				wrap='wrap'
				align='center'
				borderBottomWidth='1px'
				borderColor='border.muted'>
				<Box w={{ base: 'full', sm: '220px' }}>
					<Dropdown
						size='sm'
						value={bot}
						onChange={setBot}
						items={botItems}
					/>
				</Box>
				<Box w={{ base: 'full', sm: '220px' }}>
					<Dropdown
						size='sm'
						value={kind}
						onChange={setKind}
						items={KIND_ITEMS}
					/>
				</Box>
			</Flex>
			{isLoading ? (
				<Box p={4}>
					<TableSkeleton />
				</Box>
			) : isError ? (
				<ErrorState
					message='Couldn’t load the bot hits.'
					onRetry={refetch}
				/>
			) : !rows.length ? (
				<EmptyState
					title={bot || kind ? 'No hits match' : 'No bot hits in this period'}
					description={bot || kind ? 'Try another bot or kind.' : 'Bots show here when they visit your site.'}
				/>
			) : (
				<Box opacity={isFetching ? 0.6 : 1}>
					<DataTable
						columns={hitColumns}
						rows={rows}
						rowKey={h => h._id}
					/>
				</Box>
			)}
			{data && data.pages > 1 && (
				<Flex
					align='center'
					justify='space-between'
					gap={3}
					px={4}
					py={3}
					borderTopWidth='1px'
					borderColor='border.muted'>
					<Text
						fontSize='12px'
						color='fg.muted'>
						Page {data.page} of {data.pages} · {number(data.total)} hits
					</Text>
					<Flex gap={2}>
						<Button
							size='xs'
							variant='outline'
							disabled={page <= 1}
							onClick={() => setPage(p => p - 1)}>
							Previous
						</Button>
						<Button
							size='xs'
							variant='outline'
							disabled={page >= data.pages}
							onClick={() => setPage(p => p + 1)}>
							Next
						</Button>
					</Flex>
				</Flex>
			)}
		</Panel>
	);
};

const Bots: FC<{ range: AnalyticsRange }> = ({ range }) => {
	const { data, isLoading, isError, refetch } = useGetAnalyticsBotsQuery(range);
	const [bot, setBot] = useState('');
	const hitsRef = useRef<HTMLDivElement>(null);
	const kindHits = (k: AnalyticsBotKind) => data?.kinds.find(x => x.kind === k)?.hits || 0;

	if (isError)
		return (
			<Panel>
				<ErrorState
					message='Couldn’t load the bots.'
					onRetry={refetch}
				/>
			</Panel>
		);

	const tiles = [
		{ label: 'Bot hits', value: data ? number(data.hits) : '—', hint: data ? `${number(data.people)} page views by people` : undefined },
		{ label: 'Different bots', value: data ? number(data.bots) : '—' },
		{ label: 'Share of all traffic', value: data ? pct(data.share) : '—', hint: 'Left out of the other tabs' },
		{ label: 'Search engine crawls', value: data ? number(kindHits('search')) : '—', hint: data ? `${number(data.indexed.length)} pages crawled` : undefined },
		{ label: 'AI crawler hits', value: data ? number(kindHits('ai')) : '—' },
	];

	return (
		<Flex
			direction='column'
			gap={4}>
			<Grid
				templateColumns={{ base: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)', xl: 'repeat(5, 1fr)' }}
				gap={3}>
				{tiles.map(t => (
					<StatTile
						key={t.label}
						label={t.label}
						isLoading={isLoading}
						value={t.value}
						hint={t.hint}
					/>
				))}
			</Grid>

			<Panel
				title='Bot hits'
				subtitle='Per day — none of these count as page views or visitors on the other tabs'
				actions={<GuideLink section='bots' />}>
				{isLoading ? (
					<Skeleton h='200px' />
				) : (
					<ColumnChart
						title='Bot hits'
						interval='day'
						format={number}
						height={200}
						points={(data?.days || []).map(d => ({ key: d.date, value: d.hits }))}
					/>
				)}
			</Panel>

			<Grid
				templateColumns={{ base: '1fr', lg: '1fr 1fr' }}
				gap={4}>
				<Panel
					title='By kind'
					subtitle='Hits from each kind of bot'
					actions={
						<GuideLink
							section='bot-kinds'
							label='How bots are spotted'
						/>
					}>
					{isLoading ? (
						<Skeleton h='140px' />
					) : data?.kinds.length ? (
						<BarList
							title='By kind'
							format={number}
							slices={data.kinds.map(k => ({ key: k.kind, label: `${KINDS[k.kind]?.label || k.kind} · ${number(k.bots)} ${k.bots === 1 ? 'bot' : 'bots'}`, value: k.hits }))}
						/>
					) : (
						<Text
							fontSize='12.5px'
							color='fg.muted'>
							No bots in this period
						</Text>
					)}
				</Panel>
				<Panel
					title='Pages bots ask for most'
					subtitle='Every kind of bot'>
					{isLoading ? (
						<Skeleton h='140px' />
					) : data?.pages.length ? (
						<BarList
							title='Pages bots ask for most'
							format={number}
							slices={data.pages.map(p => ({ key: p.path, label: p.path || '/', value: p.hits }))}
						/>
					) : (
						<Text
							fontSize='12.5px'
							color='fg.muted'>
							No bots in this period
						</Text>
					)}
				</Panel>
			</Grid>

			<Panel
				title='Bots'
				subtitle='Every bot seen in this period — click one to see its hits'
				flush>
				{isLoading ? (
					<Box p={4}>
						<TableSkeleton />
					</Box>
				) : !data?.list.length ? (
					<EmptyState
						title='No bots in this period'
						description='Search engines, AI crawlers and link previews show here when they visit your site.'
					/>
				) : (
					<DataTable
						columns={botColumns}
						rows={data.list}
						rowKey={b => `${b.name}|${b.kind}`}
						onRowClick={b => {
							setBot(b.name);
							hitsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
						}}
					/>
				)}
			</Panel>

			<Panel
				title='Indexing'
				subtitle='Pages search engines crawled in this period, and when they last did — verified crawlers only'
				actions={<GuideLink section='bot-indexing' />}
				flush>
				{isLoading ? (
					<Box p={4}>
						<TableSkeleton />
					</Box>
				) : !data?.indexed.length ? (
					<EmptyState
						title='No search engine crawls in this period'
						description='Google and Bing often fetch pages without running scripts. Connect Cloudflare on Site setup so Mint sees every crawl.'
					/>
				) : (
					<DataTable
						columns={indexColumns}
						rows={data.indexed}
						rowKey={r => r.path}
					/>
				)}
			</Panel>

			<Box
				ref={hitsRef}
				scrollMarginTop='80px'>
				<Hits
					range={range}
					bots={data?.list || []}
					bot={bot}
					setBot={setBot}
				/>
			</Box>
		</Flex>
	);
};

export default Bots;
