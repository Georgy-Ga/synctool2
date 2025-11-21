import {
	clickPageNumber,
	collectProfilesOnPage,
	saveProfiles,
} from './profiles.js'
export async function initProfiles(page) {
	console.log('⏳ Инициализация: собираем все анкеты без уведомлений...')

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

	await saveProfiles(collectedProfiles)
	console.log(
		`✅ Инициализация завершена, сохранено анкет: ${collectedProfiles.length}`
	)
}
