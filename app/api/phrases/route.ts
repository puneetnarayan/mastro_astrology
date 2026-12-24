import { body, route } from '@/lib/server/http';
import { deletePhrase, listPhrases, phraseInput, phraseKey, savePhrase } from '@/lib/server/store';

export const GET = route(() => listPhrases());
export const PUT = route(async (req) => { await savePhrase(await body(req, phraseInput)); });
export const DELETE = route(async (req) => { await deletePhrase(await body(req, phraseKey)); });
