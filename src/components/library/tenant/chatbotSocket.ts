import { io, Socket } from 'socket.io-client';
import { API_ORIGIN } from '../config/lib/constants/panel';
import { TOKEN_NAME } from '../config/lib/constants/constants';

/**
 * The chatbot's chat over socket.io (backend library/functions/chatbot/socket.ts). Heroku ends an HTTP request at 30
 * seconds and Mint's own Qwen on RunPod can take longer to wake up, so this chat goes over a websocket instead.
 *
 * The backend keeps the conversation: send only the new message and the conversation's id; it adds the turns before it.
 */

export type ChatbotSocketMessage = { role: 'user' | 'assistant'; text: string; at?: string };
export type ChatbotSocketFail = { ok: false; status: number; message: string; code?: string };

/** The signed-in user's token — the store mirrors auth.token into localStorage, so it's the one RTK sends. */
const currentToken = (): string | null => {
	try {
		const t = localStorage.getItem(TOKEN_NAME);
		return t && t !== 'null' && t !== 'undefined' ? t : null;
	} catch {
		return null;
	}
};

/** A socket signed in as this user. Close it with `.disconnect()` when the page goes. */
export const openChatbotSocket = (): Socket =>
	io(API_ORIGIN, {
		path: '/socket.io',
		transports: ['websocket'],
		auth: cb => cb({ token: currentToken() || '' }),
		reconnectionDelay: 1000,
		reconnectionDelayMax: 8000,
	});

/** Ask over the socket and wait for the answer — long, for a worker that has to start. */
export const askSocket = async <T>(socket: Socket, event: string, body: any, timeoutMs = 210_000): Promise<T | ChatbotSocketFail> => {
	try {
		return await socket.timeout(timeoutMs).emitWithAck(event, body);
	} catch {
		return { ok: false, status: 504, message: socket.connected ? 'The AI took too long to answer. Try again.' : 'Not connected to Mint — check your connection and try again.' };
	}
};
