'use client';

import Composer from '../../_components/Composer';
import { MarketingPage } from '../../_components/ui';
import { EmptyState } from '@/components/library/cl';

/** A new SMS campaign; it's a draft with its own address from the first Next on. */
export default function NewCampaignPage() {
	return (
		<MarketingPage title='New SMS campaign' path='marketing-campaigns'>
			{view => (view.can.write ? <Composer view={view} /> : <EmptyState title='Your role can’t write campaigns' description='Ask someone who manages this project.' />)}
		</MarketingPage>
	);
}
