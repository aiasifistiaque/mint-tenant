'use client';

import { FC, useEffect, useMemo, useState } from 'react';
import { Badge, Box, Button, Flex, Grid, Input, Link, Text } from '@chakra-ui/react';
import { ExternalLink, Plus, RefreshCw } from 'lucide-react';
import { PromptDialog } from '@/components/library';
import { Dropdown } from '@/components/library/cl';
import CountrySelect, { useCountries } from '@/components/library/tenant/CountrySelect';
import GuideLink from '@/components/library/tenant/GuideLink';
import { useGetSmsCountryQuery, useRemoveMarketingSmsMutation, useSaveMarketingMutation, useSaveMarketingSmsMutation, useTestMarketingSmsMutation } from '@/components/library/store/services/marketingApi';
import type { MarketingBalance, MarketingGateway, MarketingView, SmsAccount, SmsBalance, SmsCountry } from '@/components/library/store/services/marketingApi';
import { errorText, listOf, money, plural, sign } from '../_lib/format';
import { blank, type OwnDraft } from '../_lib/ownSms';
import { Answer, Arrived, CurrencyField, OWN, OwnFields, isOwn } from './OwnGateway';
import { Choice, Note, Reveal, failed, help, label, ok } from './ui';

/**
 * The SMS accounts (backend docs/marketing/EMAIL_SMS.md E1c, §21, ES-03, ES-15), in set-up and in Settings. Each
 * country goes through one gateway, at its own price; an account sends to one country or many. Adding a country says
 * first what that country asks for. An account works once a test SMS has arrived.
 * An SMS company that isn't on the list is filled in by hand (OwnGateway.tsx).
 */

/** The gateways for a country: those that work first, and among them the country's own. */
export const gatewaysOf = (view: MarketingView, country: string) => [...view.gateways.filter(g => g.countries.includes(country)), ...view.gateways.filter(g => g.countries.includes('*'))].sort((a, b) => Number(b.ready) - Number(a.ready));

/** The accounts SMS really go through, and whether each has passed its test. */
export const inUse = (view: MarketingView) => view.smsAccounts.filter(a => a.countries.length);
export const allTested = (view: MarketingView) => inUse(view).length > 0 && inUse(view).every(a => a.tested);

const guideOf = (g: { guide: string }) => g.guide || 'marketing-setup';
const nameOf = (view: MarketingView, gateway: string) => [...view.gateways, ...view.smsAccounts.map(a => ({ id: a.gateway, name: a.name }))].find(g => g.id === gateway)?.name || gateway;

/** An SMS company of the owner's own, as the list shows the others: one already filled in, or a new one. */
const ownAs = (id: string, name: string, currency = '', summary = ''): MarketingGateway => ({ id, name, countries: ['*'], ready: true, summary, needs: '', price: { from: 0, to: 0, currency, note: '' }, links: { signUp: '' }, fields: [], guide: 'marketing-own-gateway', reports: false });
const ownsOf = (view: MarketingView) => [
	...view.smsAccounts.filter(a => isOwn(a.gateway)).map(a => ownAs(a.gateway, a.name, a.currency)),
	...(view.ownGateways?.left ? [ownAs(OWN, 'Another SMS company', '', 'One near you that isn’t here. If it can send SMS from a website or an app, you can connect it with the example on its API page.')] : []),
];
const typedPrice = (v: string) => v.replace(/[^\d.]/g, '');

/** What a country asks for, before anything is typed. */
const Rules: FC<{ code: string; dear: boolean }> = ({ code, dear }) => {
	const { data: r } = useGetSmsCountryQuery(code);
	if (!r || r.code !== code) return null;
	const lines = [...r.before, ...(r.hours ? [`SMS go out there from ${r.hours}, by the clock there.`] : [])];
	return (
		<Flex direction='column' gap={2} data-testid='country-rules'>
			{dear && r.dear && <Note tone='warning'>{r.dear}</Note>}
			{lines.length > 0 && (
				<Note>
					<Text fontWeight='600' mb={1}>
						Before you send to {r.name}
					</Text>
					{lines.map(l => (
						<Text key={l} mt={1}>
							{l}
						</Text>
					))}
				</Note>
			)}
			{dear && (
				<Link href={r.page} target='_blank' rel='noreferrer' fontSize='12px' color='fg.muted' alignSelf='flex-start'>
					All of Twilio’s rules for {r.name} <ExternalLink size={11} />
				</Link>
			)}
		</Flex>
	);
};

