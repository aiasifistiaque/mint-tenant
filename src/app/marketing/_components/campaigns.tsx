'use client';

import { FC } from 'react';
import NextLink from 'next/link';
import { Button, Menu, Portal } from '@chakra-ui/react';
import { ChevronDown, Plus } from 'lucide-react';
import { projectHref } from '@/components/library/config/lib/constants/panel';
import type { Campaign, MarketingView } from '@/components/library/store/services/marketingApi';
import { when } from '../_lib/format';
import { ChannelIcon, LinkButton } from './ui';

/** What the campaign lists and the dashboard share. */

/** SMS or email, asked only where a project sends both. */
export const NewCampaign: FC<{ view: MarketingView }> = ({ view }) => {
	if (!view.can.write) return null;
	const { sms, email } = view.channels;
	if (!(sms && email))
		return (
			<LinkButton href={`/marketing/campaigns/new?channel=${email ? 'email' : 'sms'}`}>
				<Plus size={14} />
				New campaign
			</LinkButton>
		);
	return (
		<Menu.Root positioning={{ placement: 'bottom-end' }}>
			<Menu.Trigger asChild>
				<Button size='sm' px={3}>
					<Plus size={14} />
					New campaign
					<ChevronDown size={13} />
				</Button>
			</Menu.Trigger>
			<Portal>
				<Menu.Positioner>
					<Menu.Content minW='170px'>
						{(['email', 'sms'] as const).map(c => (
							<Menu.Item key={c} value={c} asChild>
								<NextLink href={projectHref(`/marketing/campaigns/new?channel=${c}`)}>
									<ChannelIcon channel={c} />
									{c === 'email' ? 'Email' : 'SMS'}
								</NextLink>
							</Menu.Item>
						))}
					</Menu.Content>
				</Menu.Positioner>
			</Portal>
		</Menu.Root>
	);
};

/** When it goes or went, as one line. */
export const whenOf = (c: Campaign, tz: string) => (c.status === 'draft' ? (c.at ? `Planned ${when(c.at, tz)}` : 'No date yet') : when(c.startedAt || c.sendAt, tz));
