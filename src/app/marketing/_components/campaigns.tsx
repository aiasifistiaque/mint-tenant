'use client';

import { FC } from 'react';
import { Plus } from 'lucide-react';
import type { Campaign, MarketingView } from '@/components/library/store/services/marketingApi';
import { when } from '../_lib/format';
import { LinkButton } from './ui';

/** Two bits the campaign lists and the dashboard share. */

export const NewCampaign: FC<{ view: MarketingView }> = ({ view }) =>
	view.can.write ? (
		<LinkButton href='/marketing/campaigns/new'>
			<Plus size={14} />
			New campaign
		</LinkButton>
	) : null;

/** When it goes or went, as one line. */
export const whenOf = (c: Campaign, tz: string) => (c.status === 'draft' ? (c.at ? `Planned ${when(c.at, tz)}` : 'No date yet') : when(c.startedAt || c.sendAt, tz));