/** The gateway's own keys and sender. A secret is never shown again, only that it's there. */
const KeyFields: FC<{ g: MarketingGateway; mine?: SmsAccount; keys: Record<string, string>; onChange: (k: Record<string, string>) => void }> = ({ g, mine, keys, onChange }) => (
	<>
		{g.fields.map(f => (
			<Box key={f.key}>
				<Text as='label' {...label} display='block' {...({ htmlFor: `sms-${g.id}-${f.key}` } as any)}>
					{f.label}
				</Text>
				<Input
					id={`sms-${g.id}-${f.key}`}
					size='sm'
					type={f.secret ? 'password' : 'text'}
					autoComplete='off'
					value={keys[f.key] || ''}
					placeholder={f.secret && mine?.keys?.[f.key]?.set ? 'Saved. Paste a new one to change it' : f.placeholder || ''}
					onChange={e => onChange({ ...keys, [f.key]: e.target.value })}
				/>
				<Text {...help}>{f.helper}</Text>
			</Box>
		))}
	</>
);

const PriceField: FC<{ id: string; name: string; currency: string; value: string; onChange: (v: string) => void; looksUp: boolean }> = ({ id, name, currency, value, onChange, looksUp }) => (
	<Box>
		<Text as='label' {...label} display='block' {...({ htmlFor: id } as any)}>
			Price of one SMS ({currency === 'BDT' ? 'taka' : sign(currency)})
		</Text>
		<Input id={id} size='sm' inputMode='decimal' value={value} placeholder={looksUp ? 'Looked up for you' : ''} onChange={e => onChange(typedPrice(e.target.value))} />
		<Text {...help}>
			What {name} charges you. It’s only used to show what a campaign costs before you send it.{looksUp && ` Left empty, it’s taken from ${name}’s price list.`}
		</Text>
	</Box>
);

