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
	if (!page || isRestarting) {
		return
	}
	const INTERVAL = 35000 // 25 секунд
	// Первый запуск сразу
	collectorPromise = new Promise(resolve => {
		collectorPromiseResolve = resolve
	})
	await collectorCycle(chatId, bot, page)
	// Запуск циклического опроса
	intervalId = setInterval(async () => {
		if (!page) return
		if (isRunning) return
		isRunning = true
		try {
			await collectorCycle(chatId, bot, page)
		} finally {
			isRunning = false
		}
	}, INTERVAL)
}

async function collectorCycle(chatId, bot, page) {
	if (!page || isRestarting) return
	console.log('🔄 Цикл проверки анкет запущен')
	const filePath = 'lastProfiles.json'
	let skipComparison = false
	try {
		const stats = await fs.stat(filePath)
		if (stats.size < 200) {
			// если файл слишком маленький
			console.log(
				'⚠️ lastProfiles.json слишком мал — пересохраняем без сравнения'
			)
			skipComparison = true
		}
	} catch (err) {
		if (err.code === 'ENOENT') {
			console.log('⚠️ lastProfiles.json не найден — создаём новый')
			skipComparison = true
		} else {
			throw err // если другая ошибка — пробрасываем
		}
	} finally {
		if (collectorPromiseResolve) {
			collectorPromiseResolve()
			collectorPromiseResolve = null
		}
	}

	const lastProfiles = await loadLastProfiles()
	const lastIds = new Set(lastProfiles.map(p => p.id))

	const collectedProfiles = await collectAllProfiles(page)
	if (!page || page.isClosed()) {
		console.log('⚠️ Страница была закрыта, сбор прекращён.')
		return []
	}
	if (!page) return
	if (skipComparison) {
		await saveProfiles(collectedProfiles) // просто сохраняем
		return // выходим из цикла, ничего не отправляем
	}
	const newProfiles = collectedProfiles.filter(p => !lastIds.has(p.id))

	const MAX_NEW_PROFILES = 50 // максимум, который разрешаем отправлять за раз

	if (newProfiles.length === 0) {
		console.log('📭 Новых анкет не найдено')
	} else if (newProfiles.length > MAX_NEW_PROFILES) {
		console.log(
			`⚠️ Найдено ${newProfiles.length} новых анкет — больше ${MAX_NEW_PROFILES}, отправка отменена`
		)
	} else {
		for (const p of newProfiles) {
			try {
				await broadcastMessage(
					bot,
					`🆕 Новая анкета:\nНомер: ${p.id}\nИмя: ${p.name}`
				)
				await new Promise(resolve => setTimeout(resolve, 500)) // пауза
			} catch (err) {
				console.log(`❌ Ошибка отправки анкеты ${p.id}:`, err)
			}
		}
	}

	// Перезаписываем json актуальным списком
	await saveProfiles(collectedProfiles)

	if (collectorPromiseResolve) {
		collectorPromiseResolve()
		collectorPromiseResolve = null
	}
}

async function collectAllProfiles(page) {
	const collectedProfiles = []
	let currentPage = 1
	while (true) {
		const clicked = await clickPageNumber(page, currentPage)
		if (!clicked) break

		await page.waitForSelector('tbody tr.table-row', { timeout: 11000 })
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
		await fs.writeFile('lastProfiles.json', JSON.stringify([], null, 2))
		await bot.sendMessage(chatId, '🛑 Сбор анкет остановлен.')

		if (collectorPromiseResolve) {
			collectorPromiseResolve()
			collectorPromiseResolve = null
			collectorPromise = null
		}
	}
}
export function resetCollectorPromise() {
	collectorPromise = null
	collectorPromiseResolve = null
}
