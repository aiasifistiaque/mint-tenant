'use client';

import { FC, useEffect, useMemo, useState } from 'react';
import { Badge, Box, Button, Flex, Grid, Input, Link, Text } from '@chakra-ui/react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import CountrySelect from '@/components/library/tenant/CountrySelect';
import GuideLink from '@/components/library/tenant/GuideLink';
import { useSaveMarketingSmsMutation, useTestMarketingSmsMutation } from '@/components/library/store/services/marketingApi';
import type { MarketingView } from '@/components/library/store/services/marketingApi';
import { errorText, money } from '../_lib/format';
import { Choice, Note, Reveal, help, label } from './ui';

/**
 * The SMS account (backend docs/marketing/EMAIL_SMS.md E1c, ES-03), in set-up and in Settings: the country, the
 * gateways that work there, the gateway's own key and sender ID, the price of one SMS, then a test to your phone.
 */

export const gatewaysOf = (view: MarketingView, country: string) => [
	...view.gateways.filter(g => g.countries.includes(country)),
	// A country with a gateway of its own that's ready doesn't need the ones for everywhere.
	...(country === 'BD' ? [] : view.gateways.filter(g => g.countries.includes('*'))),
];

/** Country, gateway and its keys. `onSaved` runs once the gateway answered. */
export const SmsConnect: FC<{ view: MarketingView; onSaved?: () => void }> = ({ view, onSaved }) => {
	const [country, setCountry] = useState(view.sms?.countries?.[0] || view.country.code);
	const [gateway, setGateway] = useState(view.sms?.gateway || '');
	const [keys, setKeys] = useState<Record<string, string>>({});
	const [price, setPrice] = useState('');
	const [error, setError] = useState('');
	const [save, saving] = useSaveMarketingSmsMutation();
	const list = useMemo(() => gatewaysOf(view, country), [view, country]);
	const g = list.find(x => x.id === gateway) || null;
	const mine = view.sms?.gateway === g?.id ? view.sms : null;

	// The only one that works there is picked for them.
	useEffect(() => {
		const ready = list.filter(x => x.ready);
		if (!list.some(x => x.id === gateway && x.ready)) setGateway(ready.length === 1 ? ready[0].id : '');
	}, [list]);
	useEffect(() => {
		setKeys(Object.fromEntries((g?.fields || []).filter(f => !f.secret).map(f => [f.key, mine?.keys?.[f.key]?.value || ''])));
		setPrice(g ? String(mine?.price || g.price.from) : '');
		setError('');
	}, [g?.id]);

	const submit = async () => {
		if (!g) return;
		setError('');
		try {
			const v = await save({ country, gateway: g.id, keys, price }).unwrap();
			const wrong = v.sms?.balance?.error;
			if (wrong) return setError(wrong);
			setKeys(k => Object.fromEntries(Object.entries(k).filter(([key]) => !g.fields.find(f => f.key === key)?.secret)));
			onSaved?.();
		} catch (e) {
			setError(errorText(e));
		}
	};
	const complete = !!g && g.fields.every(f => keys[f.key]?.trim() || mine?.keys?.[f.key]?.set);

	return (
		<Flex direction='column' gap={5}>
			<Box maxW='360px'>
				<Text {...label}>Which country do you send SMS to?</Text>
				<CountrySelect size='sm' value={country} onChange={c => c && setCountry(c)} />
			</Box>
			<Box>
				<Text {...label}>SMS gateway</Text>
				<Text {...help} mt={0} mb={2}>
					The company that sends your SMS. You open an account with it and pay it directly.
				</Text>
				<Flex direction='column' gap={2} role='radiogroup' aria-label='SMS gateway'>
					{list.map(x => (
						<Choice
							key={x.id}
							on={gateway === x.id && x.ready}
							disabled={!x.ready}
							onPick={() => setGateway(x.id)}
							title={
								<Flex align='center' gap={2}>
									{x.name}
									{!x.ready && (
										<Badge size='xs' variant='outline'>
											Coming
										</Badge>
									)}
								</Flex>
							}
							text={
								<>
									{x.summary} {x.needs}
									<br />
									{x.price.note}
								</>
							}
						/>
					))}
				</Flex>
				{!list.some(x => x.ready) && (
					<Box mt={3}>
						<Note>SMS works in Bangladesh for now. Gateways for other countries are coming, one at a time.</Note>
					</Box>
				)}
			</Box>
			{g && (
				<Box>
					<Flex justify='space-between' align='center' gap={3} mb={3} wrap='wrap'>
						<Text fontSize='13px' fontWeight='600'>
							Your {g.name} account
						</Text>
						<Flex gap={4} align='center'>
							<Link href={g.links.signUp} target='_blank' rel='noreferrer' fontSize='12px' color='fg.muted'>
								Open an account <ExternalLink size={11} />
							</Link>
							<GuideLink section='marketing-bulksmsbd' label='Where do I find these?' />
						</Flex>
					</Flex>
					<Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap={4}>
						{g.fields.map(f => (
							<Box key={f.key}>
								<Text as='label' {...label} display='block' {...({ htmlFor: `sms-${f.key}` } as any)}>
									{f.label}
								</Text>
								<Input
									id={`sms-${f.key}`}
									size='sm'
									type={f.secret ? 'password' : 'text'}
									autoComplete='off'
									value={keys[f.key] || ''}
									placeholder={f.secret && mine?.keys?.[f.key]?.set ? 'Saved. Paste a new one to change it' : f.placeholder || ''}
									onChange={e => setKeys(k => ({ ...k, [f.key]: e.target.value }))}
								/>
								<Text {...help}>{f.helper}</Text>
							</Box>
						))}
						<Box>
							<Text as='label' {...label} display='block' {...({ htmlFor: 'sms-price' } as any)}>
								Price of one SMS ({g.price.currency === 'BDT' ? 'taka' : g.price.currency})
							</Text>
							<Input id='sms-price' size='sm' inputMode='decimal' value={price} onChange={e => setPrice(e.target.value.replace(/[^\d.]/g, ''))} />
							<Text {...help}>What {g.name} charges you. It’s only used to show what a campaign costs before you send it.</Text>
						</Box>
					</Grid>
					{error && (
						<Reveal key={error} mt={4}>
							<Note tone='error'>{error}</Note>
						</Reveal>
					)}
					<Flex mt={4} align='center' gap={3} wrap='wrap'>
						<Button size='sm' px={4} loading={saving.isLoading} disabled={!complete} onClick={submit}>
							{mine ? 'Save and check' : `Connect ${g.name}`}
						</Button>
						{mine?.balance && !mine.balance.error && mine.balance.amount !== null && !error && (
							<Text fontSize='13px' color='green.fg'>
								Connected. Your balance is {money(mine.balance.amount, mine.currency)}.
							</Text>
						)}
					</Flex>
				</Box>
			)}
		</Flex>
	);
};