/** A country, the gateway for it, and that gateway's keys when it isn't connected yet. */
const AddCountry: FC<{ view: MarketingView; onDone: () => void; onCancel?: () => void }> = ({ view, onDone, onCancel }) => {
	const first = !view.sending.length;
	const [country, setCountry] = useState(first ? view.country.code : '');
	const [gateway, setGateway] = useState('');
	const [keys, setKeys] = useState<Record<string, string>>({});
	const [price, setPrice] = useState('');
	const [own, setOwn] = useState<OwnDraft>(blank);
	const [currency, setCurrency] = useState('');
	const [error, setError] = useState('');
	const [save, saving] = useSaveMarketingSmsMutation();
	const { countries } = useCountries();
	const now = view.sending.find(s => s.code === country);
	const list = useMemo(() => (country ? [...gatewaysOf(view, country), ...ownsOf(view)].filter(x => x.id !== now?.gateway) : []), [view, country, now?.gateway]);
	const g = list.find(x => x.id === gateway) || null;
	const mine = view.smsAccounts.find(a => a.gateway === g?.id);
	const byHand = g?.id === OWN;
	const everywhere = !!g?.countries.includes('*') && !isOwn(g.id);

	// The only one that works there is picked for them, and so is one made for that country.
	useEffect(() => {
		if (list.some(x => x.ready && x.id === gateway)) return;
		const ready = list.filter(x => x.ready && !isOwn(x.id));
		const local = ready.filter(x => x.countries.includes(country));
		setGateway(ready.length === 1 ? ready[0].id : local.length === 1 && !now ? local[0].id : '');
	}, [list]);
	useEffect(() => {
		setKeys(Object.fromEntries((g?.fields || []).filter(f => !f.secret).map(f => [f.key, mine?.keys?.[f.key]?.value || ''])));
		setPrice(g && !everywhere && g.price.from ? String(g.price.from) : '');
		setError('');
	}, [g?.id, country]);

	const submit = async () => {
		if (!g) return;
		setError('');
		try {
			const v = await save({ gateway: g.id, countries: [...(mine?.countries || []).filter(c => c !== country), country], ...(!mine && !byHand && { keys }), ...(byHand && { own, ...(currency && { currency }) }), ...(price && { prices: { [country]: price } }) }).unwrap();
			const wrong = v.smsAccounts.find(a => a.gateway === g.id)?.balance?.error;
			if (wrong) return setError(wrong);
			onDone();
		} catch (e) {
			setError(errorText(e));
		}
	};
	const complete = !!g && (!!mine || (byHand ? !!own.name.trim() && !!own.url.trim() && own.parts.some(p => p.name.trim()) : g.fields.every(f => keys[f.key]?.trim())));

	return (
		<Flex direction='column' gap={5} data-testid='add-country'>
			<Box maxW='360px'>
				<Text {...label}>{first ? 'Which country do you send SMS to?' : 'Which country?'}</Text>
				<CountrySelect size='sm' value={country} onChange={c => setCountry(c)} placeholder='Search for a country' />
				{first && <Text {...help}>You can add more countries afterwards.</Text>}
			</Box>
			{now && (
				<Note>
					SMS to {now.name} go through {nameOf(view, now.gateway)} now.{' '}
					{list.some(x => x.ready) ? 'Choose another gateway to move them there.' : ''}
				</Note>
			)}
			{country && (
				<Box>
					<Text {...label}>SMS gateway</Text>
					<Text {...help} mt={0} mb={2}>
						The company that sends your SMS. You open an account with it and pay it directly.
					</Text>
					<Flex direction='column' gap={2} role='radiogroup' aria-label='SMS gateway'>
						{list.map(x => {
							const has = view.smsAccounts.find(a => a.gateway === x.id);
							return (
								<Choice
									key={x.id}
									on={gateway === x.id && x.ready}
									disabled={!x.ready}
									onPick={() => setGateway(x.id)}
									title={
										<Flex align='center' gap={2}>
											{x.name}
											{(!x.ready || has) && (
												<Badge size='xs' variant='outline' colorPalette={has ? 'green' : undefined}>
													{has ? 'Connected' : 'Coming'}
												</Badge>
											)}
										</Flex>
									}
									text={
										has ? (
											'Uses the account you’ve already connected.'
										) : (
											<>
												{x.summary} {x.needs}
												{x.price.note && <br />}
												{x.price.note}
											</>
										)
									}
								/>
							);
						})}
					</Flex>
				</Box>
			)}
			{g && <Rules code={country} dear={everywhere} />}
			{g && (
				<Box>
					{byHand && (
						<Box mb={5}>
							<OwnFields value={own} onChange={setOwn} dialCode={countries.find(c => c.code === country)?.dialCode || ''} fresh />
						</Box>
					)}
					{!mine && !byHand && (
						<Flex justify='space-between' align='center' gap={3} mb={3} wrap='wrap'>
							<Text fontSize='13px' fontWeight='600'>
								Your {g.name} account
							</Text>
							<Flex gap={4} align='center'>
								<Link href={g.links.signUp} target='_blank' rel='noreferrer' fontSize='12px' color='fg.muted'>
									Open an account <ExternalLink size={11} />
								</Link>
								<GuideLink section={guideOf(g)} label='Where do I find these?' />
							</Flex>
						</Flex>
					)}
					<Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap={4}>
						{!mine && !byHand && <KeyFields g={g} keys={keys} onChange={setKeys} />}
						{byHand && <CurrencyField country={country} value={currency} onChange={setCurrency} />}
						<PriceField id='sms-price' name={byHand ? own.name.trim() || 'the company' : g.name} currency={mine?.currency || (byHand ? currency || countries.find(c => c.code === country)?.currency?.code || '' : g.price.currency)} value={price} onChange={setPrice} looksUp={everywhere} />
					</Grid>
				</Box>
			)}
			{error && (
				<Reveal key={error}>
					<Note tone='error'>{error}</Note>
				</Reveal>
			)}
			{(g || onCancel) && (
				<Flex align='center' gap={2} wrap='wrap'>
					{g && (
						<Button size='sm' px={4} loading={saving.isLoading} disabled={!complete} onClick={submit}>
							{!mine ? `Connect ${byHand ? own.name.trim() || 'it' : g.name}` : now ? `Move to ${g.name}` : 'Add country'}
						</Button>
					)}
					{onCancel && (
						<Button size='sm' px={3} variant='ghost' onClick={onCancel}>
							Cancel
						</Button>
					)}
				</Flex>
			)}
		</Flex>
	);
};

