'use client';

import { FC, ReactNode, useContext, useState } from 'react';
import NextLink from 'next/link';
import { Box, Button, Flex, IconButton, Image, Input, Link, Text, Textarea } from '@chakra-ui/react';
import { ArrowDown, ArrowUp, Bookmark, Crop, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import GuideLink from '@/components/library/tenant/GuideLink';
import { Dropdown } from '@/components/library/cl';
import { projectHref } from '@/components/library/config/lib/constants/panel';
import { useGetEmailProductsQuery } from '@/components/library/store/services/marketingApi';
import { ColorField, Field, LayoutPick, LinkField, LookContext, PictureButton, Side, Size, Toggle, Words } from './controls';
import { frameOf, headingSize, lookOf, paddingOf, phoneSize, whyOf } from './draw';
import { isTheme, themesFor, withTheme } from './looks';
import ProductPicker from './ProductPicker';
import { FONTS, sidesOf, type Block, type Brand, type Column, type EmailSettings, type Hide, type Layout, type Padding, type Picture, type Point, type Product, type Row, type Sides } from './types';

/** The panel beside the email: what's picked, or the look of the whole when nothing is (backend docs/marketing/EMAIL_SMS.md E9). */

const Group: FC<{ title?: string; children: ReactNode }> = ({ title, children }) => (
	<Flex direction='column' gap={4} py={4} borderTopWidth='1px' borderColor='border.muted' _first={{ borderTopWidth: 0, pt: 0 }}>
		{title && (
			<Text fontSize='13px' fontWeight='600'>
				{title}
			</Text>
		)}
		{children}
	</Flex>
);
const Pair: FC<{ children: ReactNode }> = ({ children }) => (
	<Box display='grid' gridTemplateColumns='1fr 1fr' gap={3}>
		{children}
	</Box>
);
const Pick: FC<{ label: string; value: any; options: [any, string][]; onChange: (v: string) => void }> = ({ label, value, options, onChange }) => <Field label={label}><Dropdown value={String(value)} onChange={onChange} items={options.map(([v, l]) => ({ value: String(v), label: l }))} /></Field>;

const moved = <T,>(list: T[], i: number, by: number) => {
	const next = [...list];
	[next[i], next[i + by]] = [next[i + by], next[i]];
	return next;
};

/** One thing of a list: its picture, and move, open and remove. */
const Item: FC<{ i: number; of: number; image?: string; title: string; open: boolean; onOpen: () => void; onMove: (by: number) => void; onRemove: () => void; children: ReactNode }> = ({ i, of, image, title, open, onOpen, onMove, onRemove, children }) => (
	<Box borderWidth='1px' borderColor='border' borderRadius='md'>
		<Flex align='center' gap={2} p={1.5}>
			{image ? <Image src={image} alt='' boxSize='32px' objectFit='cover' borderRadius='sm' flexShrink={0} /> : <Box boxSize='32px' bg='bg.muted' borderRadius='sm' flexShrink={0} />}
			<Text as='button' flex={1} minW={0} fontSize='12.5px' textAlign='left' lineClamp={1} aria-expanded={open} onClick={onOpen} _hover={{ textDecoration: 'underline' }}>
				{title}
			</Text>
			<IconButton size='2xs' variant='ghost' aria-label={`Move ${title} up`} disabled={!i} onClick={() => onMove(-1)}>
				<ArrowUp size={12} />
			</IconButton>
			<IconButton size='2xs' variant='ghost' aria-label={`Move ${title} down`} disabled={i === of - 1} onClick={() => onMove(1)}>
				<ArrowDown size={12} />
			</IconButton>
			<IconButton size='2xs' variant='ghost' aria-label={`Remove ${title}`} onClick={onRemove}>
				<X size={12} />
			</IconButton>
		</Flex>
		{open && (
			<Flex direction='column' gap={3} p={3} borderTopWidth='1px' borderColor='border.muted'>
				{children}
			</Flex>
		)}
	</Box>
);

const Products: FC<{ block: Extract<Block, { type: 'products' }>; set: Set }> = ({ block, set }) => {
	const [picking, setPicking] = useState(false);
	const [open, setOpen] = useState(-1);
	const { data } = useGetEmailProductsQuery('');
	const items = block.items;
	const put = (i: number, patch: Partial<Product>) => set({ items: items.map((p, n) => (n === i ? { ...p, ...patch } : p)) }, 'items');
	return (
		<Group>
			<Flex gap={2} wrap='wrap'>
				{data?.store && (
					<Button size='xs' px={3} disabled={items.length >= 12} onClick={() => setPicking(true)}>
						<ShoppingBag size={13} />
						Choose from your store
					</Button>
				)}
				<Button
					size='xs'
					px={3}
					variant='outline'
					disabled={items.length >= 12}
					onClick={() => {
						set({ items: [...items, { title: '' }] });
						setOpen(items.length);
					}}>
					<Plus size={13} />
					Add by hand
				</Button>
			</Flex>
			{items.length > 0 && (
				<Flex direction='column' gap={2}>
					{items.map((p, i) => (
						<Item key={i} i={i} of={items.length} image={p.image} title={p.title || 'New product'} open={open === i} onOpen={() => setOpen(open === i ? -1 : i)} onMove={by => set({ items: moved(items, i, by) })} onRemove={() => set({ items: items.filter((_, n) => n !== i) })}>
							<PictureButton onPick={image => put(i, { image })}>{p.image ? 'Change picture' : 'Choose a picture'}</PictureButton>
							<Words label='Name' value={p.title} onChange={v => put(i, { title: v || '' })} />
							<Pair>
								<Words label='Price' value={p.price} placeholder='৳420' max={40} onChange={v => put(i, { price: v })} />
								<Words label='Old price' value={p.was} placeholder='৳500' max={40} onChange={v => put(i, { was: v })} />
							</Pair>
							<LinkField value={p.href} onChange={href => put(i, { href })} />
						</Item>
					))}
				</Flex>
			)}
			<Pick label='In a row' value={block.columns || 2} options={[[1, 'One, picture beside the words'], [2, 'Two'], [3, 'Three']]} onChange={v => set({ columns: Number(v) as any })} />
			<Words label='Button under each' value={block.button} placeholder='No button' max={60} hint='Shows on products that have a link.' onChange={button => set({ button }, 'button')} />
			<Side value={block.align} usual={(block.columns || 2) > 1 ? 'center' : 'left'} onChange={align => set({ align })} />
			<ProductPicker open={picking} room={12 - items.length} onClose={() => setPicking(false)} onPick={more => set({ items: [...items, ...more] })} />
		</Group>
	);
};

const Gallery: FC<{ block: Extract<Block, { type: 'gallery' }>; set: Set }> = ({ block, set }) => {
	const [open, setOpen] = useState(-1);
	const images = block.images;
	const put = (i: number, patch: Partial<Picture>) => set({ images: images.map((p, n) => (n === i ? { ...p, ...patch } : p)) }, 'images');
	return (
		<Group>
			<PictureButton mark={block.id} onPick={() => undefined} onPickMany={urls => set({ images: [...images, ...urls.map(src => ({ src, alt: '' }))].slice(0, 18) })}>
				Add pictures
			</PictureButton>
			{images.map((p, i) => (
				<Item key={i} i={i} of={images.length} image={p.src} title={p.alt || `Picture ${i + 1}`} open={open === i} onOpen={() => setOpen(open === i ? -1 : i)} onMove={by => set({ images: moved(images, i, by) })} onRemove={() => set({ images: images.filter((_, n) => n !== i) })}>
					<Words label='What it shows' value={p.alt} max={300} onChange={v => put(i, { alt: v || '' })} />
					<LinkField value={p.href} onChange={href => put(i, { href })} />
				</Item>
			))}
			<Pick label='In a row' value={block.columns || 3} options={[[2, 'Two'], [3, 'Three']]} onChange={v => set({ columns: Number(v) as any })} />
		</Group>
	);
};

export const SocialLinks: FC<{ links: { name: string; url: string }[]; onChange: (links: { name: string; url: string }[]) => void }> = ({ links, onChange }) => (
	<Flex direction='column' gap={3}>
		{links.map((l, i) => (
			<Flex key={i} gap={2} align='flex-start'>
				<Input size='sm' w='38%' aria-label={`Page ${i + 1}: name`} placeholder='Facebook' maxLength={40} value={l.name} onChange={e => onChange(links.map((x, n) => (n === i ? { ...x, name: e.target.value } : x)))} />
				<Box flex={1}>
					<LinkField label='' name={`Page ${i + 1}: link`} value={l.url} placeholder='facebook.com/yourpage' onChange={url => onChange(links.map((x, n) => (n === i ? { ...x, url: url || '' } : x)))} />
				</Box>
				<IconButton size='xs' mt={0.5} variant='ghost' aria-label={`Remove ${l.name || 'this page'}`} onClick={() => onChange(links.filter((_, n) => n !== i))}>
					<X size={13} />
				</IconButton>
			</Flex>
		))}
		<Button size='xs' px={3} variant='outline' alignSelf='flex-start' disabled={links.length >= 10} onClick={() => onChange([...links, { name: '', url: '' }])}>
			<Plus size={13} />
			Add a page
		</Button>
	</Flex>
);

const Points: FC<{ block: Extract<Block, { type: 'points' }>; set: Set }> = ({ block, set }) => {
	const [open, setOpen] = useState(0);
	const look = useContext(LookContext)!;
	const items = block.items;
	const put = (i: number, patch: Partial<Point>) => set({ items: items.map((p, n) => (n === i ? { ...p, ...patch } : p)) }, `items.${i}.${Object.keys(patch)[0]}`);
	return (
		<Group>
			{items.map((p, i) => (
				<Item key={i} i={i} of={items.length} image={p.image} title={[!block.numbers && !p.image && p.icon, p.title || `Point ${i + 1}`].filter(Boolean).join(' ')} open={open === i} onOpen={() => setOpen(open === i ? -1 : i)} onMove={by => set({ items: moved(items, i, by) })} onRemove={() => set({ items: items.filter((_, n) => n !== i) })}>
					<Words label='Title' value={p.title} onChange={v => put(i, { title: v || '' })} />
					<Field label='Text'>
						<Textarea size='sm' rows={2} aria-label='Text' maxLength={600} value={p.text || ''} onChange={e => put(i, { text: e.target.value || undefined })} />
					</Field>
					{!block.numbers && (
						<Flex gap={2} align='flex-end'>
							<Box w='90px'>
								<Words label='Emoji' value={p.icon} max={16} onChange={icon => put(i, { icon })} />
							</Box>
							<PictureButton onPick={image => put(i, { image })}>{p.image ? 'Change picture' : 'Or a picture'}</PictureButton>
							{p.image && (
								<IconButton size='xs' variant='ghost' aria-label='Remove the picture' onClick={() => put(i, { image: undefined })}>
									<X size={13} />
								</IconButton>
							)}
						</Flex>
					)}
				</Item>
			))}
			<Button
				size='xs'
				px={3}
				variant='outline'
				alignSelf='flex-start'
				disabled={items.length >= 12}
				onClick={() => {
					set({ items: [...items, { icon: items[items.length - 1]?.icon || '✅', title: '' }] });
					setOpen(items.length);
				}}>
				<Plus size={13} />
				Add a point
			</Button>
			<Toggle label='Number them, for steps' checked={!!block.numbers} onChange={numbers => set({ numbers: numbers || undefined })} />
			{block.numbers && <ColorField label='Colour of the numbers' tones value={block.color} shown={look.button} onChange={color => set({ color }, 'color')} />}
		</Group>
	);
};

const TableCells: FC<{ block: Extract<Block, { type: 'table' }>; set: Set }> = ({ block, set }) => {
	const wide = Math.max(1, ...block.rows.map(r => r.length));
	const rows = block.rows.map(r => Array.from({ length: wide }, (_, i) => r[i] || ''));
	return (
		<Group>
			<Box overflowX='auto'>
				<Flex direction='column' gap={1.5} minW={wide > 3 ? '360px' : undefined}>
					{rows.map((r, i) => (
						<Flex key={i} gap={1} align='center'>
							{r.map((c, n) => (
								<Input key={n} size='xs' flex={1} minW={0} px={2} aria-label={`Row ${i + 1}, column ${n + 1}`} fontWeight={block.head && !i ? '600' : undefined} maxLength={300} value={c} onChange={e => set({ rows: rows.map((x, k) => (k === i ? x.map((y, m) => (m === n ? e.target.value : y)) : x)) }, `cell.${i}.${n}`)} />
							))}
							<IconButton size='2xs' variant='ghost' aria-label={`Remove row ${i + 1}`} disabled={rows.length < 2} onClick={() => set({ rows: rows.filter((_, k) => k !== i) })}>
								<X size={12} />
							</IconButton>
						</Flex>
					))}
				</Flex>
			</Box>
			<Flex gap={2} wrap='wrap'>
				<Button size='xs' px={2.5} variant='outline' disabled={rows.length >= 40} onClick={() => set({ rows: [...rows, Array(wide).fill('')] })}>
					<Plus size={13} />
					Row
				</Button>
				<Button size='xs' px={2.5} variant='outline' disabled={wide >= 5} onClick={() => set({ rows: rows.map(r => [...r, '']) })}>
					<Plus size={13} />
					Column
				</Button>
				<Button size='xs' px={2.5} variant='ghost' disabled={wide < 2} onClick={() => set({ rows: rows.map(r => r.slice(0, -1)) })}>
					Remove the last column
				</Button>
			</Flex>
			<Toggle label='The first row is headings' checked={!!block.head} onChange={head => set({ head: head || undefined })} />
			<Toggle label='The last column at the right, for prices' checked={!!block.ends} onChange={ends => set({ ends: ends || undefined })} />
			<Toggle label='Shade every other row' checked={!!block.stripes} onChange={stripes => set({ stripes: stripes || undefined })} />
			<Size label='Letter size' value={block.size} usual={14} min={11} max={24} onChange={size => set({ size }, 'size')} />
		</Group>
	);
};

const MenuLinks: FC<{ block: Extract<Block, { type: 'menu' }>; set: Set }> = ({ block, set }) => {
	const look = useContext(LookContext)!;
	const links = block.links;
	return (
		<Group>
			{links.map((l, i) => (
				<Flex key={i} gap={2} align='flex-start'>
					<Input size='sm' w='38%' aria-label={`Link ${i + 1}: words`} placeholder='Shop' maxLength={40} value={l.label} onChange={e => set({ links: links.map((x, n) => (n === i ? { ...x, label: e.target.value } : x)) }, `label.${i}`)} />
					<Box flex={1}>
						<LinkField label='' name={`Link ${i + 1}: address`} value={l.href} onChange={href => set({ links: links.map((x, n) => (n === i ? { ...x, href } : x)) }, `href.${i}`)} />
					</Box>
					<IconButton size='xs' mt={0.5} variant='ghost' aria-label={`Remove ${l.label || 'this link'}`} onClick={() => set({ links: links.filter((_, n) => n !== i) })}>
						<X size={13} />
					</IconButton>
				</Flex>
			))}
			<Button size='xs' px={3} variant='outline' alignSelf='flex-start' disabled={links.length >= 8} onClick={() => set({ links: [...links, { label: '' }] })}>
				<Plus size={13} />
				Add a link
			</Button>
			<Size label='Letter size' value={block.size} usual={14} min={11} max={24} onChange={size => set({ size }, 'size')} />
			<Side value={block.align} usual='center' onChange={align => set({ align })} />
			<ColorField label='Colour' tones value={block.color} shown={look.heading} onChange={color => set({ color }, 'color')} />
		</Group>
	);
};

/** An ISO time as a field shows it, in the clock of whoever writes the email. */
const localOf = (iso?: string) => {
	const d = iso ? new Date(iso) : null;
	return d && !Number.isNaN(d.getTime()) ? new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : '';
};

/** A footer's own words as plain lines; the design keeps them as paragraphs. */
const plainOfHtml = (html = '') => html.replace(/<br>/g, '\n').replace(/<\/p>\s*<p>/g, '\n\n').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const htmlOfPlain = (text: string) => text.split(/\n\n/).map(p => `<p>${p.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>')}</p>`).join('');

/** `key`: typing in one field is one step to undo. */
type Set = (patch: Record<string, any>, key?: string) => void;

/** Size, on a phone too, and the space between lines. */
const Letters: FC<{ b: { size?: number; phone?: number; line?: number }; size: number; usual: number; line: number; set: Set }> = ({ b, size, usual, line, set }) => (
	<>
		<Pair>
			<Size label='Letter size' value={b.size} usual={usual} min={11} max={80} onChange={v => set({ size: v }, 'size')} />
			<Size label='On a phone' value={b.phone} usual={phoneSize(size) || size} min={11} max={60} onChange={v => set({ phone: v }, 'phone')} />
		</Pair>
		<Size label='Space between lines' value={b.line} usual={line} min={90} max={240} unit='%' onChange={v => set({ line: v }, 'line')} />
	</>
);

const Own: FC<{ b: Block; set: Set; brand: Brand; onEditPicture?: () => void }> = ({ b, set, brand, onEditPicture }) => {
	const look = useContext(LookContext)!;
	switch (b.type) {
		case 'heading':
			return (
				<Group>
					<Pick label='Size' value={b.level || 2} options={[[1, 'Large'], [2, 'Medium'], [3, 'Small']]} onChange={v => set({ level: Number(v), size: undefined })} />
					<Letters b={b} size={headingSize(b)} usual={headingSize({ level: b.level })} line={130} set={set} />
					<Size label='Space between letters' value={b.spacing} usual={0} min={0} max={12} onChange={spacing => set({ spacing: spacing || undefined }, 'spacing')} />
					<Flex gap={5} wrap='wrap'>
						<Toggle label='CAPITALS' checked={!!b.caps} onChange={caps => set({ caps: caps || undefined })} />
						<Toggle label='Not bold' checked={!!b.thin} onChange={thin => set({ thin: thin || undefined })} />
					</Flex>
					<Side value={b.align} onChange={align => set({ align })} />
					<ColorField label='Colour' tones value={b.color} shown={look.heading} onChange={color => set({ color }, 'color')} />
				</Group>
			);
		case 'text':
			return (
				<Group>
					<Letters b={b} size={b.size || look.size} usual={look.size} line={160} set={set} />
					<Side value={b.align} onChange={align => set({ align })} />
					<ColorField label='Colour' tones value={b.color} shown={look.text} onChange={color => set({ color }, 'color')} />
				</Group>
			);
		case 'image':
			return (
				<Group>
					{b.src && <Image src={b.src} alt='' maxH='140px' objectFit='contain' borderRadius='md' bg='bg.muted' />}
					<PictureButton mark={b.id} variant={b.src ? 'outline' : 'solid'} onPick={src => set({ src })}>
						{b.src ? 'Change picture' : 'Choose a picture'}
					</PictureButton>
					{b.src && onEditPicture && (
						<Button size='xs' px={3} variant='outline' alignSelf='flex-start' onClick={onEditPicture}>
							<Crop size={13} />
							Crop, turn or flip
						</Button>
					)}
					<Words label='What it shows' value={b.alt} max={300} placeholder='Green tea in a glass cup' hint='Read out to people who can’t see it, and shown when pictures are off.' onChange={v => set({ alt: v || '' }, 'alt')} />
					<LinkField label='Opens' value={b.href} hint='Where a click on it goes. You can leave it empty.' onChange={href => set({ href }, 'href')} />
					<Pair>
						<Size label='Width' value={b.width} usual={100} min={5} max={100} unit='%' onChange={width => set({ width }, 'width')} />
						<Size label='Round corners' value={b.radius} usual={0} min={0} max={60} onChange={radius => set({ radius }, 'radius')} />
					</Pair>
					{!!b.width && b.width < 100 && <Side value={b.align} usual='center' onChange={align => set({ align })} />}
				</Group>
			);
		case 'button':
			return (
				<Group>
					<LinkField label='Opens' value={b.href} onChange={href => set({ href }, 'href')} />
					<Side value={b.align} usual='center' onChange={align => set({ align })} />
					<Pick label='Size' value={b.size || 'm'} options={[['s', 'Small'], ['m', 'Medium'], ['l', 'Large']]} onChange={v => set({ size: v === 'm' ? undefined : v })} />
					<Toggle label='Only a line around it' checked={!!b.outline} onChange={outline => set({ outline: outline || undefined })} />
					<Toggle label='As wide as the email' checked={!!b.wide} onChange={wide => set({ wide: wide || undefined })} />
					<ColorField label='Button' tones value={b.background} shown={look.button} onChange={background => set({ background }, 'background')} />
					{!b.outline && <ColorField label='Its words' tones value={b.color} shown={look.buttonText} onChange={color => set({ color }, 'color')} />}
					<Size label='Round corners' value={b.radius} usual={look.radius} min={0} max={60} onChange={radius => set({ radius }, 'radius')} />
				</Group>
			);
		case 'divider':
			return (
				<Group>
					<Size label='Thickness' value={b.thickness} usual={1} min={1} max={12} onChange={thickness => set({ thickness }, 'thickness')} />
					<Pick label='Kind' value={b.style || ''} options={[['', 'Whole'], ['dashed', 'Dashes'], ['dotted', 'Dots']]} onChange={style => set({ style: style || undefined })} />
					<ColorField label='Colour' tones value={b.color} shown='#e5e7eb' onChange={color => set({ color }, 'color')} />
				</Group>
			);
		case 'space':
			return (
				<Group>
					<Size label='Height' value={b.height} usual={24} min={4} max={200} onChange={height => set({ height: height || 24 }, 'height')} />
				</Group>
			);
		case 'video':
			return (
				<Group>
					<LinkField label='The video’s link' value={b.href} placeholder='youtube.com/watch?v=…' hint='Emails can’t play films, so people open it from here. YouTube’s own picture is used unless you choose one.' onChange={href => set({ href }, 'href')} />
					<PictureButton mark={b.id} onPick={picture => set({ picture })}>
						{b.picture ? 'Change picture' : 'Choose a picture'}
					</PictureButton>
					{b.picture && (
						<Button size='xs' variant='ghost' alignSelf='flex-start' onClick={() => set({ picture: undefined })}>
							Remove the picture
						</Button>
					)}
					<Words label='Words under it' value={b.label} placeholder='Watch the video' max={120} onChange={label => set({ label }, 'label')} />
				</Group>
			);
		case 'gallery':
			return <Gallery block={b} set={set} />;
		case 'quote':
			return (
				<Group>
					<Words label='Who said it' value={b.by} placeholder='Rahima, Dhaka' onChange={by => set({ by }, 'by')} />
					<Side value={b.align} onChange={align => set({ align })} />
				</Group>
			);
		case 'social':
			return (
				<Group>
					<Pick label='Shown as' value={b.look || ''} options={[['color', 'Icons in their colours'], ['dark', 'Dark icons'], ['light', 'Light icons'], ['', 'Their names']]} onChange={v => set({ look: v || undefined })} />
					<SocialLinks links={b.links} onChange={links => set({ links }, 'links')} />
					{!b.links.length && !!brand.social?.length && (
						<Button size='xs' variant='outline' alignSelf='flex-start' onClick={() => set({ links: brand.social })}>
							Use your brand’s pages
						</Button>
					)}
					<Side value={b.align} usual='center' onChange={align => set({ align })} />
				</Group>
			);
		case 'points':
			return <Points block={b} set={set} />;
		case 'table':
			return <TableCells block={b} set={set} />;
		case 'menu':
			return <MenuLinks block={b} set={set} />;
		case 'countdown':
			return (
				<Group>
					<Field label='Until' hint='In your own time. The email shows what’s left when it’s opened.'>
						<Input type='datetime-local' size='sm' aria-label='Until' value={localOf(b.until)} onChange={e => set({ until: e.target.value ? new Date(e.target.value).toISOString() : undefined }, 'until')} />
					</Field>
					<Words label='Words above it' value={b.text} placeholder='The sale ends in' max={300} onChange={text => set({ text }, 'text')} />
					<Pick label='Language' value={b.lang || 'en'} options={[['en', 'English'], ['bn', 'বাংলা']]} onChange={v => set({ lang: v === 'en' ? undefined : v })} />
					<ColorField label='Boxes' tones value={b.background} shown={look.button} onChange={background => set({ background }, 'background')} />
					<ColorField label='Numbers' tones value={b.color} shown={look.buttonText} onChange={color => set({ color }, 'color')} />
				</Group>
			);
		case 'products':
			return <Products block={b} set={set} />;
		case 'coupon':
			return (
				<Group>
					<Words label='Code' value={b.code} placeholder='TEA20' max={60} hint='Make sure this code works in your shop.' onChange={v => set({ code: v || '' }, 'code')} />
					<Words label='Words above it' value={b.text} placeholder='20% off everything' max={300} onChange={text => set({ text }, 'text')} />
					<Words label='Words under it' value={b.note} placeholder='Works until Friday' max={300} onChange={note => set({ note }, 'note')} />
					<ColorField label='Colour' tones value={b.color} shown={look.button} onChange={color => set({ color }, 'color')} />
				</Group>
			);
		case 'header':
			return (
				<Group>
					{(b.logo || brand.logo) && <Toggle label='Show the logo' checked={!b.hideLogo} onChange={on => set({ hideLogo: on ? undefined : true })} />}
					{!b.hideLogo && (
						<Flex gap={2} wrap='wrap'>
							<PictureButton mark={b.id} folder='logos' onPick={logo => set({ logo })}>
								{b.logo || brand.logo ? 'Another logo' : 'Choose a logo'}
							</PictureButton>
							{b.logo && (
								<Button size='xs' variant='ghost' onClick={() => set({ logo: undefined })}>
									Use the brand’s
								</Button>
							)}
						</Flex>
					)}
					<Words label='Words' value={b.title} placeholder={(b.logo || brand.logo) && !b.hideLogo ? 'None beside the logo' : brand.name} onChange={title => set({ title }, 'title')} />
					<Size label='Logo height' value={b.logoHeight} usual={brand.logoHeight} min={16} max={160} onChange={logoHeight => set({ logoHeight }, 'logoHeight')} />
					<Side value={b.align} onChange={align => set({ align })} />
					<ColorField label='Background' tones value={b.background} shown={look.header} onChange={background => set({ background }, 'background')} />
					<ColorField label='Words’ colour' tones value={b.color} shown={look.headerText} onChange={color => set({ color }, 'color')} />
				</Group>
			);
		case 'footer':
			return (
				<Group>
					<Text fontSize='12px' color='fg.muted' lineHeight='1.5'>
						Your business’s name, its address and the unsubscribe link are always here. The law asks for them, and so do Gmail and Outlook.
					</Text>
					<Field label='Your own words above them'>
						<Textarea size='sm' rows={3} aria-label='Your own words above them' value={plainOfHtml(b.html)} onChange={e => set({ html: e.target.value ? htmlOfPlain(e.target.value) : undefined }, 'html')} />
					</Field>
					<Words label='Why they get it' value={b.why} placeholder={brand.why || whyOf(brand)} max={300} onChange={why => set({ why }, 'why')} />
					<Words label='Words of the unsubscribe link' value={b.unsubscribe} placeholder={brand.unsubscribe || 'Unsubscribe'} max={60} onChange={unsubscribe => set({ unsubscribe }, 'unsubscribe')} />
					<Side value={b.align} usual='center' onChange={align => set({ align })} />
				</Group>
			);
	}
};

/** Above and below, and at the sides; or each of the four. */
const Around: FC<{ value?: Padding; usual: Sides; onChange: (v: Padding | undefined) => void }> = ({ value, usual, onChange }) => {
	const now = value ? sidesOf(value) : usual;
	const even = (p: Sides) => p[0] === p[2] && p[1] === p[3];
	const [each, setEach] = useState(!even(now));
	const put = (next: Sides) => onChange(next.every((n, i) => n === usual[i]) ? undefined : even(next) ? [next[0], next[1]] : next);
	const set = (sides: number[]) => (n?: number) => put(now.map((was, i) => (sides.includes(i) ? n ?? usual[i] : was)) as Sides);
	const shown = (i: number) => (value && now[i] !== usual[i] ? now[i] : undefined);
	return (
		<>
			{each ? (
				<Pair>
					<Size label='Space above' value={shown(0)} usual={usual[0]} min={0} max={160} onChange={set([0])} />
					<Size label='Space below' value={shown(2)} usual={usual[2]} min={0} max={160} onChange={set([2])} />
					<Size label='Space at the left' value={shown(3)} usual={usual[3]} min={0} max={160} onChange={set([3])} />
					<Size label='Space at the right' value={shown(1)} usual={usual[1]} min={0} max={160} onChange={set([1])} />
				</Pair>
			) : (
				<Pair>
					<Size label='Space above and below' value={shown(0)} usual={usual[0]} min={0} max={160} onChange={set([0, 2])} />
					<Size label='Space at the sides' value={shown(1)} usual={usual[1]} min={0} max={160} onChange={set([1, 3])} />
				</Pair>
			)}
			<Toggle
				label='Each side on its own'
				checked={each}
				onChange={on => {
					setEach(on);
					if (!on && !even(now)) put([now[0], now[1], now[0], now[1]]);
				}}
			/>
		</>
	);
};

const Shown: FC<{ value?: Hide; onChange: (v: Hide | undefined) => void }> = ({ value, onChange }) => (
	<Pick label='Shows on' value={value || ''} options={[['', 'Phones and computers'], ['phone', 'Computers only'], ['computer', 'Phones only']]} onChange={v => onChange((v || undefined) as Hide | undefined)} />
);

export const BlockSettings: FC<{ block: Block; brand: Brand; set: Set; onEditPicture?: () => void }> = ({ block, brand, set, onEditPicture }) => (
	<>
		<Own b={block} set={set} brand={brand} onEditPicture={onEditPicture} />
		{block.type !== 'space' && (
			<Group title='Space around'>
				<Around value={block.padding} usual={paddingOf({ ...block, padding: undefined })} onChange={padding => set({ padding }, 'padding')} />
			</Group>
		)}
		{block.type !== 'footer' && (
			<Group>
				<Shown value={block.hide} onChange={hide => set({ hide })} />
			</Group>
		)}
	</>
);

export const RowSettings: FC<{ row: Row; set: Set; onLayout: (l: Layout) => void; onColumn: (i: number, patch: Partial<Column>, key?: string) => void; onKeep?: () => void }> = ({ row, set, onLayout, onColumn, onKeep }) => {
	const look = useContext(LookContext)!;
	const usual = frameOf({ ...row, padding: undefined }, look);
	const many = row.columns.length > 1;
	const [card, setCard] = useState(0);
	const at = Math.min(card, row.columns.length - 1);
	const column = row.columns[at];
	const footer = row.columns.some(c => c.blocks.some(b => b.type === 'footer'));
	return (
		<>
			{onKeep && !footer && (
				<Group>
					<Button size='xs' px={3} variant='outline' alignSelf='flex-start' onClick={onKeep}>
						<Bookmark size={13} />
						Save for later
					</Button>
				</Group>
			)}
			<Group>
				<Field label='Columns' hint={many ? 'Drag the line between two columns to change their widths.' : undefined}>
					<LayoutPick value={row.layout} onPick={onLayout} />
				</Field>
				{row.widths && (
					<Button size='xs' variant='ghost' alignSelf='flex-start' onClick={() => set({ widths: undefined })}>
						Back to even widths
					</Button>
				)}
				{many && <Toggle label='Line them up in the middle' checked={!!row.middle} onChange={middle => set({ middle: middle || undefined })} />}
			</Group>
			<Group title='Behind it'>
				<ColorField label='Background' tones value={row.background} shown={look.card} usual='None' onChange={background => set({ background }, 'background')} />
				<Field label='Picture' hint={row.picture ? 'Outlook on Windows shows the background colour instead, so choose one that suits it.' : undefined}>
					<Flex gap={2} align='center' wrap='wrap'>
						{row.picture && <Image src={row.picture} alt='' boxSize='32px' objectFit='cover' borderRadius='sm' />}
						<PictureButton mark={row.id} onPick={picture => set({ picture, ...(row.shade === undefined && { shade: 35 }), ...(!row.background && { background: '#1f2937' }) })}>
							{row.picture ? 'Change' : 'Choose a picture'}
						</PictureButton>
						{row.picture && (
							<Button size='xs' variant='ghost' onClick={() => set({ picture: undefined, shade: undefined })}>
								Remove
							</Button>
						)}
					</Flex>
				</Field>
				{row.picture && <Size label='How much colour over it' value={row.shade} usual={0} min={0} max={90} unit='%' onChange={shade => set({ shade }, 'shade')} />}
				<Text fontSize='12px' color='fg.muted' lineHeight='1.5'>
					Words change to a colour that can be read on the background, unless you chose their colour.
				</Text>
				<Toggle label='From edge to edge of the window' checked={!!row.full} onChange={full => set({ full: full || undefined })} />
				{!row.full && <Size label='Round corners' value={row.radius} usual={0} min={0} max={60} onChange={radius => set({ radius }, 'radius')} />}
			</Group>
			{many && (
				<Group title='Cards'>
					<Flex gap={1} wrap='wrap' role='group' aria-label='Column'>
						{row.columns.map((c, i) => (
							<Button key={i} size='2xs' px={2} variant={at === i ? 'subtle' : 'ghost'} aria-pressed={at === i} onClick={() => setCard(i)}>
								Column {i + 1}
							</Button>
						))}
					</Flex>
					<ColorField label={`Background of column ${at + 1}`} tones value={column.background} shown={usual.back} usual='None' onChange={background => onColumn(at, { background, ...(!background && { radius: undefined, padding: undefined }) }, 'background')} />
					{column.background && (
						<>
							<Pair>
								<Size label='Round corners' value={column.radius} usual={look.radius} min={0} max={60} onChange={radius => onColumn(at, { radius }, 'radius')} />
								<Size label='Space inside' value={column.padding} usual={8} min={0} max={60} onChange={padding => onColumn(at, { padding }, 'padding')} />
							</Pair>
							<Button size='xs' px={3} variant='outline' alignSelf='flex-start' onClick={() => row.columns.forEach((_, i) => onColumn(i, { background: column.background, radius: column.radius, padding: column.padding }, 'all'))}>
								The same for every column
							</Button>
						</>
					)}
				</Group>
			)}
			<Group title='Space around'>
				<Around value={row.padding} usual={usual.sides} onChange={padding => set({ padding }, 'padding')} />
			</Group>
			<Group title='On a phone'>
				<GuideLink section='marketing-designer-phones' label='How emails change on a phone' />
				{many && (
					<Pick
						label='Columns'
						value={row.keep ? 'keep' : row.reverse ? 'reverse' : ''}
						options={[['', 'Under each other'], ['reverse', 'Under each other, last one first'], ['keep', 'Beside each other']]}
						onChange={v => set({ keep: v === 'keep' || undefined, reverse: v === 'reverse' || undefined })}
					/>
				)}
				{!footer && <Shown value={row.hide} onChange={hide => set({ hide })} />}
			</Group>
		</>
	);
};

const COLORS: [keyof EmailSettings, string][] = [
	['button', 'Buttons'],
	['buttonText', 'Words on buttons'],
	['heading', 'Headings'],
	['text', 'Words'],
	['link', 'Links'],
	['card', 'Email background'],
	['page', 'Around the email'],
];

/** The whole email's look: the brand's, with what this one changes. */
export const LookSettings: FC<{ settings: EmailSettings; brand: Brand; set: Set }> = ({ settings, brand, set }) => (
	<>
		<Group>
			<Text fontSize='12px' color='fg.muted' lineHeight='1.5'>
				This email has your brand’s look. What you change here is for this email only.{' '}
				<Link asChild textDecoration='underline'>
					<NextLink href={projectHref('/marketing/templates?tab=brand')}>Change it for every email</NextLink>
				</Link>
			</Text>
			<Field label='Looks'>
				<Box display='grid' gridTemplateColumns='repeat(5, 1fr)' gap={1.5}>
					{themesFor(brand).map(t => {
						const look = lookOf(t.settings, brand);
						const on = isTheme(settings, t);
						return (
							<Flex key={t.key} as='button' direction='column' align='center' justify='center' gap='5px' h='52px' title={t.name} aria-label={t.name} aria-pressed={on} borderRadius='md' borderWidth='1px' borderColor={on ? 'fg' : 'border.emphasized'} outline={on ? '1px solid' : undefined} overflow='hidden' style={{ background: look.page }} onClick={() => set(withTheme(settings, t))}>
								<Box px='6px' borderRadius='3px' fontSize='13px' fontWeight='700' lineHeight='18px' style={{ background: look.card, color: look.heading, fontFamily: look.headStack }}>
									Aa
								</Box>
								<Box w='22px' h='7px' style={{ background: look.button, borderRadius: Math.min(4, look.radius) }} />
							</Flex>
						);
					})}
				</Box>
			</Field>
			<Pick label='Font' value={settings.font || ''} options={[['', `Your brand’s: ${FONTS[brand.font]?.label || 'Clean'}`], ...Object.entries(FONTS).map(([k, f]) => [k, f.label] as [string, string])]} onChange={font => set({ font: font || undefined })} />
			<Pick label='Font of headings' value={settings.headingFont || ''} options={[['', 'The same'], ...Object.entries(FONTS).map(([k, f]) => [k, f.label] as [string, string])]} onChange={headingFont => set({ headingFont: headingFont || undefined })} />
			<Pair>
				<Size label='Letter size' value={settings.size} usual={15} min={12} max={22} onChange={size => set({ size }, 'size')} />
				<Size label='Round corners' value={settings.radius} usual={brand.radius} min={0} max={60} onChange={radius => set({ radius }, 'radius')} />
			</Pair>
			<Size label='Width' value={settings.width} usual={600} min={480} max={700} onChange={width => set({ width }, 'width')} />
		</Group>
		<Group title='Colours'>
			{COLORS.map(([k, name]) => (
				<ColorField key={k} label={name} value={settings[k] as string} shown={brand[k as keyof Brand] as string} usual='Brand’s' onChange={v => set({ [k]: v }, k)} />
			))}
		</Group>
	</>
);

export const RemoveButton: FC<{ onClick: () => void; children: ReactNode }> = ({ onClick, children }) => (
	<Button size='xs' px={3} variant='outline' colorPalette='red' onClick={onClick}>
		<Trash2 size={13} />
		{children}
	</Button>
);
