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
import { SmsConnect, SmsTest } from './SmsAccount';
import { Choice, Note, Steps, failed, ok } from './ui';

/**
 * Widgets → Marketing → Set up (backend docs/marketing/EMAIL_SMS.md E1b, ES-02): what to send, the SMS account and its
 * test, the business, then turn it on — which puts the Marketing section in the sidebar. Every step is saved as it's
 * passed, so closing it halfway loses nothing.
 */

const STEPS = ['What you send', 'SMS account', 'Your business', 'Turn on'];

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
	const [step, setStep] = useState(0);
	const [value, setValue] = useState<BusinessValue>({ business: view.business, rules: view.rules });
	const [save, saving] = useSaveMarketingMutation();
	const [turn, turning] = useSwitchMarketingMutation();

	// Opened again: on to the first thing still missing.
	useEffect(() => {
		if (!open) return;
		setValue({ business: view.business, rules: view.rules });
		setStep(view.status === 'none' ? 0 : view.problems[0]?.step === 'sms' ? 1 : view.problems[0]?.step === 'business' ? 2 : view.sms ? 3 : 0);
	}, [open]);

	const next = async () => {
		try {
			if (step === 0) await save({ channels: { sms: true, email: false } }).unwrap();
			if (step === 2) await save({ business: { name: value.business.name, address: value.business.address, timeZone: value.business.timeZone }, rules: value.rules }).unwrap();
			setStep(step + 1);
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
	const stuck = step === 1 && !view.sms?.tested;

	return (
		<Dialog isOpen={open} onClose={onClose} size='lg' forceModal>
			<DialogHeader divider icon={<Megaphone size={17} strokeWidth={1.75} />} description='SMS campaigns, contacts and a marketing dashboard. About five minutes.'>
				Set up Marketing
			</DialogHeader>
			<DialogCloseButton />
			<DialogBody>
				<Flex justify='space-between' align='center' gap={3} mb={5} wrap='wrap'>
					<Steps steps={STEPS} step={step} />
					<GuideLink section={['marketing-setup', 'marketing-bulksmsbd', 'marketing-business', 'marketing-turn-on'][step]} />
				</Flex>

				{step === 0 && (
					<Flex direction='column' gap={2}>
						<Text fontSize='14px' fontWeight='600' mb={1}>
							What do you want to send?
						</Text>
						<Choice role='checkbox' on onPick={() => null} icon={<MessageSquareText size={18} strokeWidth={1.75} />} title='SMS' text='Text messages to your customers’ phones, now or at a time you pick.' />
						<Choice
							role='checkbox'
							on={false}
							disabled
							onPick={() => null}
							icon={<Mail size={18} strokeWidth={1.75} />}
							title={
								<Flex align='center' gap={2}>
									Email
									<Badge size='xs' variant='outline'>
										Coming
									</Badge>
								</Flex>
							}
							text='Newsletters and offers from your own email account, with a designer. You’ll be able to add it here later.'
						/>
					</Flex>
				)}

				{step === 1 && (
					<Flex direction='column' gap={6}>
						<SmsConnect view={view} />
						{view.sms && !view.sms.balance?.error && (
							<Box borderTopWidth='1px' borderColor='border.muted' pt={5}>
								<SmsTest view={view} />
							</Box>
						)}
					</Flex>
				)}

				{step === 2 && <BusinessFields value={value} onChange={setValue} />}

				{step === 3 && (
					<Box>
						<Text fontSize='14px' fontWeight='600'>
							Ready to turn on
						</Text>
						<Text fontSize='13px' color='fg.muted' mb={2}>
							Nothing is sent until you send a campaign.
						</Text>
						<Line name='You send' onEdit={() => setStep(0)}>
							SMS
						</Line>
						<Line name='Through' onEdit={() => setStep(1)}>
							{view.sms ? `${view.sms.name}, from ${view.sms.keys?.senderId?.value || 'your sender ID'}` : 'Not connected yet'}
							{view.sms?.balance?.amount !== null && view.sms?.balance?.amount !== undefined ? `. Balance ${money(view.sms.balance.amount, view.sms.currency)}` : ''}
						</Line>
						<Line name='Your business' onEdit={() => setStep(2)}>
							{view.business.name}
						</Line>
						<Line name='Sending hours' onEdit={() => setStep(2)}>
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
					<Button {...(styles.MODAL_BUTTON as any)} variant='outline' onClick={() => setStep(step - 1)}>
						Back
					</Button>
				)}
				{step < 3 ? (
					<Button {...(styles.MODAL_BUTTON as any)} loading={saving.isLoading} disabled={stuck} title={stuck ? 'Send yourself a test SMS first' : undefined} onClick={next}>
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
