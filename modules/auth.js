import { page } from './chrome.js'

export let login = null
export let password = null
export let step = 'login'
export let savedLogin = null
export let savedPassword = null
let authResolve
export let authPromise = null

export async function startAuthFlow(bot, chatId) {
	step = 'login'

	authPromise = new Promise(resolve => {
		authResolve = resolve
	})

	await bot.sendMessage(chatId, 'Введите логин:')

	await authPromise
}

// Обработка сообщений
export async function handleAuthMessage(bot, msg) {
	const text = msg.text
	const chatId = msg.chat.id

	if (!text || text.startsWith('/')) return

	if (step === 'login') {
		login = text
		savedLogin = text
		step = 'password'
		await bot.sendMessage(chatId, 'Введите пароль:')
	} else if (step === 'password') {
		password = text
		savedPassword = text
		step = 'done'
		await bot.sendMessage(chatId, 'Логин и пароль получены! Авторизация...')

		const success = await authorize(bot, chatId)

		if (success) {
			// Авторизация удалась → разрешаем промис
			if (authResolve) authResolve()
		} else {
			// Авторизация провалилась → сбрасываем, но промис НЕ резолвим
			resetAuth()
		}
	}
}

async function authorize(bot, chatId) {
	try {
		if (!page) throw new Error('Страница не открыта')

		await page.waitForSelector('input[name="username"]', { timeout: 15000 })
		await page.waitForSelector('input[name="password"]', { timeout: 15000 })
		await page.waitForSelector('button.ladda-button.main-form__submit', {
			timeout: 15000,
		})

		await page.type('input[name="username"]', login, { delay: 100 })
		await page.type('input[name="password"]', password, { delay: 100 })
		await page.click('button.ladda-button.main-form__submit')

		await new Promise(resolve => setTimeout(resolve, 4000))

		const success = page.url().includes('/reports')

		if (success) {
			await bot.sendMessage(chatId, '✅ Авторизация прошла успешно!')
		} else {
			await bot.sendMessage(
				chatId,
				'❌ Не удалось авторизоваться. Введите /stop и снова /start и попробуйте снова.'
			)
		}

		return success
	} catch (err) {
		console.log(err)
		await bot.sendMessage(chatId, 'Ошибка при авторизации!')
		return false
	}
}

export function listenAuthMessages(bot) {
	bot.on('message', async msg => {
		await handleAuthMessage(bot, msg)
	})
}

export function resetAuth() {
	login = null
	password = null
	step = 'login'
	authResolve = null
	authPromise = null
}
