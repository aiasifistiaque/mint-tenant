'use client';

import { FC, useEffect, useState } from 'react';
import { Box, Button, Checkbox, Flex, Grid, Input, Text } from '@chakra-ui/react';
import { ContactRound } from 'lucide-react';
import { Dialog, DialogBody, DialogCloseButton, DialogFooter, DialogHeader, DiscardButton } from '@/components/library';
import { styles } from '@/components/library/config';
import { Dropdown } from '@/components/library/cl';
import GuideLink from '@/components/library/tenant/GuideLink';
import { useSaveMarketingContactMutation } from '@/components/library/store/services/marketingApi';
import type { Consent, MailConsent, MarketingContact, MarketingView } from '@/components/library/store/services/marketingApi';
import { errorText } from '../_lib/format';
import GroupPicker from './GroupPicker';
import { Note, help, label, ok } from './ui';

const AGREED = [
	{ value: 'yes', label: 'Yes, they agreed' },
	{ value: 'none', label: 'They haven’t agreed yet' },
	{ value: 'off', label: 'No, they asked to stop' },
];

/** Add a contact, or change one. Someone who stopped is only switched back on when they asked for it (E9). */
const ContactDialog: FC<{ open: boolean; onClose: () => void; view: MarketingView; contact?: MarketingContact | null }> = ({ open, onClose, view, contact }) => {
	const [v, setV] = useState({ name: '', phone: '', email: '', details: {} as Record<string, string>, groups: [] as string[], sms: 'yes' as Consent['can'], mail: 'yes' as MailConsent['can'] });
	const [asked, setAsked] = useState(false);
	const [wasOff, setWasOff] = useState('');
	const [error, setError] = useState('');
	const [save, saving] = useSaveMarketingContactMutation();
	useEffect(() => {
		if (!open) return;
		setV({
			name: contact?.name || '',
			phone: contact?.phoneText || '',
			email: contact?.email || '',
			details: Object.fromEntries(Object.entries(contact?.details || {}).map(([k, x]) => [k, String(x)])),
			groups: contact?.groups || [],
			sms: contact?.sms.can || 'yes',
			mail: contact?.mail.can || 'yes',
		});
		setAsked(false);
		setWasOff('');
		setError('');
	}, [open]);
	const set = (patch: Partial<typeof v>) => setV(x => ({ ...x, ...patch }));
	const { sms, email } = view.channels;
	/** The address that didn't exist is another one now. */
	const moved = contact?.mail.can === 'bounced' && v.email.trim().toLowerCase() !== contact.email;
	const back = (sms && contact?.sms.can === 'off' && v.sms !== 'off') || (email && contact?.mail.can === 'off' && v.mail !== 'off') || !!wasOff;
	const submit = async () => {
		setError('');
		try {
			await save({ id: contact?._id, body: { ...v, sms: sms ? v.sms : undefined, mail: email ? (moved && v.mail === 'bounced' ? 'yes' : v.mail) : undefined, ...(back && asked && { confirmed: true }) } }).unwrap();
			ok(contact ? 'Contact saved' : 'Contact added');
			onClose();
		} catch (e: any) {
			if (e?.data?.code === 'was_off' && !contact) setWasOff(e.data.message);
			else setError(errorText(e));
		}
	};
	return (
		<Dialog isOpen={open} onClose={onClose} size='md' forceModal>
			<DialogHeader divider icon={<ContactRound size={17} strokeWidth={1.75} />} description='A phone number or an email address is enough.'>
				{contact ? 'Edit contact' : 'Add a contact'}
			</DialogHeader>
			<DialogCloseButton />
			<DialogBody>
				<form
					id='contact-form'
					onSubmit={e => {
						e.preventDefault();
						submit();
					}}>
					<Flex direction='column' gap={4}>
						<Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap={4}>
							{(
								[
									['name', 'Name', 'Rahim Uddin', 'text'],
									['phone', 'Mobile number', view.country.code === 'BD' ? '01712 345678' : `${view.country.dialCode} …`, 'tel'],
									['email', 'Email', 'Optional', 'text'],
								] as const
							).map(([k, l, placeholder, type]) => (
								<Box key={k}>
									<Text as='label' {...label} display='block' {...({ htmlFor: `c-${k}` } as any)}>
										{l}
									</Text>
									<Input id={`c-${k}`} size='sm' type={type} autoComplete='off' value={v[k]} placeholder={placeholder} onChange={e => set({ [k]: e.target.value } as any)} />
								</Box>
							))}
							{view.details.map(d => (
								<Box key={d.key}>
									<Text as='label' {...label} display='block' {...({ htmlFor: `c-d-${d.key}` } as any)}>
										{d.label}
									</Text>
									<Input id={`c-d-${d.key}`} size='sm' value={v.details[d.key] || ''} onChange={e => set({ details: { ...v.details, [d.key]: e.target.value } })} />
								</Box>
							))}
						</Grid>
						<Box>
							<Text {...label}>Groups</Text>
							<GroupPicker value={v.groups} onChange={groups => set({ groups })} handOnly canAdd />
						</Box>
						<Grid templateColumns={{ base: '1fr', md: sms && email ? '1fr 1fr' : '1fr' }} gap={4}>
							{sms && (
								<Box>
									<Flex justify='space-between' align='center' mb={1.5}>
										<Text {...label} mb={0}>
											Can they get SMS from you?
										</Text>
										{!email && <GuideLink section='marketing-consent' />}
									</Flex>
									<Dropdown size='sm' value={v.sms} onChange={to => set({ sms: to as Consent['can'] })} items={AGREED} />
									{v.sms !== 'yes' && <Text {...help}>No SMS campaign goes to them.</Text>}
								</Box>
							)}
							{email && (
								<Box>
									<Flex justify='space-between' align='center' mb={1.5}>
										<Text {...label} mb={0}>
											{sms ? 'And emails?' : 'Can they get emails from you?'}
										</Text>
										<GuideLink section='marketing-consent' />
									</Flex>
									<Dropdown size='sm' value={moved && v.mail === 'bounced' ? 'yes' : v.mail} onChange={to => set({ mail: to as MailConsent['can'] })} items={contact?.mail.can === 'bounced' && !moved ? [{ value: 'bounced', label: 'No, the address doesn’t exist' }, ...AGREED.slice(1)] : AGREED} />
									{v.mail === 'bounced' && !moved ? <Text {...help}>Correct the address above and they get email again.</Text> : v.mail !== 'yes' && !moved && <Text {...help}>No email campaign goes to them.</Text>}
								</Box>
							)}
						</Grid>
						{back && (
							<Note tone='warning'>
								{wasOff || 'They stopped your messages.'}
								<Checkbox.Root size='sm' mt={2} display='flex' checked={asked} onCheckedChange={e => setAsked(!!e.checked)}>
									<Checkbox.HiddenInput />
									<Checkbox.Control />
									<Checkbox.Label fontSize='13px'>They asked me to switch them back on</Checkbox.Label>
								</Checkbox.Root>
							</Note>
						)}
						{error && <Note tone='error'>{error}</Note>}
					</Flex>
				</form>
			</DialogBody>
			<DialogFooter>
				<DiscardButton onClick={onClose}>Cancel</DiscardButton>
				<Button {...(styles.MODAL_BUTTON as any)} type='submit' form='contact-form' loading={saving.isLoading} disabled={(!v.phone.trim() && !v.email.trim()) || (back && !asked)}>
					{contact ? 'Save' : 'Add contact'}
				</Button>
			</DialogFooter>
		</Dialog>
	);
};

export default ContactDialog;
