import { body, route } from '@/lib/server/http';
import { backupSchema, readBackup, restoreBackup } from '@/lib/server/store';

export const GET = route(() => readBackup());
export const POST = route(async (req) => restoreBackup(await body(req, backupSchema)));
