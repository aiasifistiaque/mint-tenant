'use client';

import { FC, useState } from 'react';
import { Box, Button, Checkbox, Flex, Grid, Input, Link, Text, Textarea } from '@chakra-ui/react';
import { Plus, Trash2 } from 'lucide-react';
import { Dropdown } from '@/components/library/cl';
import GuideLink from '@/components/library/tenant/GuideLink';
import { useCountries } from '@/components/library/tenant/CountrySelect';
import { useConfirmMarketingSmsMutation } from '@/components/library/store/services/marketingApi';
import type { OwnSmsPart, OwnSmsRole, SmsAccount } from '@/components/library/store/services/marketingApi';
import { errorText } from '../_lib/format';
import { newPart, numberWays, readExample, type OwnDraft } from '../_lib/ownSms';
import { Choice, Note, Reveal, help, label } from './ui';

/**
 * An SMS company that isn't on the list (backend docs/marketing/EMAIL_SMS.md §22, ES-16): its address and fields, copied
 * from its API page or read out of the example there; and, after the test, which part of its answer shows that it worked.
 */

export const OWN = 'own';
export const isOwn = (gateway: string) => gateway === OWN || gateway.startsWith('own-');

const ROLES: { value: OwnSmsRole; label: string }[] = [
	{ value: 'to', label: 'Their number' },
	{ value: 'text', label: 'The message' },
	{ value: 'sender', label: 'Sender ID' },
	{ value: 'key', label: 'Secret key' },
	{ value: 'fixed', label: 'Fixed value' },
	{ value: 'letters', label: 'By letters' },
	{ value: 'id', label: 'New code' },
];
const FILLED: Partial<Record<OwnSmsRole, string>> = { to: 'Filled in for each person', text: 'Filled in with your message', id: 'Made for each SMS' };
const WAYS = [
	{ value: 'GET', label: 'In the address (GET)' },
	{ value: 'form', label: 'As a form (POST)' },
	{ value: 'json', label: 'As JSON (POST)' },
];
const EXAMPLE = 'https://api.example.com/sendsms?api_key=YOUR_KEY&to=8801712345678&msg=Hello';

const Value: FC<{ p: OwnSmsPart; n: number; json: boolean; onChange: (p: Partial<OwnSmsPart>) => void }> = ({ p, n, json, onChange }) => {
	const name = p.name || `field ${n}`;
	if (FILLED[p.role])
		return (
			<Text fontSize='12px' color='fg.muted' py={2}>
				{FILLED[p.role]}
			</Text>
		);
	if (p.role === 'letters')
		return (
			<Flex gap={2}>
				<Input size='sm' aria-label={`${name}, for English`} placeholder='English: text' value={p.value} onChange={e => onChange({ value: e.target.value })} />
				<Input size='sm' aria-label={`${name}, for other letters`} placeholder='Others: unicode' value={p.other || ''} onChange={e => onChange({ other: e.target.value })} />
			</Flex>
		);
	const header = p.in === 'header' && /^authorization$/i.test(p.name);
	return (
		<Box>
			<Input
				size='sm'
				type={p.role === 'key' ? 'password' : 'text'}
				autoComplete='off'
				aria-label={`What goes in ${name}`}
				placeholder={p.role === 'key' ? (p.set ? 'Saved. Paste to change' : header ? 'Bearer, a space, then your key' : 'Paste it here') : p.role === 'sender' ? 'The one they gave you' : 'Copy it from their page'}
				value={p.value}
				onChange={e => onChange({ value: e.target.value })}
			/>
			{json && p.role === 'fixed' && /^(true|false|-?\d+(\.\d+)?)$/.test(p.value.trim()) && (
				<Checkbox.Root size='xs' mt={1.5} checked={!!p.raw} onCheckedChange={e => onChange({ raw: e.checked === true })}>
					<Checkbox.HiddenInput />
					<Checkbox.Control />
					<Checkbox.Label fontSize='12px' color='fg.muted'>
						Without quotes around it
					</Checkbox.Label>
				</Checkbox.Root>
			)}
		</Box>
	);
};

