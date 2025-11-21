import fs from 'fs/promises'
import { resetAuth, savedLogin, savedPassword } from './auth.js'
import { closeBrowser, page, pageSynctool } from './chrome.js'
import {
	collectorPromise,
	resetCollectorPromise,
	startCollector,
	stopCollector,
} from './collector.js'
import { goToAccountsAndClick } from './filters.js'
import { initProfiles } from './initProfiles.js'
export let isRestarting = false

// функция авторизации с сохранёнными данными
async function authorizate(bot, chatId) {
	try {
		if (!page) throw new Error('Страница не открыта')

		await page.waitForSelector('input[name="username"]', { timeout: 15000 })
		await page.waitForSelector('input[name="password"]', { timeout: 15000 })
		await page.waitForSelector('button.ladda-button.main-form__submit', {
			timeout: 15000,
		})

		await page.type('input[name="username"]', savedLogin, { delay: 100 })
		await page.type('input[name="password"]', savedPassword, { delay: 100 })
		await page.click('button.ladda-button.main-form__submit')

		await new Promise(resolve => setTimeout(resolve, 4000))

		const success = page.url().includes('/reports')

		if (success) {
			console.log('Авторизация при перезапуске прошла успешно')
		} else {
			await bot.sendMessage(
				chatId,
				'❌ Не удалось авторизоваться с сохранёнными данными.'
			)
		}
	} catch (err) {
		console.log(err)
		await bot.sendMessage(chatId, 'Ошибка при авторизации при перезапуске')
	}
}

export async function restartBot(bot, chatId, url) {
	try {
		if (collectorPromise) {
			console.log('⏳ Ждём завершения текущего Collector перед перезапуском...')
			await collectorPromise
			resetCollectorPromise()
		}
		isRestarting = true

		const maxRetries = 3
		for (let attempt = 1; attempt <= maxRetries; attempt++) {
			try {
				// 1️⃣ Останавливаем сбор анкет так же, как в /stop
				await stopCollector(chatId, bot)
				await new Promise(resolve => setTimeout(resolve, 15000))
			} catch (err) {
				console.log('Ошибка при остановке коллектора:', err)
			} finally {
				// для остановки чтобы не пошло дальше
			}

			try {
				// 2️⃣ Закрываем браузер
				await closeBrowser()
			} catch (err) {
				console.log('Браузер уже закрыт или ошибка при закрытии:', err)
			} finally {
				// для остановки чтобы не пошло дальше
			}

			try {
				// 3️⃣ Сбрасываем авторизацию
				resetAuth()
			} catch (err) {
				console.log('Ошибка при сбросе авторизации:', err)
			} finally {
				// для остановки чтобы не пошло дальше
			}
			try {
				await fs.rm('/tmp/.X99-lock', { force: true })
			} catch (err) {
				console.log('⚠️ Не удалось удалить Xvfb lock-файл:', err)
			} finally {
				// Здесь можно поставить любой код, который должен выполниться обязательно
			}
			try {
				await bot.sendMessage(chatId, `♻️ Перезапуск бота (#${attempt})...`)

				// 4️⃣ Открываем страницу
				await pageSynctool(url)
				if (!page) throw new Error('Страница не открылась')

				// 5️⃣ Авторизация через сохранённые данные
				await authorizate(bot, chatId)

				// 6️⃣ Применяем фильтры
				await goToAccountsAndClick(page)

				// 7️⃣ Инициализация JSON
				await initProfiles(page)

				isRestarting = false
				// 8️⃣ Запуск Collector
				await startCollector(chatId, bot, page)

				console.log('✅ Перезапуск завершён')
				await bot.sendMessage(chatId, '✅ Бот успешно перезапущен')
				break // успешный перезапуск, выходим из цикла
			} catch (err) {
				console.log(`❌ Ошибка при перезапуске бота (попытка ${attempt}):`, err)
				if (attempt === maxRetries) {
					await bot.sendMessage(
						chatId,
						`❌ Все ${maxRetries} попытки перезапуска бота завершились ошибкой: ${
							err.message || err
						}`
					)
				} else {
					await new Promise(r => setTimeout(r, 5000)) // пауза перед следующей попыткой
				}
			}
		}
	} finally {
		isRestarting = false
	}
}
