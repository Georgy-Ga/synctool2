export let mainUserChatId = null
export const subscribers = new Set()

export function setMainUserChatId(id) {
	mainUserChatId = id
}
