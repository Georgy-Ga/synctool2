import puppeteer from 'puppeteer'

export let browser
export let page

export const PUPPETEER_OPTIONS = {
	headless: false,
	executablePath: '/usr/bin/google-chrome', // или путь на твоём сервере
	args: [
		'--no-sandbox',
		'--disable-setuid-sandbox',
		'--disable-dev-shm-usage',
		'--disable-gpu',
		'--disable-accelerated-2d-canvas',
		'--disable-blink-features=AutomationControlled',
		'--disable-extensions',
		'--window-size=1600,900',
	],
}

export const PAGE_PUPPETEER_OPTIONS = {
	waitUntil: 'networkidle2', // стандартное ожидание сети
	timeout: 3000000,
}
export async function pageSynctool(url) {
	try {
		// НОВОЕ: проверяем только браузер
		if (!browser) {
			browser = await puppeteer.launch(PUPPETEER_OPTIONS)
			page = await browser.newPage()
			await page.setViewport({ width: 1600, height: 900 })
			await page.goto(url, PAGE_PUPPETEER_OPTIONS)
			await new Promise(resolve => setTimeout(resolve, 4000))
		}
	} catch (err) {
		console.log(err)
	}
}

export async function closeBrowser() {
	try {
		if (browser) {
			await browser.close() // реально закрываем браузер
		}
	} catch (err) {
		console.log('Ошибка при закрытии браузера:', err)
	} finally {
		// Обнуляем переменные в любом случае
		browser = null
		page = null
	}
}
