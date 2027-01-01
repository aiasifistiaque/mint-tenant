'use client';

import { FC, useEffect, useRef, useState } from 'react';
import { Badge, Box, Button, Flex, Menu, Portal, SegmentGroup, Text, Textarea } from '@chakra-ui/react';
import { ChevronDown, MessageSquareText, UserRound } from 'lucide-react';
import { Dialog, DialogBody, DialogCloseButton, DialogFooter, DialogHeader } from '@/components/library';
import { Dropdown } from '@/components/library/cl';
import { styles } from '@/components/library/config';
import GuideLink from '@/components/library/tenant/GuideLink';
import { useGetMarketingContactsQuery, useGetSavedMessagesQuery } from '@/components/library/store/services/marketingApi';
import type { MarketingView } from '@/components/library/store/services/marketingApi';
import { listOf, num } from '../_lib/format';
import { MAX_PARTS, Person, Stop, compose, hasAddress, hasBangla, hasTags, heavySigns, measure, plain, tagsIn } from '../_lib/sms';
import { STARTERS, blanksIn } from '../_lib/starters';
import { Note, help } from './ui';

/**
 * Writing an SMS (backend docs/marketing/EMAIL_SMS.md E6, E7): the text, the person's details dropped in, a counter of
 * words, characters and how many SMS it's sent as — the stop line and short links counted in, as the server counts —
 * and the message as it looks on a phone.
 */

const SAMPLE: Person = { name: 'Rahim Uddin', phone: '01712-345678', email: 'rahim@example.com' };

/** Someone real from their contacts, so the preview shows a true name. */
export const usePreviewPerson = (channel: 'sms' | 'email' = 'sms'): Person => {
	const { data } = useGetMarketingContactsQuery({ [channel === 'email' ? 'mail' : 'sms']: 'yes', limit: 1 });
	const c = data?.doc[0];
	return c ? { name: c.name, phone: c.phoneText, email: c.email, details: c.details } : SAMPLE;
};

/** The counter takes the longest way to stop among the countries they send to, so nobody's SMS is more than it says. */
const longest = (view: MarketingView): Stop => (['link', 'reply'] as const).find(s => view.sending.some(c => c.stop === s)) || (view.sending.length ? 'none' : 'link');

export const composed = (view: MarketingView, text: string, person: Person, stop: Stop = longest(view)) => compose({ text, stopWord: view.rules.stopWord, person, linkBase: view.linkBase, stop });

export const PhonePreview: FC<{ view: MarketingView; text: string; person: Person }> = ({ view, text, person }) => {
	const [chosen, setChosen] = useState('');
	const place = view.sending.find(c => c.code === (chosen || view.country.code)) || view.sending[0];
	const account = view.smsAccounts.find(a => a.gateway === place?.gateway);
	const sms = text.trim() ? composed(view, text, person, place?.stop) : '';
	// A Messaging Service picks the number itself.
	const sender = (account?.sender?.kind !== 'service' && account?.sender?.show) || view.business.name;
	// Only worth choosing where it looks different.
	const differ = new Set(view.sending.map(c => `${c.stop} ${c.gateway}`)).size > 1;
	return (
		<Box borderWidth='1px' borderColor='border' borderRadius='24px' p={3} bg='bg.subtle' maxW='300px' w='full' mx='auto' data-testid='phone-preview'>
			<Text fontSize='12px' fontWeight='600' textAlign='center' pb={2} mb={3} borderBottomWidth='1px' borderColor='border.muted'>
				{sender}
			</Text>
			<Box minH='180px'>
				{sms ? (
					<Box bg='bg.panel' borderWidth='1px' borderColor='border.muted' borderRadius='16px' borderBottomLeftRadius='4px' px={3} py={2} fontSize='13.5px' lineHeight='1.5' whiteSpace='pre-wrap' wordBreak='break-word'>
						{sms.replace(/xxxxxxxx/g, 'k7m2p9qa')}
					</Box>
				) : (
					<Text fontSize='13px' color='fg.muted' textAlign='center' pt={12}>
						Your message shows here as you write.
					</Text>
				)}
			</Box>
			{differ && (
				<Box mt={3}>
					<Dropdown size='xs' value={place?.code || ''} onChange={setChosen} items={view.sending.map(c => ({ value: c.code, label: `As seen in ${c.name}` }))} />
				</Box>
			)}
			{sms && hasTags(text) && (
				<Text fontSize='12px' color='fg.muted' textAlign='center' mt={3}>
					As {person.name || 'one person'} sees it
				</Text>
			)}
		</Box>
	);
};