/** The company's request: read out of its example, then checked field by field. */
export const OwnFields: FC<{ value: OwnDraft; onChange: (v: OwnDraft) => void; dialCode: string; fresh?: boolean }> = ({ value: v, onChange, dialCode, fresh }) => {
	const [example, setExample] = useState('');
	const [read, setRead] = useState<'' | 'ok' | 'no'>('');
	const set = (p: Partial<OwnDraft>) => onChange({ ...v, ...p });
	const part = (id: string, p: Partial<OwnSmsPart>) => set({ parts: v.parts.map(x => (x.id === id ? { ...x, ...p } : x)) });
	const way = v.method === 'GET' ? 'GET' : v.body;
	const json = way === 'json';
	const places = [...(way === 'GET' ? [] : [{ value: 'body', label: json ? 'JSON' : 'Form' }]), { value: 'query', label: 'Address' }, { value: 'header', label: 'Header' }];
	const placed = (p: OwnSmsPart) => (way === 'GET' && p.in === 'body' ? 'query' : p.in);
	const fill = () => {
		const got = readExample(example);
		setRead(got ? 'ok' : 'no');
		if (got) set({ ...got, parts: got.parts.length ? got.parts : v.parts });
	};
	return (
		<Flex direction='column' gap={5} data-testid='own-fields'>
			{fresh && (
				<Box>
					<Flex justify='space-between' align='center' gap={3} mb={1.5} wrap='wrap'>
						<Text as='label' {...label} mb={0} {...({ htmlFor: 'own-example' } as any)}>
							Paste the example from their API page
						</Text>
						<GuideLink section='marketing-own-gateway' label='Where do I find it?' />
					</Flex>
					<Textarea id='own-example' size='sm' rows={3} fontFamily='mono' fontSize='12px' autoComplete='off' spellCheck={false} value={example} placeholder={EXAMPLE} onChange={e => setExample(e.target.value)} />
					<Flex align='center' gap={3} mt={2} wrap='wrap'>
						<Button size='xs' px={3} variant='outline' disabled={!example.trim()} onClick={fill}>
							Fill in the form
						</Button>
						<Text fontSize='12px' color='fg.muted' flex='1' minW='200px'>
							A web address or a curl command. It’s read here, and nothing is sent.
						</Text>
					</Flex>
					{read && (
						<Box mt={3}>
							<Note tone={read === 'ok' ? 'success' : 'warning'}>{read === 'ok' ? 'Filled in below. Check what goes in each field, and add your key and sender ID.' : 'There’s no web address in it. Copy the whole example, or fill in the form yourself.'}</Note>
						</Box>
					)}
				</Box>
			)}
			<Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap={4}>
				<Box>
					<Text as='label' {...label} display='block' {...({ htmlFor: 'own-name' } as any)}>
						Name of the SMS company
					</Text>
					<Input id='own-name' size='sm' maxLength={40} value={v.name} onChange={e => set({ name: e.target.value })} />
				</Box>
				<Box>
					<Text {...label}>How they take the fields</Text>
					<Dropdown size='sm' value={way} onChange={w => set({ method: w === 'GET' ? 'GET' : 'POST', body: w === 'json' ? 'json' : 'form' })} items={WAYS} />
				</Box>
				<Box gridColumn={{ md: 'span 2' }}>
					<Text as='label' {...label} display='block' {...({ htmlFor: 'own-url' } as any)}>
						Web address for sending an SMS
					</Text>
					<Input id='own-url' size='sm' autoComplete='off' spellCheck={false} value={v.url} placeholder='https://' onChange={e => set({ url: e.target.value })} />
					<Text {...help}>It starts with https://. Leave out the ? and what comes after it: that goes in the fields.</Text>
				</Box>
			</Grid>
			<Box>
				<Text {...label} mb={0.5}>
					Fields
				</Text>
				<Text {...help} mt={0} mb={3}>
					Write each name exactly as on their page. {json && 'For a field inside another one, write both, like messages[0].to.'}
				</Text>
				<Flex direction='column' gap={{ base: 3, md: 2 }}>
					{v.parts.map((p, i) => (
						<Grid
							key={p.id}
							templateColumns={{ base: '1fr 1fr auto', md: 'minmax(0,1fr) 136px minmax(0,1.5fr) 104px 32px' }}
							gap={2}
							alignItems='start'
							borderWidth={{ base: '1px', md: 0 }}
							borderColor='border.muted'
							borderRadius='md'
							p={{ base: 2.5, md: 0 }}
							data-testid={`own-part-${i}`}>
							<Input size='sm' autoComplete='off' spellCheck={false} gridColumn={{ base: 'span 2', md: 'auto' }} aria-label={`Name of field ${i + 1}`} placeholder='Name' value={p.name} onChange={e => part(p.id, { name: e.target.value })} />
							<Box gridColumn={{ base: '1 / -1', md: 'auto' }} gridRow={{ base: 2, md: 'auto' }}>
								<Dropdown size='sm' aria-label={`What ${p.name || `field ${i + 1}`} holds`} value={p.role} onChange={role => part(p.id, { role: role as OwnSmsRole, value: role === 'key' || p.role === 'key' ? '' : p.value })} items={ROLES} />
							</Box>
							<Box gridColumn={{ base: '1 / -1', md: 'auto' }} gridRow={{ base: 3, md: 'auto' }}>
								<Value p={p} n={i + 1} json={json && p.in === 'body'} onChange={x => part(p.id, x)} />
							</Box>
							<Box gridColumn={{ base: '1 / -1', md: 'auto' }} gridRow={{ base: 4, md: 'auto' }}>
								<Dropdown size='sm' aria-label={`Where ${p.name || `field ${i + 1}`} goes`} value={placed(p)} onChange={x => part(p.id, { in: x as OwnSmsPart['in'] })} items={places} />
							</Box>
							<Button size='sm' px={0} minW='32px' variant='ghost' color='fg.muted' aria-label={`Take out ${p.name || `field ${i + 1}`}`} onClick={() => set({ parts: v.parts.filter(x => x.id !== p.id) })}>
								<Trash2 size={14} />
							</Button>
						</Grid>
					))}
				</Flex>
				<Button size='xs' px={3} mt={3} variant='outline' onClick={() => set({ parts: [...v.parts, newPart({ in: way === 'GET' ? 'query' : 'body' })] })}>
					<Plus size={13} />
					Add a field
				</Button>
			</Box>
			<Box maxW='360px'>
				<Text {...label}>How they want numbers written</Text>
				<Dropdown size='sm' value={v.numbers} onChange={x => set({ numbers: x as OwnDraft['numbers'] })} items={numberWays(dialCode)} />
			</Box>
		</Flex>
	);
};