/** The test SMS: passing it is what lets Marketing be turned on. */
export const SmsTest: FC<{ view: MarketingView }> = ({ view }) => {
	const [to, setTo] = useState('');
	const [test, testing] = useTestMarketingSmsMutation();
	const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
	const sms = view.sms;
	if (!sms) return null;
	const last = result || (sms.tested && sms.test ? { ok: true, message: `Tested. The last test went to ${sms.test.to}.` } : null);
	const go = async () => {
		setResult(null);
		try {
			const r = await test({ to }).unwrap();
			setResult({ ok: r.ok, message: r.message });
		} catch (e) {
			setResult({ ok: false, message: errorText(e) });
		}
	};
	return (
		<Box>
			<Text as='label' {...label} display='block' {...({ htmlFor: 'sms-test-to' } as any)}>
				Send a test SMS to your phone
			</Text>
			<Flex gap={2} maxW='420px'>
				<Input
					id='sms-test-to'
					size='sm'
					type='tel'
					value={to}
					placeholder={view.country.code === 'BD' ? '01712 345678' : 'Your mobile number'}
					onChange={e => setTo(e.target.value)}
					onKeyDown={e => e.key === 'Enter' && to.trim() && go()}
				/>
				<Button size='sm' px={4} variant={sms.tested ? 'outline' : 'solid'} loading={testing.isLoading} disabled={!to.trim()} onClick={go}>
					{sms.tested ? <RefreshCw size={14} /> : null}
					Send test
				</Button>
			</Flex>
			<Text {...help}>
				One real SMS{sms.price ? `, about ${money(sms.price, sms.currency)}` : ''}. It checks that your sender ID works.
			</Text>
			{last && (
				<Box mt={3}>
					<Note tone={last.ok ? 'success' : 'error'}>{last.message}</Note>
					{result && <Reveal key={result.message}>{null}</Reveal>}
				</Box>
			)}
		</Box>
	);
};
