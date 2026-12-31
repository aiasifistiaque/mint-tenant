'use client';

import { FC, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Badge, Box, Button, Flex, Text } from '@chakra-ui/react';
import { Mail, Megaphone, MessageSquareText } from 'lucide-react';
import { Dialog, DialogBody, DialogCloseButton, DialogFooter, DialogHeader } from '@/components/library';
import { styles } from '@/components/library/config';
import { projectHref } from '@/components/library/config/lib/constants/panel';
import GuideLink from '@/components/library/tenant/GuideLink';
import { useSaveMarketingMutation, useSwitchMarketingMutation } from '@/components/library/store/services/marketingApi';
import type { MarketingView } from '@/components/library/store/services/marketingApi';
import { hour, money } from '../_lib/format';
import { BusinessFields, BusinessValue } from './Business';
import MailAccount from './MailAccount';
import { SmsConnect, SmsTest } from './SmsAccount';
import { Choice, Note, Steps, failed, ok } from './ui';

/**
 * Widgets → Marketing → Set up (backend docs/marketing/EMAIL_SMS.md E1b, ES-02, ES-10): what to send, the SMS account
 * and the email account with their tests, the business, then turn it on — which puts the Marketing section in the
 * sidebar. The steps of a channel not chosen are left out. Every step is saved as it's passed, so closing it halfway
 * loses nothing.
 */

type StepId = 'what' | 'sms' | 'email' | 'business' | 'on';
const STEP: Record<StepId, { name: string; guide: string }> = {
	what: { name: 'What you send', guide: 'marketing-setup' },
	sms: { name: 'SMS account', guide: 'marketing-bulksmsbd' },
	email: { name: 'Email account', guide: 'marketing-email-account' },
	business: { name: 'Your business', guide: 'marketing-business' },
	on: { name: 'Turn on', guide: 'marketing-turn-on' },
};

const Line: FC<{ name: string; children: React.ReactNode; onEdit: () => void }> = ({ name, children, onEdit }) => (
	<Flex justify='space-between' gap={4} py={3} borderBottomWidth='1px' borderColor='border.muted' align='flex-start'>
		<Box minW={0}>
			<Text fontSize='12px' color='fg.muted'>
				{name}
			</Text>
			<Text as='div' fontSize='13.5px'>
				{children}
			</Text>
		</Box>
		<Button size='xs' variant='ghost' onClick={onEdit}>
			Change
		</Button>
	</Flex>
);

