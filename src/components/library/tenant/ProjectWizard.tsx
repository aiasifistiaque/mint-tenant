'use client';

import { FC, FormEvent, ReactNode, useEffect, useRef, useState } from 'react';
import { Box, Button, Field, Flex, Grid, Input, SegmentGroup, Spinner, Text, Textarea } from '@chakra-ui/react';
import { ArrowLeft, ArrowRight, Check, ChevronRight, CircleAlert, CircleCheck, Search } from 'lucide-react';
import { DiscardButton, useCreateProjectMutation, useLazyCheckProjectAddressQuery } from '..';
import type { MediaScope, ProjectAddressCheck, ProjectType } from '../store/services/tenantApi';
import { styles } from '../config';
import { openProject } from './useWorkspace';
import GuideLink from './GuideLink';
import { ACCOUNTING_URL, KIND_TONE, SEO_URL, StartFrom, TYPES, domainList, helperCss, labelCss } from './ProjectsBoard';
import { TONES, TONE_ORDER } from '@/theme/tones';

/** Where every project's own address lives (backend docs/spaces): <address>.mintapp.dev. */
export const SPACE_DOMAIN = (process.env.NEXT_PUBLIC_SPACE_DOMAIN || 'mintapp.dev').toLowerCase();

/** An address as it's typed: "Thinkcrypt Website" → "thinkcrypt-website" (the backend cleans it the same way). */
export const cleanAddress = (v: string) =>
	v
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+/, '')
		.slice(0, 63);

const STEPS = ['Kind', 'Name & address', 'Options', 'Review'] as const;

const errorText = (e: any) => e?.data?.message || 'Something went wrong — try again.';

/**
 * The steps across the top, Odoo's status bar: each step a chevron, the ones done ticked and clickable to go back,
 * the current one in its tone.
 */
const StepBar: FC<{ step: number; reached: number; onPick: (i: number) => void }> = ({ step, reached, onPick }) => (
	<Flex
		as='ol'
		align='stretch'
		borderWidth='1px'
		borderColor='border'
		borderRadius='lg'
		overflow='hidden'
		bg='bg.panel'
		listStyleType='none'
		m={0}
		p={0}>
		{STEPS.map((label, i) => {
			const tone = TONES[TONE_ORDER[i]];
			const on = i === step;
			const done = i < step || i <= reached;
			const open = i <= reached && i !== step;
			return (
				<Flex
					as='li'
					key={label}
					flex='1'
					minW={0}
					align='center'>
					<Flex
						as='button'
						// @ts-ignore — Flex as button
						type='button'
						disabled={!open}
						aria-current={on ? 'step' : undefined}
						onClick={() => open && onPick(i)}
						flex='1'
						minW={0}
						align='center'
						gap={2}
						px={{ base: 2, md: 3.5 }}
						py={2.5}
						bg={on ? tone.soft : 'transparent'}
						cursor={open ? 'pointer' : 'default'}
						_hover={open ? { bg: 'bg.muted' } : undefined}>
						<Flex
							align='center'
							justify='center'
							flexShrink={0}
							w='22px'
							h='22px'
							borderRadius='full'
							fontSize='12px'
							fontWeight='600'
							color={on || (done && i < step) ? 'white' : 'fg.muted'}
							bg={on ? tone.solid : done && i < step ? 'fg' : 'bg.muted'}>
							{done && i < step ? <Check size={13} /> : i + 1}
						</Flex>
						<Text
							fontSize='13px'
							fontWeight={on ? '600' : '500'}
							color={on ? tone.fg : i <= reached ? 'fg' : 'fg.muted'}
							truncate
							display={{ base: on ? 'block' : 'none', md: 'block' }}>
							{label}
						</Text>
					</Flex>
					{i < STEPS.length - 1 && (
						<Box
							color='fg.subtle'
							flexShrink={0}
							aria-hidden>
							<ChevronRight size={16} />
						</Box>
					)}
				</Flex>
			);
		})}
	</Flex>
);

