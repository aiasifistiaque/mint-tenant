/**
 * Records the microphone and returns a WAV: 16 kHz, mono, 16-bit — what every speech service Mint uses accepts (backend
 * docs/voice D3). Used by the demo chat; the website's chat.js has its own copy of this idea. Tap to start, call `stop()` for the file.
 */
export type WavRecorder = { stop: () => Promise<Blob>; cancel: () => void; level: () => number };

const RATE = 16000;

const wav = (pcm: Int16Array) => {
	const buf = new ArrayBuffer(44 + pcm.length * 2);
	const v = new DataView(buf);
	const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
	str(0, 'RIFF');
	v.setUint32(4, 36 + pcm.length * 2, true);
	str(8, 'WAVE');
	str(12, 'fmt ');
	v.setUint32(16, 16, true);
	v.setUint16(20, 1, true);
	v.setUint16(22, 1, true);
	v.setUint32(24, RATE, true);
	v.setUint32(28, RATE * 2, true);
	v.setUint16(32, 2, true);
	v.setUint16(34, 16, true);
	str(36, 'data');
	v.setUint32(40, pcm.length * 2, true);
	new Int16Array(buf, 44).set(pcm);
	return new Blob([buf], { type: 'audio/wav' });
};

export const startRecording = async (): Promise<WavRecorder> => {
	const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
	const Ctx: typeof AudioContext = (window as any).AudioContext || (window as any).webkitAudioContext;
	const ctx = new Ctx();
	const source = ctx.createMediaStreamSource(stream);
	const node = ctx.createScriptProcessor(4096, 1, 1);
	const chunks: Float32Array[] = [];
	let last = 0;
	node.onaudioprocess = e => {
		const d = e.inputBuffer.getChannelData(0);
		chunks.push(new Float32Array(d));
		let sum = 0;
		for (let i = 0; i < d.length; i++) sum += d[i] * d[i];
		last = Math.sqrt(sum / d.length);
	};
	source.connect(node);
	node.connect(ctx.destination);
	const rate = ctx.sampleRate;

	const close = () => {
		node.disconnect();
		source.disconnect();
		stream.getTracks().forEach(t => t.stop());
		ctx.close().catch(() => {});
	};

	return {
		level: () => last,
		cancel: close,
		stop: async () => {
			close();
			const total = chunks.reduce((n, c) => n + c.length, 0);
			const all = new Float32Array(total);
			let o = 0;
			for (const c of chunks) {
				all.set(c, o);
				o += c.length;
			}
			// Average down to 16 kHz (a plain box filter — plenty for speech)
			const ratio = rate / RATE;
			const out = new Int16Array(Math.floor(total / ratio));
			for (let i = 0; i < out.length; i++) {
				const from = Math.floor(i * ratio);
				const to = Math.min(total, Math.floor((i + 1) * ratio));
				let s = 0;
				for (let j = from; j < to; j++) s += all[j];
				const x = Math.max(-1, Math.min(1, s / Math.max(1, to - from)));
				out[i] = x < 0 ? x * 0x8000 : x * 0x7fff;
			}
			return wav(out);
		},
	};
};