/** The test SMS: passing it is what lets campaigns go through this account. */
export const SmsTest: FC<{ view: MarketingView; account: SmsAccount }> = ({ view, account }) => {
	const [to, setTo] = useState('');
	const [test, testing] = useTestMarketingSmsMutation();
	const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
	const byHand = isOwn(account.gateway);
	const asking = !!account.test?.asking;
	const last = asking
		? null
		: account.tested && account.test && !result?.ok
			? { ok: true, message: `Tested. The last test went to ${account.test.to}.` }
			: result || (byHand && account.test && !account.tested && !account.test.ok ? { ok: false, message: account.test.message } : null);
	const price = view.sending.find(s => s.gateway === account.gateway)?.price;
	const id = `sms-test-${account.gateway}`;
	const go = async () => {
		setResult(null);
		try {
			const r = await test({ to, gateway: account.gateway }).unwrap();
			setResult({ ok: r.ok, message: r.message });
		} catch (e) {
			setResult({ ok: false, message: errorText(e) });
		}
	};
	return (
		<Box>
			<Text as='label' {...label} display='block' {...({ htmlFor: id } as any)}>
				Send a test SMS to your phone
			</Text>
			<Flex gap={2} maxW='420px'>
				<Input
					id={id}
					size='sm'
					type='tel'
					value={to}
					placeholder={account.countries[0] === 'BD' ? '01712 345678' : 'Your number, with + and the country code'}
					onChange={e => setTo(e.target.value)}
					onKeyDown={e => e.key === 'Enter' && to.trim() && go()}
				/>
				<Button size='sm' px={4} variant={account.tested ? 'outline' : 'solid'} loading={testing.isLoading} disabled={!to.trim()} onClick={go}>
					{account.tested ? <RefreshCw size={14} /> : null}
					Send test
				</Button>
			</Flex>
			<Text {...help}>
				One real SMS{price ? `, about ${money(price, account.currency)}` : ''}. {byHand && !account.own?.yes ? `It shows how ${account.name} says that an SMS went out.` : `It checks that your sender works${account.reports ? ', and waits a few seconds to see it arrive' : ''}.`}
			</Text>
			{asking && (
				<Reveal key={account.test!.at} mt={3}>
					<Arrived account={account} onDone={() => setResult(null)} />
				</Reveal>
			)}
			{last && (
				<Box mt={3}>
					<Note tone={last.ok ? 'success' : 'error'}>{last.message}</Note>
					{result && <Reveal key={result.message}>{null}</Reveal>}
					{byHand && !last.ok && !!account.test?.status && (
						<Box mt={3}>
							<Answer account={account} />
						</Box>
					)}
				</Box>
			)}
		</Box>
	);
};

const STOPS: Record<SmsCountry['stop'], string> = { link: 'People stop with a link', reply: 'People stop by answering STOP', none: 'No stop line: links are blocked there' };

