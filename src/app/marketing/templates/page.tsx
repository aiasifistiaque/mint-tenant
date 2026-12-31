'use client';

import { FC, useEffect, useState } from 'react';
import { Box, Button, Tabs } from '@chakra-ui/react';
import { Plus } from 'lucide-react';
import { ConsoleTabs } from '@/components/library/cl';
import { useGetMarketingQuery } from '@/components/library/store/services/marketingApi';
import type { MarketingView } from '@/components/library/store/services/marketingApi';
import BrandForm from '../_email/BrandForm';
import SavedEmails from '../_email/SavedEmails';
import SavedMessages, { type Editing } from '../_components/SavedMessages';
import { LinkButton, MarketingPage } from '../_components/ui';

/**
 * Marketing → Templates: saved emails, saved SMS and the brand emails come in (backend docs/marketing/EMAIL_SMS.md §6,
 * ES-12). Where a project sends only SMS it's Saved messages, as it was.
 */

type Tab = 'emails' | 'sms' | 'brand';

const NewMessage: FC<{ onClick: () => void }> = ({ onClick }) => (
	<Button size='sm' px={3} onClick={onClick}>
		<Plus size={14} />
		New message
	</Button>
);

const Templates: FC<{ view: MarketingView; tab: Tab; setTab: (t: Tab) => void; editing: Editing; setEditing: (e: Editing) => void }> = ({ view, tab, setTab, editing, setEditing }) => (
	<ConsoleTabs
		value={tab}
		onChange={t => setTab(t as Tab)}
		tabs={[{ value: 'emails', label: 'Emails' }, ...(view.channels.sms ? [{ value: 'sms', label: 'SMS' }] : []), { value: 'brand', label: 'Brand' }]}>
		<Tabs.Content value='emails' p={0}>
			<SavedEmails view={view} />
		</Tabs.Content>
		<Tabs.Content value='sms' p={0}>
			<Box display='flex' flexDirection='column' gap={4}>
				<SavedMessages view={view} editing={editing} setEditing={setEditing} />
			</Box>
		</Tabs.Content>
		<Tabs.Content value='brand' p={0}>
			<BrandForm view={view} />
		</Tabs.Content>
	</ConsoleTabs>
);

export default function TemplatesPage() {
	const { data } = useGetMarketingQuery();
	const email = !!data?.emailReady && data.channels.email;
	const [editing, setEditing] = useState<Editing>(null);
	const [tab, setTab] = useState<Tab>('emails');
	useEffect(() => {
		const asked = new URLSearchParams(window.location.search).get('tab');
		if (asked === 'sms' || asked === 'brand') setTab(asked);
	}, []);
	const pick = (t: Tab) => {
		setTab(t);
		window.history.replaceState(null, '', t === 'emails' ? window.location.pathname : `?tab=${t}`);
	};
	const write = () => setEditing({ name: '', text: '' });
	return (
		<MarketingPage
			title={email ? 'Templates' : 'Saved messages'}
			path='marketing-templates'
			guide={email ? { emails: 'marketing-emails', sms: 'marketing-saved', brand: 'marketing-brand' }[tab] : 'marketing-saved'}
			intro={email ? 'Emails and messages to use again and again, in your own look.' : 'Messages you use again and again.'}
			actions={view =>
				view.can.write &&
				(!email || tab === 'sms' ? (
					<NewMessage onClick={write} />
				) : (
					tab === 'emails' && (
						<LinkButton href='/marketing/templates/email/new'>
							<Plus size={14} />
							New email
						</LinkButton>
					)
				))
			}>
			{view => (email ? <Templates view={view} tab={tab} setTab={pick} editing={editing} setEditing={setEditing} /> : <SavedMessages view={view} editing={editing} setEditing={setEditing} />)}
		</MarketingPage>
	);
}
