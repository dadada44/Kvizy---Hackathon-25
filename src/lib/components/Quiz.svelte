<script lang="ts">
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';
	import { quizStore, createSampleQuestions, type Question } from '$lib/stores/quizStore';
	import { chatStore } from '$lib/stores/chatStore';
	import { get } from 'svelte/store';

	let state = get(quizStore);

	const unsub = quizStore.subscribe((s) => (state = s));

	// Local UI state
	let selectedIndex: number | null = null;
	let showResult = false;
	let lastCorrect = false;
	let animating = false;
	let showSummary = false;
	let isWaitingForNext = false;

	// Local UI cell timing configuration
	const correctDelayMs = 2200; // ms to wait for correct answers
	const wrongDelayMs = 1200; // ms to wait for incorrect answers
	let autoAdvance = true; // if true, quiz auto-advances after a short delay

	// Derived reactive state to show summary when quiz finished
	$: showSummary = !state.active && state.questions.length > 0 && state.current >= state.questions.length;

	// Derived list of wrong answers with question references
	$: wrongAnswers = state.answers
		.filter((a) => !a.correct)
		.map((a) => ({ q: state.questions.find((qq) => qq.id === a.questionId), a }));

	// This function will be called by Chatbot when user asks to start quiz
	export function startQuizFromChat(topic?: string) {
		const questions: Question[] = createSampleQuestions(topic);
		quizStore.startQuiz(questions, topic ? `Kvíz: ${topic}` : 'Kvíz');
		// Optionally return the first question text so Chatbot can show it
		return questions[0]?.text ?? '';
	}

	function restartQuiz() {
		quizStore.startQuiz(state.questions, state.title);
		showSummary = false;
	}

	function closeQuiz() {
		quizStore.stopQuiz();
		showSummary = false;
	}

	async function answer(index: number) {
		if (animating || !state.active) return;
		selectedIndex = index;
		animating = true;

		// determine correctness using current question data
		const q = state.questions[state.current];
		lastCorrect = q.answerIndex === index;
		showResult = true;

		// if autoAdvance is off, just show result and wait for user
		if (!autoAdvance) {
			isWaitingForNext = true;
			animating = false;
			return;
		}

		// auto-advance behavior
		const delayMs = lastCorrect ? correctDelayMs : wrongDelayMs;
		await new Promise((r) => setTimeout(r, delayMs));

		// update store (advance question)
		quizStore.answer(index);

		// reset UI state for next question
		selectedIndex = null;
		showResult = false;
		animating = false;
	}

	function nextQuestion() {
		if (!isWaitingForNext || selectedIndex === null) return;
		isWaitingForNext = false;
		animating = true;
		quizStore.answer(selectedIndex);
		selectedIndex = null;
		showResult = false;
		animating = false;
	}

	onMount(() => {
		return () => unsub();
	});
</script>

<style>
	.option-correct {
		background-color: #ecfdf5 !important; /* green-50 */
		border-color: #34d399 !important; /* green-400 */
		color: #065f46 !important; /* green-900 */
		box-shadow: 0 0 0 3px rgba(52, 211, 153, 0.08);
	}
	.option-wrong {
		background-color: #fff1f2 !important; /* red-50 */
		border-color: #f87171 !important; /* red-400 */
		color: #991b1b !important; /* red-900 */
		box-shadow: 0 0 0 3px rgba(248, 113, 113, 0.06);
	}

	/* Small shadow / look */
	.btn-option {
		transition: transform 120ms ease, box-shadow 120ms ease, background-color 200ms ease, border-color 200ms ease;
	}
	.btn-option:active {
		transform: scale(0.997);
	}

	/* Modal summary */
	.summary-modal {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		bottom: 0;
		background: rgba(0, 0, 0, 0.4);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 60;
	}
	.summary-card {
		background: white;
		padding: 1.5rem;
		border-radius: 0.75rem;
		max-width: 680px;
		width: 100%;
		box-shadow: 0 10px 30px rgba(0, 0, 0, 0.08);
	}

	.summary-list { max-height: 240px; overflow-y: auto; }
</style>