const SetupWizard: FC<{ open: boolean; onClose: () => void; view: MarketingView }> = ({ open, onClose, view }) => {
	const router = useRouter();
	const [id, setId] = useState<StepId>('what');
	const [channels, setChannels] = useState(view.channels);
	const [value, setValue] = useState<BusinessValue>({ business: view.business, rules: view.rules });
	const [save, saving] = useSaveMarketingMutation();
	const [turn, turning] = useSwitchMarketingMutation();

	// Opened again: on to the first thing still missing.
	useEffect(() => {
		if (!open) return;
		setValue({ business: view.business, rules: view.rules });
		setChannels(view.channels);
		setId(view.status === 'none' ? 'what' : view.problems[0]?.step || (view.sms || view.mail ? 'on' : 'what'));
	}, [open]);

	const steps: StepId[] = ['what', ...(channels.sms ? ['sms' as const] : []), ...(channels.email ? ['email' as const] : []), 'business', 'on'];
	const step = Math.max(0, steps.indexOf(id));
	const sends = [channels.sms && 'SMS', channels.email && 'Email'].filter(Boolean).join(' and ');

	const next = async () => {
		try {
			if (id === 'what') await save({ channels }).unwrap();
			if (id === 'business') await save({ business: { name: value.business.name, address: value.business.address, timeZone: value.business.timeZone }, rules: value.rules }).unwrap();
			setId(steps[step + 1]);
		} catch (e) {
			failed(e);
		}
	};
	const finish = async () => {
		try {
			await turn('on').unwrap();
			ok('Marketing is on', 'It’s in the sidebar now, under Marketing.');
			onClose();
			router.push(projectHref('/marketing'));
		} catch (e) {
			failed(e);
		}
	};
	const stuck = id === 'what' && !sends ? 'Choose what you want to send' : id === 'sms' && !view.sms?.tested ? 'Send yourself a test SMS first' : id === 'email' && !view.mail?.tested ? (view.mail ? 'Send yourself a test email first' : 'Choose an email account first') : '';

	return (
		<Dialog isOpen={open} onClose={onClose} size='lg' forceModal>
			<DialogHeader divider icon={<Megaphone size={17} strokeWidth={1.75} />} description={`${view.emailReady ? 'SMS and email' : 'SMS'} campaigns, contacts and a marketing dashboard. About five minutes.`}>
				Set up Marketing
			</DialogHeader>
			<DialogCloseButton />
			<DialogBody>
				<Flex justify='space-between' align='center' gap={3} mb={5} wrap='wrap'>
					<Steps steps={steps.map(s => STEP[s].name)} step={step} />
					<GuideLink section={STEP[id].guide} />
				</Flex>

				{id === 'what' && (
					<Flex direction='column' gap={2}>
						<Text fontSize='14px' fontWeight='600' mb={1}>
							What do you want to send?
						</Text>
						<Choice role='checkbox' on={channels.sms} onPick={() => view.emailReady && setChannels({ ...channels, sms: !channels.sms })} icon={<MessageSquareText size={18} strokeWidth={1.75} />} title='SMS' text='Text messages to your customers’ phones, now or at a time you pick.' />
						<Choice
							role='checkbox'
							on={channels.email}
							disabled={!view.emailReady}
							onPick={() => setChannels({ ...channels, email: !channels.email })}
							icon={<Mail size={18} strokeWidth={1.75} />}
							title={
								<Flex align='center' gap={2}>
									Email
									{!view.emailReady && (
										<Badge size='xs' variant='outline'>
											Coming
										</Badge>
									)}
								</Flex>
							}
							text={`Newsletters and offers from your own email account, with a designer.${view.emailReady ? '' : ' You’ll be able to add it here later.'}`}
						/>
					</Flex>
				)}

				{id === 'sms' && (
					<Flex direction='column' gap={6}>
						<SmsConnect view={view} />
						{view.sms && !view.sms.balance?.error && (
							<Box borderTopWidth='1px' borderColor='border.muted' pt={5}>
								<SmsTest view={view} />
							</Box>
						)}
					</Flex>
				)}

				{id === 'email' && <MailAccount view={view} />}

				{id === 'business' && <BusinessFields value={value} onChange={setValue} />}

				{id === 'on' && (
					<Box>
						<Text fontSize='14px' fontWeight='600'>
							Ready to turn on
						</Text>
						<Text fontSize='13px' color='fg.muted' mb={2}>
							Nothing is sent until you send a campaign.
						</Text>
						<Line name='You send' onEdit={() => setId('what')}>
							{sends}
						</Line>
						{channels.sms && (
							<Line name='SMS go through' onEdit={() => setId('sms')}>
								{view.sms ? `${view.sms.name}, from ${view.sms.keys?.senderId?.value || 'your sender ID'}` : 'Not connected yet'}
								{view.sms?.balance?.amount !== null && view.sms?.balance?.amount !== undefined ? `. Balance ${money(view.sms.balance.amount, view.sms.currency)}` : ''}
							</Line>
						)}
						{channels.email && (
							<Line name='Emails come from' onEdit={() => setId('email')}>
								{view.mail ? `${view.mail.fromName || view.business.name}, ${view.mail.email}` : 'Not chosen yet'}
							</Line>
						)}
						<Line name='Your business' onEdit={() => setId('business')}>
							{view.business.name}
						</Line>
						<Line name='Sending hours' onEdit={() => setId('business')}>
							{hour(view.rules.from)} to {view.rules.to === 24 ? 'midnight' : hour(view.rules.to)}, {view.business.timeZone.replace(/_/g, ' ')} time
						</Line>
						{view.contacts > 0 && (
							<Box mt={4}>
								<Note>Your {view.contacts.toLocaleString()} contacts from before are still here.</Note>
							</Box>
						)}
						{view.problems.length > 0 && (
							<Box mt={4}>
								<Note tone='warning'>{view.problems.map(p => p.text).join('. ')}.</Note>
							</Box>
						)}
					</Box>
				)}
			</DialogBody>
			<DialogFooter>
				{step > 0 && (
					<Button {...(styles.MODAL_BUTTON as any)} variant='outline' onClick={() => setId(steps[step - 1])}>
						Back
					</Button>
				)}
				{id !== 'on' ? (
					<Button {...(styles.MODAL_BUTTON as any)} loading={saving.isLoading} disabled={!!stuck} title={stuck || undefined} onClick={next}>
						Next
					</Button>
				) : (
					<Button {...(styles.MODAL_BUTTON as any)} loading={turning.isLoading} disabled={view.problems.length > 0} onClick={finish}>
						Turn on Marketing
					</Button>
				)}
			</DialogFooter>
		</Dialog>
	);
};

export default SetupWizard;
