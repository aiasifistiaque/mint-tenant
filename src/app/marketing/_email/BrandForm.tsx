'use client';

import { FC, useEffect, useMemo, useState } from 'react';
import { Box, Button, Flex, Grid, Image, Skeleton, Text } from '@chakra-ui/react';
import { Dropdown, ErrorState, Panel } from '@/components/library/cl';
import { useGetEmailBrandQuery, useGetEmailProductsQuery, useSaveEmailBrandMutation } from '@/components/library/store/services/marketingApi';
import type { EmailBrandView, MarketingView } from '@/components/library/store/services/marketingApi';
import { LinkButton, Note, ok } from '../_components/ui';
import { errorText } from '../_lib/format';
import { ColorField, Field, LinkField, PictureButton, Size, Words } from './controls';
import { READABLE, contrast, whyOf } from './draw';
import EmailView from './EmailView';
import { SocialLinks } from './Settings';
import { FONTS, type Brand, type EmailDoc } from './types';

/** The look every email starts with (backend docs/marketing/EMAIL_SMS.md E8, ES-12): only what's changed here is kept; the rest follows the project's email design. */

const SAMPLE: EmailDoc = {
	version: 1,
	settings: {},
	rows: [
		{ id: 'a', layout: '1', columns: [{ blocks: [{ id: 'a1', type: 'header' }] }] },
		{
			id: 'b',
			layout: '1',
			columns: [
				{
					blocks: [
						{ id: 'b1', type: 'heading', text: 'This is how your emails look', level: 1 },
						{ id: 'b2', type: 'text', html: '<p>Hi Rahim,</p><p>Your logo, colours and font are in every email you make, so you only have to write. This is <a href="https://example.com">what a link looks like</a>.</p>' },
						{ id: 'b3', type: 'button', label: 'A button', href: 'https://example.com', align: 'left' },
					],
				},
			],
		},
		{ id: 'c', layout: '1', background: 'soft', columns: [{ blocks: [{ id: 'c1', type: 'text', align: 'center', html: '<p>A light tint of your brand colour</p>' }] }] },
		{ id: 'd', layout: '1', columns: [{ blocks: [{ id: 'd1', type: 'footer' }] }] },
	],
};

const COLORS: [keyof Brand, string][] = [
	['button', 'Brand colour, for buttons'],
	['buttonText', 'Words on buttons'],
	['header', 'Logo bar'],
	['headerText', 'Words on the logo bar'],
];
const MORE: [keyof Brand, string][] = [
	['heading', 'Headings'],
	['text', 'Words'],
	['link', 'Links'],
	['card', 'Email background'],
	['page', 'Around the email'],
];