/** One account: its countries with their prices, its keys, where answers go, its test, and removing it. */
const Account: FC<{ view: MarketingView; account: SmsAccount; balance?: MarketingBalance | null }> = ({ view, account, balance }) => {
	const byHand = isOwn(account.gateway);
	const g = view.gateways.find(x => x.id === account.gateway) || (byHand ? ownAs(account.gateway, account.name) : null);
	const countries = view.sending.filter(s => s.gateway === account.gateway);
	const saved = Object.fromEntries(countries.map(c => [c.code, c.price ? String(c.price) : '']));
	const [prices, setPrices] = useState<Record<string, string>>({});
	const [changing, setChanging] = useState(false);
	const [keys, setKeys] = useState<Record<string, string>>({});
	const [own, setOwn] = useState<OwnDraft>(blank);
	const [currency, setCurrency] = useState('');
	const [error, setError] = useState('');
	const [asking, setAsking] = useState<'remove' | 'replies' | SmsCountry | null>(null);
	const [save, saving] = useSaveMarketingSmsMutation();
	const [remove, removing] = useRemoveMarketingSmsMutation();
	const money_ = balance || account.balance;
	const priced = { ...saved, ...prices };
	const changed = countries.some(c => priced[c.code] !== saved[c.code]);
	const only = inUse(view).length <= 1;
	const { countries: all } = useCountries();

	const put = async (body: Partial<{ countries: string[]; keys: Record<string, string>; prices: Record<string, string>; takeReplies: boolean; own: OwnDraft; currency: string }>, done: string) => {
		setError('');
		try {
			const v = await save({ gateway: account.gateway, countries: account.countries, ...body }).unwrap();
			const wrong = body.keys && v.smsAccounts.find(a => a.gateway === account.gateway)?.balance?.error;
			if (wrong) return setError(wrong);
			setAsking(null);
			setPrices({});
			setChanging(false);
			ok(done);
		} catch (e) {
			if (body.keys || body.own) return setError(errorText(e));
			setAsking(null);
			failed(e);
		}
	};
	const open = () => {
		setError('');
		setKeys(Object.fromEntries((g?.fields || []).filter(f => !f.secret).map(f => [f.key, account.keys?.[f.key]?.value || ''])));
		if (account.own) setOwn(account.own);
		setCurrency(account.currency);
		setChanging(true);
	};

	return (
		<Box borderWidth='1px' borderColor='border' borderRadius='lg' p={4} data-testid={`account-${account.gateway}`}>
			<Flex justify='space-between' align='flex-start' gap={3} wrap='wrap'>
				<Box minW={0}>
					<Flex align='center' gap={2} wrap='wrap'>
						<Text fontSize='14px' fontWeight='600'>
							{account.name}
						</Text>
						{countries.length > 0 && (
							<Badge size='xs' colorPalette={account.tested ? 'green' : 'orange'}>
								{account.tested ? 'Working' : 'Needs a test'}
							</Badge>
						)}
					</Flex>
					<Text fontSize='12px' color='fg.muted' wordBreak='break-word'>
						{[account.sender?.show && `From ${account.sender.show}`, money_ && !money_.error && money_.amount !== null && `Balance ${money(money_.amount, account.currency)}`].filter(Boolean).join('. ')}
					</Text>
				</Box>
				<Flex gap={1} align='center'>
					{g && <GuideLink section={guideOf(g)} />}
					{!changing && (
						<Button size='xs' variant='ghost' onClick={open}>
							Change
						</Button>
					)}
					<Button size='xs' variant='ghost' colorPalette='red' onClick={() => setAsking('remove')}>
						Remove
					</Button>
				</Flex>
			</Flex>

			{money_?.error && (
				<Box mt={3}>
					<Note tone='error'>{money_.error}</Note>
				</Box>
			)}

			{changing && g && (
				<Box mt={4} pt={4} borderTopWidth='1px' borderColor='border.muted'>
					{byHand ? (
						<Flex direction='column' gap={5}>
							<OwnFields value={own} onChange={setOwn} dialCode={all.find(c => c.code === account.countries[0])?.dialCode || ''} />
							<Box maxW='360px'>
								<CurrencyField country={account.countries[0]} value={currency} onChange={setCurrency} />
							</Box>
							{account.tested && <Note>If you change more than the name or the money, send yourself a test again. Campaigns wait until it has passed.</Note>}
						</Flex>
					) : (
						<Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap={4}>
							<KeyFields g={g} mine={account} keys={keys} onChange={setKeys} />
						</Grid>
					)}
					{error && (
						<Reveal key={error} mt={4}>
							<Note tone='error'>{error}</Note>
						</Reveal>
					)}
					<Flex mt={4} gap={2}>
						<Button size='sm' px={4} loading={saving.isLoading} disabled={!g.fields.every(f => keys[f.key]?.trim() || account.keys?.[f.key]?.set)} onClick={() => put(byHand ? { own, currency } : { keys }, `${byHand ? own.name : account.name} saved`)}>
							{byHand ? 'Save' : 'Save and check'}
						</Button>
						<Button size='sm' px={3} variant='ghost' onClick={() => setChanging(false)}>
							Cancel
						</Button>
					</Flex>
				</Box>
			)}

			{countries.length > 0 ? (
				<Box mt={4}>
					{countries.map(c => (
						<Flex key={c.code} align='center' gap={3} py={2.5} borderTopWidth='1px' borderColor='border.muted' wrap='wrap' data-testid={`country-${c.code}`}>
							<Box flex='1' minW='200px'>
								<Text fontSize='13px' fontWeight='500'>
									{c.name}
								</Text>
								<Text fontSize='12px' color='fg.muted'>
									{[STOPS[c.stop], c.hours && `Only from ${c.hours} there`].filter(Boolean).join('. ')}.
								</Text>
							</Box>
							<Flex align='center' gap={2}>
								<Text fontSize='12px' color='fg.muted'>
									{sign(c.currency)}
								</Text>
								<Input size='xs' w='84px' inputMode='decimal' aria-label={`Price of one SMS to ${c.name}`} placeholder='Not known' value={priced[c.code]} onChange={e => setPrices({ ...prices, [c.code]: typedPrice(e.target.value) })} />
								<Text fontSize='12px' color='fg.muted' whiteSpace='nowrap'>
									an SMS
								</Text>
								{view.sending.length > 1 && (
									<Button size='xs' variant='ghost' aria-label={`Stop sending to ${c.name}`} onClick={() => setAsking(c)}>
										Remove
									</Button>
								)}
							</Flex>
						</Flex>
					))}
					{changed && (
						<Flex gap={2} mt={2}>
							<Button size='xs' px={3} loading={saving.isLoading} onClick={() => put({ prices: Object.fromEntries(countries.filter(c => priced[c.code] !== saved[c.code]).map(c => [c.code, priced[c.code] || '0'])) }, 'Prices saved')}>
								Save prices
							</Button>
							<Button size='xs' px={3} variant='ghost' onClick={() => setPrices({})}>
								Discard
							</Button>
						</Flex>
					)}
				</Box>
			) : (
				<Text fontSize='13px' color='fg.muted' mt={3}>
					No country goes through it any more. Remove it, or add a country to it below.
				</Text>
			)}

			{account.replies && account.replies.state !== 'on' && (
				<Box mt={4}>
					<Note
						tone='warning'
						action={
							<Flex gap={2} align='center'>
								<GuideLink section='marketing-replies' />
								<Button size='xs' variant='outline' loading={saving.isLoading && asking === null} onClick={() => (account.replies!.state === 'taken' ? setAsking('replies') : put({}, 'Asked again'))}>
									{account.replies.state === 'taken' ? 'Send answers to Mint' : 'Try again'}
								</Button>
							</Flex>
						}>
						{account.replies.state === 'taken'
							? `Answers to this number already go somewhere else. Until they come to Mint, it doesn’t know who answered STOP, though ${account.name} still blocks them.`
							: `${account.replies.message || `${account.name} doesn’t send answers to Mint yet.`} Until it does, Mint doesn’t know who answered STOP.`}
					</Note>
				</Box>
			)}

			{countries.length > 0 && !money_?.error && !changing && (
				<Box mt={4} pt={4} borderTopWidth='1px' borderColor='border.muted'>
					<SmsTest view={view} account={account} />
				</Box>
			)}

			<PromptDialog
				open={asking === 'remove'}
				onClose={() => setAsking(null)}
				title={`Remove ${account.name}?`}
				description={`Its keys are deleted from Mint.${countries.length ? ` SMS can’t go to ${listOf(countries.map(c => c.name))} until you connect a gateway there again.` : ''} Your contacts and past campaigns are kept.`}
				confirmLabel='Remove'
				loading={removing.isLoading}
				onConfirm={() =>
					remove(account.gateway)
						.unwrap()
						.then(
							() => ok(`${account.name} removed`),
							(e: any) => {
								setAsking(null);
								failed(e);
							}
						)
				}>
				{only && view.status === 'on' && view.channels.sms ? <Note tone='warning'>It’s the only gateway you have. Connect another first, or stop using SMS.</Note> : undefined}
			</PromptDialog>
			<PromptDialog
				open={!!asking && typeof asking === 'object'}
				onClose={() => setAsking(null)}
				title={`Stop sending to ${typeof asking === 'object' && asking ? asking.name : ''}?`}
				description='People there are left out of your SMS. They stay in your contacts.'
				confirmLabel='Stop sending there'
				loading={saving.isLoading}
				onConfirm={() => typeof asking === 'object' && asking && put({ countries: account.countries.filter(c => c !== asking.code) }, `SMS don’t go to ${asking.name} any more`)}
			/>
			<PromptDialog
				open={asking === 'replies'}
				onClose={() => setAsking(null)}
				tone='warning'
				title='Send answers to Mint?'
				description={`Answers to this number go to another address at ${account.name} now. That address is replaced with Mint’s, so whatever reads your answers today stops getting them.`}
				confirmLabel='Send them to Mint'
				loading={saving.isLoading}
				onConfirm={() => put({ takeReplies: true }, 'Answers come to Mint now')}
			/>
		</Box>
	);
};

