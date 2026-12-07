import type { TeleCallbackQuery } from './telegram'
import { isResearchButton, runResearchCallback } from './flows/research-flow'
import { callbackStartVerify } from './flows/start-flow'
import { isOfferButton, runOfferCallback } from './flows/wiki-followup-flow'
import {
  isProposalButton,
  runProposalCallback,
} from './flows/wiki-proposals-flow'

export async function runCallbackFlow(callback: TeleCallbackQuery) {
  if (isProposalButton(callback.data)) return runProposalCallback(callback)
  if (isOfferButton(callback.data)) return runOfferCallback(callback)
  if (isResearchButton(callback.data)) return runResearchCallback(callback)
  // Every other button is "Log Me In!", whose callback data is the seshId
  const seshId = callback.data
  if (!seshId) return
  return callbackStartVerify(callback.from.id, seshId)
}
