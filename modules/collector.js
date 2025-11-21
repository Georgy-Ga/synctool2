import fs from 'fs/promises'
import {
	clickPageNumber,
	collectProfilesOnPage,
	loadLastProfiles,
	saveProfiles,
} from './profiles.js'
import { isRestarting } from './restartBot.js'
import { mainUserChatId, subscribers } from './users.js'

let intervalId = null
let isRunning = false

export let collectorPromiseResolve
export let collectorPromise = null

export async function broadcastMessage(bot, message) {
	if (mainUserChatId) {
		try {
			await bot.sendMessage(mainUserChatId, message)
		} catch (err) {
			console.log('Ошибка отправки сообщения главному пользователю:', err)
		}
	}
	for (const subId of subscribers) {
		try {
			await bot.sendMessage(subId, message)
		} catch (err) {
			console.log('Ошибка отправки сообщения подписчику:', err)
		}
	}
}

export async function startCollector(chatId, bot, page) {
	if (!page || isRestarting) return

	const INTERVAL = 35000 // 35 секунд

	// Первый запуск сразу
	await collectorCycle(chatId, bot, page)

	// Запуск циклического опроса
	intervalId = setInterval(async () => {
		if (!page || isRunning) return
		isRunning = true
		try {
			await collectorCycle(chatId, bot, page)
		} finally {
			isRunning = false
		}
	}, INTERVAL)
}

async function collectorCycle(chatId, bot, page) {
	if (!page || isRestarting || page.isClosed()) return
	console.log('🔄 Цикл проверки анкет запущен')

	// Промис на весь цикл
	collectorPromise = new Promise(resolve => {
		collectorPromiseResolve = resolve
	})
	isRunning = true

	try {
		const filePath = 'lastProfiles.json'
		let skipComparison = false
		try {
			const stats = await fs.stat(filePath)
			if (stats.size < 200) skipComparison = true
		} catch (err) {
			if (err.code === 'ENOENT') skipComparison = true
		}

		const lastProfiles = await loadLastProfiles()
		const lastIds = new Set(lastProfiles.map(p => p.id))

		let collectedProfiles = []
		try {
			collectedProfiles = await collectAllProfiles(page)
		} catch (err) {
			console.log('⚠️ Ошибка во время сбора анкет:', err)
		}

		if (!page || page.isClosed()) {
			console.log('⚠️ Страница была закрыта, сбор прекращён.')
			return
		}

		if (skipComparison) {
			await saveProfiles(collectedProfiles)
		} else {
			const newProfiles = collectedProfiles.filter(p => !lastIds.has(p.id))
			const MAX_NEW_PROFILES = 50

			if (newProfiles.length === 0) console.log('📭 Новых анкет не найдено')
			else if (newProfiles.length > MAX_NEW_PROFILES) {
				console.log(
					`⚠️ Найдено ${newProfiles.length} новых анкет — больше ${MAX_NEW_PROFILES}, отправка отменена`
				)
			} else {
				for (const p of newProfiles) {
					if (!page || page.isClosed()) break
					try {
						await broadcastMessage(
							bot,
							`🆕 Новая анкета:\nНомер: ${p.id}\nИмя: ${p.name}`
						)
						await new Promise(r => setTimeout(r, 500))
					} catch {}
				}
			}
			await saveProfiles(collectedProfiles)
		}
	} finally {
		isRunning = false
		if (collectorPromiseResolve) {
			collectorPromiseResolve()
			collectorPromiseResolve = null
		}
	}
}

async function collectAllProfiles(page) {
	const collectedProfiles = []
	let currentPage = 1

	while (true) {
		if (!page || page.isClosed()) break

		let clicked = false
		try {
			clicked = await clickPageNumber(page, currentPage)
		} catch (err) {
			if (
				err.message.includes('detached Frame') ||
				err.message.includes('TargetCloseError')
			) {
				console.log('⚠️ Страница закрыта или фрейм отсоединён, прерываем сбор')
				break
			} else throw err
		}
		if (!clicked) break

		if (!page || page.isClosed()) break
		await page
			.waitForSelector('tbody tr.table-row', { timeout: 11000 })
			.catch(() => {})
		await new Promise(resolve => setTimeout(resolve, 4000))

		const profilesOnPage = await collectProfilesOnPage(page)
		const existingIds = new Set(collectedProfiles.map(p => p.id))
		const uniqueProfiles = profilesOnPage.filter(p => !existingIds.has(p.id))
		collectedProfiles.push(...uniqueProfiles)

		currentPage++
	}

	console.log(
		`📦 Всего анкет собрано на этом прогоне: ${collectedProfiles.length}`
	)
	return collectedProfiles
}

export async function stopCollector(chatId, bot) {
	if (intervalId) {
		clearInterval(intervalId)
		intervalId = null

		if (collectorPromise) {
			console.log('⏳ Ждём завершения текущего цикла перед остановкой...')
			await collectorPromise
		}

		await fs.writeFile('lastProfiles.json', JSON.stringify([], null, 2))
		await bot.sendMessage(chatId, '🛑 Сбор анкет остановлен.')

		collectorPromise = null
		collectorPromiseResolve = null
	}
}

export function resetCollectorPromise() {
	collectorPromise = null
	collectorPromiseResolve = null
}
