'use client';

import { FC, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { Box, Skeleton } from '@chakra-ui/react';
import { Layout } from '@/components/library';
import { EmptyState, ErrorState } from '@/components/library/cl';
import { useGetCampaignDraftQuery, useGetEmailBrandQuery, useGetMarketingQuery, useLazyGetCampaignDraftQuery, useSaveMarketingCampaignMutation } from '@/components/library/store/services/marketingApi';
import type { CampaignDraft, MarketingView } from '@/components/library/store/services/marketingApi';
import { LinkButton } from '../../../_components/ui';
import { errorText } from '../../../_lib/format';
import Designer from '../../../_email/Designer';
import EmailOnly from '../../../_email/EmailOnly';
import type { Mail } from '../../../_email/store';
import type { Brand } from '../../../_email/types';
import type { Store } from '../../../_email/useSaver';

/** A campaign's email, in the designer (backend docs/marketing/EMAIL_SMS.md ES-13). It saves into the campaign itself. */

const mailOf = (c: CampaignDraft): Mail => ({ name: c.name, subject: c.subject || '', preview: c.preview || '', design: c.design! });

const Open: FC<{ campaign: CampaignDraft; brand: Brand; view: MarketingView }> = ({ campaign, brand, view }) => {
	const [save] = useSaveMarketingCampaignMutation();
	const [read] = useLazyGetCampaignDraftQuery();
	const [block] = useState(() => new URLSearchParams(window.location.search).get('block'));
	const rev = useRef(campaign.rev || 0);
	const store = useMemo<Store>(() => {
		const put = async (mail: Mail) => {
			rev.current = (await save({ id: campaign._id, body: { rev: rev.current, ...mail } }).unwrap()).rev || 0;
		};
		const latest = async () => {
			const now = await read(campaign._id).unwrap();
			rev.current = now.rev || 0;
			return mailOf(now);
		};
		return {
			save: put,
			latest,
			overwrite: async mail => {
				await latest();
				await put(mail);
			},
		};
	}, [campaign._id, read, save]);
	return <Designer of={campaign._id} initial={mailOf(campaign)} brand={brand} view={view} store={store} block={block} nameHint='Campaign name' back={{ href: `/marketing/campaigns/${campaign._id}?step=${block ? 3 : 1}`, label: 'Back to the campaign' }} />;
};

export default function CampaignEmailPage() {
	const { id } = useParams<{ id: string }>();
	const { data: view, error: noView, refetch } = useGetMarketingQuery();
	const on = view?.status === 'on' && view.can.view && view.channels.email;
	const [since] = useState(() => Date.now());
	const { data, error, fulfilledTimeStamp } = useGetCampaignDraftQuery(id, { skip: !on, refetchOnMountOrArgChange: true });
	const { data: look, error: noLook, refetch: again } = useGetEmailBrandQuery(undefined, { skip: !on });
	// Read after this page opened, not what was kept from the step before; and what was opened stays open while they type.
	const first = useRef<CampaignDraft | null>(null);
	if (data && data._id === id && (fulfilledTimeStamp || 0) >= since && first.current?._id !== id) first.current = data;
	const opened = first.current?._id === id ? first.current : null;
	const back = <LinkButton href={`/marketing/campaigns/${id}?step=1`}>Open the campaign</LinkButton>;
	return (
		<Layout title={opened?.name || 'Email campaign'} path='marketing-campaigns' type='pos' fullBleed>
			{opened?.design && opened.status === 'draft' && look && view?.can.write ? (
				<Open key={opened._id} campaign={opened} brand={look.brand} view={view} />
			) : (
				<Box p={6}>
					{noView && !view ? (
						<ErrorState error={noView} message={errorText(noView)} onRetry={refetch} />
					) : view && !on ? (
						view.status === 'on' && view.can.view ? (
							<EmailOnly view={view}>{null}</EmailOnly>
						) : (
							<EmptyState title='Marketing isn’t turned on' description='Someone who manages this project can turn it on in Widgets.' />
						)
					) : view && !view.can.write ? (
						<EmptyState title='Your role can’t write campaigns' description='Ask someone who manages this project.' action={back} />
					) : error ? (
						<EmptyState title='This campaign isn’t here' description={errorText(error)} action={<LinkButton href='/marketing/campaigns'>All campaigns</LinkButton>} />
					) : noLook ? (
						<ErrorState error={noLook} message={errorText(noLook)} onRetry={again} />
					) : opened && opened.status !== 'draft' ? (
						<EmptyState title='This email can’t change any more' description={opened.status === 'scheduled' ? 'It’s scheduled. Cancel the sending first, then change it.' : 'It has gone out. Send a copy of it to change something.'} action={back} />
					) : opened ? (
						<EmptyState title='This campaign has no email yet' description='Choose how to start it first.' action={back} />
					) : (
						<Skeleton h='480px' />
					)}
				</Box>
			)}
		</Layout>
	);
}
