/** Ready-made messages to start from, in Bangla and English. The person changes the parts in [brackets]. */

export type Starter = { name: string; lang: 'bn' | 'en'; text: string };

export const STARTERS: Starter[] = [
	{ name: 'Offer', lang: 'bn', text: '[দোকানের নাম]: আজ থেকে [২০]% ছাড়! [শুক্রবার] পর্যন্ত। দেখুন: [লিংক]' },
	{ name: 'Offer', lang: 'en', text: 'Hi {{firstName|there}}, [20]% off everything at [shop name] until [Friday]. See it here: [link]' },
	{ name: 'New arrivals', lang: 'bn', text: '[দোকানের নাম]: নতুন কালেকশন এসে গেছে। সবার আগে দেখুন: [লিংক]' },
	{ name: 'New arrivals', lang: 'en', text: 'New at [shop name]: [what is new]. Be the first to see it: [link]' },
	{ name: 'Eid greeting', lang: 'bn', text: 'ঈদ মোবারক! আপনাকে ও আপনার পরিবারকে [দোকানের নাম]-এর পক্ষ থেকে শুভেচ্ছা।' },
	{ name: 'Eid greeting', lang: 'en', text: 'Eid Mubarak, {{firstName|friend}}! Warm wishes to you and your family from [shop name].' },
	{ name: 'We miss you', lang: 'bn', text: '{{firstName|প্রিয় গ্রাহক}}, অনেক দিন দেখা নেই! আপনার জন্য [১০]% ছাড়, কোড [CODE]।' },
	{ name: 'We miss you', lang: 'en', text: 'Hi {{firstName|there}}, it has been a while! Here is [10]% off your next order. Use code [CODE] at [shop name].' },
	{ name: 'Closed for a holiday', lang: 'bn', text: '[দোকানের নাম] [তারিখ] বন্ধ থাকবে। [তারিখ] থেকে আবার খোলা। ধন্যবাদ।' },
	{ name: 'Closed for a holiday', lang: 'en', text: '[Shop name] is closed on [date]. We are back on [date]. Thank you.' },
	{ name: 'Last day', lang: 'bn', text: 'আজই শেষ দিন! [দোকানের নাম]-এ [২০]% ছাড় রাত [১০]টা পর্যন্ত। [লিংক]' },
	{ name: 'Last day', lang: 'en', text: 'Last day! [20]% off at [shop name] ends tonight at [10 pm]. [link]' },
];

/** Parts of a ready-made message still to be filled in. The server refuses to send those it knows from here (campaigns.ts BLANKS): a new blank goes there too. */
export const blanksIn = (text: string) => [...new Set(text.match(/\[[^\[\]\n]{1,40}\]/g) || [])];
