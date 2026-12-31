import { Columns2, Frame, Grid2x2, Heading, Image as ImageIcon, LucideIcon, Minus, MousePointerClick, PanelBottom, PanelTop, Play, Quote, Share2, ShoppingBag, StretchHorizontal, Ticket, Type } from 'lucide-react';
import type { BlockType, Layout } from './types';

/** What each block is called, in the order they're offered. */
export const BLOCKS: { type: BlockType; name: string; icon: LucideIcon; hint: string }[] = [
	{ type: 'heading', name: 'Heading', icon: Heading, hint: 'Big words that say what it’s about' },
	{ type: 'text', name: 'Text', icon: Type, hint: 'What you have to say' },
	{ type: 'image', name: 'Picture', icon: ImageIcon, hint: 'From your media library, or a new one' },
	{ type: 'button', name: 'Button', icon: MousePointerClick, hint: 'Takes people to your page' },
	{ type: 'products', name: 'Products', icon: ShoppingBag, hint: 'Pictures, names and prices' },
	{ type: 'coupon', name: 'Coupon', icon: Ticket, hint: 'A code people can use' },
	{ type: 'gallery', name: 'Gallery', icon: Grid2x2, hint: 'Pictures side by side' },
	{ type: 'video', name: 'Video', icon: Play, hint: 'A picture that opens your film' },
	{ type: 'quote', name: 'Quote', icon: Quote, hint: 'Something a customer said' },
	{ type: 'social', name: 'Social links', icon: Share2, hint: 'Facebook, Instagram and the rest' },
	{ type: 'divider', name: 'Line', icon: Minus, hint: 'Between two parts' },
	{ type: 'space', name: 'Space', icon: StretchHorizontal, hint: 'Some room to breathe' },
	{ type: 'header', name: 'Logo bar', icon: PanelTop, hint: 'Your logo or name, on top' },
	{ type: 'footer', name: 'Footer', icon: PanelBottom, hint: 'Your address and the unsubscribe link' },
];
export const NAMES = Object.fromEntries(BLOCKS.map(b => [b.type, b.name])) as Record<BlockType, string>;

export const COLUMNS: { layout: Layout; name: string }[] = [
	{ layout: '1', name: 'One column' },
	{ layout: '1-1', name: 'Two columns' },
	{ layout: '1-2', name: 'Narrow and wide' },
	{ layout: '2-1', name: 'Wide and narrow' },
	{ layout: '1-1-1', name: 'Three columns' },
];
export const SectionIcon = Frame;
export const ColumnsIcon = Columns2;
