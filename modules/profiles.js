import fs from 'fs/promises'

const FILE_NAME = 'lastProfiles.json'

// Собираем анкеты на текущей странице
export async function collectProfilesOnPage(page) {
	if (!page || page.isClosed()) return []

	try {
		await page.waitForSelector('tbody tr.table-row', { timeout: 5000 })
		const profiles = await page.$$eval('tbody tr.table-row', rows =>
			rows.map(row => {
				const name =
					row.querySelector('.table__full_name')?.innerText.trim() || ''
				const id = row.querySelector('.table__number')?.innerText.trim() || ''
				const teamLead =
					row.querySelector('.table__team_lead')?.innerText.trim() || ''

				if (!name || !id || teamLead.replace(/\s/g, '') !== '-') return null

				return { id, name }
			})
		)
		return profiles.filter(Boolean)
	} catch {
		console.log(
			'⚠️ Анкеты на этой странице не найдены или страница не успела загрузиться.'
		)
		return []
	}
}

// Кликаем по номеру страницы в пагинации
export async function clickPageNumber(page, number) {
	if (!page || page.isClosed()) return false

	try {
		const listItems = await page.$$('ul.pagination li')

		for (const li of listItems) {
			const btn = await li.$('a')
			if (!btn) continue

			const text = await page.evaluate(el => el.innerText.trim(), btn)

			if (text === number.toString()) {
				await new Promise(resolve => setTimeout(resolve, 6000))
				await btn.click()
				await new Promise(resolve => setTimeout(resolve, 10000))
				return true
			}
		}
		return false
	} catch (err) {
		if (err.message.includes('detached Frame')) {
			console.log('⚠️ Фрейм отсоединён, прекращаем попытку клика по странице')
			return false
		} else {
			throw err
		}
	}
}

// Загружаем последний список анкет из файла
export async function loadLastProfiles() {
	try {
		const data = await fs.readFile(FILE_NAME, 'utf8')
		const parsed = JSON.parse(data)
		return Array.isArray(parsed) ? parsed : []
	} catch {
		return []
	}
}

// Сохраняем список анкет в файл
export async function saveProfiles(profiles) {
	await fs.writeFile(FILE_NAME, JSON.stringify(profiles, null, 2))
}
