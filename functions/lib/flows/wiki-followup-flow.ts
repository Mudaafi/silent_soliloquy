import { tele } from '../telegram'
import type { TeleCallbackQuery, TeleMessage } from '../telegram'
import { acknowledge } from '../telegram-extension'
import { entitiesToHtml } from '../telegram-html'

// LLM wiki (librarian) flow: /wiki_followup asks her to go after what saved
// links are missing. The wiki listener on the admin's machine runs it and then
// offers each new link in its own message with a "File it" button (see
// LLM_WIKI.md). As for proposals, a press is recorded on the message itself:
// its hidden metadata gets `press`, which reaches the listener as an edit, at
// once or when it next starts, and the listener files the link

// Callback data the listener's bot-chat.mjs gives the button: wo:f:<offer id>
const OFFER_BUTTON = /^wo:f:(o\d+)$/
const METADATA_LINK = 'tg://metadata/'
const LINE = '<b>📥 File it</b> · waiting for the listener'

/** /wiki_followup: the listener runs the follow-up, if it is running. */
export async function runWikiFollowupFlow(msg: TeleMessage) {
  return acknowledge(msg)
}

export function isOfferButton(data?: string) {
  return OFFER_BUTTON.test(data ?? '')
}

export async function runOfferCallback(callback: TeleCallbackQuery) {
  const [, id] = OFFER_BUTTON.exec(callback.data ?? '') ?? []
  // Stops the button's spinner; a late answer is refused, and the edit still matters more
  await tele
    .answerCallbackQuery(callback.id, 'Filing it', false)
    .catch((e) => console.log(e))

  const msg = callback.message
  if (!msg?.text) return
  // The message as it was, without the old metadata and the invisible character it hangs on
  const metadata = (msg.entities || []).filter((e) =>
    (e.url || '').startsWith(METADATA_LINK),
  )
  const end = Math.min(msg.text.length, ...metadata.map((e) => e.offset))
  const body = entitiesToHtml(
    msg.text.slice(0, end),
    (msg.entities || []).filter((e) => !metadata.includes(e) && e.offset < end),
  ).trimEnd()
  const text = tele.embedMetadata(
    { k: 'offer', id, press: 1, bot: msg.message_id },
    `${body}\n\n${LINE}`,
  )
  return tele.updateMessage(msg.chat.id, msg.message_id, text, {
    inline_keyboard: [],
  })
}