/** "12 words · 84 characters · 1 SMS each" */
export const Counter: FC<{ view: MarketingView; text: string; person: Person }> = ({ view, text, person }) => {
	const typed = measure(text.trim());
	const size = measure(text.trim() ? composed(view, text, person) : '');
	const parts: [string, string][] = [
		[num(typed.words), typed.words === 1 ? 'word' : 'words'],
		[num(size.characters), 'characters'],
		[num(size.parts), 'SMS each'],
	];
	return (
		<Box data-testid='sms-counter'>
			<Flex gap={5} rowGap={1} wrap='wrap' align='baseline'>
				{parts.map(([n, l]) => (
					<Text key={l} fontSize='13px' color={l === 'SMS each' && size.parts > MAX_PARTS ? 'red.fg' : 'fg'}>
						<Text as='span' fontSize='16px' fontWeight='600'>
							{n}
						</Text>{' '}
						{l}
					</Text>
				))}
				{size.parts > 0 && (
					<Text fontSize='12px' color='fg.muted'>
						{num(size.left)} left before it’s {size.parts + 1} SMS
					</Text>
				)}
			</Flex>
			<Text {...help}>
				{size.unicode ? 'Bangla: an SMS holds 70 characters.' : 'An SMS holds 160 characters.'} The stop line and short links are counted in{hasTags(text) ? ', and so are the names, so some people’s may be longer' : ''}.
			</Text>
		</Box>
	);
};

/** Saved messages and ready-made ones, to start from. */
export const PickMessage: FC<{ open: boolean; onClose: () => void; onPick: (text: string) => void }> = ({ open, onClose, onPick }) => {
	const { data } = useGetSavedMessagesQuery(undefined, { skip: !open });
	const [lang, setLang] = useState<'bn' | 'en'>('bn');
	const saved = data?.doc || [];
	const item = (key: string, name: string, text: string) => (
		<Box
			key={key}
			as='button'
			textAlign='left'
			w='full'
			borderWidth='1px'
			borderColor='border'
			borderRadius='lg'
			p={3}
			_hover={{ borderColor: 'fg.muted' }}
			onClick={() => {
				onPick(text);
				onClose();
			}}>
			<Text fontSize='13px' fontWeight='600'>
				{name}
			</Text>
			<Text fontSize='13px' color='fg.muted' lineHeight='1.5'>
				{text}
			</Text>
		</Box>
	);
	return (
		<Dialog isOpen={open} onClose={onClose} size='md' forceModal>
			<DialogHeader divider icon={<MessageSquareText size={17} strokeWidth={1.75} />} description='Pick one, then change it as you like.'>
				Start from a message
			</DialogHeader>
			<DialogCloseButton />
			<DialogBody>
				<Flex direction='column' gap={5}>
					{saved.length > 0 && (
						<Flex direction='column' gap={2}>
							<Text fontSize='13px' fontWeight='600'>
								Your saved messages
							</Text>
							{saved.map(t => item(t._id, t.name, t.text))}
						</Flex>
					)}
					<Flex direction='column' gap={2}>
						<Flex justify='space-between' align='center'>
							<Text fontSize='13px' fontWeight='600'>
								Ready-made
							</Text>
							<SegmentGroup.Root size='xs' value={lang} onValueChange={e => setLang(e.value as any)}>
								<SegmentGroup.Indicator />
								<SegmentGroup.Items
									items={[
										{ value: 'bn', label: 'বাংলা' },
										{ value: 'en', label: 'English' },
									]}
								/>
							</SegmentGroup.Root>
						</Flex>
						{STARTERS.filter(s => s.lang === lang).map(s => item(`${s.lang}-${s.name}`, s.name, s.text))}
					</Flex>
				</Flex>
			</DialogBody>
			<DialogFooter>
				<Button {...(styles.MODAL_BUTTON as any)} variant='outline' onClick={onClose}>
					Cancel
				</Button>
			</DialogFooter>
		</Dialog>
	);
};

