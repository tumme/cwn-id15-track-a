export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { ensureDatabase } = await import('./lib/db');
    await ensureDatabase();
    const { startDispatcher } = await import('./lib/dispatcher');
    startDispatcher();
  }
}
