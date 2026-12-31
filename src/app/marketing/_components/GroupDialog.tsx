'use client';

import { FC, useEffect, useRef, useState } from 'react';
import { Box, Button, Flex, IconButton, Input, Text } from '@chakra-ui/react';
import { Plus, UsersRound, X } from 'lucide-react';
import { Dialog, DialogBody, DialogCloseButton, DialogFooter, DialogHeader, DiscardButton } from '@/components/library';
import { styles } from '@/components/library/config';
import { Dropdown } from '@/components/library/cl';
import GuideLink from '@/components/library/tenant/GuideLink';
import { useGetMarketingGroupsQuery, useLookMarketingGroupMutation, useSaveMarketingGroupMutation } from '@/components/library/store/services/marketingApi';
import type { MarketingContact, MarketingGroup, MarketingRule, MarketingView } from '@/components/library/store/services/marketingApi';
import { errorText, num, people } from '../_lib/format';
import { Choice, Note, label, ok } from './ui';

/** A group by hand, or one that fills itself from rules (backend docs/marketing/EMAIL_SMS.md E3, ES-09), with who's in it as the rules are written. */

const TEXT = [
	{ value: 'is', label: 'is' },
	{ value: 'isnt', label: 'isn’t' },
	{ value: 'has', label: 'has in it' },
	{ value: 'filled', label: 'is filled in' },
	{ value: 'empty', label: 'is empty' },
];
const NUMBER = [
	{ value: 'more', label: 'is more than' },
	{ value: 'less', label: 'is less than' },
];
const DAYS = [
	{ value: 'within', label: 'in the last … days' },
	{ value: 'older', label: 'more than … days ago' },
];
const DATES = ['added', 'lastSms', 'lastMail', 'opened', 'clicked'];
const CHOICES: Record<string, { value: string; label: string }[]> = {
	sms: [
		{ value: 'yes', label: 'Gets SMS' },
		{ value: 'off', label: 'Stopped' },
		{ value: 'none', label: 'Hasn’t agreed' },
	],
	mail: [
		{ value: 'yes', label: 'Gets email' },
		{ value: 'off', label: 'Unsubscribed' },
		{ value: 'none', label: 'Hasn’t agreed' },
		{ value: 'bounced', label: 'Wrong address' },
	],
	source: [
		{ value: 'typed', label: 'Added by hand' },
		{ value: 'import', label: 'Imported' },
		{ value: 'page', label: 'From a page here' },
		{ value: 'form', label: 'The sign-up form' },
		{ value: 'api', label: 'Your own server' },
	],
};
const needsValue = (r: MarketingRule) => !['filled', 'empty'].includes(r.op);

const opsOf = (field: string) => {
	if (field === 'group') return [{ value: 'is', label: 'is in' }, { value: 'isnt', label: 'isn’t in' }];
	if (CHOICES[field]) return TEXT.slice(0, 2);
	if (DATES.includes(field)) return [...DAYS, { value: 'empty', label: 'never' }].filter(o => field !== 'added' || o.value !== 'empty');
	return field.startsWith('details.') ? [...TEXT, ...NUMBER, ...DAYS] : TEXT;
};

