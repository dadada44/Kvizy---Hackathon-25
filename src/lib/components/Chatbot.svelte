<script lang="ts">
	import { onDestroy } from 'svelte';
	import type { Message } from '$lib/stores/chatStore';

	import { quizStore, createSampleQuestions } from '$lib/stores/quizStore';
	import { unitStore } from '$lib/stores/unitStore';
	import { chatStore } from '$lib/stores/chatStore';
	import { get } from 'svelte/store';

	// Reaktivní stavové proměnné pomocí $state
	let isOpen = $state(false);
	let messages = $state<Message[]>([]);
	const unsub = chatStore.subscribe((m: Message[]) => (messages = m));
	
	onDestroy(() => unsub());

	let inputMessage = $state('');
	let isLoading = $state(false);
	// svelte-ignore non_reactive_update
		let chatContainer: HTMLDivElement | null = null;

	// Reaktivní inicializace pro první zprávu
	$effect(() => {
		if (messages.length === 1 && messages[0].role === 'assistant') {
			console.log('Chatbot je připraven k použití');
		}
	});

	function formatTime(iso: string) {
		try {
			return new Date(iso).toLocaleString('cs-CZ', { dateStyle: 'short', timeStyle: 'short' });
		} catch (e) {
			return iso;
		}
	}

	function getName(m: Message) {
		return m.name ?? (m.role === 'assistant' ? 'Daruna' : 'Vy');
	}

	function getInitials(m: Message) {
		const name = getName(m);
		return name
			.split(' ')
			.map((p) => p[0])
			.join('')
			.slice(0, 2)
			.toUpperCase();
	}

	// Funkce pro odeslání zprávy
	async function sendMessage(): Promise<void> {
		if (!inputMessage.trim() || isLoading) return;

		const userMessage = inputMessage.trim();
		inputMessage = '';

		// If user requests starting a quiz with a local command, handle it locally
		const cmdMatch = userMessage.match(/^(?:kviz|kvíz|quiz)\s*(.*)$/i);
		if (cmdMatch) {
			const topic = (cmdMatch[1] || '').trim() || undefined;
			// add user message
			chatStore.addMessage({ role: 'user', content: userMessage });
			isLoading = true;

			// try to generate questions using AI endpoint
			let questions;
			try {
				const unitData = get(unitStore);
				const payload = { topic, markdown: unitData?.markdown, unit: unitData?.unit, count: 10 };
				const res = await fetch('/api/quiz', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify(payload)
				});

				if (res.ok) {
					const json = await res.json();
					questions = json.questions || [];
					if (json.fallback) console.warn('Server used fallback quiz generator');
				} else {
					console.warn('Quiz API responded with non-OK status, using fallback');
					questions = createSampleQuestions(topic);
				}
			} catch (err) {
				console.warn('Failed to call /api/quiz. Using fallback generator.', err);
				questions = createSampleQuestions(topic);
			}

			// finally, start quiz via store
			quizStore.startQuiz(questions, topic ? `Kvíz: ${topic}` : 'Kvíz');

			// Respond in chat with a brief confirmation only (do not include quiz questions)
			const assistantText = `Spouštím kvíz${topic ? ' na téma ' + topic : ''}. Otázky uvidíš na stránce kvízu.`;
			chatStore.addMessage({ role: 'assistant', content: assistantText });
			isLoading = false;
			// scroll
			setTimeout(() => {
				if (chatContainer) chatContainer.scrollTop = chatContainer.scrollHeight;
			}, 100);
			return;
		}

		// Přidej uživatelskou zprávu
		chatStore.addMessage({ role: 'user', content: userMessage });
		isLoading = true;

		// Scroll na konec
		setTimeout(() => {
			if (chatContainer) {
				chatContainer.scrollTop = chatContainer.scrollHeight;
			}
		}, 100);

		try {
			const messagesToSend = messages.map((msg) => ({
				role: msg.role,
				content: msg.content
			}));

			const response = await fetch('/api/chat', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({ messages: messagesToSend })
			});

			if (!response.ok) {
				const errorData = await response.json().catch(() => ({ error: 'Neznámá chyba' }));
				const errorMessage = errorData.error || `Chyba ${response.status}: ${response.statusText}`;
				console.error('API Error:', errorMessage);
				throw new Error(errorMessage);
			}

			const data = (await response.json()) as { message: string };
			chatStore.addMessage({ role: 'assistant', content: data.message });
		} catch (error: any) {
			console.error('Error sending message:', error);

			let errorMessage = 'Omlouvám se, došlo k chybě. Zkuste to prosím znovu.';

			if (error.message) {
				if (
					error.message.includes('OpenAI API key') ||
					error.message.includes('Neplatný OpenAI API klíč')
				) {
					errorMessage =
						'⚠️ OpenAI API klíč není nastavený nebo je neplatný. Zkontrolujte prosím konfiguraci v .env souboru.';
				} else if (
					error.message.includes('quota') ||
					error.message.includes('limit') ||
					error.message.includes('billing')
				) {
					errorMessage =
						'⚠️ Překročen limit OpenAI API. Zkontrolujte prosím svůj billing a quota na https://platform.openai.com/account/billing\n\n💡 Tip: Můžete přidat kredit na svůj OpenAI účet nebo počkat, dokud se limit neobnoví.';
				} else if (error.message.includes('fetch') || error.message.includes('připojit')) {
					errorMessage = '⚠️ Nelze se připojit k serveru. Zkontrolujte, zda server běží.';
				} else {
					errorMessage = `⚠️ ${error.message}`;
				}
			}

			chatStore.addMessage({ role: 'assistant', content: errorMessage });
		} finally {
			isLoading = false;
			setTimeout(() => {
				if (chatContainer) {
					chatContainer.scrollTop = chatContainer.scrollHeight;
				}
			}, 100);
		}
	}

	// Funkce pro detekci stisku klávesy
	function handleKeyPress(event: KeyboardEvent): void {
		if (event.key === 'Enter' && !event.shiftKey) {
			event.preventDefault();
			sendMessage();
		}
	}

	// Toggle pro otevření/zavření chatu
	function toggleChat(): void {
		isOpen = !isOpen;
	}
