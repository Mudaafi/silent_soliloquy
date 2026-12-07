import { tele } from '../telegram'
import type { TeleCallbackQuery } from '../telegram'
import { entitiesToHtml } from '../telegram-html'

// Research box flow: the wiki listener on the admin's machine sends each of
// the box's questions as a message with a button per option (see
// RESEARCH_BOX.md and scripts/research-message.mjs). The box is only there, so
// a final press is recorded on the message itself: its hidden metadata gets
// `pick`, which reaches the listener as an edit, at once or when it next
// starts. A multiple-choice question keeps its buttons until Done; the ticks
// live in the button labels, so no state is kept here

// Callback data: rq:<run id>:<round>:<question>:<option index, or d for Done>
const RESEARCH_BUTTON = /^rq:([\w-]+):(\d+):(\d+):(\d+|d)$/
const CHECKED = '☑️ '
const METADATA_LINK = 'tg://metadata/'

export function isResearchButton(data?: string) {
  return RESEARCH_BUTTON.test(data ?? '')
}

export async function runResearchCallback(callback: TeleCallbackQuery) {
  const [, run, n, i, o] = RESEARCH_BUTTON.exec(callback.data ?? '') ?? []
  const msg = callback.message
  const rows = msg?.reply_markup?.inline_keyboard ?? []
  const buttons = rows.flat()
  const options = buttons.filter((b) => !(b.callback_data ?? '').endsWith(':d'))
  const multi = options.length < buttons.length
  const label = (b: { text: string }) =>
    b.text.startsWith(CHECKED) ? b.text.slice(CHECKED.length) : b.text
  const optionIndex = (b: { callback_data?: string }) =>
    Number((b.callback_data ?? '').split(':').pop())

  let pick: number[]
  if (!multi) pick = [Number(o)]
  else if (o == 'd') {
    pick = options.filter((b) => b.text.startsWith(CHECKED)).map(optionIndex)
    if (!pick.length)
      return tele
        .answerCallbackQuery(callback.id, 'Tick at least one first', false)
        .catch((e) => console.log(e))
  } else {
    // A tick: flip the label, keep the buttons
    await tele.answerCallbackQuery(callback.id, '', false).catch((e) => console.log(e))
    if (!msg) return
    const flipped = rows.map((row) =>
      row.map((b) =>
        b.callback_data == callback.data
          ? { ...b, text: b.text.startsWith(CHECKED) ? label(b) : CHECKED + b.text }
          : b,
      ),
    )
    const text = tele.embedMetadata({ k: 'rq', run, n: Number(n), i: Number(i) }, bodyOf(msg))
    return tele.updateMessage(msg.chat.id, msg.message_id, text, {
      inline_keyboard: flipped,
    })
  }

  const picked = options.filter((b) => pick.includes(optionIndex(b))).map(label)
  // Stops the button's spinner; a late answer is refused, and the edit still matters more
  await tele
    .answerCallbackQuery(callback.id, 'Got it', false)
    .catch((e) => console.log(e))
  if (!msg?.text) return
  const text = tele.embedMetadata(
    { k: 'rq', run, n: Number(n), i: Number(i), pick, bot: msg.message_id },
    `${bodyOf(msg)}\n\n<b>✅ ${escapeHtml(picked.join(', '))}</b> · waiting for the listener`,
  )
  return tele.updateMessage(msg.chat.id, msg.message_id, text, {
    inline_keyboard: [],
  })
}

/** The message as HTML, without its metadata and the invisible character it hangs on. */
function bodyOf(msg: NonNullable<TeleCallbackQuery['message']>) {
  const text = msg.text ?? ''
  const entities = msg.entities || []
  // Without the old metadata and the invisible character it hangs on
  const metadata = entities.filter((e) => (e.url || '').startsWith(METADATA_LINK))
  const end = Math.min(text.length, ...metadata.map((e) => e.offset))
  return entitiesToHtml(
    text.slice(0, end),
    entities.filter((e) => !metadata.includes(e) && e.offset < end),
  ).trimEnd()
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
