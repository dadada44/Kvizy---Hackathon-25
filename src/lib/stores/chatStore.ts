import { writable } from 'svelte/store';

export type Message = { role: 'user' | 'assistant'; content: string };

const initial: Message[] = [
	{
		role: 'assistant',
		content: 'Ahoj! Jsem AI asistent a pomůžu ti s učením. Máš nějakou otázku k učebnici nebo pracovnímu sešitu?\nChceš-li spustit kvíz, napiš do chatbota: kviz nebo kviz [téma].'
	}
];

const store = writable<Message[]>(initial);

export const chatStore = {
	subscribe: store.subscribe,
	addMessage: (m: Message) => store.update((arr) => [...arr, m]),
	set: (m: Message[]) => store.set(m),
	reset: () => store.set(initial),
	clear: () => store.set([])
};
