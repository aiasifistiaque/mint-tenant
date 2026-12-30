'use client';

import { FC, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Box, Flex, Text } from '@chakra-ui/react';
import { DataTable, Dropdown, EmptyState, ErrorState, FilterInput, Panel, TableSkeleton } from '@/components/library/cl';
import { projectHref } from '@/components/library/config/lib/constants/panel';
import { useGetMarketingCampaignsQuery } from '@/components/library/store/services/marketingApi';
import type { MarketingView } from '@/components/library/store/services/marketingApi';
import { NewCampaign, whenOf } from '../_components/campaigns';
import { MarketingPage, Pager, STATUS, StatusBadge } from '../_components/ui';
import { errorText, num, plural, share } from '../_lib/format';

/** Marketing → Campaigns: every one, newest first (backend docs/marketing/EMAIL_SMS.md ES-07). */

const List: FC<{ view: MarketingView }> = ({ view }) => {
	const router = useRouter();
	const tz = view.business.timeZone;
	const [typed, setTyped] = useState('');
	const [search, setSearch] = useState('');
	const [status, setStatus] = useState('');
	const [page, setPage] = useState(1);
	const { data, isLoading, error, refetch } = useGetMarketingCampaignsQuery({ search, status, page });
	useEffect(() => {
		const t = setTimeout(() => {
			setSearch(typed.trim());
			setPage(1);
		}, 300);
		return () => clearTimeout(t);
	}, [typed]);
	const filtered = !!(search || status);
	if (!isLoading && !error && !data?.total && !filtered)
		return (
			<Panel>
				<EmptyState title='No campaigns yet' description='A campaign is one message to many people, sent now or at a time you pick.' action={<NewCampaign view={view} />} />
			</Panel>
		);
	return (
		<Panel
			flush
			title={
				<Flex gap={2} wrap='wrap'>
					<FilterInput value={typed} onChange={setTyped} placeholder='Campaign name' width='230px' />
					<Box w='150px'>
						<Dropdown
							size='sm'
							value={status}
							onChange={v => {
								setStatus(v);
								setPage(1);
							}}
							items={[{ value: '', label: 'Any status' }, ...Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label }))]}
						/>
					</Box>
				</Flex>
			}
			actions={<Text fontSize='12px' color='fg.muted'>{data ? plural(data.total, 'campaign') : ''}</Text>}>
			{isLoading ? (
				<TableSkeleton />
			) : error ? (
				<ErrorState error={error} message={errorText(error)} onRetry={refetch} />
			) : !data?.doc.length ? (
				<EmptyState title='None match' description='Try another name, or clear the filter.' />
			) : (
				<DataTable
					rows={data.doc}
					rowKey={c => c._id}
					onRowClick={c => router.push(projectHref(`/marketing/campaigns/${c._id}`))}
					columns={[
						{
							key: 'name',
							label: 'Campaign',
							render: c => (
								<Box minW={0}>
									<Text fontSize='inherit' fontWeight='500' truncate>
										{c.name || 'Untitled'}
									</Text>
									<Text fontSize='12px' color='fg.muted' truncate>
										{c.text || 'Nothing written yet'}
									</Text>
								</Box>
							),
						},
						{ key: 'status', label: 'Status', render: c => <StatusBadge status={c.status} /> },
						{ key: 'when', label: 'When', render: c => <Text fontSize='inherit' color='fg.muted'>{whenOf(c, tz)}</Text> },
						{ key: 'sent', label: 'Sent', numeric: true, render: c => (c.startedAt ? num(c.counts.sent) : c.estimate ? `${num(c.estimate.people)} planned` : '') },
						{ key: 'clicked', label: 'Opened a link', numeric: true, render: c => (c.startedAt && c.counts.clicked ? `${num(c.counts.clicked)} (${share(c.counts.clicked, c.counts.sent)})` : '') },
					]}
				/>
			)}
			{data && <Pager page={data.page} limit={data.limit} total={data.total} onPage={setPage} />}
		</Panel>
	);
};

export default function CampaignsPage() {
	return (
		<MarketingPage title='Campaigns' path='marketing-campaigns' guide='marketing-campaigns' intro='One message to many people, now or later.' actions={view => <NewCampaign view={view} />}>
			{view => <List view={view} />}
		</MarketingPage>
	);
}
