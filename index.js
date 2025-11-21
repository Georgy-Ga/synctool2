import dotenv from 'dotenv'
import telegramBot from 'node-telegram-bot-api'

import { listenAuthMessages, resetAuth, startAuthFlow } from './modules/auth.js'
import { closeBrowser, page, pageSynctool } from './modules/chrome.js'
import { startCollector, stopCollector } from './modules/collector.js'
import { goToAccountsAndClick } from './modules/filters.js'
import { initProfiles } from './modules/initProfiles.js'
import { isRestarting, restartBot } from './modules/restartBot.js'
import {
	mainUserChatId,
	setMainUserChatId,
	subscribers,
} from './modules/users.js'
dotenv.config()

const bot = new telegramBot(process.env.TELEGRAM_TOKEN, { polling: true })
const url = 'http://ds.synctool.team/login'
let restartInterval
listenAuthMessages(bot)
let chatIdForRestart

process.on('uncaughtException', async err => {
	console.error('❌ Неперехваченная ошибка:', err)
	if (!isRestarting) await restartBot(bot, chatIdForRestart, url)
})

process.on('unhandledRejection', async reason => {
	console.error('❌ Необработанный Promise:', reason)
	if (!isRestarting) await restartBot(bot, chatIdForRestart, url)
})

bot.onText(/\/start/, async msg => {
	const chatId = msg.chat.id

	if (!mainUserChatId) {
		// Первый пользователь → главный
		setMainUserChatId(chatId)
		chatIdForRestart = chatId

		try {
			await pageSynctool(url)
			await new Promise(resolve => setTimeout(resolve, 1000))
			if (!page) throw new Error('Страница не открылась')
			await bot.sendMessage(chatId, 'Страница успешно загрузилась')

			// Авторизация
			await startAuthFlow(bot, chatId)

			// Применение фильтров
			await goToAccountsAndClick(page)

			// Инициализация JSON
			await initProfiles(page)

			// Запуск основного цикла
			await startCollector(chatId, bot, page)

			// Авто-перезапуск
			if (restartInterval) clearInterval(restartInterval)
			restartInterval = setInterval(async () => {
				console.log('⏰ Авто-перезапуск бота...')
				if (!isRestarting) await restartBot(bot, chatId, url)
			}, 10800000)
		} catch (err) {
			if (restartInterval) clearInterval(restartInterval)
			console.log(err)
			await bot.sendMessage(
				chatId,
				`❌ Ошибка: ${
					err.message || err
				}. Начинается перезапуск бота...(авторизация не требуется)`
			)
			if (!isRestarting) await restartBot(bot, chatId, url)
		}
	} else if (chatId !== mainUserChatId) {
		// Подписчик
		subscribers.add(chatId)
		await bot.sendMessage(
			chatId,
			'Вы подписались на поток анкет. Новые анкеты будут приходить автоматически.'
		)
	} else {
		// Главный пользователь повторно нажал /start
		await bot.sendMessage(
			chatId,
			'Вы уже запустили бота. Новые анкеты будут приходить автоматически.'
		)
	}
})

bot.onText(/\/stop/, async msg => {
	const chatId = msg.chat.id

	if (chatId === mainUserChatId) {
		// Главный пользователь останавливает весь бот
		try {
			await stopCollector(chatId, bot)
			await closeBrowser()
			resetAuth()
			if (restartInterval) clearInterval(restartInterval)
			subscribers.forEach(subId => {
				bot.sendMessage(
					subId,
					'Бот был остановлен главным пользователем. Вы можете авторизоваться сами, чтобы продолжить получать анкеты.'
				)
			})
			subscribers.clear()
			setMainUserChatId(null)
			chatIdForRestart = null
			await bot.sendMessage(
				chatId,
				'Бот остановлен. Для запуска авторизуйтесь снова после /start'
			)
		} catch (err) {
			console.log(err)
			await bot.sendMessage(chatId, '❌ Ошибка при остановке бота!')
		}
	} else if (subscribers.has(chatId)) {
		// Подписчик просто отписывается
		subscribers.delete(chatId)
		await bot.sendMessage(chatId, 'Вы больше не будете получать новые анкеты.')
	} else {
		await bot.sendMessage(chatId, 'Вы не являетесь участником потока анкет.')
	}
})