/** The money the company bills in: the country's own, or dollars or euros. */
export const CurrencyField: FC<{ country: string; value: string; onChange: (v: string) => void }> = ({ country, value, onChange }) => {
	const { countries } = useCountries();
	const local = countries.find(c => c.code === country)?.currency?.code || '';
	const list = [...new Set([value || local, local, 'USD', 'EUR'].filter(Boolean))];
	return (
		<Box>
			<Text {...label}>They charge in</Text>
			<Dropdown size='sm' value={value || local} onChange={onChange} items={list.map(c => ({ value: c, label: c }))} />
		</Box>
	);
};

/** What it said to the test, word for word. */
export const Answer: FC<{ account: SmsAccount }> = ({ account }) => {
	const t = account.test;
	if (!t?.status) return null;
	return (
		<Box>
			<Text fontSize='12px' color='fg.muted' mb={1}>
				{account.name} answered, with code {t.status}:
			</Text>
			<Box as='pre' fontSize='12px' fontFamily='mono' bg='bg.subtle' borderWidth='1px' borderColor='border.muted' borderRadius='md' px={3} py={2} maxH='180px' overflow='auto' whiteSpace='pre-wrap' wordBreak='break-word' data-testid='own-answer'>
				{t.answer || 'Nothing'}
			</Box>
		</Box>
	);
};

/** After a test that was taken: did it arrive, and what in the answer shows it. Each later answer is read by that. */
export const Arrived: FC<{ account: SmsAccount; onDone: () => void }> = ({ account, onDone }) => {
	const marks = account.test?.marks || [];
	const [yes, setYes] = useState(false);
	const [mark, setMark] = useState(marks.length ? 0 : -1);
	const [text, setText] = useState('');
	const [error, setError] = useState('');
	const [confirm, confirming] = useConfirmMarketingSmsMutation();
	const say = async (body: { arrived: boolean; mark?: number; text?: string }) => {
		setError('');
		try {
			await confirm({ gateway: account.gateway, ...body }).unwrap();
			onDone();
		} catch (e) {
			setError(errorText(e));
		}
	};
	return (
		<Flex direction='column' gap={4} borderWidth='1px' borderColor='border' borderRadius='lg' p={4} data-testid='own-arrived'>
			<Box>
				<Text fontSize='14px' fontWeight='600'>
					Did the SMS arrive at {account.test?.to}?
				</Text>
				<Text {...help} mt={0.5}>
					It can take a minute.
				</Text>
			</Box>
			<Answer account={account} />
			{yes ? (
				<Box>
					<Text {...label}>Which part shows that it worked?</Text>
					<Text {...help} mt={0} mb={2}>
						Mint looks for it in every answer, to know who got your SMS. Choose one that would be different if it had failed.
					</Text>
					<Flex direction='column' gap={2} role='radiogroup' aria-label='The part that shows it worked'>
						{marks.map((m, i) => (
							<Choice key={m} on={mark === i} onPick={() => setMark(i)} title={m} />
						))}
						<Choice on={mark === -1} onPick={() => setMark(-1)} title='Something else in the answer' />
					</Flex>
					{mark === -1 && <Input size='sm' mt={2} aria-label='Words from the answer' placeholder='Copy the words from the answer above' value={text} onChange={e => setText(e.target.value)} />}
				</Box>
			) : null}
			{error && (
				<Reveal key={error}>
					<Note tone='error'>{error}</Note>
				</Reveal>
			)}
			<Flex gap={2} wrap='wrap'>
				{yes ? (
					<Button size='sm' px={4} loading={confirming.isLoading} disabled={mark === -1 && !text.trim()} onClick={() => say({ arrived: true, ...(mark === -1 ? { text } : { mark }) })}>
						Save
					</Button>
				) : (
					<Button size='sm' px={4} onClick={() => setYes(true)}>
						Yes, it arrived
					</Button>
				)}
				<Button size='sm' px={3} variant={yes ? 'ghost' : 'outline'} loading={!yes && confirming.isLoading} onClick={() => (yes ? setYes(false) : say({ arrived: false }))}>
					{yes ? 'Back' : 'No'}
				</Button>
			</Flex>
		</Flex>
	);
};