const Form: FC<{ data: EmailBrandView; view: MarketingView }> = ({ data, view }) => {
	const [own, setOwn] = useState<Partial<Brand>>(data.own);
	const [more, setMore] = useState(false);
	const [wrong, setWrong] = useState('');
	const [save, saving] = useSaveEmailBrandMutation();
	const { data: store } = useGetEmailProductsQuery('');
	useEffect(() => setOwn(data.own), [data.own]);
	const base = data.standard;
	// As the backend merges them (marketing/email/brand.ts): links follow the brand colour.
	const brand = useMemo<Brand>(() => ({ ...base, ...own, ...(own.button && !own.link && { link: own.button }) }), [base, own]);
	const set = (patch: Partial<Record<keyof Brand, any>>) => setOwn(was => Object.fromEntries(Object.entries({ ...was, ...patch }).filter(([, v]) => v !== undefined)) as Partial<Brand>);
	/** Words on a new background stay readable without another choice to make. */
	const back = (bg: 'button' | 'header', words: 'buttonText' | 'headerText') => (v?: string) => {
		const on = v || (base[bg] as string);
		const best = contrast('#ffffff', on) >= contrast('#111827', on) ? '#ffffff' : '#111827';
		set({ [bg]: v, ...(contrast(brand[words] as string, on) < READABLE && { [words]: best }) });
	};
	const dirty = JSON.stringify(own) !== JSON.stringify(data.own);
	const [products, setProducts] = useState(data.own.products || '');
	const submit = async () => {
		setWrong('');
		const keys = [...new Set([...Object.keys(data.own), ...Object.keys(own), 'products'])] as (keyof Brand)[];
		const body = Object.fromEntries(keys.map(k => [k, k === 'products' ? products.trim() : k === 'social' ? (own.social || []).filter(s => s.name || s.url) : own[k] ?? null]));
		try {
			await save(body).unwrap();
			ok('Brand saved', 'Every email that follows it has the new look.');
		} catch (e) {
			setWrong(errorText(e));
		}
	};
	const color = ([k, name]: [keyof Brand, string]) => (
		<ColorField key={k} label={name} value={own[k] as string} shown={brand[k] as string} usual='Reset' onChange={k === 'button' ? back('button', 'buttonText') : k === 'header' ? back('header', 'headerText') : v => set({ [k]: v })} />
	);
	const off = !view.can.write;
	return (
		<Grid templateColumns={{ base: '1fr', lg: 'minmax(0, 1fr) minmax(0, 460px)' }} gap={5} alignItems='start'>
			<Flex as='fieldset' direction='column' gap={4} minW={0} {...({ disabled: off } as any)}>
				<Panel title='Logo and colours'>
					<Flex direction='column' gap={5}>
						<Flex align='center' gap={4} wrap='wrap'>
							{brand.logo && (
								<Flex align='center' justify='center' h='64px' minW='120px' px={3} borderRadius='md' borderWidth='1px' borderColor='border' style={{ background: brand.header }}>
									<Image src={brand.logo} alt='Your logo' maxH='48px' maxW='200px' objectFit='contain' />
								</Flex>
							)}
							<PictureButton folder='logos' onPick={logo => set({ logo })}>
								{brand.logo ? 'Change logo' : 'Upload your logo'}
							</PictureButton>
							{own.logo && (
								<Button size='xs' variant='ghost' color='fg.muted' onClick={() => set({ logo: undefined })}>
									{base.logo ? 'Use the project’s logo' : 'Remove'}
								</Button>
							)}
							<Box w='130px'>
								<Size label='Logo height' value={own.logoHeight} usual={base.logoHeight} min={16} max={160} onChange={logoHeight => set({ logoHeight })} />
							</Box>
						</Flex>
						<Grid templateColumns={{ base: '1fr', sm: '1fr 1fr' }} gap={4}>
							{COLORS.map(color)}
							{more && MORE.map(color)}
						</Grid>
						<Button size='xs' variant='ghost' alignSelf='flex-start' aria-expanded={more} onClick={() => setMore(!more)}>
							{more ? 'Fewer colours' : 'More colours'}
						</Button>
						<Grid templateColumns={{ base: '1fr', sm: '1fr 1fr' }} gap={4}>
							<Field label='Font' hint='These are the fonts every email app has.'>
								<Dropdown value={brand.font} onChange={font => set({ font: font === base.font ? undefined : font })} items={Object.entries(FONTS).map(([value, f]) => ({ value, label: f.label }))} />
							</Field>
							<Size label='Round corners of buttons' value={own.radius} usual={base.radius} min={0} max={40} onChange={radius => set({ radius })} />
						</Grid>
					</Flex>
				</Panel>
				<Panel title='Links' subtitle='Put into new emails for you.'>
					<Flex direction='column' gap={5}>
						<LinkField label='Your website' value={own.website} placeholder={base.website || 'https://yourshop.com'} hint='Where the logo and new buttons go.' onChange={website => set({ website })} />
						{store?.store && <Words label='Your product page' value={products} placeholder='https://yourshop.com/products/{id}' max={500} hint='Open one of your products on your website and copy its address. Put {id} where the product’s own part is.' onChange={v => setProducts(v || '')} />}
						<Field label='Your social pages'>
							<SocialLinks links={own.social || []} onChange={social => set({ social: social.length ? social : undefined })} />
						</Field>
					</Flex>
				</Panel>
				<Panel title='Footer' subtitle='At the end of every email.'>
					<Flex direction='column' gap={5}>
						<Field label='Your business'>
							<Text fontSize='13px'>{brand.name}</Text>
							<Text fontSize='13px' color={brand.address ? 'fg.muted' : 'red.fg'} whiteSpace='pre-wrap'>
								{brand.address || 'No address yet. Emails to many people have to show one.'}
							</Text>
							{view.can.setup && (
								<LinkButton href='/marketing/settings' size='xs' variant='outline' mt={2}>
									Change it in Settings
								</LinkButton>
							)}
						</Field>
						<Words label='Why people get your emails' value={own.why} placeholder={whyOf(brand)} max={300} onChange={why => set({ why })} />
						<Words label='Words of the unsubscribe link' value={own.unsubscribe} placeholder='Unsubscribe' max={60} onChange={unsubscribe => set({ unsubscribe })} />
					</Flex>
				</Panel>
				{wrong && <Note tone='error'>{wrong}</Note>}
				{!off && (
					<Button size='sm' px={4} alignSelf='flex-start' loading={saving.isLoading} disabled={!dirty && products === (data.own.products || '')} onClick={submit}>
						Save brand
					</Button>
				)}
			</Flex>
			<Box position={{ lg: 'sticky' }} top={{ lg: '72px' }} borderWidth='1px' borderColor='border' borderRadius='lg' overflow='hidden'>
				<EmailView doc={SAMPLE} brand={brand} label='How your emails look' />
			</Box>
		</Grid>
	);
};

const BrandForm: FC<{ view: MarketingView }> = ({ view }) => {
	const { data, error, refetch } = useGetEmailBrandQuery();
	if (error && !data) return <ErrorState error={error} message={errorText(error)} onRetry={refetch} />;
	return data ? <Form data={data} view={view} /> : <Skeleton h='420px' />;
};

export default BrandForm;
