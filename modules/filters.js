

export async function goToAccountsAndClick(page) {
	try {
		// Ожидаем загрузку элемента меню с data-test-id="accounts"
		await page.waitForSelector('a[data-test-id="accounts"]', { timeout: 5000 })

		// Кликаем по ссылке «Анкеты»
		await page.click('a[data-test-id="accounts"]')
		await new Promise(resolve => setTimeout(resolve, 2000))

		const closeFilterBtn = await page.$(
			'.table-container__filter-btn.table-filter-btn'
		)
		if (closeFilterBtn) {
			await closeFilterBtn.click()
			await new Promise(resolve => setTimeout(resolve, 2000))
			await page.reload({ waitUntil: 'networkidle2' })
			await new Promise(resolve => setTimeout(resolve, 2000))
		}

		// 🔍 Кликаем по инпуту поиска
		await page.waitForSelector('input[placeholder="поиск"]', { timeout: 2000 })
		await page.click('input[placeholder="поиск"]')
		await new Promise(resolve => setTimeout(resolve, 2000))

		// 📂 Открываем выпадающий фильтр
		await page.waitForSelector('.Select-control', { timeout: 2000 })
		await page.click('.Select-control')

		// Ждём, пока список опций появится
		await page.waitForSelector('#react-select-2--list', { timeout: 5000 })
		await new Promise(resolve => setTimeout(resolve, 2000))

		// Кликаем по нужному элементу
		await page.click('div.Select-option[aria-label="200"]')
		await new Promise(resolve => setTimeout(resolve, 2000))

		// Ждем появления кнопки «ПОИСК»
		await page.waitForSelector('button.filter-columns__save', { timeout: 6000 })
		const buttons = await page.$$('button.filter-columns__save')
		let found = false
		for (const btn of buttons) {
			const text = await page.evaluate(el => el.innerText.trim(), btn)
			if (text === 'ПОИСК') {
				await btn.click()
				found = true
				await new Promise(resolve => setTimeout(resolve, 5000))
				break
			}
		}
		if (!found) console.error('Кнопка "ПОИСК" не найдена среди всех кнопок')
	} catch (error) {
		console.error('Ошибка при переходе на Анкеты:', error)
	}
}