const GroupDialog: FC<{ open: boolean; onClose: () => void; view: MarketingView; group?: MarketingGroup | null }> = ({ open, onClose, view, group }) => {
	const [name, setName] = useState('');
	const [kind, setKind] = useState<'hand' | 'auto'>('hand');
	const [match, setMatch] = useState<'all' | 'any'>('all');
	const [rules, setRules] = useState<MarketingRule[]>([]);
	const [error, setError] = useState('');
	const [found, setFound] = useState<{ people: number; sms: number; mail: number; some: MarketingContact[] } | null>(null);
	const { data: groups } = useGetMarketingGroupsQuery();
	const [look, looking] = useLookMarketingGroupMutation();
	const [save, saving] = useSaveMarketingGroupMutation();
	const turn = useRef(0);
	const hand = (groups?.doc || []).filter(g => g.kind === 'hand' && g._id !== group?._id);
	const uses = (channel: 'sms' | 'email', field: string) => view.channels[channel] || rules.some(r => r.field === field);
	const fields = [
		...view.details.map(d => ({ value: `details.${d.key}`, label: d.label })),
		{ value: 'name', label: 'Name' },
		{ value: 'email', label: 'Email' },
		{ value: 'phone', label: 'Phone number' },
		{ value: 'added', label: 'Added' },
		// What a channel they don't use would ask, only where a rule has it already.
		...(uses('sms', 'lastSms') ? [{ value: 'lastSms', label: 'Last SMS' }] : []),
		...(uses('email', 'lastMail') ? [{ value: 'lastMail', label: 'Last email' }] : []),
		...(uses('email', 'opened') ? [{ value: 'opened', label: 'Opened an email' }] : []),
		{ value: 'clicked', label: 'Opened a link' },
		...(uses('sms', 'sms') ? [{ value: 'sms', label: view.channels.email ? 'Can get SMS' : 'SMS' }] : []),
		...(uses('email', 'mail') ? [{ value: 'mail', label: 'Can get email' }] : []),
		{ value: 'source', label: 'Came from' },
		...(hand.length ? [{ value: 'group', label: 'Group' }] : []),
	];

	useEffect(() => {
		if (!open) return;
		setName(group?.name || '');
		setKind(group?.kind || 'hand');
		setMatch(group?.match || 'all');
		setRules(group?.rules.length ? group.rules : [{ field: fields[0].value, op: 'is', value: '' }]);
		setError('');
		setFound(null);
	}, [open]);

	const complete = rules.length > 0 && rules.every(r => !needsValue(r) || String(r.value ?? '').trim() !== '');
	// Who they'd be, a moment after the last change.
	useEffect(() => {
		const mine = ++turn.current;
		if (!open || kind !== 'auto' || !complete) {
			setFound(null);
			return;
		}
		const t = setTimeout(async () => {
			try {
				const r = await look({ match, rules }).unwrap();
				if (mine === turn.current) {
					setFound(r);
					setError('');
				}
			} catch (e) {
				if (mine === turn.current) setError(errorText(e));
			}
		}, 500);
		return () => clearTimeout(t);
	}, [open, kind, match, rules]);

	const setRule = (i: number, patch: Partial<MarketingRule>) => setRules(list => list.map((r, n) => (n === i ? { ...r, ...patch } : r)));
	const setField = (i: number, field: string) => {
		const ops = opsOf(field);
		setRule(i, { field, op: ops.some(o => o.value === rules[i].op) ? rules[i].op : ops[0].value, value: '' });
	};
	const submit = async () => {
		setError('');
		try {
			await save({ id: group?._id, body: { name, kind, ...(kind === 'auto' && { match, rules: rules.map(r => (needsValue(r) ? r : { field: r.field, op: r.op })) }) } }).unwrap();
			ok(group ? 'Group saved' : 'Group made');
			onClose();
		} catch (e) {
			setError(errorText(e));
		}
	};

	return (
		<Dialog isOpen={open} onClose={onClose} size={kind === 'auto' ? 'lg' : 'md'} forceModal>
			<DialogHeader divider icon={<UsersRound size={17} strokeWidth={1.75} />} description='A group is who a campaign goes to. Someone can be in as many as you like.'>
				{group ? 'Edit group' : 'New group'}
			</DialogHeader>
			<DialogCloseButton />
			<DialogBody>
				<Flex direction='column' gap={5}>
					<Box>
						<Flex justify='space-between' align='center' mb={1.5}>
							<Text as='label' {...label} mb={0} {...({ htmlFor: 'g-name' } as any)}>
								Name
							</Text>
							<GuideLink section={kind === 'auto' ? 'marketing-auto-groups' : 'marketing-groups'} />
						</Flex>
						<Input id='g-name' size='sm' value={name} maxLength={80} placeholder='Regular customers' onChange={e => setName(e.target.value)} />
					</Box>
					{!group && (
						<Flex direction='column' gap={2} role='radiogroup'>
							<Choice on={kind === 'hand'} onPick={() => setKind('hand')} title='I’ll put people in it' text='You choose who’s in it, from Contacts or when you import a list.' />
							<Choice on={kind === 'auto'} onPick={() => setKind('auto')} title='It fills itself' text='You write rules, like “City is Dhaka”. Whoever fits is in it, today and later.' />
						</Flex>
					)}
					{kind === 'auto' && (
						<Box>
							<Flex align='center' gap={2} mb={3} fontSize='13px' wrap='wrap'>
								<Text>People who fit</Text>
								<Box w='150px'>
									<Dropdown
										size='sm'
										searchable={false}
										value={match}
										onChange={v => setMatch(v as any)}
										items={[
											{ value: 'all', label: 'every rule' },
											{ value: 'any', label: 'any one rule' },
										]}
									/>
								</Box>
							</Flex>
							<Flex direction='column' gap={2}>
								{rules.map((r, i) => {
									const days = ['within', 'older'].includes(r.op);
									const choices = r.field === 'group' ? hand.map(g => ({ value: g._id, label: g.name })) : CHOICES[r.field];
									return (
										<Flex key={i} gap={2} align='center' wrap={{ base: 'wrap', md: 'nowrap' }} borderWidth={{ base: '1px', md: 0 }} borderColor='border' borderRadius='md' p={{ base: 2, md: 0 }}>
											<Box flex={{ base: '1 1 100%', md: '1' }} minW={0}>
												<Dropdown size='sm' value={r.field} onChange={v => setField(i, v)} items={fields} />
											</Box>
											<Box flex={{ base: '1 1 45%', md: '1' }} minW={0}>
												<Dropdown size='sm' searchable={false} value={r.op} onChange={op => setRule(i, { op })} items={opsOf(r.field)} />
											</Box>
											<Box flex={{ base: '1 1 45%', md: '1' }} minW={0}>
												{needsValue(r) &&
													(choices ? (
														<Dropdown size='sm' value={String(r.value ?? '')} placeholder='Choose' onChange={value => setRule(i, { value })} items={choices} />
													) : (
														<Input
															size='sm'
															aria-label={days ? 'How many days' : 'Compared with'}
															inputMode={days || ['more', 'less'].includes(r.op) ? 'decimal' : undefined}
															value={String(r.value ?? '')}
															placeholder={days ? 'Days' : ''}
															onChange={e => setRule(i, { value: days ? e.target.value.replace(/\D/g, '') : e.target.value })}
														/>
													))}
											</Box>
											<IconButton size='xs' variant='ghost' aria-label='Remove this rule' disabled={rules.length === 1} onClick={() => setRules(list => list.filter((_, n) => n !== i))}>
												<X size={14} />
											</IconButton>
										</Flex>
									);
								})}
							</Flex>
							<Button size='xs' px={3} mt={3} variant='outline' disabled={rules.length >= 10} onClick={() => setRules(list => [...list, { field: fields[0].value, op: 'is', value: '' }])}>
								<Plus size={13} />
								Add a rule
							</Button>
							{complete && (found || looking.isLoading) && (
								<Box mt={4} opacity={looking.isLoading ? 0.6 : 1} data-testid='group-look'>
									<Text fontSize='13px' fontWeight='600'>
										{found ? `${people(found.people)} fit${found.people === 1 ? 's' : ''}` : 'Looking…'}
									</Text>
									{found && found.people > 0 && (
										<Text fontSize='12px' color='fg.muted'>
											{[view.channels.sms && `${num(found.sms)} can get SMS`, view.channels.email && `${num(found.mail)} can get email`].filter(Boolean).join(', ')}. For example {found.some.slice(0, 5).map(c => c.name || c.phoneText || c.email).join(', ')}.
										</Text>
									)}
								</Box>
							)}
						</Box>
					)}
					{error && <Note tone='error'>{error}</Note>}
				</Flex>
			</DialogBody>
			<DialogFooter>
				<DiscardButton onClick={onClose}>Cancel</DiscardButton>
				<Button {...(styles.MODAL_BUTTON as any)} loading={saving.isLoading} disabled={!name.trim() || (kind === 'auto' && !complete)} onClick={submit}>
					{group ? 'Save' : 'Make group'}
				</Button>
			</DialogFooter>
		</Dialog>
	);
};

export default GroupDialog;