/** The address field: the name before .mintapp.dev, checked as it's typed. */
export const AddressField: FC<{ value: string; onChange: (v: string) => void; check?: ProjectAddressCheck; checking: boolean; noCheck?: boolean }> = ({ value, onChange, check, checking, noCheck }) => {
	const current = check && check.address === value;
	return (
		<Field.Root
			required
			invalid={!!current && !check!.available}>
			<Flex
				align='baseline'
				justify='space-between'
				gap={2}
				w='full'>
				<Field.Label {...labelCss}>Address</Field.Label>
				<GuideLink section='project-address' />
			</Flex>
			<Flex
				w='full'
				align='center'
				borderWidth='1px'
				borderColor={current && !check!.available ? 'red.solid' : 'border'}
				borderRadius='md'
				bg='bg.panel'
				_focusWithin={{ borderColor: 'accent.solid', boxShadow: '0 0 0 1px var(--chakra-colors-accent-solid)' }}
				overflow='hidden'>
				<Text
					pl={3}
					fontSize='14px'
					color='fg.subtle'
					flexShrink={0}>
					https://
				</Text>
				<Input
					size='sm'
					border='none'
					_focusVisible={{ outline: 'none', boxShadow: 'none' }}
					px={0.5}
					value={value}
					maxLength={63}
					spellCheck={false}
					autoCapitalize='none'
					aria-label='Address'
					placeholder='your-project'
					onChange={e => onChange(cleanAddress(e.target.value))}
				/>
				<Text
					pr={3}
					fontSize='14px'
					color='fg.muted'
					flexShrink={0}>
					.{SPACE_DOMAIN}
				</Text>
			</Flex>
			<Flex
				minH='20px'
				align='center'
				gap={1.5}
				fontSize='12.5px'
				aria-live='polite'>
				{!value ? (
					<Text {...helperCss}>Its panel opens here. Only its own logins can sign in.</Text>
				) : noCheck ? (
					<Text {...helperCss}>Addresses can’t be picked here yet — one is made from the name when you create it.</Text>
				) : checking || !current ? (
					<>
						<Spinner size='xs' />
						<Text {...helperCss}>Checking…</Text>
					</>
				) : check!.available ? (
					<>
						<Box color='green.fg'>
							<CircleCheck size={14} />
						</Box>
						<Text
							color='green.fg'
							m={0}>
							{value}.{SPACE_DOMAIN} is free.
						</Text>
					</>
				) : (
					<>
						<Box color='red.fg'>
							<CircleAlert size={14} />
						</Box>
						<Text
							color='red.fg'
							m={0}>
							{check!.reason}
						</Text>
						{check!.suggestion && (
							<Button
								size='2xs'
								variant='outline'
								ml={1}
								onClick={() => onChange(check!.suggestion!)}>
								Use {check!.suggestion}
							</Button>
						)}
					</>
				)}
			</Flex>
		</Field.Root>
	);
};

/** One line of the Review step: what was chosen, and a link back to its step. */
const ReviewRow: FC<{ label: string; children: ReactNode; onEdit: () => void }> = ({ label, children, onEdit }) => (
	<Flex
		gap={4}
		py={3}
		borderBottomWidth='1px'
		borderColor='border'
		_last={{ borderBottomWidth: 0 }}
		align='flex-start'>
		<Text
			w={{ base: '96px', md: '140px' }}
			flexShrink={0}
			fontSize='13px'
			color='fg.muted'
			m={0}>
			{label}
		</Text>
		<Box
			flex='1'
			minW={0}
			fontSize='14px'>
			{children}
		</Box>
		<Button
			size='xs'
			variant='ghost'
			onClick={onEdit}>
			Change
		</Button>
	</Flex>
);

/**
 * New project as a page in steps (backend docs/spaces SP-04), like Odoo's setup: the kind, then its name and its own
 * address (<address>.mintapp.dev, checked as it's typed), then what it starts with, then a review and Create.
 * A taken address on Create brings the second step back with a free one to use.
 */