/** All of them, with a country to add, and whose numbers are written without a country code. */
const SmsAccounts: FC<{ view: MarketingView; balances?: SmsBalance[] }> = ({ view, balances }) => {
	const [adding, setAdding] = useState(false);
	const [save, saving] = useSaveMarketingMutation();
	if (!view.smsAccounts.length) return <AddCountry view={view} onDone={() => setAdding(false)} />;
	return (
		<Flex direction='column' gap={4}>
			{view.smsAccounts.map(a => (
				<Account key={a.gateway} view={view} account={a} balance={balances?.find(b => b.gateway === a.gateway)} />
			))}
			{adding || !view.sending.length ? (
				<Box borderWidth='1px' borderColor='border' borderRadius='lg' p={4}>
					<AddCountry view={view} onDone={() => setAdding(false)} onCancel={view.sending.length ? () => setAdding(false) : undefined} />
				</Box>
			) : (
				<Flex align='center' gap={3} wrap='wrap'>
					<Button size='sm' px={3} variant='outline' onClick={() => setAdding(true)}>
						<Plus size={14} />
						Add a country
					</Button>
					<Text fontSize='12px' color='fg.muted'>
						You send to {plural(view.sending.length, 'country', 'countries')}.
					</Text>
					<GuideLink section='marketing-countries' />
				</Flex>
			)}
			{view.sending.length > 1 && (
				<Box maxW='360px' opacity={saving.isLoading ? 0.6 : 1}>
					<Text {...label}>Numbers without a country code are from</Text>
					<Dropdown size='sm' value={view.country.code} onChange={home => save({ home }).unwrap().then(() => ok('Saved'), failed)} items={view.sending.map(s => ({ value: s.code, label: s.name }))} />
					<Text {...help}>Write every other number with + and its country code.</Text>
				</Box>
			)}
		</Flex>
	);
};

export default SmsAccounts;
