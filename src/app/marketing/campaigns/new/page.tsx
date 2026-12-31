'use client';

import { FC, useEffect, useState } from 'react';
import { Grid } from '@chakra-ui/react';
import { EmptyState, Panel } from '@/components/library/cl';
import type { Channel, MarketingView } from '@/components/library/store/services/marketingApi';
import Composer from '../../_components/Composer';
import { ChannelIcon, Choice, LinkButton, MarketingPage } from '../../_components/ui';

/** A new campaign; it's a draft with its own address from the first Next on. Where a project sends both, SMS or email is asked first. */

const New: FC<{ view: MarketingView; channel: Channel | null; setChannel: (c: Channel) => void }> = ({ view, channel, setChannel }) => {
	const { sms, email } = view.channels;
	const only = sms && email ? null : email ? 'email' : 'sms';
	const picked = only || channel;
	if (!view.can.write) return <EmptyState title='Your role can’t write campaigns' description='Ask someone who manages this project.' />;
	if (channel && only && channel !== only)
		return <EmptyState title={channel === 'email' ? 'This project sends only SMS' : 'This project sends only email'} description={`Add ${channel === 'email' ? 'email' : 'SMS'} in Marketing settings first.`} action={view.can.setup ? <LinkButton href='/marketing/settings'>Open Settings</LinkButton> : undefined} />;
	if (picked) return <Composer key={picked} view={view} channel={picked} />;
	return (
		<Panel title='What do you want to send?'>
			<Grid gap={3}>
				<Choice on={false} onPick={() => setChannel('email')} icon={<ChannelIcon channel='email' size={18} />} title='Email' text='News and offers with pictures and buttons. It costs nothing per person.' />
				<Choice on={false} onPick={() => setChannel('sms')} icon={<ChannelIcon channel='sms' size={18} />} title='SMS' text='A short text message, read within minutes. You pay your gateway for each one.' />
			</Grid>
		</Panel>
	);
};

export default function NewCampaignPage() {
	const [channel, setChannel] = useState<Channel | null | undefined>(undefined);
	useEffect(() => {
		const asked = new URLSearchParams(window.location.search).get('channel');
		setChannel(asked === 'sms' || asked === 'email' ? asked : null);
	}, []);
	return (
		<MarketingPage title={channel ? `New ${channel === 'email' ? 'email' : 'SMS'} campaign` : 'New campaign'} path='marketing-campaigns'>
			{view => (channel === undefined ? null : <New view={view} channel={channel} setChannel={setChannel} />)}
		</MarketingPage>
	);
}