const ProjectWizard: FC<{ initialType?: ProjectType }> = ({ initialType }) => {
	const [step, setStep] = useState(0);
	const [reached, setReached] = useState(0);
	const [type, setType] = useState<ProjectType>(initialType || 'app');
	const [seo, setSeo] = useState(false);
	const [name, setName] = useState('');
	const [address, setAddress] = useState('');
	/** Typed by hand: the name no longer fills it. */
	const [addressTouched, setAddressTouched] = useState(false);
	const [start, setStart] = useState('');
	const [startName, setStartName] = useState('');
	const [domains, setDomains] = useState('');
	const [mediaScope, setMediaScope] = useState<MediaScope>('project');
	const [description, setDescription] = useState('');
	const [create, created] = useCreateProjectMutation();
	const [runCheck, checked] = useLazyCheckProjectAddressQuery();
	const [check, setCheck] = useState<ProjectAddressCheck>();
	const [checking, setChecking] = useState(false);
	// A server from before addresses (docs/spaces) has no check: it picks the address itself, as it always did.
	const [noCheck, setNoCheck] = useState(false);

	useEffect(() => {
		if (initialType) setType(initialType);
	}, [initialType]);

	const projectName = name.trim() || startName;
	// Until it's typed by hand, the address follows the name.
	useEffect(() => {
		if (!addressTouched) setAddress(cleanAddress(projectName).replace(/-+$/, ''));
	}, [projectName, addressTouched]);

	// Asked 300 ms after the last key.
	const latest = useRef('');
	useEffect(() => {
		const value = address.replace(/-+$/, '');
		latest.current = value;
		if (!value) {
			setCheck(undefined);
			setChecking(false);
			return;
		}
		setChecking(true);
		const t = setTimeout(async () => {
			const res = await runCheck(value, false);
			if (latest.current !== value) return;
			if (res.data) setCheck(res.data);
			else if ([400, 404].includes((res.error as any)?.status)) setNoCheck(true);
			setChecking(false);
		}, 300);
		return () => clearTimeout(t);
	}, [address]);

	const forSeo = type === 'website' && seo;
	const hasStartFrom = type !== 'ecommerce' && type !== 'accounting' && !forSeo;
	const finalAddress = address.replace(/-+$/, '');
	const addressOk = noCheck || (!!check && check.address === finalAddress && check.available && !checking);
	const canNext = [true, !!projectName && addressOk, true, true][step];

	const go = (i: number) => {
		setStep(i);
		setReached(r => Math.max(r, i));
		if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
	};

	const submit = async (e?: FormEvent) => {
		e?.preventDefault();
		if (step < STEPS.length - 1) return canNext && go(step + 1);
		const res = await create({
			name: projectName,
			type,
			...(!noCheck && { address: finalAddress }),
			description: description.trim(),
			mediaScope,
			...(type === 'website' && !forSeo && { domains: domainList(domains) }),
			...(forSeo && { edition: 'seo' as const }),
		});
		if ('error' in res) {
			const err: any = res.error;
			// Taken since it was checked: back to the address, with a free one to use.
			if (err?.data?.code === 'address_taken') {
				setCheck({ address: finalAddress, available: false, reason: err.data.message, suggestion: err.data.suggestion });
				go(1);
			}
			return;
		}
		const p = res.data;
		// Where each kind starts (as New project did): a store's setup, SEO / accounting logins, else Get started.
		if (type === 'ecommerce') return openProject(p.publicSlug, '/store/setup');
		if (forSeo) return openProject(p.publicSlug, '/panel-admins');
		if (type === 'accounting') return openProject(p.publicSlug, '/panel-users');
		openProject(p.publicSlug, `/get-started${start === 'own' ? '?start=own' : start ? `?template=${encodeURIComponent(start)}` : ''}`);
	};

	const kind = TYPES.find(t => t.value === type)!;
	const tone = TONES[TONE_ORDER[step]];

	return (
		<Flex
			as='form'
			// @ts-ignore — Flex as form
			onSubmit={submit}
			direction='column'
			gap={5}
			maxW='860px'
			mx='auto'
			w='full'
			pt={2}
			pb={10}>
			<Box>
				<Text
					fontSize='22px'
					fontWeight='600'
					m={0}>
					New project
				</Text>
				<Text
					fontSize='13.5px'
					color='fg.muted'
					m={0}>
					A project holds its own models, pages, sidebar and dashboard — and its own address for the people who use it.
				</Text>
			</Box>

			<StepBar
				step={step}
				reached={reached}
				onPick={go}
			/>

			<Box
				borderWidth='1px'
				borderColor='border'
				borderRadius='xl'
				bg='bg.panel'
				p={{ base: 4, md: 6 }}
				borderTopWidth='3px'
				borderTopColor={tone.solid}>
				{step === 0 && (
					<Flex
						direction='column'
						gap={4}>
						<StepTitle
							title='What are you making?'
							body='Pick its kind. It can’t change later, so pick what it mostly is.'
						/>
						<Grid
							templateColumns={{ base: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' }}
							gap={3}>
							{TYPES.map(t => {
								const on = type === t.value;
								const kt = TONES[KIND_TONE[t.value] || 'emerald'];
								return (
									<Flex
										key={t.value}
										as='button'
										// @ts-ignore — Flex as button
										type='button'
										aria-pressed={on}
										onClick={() => {
											if (t.value === type) return;
											setType(t.value);
											setSeo(false);
											setStart('');
											setStartName('');
										}}
										direction='column'
										align='flex-start'
										gap={2}
										p={4}
										textAlign='left'
										borderRadius='lg'
										borderWidth={on ? '2px' : '1px'}
										borderColor={on ? 'accent.solid' : 'border'}
										m={on ? 0 : '1px'}
										bg={on ? 'bg.subtle' : 'bg.panel'}
										cursor='pointer'
										_hover={{ bg: 'bg.muted' }}>
										<Flex
											align='center'
											justify='center'
											w='34px'
											h='34px'
											borderRadius='md'
											bg={kt.soft}
											color={kt.fg}>
											{t.icon}
										</Flex>
										<Text
											fontSize='15px'
											fontWeight='600'
											m={0}>
											{t.title}
										</Text>
										<Text
											fontSize='12.5px'
											color='fg.muted'
											m={0}>
											{t.hint}
										</Text>
									</Flex>
								);
							})}
						</Grid>
						{type === 'website' && (
							<Box>
								<Flex
									align='baseline'
									justify='space-between'
									gap={2}>
									<Text {...labelCss}>The site</Text>
									<GuideLink section='mint-seo' />
								</Flex>
								<SegmentGroup.Root
									size='sm'
									mt={1.5}
									value={seo ? 'seo' : 'mint'}
									onValueChange={d => {
										setSeo(d.value === 'seo');
										setStart('');
										setStartName('');
									}}
									w='fit-content'>
									<SegmentGroup.Indicator />
									<SegmentGroup.Items
										items={[
											{ value: 'mint', label: 'Made in Mint' },
											{ value: 'seo', label: 'SEO for a site I already have' },
										]}
									/>
								</SegmentGroup.Root>
								<Text
									{...helperCss}
									mt={1.5}>
									{seo
										? `Mint SEO: the people who look after the site sign in at ${SEO_URL.replace(/^https?:\/\//, '')} with logins you make next. The site stays where it is.`
										: 'Pages, content and settings made here, served to your site through its site API.'}
								</Text>
							</Box>
						)}
						{type === 'accounting' && (
							<Text {...helperCss}>{`Mint Accounting: the people who keep the books sign in at ${ACCOUNTING_URL.replace(/^https?:\/\//, '')} with logins you make next.`}</Text>
						)}
					</Flex>
				)}

				{step === 1 && (
					<Flex
						direction='column'
						gap={5}>
						<StepTitle
							title='Name it, and pick its address'
							body={`Its own address is where the people you give logins to sign in — like thinkcrypt-website.${SPACE_DOMAIN}. Each address is one project’s, across Mint.`}
						/>
						<Field.Root required>
							<Field.Label {...labelCss}>Name</Field.Label>
							<Input
								size='sm'
								value={name}
								autoFocus
								maxLength={80}
								placeholder={startName || (type === 'website' ? 'e.g. Thinkcrypt Website' : 'e.g. Customer portal')}
								onChange={e => setName(e.target.value)}
							/>
						</Field.Root>
						<AddressField
							value={address}
							check={check}
							checking={checking || checked.isFetching}
							noCheck={noCheck}
							onChange={v => {
								setAddressTouched(true);
								setAddress(v);
							}}
						/>
					</Flex>
				)}

				{step === 2 && (
					<Flex
						direction='column'
						gap={5}>
						<StepTitle
							title='How it starts'
							body='All of these can be changed later in Project settings.'
						/>
						{hasStartFrom && (
							<StartFrom
								type={type}
								value={start}
								onChange={(v, t) => {
									setStart(v);
									setStartName(t?.name || '');
								}}
							/>
						)}
						{type === 'website' && !forSeo && (
							<Field.Root>
								<Field.Label {...labelCss}>Domains</Field.Label>
								<Input
									size='sm'
									value={domains}
									placeholder='example.com, www.example.com'
									onChange={e => setDomains(e.target.value)}
								/>
								<Field.HelperText {...helperCss}>Where the site runs. Analytics only counts visits from these. You can add them later.</Field.HelperText>
							</Field.Root>
						)}
						<Box>
							<Text {...labelCss}>Media library</Text>
							<SegmentGroup.Root
								size='sm'
								mt={1.5}
								value={mediaScope}
								onValueChange={d => setMediaScope((d.value as MediaScope) || 'project')}
								w='fit-content'>
								<SegmentGroup.Indicator />
								<SegmentGroup.Items
									items={[
										{ value: 'project', label: 'This project only' },
										{ value: 'organization', label: 'Shared with the organization' },
									]}
								/>
							</SegmentGroup.Root>
							<Text
								{...helperCss}
								mt={1.5}>
								{mediaScope === 'organization'
									? 'Uses the organization’s shared library — the same images and files as every project that shares it.'
									: 'Its own images and files, apart from the other projects.'}
							</Text>
						</Box>
						<Field.Root>
							<Field.Label {...labelCss}>Description</Field.Label>
							<Textarea
								size='sm'
								rows={2}
								maxLength={500}
								value={description}
								placeholder='What it’s for (optional)'
								onChange={e => setDescription(e.target.value)}
							/>
						</Field.Root>
					</Flex>
				)}

				{step === 3 && (
					<Flex
						direction='column'
						gap={3}>
						<StepTitle
							title='Check and create'
							body='Nothing is made until you press Create project.'
						/>
						<Box>
							<ReviewRow
								label='Kind'
								onEdit={() => go(0)}>
								<Flex
									align='center'
									gap={2}>
									{forSeo ? <Search size={16} /> : kind.icon}
									{forSeo ? 'Mint SEO (a site you already have)' : kind.title}
								</Flex>
							</ReviewRow>
							<ReviewRow
								label='Name'
								onEdit={() => go(1)}>
								{projectName}
							</ReviewRow>
							<ReviewRow
								label='Address'
								onEdit={() => go(1)}>
								<Text
									fontFamily='mono'
									fontSize='13px'
									m={0}
									wordBreak='break-all'>
									{noCheck ? 'Made from the name when it’s created' : `https://${finalAddress}.${SPACE_DOMAIN}`}
								</Text>
							</ReviewRow>
							{hasStartFrom && (
								<ReviewRow
									label='Starts from'
									onEdit={() => go(2)}>
									{start === 'own' ? 'Set it up yourself' : startName || 'Choose on Get started'}
								</ReviewRow>
							)}
							{type === 'website' && !forSeo && (
								<ReviewRow
									label='Domains'
									onEdit={() => go(2)}>
									{domainList(domains).join(', ') || <Text color='fg.muted'>None yet</Text>}
								</ReviewRow>
							)}
							<ReviewRow
								label='Media'
								onEdit={() => go(2)}>
								{mediaScope === 'organization' ? 'Shared with the organization' : 'This project only'}
							</ReviewRow>
							{description.trim() && (
								<ReviewRow
									label='Description'
									onEdit={() => go(2)}>
									{description.trim()}
								</ReviewRow>
							)}
						</Box>
						{created.error && !((created.error as any)?.data?.code === 'address_taken') && (
							<Text
								role='alert'
								fontSize='13px'
								color='red.fg'
								m={0}>
								{errorText(created.error)}
							</Text>
						)}
					</Flex>
				)}
			</Box>

			<Flex
				justify='space-between'
				align='center'
				gap={3}
				position='sticky'
				bottom={0}
				py={3}
				bg='bg'
				borderTopWidth='1px'
				borderColor='border'>
				<Flex gap={2}>
					<DiscardButton onClick={() => (window.location.href = '/projects')}>Cancel</DiscardButton>
					{step > 0 && (
						<Button
							variant='outline'
							size='sm'
							onClick={() => go(step - 1)}>
							<ArrowLeft size={15} />
							Back
						</Button>
					)}
				</Flex>
				<Flex
					align='center'
					gap={3}>
					<Text
						fontSize='12.5px'
						color='fg.muted'
						m={0}
						display={{ base: 'none', sm: 'block' }}>
						Step {step + 1} of {STEPS.length}
					</Text>
					<Button
						{...(styles.MODAL_BUTTON as any)}
						type='submit'
						disabled={!canNext}
						loading={created.isLoading}>
						{step < STEPS.length - 1 ? (
							<>
								Next
								<ArrowRight size={15} />
							</>
						) : (
							'Create project'
						)}
					</Button>
				</Flex>
			</Flex>
		</Flex>
	);
};

const StepTitle: FC<{ title: string; body: string }> = ({ title, body }) => (
	<Box>
		<Text
			fontSize='17px'
			fontWeight='600'
			m={0}>
			{title}
		</Text>
		<Text
			fontSize='13px'
			color='fg.muted'
			m={0}>
			{body}
		</Text>
	</Box>
);

export default ProjectWizard;
