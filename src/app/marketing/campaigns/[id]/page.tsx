'use client';

import { FC, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Skeleton } from '@chakra-ui/react';
import { EmptyState, Panel } from '@/components/library/cl';
import { useGetMarketingCampaignQuery } from '@/components/library/store/services/marketingApi';
import type { MarketingView } from '@/components/library/store/services/marketingApi';
import Composer from '../../_components/Composer';
import Report from '../../_components/Report';
import { LinkButton, MarketingPage, Note } from '../../_components/ui';
import { errorText } from '../../_lib/format';

/** One campaign: a draft opens where it's written, anything later as its report. */

const Campaign: FC<{ view: MarketingView; id: string }> = ({ view, id }) => {
	const first = useGetMarketingCampaignQuery(id);
	// Followed closely while it's about to start or going out; every half minute while it waits for its day.
	const status = first.data?.status;
	const near = status === 'scheduled' && !!first.data?.sendAt && new Date(first.data.sendAt).getTime() - Date.now() < 3 * 60_000;
	useGetMarketingCampaignQuery(id, { pollingInterval: status === 'sending' || near ? 3000 : status === 'scheduled' ? 30_000 : 0, skipPollingIfUnfocused: true });
	const c = first.data;
	// Undone or cancelled while it's looked at: back on the last step, where Send was pressed.
	const [wasOut, setWasOut] = useState(false);
	useEffect(() => {
		if (status && status !== 'draft') setWasOut(true);
	}, [status]);
	if (first.isLoading) return <Skeleton h='260px' />;
	if (!c)
		return (
			<Panel>
				<EmptyState title='This campaign isn’t here' description={errorText(first.error)} action={<LinkButton href='/marketing/campaigns'>All campaigns</LinkButton>} />
			</Panel>
		);
	if (c.status !== 'draft') return <Report view={view} c={c} />;
	if (!view.can.write) return <Note>This campaign is still being written.</Note>;
	return (
		<>
			{c.askedBy && <Note>{c.askedBy} asks you to send this. Look it over, then send it from the last step.</Note>}
			<Composer key={c._id} view={view} channel={c.channel} campaign={c} startAt={wasOut ? 3 : undefined} />
		</>
	);
};

export default function CampaignPage() {
	const { id } = useParams() as { id: string };
	const { data } = useGetMarketingCampaignQuery(id);
	return (
		<MarketingPage title={!data ? 'Campaign' : data.channel === 'email' ? 'Email campaign' : 'SMS campaign'} path='marketing-campaigns'>
			{view => <Campaign view={view} id={id} />}
		</MarketingPage>
	);
}
