'use client';

import { FC, useEffect, useState } from 'react';
import { Badge, Button, Flex, Text } from '@chakra-ui/react';
import { Megaphone } from 'lucide-react';
import { Panel } from '@/components/library/cl';
import GuideLink from '@/components/library/tenant/GuideLink';
import { useGetMarketingQuery, useSwitchMarketingMutation } from '@/components/library/store/services/marketingApi';
import SetupWizard from '@/app/marketing/_components/SetupWizard';
import TurnOff, { OffAction } from '@/app/marketing/_components/TurnOff';
import { LinkButton, failed, ok } from '@/app/marketing/_components/ui';
import { plural } from '@/app/marketing/_lib/format';

/**
 * Marketing on the Widgets screen (backend docs/marketing/EMAIL_SMS.md E1, ES-02): the one widget that's for the team,
 * not the website. Set up here; once it's on, its own section is in the sidebar. Not part of the public widgets
 * catalogue (mint.js knows nothing of it).
 */
const MarketingCard: FC<{ open?: boolean; onOpened?: () => void }> = ({ open, onOpened }) => {
	const { data: view } = useGetMarketingQuery();
	const [turn, turning] = useSwitchMarketingMutation();
	const [setup, setSetup] = useState(false);
	const [off, setOff] = useState<OffAction | null>(null);

	// Asked for from the picker, or /widgets?setup=marketing.
	useEffect(() => {
		if (!open || !view) return;
		if (view.can.setup && view.status !== 'on') setSetup(true);
		onOpened?.();
	}, [open, !!view]);

	// A server without it yet, or someone who can't set it up.
	if (!view?.can?.setup) return null;
	const { status } = view;
	const turnOn = async () => {
		try {
			await turn('on').unwrap();
			ok('Marketing is on', 'Paused campaigns wait for you to carry them on.');
		} catch (e) {
			failed(e);
		}
	};
	return (
		<>
			<Panel
				data-testid='marketing-widget'
				title={
					<Flex align='center' gap={2}>
						<Megaphone size={15} strokeWidth={1.75} />
						Marketing
						{status !== 'none' && (
							<Badge size='xs' variant='outline' colorPalette={status === 'on' ? 'green' : status === 'setup' ? 'orange' : 'gray'}>
								{status === 'on' ? 'On' : status === 'setup' ? 'Not finished' : 'Off'}
							</Badge>
						)}
					</Flex>
				}
				subtitle='For your team, not your website'
				actions={
					<Flex align='center' gap={2} wrap='wrap'>
						<GuideLink section='marketing' />
						{status === 'on' && (
							<>
								<LinkButton href='/marketing' size='xs'>
									Open
								</LinkButton>
								<LinkButton href='/marketing/settings' size='xs' variant='outline'>
									Settings
								</LinkButton>
								<Button size='xs' variant='ghost' onClick={() => setOff('off')}>
									Turn off
								</Button>
							</>
						)}
						{status === 'off' && (
							<Button size='xs' px={3} loading={turning.isLoading} onClick={turnOn}>
								Turn on
							</Button>
						)}
						{(status === 'none' || status === 'setup') && (
							<Button size='xs' px={3} onClick={() => setSetup(true)}>
								{status === 'setup' ? 'Carry on' : 'Set up'}
							</Button>
						)}
						{status !== 'none' && (
							<Button size='xs' variant='ghost' colorPalette='red' onClick={() => setOff('remove')}>
								Remove
							</Button>
						)}
					</Flex>
				}>
				<Text fontSize='13px' color='fg.muted' lineHeight='1.6'>
					{status === 'on'
						? [`${plural(view.contacts, 'contact')}.`, view.channels.sms && `SMS go out through ${view.sms?.name || 'your gateway'}.`, view.channels.email && `Emails come from ${view.mail?.email || 'your email account'}.`, !view.emailReady && 'Email is coming.'].filter(Boolean).join(' ')
						: status === 'off'
							? 'Everything is kept. Turn it on and the Marketing section is back in the sidebar.'
							: `Send ${view.emailReady ? 'SMS and emails' : 'SMS'} to your customers, now or at a time you pick. Keep contacts in groups, see everything on a calendar, and see who opened your links.${view.emailReady ? '' : ' Email is coming.'}`}
				</Text>
				{status === 'none' && view.contacts > 0 && (
					<Flex mt={3} gap={3} align='center' wrap='wrap'>
						<Text fontSize='13px'>{plural(view.contacts, 'contact')} from before are kept.</Text>
						<Button size='xs' variant='ghost' colorPalette='red' onClick={() => setOff('delete')}>
							Delete all marketing data
						</Button>
					</Flex>
				)}
			</Panel>
			<SetupWizard open={setup} onClose={() => setSetup(false)} view={view} />
			<TurnOff action={off} onClose={() => setOff(null)} />
		</>
	);
};

export default MarketingCard;