const MessageEditor: FC<{ view: MarketingView; value: string; onChange: (text: string) => void; person: Person; rows?: number; noPick?: boolean }> = ({ view, value, onChange, person, rows = 7, noPick }) => {
	const area = useRef<HTMLTextAreaElement>(null);
	const caret = useRef<number | null>(null);
	const [picking, setPicking] = useState(false);
	// After something is dropped in, the cursor goes right behind it.
	useEffect(() => {
		if (caret.current === null || !area.current) return;
		area.current.focus();
		area.current.setSelectionRange(caret.current, caret.current);
		caret.current = null;
	}, [value]);
	const insert = (what: string) => {
		const el = area.current;
		const [from, to] = el ? [el.selectionStart, el.selectionEnd] : [value.length, value.length];
		caret.current = from + what.length;
		onChange(value.slice(0, from) + what + value.slice(to));
	};
	const heavy = hasBangla(value) ? null : heavySigns(value);
	const blanks = blanksIn(value);
	const known = [...['name', 'firstName', 'phone', 'email'], ...view.details.map(d => d.key)];
	const unknown = tagsIn(value).filter(t => !known.includes(t));
	// In Bangladesh a brand name as the sender may only send Bangla.
	const brand = /[a-z]/i.test(view.smsAccounts.find(a => a.countries.includes('BD'))?.keys?.senderId?.value || '') && !!value.trim() && !hasBangla(value);
	const blocked = hasAddress(value) ? view.sending.filter(c => !c.links) : [];
	return (
		<Box>
			<Flex justify='space-between' align='center' gap={2} mb={2} wrap='wrap'>
				<Flex gap={2} wrap='wrap'>
					<Menu.Root>
						<Menu.Trigger asChild>
							<Button size='xs' px={3} variant='outline'>
								<UserRound size={13} />
								Add their name
								<ChevronDown size={13} />
							</Button>
						</Menu.Trigger>
						<Portal>
							<Menu.Positioner zIndex='popover'>
								<Menu.Content>
									<Menu.Item value='first' onClick={() => insert(`{{firstName|${hasBangla(value) ? 'প্রিয় গ্রাহক' : 'there'}}}`)}>
										First name
									</Menu.Item>
									<Menu.Item value='name' onClick={() => insert(`{{name|${hasBangla(value) ? 'প্রিয় গ্রাহক' : 'there'}}}`)}>
										Full name
									</Menu.Item>
									{view.details.map(d => (
										<Menu.Item key={d.key} value={d.key} onClick={() => insert(`{{${d.key}}}`)}>
											{d.label}
										</Menu.Item>
									))}
								</Menu.Content>
							</Menu.Positioner>
						</Portal>
					</Menu.Root>
					{!noPick && (
						<Button size='xs' px={3} variant='outline' onClick={() => setPicking(true)}>
							<MessageSquareText size={13} />
							Use a saved message
						</Button>
					)}
				</Flex>
				<GuideLink section='marketing-count' label='How SMS are counted' />
			</Flex>
			<Textarea ref={area} aria-label='Message' rows={rows} maxLength={2000} fontSize='14px' lineHeight='1.6' value={value} placeholder='Write your message here, in Bangla or English' onChange={e => onChange(e.target.value)} />
			<Box mt={3}>
				<Counter view={view} text={value} person={person} />
			</Box>
			<Flex direction='column' gap={2} mt={3}>
				{heavy && heavy.swap.length > 0 && (
					<Note
						tone='warning'
						action={
							<Button size='xs' variant='outline' onClick={() => onChange(plain(value))}>
								Use plain signs
							</Button>
						}>
						{heavy.swap.map(c => (c.trim() ? c : 'a special space')).join(' ')} {heavy.swap.length === 1 ? 'makes' : 'make'} this count like a Bangla SMS, 70 characters instead of 160. It costs more.
					</Note>
				)}
				{heavy && heavy.keep.length > 0 && (
					<Note tone='warning'>
						{heavy.keep.slice(0, 5).join(' ')} {heavy.keep.length === 1 ? 'makes' : 'make'} this count like a Bangla SMS, 70 characters instead of 160. Take {heavy.keep.length === 1 ? 'it' : 'them'} out to pay less.
					</Note>
				)}
				{blanks.length > 0 && <Note>Still to fill in: {blanks.join(' ')}</Note>}
				{unknown.length > 0 && <Note tone='error'>Your contacts have no “{unknown[0]}”. Take it out, or pick a detail from the list.</Note>}
				{brand && <Note tone='warning'>Your sender ID{view.sending.length > 1 ? ' in Bangladesh' : ''} is a brand name, and those can only send Bangla. Write the message in Bangla.</Note>}
				{blocked.length > 0 && <Note tone='warning'>Phone networks in {listOf(blocked.map(c => c.name))} block an SMS with a web address, so people there are left out. Take it out to reach them too.</Note>}
			</Flex>
			<PickMessage open={picking} onClose={() => setPicking(false)} onPick={onChange} />
		</Box>
	);
};

export default MessageEditor;