<!-- Updated layout: top progress bar, centered question, large option buttons, counter bottom-right -->
{#if state.active}
	<section class="px-4 py-8">
		<div class="w-full max-w-4xl mx-auto relative bg-white rounded p-8 border border-gray-100 shadow-sm">
			<!-- Progress bar (full width small bar) -->
			<div class="w-full h-2 bg-gray-100 rounded overflow-hidden mb-8">
				<div
					class="h-full bg-blue-500 transition-all duration-300"
					style="width: {state.questions.length ? Math.min(100, Math.round(((state.current + 1) / state.questions.length) * 100)) : 0}%">
				</div>
			</div>

			<!-- Centered question -->
			<div class="text-center py-8">
				<div class="flex items-center justify-between mb-6 max-w-4xl mx-auto">
					<h2 class="text-3xl md:text-4xl font-semibold">{state.questions[state.current]?.text}</h2>
					<div class="ml-4 flex items-center space-x-2">
						<label class="flex items-center text-sm text-gray-600 space-x-2">
							<input type="checkbox" bind:checked={autoAdvance} class="form-checkbox" />
							<span>Auto-advance</span>
						</label>
					</div>
				</div>

				<div class="space-y-4 md:space-y-6 max-w-3xl mx-auto">
					{#each state.questions[state.current]?.options ?? [] as opt, i}
						<button
							on:click={() => answer(i)}
							disabled={animating}
							class="btn-option w-full rounded-lg bg-gray-50 border border-gray-100 px-6 py-4 text-center text-lg font-medium text-gray-700 shadow-sm hover:bg-gray-100 disabled:opacity-60 disabled:cursor-not-allowed"
							class:option-correct={showResult && selectedIndex === i && lastCorrect}
							class:option-wrong={showResult && selectedIndex === i && !lastCorrect}
							in:fade
						>
							<div class="flex items-center justify-between">
								<span class="flex-1 text-center">{opt}</span>
								{#if showResult && selectedIndex === i}
									{#if lastCorrect}
										<svg class="h-5 w-5 text-green-600 ml-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
										<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
									</svg>
									{:else}
										<svg class="h-5 w-5 text-red-600 ml-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
										<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
									</svg>
									{/if}
								{/if}
							</div>
						</button>
					{/each}
				</div>

				{#if showResult && state.questions[state.current]?.explanation}
					<div class="mt-4 p-4 bg-gray-50 border border-gray-100 rounded text-sm text-gray-700 max-w-3xl mx-auto">{state.questions[state.current].explanation}</div>
				{/if}

				{#if isWaitingForNext}
					<div class="mt-4 flex justify-center">
						<button class="px-4 py-2 rounded bg-blue-600 text-white hover:bg-blue-700" on:click={nextQuestion}>Další otázka</button>
					</div>
				{/if}
			</div>

			<!-- Bottom-right counter -->
			<div class="absolute right-4 bottom-4 text-sm text-gray-600">
				Otázka {Math.min(state.current + 1, state.questions.length)} z {state.questions.length}
			</div>
		</div>
	</section>
{:else}
	<div class="w-full max-w-3xl mx-auto bg-white rounded shadow p-6 text-center">
		<p class="text-lg text-gray-700 mb-2">Kvíz není aktivní.</p>
		<p class="text-sm text-gray-500">Chceš-li spustit kvíz, napiš do chatbota: <strong>/quiz</strong> nebo <strong>/quiz téma</strong>.</p>
	</div>
{/if}

{#if showSummary}
	<div class="summary-modal" role="dialog" aria-modal="true">
		<div class="summary-card">
			<h3 class="text-xl font-semibold">Skóre: {state.score} / {state.questions.length}</h3>
			<p class="text-sm text-gray-600 mt-2">Máš správně: {state.score}, špatně: {state.questions.length - state.score}</p>
			<p class="text-sm text-gray-600 mt-2">Shrnutí kvízu:</p>
			<div class="summary-list mt-4 space-y-3">
				{#each wrongAnswers as wa}
					{#if wa.q}
						<div class="p-3 border border-gray-100 rounded">
							<div class="font-medium">{wa.q.text}</div>
							<div class="text-sm text-gray-600 mt-1">Tvoje odpověď: {wa.q.options[wa.a.chosenIndex]}</div>
							<div class="text-sm text-gray-700 mt-1">Správně: {wa.q.options[wa.q.answerIndex]}</div>
							{#if wa.q.explanation}
								<div class="text-sm text-gray-500 mt-2">{wa.q.explanation}</div>
							{/if}
						</div>
					{/if}
				{/each}
			</div>

			<div class="flex justify-end space-x-2 mt-4">
				<button on:click={restartQuiz} class="px-4 py-2 rounded bg-blue-600 text-white hover:bg-blue-700">Zkusit znovu</button>
				<button on:click={closeQuiz} class="px-4 py-2 rounded bg-gray-100 text-gray-700 hover:bg-gray-200">Zavřít</button>
			</div>
		</div>
	</div>

	<!-- Inline summary in the page content (in addition to modal) -->
	<div class="mt-6 p-4 bg-white border rounded shadow-sm">
		<div class="flex items-center justify-between">
			<div>
				<h3 class="text-lg font-semibold">Skóre: {state.score} / {state.questions.length}</h3>
				<p class="text-sm text-gray-600">Máš správně: {state.score}, špatně: {state.questions.length - state.score}</p>
			</div>
			<div class="space-x-2">
				<button on:click={restartQuiz} class="px-3 py-1 rounded bg-blue-600 text-white hover:bg-blue-700">Zkusit znovu</button>
				<button on:click={closeQuiz} class="px-3 py-1 rounded bg-gray-100 text-gray-700 hover:bg-gray-200">Zavřít</button>
			</div>
		</div>

		{#if wrongAnswers.length}
			<div class="mt-4 space-y-3">
				{#each wrongAnswers as wa}
					{#if wa.q}
						<div class="p-3 border border-gray-100 rounded">
							<div class="font-medium">{wa.q.text}</div>
							<div class="text-sm text-gray-600 mt-1">Tvoje odpověď: {wa.q.options[wa.a.chosenIndex]}</div>
							<div class="text-sm text-gray-700 mt-1">Správně: {wa.q.options[wa.q.answerIndex]}</div>
							{#if wa.q.explanation}
								<div class="text-sm text-gray-500 mt-2">{wa.q.explanation}</div>
							{/if}
						</div>
					{/if}
				{/each}
			</div>
		{/if}
	</div>
{/if}