</script>

<div class="fixed bottom-4 right-4 z-50">
	{#if isOpen}
		<div class="bg-white rounded-lg shadow-2xl w-96 h-[600px] flex flex-col border border-gray-200">
			<!-- Header -->
			<div class="px-4 py-3 bg-white border-b border-gray-100 flex items-center justify-between rounded-t-lg">
				<div>
					<h4 class="text-sm font-semibold text-gray-900">AI CHAT</h4>
					<p class="text-xs text-gray-500">Pomoc s učením</p>
				</div>
				<button
					onclick={toggleChat}
					class="text-gray-400 hover:text-gray-600 transition-colors p-1"
					aria-label="Zavřít chat"
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						class="h-6 w-6"
						fill="none"
						viewBox="0 0 24 24"
						stroke="currentColor"
					>
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							stroke-width="2"
							d="M6 18L18 6M6 6l12 12"
						/>
					</svg>
				</button>
			</div>

			<!-- Messages -->
			<div bind:this={chatContainer} class="flex-1 overflow-y-auto p-4 bg-gray-50 space-y-4">
				{#each messages as message}
					<div class="flex items-end {message.role === 'user' ? 'justify-end' : 'justify-start'}">
						{#if message.role === 'assistant'}
							<div class="flex items-start space-x-3 max-w-[90%]">
								<div class="flex-shrink-0">
									<div class="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center font-semibold">{getInitials(message)}</div>
								</div>
								<div>
									<div class="flex items-center space-x-2 text-xs text-gray-500">
										<span class="font-semibold text-gray-900">{getName(message)}</span>
										<span>•</span>
										<time class="text-gray-400">{formatTime(message.createdAt)}</time>
									</div>
									<div class="mt-1 bg-white text-gray-800 border border-gray-200 rounded-lg px-4 py-2 shadow-sm">
										<p class="text-sm whitespace-pre-wrap">{message.content}</p>
									</div>
								</div>
							</div>
						{:else}
							<div class="flex items-end space-x-3 max-w-[90%]">
								<div>
									<div class="bg-blue-600 text-white rounded-lg px-4 py-2">
										<p class="text-sm whitespace-pre-wrap">{message.content}</p>
									</div>
									<div class="text-xs text-gray-400 text-right mt-1">{formatTime(message.createdAt)}</div>
								</div>
								<div class="flex-shrink-0">
									<div class="w-8 h-8 rounded-full bg-gray-200 text-gray-600 flex items-center justify-center font-semibold">{getInitials(message)}</div>
								</div>
							</div>
						{/if}
					</div>
				{/each}

				{#if isLoading}
					<div class="flex items-start space-x-3">
						<div class="flex-shrink-0">
							<div class="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center font-semibold">AI</div>
						</div>
						<div class="bg-white text-gray-800 border border-gray-200 rounded-lg px-4 py-2">
							<div class="flex space-x-1">
								<div class="w-2 h-2 bg-gray-400 rounded-full animate-bounce"></div>
								<div
									class="w-2 h-2 bg-gray-400 rounded-full animate-bounce"
									style="animation-delay: 0.1s"
								></div>
								<div
									class="w-2 h-2 bg-gray-400 rounded-full animate-bounce"
									style="animation-delay: 0.2s"
								></div>
							</div>
						</div>
					</div>
				{/if}
			</div>

			<!-- Input area -->
			<div class="p-4 border-t border-gray-200 bg-white rounded-b-lg">
				<div class="flex space-x-2 items-end">
					<textarea
						bind:value={inputMessage}
						onkeypress={handleKeyPress}
						placeholder="Napište svou otázku..."
						class="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
						rows="2"
						disabled={isLoading}
					></textarea>
					<button
						onclick={sendMessage}
						disabled={isLoading || !inputMessage.trim()}
						class="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center"
						aria-label="Odeslat zprávu"
					>
						<span class="mr-2">Odeslat</span>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							class="h-4 w-4"
							fill="none"
							viewBox="0 0 24 24"
							stroke="currentColor"
						>
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								stroke-width="2"
								d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"
							/>
						</svg>
					</button>
				</div>
			</div>
		</div>
	{:else}
		<button
			onclick={toggleChat}
			class="bg-blue-600 text-white rounded-full p-4 shadow-lg hover:bg-blue-700 transition-all hover:scale-110 active:scale-95"
			aria-label="Otevřít chat"
		>
			<svg
				xmlns="http://www.w3.org/2000/svg"
				class="h-6 w-6"
				fill="none"
				viewBox="0 0 24 24"
				stroke="currentColor"
			>
				<path
					stroke-linecap="round"
					stroke-linejoin="round"
					stroke-width="2"
					d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
				/>
			</svg>
		</button>
	{/if}
</div>

<style>
	@keyframes bounce {
		0%,
		100% {
			transform: translateY(0);
		}
		50% {
			transform: translateY(-10px);
		}
	}

	.animate-bounce {
		animation: bounce 1s infinite;
	}

	/* Thin, subtle custom scrollbar for better visual */
	div::-webkit-scrollbar {
		width: 8px;
	}

	div::-webkit-scrollbar-thumb {
		background-color: rgba(0, 0, 0, 0.08);
		border-radius: 8px;
	}
</style>
